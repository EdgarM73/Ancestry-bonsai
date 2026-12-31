import { children, collectSharedNotes, fullText, furtherDetails, parseDate, parseGedcom, parseNotes, voidPointer } from './gedcom'
import type { GedcomRecord } from './gedcom'
import { importedDetailId } from './details'
import type { Citation, CitedFact, Person, Relationship, Source } from './types'

/** Beleg mit den Kennungen der Datei; Partnerschaften sind durch beide Personen bestimmt. */
export interface ParsedCitation extends Omit<Citation, 'id' | 'relationshipId'> {
  partnerIds?: [string, string]
  /** Bezug auf einen weiteren Namen oder ein weiteres Ereignis, wie ihn Schema 5 als Notiz festhielt. */
  about?: string
  /** Zeile des Belegs in der Datei, nur auf Wunsch. */
  lineNumber?: number
}

export interface ParsedSources {
  sources: Source[]
  citations: ParsedCitation[]
}

const citedFacts: Record<string, CitedFact> = {
  NAME: 'name', BIRT: 'birth', DEAT: 'death', MARR: 'marriage', DIV: 'divorce'
}

const factLabels: Record<string, string> = {
  NAME: 'Name', BIRT: 'Geburt', DEAT: 'Tod', MARR: 'Heirat', DIV: 'Scheidung', BURI: 'Bestattung',
  CREM: 'Einäscherung', BAPM: 'Taufe', CHR: 'Taufe', CONF: 'Konfirmation', ENGA: 'Verlobung',
  OCCU: 'Beruf', RESI: 'Wohnort', NATI: 'Nationalität', RELI: 'Religion', EDUC: 'Ausbildung',
  EMIG: 'Auswanderung', IMMI: 'Einwanderung', CENS: 'Volkszählung', SEX: 'Geschlecht'
}

const untitled = 'Quelle ohne Titel'

function textOf(record: GedcomRecord, tag: string): string | undefined {
  return children(record, tag).map((child) => fullText(child).trim()).filter(Boolean).join('\n') || undefined
}

export function parseSources(text: string, withLines = false): ParsedSources {
  const roots = parseGedcom(text)
  const sharedNotes = collectSharedNotes(roots)
  const sources = new Map<string, Source>()
  for (const record of roots) {
    if (record.tag !== 'SOUR' || !record.xref) continue
    const abbreviation = textOf(record, 'ABBR')
    sources.set(record.xref, {
      id: record.xref,
      title: textOf(record, 'TITL') ?? abbreviation ?? untitled,
      author: textOf(record, 'AUTH'),
      publication: textOf(record, 'PUBL'),
      abbreviation,
      text: textOf(record, 'TEXT'),
      notes: parseNotes(record, sharedNotes, {})
    })
  }

  /** Belege ohne eigenen Quellendatensatz nennen ihre Quelle im Text oder in der Fundstelle. */
  const sourceIdOf = (record: GedcomRecord): string => {
    if (sources.has(record.value)) return record.value
    const isPointer = !record.value || /^@[^@]+@$/.test(record.value)
    const title = (isPointer ? textOf(record, 'PAGE') : fullText(record).trim()) || untitled
    const id = `text:${title}`
    if (!sources.has(id)) sources.set(id, { id, title })
    return id
  }

  const readCitation = (record: GedcomRecord, fact: CitedFact, about?: string): ParsedCitation => {
    const data = children(record, 'DATA')[0]
    const quality = children(record, 'QUAY')[0]?.value.trim()
    const sourceId = sourceIdOf(record)
    const page = textOf(record, 'PAGE')
    return {
      sourceId,
      fact,
      page: sourceId === `text:${page}` ? undefined : page,
      date: data && parseDate(children(data, 'DATE')[0]),
      text: [data && textOf(data, 'TEXT'), textOf(record, 'TEXT')].filter(Boolean).join('\n') || undefined,
      quality: quality && /^[0-3]$/.test(quality) ? Number(quality) : undefined,
      notes: [about && `Betrifft: ${about}`, parseNotes(record, sharedNotes, {})].filter(Boolean).join('\n\n')
        || undefined,
      ...(withLines ? { lineNumber: record.lineNumber } : {})
    }
  }

  /** Belege zu Angaben, die die App nicht kennt, bleiben mit einem Hinweis auf ihren Bezug erhalten. */
  const readCitations = (owner: GedcomRecord, allAsGeneral = false): ParsedCitation[] => {
    const seen = new Set<string>()
    const details = new Map(furtherDetails(owner, allAsGeneral).map((detail) => [detail.record, detail]))
    return owner.children.flatMap((child) => {
      if (child.tag === 'SOUR') return [readCitation(child, 'general', allAsGeneral ? 'Familie' : undefined)]
      const repeated = seen.has(child.tag)
      seen.add(child.tag)
      const fact = citedFacts[child.tag]
      const label = factLabels[child.tag] ?? textOf(child, 'TYPE') ?? child.tag
      const about = fact && repeated ? `${label} (weitere Angabe)` : label
      const detail = details.get(child)
      return children(child, 'SOUR').map((record) => {
        if (detail) return { ...readCitation(record, detail.kind), detailId: detail.id, about }
        return fact && !repeated && !allAsGeneral ? readCitation(record, fact) : readCitation(record, 'general', about)
      })
    })
  }

  const citations = roots.flatMap((record): ParsedCitation[] => {
    if (record.tag === 'INDI' && record.xref) {
      return readCitations(record).map((citation) => ({ ...citation, personId: record.xref }))
    }
    if (record.tag !== 'FAM') return []
    const pointers = (tag: string): string[] =>
      children(record, tag).map((parent) => parent.value).filter((value) => value && value !== voidPointer)
    const husbands = pointers('HUSB')
    const wives = pointers('WIFE')
    const parents = [...husbands, ...wives]
    // Ohne zweiten Elternteil gibt es keine Partnerbeziehung, die den Beleg tragen könnte.
    if (parents.length === 1) {
      return readCitations(record, true).map((citation) => ({ ...citation, personId: parents[0] }))
    }
    const own = readCitations(record)
    return husbands.flatMap((husband) => wives.flatMap((wife) =>
      own.map((citation) => ({ ...citation, partnerIds: [husband, wife] as [string, string] }))))
  })
  return { sources: [...sources.values()], citations }
}

/** Ordnet Kennungen einer Datei den gespeicherten Personen und Partnerschaften zu. */
export interface CitationOwners {
  personIdOf: (fileId: string) => string | undefined
  relationshipIdOf: (first: string, second: string) => string | undefined
}

/** Nur neu angelegte Einträge; bereits vorhandene bleiben bei einem Import unverändert. */
export function newOwners(
  people: Person[], relationships: Relationship[], mapping: Array<{ sourceId: string; personId: string }>
): CitationOwners {
  const newPeople = new Set(people.map((person) => person.id))
  const personIds = new Map(mapping.map((entry) => [entry.sourceId, entry.personId]))
  const pairKey = (first: string | undefined, second: string | undefined): string =>
    JSON.stringify([first, second].sort())
  const newPartners = new Map(relationships.filter((relationship) => relationship.type === 'partner')
    .map((relationship) => [pairKey(relationship.fromPersonId, relationship.toPersonId), relationship.id]))
  return {
    personIdOf: (sourceId) => {
      const personId = personIds.get(sourceId)
      return personId && newPeople.has(personId) ? personId : undefined
    },
    relationshipIdOf: (first, second) => newPartners.get(pairKey(personIds.get(first), personIds.get(second)))
  }
}

type NewCitation = Omit<Citation, 'id'>

/** Belege ohne Zuordnung zu einer Person oder Partnerschaft und doppelte entfallen. */
export function resolveCitations(
  citations: ParsedCitation[], sourceIdOf: (fileId: string) => string, owners: CitationOwners
): NewCitation[] {
  return resolveCitationLines(citations, sourceIdOf, owners).map(({ citation }) => citation)
}

/** Nennt zu jedem Beleg auch alle Zeilen der Datei, aus denen er entstand. */
export function resolveCitationLines(
  citations: ParsedCitation[], sourceIdOf: (fileId: string) => string, { personIdOf, relationshipIdOf }: CitationOwners
): Array<{ citation: NewCitation; lines: number[] }> {
  const resolved = new Map<string, { citation: NewCitation; lines: number[] }>()
  for (const { partnerIds, personId: filePersonId, sourceId, detailId, about: _about, lineNumber, ...details } of citations) {
    const personId = filePersonId ? personIdOf(filePersonId) : undefined
    const relationshipId = partnerIds ? relationshipIdOf(...partnerIds) : undefined
    if (!personId && !relationshipId) continue
    const citation = {
      ...details,
      sourceId: sourceIdOf(sourceId),
      personId,
      relationshipId,
      detailId: detailId && importedDetailId((personId ?? relationshipId)!, detailId)
    }
    const key = JSON.stringify(citation)
    const entry = resolved.get(key) ?? { citation, lines: [] }
    if (lineNumber !== undefined) entry.lines.push(lineNumber)
    resolved.set(key, entry)
  }
  return [...resolved.values()]
}
