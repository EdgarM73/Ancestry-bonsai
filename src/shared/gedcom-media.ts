import { children, collectSharedNotes, fullText, parseGedcom, parseNotes, voidPointer } from './gedcom'
import type { GedcomRecord } from './gedcom'
import { normalizeMedia } from './media'
import type { Media, MediaLink } from './types'

/** Zuordnung mit den Kennungen der Datei; Partnerschaften sind durch beide Personen bestimmt. */
export interface ParsedMediaLink extends Pick<MediaLink, 'mediaId' | 'personId'> {
  partnerIds?: [string, string]
}

export interface ParsedMedia {
  media: Media[]
  links: ParsedMediaLink[]
}

function collectMedia(record: GedcomRecord): GedcomRecord[] {
  return record.children.flatMap((child) => child.tag === 'OBJE' ? [child] : collectMedia(child))
}

export function parseMedia(text: string): ParsedMedia {
  const roots = parseGedcom(text)
  const sharedNotes = collectSharedNotes(roots)
  const media: Media[] = []
  const textOf = (record: GedcomRecord | undefined, tag: string): string | undefined => {
    const child = record && children(record, tag)[0]
    return child && fullText(child).trim() || undefined
  }

  /** Ein Datensatz kann mehrere Dateien nennen; jede wird ein eigenes Medium. */
  const read = (record: GedcomRecord, id: string): string[] => children(record, 'FILE').flatMap((entry, index) => {
    const file = fullText(entry).trim()
    if (!file) return []
    const mediaId = `${id}#${index}`
    media.push(normalizeMedia({
      id: mediaId,
      title: textOf(entry, 'TITL') ?? textOf(record, 'TITL') ?? '',
      file,
      format: textOf(entry, 'FORM') ?? textOf(record, 'FORM'),
      notes: parseNotes(record, sharedNotes, {})
    }))
    return [mediaId]
  })

  const records = new Map(roots.flatMap((record) =>
    record.tag === 'OBJE' && record.xref ? [[record.xref, read(record, record.xref)] as const] : []))
  // GEDCOM 5.5.1 darf Medien auch ohne eigenen Datensatz direkt an Ort und Stelle beschreiben.
  const idsOf = (owner: GedcomRecord): string[] => [...new Set(collectMedia(owner).flatMap((record) =>
    /^@[^@]+@$/.test(record.value) ? records.get(record.value) ?? [] : read(record, `Zeile ${record.lineNumber}`)))]

  const links = roots.flatMap((record): ParsedMediaLink[] => {
    if (record.tag === 'INDI' && record.xref) {
      return idsOf(record).map((mediaId) => ({ mediaId, personId: record.xref }))
    }
    if (record.tag !== 'FAM') return []
    const pointers = (tag: string): string[] =>
      children(record, tag).map((parent) => parent.value).filter((value) => value && value !== voidPointer)
    const husbands = pointers('HUSB')
    const wives = pointers('WIFE')
    const parents = [...husbands, ...wives]
    // Ohne zweiten Elternteil gibt es keine Partnerbeziehung, die das Medium tragen könnte.
    if (parents.length === 1) return idsOf(record).map((mediaId) => ({ mediaId, personId: parents[0] }))
    const own = idsOf(record)
    return husbands.flatMap((husband) => wives.flatMap((wife) =>
      own.map((mediaId) => ({ mediaId, partnerIds: [husband, wife] as [string, string] }))))
  })
  return { media, links }
}
