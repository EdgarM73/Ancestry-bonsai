import { constants } from 'node:fs'
import { access, readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fileNameOf, originalPath } from '../shared/media'
import type { MediaPreview } from '../shared/types'
import { readRestoredList } from './media-backup'
import { toPreview, type Picture } from './sync-pictures'

const maxPreviewSize = 40 * 1024 * 1024
export const isNetworkPath = (path: string): boolean => /^[\\/]{2}/.test(path)
const isWebAddress = (path: string): boolean => /^[a-z][a-z\d+.-]+:/i.test(path)

export function isInside(folder: string, path: string): boolean {
  const steps = relative(folder, path)
  return steps !== '' && !steps.startsWith('..') && !isAbsolute(steps)
}

function readings(file: string): string[] {
  let path = originalPath(file)
  if (/^file:/i.test(path)) {
    try {
      path = fileURLToPath(path)
    } catch {
      return []
    }
  }
  try {
    // GEDCOM 7.0 verlangt für Sonderzeichen die Schreibweise von Webadressen, Gramps hält sich nicht daran.
    return [...new Set([path, decodeURIComponent(path)])]
  } catch {
    return [path]
  }
}

/**
 * Orte, an denen die Datei liegen kann. Netzwerkpfade entfallen: Schon der Zugriff würde einen in
 * der GEDCOM-Datei genannten fremden Rechner kontaktieren und ihm Anmeldedaten anbieten.
 * Mit „onlyFolder“ zählt allein der Medienordner; auf einem Server dürfte sonst jeder dessen Dateien lesen.
 */
export function mediaCandidates(file: string, folder: string | undefined, onlyFolder = false): string[] {
  return [...new Set(readings(file).filter((path) => !isNetworkPath(path) && !isWebAddress(path)).flatMap((path) => {
    const own = isAbsolute(path) && !onlyFolder ? [path] : []
    if (!folder) return own
    const found = [
      ...(isAbsolute(path) ? [] : [resolve(folder, path)]), join(folder, fileNameOf(path))
    ]
    return [...own, ...found.filter((candidate) => isInside(folder, candidate))]
  }))]
}

/** Erkennt darstellbare Bilder am Inhalt, denn der Name stammt aus einer fremden Datei. */
export function imageType(bytes: Buffer): string | undefined {
  const text = bytes.toString('latin1', 0, 12)
  if (text.startsWith('\xFF\xD8\xFF')) return 'image/jpeg'
  if (text.startsWith('\x89PNG\r\n\x1A\n')) return 'image/png'
  if (/^GIF8[79]a/.test(text)) return 'image/gif'
  if (text.startsWith('RIFF') && text.slice(8) === 'WEBP') return 'image/webp'
  if (text.startsWith('BM')) return 'image/bmp'
  return undefined
}

export interface MediaPlaces {
  folder?: string
  /** Vollständige Pfade zählen nicht; für den Server. */
  onlyFolder?: boolean
  /** Ordner mit wiederhergestellten Bildern und ihrer Liste. */
  restored?: string
}

export type FoundFile = { path: string; size: number } | { problem: string }

/** Sucht am eigenen Pfad, dann unter den wiederhergestellten Bildern, zuletzt im Medienordner. */
export async function findMediaFile(
  { id, file }: { id: string; file: string }, { folder, onlyFolder, restored }: MediaPlaces
): Promise<FoundFile> {
  const paths = readings(file)
  if (paths.some(isNetworkPath)) return { problem: 'Dateien auf anderen Rechnern im Netzwerk werden nicht geöffnet.' }
  if (paths.some(isWebAddress)) return { problem: 'Dateien aus dem Internet werden nicht geladen.' }
  const lookUp = async (candidates: string[]): Promise<FoundFile | undefined> => {
    for (const path of candidates) {
      try {
        const info = await stat(path)
        if (!info.isFile()) continue
        await access(path, constants.R_OK)
        return { path, size: info.size }
      } catch {
        // Nicht vorhanden oder nicht lesbar: der nächste Ort zählt.
      }
    }
    return undefined
  }
  const own = await lookUp(mediaCandidates(file, undefined, onlyFolder))
  if (own) return own
  const entry = restored ? (await readRestoredList(restored)).get(id) : undefined
  return (restored && entry?.file === file ? await lookUp([join(restored, entry.name)]) : undefined)
    ?? await lookUp(mediaCandidates(file, folder, onlyFolder))
    ?? { problem: 'Die Datei wurde nicht gefunden.' }
}

export const previewMedia = async (medium: { id: string; file: string }, places: MediaPlaces): Promise<MediaPreview> =>
  toPreview(await readPicture(medium, places))

export async function readPicture(
  medium: { id: string; file: string }, places: MediaPlaces, maxBytes = maxPreviewSize
): Promise<Picture> {
  const found = await findMediaFile(medium, places)
  if ('problem' in found) return found
  if (found.size > maxBytes) return { problem: 'Die Datei ist für eine Vorschau zu groß.' }
  try {
    const bytes = await readFile(found.path)
    const type = imageType(bytes)
    return type ? { type, bytes } : { problem: 'Für diese Datei gibt es keine Vorschau.' }
  } catch {
    return { problem: 'Die Datei wurde nicht gefunden.' }
  }
}
