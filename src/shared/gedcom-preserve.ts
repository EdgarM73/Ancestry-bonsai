import { importedDetailId } from './details'
import {
  children, collectPointers, collectSharedNotes, findLooseNotes, fullText, furtherDetails, parseDate, parseGedcom, placeAccuracyTag, voidPointer
} from './gedcom'
import type { GedcomRecord } from './gedcom'
import type { EarlierImport } from './gedcom-dedup'
import { gedcomRole } from './gedcom-research'
import { roleName } from './participants'
import { textLines } from './gedcom-lines'
import { parseMedia } from './gedcom-media'
import {
  coordinatesKey, coordinatesOf, participantOf, repositoryKey, repositoryOf, type Coordinates, type FileResearch
} from './gedcom-research'
import { parseSources, resolveCitations } from './gedcom-sources'
import { mediaKey } from './media'
import { displayName } from './person-name'
import { sourceKey } from './source'
import type { Citation, ExportLoss, GedcomExportVersion, Participant, Person, Relationship, Repository, Source } from './types'

/** Früher importierte Dateien, die älteste zuerst, und woran deren Quellen und Medien erkannt werden. */
export interface PreservedOriginals {
  files: Iterable<EarlierImport>
  sourceIds: Map<string, string>
  mediaIds: Map<string, string>
  /** Beim Zusammenführen kopierte Einträge und die, von denen sie stammen. */
  copiedFrom?: Map<string, string>
  /** Partnerschaften zusammengeführter Personen mit ihren damaligen Kennungen. */
  formerPartners?: Array<Pick<Relationship, 'id' | 'fromPersonId' | 'toPersonId'>>
  /** Was seit Schema 12 in der Datenbank steht und deshalb nicht noch einmal aus den Dateien kommt. */
  research?: FileResearch[]
  /** Aus welcher Zeile ein Beteiligter stammt. */
  participantLines?: Map<string, { importId: string; line: number }>
  /** Archive nach „repositoryKey“, auch gelöschte. */
  repositoryIds?: Map<string, string>
}

/** Verweise auf Datensätze der neuen Datei; undefined, wenn der Datensatz dort nicht vorkommen soll. */
export interface ExportReferences {
  person: (personId: string) => string | undefined
  /** Nur für Personen, die „person“ nennt. */
  details: (personId: string) => Pick<Person, 'firstName' | 'lastName' | 'sex'>
  family: (parentIds: string[]) => string | undefined
  source: (sourceId: string) => string | undefined
  media: (mediaId: string) => string | undefined
  repository: (repositoryId: string) => string | undefined
  /** Koordinaten, die in der App bei diesem Ort stehen. */
  coordinates: (place: string) => Coordinates | undefined
}

interface OriginalFile {
  version: GedcomExportVersion
  roots: Map<string, GedcomRecord>
  notes: Map<string, string>
  personIds: Map<string, string>
  /** Beim Import vergebene Kennungen; sie weichen nur bei zusammengeführten Personen ab. */
  originalIds: Map<string, string>
  sourceIds: Map<string, string>
  mediaIds: Map<string, string>
  byLine: Map<number, GedcomRecord>
  /** Zeilen, die die App übernommen hat; alles Weitere dazu kommt aus der Datenbank. */
  taken: ReadonlySet<number>
}

interface Original {
  file: OriginalFile
  record: GedcomRecord
  /** INDI oder FAM bei weiteren Namen und Ereignissen. */
  owner?: string
}

interface Leftover {
  record: GedcomRecord
  /** Kürzel zwischen der Angabe und dem Fund, zum Beispiel PLAC. */
  within: string[]
}

/** Welche Kürzel der Import auswertet; „done“ steht für Teile, die eigens behandelt werden. */
type Spec = { [tag: string]: Spec | 'done' }

const note: Spec = { NOTE: {}, SNOTE: {} }
const media: Spec = { FILE: { FORM: {}, TITL: {} }, FORM: {}, TITL: {}, ...note }
const eventSpec: Spec = { DATE: { PHRASE: {} }, PLAC: { [placeAccuracyTag]: {} }, TYPE: {}, SOUR: 'done', OBJE: media, ...note }
const nameSpec: Spec = {
  GIVN: {}, SURN: {}, NICK: {}, _RUFNAME: {}, TYPE: { PHRASE: {} }, SOUR: 'done', OBJE: media, ...note
}
const citationSpec: Spec = {
  PAGE: {}, DATA: { DATE: { PHRASE: {} }, TEXT: {} }, TEXT: {}, QUAY: {}, OBJE: media, ...note
}
const participantSpec: Spec = { ROLE: { PHRASE: {} }, PHRASE: {}, RELA: {}, TYPE: {}, ...note }
const repositorySpec: Spec = { NAME: {}, ADDR: 'done', WWW: {}, ...note }
const sourceSpec: Spec = { TITL: {}, AUTH: {}, PUBL: {}, ABBR: {}, TEXT: {}, ...note }

/** Fortsetzungszeilen stecken schon im Text; Zeitpunkte der letzten Änderung stammen vom anderen Programm. */
const ignored = new Set(['CONT', 'CONC', 'CHAN', 'CREA'])
/** Hiervon liest der Import nur die erste Angabe. */
const readOnce = new Set(['DATE', 'PLAC', 'TYPE', 'GIVN', 'SURN', 'NICK', 'PEDI', 'DATA', 'CALN', 'WWW'])

/** Bedeutet in GEDCOM 5.5.1 und 7.0 dasselbe und steht dort an derselben Stelle. */
const portable = new Set([
  'NPFX', 'SPFX', 'NSFX', 'AGE', 'AGNC', 'RELI', 'CAUS', 'ADDR', 'ADR1', 'ADR2', 'ADR3', 'CITY', 'STAE', 'POST',
  'CTRY', 'PHON', 'EMAIL', 'FAX', 'WWW', 'MAP', 'LATI', 'LONG', 'FORM', 'REPO', 'CALN', 'NAME', 'REFN', 'TYPE',
  'NOTE', 'SNOTE', 'RESN', 'SOUR', 'PAGE', 'DATA', 'TEXT', 'QUAY', 'EVEN', 'DATE', 'PLAC', 'HUSB', 'WIFE', 'NCHI',
  'NMR', 'SSN', 'OBJE'
])

const labels: Record<string, string> = {
  ASSO: 'Zeugen und andere Beteiligte', NPFX: 'Namenszusätze', SPFX: 'Namenszusätze', NSFX: 'Namenszusätze',
  REPO: 'Archive', PHRASE: 'Erläuterungen im Wortlaut', AGE: 'Altersangaben', ADDR: 'Adressen', AGNC: 'Behörden',
  MAP: 'Koordinaten', FORM: 'Formatangaben', TIME: 'Uhrzeiten', NOTE: 'Notizen', SNOTE: 'Notizen',
  UID: 'Kennungen anderer Programme', EXID: 'Kennungen anderer Programme', REFN: 'Kennungen anderer Programme',
  RIN: 'Kennungen anderer Programme', AFN: 'Kennungen anderer Programme', PEDI: 'Art der Abstammung'
}

const isPointer = (value: string): boolean => /^@[^@]+@$/.test(value)

/** Woran derselbe Inhalt in zwei Einträgen erkannt wird; Verweise gelten nur innerhalb ihrer Datei. */
function fingerprint({ tag, value, children: parts }: GedcomRecord): string | undefined {
  const inner = parts.map(fingerprint)
  return isPointer(value) || inner.includes(undefined) ? undefined : JSON.stringify([tag, value, inner])
}

function leftovers(record: GedcomRecord, spec: Spec, taken: ReadonlySet<number>, within: string[] = []): Leftover[] {
  const seen = new Set<string>()
  return record.children.flatMap((child): Leftover[] => {
    const { tag } = child
    if (ignored.has(tag) || taken.has(child.lineNumber)) return []
    const known = Object.hasOwn(spec, tag) ? spec[tag] : undefined
    const repeated = readOnce.has(tag) && seen.has(tag)
    seen.add(tag)
    if (known === 'done') return []
    if (!known || repeated) return [{ record: child, within }]
    // Der Wortlaut eines Datums wird nur gelesen, wenn das Datum selbst fehlt; bei Verweisen zählt nur das Ziel.
    const inner = (tag === 'DATE' && child.value.trim()) || isPointer(child.value) ? {} : known
    return leftovers(child, inner, taken, [...within, tag])
  })
}

function citationKey(citation: Omit<Citation, 'id'>, exact: boolean): string {
  const { personId, relationshipId, sourceId, fact, detailId, page, date, text, quality, notes } = citation
  return JSON.stringify([
    personId ?? relationshipId, sourceId, fact, detailId ?? null,
    ...exact ? [page ?? null, date ?? null, text ?? null, quality ?? null, notes ?? null] : []
  ])
}

export function parentsKey(parentIds: string[]): string {
  return JSON.stringify([...parentIds].sort())
}

/** Schiebt Zeilen unter die erste Zeile mit diesem Kürzel, hinter deren bisherige Unterzeilen. */
function insertUnder(lines: string[], level: number, tag: string, added: string[]): string[] {
  const start = lines.findIndex((line) => line.startsWith(`${level} ${tag}`) && /^(?: |$)/.test(line.slice(`${level} ${tag}`.length)))
  if (start < 0 || added.length === 0) return lines
  let end = start + 1
  while (end < lines.length && Number.parseInt(lines[end]) > level) end++
  return [...lines.slice(0, end), ...added, ...lines.slice(end)]
}

/**
 * Gibt beim Export weiter, was die App aus einer importierten Datei nicht selbst kennt. Jeder Fund
 * hängt an einer Angabe, die es in der App noch gibt; was sich nicht übertragen lässt, wird gezählt.
 */
export class PreservedContent {
  private people = new Map<string, Original>()
  /** Einträge derselben Person, die erst in der App mit ihr zusammengeführt wurden. */
  private mergedPeople = new Map<string, Original[]>()
  private knownPeople = new Set<string>()
  private knownFamilies = new Set<string>()
  private copiedFrom: Map<string, string>
  private details = new Map<string, Original>()
  private families = new Map<string, Original[]>()
  private citations = new Map<string, Original[]>()
  private sources = new Map<string, Original>()
  private media = new Map<string, Original>()
  private lost = new Map<string, ExportLoss>()
  /** Mitgenommene Datensätze ohne Entsprechung in der App, etwa Archive. */
  private extraRefs = new Map<GedcomRecord, string>()
  private extraLines: string[] = []
  /** Notizen ohne Bezug, nach ihrem Text, damit ein wiederholter Import sie nicht verdoppelt. */
  private looseNotes = new Map<string, Original>()
  private participants = new Map<string, Original>()
  /** Verweis einer Quelle auf ihr übernommenes Archiv. */
  private archives = new Map<string, Original>()
  private repositories = new Map<string, Original[]>()
  private sourceMedia = new Map<string, Original>()
  private repositoryIds: Map<string, string>
  /** Alle Koordinaten, die Dateien zu einem Ortstext nennen. */
  private fileCoordinates = new Map<string, Set<string>>()

  constructor(
    {
      files, sourceIds, mediaIds, copiedFrom, formerPartners, research = [], participantLines, repositoryIds
    }: PreservedOriginals, relationships: Relationship[],
    private version: GedcomExportVersion, private references: ExportReferences
  ) {
    this.copiedFrom = copiedFrom ?? new Map()
    const partners = new Map([...formerPartners ?? [], ...relationships.filter(({ type }) => type === 'partner')]
      .map(({ id, fromPersonId, toPersonId }) => [parentsKey([fromPersonId, toPersonId]), id]))
    this.repositoryIds = repositoryIds ?? new Map()
    const found = new Map(research.map((entry) => [entry.importId, entry]))
    const byImport = new Map<string, OriginalFile>()
    for (const { importId, text, mapping } of files) {
      const own = importId === undefined ? undefined : found.get(importId)
      const file = this.addFile(text, mapping, sourceIds, mediaIds, partners, own?.taken ?? new Set())
      if (!own) continue
      byImport.set(own.importId, file)
      this.addResearch(file, own, sourceIds, mediaIds)
    }
    for (const [id, { importId, line }] of participantLines ?? []) {
      const file = byImport.get(importId)
      const record = file?.byLine.get(line)
      if (file && record) this.participants.set(id, { file, record })
    }
  }

  private addResearch(
    file: OriginalFile, { archives, sourceMedia, foundCoordinates }: FileResearch, sourceIds: Map<string, string>,
    mediaIds: Map<string, string>
  ): void {
    for (const { line, sourceKey: key } of archives) {
      const [sourceId, record] = [sourceIds.get(key), file.byLine.get(line)]
      if (sourceId && record) this.archives.set(sourceId, { file, record })
    }
    for (const { line, sourceKey: key, mediaKey: medium } of sourceMedia) {
      const [target, record] = [parentsKey([sourceIds.get(key) ?? '', mediaIds.get(medium) ?? '']), file.byLine.get(line)]
      if (record && !this.sourceMedia.has(target)) this.sourceMedia.set(target, { file, record })
    }
    for (const { name, key } of foundCoordinates) {
      this.fileCoordinates.set(name, (this.fileCoordinates.get(name) ?? new Set()).add(key))
    }
    const used = collectPointers([...file.roots.values()])
    for (const [xref, record] of file.roots) {
      const id = record.tag === 'REPO' && used.has(xref) ? this.repositoryIdOf(file, record) : undefined
      if (id) this.repositories.set(id, [...this.repositories.get(id) ?? [], { file, record }])
    }
  }

  private repositoryIdOf(file: OriginalFile, record: GedcomRecord): string | undefined {
    const repository = repositoryOf(record, file.notes)
    return repository && this.repositoryIds.get(repositoryKey(repository))
  }

  /** Wie beim Import gelten die Angaben der ersten Datei, in der eine Person oder Familie vorkam. */
  private addFile(
    text: string, mapping: EarlierImport['mapping'], knownSources: Map<string, string>,
    knownMedia: Map<string, string>, partners: Map<string, string>, taken: ReadonlySet<number>
  ): OriginalFile {
    const roots = parseGedcom(text)
    const head = roots.find((record) => record.tag === 'HEAD')
    const gedcom = head && children(head, 'GEDC')[0]
    const parsedSources = parseSources(text, true)
    const idsByKey = <T extends { id: string }>(entries: T[], key: (entry: T) => string, ids: Map<string, string>) =>
      new Map(entries.flatMap((entry) => ids.has(key(entry)) ? [[entry.id, ids.get(key(entry))!] as const] : []))
    const byLine = new Map<number, GedcomRecord>()
    const collect = (record: GedcomRecord): void => {
      byLine.set(record.lineNumber, record)
      record.children.forEach(collect)
    }
    roots.forEach(collect)
    const file: OriginalFile = {
      byLine, taken,
      version: gedcom && children(gedcom, 'VERS')[0]?.value.startsWith('7') ? '7.0' : '5.5.1',
      roots: new Map(roots.flatMap((record) => record.xref ? [[record.xref, record] as const] : [])),
      notes: collectSharedNotes(roots),
      personIds: new Map(mapping.map((entry) => [entry.sourceId, entry.personId])),
      originalIds: new Map(mapping.map((entry) => [entry.sourceId, entry.originalId ?? entry.personId])),
      sourceIds: idsByKey(parsedSources.sources, sourceKey, knownSources),
      mediaIds: idsByKey(parseMedia(text).media, mediaKey, knownMedia)
    }
    const newPeople = new Set<string>()
    const newFamilies = new Set<string>()
    const addDetails = (owner: GedcomRecord, ownerId: string, single = false): void => {
      for (const { id, record } of furtherDetails(owner, single)) {
        this.details.set(importedDetailId(ownerId, id), { file, record, owner: owner.tag })
      }
    }
    const once = (map: Map<string, Original>, id: string | undefined, record: GedcomRecord): void => {
      if (id && !map.has(id)) map.set(id, { file, record })
    }

    for (const record of roots) {
      const { tag, xref } = record
      if (tag === 'INDI') {
        const personId = file.personIds.get(xref ?? '')
        const originalId = file.originalIds.get(xref ?? '')!
        if (!personId || this.knownPeople.has(originalId)) continue
        this.knownPeople.add(originalId)
        newPeople.add(originalId)
        this.addPerson(personId, { file, record }, originalId !== personId)
        addDetails(record, originalId)
      } else if (tag === 'SOUR' && xref) {
        once(this.sources, file.sourceIds.get(xref), record)
      } else if (tag === 'OBJE' && xref) {
        once(this.media, file.mediaIds.get(`${xref}#0`), record)
      }
    }
    for (const record of roots.filter(({ tag }) => tag === 'FAM')) {
      const parents = this.parentsOf(file, record)
      if (!parents) continue
      const key = parentsKey(parents)
      const originals = this.parentsOf(file, record, file.originalIds)!
      const originalKey = parentsKey(originals)
      if (this.knownFamilies.has(originalKey) && !newFamilies.has(originalKey)) continue
      this.knownFamilies.add(originalKey)
      newFamilies.add(originalKey)
      this.families.set(key, [...this.families.get(key) ?? [], { file, record }])
      const ownerId = parents.length === 1 ? originals[0] : partners.get(originalKey) ?? partners.get(key)
      if (ownerId && (parents.length > 1 || newPeople.has(ownerId))) addDetails(record, ownerId, parents.length === 1)
    }
    const currentIds = new Map([...file.originalIds].map(([xref, id]) => [id, file.personIds.get(xref)!]))
    const currentPartners = new Map<string, string>()
    for (const citation of parsedSources.citations) {
      const [resolved] = file.sourceIds.has(citation.sourceId) ? resolveCitations(
        [citation], (id) => file.sourceIds.get(id)!, {
          personIdOf: (id) => {
            const personId = file.originalIds.get(id)
            return personId && newPeople.has(personId) ? personId : undefined
          },
          relationshipIdOf: (...ids) => {
            const key = parentsKey(ids.map((id) => file.originalIds.get(id) ?? ''))
            const current = partners.get(parentsKey(ids.map((id) => file.personIds.get(id) ?? '')))
            const relationshipId = partners.get(key) ?? current
            if (relationshipId && current) currentPartners.set(relationshipId, current)
            return newFamilies.has(key) ? relationshipId : undefined
          }
        }) : []
      const record = byLine.get(citation.lineNumber!)
      if (!resolved || !record || leftovers(record, citationSpec, taken).length === 0) continue
      // Ein Beleg einer zusammengeführten Person steht jetzt bei der verbleibenden.
      const current = {
        ...resolved, personId: resolved.personId && currentIds.get(resolved.personId),
        relationshipId: resolved.relationshipId && (currentPartners.get(resolved.relationshipId) ?? resolved.relationshipId)
      }
      for (const key of [citationKey(current, true), citationKey(current, false)]) {
        this.citations.set(key, [...this.citations.get(key) ?? [], { file, record }])
      }
    }
    this.countUnattached(file, roots)
    return file
  }

  /** Maßgeblich ist der Eintrag der verbleibenden Person; stammt sie nicht aus einer Datei, der erste andere. */
  private addPerson(personId: string, original: Original, isMerged: boolean): void {
    const current = this.people.get(personId)
    if (!current || !isMerged) this.people.set(personId, original)
    const other = isMerged && current ? original : current
    if (other) this.mergedPeople.set(personId, [...this.mergedPeople.get(personId) ?? [], other])
  }

  /** Alle Einträge einer Person in den importierten Dateien, der maßgebliche zuerst. */
  private originalsOf(personId: string): Original[] {
    const original = this.people.get(personId)
    return original ? [original, ...this.mergedPeople.get(personId) ?? []] : []
  }

  private originalId(detailId: string): string {
    const from = this.copiedFrom.get(detailId)
    return from === undefined ? detailId : this.originalId(from)
  }

  private detailOf(detailId: string): Original | undefined {
    return this.details.get(this.originalId(detailId))
  }

  private parentsOf(file: OriginalFile, family: GedcomRecord, ids = file.personIds): string[] | undefined {
    const parents = family.children
      .filter(({ tag, value }) => (tag === 'HUSB' || tag === 'WIFE') && value && value !== voidPointer)
      .map(({ value }) => ids.get(value))
    return parents.length > 0 && parents.every((id) => id !== undefined) ? parents as string[] : undefined
  }

  /** Was schon der Import mangels Bezug nicht zeigen kann. */
  private countUnattached(file: OriginalFile, roots: GedcomRecord[]): void {
    const used = collectPointers(roots)
    const looseNotes = new Set(findLooseNotes(roots, used))
    for (const record of looseNotes) {
      const text = fullText(record).trim()
      if (text && !this.looseNotes.has(text)) this.looseNotes.set(text, { file, record })
    }
    for (const record of roots) {
      const { tag, xref } = record
      if (looseNotes.has(record)) continue
      if (['HEAD', 'TRLR', 'SUBM', 'SUBN', 'INDI', 'SOUR', 'OBJE'].includes(tag)) continue
      if (tag === 'FAM') {
        const parents = [...children(record, 'HUSB'), ...children(record, 'WIFE')]
        if (parents.every(({ value }) => !value || value === voidPointer)) this.lose(['FAM'], 'Familien ohne Eltern')
      } else if (!xref || !used.has(xref)) {
        this.lose([tag])
      } else if (tag === 'NOTE' || tag === 'SNOTE') {
        for (const { record: child } of leftovers(record, {}, file.taken)) this.lose([tag, child.tag])
      }
    }
  }

  lose(path: string[], label?: string): void {
    const key = path.join('.')
    const tag = path[path.length - 1]
    const entry = this.lost.get(key)
      ?? { path: key, label: label ?? labels[tag] ?? 'Sonstige Angaben eines anderen Programms', count: 0 }
    this.lost.set(key, { ...entry, count: entry.count + 1 })
  }

  losses(): ExportLoss[] {
    return [...this.lost.values()].sort((left, right) => left.label.localeCompare(right.label, 'de'))
  }

  /** „hidden“: Der Verweis führt zu etwas, das in der neuen Datei bewusst fehlt. */
  private resolve(file: OriginalFile, pointer: string): string | 'hidden' | undefined {
    if (pointer === voidPointer) return this.version === '7.0' ? pointer : undefined
    const target = file.roots.get(pointer)
    if (!target) return undefined
    switch (target.tag) {
      case 'INDI': {
        const personId = file.personIds.get(pointer)
        return personId && (this.references.person(personId) ?? 'hidden')
      }
      case 'FAM': {
        const parents = this.parentsOf(file, target)
        return parents && (this.references.family(parents) ?? 'hidden')
      }
      case 'SOUR':
        return this.references.source(file.sourceIds.get(pointer) ?? '') ?? 'hidden'
      case 'OBJE':
        return this.references.media(file.mediaIds.get(`${pointer}#0`) ?? '') ?? 'hidden'
      default: {
        const repositoryId = target.tag === 'REPO' ? this.repositoryIdOf(file, target) : undefined
        return repositoryId ? this.references.repository(repositoryId) ?? 'hidden' : this.extraRecord(file, target)
      }
    }
  }

  private extraRecord(file: OriginalFile, record: GedcomRecord): string {
    const known = this.extraRefs.get(record)
    if (known) return known
    const ref = `@X${this.extraRefs.size + 1}@`
    this.extraRefs.set(record, ref)
    const text = fullText(record)
    const content = record.children.filter(({ tag }) => !ignored.has(tag))
      .flatMap((child) => this.convert(file, child, 1, [record.tag]) ?? [])
    // Eine gemeinsame Notiz heißt in 7.0 SNOTE und in 5.5.1 NOTE.
    const tag = ['NOTE', 'SNOTE'].includes(record.tag) ? this.version === '7.0' ? 'SNOTE' : 'NOTE' : record.tag
    const head = text ? textLines(0, tag, text, this.version) : [`0 ${tag}`]
    this.extraLines.push(head[0].replace(/^0 /, `0 ${ref} `), ...head.slice(1), ...content)
    return ref
  }

  /** Schreibt einen Fund samt Unterangaben; undefined, wenn er auf eine nicht enthaltene Person verweist. */
  private convert(file: OriginalFile, record: GedcomRecord, level: number, path: string[]): string[] | undefined {
    const { tag, value } = record
    const ownPath = [...path, tag]
    const same = file.version === this.version
    const lost = (): string[] => {
      this.lose(ownPath)
      return []
    }
    if (isPointer(value) && ['NOTE', 'SNOTE'].includes(file.roots.get(value)?.tag ?? '')) {
      return textLines(level, 'NOTE', file.notes.get(value), this.version)
    }
    let text = tag === 'DATE' ? value : fullText(record)
    if (isPointer(value)) {
      const target = this.resolve(file, value)
      if (target === undefined) return lost()
      if (target === 'hidden') {
        // Quellen, Medien und Archive fehlen einzeln; bei Personen könnte auch der übrige Text sie verraten.
        return ['SOUR', 'OBJE', 'REPO'].includes(file.roots.get(value)?.tag ?? '') ? [] : undefined
      }
      text = target
    }
    if (!same && tag === 'ASSO' && path.join() === 'INDI' && isPointer(text)) {
      return this.convertAssociation(record, level, text)
    }
    if (!same && !tag.startsWith('_') && (!portable.has(tag) || (tag === 'TYPE' && path[0] === 'OBJE'))) return lost()
    if (tag === 'DATE' && !same && text.includes('@#')) return lost()
    if (tag === 'RESN') text = this.version === '7.0' ? text.toUpperCase() : text.toLowerCase()

    const parts: string[] = []
    for (const child of record.children) {
      if (ignored.has(child.tag)) continue
      const lines = this.convert(file, child, level + 1, ownPath)
      if (!lines) return undefined
      parts.push(...lines)
    }
    const own = isPointer(text) || tag === 'DATE' ? [`${level} ${tag}${text && ` ${text}`}`]
      : text.trim() ? textLines(level, tag, text, this.version) : [`${level} ${tag}`]
    return [...own, ...parts]
  }

  /** Beteiligte einer Person: 5.5.1 beschreibt die Rolle frei, 7.0 kennt feste Rollen und einen Wortlaut. */
  private convertAssociation(record: GedcomRecord, level: number, ref: string): string[] {
    const role = children(record, 'ROLE')[0]
    const phrase = role && children(role, 'PHRASE')[0]
    const relation = children(record, 'RELA')[0]
    const text = [phrase, relation].map((entry) => entry && fullText(entry).trim()).find(Boolean) || role?.value || 'Bezug'
    for (const child of record.children) {
      if (!ignored.has(child.tag) && !['ROLE', 'RELA', 'TYPE'].includes(child.tag)) this.lose(['INDI', 'ASSO', child.tag])
    }
    return [`${level} ASSO ${ref}`, ...this.version === '7.0'
      ? [`${level + 1} ROLE OTHER`, ...textLines(level + 2, 'PHRASE', text, this.version)]
      : textLines(level + 1, 'RELA', text, this.version)]
  }

  private write({ file }: Original, record: GedcomRecord, level: number, path: string[]): string[] {
    return this.convert(file, record, level, path) ?? []
  }

  /**
   * Ergänzt die Zeilen einer Angabe. Funde unter Datum und Ort gelten nur, solange diese unverändert sind.
   */
  private complete(
    original: Original, lines: string[], level: number, path: string[], found: Leftover[],
    unchanged: Record<string, boolean>
  ): string[] {
    let result = lines
    const direct: string[] = []
    for (const { record, within } of found) {
      const [parent] = within
      if (within.length === 0) {
        direct.push(...this.write(original, record, level + 1, path))
      } else if (within.length === 1 && parent in unchanged) {
        if (!unchanged[parent]) continue
        result = insertUnder(result, level + 1, parent, this.write(original, record, level + 2, [...path, parent]))
      } else {
        this.lose([...path, ...within, record.tag])
      }
    }
    return [...result, ...direct]
  }

  private completeEvent(
    original: Original, lines: string[], current: { date?: string; place?: string }, path: string[], spec = eventSpec,
    swapSpouses = false
  ): string[] {
    const { record } = original
    const place = children(record, 'PLAC')[0]
    const sameDate = (current.date?.trim() || undefined) === parseDate(children(record, 'DATE')[0])
    const samePlace = (current.place?.trim() || undefined) === ((place && fullText(place).trim()) || undefined)
    const found = leftovers(record, spec, original.file.taken)
      // Das Alter ergibt sich aus dem Datum und wäre nach dessen Änderung falsch.
      .filter((entry) => sameDate || entry.record.tag !== 'AGE')
      .map((entry) => swapSpouses && ['HUSB', 'WIFE'].includes(entry.record.tag)
        ? { ...entry, record: { ...entry.record, tag: entry.record.tag === 'HUSB' ? 'WIFE' : 'HUSB' } } : entry)
    if (lines.length === 0) {
      // Eine Geburt ganz ohne Angaben zeigt die App nicht an, deshalb fehlt hier die Zeile zum Anhängen.
      if (!sameDate || !samePlace) return lines
      for (const entry of found) this.lose([...path, ...entry.within, entry.record.tag])
      return lines
    }
    return this.withCoordinates(
      this.complete(original, lines, 1, path, found, { DATE: sameDate, PLAC: samePlace }), current.place, samePlace ? original : undefined)
  }

  /**
   * Ein Ortstext hat in der App nur einmal Koordinaten. Nennt eine Datei für zwei gleichnamige Orte verschiedene, behält
   * jedes Ereignis seine eigenen; nur selbst eingetragene gelten überall.
   */
  private withCoordinates(lines: string[], placeText: string | undefined, original?: Original): string[] {
    const name = placeText?.trim()
    if (!name || lines.length === 0) return lines
    const place = original && children(original.record, 'PLAC')[0]
    const [map] = place ? children(place, 'MAP') : []
    if (map && !original!.file.taken.has(map.lineNumber)) return lines
    const current = this.references.coordinates(name)
    if (!current) return lines
    const known = this.fileCoordinates.get(name)
    const isFromFile = known?.has(coordinatesKey(current)) ?? false
    if (place && !map && isFromFile && known!.size > 1) return lines
    const { latitude, longitude } = (map && isFromFile && coordinatesOf(place!)) || current
    return insertUnder(lines, 2, 'PLAC', [
      '3 MAP', `4 LATI ${latitude < 0 ? 'S' : 'N'}${Math.abs(latitude)}`, `4 LONG ${longitude < 0 ? 'W' : 'E'}${Math.abs(longitude)}`
    ])
  }

  /**
   * Beteiligte an einem Ereignis: in 7.0 dort, in 5.5.1 bei der Person oder, wo das nicht geht, als Notiz am Ereignis.
   * „path“ nennt Person oder Familie und das Ereignis. Wer in der neuen Datei fehlt, wird auch nicht gezählt.
   */
  participant(entry: Participant, path: string[], owner?: { event: string }): { event: string[]; person: string[] } {
    const none = { event: [], person: [] }
    const ref = entry.participantId ? this.references.person(entry.participantId) : undefined
    if (entry.participantId && !ref) return none
    const original = this.participants.get(this.originalId(entry.id))
    const ownPath = [...path, 'ASSO']
    if (this.version === '7.0') {
      if (original?.file.version === '7.0' && this.isUnchanged(entry, original)) {
        return { event: this.write(original, original.record, 2, path), person: [] }
      }
      const { tag, phrase } = gedcomRole(entry)
      const lines = [
        `2 ASSO ${ref ?? voidPointer}`, ...ref ? [] : textLines(3, 'PHRASE', entry.name, this.version),
        `3 ROLE ${tag}`, ...textLines(4, 'PHRASE', phrase, this.version), ...textLines(3, 'NOTE', entry.notes, this.version)
      ]
      return { event: original ? this.complete(
        original, lines, 2, ownPath, leftovers(original.record, participantSpec, original.file.taken), {}) : lines, person: [] }
    }
    for (const { record, within } of original ? leftovers(original.record, participantSpec, original.file.taken) : []) {
      this.lose([...ownPath, ...within, record.tag])
    }
    const person = entry.participantId ? this.references.details(entry.participantId) : undefined
    const role = roleName(entry, person?.sex)
    if (ref && owner) {
      return { event: [], person: [
        `1 ASSO ${ref}`, ...textLines(2, 'RELA', `${role} ${owner.event}`, this.version), ...textLines(2, 'NOTE', entry.notes, this.version)
      ] }
    }
    this.lose(ownPath)
    const name = person ? displayName(person) : entry.name
    return { event: textLines(2, 'NOTE', [`${role}: ${name}`, entry.notes].filter(Boolean).join('\n'), this.version), person: [] }
  }

  private isUnchanged(entry: Participant, { file, record }: Original): boolean {
    const parsed = participantOf(record, file.notes)
    return parsed !== undefined && (parsed.pointer && file.personIds.get(parsed.pointer)) === entry.participantId
      && (['name', 'role', 'roleText', 'notes'] as const).every((key) => (key === 'name' && entry.participantId) || parsed[key] === entry[key])
  }

  name(personId: string, detailId: string | undefined, lines: string[], current: { firstName: string; lastName: string }): string[] {
    const person = this.people.get(personId)
    const main = person && children(person.record, 'NAME')[0]
    const original = detailId ? this.detailOf(detailId) : main && { file: person.file, record: main }
    if (!original || lines.length === 0) return lines
    const { record } = original
    const text = (tag: string): string | undefined => children(record, tag)[0]?.value.replace(/@@/g, '@')
    const first = text('GIVN') ?? record.value.replace(/\/[^/]*\//, '').trim().replace(/@@/g, '@')
    const last = text('SURN') ?? record.value.match(/\/([^/]*)\//)?.[1].replace(/@@/g, '@') ?? ''
    const found = leftovers(record, nameSpec, original.file.taken)
    if (first.trim() !== current.firstName.trim() || last.trim() !== current.lastName.trim()) {
      for (const { record: { tag }, within } of found) this.lose(['INDI', 'NAME', ...within, tag])
      return lines
    }
    // Der Namenstext enthält auch die Zusätze; ohne sie wäre er für andere Programme unvollständig.
    const hasAffix = found.some(({ record: { tag }, within }) =>
      within.length === 0 && ['NPFX', 'SPFX', 'NSFX'].includes(tag))
    const own = hasAffix ? [...textLines(1, 'NAME', fullText(record), this.version), ...lines.slice(1)] : lines
    return this.complete(original, own, 1, ['INDI', 'NAME'], found, {})
  }

  personEvent(
    personId: string, tag: 'BIRT' | 'DEAT', lines: string[], current: { date?: string; place?: string } = {}
  ): string[] {
    const person = this.people.get(personId)
    const record = person && children(person.record, tag)[0]
    if (!record) return this.withCoordinates(lines, current.place)
    const spec = tag === 'DEAT' ? { ...eventSpec, CAUS: {} } : eventSpec
    return this.completeEvent({ file: person.file, record }, lines, current, ['INDI', tag], spec)
  }

  furtherEvent(detailId: string, lines: string[], current: { type: string; date?: string; place?: string }): string[] {
    const original = this.detailOf(detailId)
    return original ? this.completeEvent(
      original, lines, current, [original.owner!, original.record.tag], { ...eventSpec, ADDR: {} }) : this.withCoordinates(lines, current.place)
  }

  /** Alles, was unmittelbar bei der Person steht. */
  person(personId: string, isPrivate: boolean): string[] {
    const [main, ...others] = this.originalsOf(personId)
    if (!main) return []
    // Aus derselben Datei auf zwei Geräten importiert, stehen dieselben Angaben in beiden Einträgen.
    const seen = new Set<string>()
    const isNew = ({ record }: Leftover): boolean => {
      const text = fingerprint(record)
      if (text === undefined || !seen.has(text)) return Boolean(seen.add(text ?? ''))
      return false
    }
    const extras = ({ file, record }: Original, tag: string, spec: Spec): Leftover[] =>
      children(record, tag).slice(0, 1).flatMap((entry) => leftovers(entry, spec, file.taken))
    const facts = [['NAME', nameSpec], ['BIRT', eventSpec], ['DEAT', { ...eventSpec, CAUS: {} }]] as const
    for (const [tag, spec] of facts) extras(main, tag, spec).forEach(isNew)
    const lines = this.personRecord(main, isPrivate, isNew)
    for (const other of others) {
      // Zusätze zu Name, Geburt und Tod gehören zu Angaben, die beim Zusammenführen vielleicht nicht galten.
      for (const [tag, spec] of facts) {
        for (const { record, within } of extras(other, tag, spec).filter(isNew)) {
          this.lose(['INDI', tag, ...within, record.tag])
        }
      }
      lines.push(...this.personRecord(other, isPrivate, isNew))
    }
    return lines
  }

  private personRecord(original: Original, isPrivate: boolean, isNew: (entry: Leftover) => boolean): string[] {
    const { record } = original
    const spec: Spec = { NAME: 'done', BIRT: 'done', DEAT: 'done', SOUR: 'done', FAMC: 'done', FAMS: {}, SEX: {}, OBJE: media, ...note }
    for (const { record: detail } of furtherDetails(record)) spec[detail.tag] = 'done'
    const found = leftovers(record, spec, original.file.taken).filter(({ record: { tag, value }, within }) =>
      within.length > 0 || tag !== 'RESN' || (!isPrivate && !/confidential|privacy/i.test(value)))
    return this.complete(original, [], 0, ['INDI'], found.filter(isNew), {})
  }

  /** Ergänzt die Verbindung eines Kindes zu seiner Elternfamilie. */
  childLink(childId: string, parentIds: string[], lines: string[], pedigree: string): string[] {
    const key = parentsKey(parentIds)
    const [found] = this.originalsOf(childId).flatMap(({ file, record }) => children(record, 'FAMC')
      .filter(({ value, children: parts }) => {
        const family = file.roots.get(value)
        const parents = family && this.parentsOf(file, family)
        const pedi = parts.find(({ tag }) => tag === 'PEDI')?.value.trim().toLowerCase()
        const kind = pedi === 'adopted' || pedi === 'foster' ? pedi : 'birth'
        return parents && parentsKey(parents) === key && kind === pedigree
      }).map((link) => ({ file, link })))
    if (!found) return lines
    const { file, link } = found
    const kind = children(link, 'PEDI')[0]?.value.trim()
    let own = lines
    if (kind && !['birth', 'adopted', 'foster'].includes(kind.toLowerCase())) {
      if (file.version === this.version) own = lines.map((line) => line.startsWith('2 PEDI') ? `2 PEDI ${kind}` : line)
      else this.lose(['INDI', 'FAMC', 'PEDI'])
    }
    return this.complete({ file, record: link }, own, 1, ['INDI', 'FAMC'], leftovers(link, { PEDI: {} }, file.taken), { PEDI: true })
  }

  familyEvent(
    parentIds: string[], tag: 'MARR' | 'DIV', lines: string[], current: { date?: string; place?: string } = {},
    husbandId?: string
  ): string[] {
    const [original, ...others] = (this.families.get(parentsKey(parentIds)) ?? []).flatMap(({ file, record }) =>
      children(record, tag).slice(0, 1).map((event) => ({ file, record: event, family: record })))
    if (!original || lines.length === 0) return this.withCoordinates(lines, current.place)
    for (const { file, record } of others) {
      for (const entry of leftovers(record, eventSpec, file.taken)) this.lose(['FAM', tag, ...entry.within, entry.record.tag])
    }
    const husband = children(original.family, 'HUSB')[0]
    const swap = husband !== undefined && original.file.personIds.get(husband.value) !== husbandId
    return this.completeEvent(original, lines, current, ['FAM', tag], eventSpec, swap)
  }

  family(parentIds: string[]): string[] {
    return (this.families.get(parentsKey(parentIds)) ?? []).flatMap((original) => {
      const spec: Spec = {
        HUSB: {}, WIFE: {}, CHIL: {}, MARR: 'done', DIV: 'done', SOUR: 'done', OBJE: media, ...note
      }
      for (const { record } of furtherDetails(original.record, parentIds.length === 1)) spec[record.tag] = 'done'
      return this.complete(original, [], 0, ['FAM'], leftovers(original.record, spec, original.file.taken), {})
    })
  }

  citation(citation: Citation, level: number, lines: string[]): string[] {
    // Nach einer Änderung genügt es, dass der Beleg zu dieser Angabe eindeutig ist.
    // Ein kopierter Name oder ein kopiertes Ereignis zählt wie sein Original.
    const own = { ...citation, detailId: citation.detailId && this.originalId(citation.detailId) }
    const loose = this.citations.get(citationKey(own, false)) ?? []
    const original = this.citations.get(citationKey(own, true))?.[0] ?? (loose.length === 1 ? loose[0] : undefined)
    return original
      ? this.complete(original, lines, level, ['SOUR'], leftovers(original.record, citationSpec, original.file.taken), {}) : lines
  }

  source(sourceId: string): string[] {
    const original = this.sources.get(sourceId)
    return original ? this.complete(original, [], 0, ['SOUR'], leftovers(original.record, sourceSpec, original.file.taken), {}) : []
  }

  /** Verweis einer Quelle auf ihr Archiv, mit Signatur. */
  archive({ id, repositoryId, callNumber }: Source): string[] {
    const ref = repositoryId && this.references.repository(repositoryId)
    if (!ref && !callNumber) return []
    const lines = [
      ref ? `1 REPO ${ref}` : this.version === '7.0' ? `1 REPO ${voidPointer}` : '1 REPO', ...textLines(2, 'CALN', callNumber, this.version)
    ]
    const original = this.archives.get(id)
    const target = original?.file.roots.get(original.record.value)
    const originalId = original && target && this.repositoryIdOf(original.file, target)
    if (!original || originalId !== (ref ? repositoryId : undefined)) return lines
    const [call] = children(original.record, 'CALN')
    return this.complete(original, lines, 1, ['SOUR', 'REPO'], leftovers(original.record, { CALN: {} }, original.file.taken), {
      CALN: call !== undefined && fullText(call).trim() === callNumber
    })
  }

  /** Dasselbe Archiv kann in mehreren Dateien stehen; was die App davon nicht zeigt, kommt aus jeder mit. */
  repository(repository: Repository, ref: string): string[] {
    const [original, ...others] = this.repositories.get(repository.id) ?? []
    const known = original && repositoryOf(original.record, original.file.notes)
    const address = original && children(original.record, 'ADDR')[0]
    const lines = [
      `0 ${ref} REPO`, ...textLines(1, 'NAME', repository.name, this.version),
      ...address && known?.address === repository.address ? this.write(original, address, 1, ['REPO'])
        : textLines(1, 'ADDR', repository.address, this.version),
      ...textLines(1, 'WWW', repository.url, this.version), ...textLines(1, 'NOTE', repository.notes, this.version)
    ]
    if (!original) return lines
    const contentOf = ({ file }: Original, record: GedcomRecord): string =>
      JSON.stringify([record.tag === 'SNOTE' ? 'NOTE' : record.tag, file.notes.get(record.value) ?? fingerprint(record) ?? record.value])
    const seen = new Set(original.record.children.map((record) => contentOf(original, record)))
    const further = others.flatMap((other) => other.record.children.flatMap((record) => {
      const content = contentOf(other, record)
      if (ignored.has(record.tag) || record.tag === 'NAME' || seen.has(content)) return []
      seen.add(content)
      if (record.tag !== 'ADDR') return this.write(other, record, 1, ['REPO'])
      for (const { record: part } of leftovers(record, {}, other.file.taken)) this.lose(['REPO', 'ADDR', part.tag])
      return []
    }))
    return [...this.complete(
      original, lines, 0, ['REPO'], leftovers(original.record, repositorySpec, original.file.taken), {}), ...further]
  }

  /** Ein Medium an der Quelle selbst. */
  mediaOfSource(sourceId: string, mediaId: string, lines: string[]): string[] {
    const original = this.sourceMedia.get(parentsKey([sourceId, mediaId]))
    return original
      ? this.complete(original, lines, 1, ['SOUR', 'OBJE'], leftovers(original.record, {}, original.file.taken), {}) : lines
  }

  mediaRecord(mediaId: string, lines: string[]): string[] {
    const original = this.media.get(mediaId)
    if (!original) return lines
    let result = lines
    const direct: string[] = []
    const spec: Spec = { ...media, FILE: { FORM: {}, TITL: {} } }
    const [firstFile] = children(original.record, 'FILE')
    const own = { ...original.record, children: original.record.children.filter((child) => child.tag !== 'FILE' || child === firstFile) }
    for (const { record, within } of leftovers(own, spec, original.file.taken)) {
      const path = ['OBJE', ...within]
      if (within.length === 0) direct.push(...this.write(original, record, 1, path))
      else if (within.join() === 'FILE') result = insertUnder(result, 1, 'FILE', this.write(original, record, 2, path))
      else if (within.join() === 'FILE,FORM') result = insertUnder(result, 2, 'FORM', this.write(original, record, 3, path))
      else this.lose([...path, record.tag])
    }
    return [...result, ...direct]
  }

  /**
   * Erst abrufen, wenn alles andere geschrieben ist. Notizen ohne Bezug könnten von Personen handeln,
   * die in der neuen Datei fehlen; sie kommen deshalb nur mit, wenn niemand ausgelassen wird.
   */
  extraRecords(everyoneIncluded: boolean): string[] {
    for (const { file, record } of this.looseNotes.values()) {
      if (everyoneIncluded) this.extraRecord(file, record)
      else this.lose(['SNOTE'], 'Notizen ohne Bezug zu einer Person')
    }
    return this.extraLines
  }
}
