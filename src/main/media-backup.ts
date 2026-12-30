import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileNameOf } from '../shared/media'
import type { Media } from '../shared/types'
import type { FoundFile } from './media-files'

/** Liegt neben der Sicherung und gilt für alle Sicherungen in demselben Ordner. */
export const pictureFolderName = 'Ancestry Bonsai Bilder'
/** Liegt neben der Datenbank. */
export const restoredFolderName = 'Wiederhergestellte Bilder'
export const pictureListName = 'bilder.json'

export interface PictureEntry {
  mediaId: string
  /** Angabe im Medium; ändert sie jemand, gilt der Eintrag nicht mehr. */
  file: string
  /** Name im Bilderordner. */
  name: string
  size: number
  sha256: string
}

export interface PictureList {
  format: 1
  pictures: PictureEntry[]
}

export interface StoredPictures {
  list: PictureList
  /** Titel der Medien, deren Datei nicht zu finden war. */
  missing: string[]
  problem?: string
}

export type FindFile = (medium: { id: string; file: string }) => Promise<FoundFile>

/** Ersetzt, was Windows, macOS oder ein USB-Stick in Dateinamen nicht erlauben. */
function cleanName(name: string): string {
  const clean = name.replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').replace(/^\s+|[\s.]+$/g, '')
  if (!clean) return 'Datei'
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) || clean.toLowerCase() === pictureListName) return `_${clean}`
  return clean.toLowerCase().endsWith(partSuffix) ? `${clean}_` : clean
}

/** So heißt eine Datei, solange sie noch nicht vollständig kopiert ist. */
const partSuffix = '.teil'
const splitName = (name: string): [string, string] => {
  const [, base, ending] = /^(.+?)(\.[^.]{1,10})?$/su.exec(name) ?? ['', name, '']
  return [base, ending ?? '']
}

export function storedName(name: string): string {
  const [base, ending] = splitName(cleanName(name))
  // Dateisysteme erlauben 255 Bytes; ein Umlaut braucht zwei, ein Zusatz wie „ (2)“ kommt noch dazu.
  // Nach dem Kürzen kann ein Punkt am Ende stehen; die Liste ließe sich dann nicht wiederherstellen.
  return cleanName([...base].slice(0, 55).join('').trimEnd() + ending)
}

export function assertPictureList(input: unknown): asserts input is PictureList {
  const list = input as PictureList | null
  const valid = list?.format === 1 && Array.isArray(list.pictures) && list.pictures.every((entry) => entry
    && typeof entry.mediaId === 'string' && typeof entry.file === 'string'
    // Nur reine Dateinamen: Die Liste stammt vielleicht aus einer fremden Sicherung.
    && typeof entry.name === 'string' && entry.name === cleanName(entry.name)
    && Number.isSafeInteger(entry.size) && entry.size >= 0
    && typeof entry.sha256 === 'string' && /^[0-9a-f]{64}$/.test(entry.sha256))
  if (!valid) throw new Error('Die Liste der Bilder in dieser Sicherung ist unbrauchbar.')
}

let lastRead: { version: string; entries: Map<string, PictureEntry> } | undefined

/** Die Liste im Ordner mit wiederhergestellten Bildern; fehlt sie oder ist sie unlesbar, gibt es dort keine. */
export async function readRestoredList(folder: string): Promise<Map<string, PictureEntry>> {
  const path = join(folder, pictureListName)
  try {
    // Jede Vorschau fragt hier nach; neu gelesen wird nur nach einer Änderung.
    const { mtimeMs, size } = await stat(path)
    const version = `${path}|${mtimeMs}|${size}`
    if (lastRead?.version !== version) {
      const list: unknown = JSON.parse(await readFile(path, 'utf8'))
      assertPictureList(list)
      lastRead = { version, entries: new Map(list.pictures.map((entry) => [entry.mediaId, entry])) }
    }
    return lastRead.entries
  } catch {
    return new Map()
  }
}

interface Content {
  size: number
  sha256: string
}

/** Liest in Stücken, denn Filme und eingescannte Dokumente können sehr groß sein. */
async function readContent(path: string, copyTo?: string): Promise<Content> {
  const hash = createHash('sha256')
  let size = 0
  const count = (chunk: Buffer): void => {
    hash.update(chunk)
    size += chunk.length
  }
  if (copyTo) {
    await pipeline(createReadStream(path), new Transform({
      transform(chunk: Buffer, _encoding, done) {
        count(chunk)
        done(null, chunk)
      }
    }), createWriteStream(copyTo))
  } else {
    for await (const chunk of createReadStream(path)) count(chunk as Buffer)
  }
  return { size, sha256: hash.digest('hex') }
}

const isSame = (left: Content, right: Content): boolean => left.size === right.size && left.sha256 === right.sha256

/** Kopiert Dateien in einen Ordner, jeden Inhalt je Name nur einmal; vorhandene Dateien überschreibt es nie. */
async function openFolder(folder: string): Promise<(source: string, name: string, content: Content, mayCopy?: boolean) => Promise<Content & { name: string }>> {
  await mkdir(folder, { recursive: true })
  // Windows und macOS unterscheiden bei Namen weder Groß- und Kleinschreibung noch zerlegte Umlaute.
  const keyOf = (name: string): string => name.normalize('NFC').toLowerCase()
  const names = new Map((await readdir(folder)).map((name) => [keyOf(name), name]))
  const contents = new Map<string, Content | undefined>()
  const contentOf = async (name: string): Promise<Content | undefined> => {
    if (!contents.has(name)) contents.set(name, await readContent(join(folder, name)).catch(() => undefined))
    return contents.get(name)
  }
  return async (source, wanted, content, mayCopy = true) => {
    const [base, ending] = splitName(storedName(wanted))
    for (let number = 1; ; number++) {
      const name = number === 1 ? base + ending : `${base} (${number})${ending}`
      const present = names.get(keyOf(name))
      if (present !== undefined) {
        const info = await stat(join(folder, present)).catch(() => undefined)
        const known = info?.isFile() && info.size === content.size ? await contentOf(present) : undefined
        if (known && isSame(known, content)) return { name: present, ...known }
        continue
      }
      if (!mayCopy) throw new Error('Diese Datei liegt noch nicht im Ordner.')
      const part = join(folder, name + partSuffix)
      try {
        const copied = await readContent(source, part)
        await rename(part, join(folder, name))
        names.set(keyOf(name), name)
        contents.set(name, copied)
        return { name, ...copied }
      } catch (error) {
        await rm(part, { force: true }).catch(() => {})
        throw error
      }
    }
  }
}

/** Kopiert jede gefundene Datei einmal; „missing“ nennt die Titel der übrigen Medien. */
export async function storePictures(
  media: Array<Pick<Media, 'id' | 'title' | 'file'>>, find: FindFile, folder: string
): Promise<StoredPictures> {
  const pictures: PictureEntry[] = []
  const missing: string[] = []
  const list = { format: 1 as const, pictures }
  let problem: string | undefined
  let place: Awaited<ReturnType<typeof openFolder>> | undefined
  for (const { id, title, file } of media) {
    const found = await find({ id, file })
    const content = 'path' in found ? await readContent(found.path).catch(() => undefined) : undefined
    if (!('path' in found) || !content) {
      missing.push(title || fileNameOf(file) || file)
      continue
    }
    try {
      place ??= await openFolder(folder)
      pictures.push({ mediaId: id, file, ...await place(found.path, basename(found.path), content, !problem) })
    } catch {
      problem = 'Die Bilder konnten nicht vollständig gesichert werden. Ist genug Platz frei?'
      if (!place) break
      // Weiter ohne zu kopieren: Was schon im Ordner liegt, gehört trotzdem zu dieser Sicherung.
    }
  }
  return { list, missing, ...(problem && { problem }) }
}

/**
 * Holt nur, was „find“ nicht schon mit gleichem Inhalt findet; „missing“ zählt fehlende und veränderte Dateien.
 * Die Liste im Zielordner ordnet jedem Medium sein Bild zu, denn an den Angaben im Stammbaum ändert sich nichts.
 */
export async function restorePictures(
  list: PictureList, source: string, target: string, find: FindFile
): Promise<{ restored: number; missing: number }> {
  const entries = new Map(await readRestoredList(target))
  let [restored, missing] = [0, 0]
  let place: Awaited<ReturnType<typeof openFolder>> | undefined
  const saveList = async (): Promise<void> => {
    if (!restored) return
    const part = join(target, pictureListName + partSuffix)
    try {
      await writeFile(part, JSON.stringify({ format: 1, pictures: [...entries.values()] }, null, 2))
      await rename(part, join(target, pictureListName))
    } finally {
      await rm(part, { force: true })
    }
  }
  try {
    for (const entry of list.pictures) {
      const present = await find({ id: entry.mediaId, file: entry.file })
      if ('path' in present && present.size === entry.size) {
        const content = await readContent(present.path).catch(() => undefined)
        if (content && isSame(content, entry)) continue
      }
      const path = join(source, entry.name)
      const content = await readContent(path).catch(() => undefined)
      if (!content || !isSame(content, entry)) {
        missing++
        continue
      }
      place ??= await openFolder(target)
      entries.set(entry.mediaId, { ...entry, ...await place(path, entry.name, content) })
      restored++
    }
  } finally {
    // Auch nach einem Fehler, damit die schon geholten Bilder erscheinen.
    await saveList()
  }
  return { restored, missing }
}

/** Nimmt die wiederhergestellten Bilder in einen neuen Datenordner mit; ohne solche geschieht nichts. */
export async function copyRestoredPictures(fromFolder: string, toFolder: string): Promise<void> {
  const [source, target] = [join(fromFolder, restoredFolderName), join(toFolder, restoredFolderName)]
  const entries = [...(await readRestoredList(source)).values()]
  if (!entries.length) return
  try {
    const pictures: PictureEntry[] = []
    for (const entry of entries) {
      // Jemand kann das Bild seitdem bearbeitet haben; mit umziehen soll der heutige Inhalt.
      const content = await readContent(join(source, entry.name)).catch(() => undefined)
      if (content) pictures.push({ ...entry, ...content })
    }
    await restorePictures({ format: 1, pictures }, source, target, async () => ({ problem: 'Am neuen Ort liegt noch nichts.' }))
  } catch {
    throw new Error('Die wiederhergestellten Bilder lassen sich nicht in diesen Ordner kopieren. Ist genug Platz frei?')
  }
}
