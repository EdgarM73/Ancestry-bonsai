import type Database from 'better-sqlite3'
import { findMedia } from '../main/media-db'
import { maxPictureBytes, toPreview, type Picture } from '../main/sync-pictures'
import { SyncPlaceError } from '../main/sync-remote'
import type { MediaPreview, OfflinePictures, StoredPicture, WaitingPhotos } from '../shared/types'

/** Kleine Dateien neben der Datenbank. Sie gehören in keine Sicherung, denn der Server hat die Originale. */
export interface PictureStore {
  names(): Promise<string[]>
  read(name: string): Promise<Uint8Array | undefined>
  write(name: string, content: Uint8Array): Promise<void>
  remove(name: string): Promise<void>
}

export interface PictureSource {
  database: () => Database.Database
  load: (mediaId: string) => Promise<Picture>
  /** Ein eigenes Foto, das noch auf den Server wartet. */
  local?: (file: string) => Promise<Picture | undefined>
  store: PictureStore
  /** Verkleinert für den Bildschirm; undefined, wenn das Original bleiben soll. */
  shrink?: (bytes: Uint8Array, type: string) => Promise<{ type: string; bytes: Uint8Array } | undefined>
}

/** So lange fragt die Vorschau nicht erneut, wenn der Server nicht antwortet. Sonst wartete unterwegs jedes Bild einzeln. */
const pauseMs = 60_000

/** Kurzer Prüfwert des Dateinamens: Zeigt das Medium auf eine andere Datei, gilt das gespeicherte Bild nicht mehr. */
function hashOf(text: string): string {
  let hash = 0x811c9dc5
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0
  return hash.toString(16).padStart(8, '0')
}

/** Kennung, Prüfwert, Bildtyp und Länge. Nach einem Abbruch stimmt die Länge nicht, dann zählt die Datei nicht. */
const startOf = (id: string, file: string): string => `${id}.${hashOf(file)}.`
const nameOf = (start: string, type: string, length: number): string => `${start}${type.replace('image/', '')}.${length}`

export function createPictures({ database, load, local, store, shrink }: PictureSource) {
  let queue: Promise<unknown> = Promise.resolve()
  let pause: { until: number; message: string } | undefined
  /** Eins nach dem anderen, damit der Speicher des Handys reicht. */
  const serial = <T>(action: () => Promise<T>): Promise<T> => {
    const result = queue.then(action)
    queue = result.catch(() => undefined)
    return result
  }

  async function readStored(start: string): Promise<Picture | undefined> {
    for (const name of await store.names()) {
      if (!name.startsWith(start)) continue
      const [type, length] = name.slice(start.length).split('.')
      const bytes = await store.read(name)
      if (bytes && bytes.length === Number(length)) return { type: `image/${type}`, bytes: Buffer.from(bytes) }
      await store.remove(name)
    }
    return undefined
  }

  async function fetchPicture(id: string, file: string, patient: boolean): Promise<Picture> {
    let picture = await local?.(file)
    try {
      if (!picture) {
        if (patient && pause && Date.now() < pause.until) return { problem: pause.message }
        picture = await load(id)
        pause = undefined
      }
    } catch (error) {
      if (error instanceof SyncPlaceError) pause = { until: Date.now() + pauseMs, message: error.message }
      throw error
    }
    if ('problem' in picture) return picture
    if (picture.bytes.length > maxPictureBytes) return { problem: 'Das Bild ist für dieses Handy zu groß.' }
    const smaller = await shrink?.(picture.bytes, picture.type).catch(() => undefined)
    if (smaller) picture = { type: smaller.type, bytes: Buffer.from(smaller.bytes) }
    return picture
  }

  /** Entfernt Bilder, deren Medium es nicht mehr gibt oder das jetzt auf eine andere Datei zeigt. */
  async function tidy(): Promise<{ starts: Map<string, string>; stored: Map<string, number> }> {
    const media = database().prepare('SELECT id, file FROM media WHERE deleted_at IS NULL').all() as Array<{ id: string; file: string }>
    const starts = new Map(media.map(({ id, file }) => [startOf(id, file), id]))
    const stored = new Map<string, number>()
    for (const name of await store.names()) {
      const id = starts.get(name.split('.').slice(0, 2).join('.') + '.')
      if (id) stored.set(id, Number(name.split('.')[3]))
      else await store.remove(name)
    }
    return { starts, stored }
  }

  return {
    preview: (mediaId: string): Promise<MediaPreview> => serial(async () => {
      const { file } = findMedia(database(), mediaId)
      const start = startOf(mediaId, file)
      const stored = await readStored(start)
      if (stored) return toPreview(stored)
      const picture = await fetchPicture(mediaId, file, true).catch((error: unknown): Picture => {
        if (error instanceof SyncPlaceError) return { problem: error.message }
        throw error
      })
      // Ist kein Platz mehr, lässt sich das Bild trotzdem ansehen.
      if ('bytes' in picture) await store.write(nameOf(start, picture.type, picture.bytes.length), picture.bytes).catch(() => undefined)
      return toPreview(picture)
    }),
    /** Holt ein Bild für unterwegs; auf ausdrücklichen Wunsch auch während der Pause. */
    keep: (mediaId: string): Promise<StoredPicture> => serial(async () => {
      const { file } = findMedia(database(), mediaId)
      const start = startOf(mediaId, file)
      if (await readStored(start)) return {}
      const picture = await fetchPicture(mediaId, file, false)
      if ('problem' in picture) return picture
      await store.write(nameOf(start, picture.type, picture.bytes.length), picture.bytes)
      return {}
    }),
    overview: (): Promise<Omit<OfflinePictures, keyof WaitingPhotos>> => serial(async () => {
      const { starts, stored } = await tidy()
      return {
        stored: stored.size, bytes: [...stored.values()].reduce((sum, length) => sum + length, 0),
        missing: [...starts.values()].filter((id) => !stored.has(id))
      }
    }),
    tidy: (): Promise<void> => serial(async () => void await tidy()),
    clear: (): Promise<void> => serial(async () => {
      for (const name of await store.names()) await store.remove(name)
    })
  }
}

const [maxEdge, keepBelow] = [1600, 300 * 1024]

/** Ein Kamerabild hat mehrere Megabyte; für den Bildschirm genügt ein Bruchteil. Die Drehung aus der Datei bleibt erhalten. */
export async function shrinkPicture(bytes: Uint8Array, type: string): Promise<{ type: string; bytes: Uint8Array } | undefined> {
  if (bytes.length <= keepBelow) return undefined
  const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type }))
  try {
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
    const context = canvas.getContext('2d')!
    // JPEG kennt keine Durchsicht; ohne Hintergrund würde sie schwarz.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const smaller = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer())
    return smaller.length < bytes.length ? { type: 'image/jpeg', bytes: smaller } : undefined
  } finally {
    image.close()
  }
}
