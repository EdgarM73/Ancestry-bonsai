import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync
} from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import type { BackupReport, ConflictDecision, GedcomExportOptions, GedcomExportReport, Media, Person, Relationship, SyncStatus } from '../shared/types'
import { readOnlyChannels } from '../shared/api'
import { createBackup, readPictureList, validateAndRestore } from '../main/backup-service'
import { databaseFileName } from '../main/data-location'
import { openDatabase } from '../main/database'
import type { EventLog } from '../main/event-log'
import { assertExportOptions, exportGedcomFile } from '../main/gedcom-export-service'
import {
  assertPictureList, pictureFolderName, restoredFolderName, restorePictures, storePictures, type FindFile, type PictureList
} from '../main/media-backup'
import { findMedia, listMedia, listStoredMedia, saveMedia } from '../main/media-db'
import { isPhotoFile } from '../shared/media'
import { storePhoto } from './photos'
import { findMediaFile, readPicture, type MediaPlaces } from '../main/media-files'
import { maxPictureBytes, openPhoto, sealPicture, toPreview, type Picture } from '../main/sync-pictures'
import { checkImport, databaseRequests, runImport, type PendingImport, type Requests } from '../main/requests'
import { desktopSync } from '../main/sync-desktop'
import { SyncService } from '../main/sync-service'
import type { Accounts } from './accounts'
import type { ServerConfig } from './config'
import {
  readPublicParticipants, readPublicPlaceDetails, readPublicPortraits, readPublicRecords, readPublicRepositories
} from './public-view'
import { listPeople, listRelationships } from '../main/people-db'
import { answerReadTool } from '../main/ai-tools'
import type { Role } from '../shared/roles'
import { exchangeFolder, type SyncDirectory } from './exchange'

/** Eine Datei, die der Browser speichern soll. */
export interface Download<T> {
  report: T
  /** Inhalt als Base64. */
  content: string
}

export class ChangedElsewhere extends Error {
  constructor(message: string, readonly revision: string) {
    super(message)
  }
}

/** Laufen außerhalb der Warteschlange, siehe „runSync“. */
const syncRuns = ['sync:check', 'sync:apply']

const maxPending = 5
const keptBackups = 14
/** Merkt sich im Datenordner, welche Bilder nach einem Wiederherstellen noch fehlen. */
const wantedPicturesName = 'bilder-zurueckholen.json'
const fingerprint = (media: Array<Pick<Media, 'id' | 'file'>>): string => JSON.stringify(media.map(({ id, file }) => [id, file]))
/** Wie in der Desktop-App: regelmäßig und kurz nach einer Änderung. */
const [syncIntervalMs, syncSoonMs] = [60_000, 3000]
const today = (): string => new Date().toISOString().slice(0, 10)

/** Der Stammbaum des Servers: beantwortet die Anfragen aller Browser nacheinander. */
export class Tree {
  private database: Database.Database
  private readonly databasePath: string
  /** Für Dateien, die nur während einer Anfrage bestehen. */
  private readonly workDir = mkdtempSync(join(tmpdir(), 'ancestry-bonsai-'))
  private readonly pending = new Map<string, PendingImport>()
  private readonly requests: Requests
  private readonly started = randomUUID()
  private changes = 0
  private queue: Promise<unknown> = Promise.resolve()
  /** Nimmt wie eine Desktop-App am Geräteabgleich teil, sobald ihn jemand im Browser einrichtet; fehlt in der Demo. */
  private readonly sync?: SyncService
  /** Kopiert Bilder außerhalb der Warteschlange, damit große Mengen niemanden aufhalten; eines nach dem anderen. */
  private pictureWork: Promise<unknown> = Promise.resolve()
  private daily?: Promise<void>
  private closing = false
  /** Die Bilder der zuletzt wiederhergestellten Sicherung. */
  private wanted?: PictureList
  private syncTimer?: NodeJS.Timeout
  private syncSoonTimer?: NodeJS.Timeout

  constructor(
    private readonly config: ServerConfig, private readonly log: EventLog, private readonly accounts?: Accounts,
    /** Nur für die Demo: Anfangsstand und größte erlaubte Datenbank. */
    initial?: Buffer, maxDatabaseBytes?: number
  ) {
    // Die Demo rührt den Datenordner nicht an.
    const folder = config.demoFiles ? this.workDir : config.dataDir
    mkdirSync(folder, { recursive: true })
    this.databasePath = join(folder, databaseFileName)
    if (initial) writeFileSync(this.databasePath, initial, { flag: 'wx' })
    this.database = openDatabase(this.databasePath)
    if (maxDatabaseBytes) {
      const pageSize = this.database.pragma('page_size', { simple: true }) as number
      this.database.pragma(`max_page_count = ${Math.floor(maxDatabaseBytes / pageSize)}`)
    }
    this.requests = {
      ...databaseRequests(() => this.database),
      'media:list': () => {
        const { folder: _folder, ...records } = listMedia(this.database)
        return records
      },
      'media:preview': async (mediaId: string) => toPreview(await this.readPicture(findMedia(this.database, mediaId))),
      'media:add-photo': (media: Media, photo: unknown) => this.addPhoto(media, photo),
      'gedcom:import': async (id: string, allowPartial: boolean, choices: Record<string, string>) => {
        const report = await runImport(this.database, log, this.pending.get(id), id, allowPartial, choices)
        this.pending.delete(id)
        return report
      },
      'gedcom:export': (options: GedcomExportOptions, acceptLosses: boolean) => this.export(options, acceptLosses),
      'backup:create': () => this.backUp(),
      'tree:revision': () => null
    }
    if (config.syncDir) this.sync = this.createSync(config.syncDir)
    if (!config.demoFiles) this.resumePictures()
  }

  private createSync(directory: SyncDirectory): SyncService {
    const sync = new SyncService({
      database: () => this.database,
      ...desktopSync({
        databasePath: () => this.databasePath, configPath: () => join(this.config.dataDir, 'geraeteabgleich.json')
      }),
      deviceName: `Server ${new URL(this.config.origin).host}`,
      selfName: 'Dieser Server',
      // Hier gibt es keinen geschützten Speicher. Im selben Ordner liegt ohnehin der ganze Stammbaum unverschlüsselt.
      keys: { protect: async (text) => text, reveal: async (text) => text },
      fixedFolder: { path: () => exchangeFolder(directory), shared: directory.shared },
      onSuccess: (action, details) => this.log.success('sync', action, details),
      onFailure: (action, error) => this.log.failure('sync', action, error)
    })
    /** Was den ganzen Bestand austauscht, macht auch geprüfte Importe ungültig. */
    const replacing = async <T>(action: Promise<T>): Promise<T> => {
      const result = await action
      this.pending.clear()
      return result
    }
    Object.assign(this.requests, {
      'sync:select-folder': () => {
        if (!directory.shared) mkdirSync(directory.path, { recursive: true })
        else if (!existsSync(directory.path)) throw new Error('Der eingestellte Abgleich-Ordner (SYNC_DIR) fehlt.')
        return sync.selectFolder(directory.path)
      },
      'sync:set-up': (password: unknown) => sync.setUp(String(password)),
      'sync:join': (password: unknown) => replacing(sync.join(password ? String(password) : undefined)),
      'sync:publish': (password: unknown) => sync.publishForAll(password ? String(password) : undefined),
      'sync:unlock': (password: unknown) => sync.unlock(String(password)),
      'sync:leave': () => sync.leave(),
      'sync:remove-device': (device: unknown) => sync.removeDevice(String(device)),
      'sync:list-open': () => sync.listOpen(),
      'sync:decide': (decision: ConflictDecision) => sync.decide(decision)
    } satisfies Requests)
    return sync
  }

  /**
   * Legt eigene Änderungen ab und übernimmt fremde sofort: Am Server sitzt niemand, den man fragen könnte. Offene
   * Browser schützt der hochgezählte Stand. Gesucht wird außerhalb der Warteschlange, damit ein langsames Laufwerk
   * niemanden aufhält.
   */
  private async runSync(sync: SyncService): Promise<SyncStatus> {
    const status = await sync.check()
    if (status.incoming === 0) return status
    return this.serial(async () => {
      const next = await sync.apply()
      if (next.state === 'ready') this.changes++
      return next
    })
  }

  /** Fehler stehen schon im Protokoll und im Zustand, den der Browser zeigt. */
  private runSyncQuietly(): void {
    if (this.sync) void this.runSync(this.sync).catch(() => {})
  }

  /** Der Schlüssel des Abgleichs für ein weiteres eigenes Gerät. */
  shareSyncKey(): Promise<string> {
    if (!this.sync) throw new Error('Auf diesem Server gibt es keinen Geräteabgleich.')
    return this.sync.shareKey()
  }

  /** Ein Bild für ein eigenes Gerät, verschlüsselt mit dem Schlüssel des Abgleichs. */
  async sealedPicture(mediaId: string): Promise<Buffer> {
    const key = Buffer.from(await this.shareSyncKey(), 'base64')
    const picture = await this.serial(async (): Promise<Picture> => {
      let medium: Media
      try {
        medium = findMedia(this.database, mediaId)
      } catch {
        return { problem: 'Der Server kennt dieses Medium noch nicht.' }
      }
      return this.readPicture(medium, maxPictureBytes)
    })
    return sealPicture(key, mediaId, picture)
  }

  /** Fotos aus der App liegen in einem eigenen Ordner; am Medienordner ändert der Server nichts. */
  private get photoDir(): string {
    return join(this.config.dataDir, 'fotos')
  }

  private readPicture(medium: Media, maxBytes?: number): Promise<Picture> {
    return readPicture(medium, this.placesOf(medium.file), maxBytes)
  }

  private placesOf(file: string): MediaPlaces {
    if (this.config.demoFiles) return { folder: this.config.mediaDir, onlyFolder: true }
    return {
      folder: isPhotoFile(file) ? this.photoDir : this.config.mediaDir,
      onlyFolder: true,
      restored: join(this.config.dataDir, restoredFolderName)
    }
  }

  private copyPictures<T>(action: (find: FindFile) => Promise<T>): Promise<T> {
    const result = this.pictureWork.then(() => action(async (medium) => {
      if (this.closing) throw new Error('Der Server wird beendet.')
      return findMediaFile(medium, this.placesOf(medium.file))
    }))
    this.pictureWork = result.catch(() => {})
    return result
  }

  /** Fehlende Bilder holt der Server aus seinen täglichen Sicherungen; der Stammbaum ist davor schon benutzbar. */
  private fetchPictures(list: PictureList | undefined): void {
    const { backupDir, dataDir } = this.config
    this.wanted = list
    const path = join(dataDir, wantedPicturesName)
    try {
      // Was noch zu holen ist, übersteht so auch einen Neustart; eine frühere Liste gilt nicht mehr.
      if (backupDir && list?.pictures.length) writeFileSync(path, JSON.stringify(list))
      else rmSync(path, { force: true })
    } catch (error) {
      this.log.failure('backup', 'restore-pictures', error)
    }
    if (!backupDir || !list?.pictures.length) return
    // Der Fehler steht schon im Protokoll.
    void this.log.run('backup', 'restore-pictures', () => this.copyPictures((find) => restorePictures(
      list, join(backupDir, pictureFolderName), join(dataDir, restoredFolderName), find
    )), (counts) => ({ ...counts })).then(() => {
      if (this.wanted === list) rmSync(path, { force: true })
    }).catch(() => {})
  }

  private resumePictures(): void {
    const path = join(this.config.dataDir, wantedPicturesName)
    if (!this.config.backupDir || !existsSync(path)) return
    try {
      const list: unknown = JSON.parse(readFileSync(path, 'utf8'))
      assertPictureList(list)
      this.fetchPictures(list)
    } catch (error) {
      this.log.failure('backup', 'restore-pictures', error)
      rmSync(path, { force: true })
    }
  }

  /** Ein im Browser gewähltes Bild. Datei und Medium entstehen zusammen; scheitert eines, bleibt keines. */
  private async addPhoto(media: Media, photo: unknown): Promise<Media> {
    if (!Buffer.isBuffer(photo)) throw new Error('Das Foto fehlt.')
    const file = `foto-${randomUUID()}.jpg`
    await storePhoto(this.photoDir, file, photo)
    try {
      return saveMedia(this.database, { ...media, id: '', file })
    } catch (error) {
      await rm(join(this.photoDir, file), { force: true })
      throw error
    }
  }

  /** Das Medium dazu kommt mit dem Abgleich, vielleicht erst später. */
  async acceptPhoto(file: string, sealed: Buffer): Promise<boolean> {
    const photo = await openPhoto(Buffer.from(await this.shareSyncKey(), 'base64'), file, sealed)
    if (!photo) throw new Error('Das Foto ist nicht vollständig angekommen.')
    return this.serial(() => storePhoto(this.photoDir, file, photo))
  }

  startSync(): void {
    this.runSyncQuietly()
    this.syncTimer = setInterval(() => this.runSyncQuietly(), syncIntervalMs)
  }

  syncSoon(): void {
    if (!this.syncTimer) return
    clearTimeout(this.syncSoonTimer)
    this.syncSoonTimer = setTimeout(() => this.runSyncQuietly(), syncSoonMs)
  }

  get isChanged(): boolean {
    return this.changes > 0
  }

  get revision(): string {
    return `${this.started}:${this.changes}`
  }

  private serial<T>(action: () => T | Promise<T>): Promise<T> {
    const result = this.queue.then(action)
    this.queue = result.catch(() => {})
    return result
  }

  get channels(): string[] {
    return [...Object.keys(this.requests), ...(this.sync ? syncRuns : [])]
  }

  handles(channel: string): boolean {
    return this.channels.includes(channel)
  }

  private isSyncRun(channel: string): boolean {
    return syncRuns.includes(channel)
  }

  /** „known“ ist der Stand, den der Browser zuletzt geladen hat; nur auf diesem darf er etwas ändern. */
  async answer(
    channel: string, args: unknown[], accountId: string | undefined, known: string | undefined
  ): Promise<{ result: unknown; revision: string }> {
    if (this.sync && this.isSyncRun(channel)) return { result: await this.runSync(this.sync), revision: this.revision }
    return this.serial(async () => {
      if (this.accounts && accountId && channel === 'settings:get') {
        return { result: this.accounts.readSettings(accountId), revision: this.revision }
      }
      if (this.accounts && accountId && channel === 'settings:save') {
        this.accounts.saveSettings(accountId, args[0])
        return { result: null, revision: this.revision }
      }
      const changing = !readOnlyChannels.has(channel)
      if (changing && known !== this.revision) {
        throw new ChangedElsewhere('Der Stammbaum wurde inzwischen an anderer Stelle geändert oder der Server neu '
          + 'gestartet. Bitte prüfen Sie Ihre Angaben. Ein zweiter Versuch übernimmt, was Sie geändert haben.',
            this.revision)
      }
      const result = await this.requests[channel](...args)
      if (changing) {
        this.changes++
        this.syncSoon()
      }
      return { result: result ?? null, revision: this.revision }
    })
  }

  /**
   * Antworten für die Rolle „Ansehen“. Sie gehen nie über „requests“: Was hier fehlt, gibt es für sie nicht, auch wenn
   * die Tabelle der Rechte einmal einen Fehler hat.
   */
  answerViewer(channel: string, args: unknown[]): Promise<{ result: unknown; revision: string }> {
    return this.serial(async () => {
      const answer = async (): Promise<unknown> => {
        const read = (): ReturnType<typeof readPublicRecords> => readPublicRecords(this.database)
        switch (channel) {
          case 'people:list': return read().people
          case 'relationships:list': return read().relationships
          case 'sources:list': return read().sources
          case 'media:list': return read().media
          case 'participants:list': return readPublicParticipants(this.database)
          case 'repositories:list': return readPublicRepositories(this.database)
          case 'places:list-details': return readPublicPlaceDetails(this.database)
          case 'portraits:list': return readPublicPortraits(this.database, args[0] as string[])
          case 'media:preview': {
            // Ein verborgenes Medium ist von einem unbekannten nicht zu unterscheiden.
            if (!read().media.media.some(({ id }) => id === args[0])) throw new Error('Medium wurde nicht gefunden.')
            return toPreview(await this.readPicture(findMedia(this.database, String(args[0]))))
          }
          case 'tree:revision': return null
          default: throw new Error('Das ist mit der Rolle „Ansehen“ nicht möglich.')
        }
      }
      return { result: await answer(), revision: this.revision }
    })
  }

  /** Lesen für KI-Programme, in jeder Rolle ohne private Personen. Bei „Ansehen“ fehlt auch der Hinweis, dass es sie gibt. */
  answerAi(role: Role, tool: string, input: Record<string, unknown>): Promise<unknown> {
    return this.serial(() => {
      const { people, relationships } = role === 'viewer' ? readPublicRecords(this.database) : {
        people: listPeople(this.database).filter((person) => !person.private), relationships: listRelationships(this.database)
      }
      return answerReadTool(tool, input, people, relationships)
    })
  }

  /** Für Programme, die Jahrestage lesen. Ohne private Personen fehlt auch jede Beziehung, an der eine beteiligt ist. */
  readAnniversaryRecords(includePrivate: boolean): Promise<{ people: Person[]; relationships: Relationship[] }> {
    return this.serial(() => {
      const people = listPeople(this.database).filter((person) => includePrivate || !person.private)
      const shown = new Set(people.map(({ id }) => id))
      return {
        people, relationships: listRelationships(this.database)
          .filter(({ fromPersonId, toPersonId }) => shown.has(fromPersonId) && shown.has(toPersonId))
      }
    })
  }

  checkGedcom(fileName: string, bytes: Buffer): Promise<{ result: unknown; revision: string }> {
    return this.serial(() => {
      const id = randomUUID()
      const { preview, pending } = checkImport(this.database, id, basename(fileName), bytes)
      const kept = this.config.demoFiles ? 1 : maxPending
      for (const key of [...this.pending.keys()].slice(0, Math.max(0, this.pending.size - kept + 1))) {
        this.pending.delete(key)
      }
      this.pending.set(id, pending)
      return { result: preview, revision: this.revision }
    })
  }

  restore(bytes: Buffer): Promise<{ result: unknown; revision: string }> {
    return this.serial(async () => {
      const file = join(this.workDir, `${randomUUID()}.abk`)
      try {
        await writeFile(file, bytes, { flag: 'wx' })
        // Vor dem Ersetzen: Eine unbrauchbare Liste lässt den Bestand, wie er ist.
        const list = this.config.demoFiles ? undefined : readPictureList(file)
        const replace = (): ReturnType<typeof validateAndRestore> => validateAndRestore(
          file, this.databasePath, () => this.database.close(), () => {
            this.database = openDatabase(this.databasePath)
            return this.database
          }
        )
        const result = await this.log.run('backup', 'restore', () => this.sync ? this.sync.serial(replace) : replace(),
          ({ people }) => ({ people }))
        this.pending.clear()
        this.changes++
        if (!this.config.demoFiles) this.fetchPictures(list)
        return { result, revision: this.revision }
      } finally {
        await rm(file, { force: true })
      }
    })
  }

  private async export(
    options: GedcomExportOptions, acceptLosses: boolean
  ): Promise<Download<GedcomExportReport>> {
    assertExportOptions(options)
    const file = join(this.workDir, `${randomUUID()}.ged`)
    try {
      const report = await this.log.run('gedcom', 'export', () => exportGedcomFile(
        this.database, file, options, acceptLosses === true
      ), ({ people, families, losses }) => ({ version: options.version, people, families, losses: losses.length }))
      return {
        report: { ...report, filePath: `stammbaum-${today()}.ged` }, content: (await readFile(file)).toString('base64')
      }
    } finally {
      await rm(file, { force: true })
    }
  }

  private async backUp(): Promise<Download<BackupReport>> {
    const file = join(this.workDir, `${randomUUID()}.abk`)
    try {
      const report = await this.log.run('backup', 'create', () => createBackup(this.database, file),
        ({ people }) => ({ people }))
      return {
        report: { ...report, fileName: `ancestry-bonsai-${today()}.abk` },
        content: (await readFile(file)).toString('base64')
      }
    } finally {
      await rm(file, { force: true })
    }
  }

  /** Legt je Tag eine Sicherung ab und behält die letzten; fremde Dateien im Ordner bleiben unberührt. */
  backUpDaily(): Promise<void> {
    const folder = this.config.backupDir
    if (!folder || this.config.demoFiles) return Promise.resolve()
    // Dauert das Kopieren länger als bis zum nächsten Aufruf, bleibt es bei dem einen.
    this.daily ??= this.backUpTo(folder).finally(() => { this.daily = undefined })
    return this.daily
  }

  private async backUpTo(folder: string, attempt = 1): Promise<void> {
    const name = `ancestry-bonsai-auto-${today()}.abk`
    const media = await this.serial(() => {
      mkdirSync(folder, { recursive: true })
      return readdirSync(folder).includes(name) ? undefined : listStoredMedia(this.database)
    })
    if (!media) return
    const { list, missing, problem } = await this.copyPictures(
      (find) => storePictures(media, find, join(folder, pictureFolderName)))
    if (problem) this.log.failure('backup', 'daily-pictures', new Error(problem))
    const saved = await this.serial(async () => {
      // Etwa nach einem Wiederherstellen gehört die Liste zu einem anderen Bestand. Kopiert wird dann nur Neues.
      if (attempt < 5 && fingerprint(listStoredMedia(this.database)) !== fingerprint(media)) return false
      await this.log.run('backup', 'daily', () => createBackup(this.database, join(folder, name), list),
        ({ people }) => ({ people, pictures: list.pictures.length, missing: missing.length }))
      const own = readdirSync(folder).filter((file) => /^ancestry-bonsai-auto-\d{4}-\d\d-\d\d\.abk$/.test(file)).sort()
      for (const old of own.slice(0, -keptBackups)) rmSync(join(folder, old), { force: true })
      return true
    })
    if (!saved) await this.backUpTo(folder, attempt + 1)
  }

  async loadDemo(file: string): Promise<void> {
    const { result } = await this.checkGedcom(basename(file), readFileSync(file))
    await this.answer('gedcom:import', [(result as { filePath: string }).filePath, false, {}], undefined, this.revision)
  }

  /** Der ganze Bestand als Datenbankdatei. */
  snapshot(): Buffer {
    return this.database.serialize()
  }

  isHealthy(): boolean {
    try {
      this.database.prepare('SELECT 1').get()
      return true
    } catch {
      return false
    }
  }

  /** Wartet laufende Änderungen ab, damit ein Update nie mitten in eine fällt. */
  async close(): Promise<void> {
    clearInterval(this.syncTimer)
    clearTimeout(this.syncSoonTimer)
    this.syncTimer = undefined
    this.closing = true
    await this.pictureWork
    await this.daily?.catch(() => {})
    await this.sync?.finish()
    return this.serial(() => {
      this.database.close()
      rmSync(this.workDir, { recursive: true, force: true })
    })
  }
}
