import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import { assertExportOptions, createGedcomExport } from '../main/gedcom-export'
import { checkImport, databaseRequests, runImport, type PendingImport, type Requests } from '../main/requests'
import type { BackupReport, GedcomExportOptions, GedcomExportReport, Media, OfflinePictures, SyncStatus } from '../shared/types'
import { asMain, packBackup, unpackBackup } from './backup'
import type { Host } from './host'
import { cleanPhoto } from '../renderer/src/clean-photo'
import { createPhotos } from './photos'
import { createPictures, type PictureStore } from '../main/picture-cache'
import { shrinkPicture } from './pictures'
import type { WasmDatabase } from './sqlite'
import { mobileSync } from './sync'

export interface Download<Report> {
  report: Report
  content: Uint8Array
}

/** Wo die Datenbank liegt. */
export interface Store {
  readonly sqlite3: Sqlite3Static
  readonly database: WasmDatabase
  /** Ersetzt den ganzen Bestand; bei einem Fehler bleibt der bisherige. */
  replace(staged: WasmDatabase): void
  /** Was sich der Geräteabgleich außerhalb der Datenbank merkt; so wandert es nicht mit Sicherungen. */
  readonly syncConfig: SyncConfigFile
  readonly pictures: PictureStore
  /** Eigene Fotos, die noch auf den Server warten; anders als „pictures“ nicht zu ersetzen. */
  readonly photos: PictureStore
}

export interface SyncConfigFile {
  read(): string | undefined
  /** Danach steht die alte oder die neue Fassung vollständig da, auch nach einem Abbruch. */
  write(text: string): void
  remove(): void
}

const today = (): string => new Date().toISOString().slice(0, 10)
/** Ein Protokoll gibt es hier nicht. */
const log = { run: async <T>(_module: string, _event: string, action: () => T | Promise<T>): Promise<T> => action() }

/** Beantwortet die Kanäle der Oberfläche ohne Server; Dateien kommen und gehen als Bytes. */
export function mobileRequests(store: Store, host: Host): Requests {
  let pending: PendingImport | undefined
  const database = () => asMain(store.database)
  const sync = mobileSync(store, host)
  const photos = createPhotos({
    database, store: store.photos, send: (file, photo) => sync.service.sendPhoto(file, photo), clean: cleanPhoto
  })
  const pictures = createPictures({
    database, store: store.pictures, load: (id) => sync.service.loadPicture(id), local: photos.read, shrink: shrinkPicture
  })
  /** Ist der Server erreichbar, gehen danach die wartenden Fotos hinaus. Der Abgleich selbst wartet nicht darauf. */
  const sendingAfter = (channel: 'sync:check' | 'sync:apply') => async (...args: unknown[]): Promise<SyncStatus> => {
    const status = await sync.requests[channel](...args) as SyncStatus
    if (status.state === 'ready') void photos.send()
    return status
  }
  /** Danach gilt vielleicht ein anderer Stammbaum. Ein Fehler beim Aufräumen macht den Schritt selbst nicht ungültig. */
  const tidyAfter = (channel: 'sync:pair' | 'sync:join') => async (...args: unknown[]): Promise<unknown> => {
    const result = await sync.requests[channel](...args)
    await pictures.tidy().catch(() => undefined)
    return result
  }
  return {
    ...databaseRequests(database),
    ...sync.requests,
    'sync:pair': tidyAfter('sync:pair'),
    'sync:join': tidyAfter('sync:join'),
    'sync:check': sendingAfter('sync:check'),
    'sync:apply': sendingAfter('sync:apply'),
    'media:preview': pictures.preview,
    'media:keep': pictures.keep,
    'media:offline': async (): Promise<OfflinePictures> => ({ ...await pictures.overview(), ...await photos.overview() }),
    'media:add-photo': async (media: Media, bytes: Uint8Array): Promise<Media> => {
      const saved = await photos.add(media, bytes)
      // Verkleinert bleibt es auch nach dem Senden auf dem Handy. Ohne Platz dafür gibt es weiter das wartende Foto.
      await pictures.keep(saved.id).catch(() => undefined)
      void photos.send()
      return saved
    },
    'media:clear-offline': pictures.clear,
    'gedcom:select': (fileName: string, bytes: Uint8Array) => {
      pending = undefined
      // Den Pfad der Datei verrät der Browser nicht; eine eigene Kennung ersetzt ihn.
      const checked = checkImport(database(), crypto.randomUUID(), fileName, Buffer.from(bytes))
      pending = checked.pending
      return checked.preview
    },
    'gedcom:import': async (id: string, allowPartial: boolean, choices: Record<string, string>) => {
      const report = await runImport(database(), log, pending, id, allowPartial, choices)
      pending = undefined
      return report
    },
    'gedcom:export': (options: GedcomExportOptions, acceptLosses: unknown): Download<GedcomExportReport> => {
      assertExportOptions(options)
      const { text, ...check } = createGedcomExport(database(), options, acceptLosses === true)
      return { report: { filePath: `stammbaum-${today()}.ged`, ...check }, content: new TextEncoder().encode(text) }
    },
    'backup:create': async (): Promise<Download<BackupReport>> => {
      const { archive, manifest } = await packBackup(store.sqlite3, store.database)
      return {
        report: {
          fileName: `ancestry-bonsai-${today()}.abk`, people: manifest.personCount,
          createdAt: manifest.createdAt, sha256: manifest.sha256
        },
        content: archive
      }
    },
    'backup:restore': async (_fileName: string, bytes: Uint8Array) => {
      const { staged, people, createdAt } = await unpackBackup(store.sqlite3, bytes)
      try {
        await sync.service.serial(() => store.replace(staged))
      } finally {
        staged.close()
      }
      pending = undefined
      await pictures.tidy().catch(() => undefined)
      return { people, createdAt }
    }
  }
}
