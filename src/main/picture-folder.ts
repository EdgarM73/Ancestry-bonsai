import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { MediaPreview } from '../shared/types'
import { findMediaFile, previewMedia, type MediaPlaces } from './media-files'
import type { PictureStore } from './picture-cache'
import { isPictureId } from './sync-pictures'

/** So sehen die Namen aus „createPictures“ aus. Nur solche Dateien gehören der App; der Ordner liegt sichtbar neben dem Stammbaum. */
const ownName = /^[A-Za-z0-9-]{1,64}\.[0-9a-f]{8}\.(jpeg|png|gif|webp|bmp)\.\d+$/

/** Für die Desktop-App. Die Namen bildet „createPictures“ aus der Kennung; die stammt aber aus dem Stammbaum. */
export function folderStore(folder: () => string): PictureStore {
  const pathOf = (name: string): string => {
    if (!name || basename(name) !== name) throw new Error('Unzulässiger Dateiname.')
    return join(folder(), name)
  }
  const missing = <T>(value: T) => (error: NodeJS.ErrnoException): T => {
    if (error.code === 'ENOENT') return value
    throw error
  }
  return {
    names: () => readdir(folder()).then((names) => names.filter((name) => ownName.test(name)), missing<string[]>([])),
    read: (name) => readFile(pathOf(name)).catch(missing(undefined)),
    async write(name, content) {
      const path = pathOf(name)
      await mkdir(folder(), { recursive: true })
      // Bricht das Schreiben ab, stimmt die Länge im Namen nicht, und die Datei zählt nicht.
      await writeFile(path, content)
    },
    remove: (name) => rm(pathOf(name), { force: true })
  }
}

/** Der Server, mit dem die App unmittelbar verbunden ist, und das, was sie von dort schon hat. */
export interface ServerPictures {
  connected: () => boolean
  preview: (mediaId: string) => Promise<MediaPreview>
  /** Fürs Protokoll; angezeigt wird dann die Meldung zur eigenen Datei. */
  failed?: (error: unknown) => void
}

/** Die eigene Datei gewinnt. Nur was auf diesem Computer fehlt, kommt vom Server. */
export async function previewWithServer(
  medium: { id: string; file: string }, places: MediaPlaces, server: ServerPictures
): Promise<MediaPreview> {
  const found = await findMediaFile(medium, places)
  if (!('problem' in found) || !isPictureId(medium.id) || !server.connected()) return previewMedia(medium, places)
  return server.preview(medium.id).catch((error: unknown) => {
    server.failed?.(error)
    return previewMedia(medium, places)
  })
}
