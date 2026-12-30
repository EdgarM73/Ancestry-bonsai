import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fileNameOf, originalPath } from '../shared/media'
import type { MediaPreview } from '../shared/types'
import { toPreview, type Picture } from './sync-pictures'

const maxPreviewSize = 40 * 1024 * 1024
const isNetworkPath = (path: string): boolean => /^[\\/]{2}/.test(path)
const isWebAddress = (path: string): boolean => /^[a-z][a-z\d+.-]+:/i.test(path)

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
    const inside = (candidate: string): boolean => {
      const steps = relative(folder, candidate)
      return steps !== '' && !steps.startsWith('..') && !isAbsolute(steps)
    }
    const found = [
      ...(isAbsolute(path) ? [] : [resolve(folder, path)]), join(folder, fileNameOf(path))
    ]
    return [...own, ...found.filter(inside)]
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

export const previewMedia = async (file: string, folder: string | undefined, onlyFolder = false): Promise<MediaPreview> =>
  toPreview(await readPicture(file, folder, onlyFolder))

export async function readPicture(
  file: string, folder: string | undefined, onlyFolder = false, maxBytes = maxPreviewSize
): Promise<Picture> {
  const paths = readings(file)
  if (paths.some(isNetworkPath)) return { problem: 'Dateien auf anderen Rechnern im Netzwerk werden nicht geöffnet.' }
  if (paths.some(isWebAddress)) return { problem: 'Dateien aus dem Internet werden nicht geladen.' }
  for (const candidate of mediaCandidates(file, folder, onlyFolder)) {
    try {
      const info = await stat(candidate)
      if (!info.isFile()) continue
      if (info.size > maxBytes) return { problem: 'Die Datei ist für eine Vorschau zu groß.' }
      const bytes = await readFile(candidate)
      const type = imageType(bytes)
      return type
        ? { type, bytes }
        : { problem: 'Für diese Datei gibt es keine Vorschau.' }
    } catch {
      // Nicht vorhanden oder nicht lesbar: der nächste Ort zählt.
    }
  }
  return { problem: 'Die Datei wurde nicht gefunden.' }
}
