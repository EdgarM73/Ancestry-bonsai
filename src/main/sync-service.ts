import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { SyncTableName } from '../shared/sync-fields'
import { NewerVersionError, assertPackage, assertStand, type SyncPackage } from '../shared/sync-package'
import { isRemotePlace, parseConnectionCode, photoPath, picturePath, type SyncPlace } from '../shared/sync-place'
import type {
  ConflictDecision, OpenConflicts, SyncDevice, SyncSelection, SyncSetupResult, SyncStateName, SyncStatus
} from '../shared/types'
import { currentSchemaVersion } from './schema'
import {
  covers, highest, listStands, planCleanUp, readInfo, type DeviceInfo, type FolderContent, type Known, type StandRef
} from './sync-cleanup'
import { describeConflicts, findPossibleDuplicates } from './sync-conflicts'
import {
  beginTree, createStand, incompleteFolderMessage, isOwnPackage, listConflicts, mergePackages, readOwnPackage, readSyncIdentity,
  replaceTree, resolveDeletion, resolveValue, stopSync
} from './sync-db'
import type { SyncFiles } from './sync-files'
import {
  deriveKey, isKeyFor, minPasswordLength, newSalt, readHeader, seal, SyncFolder, unseal, writeHeader,
  type SyncHeader
} from './sync-folder'
import { openPicture, sealPhoto, type Picture } from './sync-pictures'
import { RemoteFiles, SyncPlaceError, type Fetch } from './sync-remote'

/**
 * Was dieses Gerät über den Abgleich weiß. Liegt außerhalb der Datenbank, damit es nicht mit Sicherungen
 * wandert: Nur so fällt auf, dass jemand einen anderen oder älteren Bestand geöffnet hat.
 */
interface SyncConfig {
  /** Ordner oder Adresse eines Servers. */
  folder: string
  /** Zugang zum Server, mit dem Abgleich-Schlüssel verschlüsselt; „salt“ führt vom Kennwort zu diesem Schlüssel. */
  access?: string
  salt?: string
  tree: string
  device: string
  /** Paketstand der Datenbank beim letzten Abgleich. */
  known: Known
  /** Abgemeldete Kennungen und bereits gelöschte Pakete, soweit dieses Gerät davon weiß. */
  removed: string[]
  cleaned: Known
  /** Vom Betriebssystem geschützt; fehlt, wenn es das nicht kann. */
  key?: string
  notDuplicates: string[]
}

/** Geschützter Speicher des Betriebssystems; undefined, wenn es keinen gibt oder er nicht passt. */
export interface KeyStore {
  protect(text: string): Promise<string | undefined>
  reveal(text: string): Promise<string | undefined>
}

/** Was der Abgleich außerhalb der Datenbank ablegt. */
export interface SyncStore {
  readConfig(): string | undefined
  /** Danach steht entweder die alte oder die neue Fassung vollständig da. */
  writeConfig(text: string): void
  removeConfig(): void
  /** Die erste Sicherung eines Tages; das Ergebnis entfernt ältere und darf scheitern, ohne dass sie ungültig wird. */
  backUpDaily(database: Database.Database): Promise<() => void>
  /** Liefert, wo die Sicherung liegt. */
  backUpBefore(database: Database.Database): Promise<string>
}

/** Gemeinsame Ordner auf dem Datenträger; auf dem Handy gibt es sie nicht. */
export interface SyncFolders {
  isFolder(text: string): boolean
  open(folder: string, shared?: boolean): SyncFiles
  /** Findet den Abgleich im gewählten Ordner selbst oder in seinem Unterordner. */
  locate(selected: string): Promise<{ folder: string; header?: SyncHeader }>
  /** Ob im gewählten Ordner die Datenbank der App liegt. */
  holdsDatabase(selected: string): boolean
}

export interface SyncServiceOptions {
  database: () => Database.Database
  store: SyncStore
  /** Fehlt, wenn der Abgleich nur über einen Server geht. */
  folders?: SyncFolders
  deviceName: string
  keys: KeyStore
  /** Der Server hat genau einen Ort, den seine Einstellungen bestimmen, und legt ihn für andere Benutzer offen. */
  fixedFolder?: { path: () => string; shared: boolean }
  /** Wie Meldungen dieses Gerät nennen; im Browser wäre „Dieses Gerät“ das falsche. */
  selfName?: string
  /** Zugriff auf einen Server; in der App mit den Zertifikaten und dem Proxy des Betriebssystems. */
  fetch?: Fetch
  /** Ab so vielen erledigten Paketen entsteht ein Gesamtstand, der sie ersetzt. */
  cleanUpFrom?: number
  onFailure?: (action: string, error: unknown) => void
  onSuccess?: (action: string, details: Record<string, number>) => void
}

const defaultCleanUpFrom = 50
const unknownName = 'Unbekanntes Gerät'
/** Bindet den verschlüsselten Zugang an seinen Zweck. */
const accessPlace = 'zugang'
const wrongPassword = 'Das Kennwort stimmt nicht.'

function isConfig(value: unknown, folders?: SyncFolders): value is SyncConfig {
  const config = value as Partial<SyncConfig> | null
  return typeof config === 'object' && config !== null && typeof config.folder === 'string'
    && (isRemotePlace(config.folder) ? typeof config.access === 'string' && typeof config.salt === 'string'
      : folders?.isFolder(config.folder) === true)
    && typeof config.tree === 'string' && typeof config.device === 'string'
    && typeof config.known === 'object' && config.known !== null
    && (config.key === undefined || typeof config.key === 'string') && Array.isArray(config.notDuplicates)
}

const countPeople = (database: Database.Database): number =>
  database.prepare('SELECT count(*) FROM people WHERE deleted_at IS NULL').pluck().get() as number

/** Ändert sich mit jedem Schreiben, gleich ob durch diese oder eine andere Verbindung. */
export const changeMark = (database: Database.Database): string =>
  `${database.pragma('data_version', { simple: true })}/${database.prepare('SELECT total_changes()').pluck().get()}`

/** Führt den Abgleich über den gemeinsamen Ordner; alle Schritte laufen nacheinander. */
export class SyncService {
  private queue: Promise<unknown> = Promise.resolve()
  private key?: Buffer
  private selection?: SyncPlace
  private incoming = new Map<string, SyncPackage>()
  private names = new Map<string, string>()
  private devices: SyncDevice[] = []
  /** Gesamtstände, die sich vollständig lesen ließen. */
  private readonly readable = new Set<string>()
  private seen?: { database: Database.Database; mark: string; open: number }
  private ownFilesChecked = false
  private checkedAt?: string
  private lastFailure?: string
  /** Gescheiterte Übernahme; dieselben Pakete werden bis zum Neustart nicht noch einmal versucht. */
  private rejected?: { packages: string; message: string }
  /** Dateien, die noch fehlen oder nicht vollständig übertragen sind. */
  private unreadable = 0

  constructor(private readonly options: SyncServiceOptions) {}

  /** Auch alles, was die Datenbank austauscht, gehört hier hinein, damit kein Abgleich dazwischen läuft. */
  serial<T>(action: () => T | Promise<T>): Promise<T> {
    const result = this.queue.then(action)
    this.queue = result.catch(() => undefined)
    return result
  }

  private get selfName(): string {
    return this.options.selfName ?? 'Dieses Gerät'
  }

  private get database(): Database.Database {
    return this.options.database()
  }

  private readConfig(): SyncConfig | undefined {
    try {
      const text = this.options.store.readConfig()
      const config: unknown = text && JSON.parse(text)
      if (isConfig(config, this.options.folders)) {
        const { removed, cleaned } = readInfo(config)
        const folder = this.options.fixedFolder?.path() ?? config.folder
        return { ...config, folder, removed, cleaned }
      }
    } catch {
      // Wie bei einem unbrauchbaren Inhalt: Der Abgleich ist neu einzurichten, Daten hängen nicht daran.
    }
    return undefined
  }

  private saveConfig(config: SyncConfig): void {
    this.options.store.writeConfig(JSON.stringify(config))
  }

  private reset(): void {
    this.incoming.clear()
    this.names.clear()
    this.devices = []
    this.readable.clear()
    this.seen = undefined
    this.ownFilesChecked = false
    this.checkedAt = undefined
    this.unreadable = 0
    this.rejected = undefined
  }

  private status(state: SyncStateName, config?: SyncConfig, message?: string): SyncStatus {
    const ready = this.applicable(config)
    const canApply = state === 'ready' || state === 'update'
    return {
      state, folder: config?.folder, checkedAt: this.checkedAt, message,
      incoming: canApply ? ready.length : 0,
      offer: canApply && ready.length > 0 ? {
        devices: [...new Set(ready.map(({ device }) => this.names.get(device) ?? unknownName))],
        records: ready.reduce((sum, { records }) => sum + records.length, 0), id: this.tagsOf(ready)
      } : undefined,
      waiting: this.incoming.size - ready.length + this.unreadable,
      open: this.seen?.open ?? 0,
      otherDevices: this.devices
    }
  }

  /** Gelesene Pakete, deren Vorgänger alle schon da sind. */
  private applicable(config?: SyncConfig): SyncPackage[] {
    const known = { ...config?.known }
    const found: SyncPackage[] = []
    let open = [...this.incoming.values()]
    for (;;) {
      const waiting = open.filter((entry) => {
        const isReady = entry.seq === (known[entry.device] ?? 0) + 1
          && Object.entries(entry.known).every(([device, seq]) => (known[device] ?? 0) >= seq)
        if (isReady) {
          known[entry.device] = entry.seq
          found.push(entry)
        }
        return !isReady
      })
      if (waiting.length === open.length) return found
      open = waiting
    }
  }

  private tagsOf(packages: SyncPackage[]): string {
    return packages.map(({ device, seq }) => `${device}:${seq}`).sort().join()
  }

  private async loadKey(config: SyncConfig): Promise<Buffer | undefined> {
    if (!this.key && config.key) {
      const key = await this.options.keys.reveal(config.key)
      if (key) this.key = Buffer.from(key, 'base64')
    }
    return this.key
  }

  private requireFolders(): SyncFolders {
    if (!this.options.folders) throw new Error('Auf diesem Gerät geht der Abgleich nur über einen Server.')
    return this.options.folders
  }

  private filesAt({ folder, access }: SyncPlace): SyncFiles {
    if (!isRemotePlace(folder)) return this.requireFolders().open(folder, this.options.fixedFolder?.shared)
    if (!access) throw new SyncPlaceError('Der Zugang zum Server fehlt. Sie brauchen einen neuen Verbindungscode.')
    return new RemoteFiles(folder, access, this.options.fetch ?? fetch)
  }

  private async placeOf({ folder, access }: SyncConfig, key: Buffer | undefined): Promise<SyncPlace> {
    const opened = access && key ? await unseal(key, accessPlace, Buffer.from(access, 'base64')) : undefined
    return { folder, access: opened?.toString('utf8') }
  }

  /** Wartet nicht auf einen Fehler, sondern meldet ihn als Zustand; weiterarbeiten geht immer. */
  private async guarded(config: SyncConfig, action: () => Promise<SyncStatus>): Promise<SyncStatus> {
    try {
      const status = await action()
      this.lastFailure = undefined
      return status
    } catch (error) {
      const { code, message } = error as NodeJS.ErrnoException
      const isFileProblem = typeof code === 'string' && !code.startsWith('SQLITE') && !code.startsWith('ERR_')
      // Sonst stünde ein getrenntes Laufwerk alle paar Minuten im Protokoll.
      if (message !== this.lastFailure) this.options.onFailure?.('check', error)
      this.lastFailure = message
      if (error instanceof NewerVersionError) return this.status('update', config, message)
      if (!isFileProblem) return this.status('error', config, message)
      return this.status('unreachable', config, error instanceof SyncPlaceError ? message
        : code === 'ENOSPC' ? 'Im gemeinsamen Ordner ist kein Speicherplatz mehr frei.' : undefined)
    }
  }

  /** Legt eigene Änderungen ab und liest fremde, übernimmt sie aber noch nicht. */
  check(): Promise<SyncStatus> {
    return this.serial(() => this.exchange(true))
  }

  private async exchange(cleansUp = false): Promise<SyncStatus> {
    const config = this.readConfig()
    if (!config) return { ...this.status('off'), wasSynced: readSyncIdentity(this.database) !== undefined }
    return this.guarded(config, async () => {
      if (this.seen && this.seen.database !== this.database) this.reset()
      const key = await this.loadKey(config)
      if (!key) return this.status('locked', config)
      const identity = readSyncIdentity(this.database)
      if (identity?.tree !== config.tree || identity.device !== config.device
        || Object.entries(config.known).some(([device, seq]) => (identity.known[device] ?? 0) < seq)) {
        return this.status('diverged', config)
      }
      const files = this.filesAt(await this.placeOf(config, key))
      const header = await readHeader(files)
      if (!header) return this.status('unreachable', config, 'Dort fehlt die Datei „abgleich.json“.')
      if (header.tree !== config.tree) return this.status('replaced', config)

      const folder = new SyncFolder(files, config.tree, key)
      const content = await this.readFolder(folder, config)
      // Auch ein entferntes Gerät legt seine Änderungen noch ab, damit sie beim erneuten Verbinden dabei sind.
      if (!await this.writeOwn(folder, config, identity.known[config.device] ?? 0, content)) return this.status('diverged', config)
      if (config.removed.includes(config.device)) {
        return this.status('outdated', config, `${this.selfName} wurde aus dem Abgleich entfernt.`)
      }
      const newer = await this.readOthers(folder, config, content)
      await this.writeOwnInfo(folder, config, content)
      if (this.missesDeleted(config, content)) {
        return this.status('outdated', config, `${this.selfName} war nicht dabei, als ältere Änderungen aufgeräumt wurden.`)
      }
      if (this.rejected && this.rejected.packages === this.tagsOf(this.applicable(config))) {
        throw new Error(this.rejected.message)
      }
      this.checkedAt = new Date().toISOString()
      if (cleansUp && !newer) await this.cleanUp(folder, config, content)
      return this.status(newer ? 'update' : 'ready', config, newer ? new NewerVersionError().message : undefined)
    })
  }

  /** Liefert false, wenn der Ordner eigene Pakete enthält, die nicht aus diesem Bestand stammen. */
  private async writeOwn(folder: SyncFolder, config: SyncConfig, last: number, content: FolderContent): Promise<boolean> {
    const { device } = config
    const present = new Set(content.packages.get(device))
    const highest = Math.max(0, ...present)
    if (highest > last) return false
    if (!this.ownFilesChecked && highest > 0) {
      const entry = await folder.readPackage(device, highest)
      if (entry !== undefined && !isOwnPackage(this.database, entry as SyncPackage)) return false
      this.ownFilesChecked = entry !== undefined
    }
    this.updateOpen(config)
    const { known } = readSyncIdentity(this.database)!
    // Aufgeräumte Pakete fehlen zu Recht. Geht auch der Gesamtstand verloren, entsteht er aus dem Bestand neu.
    for (let seq = (config.cleaned[device] ?? 0) + 1; seq <= (known[device] ?? 0); seq++) {
      if (!present.has(seq)) await folder.writePackage(device, seq, readOwnPackage(this.database, device, seq))
    }
    this.rememberKnown(config, known)
    return true
  }

  private async readFolder(folder: SyncFolder, config: SyncConfig): Promise<FolderContent> {
    const content: FolderContent = { infos: new Map(), packages: new Map(), stands: new Map() }
    for (const device of await folder.listDevices()) {
      const info = await folder.readInfo(device)
      content.infos.set(device, info)
      content.packages.set(device, await folder.listPackages(device))
      content.stands.set(device, await folder.listStands(device))
      if (info?.name) this.names.set(device, info.name)
    }
    const infos = [...content.infos.values()].filter((info) => info !== undefined)
    const removed = [...new Set([...config.removed, ...infos.flatMap((info) => info.removed)])].sort()
    const cleaned = highest(config.cleaned, ...infos.map((info) => info.cleaned))
    if (JSON.stringify([removed, readInfo({ cleaned }).cleaned]) !== JSON.stringify([config.removed, config.cleaned])) {
      Object.assign(config, { removed, cleaned: readInfo({ cleaned }).cleaned })
      this.saveConfig(config)
    }
    this.devices = [...content.infos].filter(([device]) => device !== config.device && !removed.includes(device))
      .map(([id, info]) => ({ id, name: this.names.get(id) ?? unknownName, seenAt: info?.seenAt }))
    return content
  }

  /** Teilt den anderen mit, was dieses Gerät übernommen hat; nur dann dürfen sie es löschen. */
  private async writeOwnInfo(folder: SyncFolder, config: SyncConfig, { infos }: FolderContent, stand?: DeviceInfo['stand']): Promise<void> {
    const { [config.device]: _own, ...known } = config.known
    const current = infos.get(config.device)
    const info = readInfo({
      name: this.options.deviceName, known, seenAt: new Date().toISOString().slice(0, 10),
      removed: config.removed, cleaned: config.cleaned, stand: stand ?? current?.stand
    })
    this.names.set(config.device, this.options.deviceName)
    if (JSON.stringify(info) === JSON.stringify(current)) return
    await folder.writeInfo(config.device, info)
    infos.set(config.device, info)
  }

  /** Ob gelöschte Pakete anderer Geräte hier noch fehlen. */
  private missesDeleted(config: SyncConfig, { packages }: FolderContent): boolean {
    return Object.entries(config.cleaned).some(([device, last]) => {
      const files = new Set(packages.get(device))
      for (let seq = (config.known[device] ?? 0) + 1; seq <= last; seq++) {
        if (!files.has(seq) && !this.incoming.has(`${device}:${seq}`)) return true
      }
      return false
    })
  }

  private async isReadable(folder: SyncFolder, { device, number, known }: StandRef): Promise<boolean> {
    const tag = `${device}:${number}`
    if (this.readable.has(tag)) return true
    try {
      const stand = await folder.readStand(device, number)
      assertStand(stand, currentSchemaVersion)
      if (stand.tree !== folder.tree || JSON.stringify(readInfo(stand).known) !== JSON.stringify(known)) return false
      this.readable.add(tag)
      return true
    } catch {
      return false
    }
  }

  /** Scheitert das Aufräumen, läuft der Abgleich trotzdem weiter; es folgt dann beim nächsten Mal. */
  private async cleanUp(folder: SyncFolder, config: SyncConfig, content: FolderContent): Promise<void> {
    try {
      const own = { device: config.device, known: config.known, removed: config.removed }
      const from = this.options.cleanUpFrom ?? defaultCleanUpFrom
      const planWith = (best?: StandRef) => planCleanUp(own, content, best, from)
      let [best] = listStands(content)
      let plan = planWith(best)
      if (best && (plan.writeStand || plan.packages.length > 0 || plan.stands.length > 0)) {
        best = undefined!
        for (const stand of listStands(content)) {
          if (await this.isReadable(folder, stand)) {
            best = stand
            break
          }
        }
        plan = planWith(best)
      }
      // Auch zwei Stände können zusammen ausreichen und einzeln nicht; ein neues Gerät braucht einen vollständigen.
      if (plan.writeStand || !covers(best?.known ?? {}, config.cleaned)) {
        const number = Math.max(0, ...content.stands.get(config.device) ?? []) + 1
        const stand = createStand(this.database)
        await folder.writeStand(config.device, number, stand)
        const known = readInfo(stand).known!
        if (!await this.isReadable(folder, { device: config.device, number, known })) return
        await this.writeOwnInfo(folder, config, content, { number, known })
        this.options.onSuccess?.('stand', { packages: stand.packages.length })
        return
      }
      if (Object.entries(plan.cleaned).some(([device, seq]) => seq > (config.cleaned[device] ?? 0))) {
        config.cleaned = readInfo({ cleaned: highest(config.cleaned, plan.cleaned) }).cleaned
        this.saveConfig(config)
        await this.writeOwnInfo(folder, config, content)
      }
      for (const [device, seq] of plan.packages) await folder.deletePackage(device, seq)
      for (const [device, number] of plan.stands) await folder.deleteStand(device, number)
      for (const device of plan.devices) await folder.deleteDevice(device)
      if (plan.packages.length > 0) this.options.onSuccess?.('clean-up', { packages: plan.packages.length })
    } catch (error) {
      this.options.onFailure?.('clean-up', error)
    }
  }

  private rememberKnown(config: SyncConfig, known: Record<string, number>): void {
    const isNew = Object.entries(known).some(([device, seq]) => config.known[device] !== seq)
    config.known = known
    if (isNew) this.saveConfig(config)
  }

  /** Hält eigene Änderungen fest; ohne Schreibzugriff seit dem letzten Mal gibt es nichts zu tun. */
  private updateOpen(config: SyncConfig, conflicts?: number): void {
    const { database } = this
    if (conflicts === undefined && this.seen?.mark === changeMark(database)) return
    const open = (conflicts ?? listConflicts(database).length) + findPossibleDuplicates(database, config.notDuplicates).length
    this.seen = { database, mark: changeMark(database), open }
  }

  /** Liefert true, wenn ein Gerät eine neuere Programmversion nutzt. */
  private async readOthers(folder: SyncFolder, config: SyncConfig, { packages }: FolderContent): Promise<boolean> {
    let newer = false
    this.unreadable = 0
    for (const [device, files] of packages) {
      if (device === config.device) continue
      for (const seq of files.filter((number) => number > (config.known[device] ?? 0))) {
        const tag = `${device}:${seq}`
        if (this.incoming.has(tag)) continue
        const entry = await folder.readPackage(device, seq)
        if (entry === undefined) {
          this.unreadable++
          continue
        }
        try {
          assertPackage(entry, currentSchemaVersion)
        } catch (error) {
          if (!(error instanceof NewerVersionError)) throw error
          newer = true
          break
        }
        if (entry.device !== device || entry.seq !== seq || entry.tree !== folder.tree) {
          throw new Error('Eine Datei im gemeinsamen Ordner liegt am falschen Platz.')
        }
        this.incoming.set(tag, entry)
      }
    }
    return newer
  }

  /** Übernimmt die gelesenen Änderungen. Die Oberfläche ruft das nur auf, wenn kein Formular offen ist. */
  apply(): Promise<SyncStatus> {
    return this.serial(async () => {
      const config = this.readConfig()
      // Dazwischen kann der Bestand ausgetauscht worden sein; dann entscheidet der nächste Durchlauf neu.
      if (!config || !this.seen || this.seen.database !== this.database) return this.exchange()
      return this.guarded(config, async () => {
        const packages = this.applicable(config)
        if (packages.length > 0) {
          await this.backupOfToday()
          const { conflicts } = this.merge(packages)
          for (const { device, seq } of packages) this.incoming.delete(`${device}:${seq}`)
          this.rememberKnown(config, readSyncIdentity(this.database)!.known)
          this.updateOpen(config, conflicts.length)
          this.options.onSuccess?.('merge', { packages: packages.length, open: this.seen?.open ?? 0 })
        }
        return this.status('ready', config)
      })
    })
  }

  private merge(packages: SyncPackage[]): ReturnType<typeof mergePackages> {
    try {
      return mergePackages(this.database, packages)
    } catch (error) {
      this.rejected = { packages: this.tagsOf(packages), message: (error as Error).message }
      throw error
    }
  }

  private async backupOfToday(): Promise<void> {
    let removeOld: () => void
    try {
      removeOld = await this.options.store.backUpDaily(this.database)
    } catch (cause) {
      // Der Fehler betrifft den eigenen Datenträger, nicht den gemeinsamen Ordner.
      throw new Error('Vor dem Übernehmen ließ sich keine Sicherung anlegen. Ist im Datenordner genug Platz frei?', { cause })
    }
    removeOld()
  }

  /** Vor jedem Schritt, der den ganzen Bestand betrifft. */
  private backupBefore(): Promise<string> {
    return this.options.store.backUpBefore(this.database)
  }

  selectFolder(selected: string): Promise<SyncSelection> {
    return this.serial(async () => {
      const folders = this.requireFolders()
      if (!this.options.fixedFolder && folders.holdsDatabase(selected)) {
        throw new Error('Das ist der Datenordner der App. Bitte einen Ordner wählen, den Ihr Cloud-Dienst überträgt.')
      }
      const { folder, header } = await folders.locate(selected)
      this.selection = { folder }
      return { folder, exists: header !== undefined }
    })
  }

  /** Wie „selectFolder“, nur liegt der Ort auf einem eigenen Server. */
  selectServer(code: string): Promise<SyncSelection> {
    return this.serial(async () => {
      const place = parseConnectionCode(code)
      const header = await readHeader(this.filesAt(place))
      this.selection = place
      return { folder: place.folder, exists: header !== undefined }
    })
  }

  private async sealAccess({ access }: SyncPlace, key: Buffer): Promise<string | undefined> {
    return access && (await seal(key, accessPlace, Buffer.from(access))).toString('base64')
  }

  private async connect(
    place: SyncPlace, config: Omit<SyncConfig, 'key' | 'folder' | 'access' | 'salt'>, key: Buffer, salt: Buffer
  ): Promise<void> {
    this.reset()
    this.key = key
    this.saveConfig({
      ...config, folder: place.folder, access: await this.sealAccess(place, key), salt: salt.toString('base64'),
      key: await this.options.keys.protect(key.toString('base64'))
    })
  }

  /** Nimmt einen neuen Verbindungscode an, wenn der bisherige widerrufen wurde oder der Server umgezogen ist. */
  renewAccess(code: string): Promise<SyncStatus> {
    return this.serial(async () => {
      const config = this.readConfig()
      const key = config && await this.loadKey(config)
      if (!config || !key || !isRemotePlace(config.folder)) throw new Error('Der Abgleich mit einem Server ist gerade nicht bereit.')
      const place = parseConnectionCode(code)
      const header = await readHeader(this.filesAt(place))
      if (!header || !await isKeyFor(key, header)) throw new Error('Auf diesem Server liegt ein anderer Abgleich.')
      this.saveConfig({ ...config, folder: place.folder, access: await this.sealAccess(place, key) })
      return this.exchange()
    })
  }

  /** Macht den Bestand dieses Geräts zur Grundlage. Der Kopf entsteht zuletzt, wenn alles andere vollständig ist. */
  private async publish(place: SyncPlace, key: Buffer, salt: Buffer): Promise<SyncSetupResult> {
    const { database } = this
    if (countPeople(database) === 0) {
      throw new Error('Dieser Stammbaum ist noch leer. Bitte auf dem Gerät beginnen, auf dem Ihre Daten liegen.')
    }
    const backupPath = await this.backupBefore()
    const device = randomUUID()
    const { tree, adjusted } = beginTree(database, device)
    try {
      const files = this.filesAt(place)
      const folder = new SyncFolder(files, tree, key)
      const { known } = readSyncIdentity(database)!
      if (known[device]) await folder.writePackage(device, 1, readOwnPackage(database, device, 1))
      await folder.writeInfo(device, readInfo({ name: this.options.deviceName, known: {} }))
      await writeHeader(files, key, tree, salt)
      await this.connect(place, { tree, device, known, removed: [], cleaned: {}, notDuplicates: [] }, key, salt)
    } catch (error) {
      stopSync(database)
      throw error
    }
    this.selection = undefined
    this.options.onSuccess?.('setup', { adjusted })
    return { status: await this.exchange(), people: countPeople(database), adjusted, backupPath }
  }

  setUp(password: string): Promise<SyncSetupResult> {
    return this.serial(async () => {
      const place = this.requireSelection()
      if (password.length < minPasswordLength) {
        throw new Error(`Das Kennwort braucht mindestens ${minPasswordLength} Zeichen.`)
      }
      const files = this.filesAt(place)
      await files.prepare()
      if (await readHeader(files)) throw new Error('In diesem Ordner liegt inzwischen ein Abgleich. Bitte den Ordner erneut auswählen.')
      const salt = newSalt()
      return this.publish(place, await deriveKey(password, salt), salt)
    })
  }

  private requireSelection(): SyncPlace {
    if (!this.selection) throw new Error('Bitte zuerst einen Ordner auswählen.')
    return this.selection
  }

  /** Ob der Abgleich unmittelbar über einen Server läuft; nur dann gibt es Bilder von dort. */
  usesServer(): boolean {
    const config = this.readConfig()
    return config !== undefined && isRemotePlace(config.folder)
  }

  /**
   * Holt ein Bild vom Server. Es wartet nicht auf einen laufenden Abgleich, denn es berührt die Datenbank nicht.
   * Ist der Server nicht erreichbar, endet das mit einem „SyncPlaceError“.
   */
  async loadPicture(mediaId: string): Promise<Picture> {
    const config = this.readConfig()
    if (!config || !isRemotePlace(config.folder)) {
      return { problem: 'Diese Bilder holt die App nur, wenn sie direkt mit Ihrem Server verbunden ist.' }
    }
    const key = await this.loadKey(config)
    if (!key) return { problem: 'Bitte zuerst in den Einstellungen das Kennwort des Abgleichs eingeben.' }
    const sealed = await this.filesAt(await this.placeOf(config, key)).read(`${picturePath}${mediaId}`)
    return sealed ? openPicture(key, mediaId, sealed)
      : { problem: 'Der Server braucht eine neuere Version, um Bilder abzugeben.' }
  }

  /** Bringt ein neues Foto auf den Server. Wie beim Lesen wartet es nicht auf einen laufenden Abgleich. */
  async sendPhoto(file: string, photo: Buffer): Promise<void> {
    const config = this.readConfig()
    const key = config && isRemotePlace(config.folder) ? await this.loadKey(config) : undefined
    if (!config || !key) throw new SyncPlaceError('Das Handy ist nicht mit Ihrem Server verbunden.')
    const files = this.filesAt(await this.placeOf(config, key)) as RemoteFiles
    if (!await files.put(`${photoPath}${file}`, await sealPhoto(key, file, photo))) {
      throw new SyncPlaceError('Der Server braucht eine neuere Version, um Fotos anzunehmen.', undefined, 404)
    }
  }

  /** Für ein weiteres eigenes Gerät, das den Schlüssel statt des Kennworts bekommt. */
  shareKey(): Promise<string> {
    return this.serial(async () => {
      const config = this.readConfig()
      const key = config && await this.loadKey(config)
      if (!key) throw new Error('Bitte zuerst den Geräteabgleich auf dem Server einrichten.')
      return key.toString('base64')
    })
  }

  /** Statt des Kennworts geht auch der Schlüssel selbst. Ohne beides gilt der vorhandene Schlüssel. */
  private async openHeader(files: SyncFiles, password?: string | Buffer): Promise<{ header: SyncHeader; key: Buffer }> {
    const header = await readHeader(files)
    if (!header) throw new Error('In diesem Ordner liegt kein Abgleich.')
    const config = this.readConfig()
    const key = typeof password === 'object' ? password
      : password ? await deriveKey(password, header.salt) : config && await this.loadKey(config)
    if (!key || !await isKeyFor(key, header)) {
      throw new Error(password ? wrongPassword : 'Für diesen Abgleich wird das Kennwort gebraucht.')
    }
    return { header, key }
  }

  /**
   * Ersetzt den Bestand dieses Geräts durch den aus dem Ordner: beim Einrichten eines weiteren Geräts, nach
   * dem Wiederherstellen einer Sicherung und wenn ein anderes Gerät seinen Stand für alle festgelegt hat.
   */
  join(password?: string | Buffer): Promise<SyncSetupResult> {
    return this.serial(async () => {
      // Was seit dem letzten Durchlauf geändert wurde, soll im Ordner liegen, bevor der Bestand ersetzt wird.
      if (!this.selection) await this.exchange()
      const previous = this.readConfig()
      const place = this.selection ?? (previous ? await this.placeOf(previous, this.key) : this.requireSelection())
      const location = this.filesAt(place)
      const { header: { tree, salt }, key } = await this.openHeader(location, password)
      const files = new SyncFolder(location, tree, key)
      const { stand, known: included, content, infos, cleaned } = await this.findStand(files)
      // Dieses Gerät erhält eine neue Kennung; die alte hielte sonst das Aufräumen auf.
      const removed = [...new Set([
        ...infos.flatMap((info) => info.removed), ...previous?.tree === tree ? [...previous.removed, previous.device] : []
      ])].sort()
      const packages: unknown[] = []
      for (const [device, seqs] of content.packages) {
        for (const seq of seqs.filter((number) => number > (included[device] ?? 0))) {
          const entry = await files.readPackage(device, seq)
          if (entry === undefined) throw new Error(incompleteFolderMessage)
          packages.push(entry)
        }
      }
      if (packages.length === 0 && !stand) throw new Error(incompleteFolderMessage)
      const { database } = this
      const backupPath = countPeople(database) > 0 ? await this.backupBefore() : undefined
      const device = randomUUID()
      replaceTree(database, tree, device, packages, stand, cleaned)
      const { known } = readSyncIdentity(database)!
      await this.connect(place, { tree, device, known, removed, cleaned, notDuplicates: [] }, key, salt)
      this.selection = undefined
      this.options.onSuccess?.('join', { packages: packages.length })
      return { status: await this.exchange(), people: countPeople(database), adjusted: 0, backupPath }
    })
  }

  /** Liest den umfassendsten Gesamtstand, der vollständig übertragen ist und zu dem alle späteren Pakete vorliegen. */
  private async findStand(folder: SyncFolder): Promise<{
    stand?: unknown; known: Known; content: FolderContent; infos: DeviceInfo[]; cleaned: Known
  }> {
    const content: FolderContent = { infos: new Map(), packages: new Map(), stands: new Map() }
    for (const device of await folder.listDevices()) {
      content.infos.set(device, await folder.readInfo(device))
      content.packages.set(device, await folder.listPackages(device))
      content.stands.set(device, await folder.listStands(device))
    }
    const infos = [...content.infos.values()].filter((info) => info !== undefined)
    const { cleaned } = readInfo({ cleaned: highest(...infos.map((info) => info.cleaned)) })
    const isComplete = (known: Known): boolean => Object.entries(cleaned).every(([device, last]) => {
      const files = new Set(content.packages.get(device))
      for (let seq = (known[device] ?? 0) + 1; seq <= last; seq++) if (!files.has(seq)) return false
      return true
    })
    for (const { device, number, known } of listStands(content).filter((entry) => isComplete(entry.known))) {
      const stand = await folder.readStand(device, number)
      if (stand !== undefined) return { stand, known, content, infos, cleaned }
    }
    return { known: {}, content, infos, cleaned }
  }

  /** Nimmt ein anderes Gerät aus der Liste, damit niemand mehr auf es wartet. Seine Änderungen bleiben erhalten. */
  removeDevice(device: string): Promise<SyncStatus> {
    return this.serial(async () => {
      const config = this.requireConnected()
      if (!this.devices.some(({ id }) => id === device)) throw new Error('Dieses Gerät steht nicht mehr in der Liste.')
      this.saveConfig({ ...config, removed: [...config.removed, device].sort() })
      return this.exchange()
    })
  }

  /** Legt den Stand dieses Geräts für alle fest; die anderen fragen vor dem Übernehmen nach. */
  publishForAll(password?: string): Promise<SyncSetupResult> {
    return this.serial(async () => {
      const config = this.readConfig()
      if (!config) throw new Error('Der Geräteabgleich ist nicht eingerichtet.')
      const place = await this.placeOf(config, await this.loadKey(config))
      const { header, key } = await this.openHeader(this.filesAt(place), password)
      return this.publish(place, key, header.salt)
    })
  }

  private async unlockedKey(config: SyncConfig, password: string): Promise<Buffer> {
    if (!isRemotePlace(config.folder)) return (await this.openHeader(this.filesAt({ folder: config.folder }), password)).key
    // Den Server erreicht das Gerät erst mit dem Zugang, und den öffnet nur dieser Schlüssel.
    const key = await deriveKey(password, Buffer.from(config.salt!, 'base64'))
    if (!(await this.placeOf(config, key)).access) throw new Error(wrongPassword)
    return key
  }

  unlock(password: string): Promise<SyncStatus> {
    return this.serial(async () => {
      const config = this.readConfig()
      if (!config) throw new Error('Der Geräteabgleich ist nicht eingerichtet.')
      const key = await this.unlockedKey(config, password)
      this.key = key
      this.saveConfig({ ...config, key: await this.options.keys.protect(key.toString('base64')) })
      return this.exchange()
    })
  }

  /** Beendet den Abgleich nur hier; Stammbaum und gemeinsamer Ordner bleiben. */
  leave(): Promise<SyncStatus> {
    return this.serial(async () => {
      await this.signOff()
      stopSync(this.database)
      this.options.store.removeConfig()
      this.reset()
      this.key = undefined
      this.selection = undefined
      return this.exchange()
    })
  }

  /** Meldet dieses Gerät ab. Ist der Ordner nicht erreichbar, lässt es sich später auf einem anderen entfernen. */
  private async signOff(): Promise<void> {
    const { state } = await this.exchange()
    const config = this.readConfig()
    if (!config || !this.key || !['ready', 'update', 'error'].includes(state)) return
    try {
      const folder = new SyncFolder(this.filesAt(await this.placeOf(config, this.key)), config.tree, this.key)
      config.removed = [...config.removed, config.device].sort()
      await this.writeOwnInfo(folder, config, await this.readFolder(folder, config))
    } catch (error) {
      this.options.onFailure?.('sign-off', error)
    }
  }

  /** Nur ein abgeglichener Bestand hat Widersprüche; ein ausgetauschter darf hier nichts festhalten. */
  private requireConnected(): SyncConfig {
    const config = this.readConfig()
    if (!config || !this.seen || this.seen.database !== this.database) {
      throw new Error('Der Geräteabgleich ist gerade nicht bereit.')
    }
    return config
  }

  listOpen(): Promise<OpenConflicts> {
    return this.serial(() => {
      const config = this.requireConnected()
      const { database } = this
      return {
        conflicts: describeConflicts(database, listConflicts(database), (device) =>
          device === config.device ? this.selfName : this.names.get(device) ?? 'Anderes Gerät'),
        duplicates: findPossibleDuplicates(database, config.notDuplicates)
      }
    })
  }

  decide(decision: ConflictDecision): Promise<void> {
    return this.serial(() => {
      const config = this.requireConnected()
      const { database } = this
      if (decision.kind === 'not-duplicate') {
        this.saveConfig({ ...config, notDuplicates: [...new Set([...config.notDuplicates, String(decision.key)])] })
        this.seen!.mark = ''
      } else if (decision.kind === 'value') {
        resolveValue(database, decision.table as SyncTableName, decision.id, decision.group, decision.value)
      } else {
        resolveDeletion(database, decision.table as SyncTableName, decision.id, decision.keep === true)
      }
    })
  }

  /** Legt beim Beenden noch eigene Änderungen ab, hält das Schließen aber nicht lange auf. */
  async finish(timeoutMs = 5000): Promise<void> {
    if (!this.readConfig()) return
    let timer: NodeJS.Timeout | undefined
    await Promise.race([
      this.serial(() => this.exchange()).catch(() => undefined),
      new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs) })
    ])
    clearTimeout(timer)
  }
}
