import type { Media } from './types'

const formats: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  tif: 'image/tiff', tiff: 'image/tiff', pdf: 'application/pdf', txt: 'text/plain', mp3: 'audio/mpeg',
  wav: 'audio/wav', mp4: 'video/mp4'
}

/** Letzter Teil eines Pfads, unabhängig davon, auf welchem System er entstand. */
export function fileNameOf(file: string): string {
  return file.split(/[\\/]/).pop() ?? ''
}

/** GEDCOM 7.0 nennt MIME-Typen, 5.5.1 Dateiendungen; gespeichert wird der MIME-Typ. */
export function toMimeType(format: string | undefined, file: string): string | undefined {
  const text = format?.trim().toLowerCase()
  if (text) return formats[text] ?? text
  return formats[fileNameOf(file).match(/\.([^.]+)$/)?.[1].toLowerCase() ?? '']
}

export const isPicture = ({ format, file }: Pick<Media, 'format' | 'file'>): boolean =>
  toMimeType(format, file)?.startsWith('image/') ?? false

export function toFileExtension(mimeType: string): string {
  return Object.keys(formats).find((extension) => formats[extension] === mimeType) ?? mimeType.replace(/^.*\//, '')
}

/** Entfernt Vorsätze, die Gramps Web vor den eigentlichen Pfad schreibt. */
export function originalPath(file: string): string {
  const text = file.trim()
  return text.match(/(?:^|\/)([A-Za-z]:[\\/].*)$/)?.[1] ?? text.replace(/^\/app\/media\//, '')
}

/** Woran ein Medium in verschiedenen Dateien erkannt wird. */
export function mediaKey({ file, title }: Pick<Media, 'file' | 'title'>): string {
  return JSON.stringify([originalPath(file), title])
}

export const missingFileMessage = 'Bitte eine Datei angeben.'

/** Bereinigt die Eingaben; ohne Titel dient der Dateiname. */
export function normalizeMedia(input: Media): Media {
  const file = input.file.trim()
  if (!file) throw new Error(missingFileMessage)
  return {
    id: input.id,
    title: input.title.trim() || fileNameOf(file) || file,
    file,
    format: toMimeType(input.format, file),
    notes: input.notes?.trim() || undefined
  }
}

/** Die Brücke des Handys hält jedes Bild mehrfach im Speicher. */
export const maxPictureBytes = 20 * 1024 * 1024

/** So heißen Fotos aus der Android-App und aus dem Browser. Der Name steht wie jeder andere beim Medium; daran findet der Server die Datei. */
export const isPhotoFile = (file: string): boolean => /^foto-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.jpg$/.test(file)

/** Ein Porträt ist im Stammbaum nur daumengroß; mehr würde jede Sicherung und jeden Abgleich aufblähen. */
export const maxPortraitBytes = 15 * 1024
