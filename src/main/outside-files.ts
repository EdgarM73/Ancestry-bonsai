import { readFileSync, writeFileSync } from 'node:fs'
import { showPath } from './foreign-folders'
import { findMediaFile, isInside, type MediaPlaces } from './media-files'

export interface OutsideFile {
  mediaId: string
  path: string
}

/**
 * Dateien, die weder im Medienordner noch unter den wiederhergestellten Bildern liegen. Der Verweis kann aus einer
 * fremden GEDCOM-Datei stammen und auf jede Datei dieses Computers zeigen.
 */
export async function findOutsideFiles(
  media: Array<{ id: string; file: string }>, places: MediaPlaces, confirmed: Set<string>
): Promise<OutsideFile[]> {
  const outside: OutsideFile[] = []
  for (const medium of media) {
    const found = await findMediaFile(medium, places)
    if ('path' in found && !confirmed.has(found.path)
      && ![places.folder, places.restored].some((folder) => folder && isInside(folder, found.path))) {
      outside.push({ mediaId: medium.id, path: found.path })
    }
  }
  return outside
}

const maxShown = 12
const isPicture = (path: string): boolean => /\.(jpe?g|png|gif|webp|bmp|tiff?|heic)$/i.test(path)

/** Zuerst, was kein Bild ist, damit es in einer langen Liste nicht untergeht. */
export function describeOutsideFiles(files: OutsideFile[]): string {
  const paths = [...new Set(files.map(({ path }) => path))]
  const sorted = [...paths.filter((path) => !isPicture(path)), ...paths.filter(isPicture)]
  const rest = sorted.slice(maxShown)
  const others = rest.filter((path) => !isPicture(path)).length
  return [
    ...sorted.slice(0, maxShown).map(showPath),
    ...(rest.length ? [`… und ${rest.length} weitere${others ? `, davon ${others} keine Bilder` : ''}`] : [])
  ].join('\n')
}

/** Liegt nicht in der Datenbank, sonst brächte eine fremde Sicherung ihre eigene Zustimmung mit. */
export function readConfirmedFiles(listPath: string): Set<string> {
  try {
    const paths: unknown = JSON.parse(readFileSync(listPath, 'utf8'))
    if (Array.isArray(paths)) return new Set(paths.filter((path) => typeof path === 'string'))
  } catch {
    // Fehlt sie oder ist sie unlesbar, fragt die App noch einmal.
  }
  return new Set()
}

export function confirmFiles(listPath: string, paths: string[]): void {
  try {
    writeFileSync(listPath, JSON.stringify([...new Set([...readConfirmedFiles(listPath), ...paths])], null, 2))
  } catch {
    // Dann fragt die App beim nächsten Mal wieder; daran soll keine Sicherung scheitern.
  }
}
