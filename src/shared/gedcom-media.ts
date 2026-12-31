import { children, collectSharedNotes, fullText, furtherDetails, parseGedcom, parseNotes, voidPointer } from './gedcom'
import type { GedcomRecord } from './gedcom'
import { normalizeMedia } from './media'
import type { EventFact, Media, MediaLink } from './types'

/** Zuordnung mit den Kennungen der Datei; Partnerschaften sind durch beide Personen bestimmt. */
export interface ParsedMediaLink extends Pick<MediaLink, 'mediaId' | 'personId'> {
  partnerIds?: [string, string]
  /** Ereignis, an dem das Medium in der Datei steht; „detailId“ ist wie bei Belegen die Kennung der Datei. */
  fact?: EventFact
  detailId?: string
  /** Zeile des Belegs, an dem es steht. */
  citationLine?: number
}

export interface ParsedMedia {
  media: Media[]
  links: ParsedMediaLink[]
}

type Target = Pick<ParsedMediaLink, 'fact' | 'detailId' | 'citationLine'>

const mainFacts: Record<string, EventFact> = { BIRT: 'birth', DEAT: 'death', MARR: 'marriage', DIV: 'divorce' }

/** Medien an anderen Stellen, etwa an einem Namen, gelten für die Person oder Partnerschaft insgesamt. */
function collectMedia(record: GedcomRecord, target: Target = {}): Array<{ record: GedcomRecord; target: Target }> {
  return record.children.flatMap((child) => child.tag === 'OBJE' ? [{ record: child, target }]
    : collectMedia(child, child.tag === 'SOUR' ? { citationLine: child.lineNumber } : target))
}

function collectOwnerMedia(owner: GedcomRecord, single: boolean): Array<{ record: GedcomRecord; target: Target }> {
  const details = new Map(furtherDetails(owner, single).map((detail) => [detail.record, detail]))
  const seen = new Set<string>()
  return owner.children.flatMap((child) => {
    if (child.tag === 'OBJE') return [{ record: child, target: {} }]
    if (child.tag === 'SOUR') return collectMedia(child, { citationLine: child.lineNumber })
    const detail = details.get(child)
    const fact = !single && !seen.has(child.tag) ? mainFacts[child.tag] : undefined
    seen.add(child.tag)
    return collectMedia(child, detail ? detail.kind === 'event' ? { fact: 'event', detailId: detail.id } : {} : fact ? { fact } : {})
  })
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
  const linksOf = (owner: GedcomRecord, single = false): ParsedMediaLink[] => {
    const own = collectOwnerMedia(owner, single).flatMap(({ record, target }) =>
      (/^@[^@]+@$/.test(record.value) ? records.get(record.value) ?? [] : read(record, `Zeile ${record.lineNumber}`))
        .map((mediaId) => ({ mediaId, ...target })))
    return [...new Map(own.map((link) => [JSON.stringify(link), link])).values()]
  }

  const links = roots.flatMap((record): ParsedMediaLink[] => {
    if (record.tag === 'INDI' && record.xref) {
      return linksOf(record).map((link) => ({ ...link, personId: record.xref }))
    }
    if (record.tag !== 'FAM') return []
    const pointers = (tag: string): string[] =>
      children(record, tag).map((parent) => parent.value).filter((value) => value && value !== voidPointer)
    const husbands = pointers('HUSB')
    const wives = pointers('WIFE')
    const parents = [...husbands, ...wives]
    // Ohne zweiten Elternteil gibt es keine Partnerbeziehung, die das Medium tragen könnte.
    if (parents.length === 1) return linksOf(record, true).map((link) => ({ ...link, personId: parents[0] }))
    const own = linksOf(record)
    return husbands.flatMap((husband) => wives.flatMap((wife) =>
      own.map((link) => ({ ...link, partnerIds: [husband, wife] as [string, string] }))))
  })
  return { media, links }
}
