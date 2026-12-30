import type Database from 'better-sqlite3'
import { saveMedia } from '../main/media-db'
import { maxPictureBytes, type Picture } from '../main/sync-pictures'
import type { SyncPlaceError } from '../main/sync-remote'
import { errorMessage } from '../shared/error-message'
import type { Media, WaitingPhotos } from '../shared/types'
import type { PictureStore } from './pictures'

/** So lange ruht ein Foto, das der Server abgelehnt hat. Sonst ginge es jede Minute von Neuem ganz über die Leitung. */
const pauseMs = 10 * 60_000
/** Das liegt am einzelnen Foto; bei jeder anderen Antwort erginge es den übrigen genauso. */
const refused = [400, 409, 413]

export interface PhotoSource {
  database: () => Database.Database
  /** Ein eigener Ordner: Was hier liegt, gibt es noch nirgends sonst. */
  store: PictureStore
  send: (file: string, photo: Buffer) => Promise<void>
  /** Muss alle Angaben aus der Datei entfernen und sonst scheitern. */
  clean: (bytes: Uint8Array) => Promise<Uint8Array>
}

/**
 * Neue Fotos, die auf den Server warten. Entfernt wird eines erst, wenn der Server es angenommen hat; auch nach dem
 * Löschen seines Mediums oder einem Wechsel des Stammbaums bleibt es liegen, denn beides lässt sich rückgängig machen.
 */
export function createPhotos({ database, store, send, clean }: PhotoSource) {
  let running: Promise<void> | undefined
  let reason: string | undefined
  const pausedUntil = new Map<string, number>()

  /** Hinter dem Namen steht die Länge; nach einem Abbruch beim Schreiben stimmt sie nicht. */
  async function read(file: string): Promise<Buffer | undefined> {
    const name = (await store.names()).find((entry) => entry.startsWith(`${file}.`))
    const bytes = name && await store.read(name)
    return bytes && name === `${file}.${bytes.length}` ? Buffer.from(bytes) : undefined
  }

  async function waiting(): Promise<string[]> {
    const names = await store.names()
    if (names.length === 0) return []
    const files = database().prepare('SELECT file FROM media WHERE deleted_at IS NULL').pluck().all() as string[]
    const used = new Set(files)
    return names.map((name) => name.replace(/\.\d+$/, '')).filter((file) => used.has(file))
  }

  async function sendWaiting(): Promise<void> {
    const files = await waiting()
    const due = files.filter((file) => (pausedUntil.get(file) ?? 0) <= Date.now())
    if (due.length === files.length) reason = undefined
    for (const file of due) {
      const photo = await read(file)
      if (!photo) continue
      try {
        await send(file, photo)
        await store.remove(`${file}.${photo.length}`)
      } catch (error) {
        reason = errorMessage(error)
        const { status } = error as Partial<SyncPlaceError>
        // Ohne Antwort versucht es schon der nächste Abgleich wieder.
        if (!status) return
        const isRefused = refused.includes(status)
        for (const paused of isRefused ? [file] : files) pausedUntil.set(paused, Date.now() + pauseMs)
        if (!isRefused) return
      }
    }
  }

  return {
    /** Legt Foto und Medium zusammen an; scheitert eines, bleibt keines zurück. */
    async add(media: Media, bytes: Uint8Array): Promise<Media> {
      const photo = await clean(bytes)
      const file = `foto-${crypto.randomUUID()}.jpg`
      const name = `${file}.${photo.length}`
      try {
        await store.write(name, photo)
        return saveMedia(database(), { ...media, id: '', file })
      } catch (error) {
        await store.remove(name).catch(() => undefined)
        throw error
      }
    },
    async read(file: string): Promise<Picture | undefined> {
      const bytes = await read(file)
      return bytes && { type: 'image/jpeg', bytes }
    },
    send: (): Promise<void> => running ??= sendWaiting().catch((error: unknown) => { reason = errorMessage(error) }).finally(() => { running = undefined }),
    async overview(): Promise<WaitingPhotos> {
      const count = (await waiting()).length
      return { waiting: count, ...(count > 0 && reason ? { waitingReason: reason } : {}) }
    }
  }
}

/** Mehr hat kaum eine Kamera, und eine größere Zeichenfläche überfordert ältere Handys. */
const maxEdge = 6000

/**
 * Zeichnet das Foto neu, damit Standort, Gerät und alle übrigen Angaben der Kamera wegfallen. Die Drehung bleibt.
 * Gelingt es nicht, gibt es einen Fehler; das Original darf das Handy nie verlassen.
 */
export async function cleanPhoto(bytes: Uint8Array): Promise<Uint8Array> {
  const image = await createImageBitmap(new Blob([new Uint8Array(bytes)])).catch(() => {
    throw new Error('Dieses Bild kann die App nicht lesen. Möglich sind zum Beispiel JPEG, PNG und WebP.')
  })
  try {
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
    const context = canvas.getContext('2d')!
    // JPEG kennt keine Durchsicht; ohne Hintergrund würde sie schwarz.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.92, 0.8, 0.6]) {
      const photo = await canvas.convertToBlob({ type: 'image/jpeg', quality })
      if (photo.type === 'image/jpeg' && photo.size <= maxPictureBytes) return new Uint8Array(await photo.arrayBuffer())
    }
    throw new Error('Das Foto ist zu groß.')
  } finally {
    image.close()
  }
}
