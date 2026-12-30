import { hasValue, nameTypeLabels, partnerEventLabels, personEventLabels } from './details'
import { normalizePlaceAccuracy } from './life-event'
import type {
  FurtherEvent, GedcomImportSummary, GedcomReferenceIssue, LifeEvent, Person, PersonName, Relationship
} from './types'

export interface GedcomRecord {
  level: number
  xref?: string
  tag: string
  value: string
  children: GedcomRecord[]
  lineNumber: number
}

// GEDCOM 7: "@VOID@" ist ein erlaubter Platzhalter für einen bewusst fehlenden Datensatz.
export const voidPointer = '@VOID@'

// 7.0 erlaubt eine Patch-Nummer (z. B. 7.0.14); 5.5 ist für die gelesenen Felder strukturgleich mit 5.5.1.
const supportedVersion = /^(?:7\.0(?:\.\d+)?|5\.5(?:\.1)?)$/

function splitGedcomLine(line: string): { level: number; xref?: string; tag: string; value: string } | null {
  // RootsMagic schreibt vereinzelt zwei Leerzeichen vor das Kennwort. Leerzeichen am Anfang eines Wertes bleiben erhalten.
  const match = line.match(/^(\d+) +(?:(@[^@]+@) +)?([A-Z0-9_]+)(?: (.*))?$/)
  if (!match) return null
  return { level: Number(match[1]), xref: match[2], tag: match[3], value: match[4] ?? '' }
}

export function parseGedcom(text: string): GedcomRecord[] {
  const roots: GedcomRecord[] = []
  const stack: GedcomRecord[] = []

  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  for (const [index, rawLine] of lines.entries()) {
    if (!rawLine.trim()) continue
    const parsed = splitGedcomLine(rawLine)
    if (!parsed || !Number.isSafeInteger(parsed.level)) {
      throw new Error(`Ungültige GEDCOM-Zeile ${index + 1}.`)
    }

    const record: GedcomRecord = { ...parsed, children: [], lineNumber: index + 1 }
    while (stack.length && stack[stack.length - 1].level >= record.level) stack.pop()
    if (record.level === 0) {
      roots.push(record)
    } else {
      const parent = stack[stack.length - 1]
      if (!parent || parent.level !== record.level - 1) {
        throw new Error(`Ungültige GEDCOM-Ebene in Zeile ${index + 1}.`)
      }
      parent.children.push(record)
    }
    stack.push(record)
  }
  return roots
}

export function children(record: GedcomRecord, tag: string): GedcomRecord[] {
  return record.children.filter((child) => child.tag === tag)
}

export function inspectGedcom(text: string): GedcomImportSummary {
  const roots = parseGedcom(text)
  const head = roots[0]
  if (head?.tag !== 'HEAD' || roots[roots.length - 1]?.tag !== 'TRLR') {
    throw new Error('GEDCOM-Datei benötigt einen HEAD- und einen abschließenden TRLR-Datensatz.')
  }
  const gedc = head?.children.find((record) => record.tag === 'GEDC')
  const version = gedc?.children.find((record) => record.tag === 'VERS')?.value ?? 'unbekannt'
  if (!supportedVersion.test(version)) {
    throw new Error(`Nicht unterstützte GEDCOM-Version: ${version}.`)
  }
  const encoding = head.children.find((record) => record.tag === 'CHAR')?.value
  if (encoding && encoding.toUpperCase() !== 'UTF-8') {
    throw new Error(`Nicht unterstützte GEDCOM-Zeichenkodierung: ${encoding}.`)
  }
  const ids = new Set<string>()
  for (const root of roots.filter((record) => record.tag === 'INDI' || record.tag === 'FAM')) {
    if (!root.xref) throw new Error(`GEDCOM-Datensatz ${root.tag} hat keine Kennung.`)
    if (ids.has(root.xref)) throw new Error(`GEDCOM-Kennung ${root.xref} ist mehrfach vorhanden.`)
    ids.add(root.xref)
  }
  const people = roots.filter((record) => record.tag === 'INDI').length
  const families = roots.filter((record) => record.tag === 'FAM').length
  const sources = roots.filter((record) => record.tag === 'SOUR').length

  const media = roots.filter((record) => record.tag === 'OBJE').length

  const supported = new Set([
    'HEAD', 'GEDC', 'VERS', 'FORM', 'CHAR', 'LANG', 'SOUR', 'NAME', 'VERS', 'DATE',
    'TIME', 'SUBM', 'FILE', 'COPR', 'INDI', 'SEX', 'GIVN', 'SURN', 'TYPE', 'BIRT',
    'PLAC', 'FAMC', 'FAMS', 'FAM', 'HUSB', 'WIFE', 'CHIL', 'MARR', 'DIV', 'CHAN',
    'TRLR', 'EVEN', 'ASSO', 'ROLE', 'DEAT', 'NOTE', 'OBJE', 'SNOTE', 'SOUR',
    'ADDR', 'PHRASE', 'PEDI', 'RESN', 'CONC', 'CONT', 'CAUS',
    'NICK', '_RUFNAME', placeAccuracyTag, ...Object.keys(personEventLabels), ...Object.keys(partnerEventLabels),
    'TITL', 'AUTH', 'PUBL', 'ABBR', 'TEXT', 'PAGE', 'DATA', 'QUAY'
  ])
  const unsupportedTags = [...new Set(roots.flatMap((root) => collectTags(root)).filter((tag) => !supported.has(tag)))].sort()

  return { version, people, families, sources, media, looseNotes: findLooseNotes(roots).length, unsupportedTags }
}

function collectTags(record: GedcomRecord): string[] {
  return [record.tag, ...record.children.flatMap(collectTags)]
}

function unescapeText(value: string | undefined): string | undefined {
  return value?.replace(/@@/g, '@')
}

/** Reine Textangaben stehen in GEDCOM 7 unter PHRASE, in 5.5.1 in Klammern. */
export function parseDate(date: GedcomRecord | undefined): string | undefined {
  if (!date) return undefined
  const phrase = children(date, 'PHRASE')[0]?.value
  const text = date.value.trim() || phrase
  return unescapeText(text?.replace(/^\((.*)\)$/, '$1')) || undefined
}

/** Setzt einen auf CONT (neue Zeile) und CONC (Fortsetzung) verteilten Text wieder zusammen. */
export function fullText(record: GedcomRecord): string {
  return [record.value, ...record.children.flatMap((child) =>
    child.tag === 'CONT' ? [`\n${child.value}`] : child.tag === 'CONC' ? [child.value] : []
  )].join('').replace(/@@/g, '@')
}

/** GEDCOM kennt keine Genauigkeit für Orte, deshalb steht sie unter einem eigenen Kürzel. */
export const placeAccuracyTag = '_BONSAI_ACC'

function parseEvent(record: GedcomRecord, tag: string): LifeEvent | undefined {
  const event = children(record, tag)[0]
  if (!event) return undefined
  const text = (name: string): string | undefined => {
    const child = children(event, name)[0]
    return (child && fullText(child).trim()) || undefined
  }
  const place = children(event, 'PLAC')[0]
  const placeAccuracy = normalizePlaceAccuracy(place && children(place, placeAccuracyTag)[0]?.value, text('PLAC'))
  return {
    date: parseDate(children(event, 'DATE')[0]), place: text('PLAC'), description: text('TYPE'),
    ...(placeAccuracy ? { placeAccuracy } : {})
  }
}

/** Gemeinsam genutzte Notizen stehen in 7.0 als SNOTE, in 5.5.1 als NOTE mit eigener Kennung. */
export function collectSharedNotes(roots: GedcomRecord[]): Map<string, string> {
  return new Map(roots.flatMap((record) =>
    record.xref && ['NOTE', 'SNOTE'].includes(record.tag) ? [[record.xref, fullText(record)]] : []))
}

/** Kennungen aller Datensätze, auf die irgendwo verwiesen wird. */
export function collectPointers(roots: GedcomRecord[]): Set<string> {
  const used = new Set<string>()
  const collect = (record: GedcomRecord): void => {
    if (/^@[^@]+@$/.test(record.value)) used.add(record.value)
    record.children.forEach(collect)
  }
  roots.forEach(collect)
  return used
}

/** Gemeinsame Notizen, auf die nichts in der Datei verweist. */
export function findLooseNotes(roots: GedcomRecord[], used = collectPointers(roots)): GedcomRecord[] {
  return roots.filter(({ tag, xref }) => ['NOTE', 'SNOTE'].includes(tag) && !(xref && used.has(xref)))
}

/**
 * Fasst alle Notizen eines Datensatzes zu einem Text zusammen. Notizen an Name und Ereignissen
 * erhalten eine Überschrift, damit ihr Bezug erkennbar bleibt.
 */
export function parseNotes(
  record: GedcomRecord, sharedNotes: Map<string, string>, sections: Record<string, string>
): string | undefined {
  const read = (parent: GedcomRecord): string[] => parent.children
    .filter((child) => child.tag === 'NOTE' || child.tag === 'SNOTE')
    .map((note) => (/^@[^@]+@$/.test(note.value) ? sharedNotes.get(note.value) ?? '' : fullText(note)).trim())
    .filter(Boolean)
  const notes = [
    ...read(record),
    ...Object.entries(sections).flatMap(([tag, label]) =>
      children(record, tag).flatMap(read).map((note) => `${label}: ${note}`))
  ]
  return [...new Set(notes)].join('\n\n') || undefined
}

/** Gramps vergibt Titel wie „Tod von Anna Beispiel“; sie enthalten keine zusätzliche Angabe. */
function withoutGeneratedTitle(description: string | undefined, person: Person): string | undefined {
  const name = description?.match(/^(?:Geburt von|Tod von|Birth of|Death of) (.+)$/)?.[1]
  const words = (text: string): string => text.replace(/\s+/g, ' ').trim()
  return name && words(name) === words(`${person.firstName} ${person.lastName}`) ? undefined : description
}

export interface FurtherDetail {
  id: string
  kind: 'name' | 'event'
  record: GedcomRecord
}

/**
 * Findet Namen und Ereignisse, die über den ersten Namen und die festen Angaben hinausgehen.
 * Bei einer Familie mit nur einem Elternteil gehören auch Heirat und Scheidung dazu.
 */
export function furtherDetails(owner: GedcomRecord, singleParent = false): FurtherDetail[] {
  const isPerson = owner.tag === 'INDI'
  const labels = isPerson ? personEventLabels : partnerEventLabels
  const fixed = singleParent ? [] : isPerson ? ['NAME', 'BIRT', 'DEAT'] : ['MARR', 'DIV']
  const counts = new Map<string, number>()
  return owner.children.flatMap((record): FurtherDetail[] => {
    const isName = isPerson && record.tag === 'NAME'
    if (!isName && !Object.hasOwn(labels, record.tag)) return []
    const position = (counts.get(record.tag) ?? 0) + 1
    counts.set(record.tag, position)
    if (position === 1 && fixed.includes(record.tag)) return []
    return [{ id: `${owner.xref}:${record.tag}:${position}`, kind: isName ? 'name' : 'event', record }]
  })
}

function parseName(name: GedcomRecord | undefined): Omit<PersonName, 'id'> {
  const part = (tag: string): string | undefined => name?.children.find((child) => child.tag === tag)?.value
  const type = name && children(name, 'TYPE')[0]
  const phrase = type && children(type, 'PHRASE')[0]?.value
  const known = type?.value.trim().toLowerCase() ?? ''
  const nickname = unescapeText(part('NICK'))?.trim()
  // GEDCOM kennt keinen Rufnamen; Gramps schreibt ihn unter diesem eigenen Kürzel.
  const callName = unescapeText(part('_RUFNAME'))?.trim()
  const nameType = Object.hasOwn(nameTypeLabels, known) ? known : unescapeText(phrase ?? type?.value)?.trim()
  return {
    firstName: unescapeText(part('GIVN') ?? name?.value.replace(/\/[^/]*\//, '').trim()) ?? '',
    lastName: unescapeText(part('SURN') ?? name?.value.match(/\/([^/]*)\//)?.[1]) ?? '',
    ...(nickname ? { nickname } : {}),
    ...(callName ? { callName } : {}),
    ...(nameType ? { type: nameType } : {})
  }
}

function parseFurtherEvent(
  { id, record }: FurtherDetail, sharedNotes: Map<string, string>, owner?: Person
): FurtherEvent {
  const { tag } = record
  const { date, place, placeAccuracy, description } = parseEvent({ ...record, tag: '', children: [record] }, tag)!
  const value = fullText(record).trim()
  const name = owner && description?.match(/^\S+ (?:von|of) (.+)$/)?.[1]
  const generated = name?.trim() === `${owner?.firstName} ${owner?.lastName}`.trim()
  const address = children(record, 'ADDR').map((child) => fullText(child).trim()).filter(Boolean)
  const notes = [
    ...address.map((text) => `Adresse: ${text}`),
    // Notizen zu Geburt, Tod, Heirat und Scheidung stehen schon in den allgemeinen Notizen.
    ['BIRT', 'DEAT', 'MARR', 'DIV'].includes(tag) ? undefined : parseNotes(record, sharedNotes, {})
  ].filter(Boolean).join('\n\n')
  const event: FurtherEvent = { id, type: tag }
  if (value && hasValue(tag)) event.value = value
  if (date) event.date = date
  if (place) event.place = place
  if (placeAccuracy) event.placeAccuracy = placeAccuracy
  if (description && !(generated && tag !== 'EVEN' && tag !== 'FACT')) event.description = description
  if (notes) event.notes = notes
  return event
}

/** Bei einer Person sind Familienereignisse in GEDCOM nur als benanntes Ereignis erlaubt. */
function asPersonEvent(event: FurtherEvent): FurtherEvent {
  if (event.type === 'EVEN' || event.type === 'FACT') return event
  const label = { MARR: 'Heirat', DIV: 'Scheidung' }[event.type] ?? partnerEventLabels[event.type]
  return { ...event, type: 'EVEN', description: [label, event.description].filter(Boolean).join(', ') }
}

export function parsePeople(text: string): Person[] {
  const roots = parseGedcom(text)
  const sharedNotes = collectSharedNotes(roots)
  // Ohne zweiten Elternteil gibt es keine Partnerbeziehung, die Notizen der Familie tragen könnte.
  const familyNotes = new Map<string, string[]>()
  const familyEvents = new Map<string, FurtherEvent[]>()
  for (const family of roots.filter((record) => record.tag === 'FAM')) {
    const parents = [...children(family, 'HUSB'), ...children(family, 'WIFE')]
      .map((parent) => parent.value).filter((value) => value && value !== voidPointer)
    const notes = parseNotes(family, sharedNotes, { MARR: 'Heirat', DIV: 'Scheidung' })
    if (parents.length === 1) {
      familyEvents.set(parents[0], [
        ...familyEvents.get(parents[0]) ?? [],
        ...furtherDetails(family, true).map((detail) => asPersonEvent(parseFurtherEvent(detail, sharedNotes)))
      ])
    }
    if (parents.length === 1 && notes) {
      familyNotes.set(parents[0], [...familyNotes.get(parents[0]) ?? [], `Familie: ${notes}`])
    }
  }
  return roots
    .filter((record) => record.tag === 'INDI')
    .map((record) => {
      const { type: nameType, ...name } = parseName(children(record, 'NAME')[0])
      const birth = parseEvent(record, 'BIRT')
      const death = parseEvent(record, 'DEAT')
      const notes = [
        parseNotes(record, sharedNotes, { NAME: 'Name', BIRT: 'Geburt', DEAT: 'Tod' }),
        ...familyNotes.get(record.xref ?? '') ?? []
      ].filter(Boolean).join('\n\n')
      const isPrivate = children(record, 'RESN').some((child) => /confidential|privacy/i.test(child.value))

      const person: Person = {
        id: record.xref ?? crypto.randomUUID(),
        ...name,
        ...(nameType ? { nameType } : {}),
        birthDate: birth?.date,
        birthPlace: birth?.place,
        ...(birth?.placeAccuracy ? { birthPlaceAccuracy: birth.placeAccuracy } : {}),
        sex: children(record, 'SEX')[0]?.value,
        ...(notes ? { notes } : {}),
        ...(isPrivate ? { private: true } : {})
      }
      const birthDescription = withoutGeneratedTitle(birth?.description, person)
      if (birthDescription) person.birthDescription = birthDescription
      if (death) {
        // CAUS ist das eigentliche Feld für die Todesursache, Gramps beschreibt den Tod dagegen in TYPE.
        const causes = children(record, 'DEAT').slice(0, 1)
          .flatMap((event) => children(event, 'CAUS')).map((cause) => fullText(cause).trim())
        const description = [withoutGeneratedTitle(death.description, person), ...causes]
        person.death = { ...death, description: [...new Set(description.filter(Boolean))].join(', ') || undefined }
      }
      const details = furtherDetails(record)
      const names = details.filter((detail) => detail.kind === 'name')
        .map((detail) => ({ id: detail.id, ...parseName(detail.record) }))
        .filter((entry) => entry.firstName || entry.lastName || entry.nickname)
      const events = [
        ...details.filter((detail) => detail.kind === 'event')
          .map((detail) => parseFurtherEvent(detail, sharedNotes, person)),
        ...familyEvents.get(record.xref ?? '') ?? []
      ]
      if (names.length > 0) person.names = names
      if (events.length > 0) person.events = events
      return person
    })
}

export function parseRelationships(text: string): Relationship[] {
  const relationships: Relationship[] = []
  const roots = parseGedcom(text)
  const sharedNotes = collectSharedNotes(roots)
  // Adoption und Pflege stehen beim Kind, nicht in der Familie.
  const parentTypes = new Map<string, Set<Relationship['type']>>()
  for (const person of roots.filter((record) => record.tag === 'INDI')) {
    for (const link of children(person, 'FAMC')) {
      const pedigree = children(link, 'PEDI')[0]?.value.trim().toLowerCase()
      const key = `${link.value} ${person.xref}`
      const types = parentTypes.get(key) ?? new Set()
      types.add(pedigree === 'adopted' ? 'adoptive_parent_child'
        : pedigree === 'foster' ? 'foster_parent_child' : 'parent_child')
      parentTypes.set(key, types)
    }
  }
  for (const family of roots.filter((record) => record.tag === 'FAM')) {
    const pointers = (tag: string): string[] =>
      children(family, tag).map((record) => record.value).filter((value) => value !== voidPointer)
    const husbands = pointers('HUSB')
    const wives = pointers('WIFE')
    const childrenIds = pointers('CHIL')

    const marriage = parseEvent(family, 'MARR')
    const divorce = parseEvent(family, 'DIV')
    const notes = parseNotes(family, sharedNotes, { MARR: 'Heirat', DIV: 'Scheidung' })
    const events = furtherDetails(family).map((detail) => parseFurtherEvent(detail, sharedNotes))

    for (const husband of husbands) {
      for (const wife of wives) {
        relationships.push({
          id: `${family.xref ?? 'FAM'}:partner:${husband}:${wife}`,
          type: 'partner',
          fromPersonId: husband,
          toPersonId: wife,
          status: divorce ? 'ended' : 'unknown',
          ...(marriage ? { marriage } : {}),
          ...(divorce ? { divorce } : {}),
          ...(notes ? { notes } : {}),
          ...(events.length > 0 ? { events } : {})
        })
      }
    }

    for (const parent of [...husbands, ...wives]) {
      for (const childId of childrenIds) {
        for (const type of parentTypes.get(`${family.xref} ${childId}`) ?? ['parent_child' as const]) {
          relationships.push({
            id: `${family.xref ?? 'FAM'}:${type}:${parent}:${childId}`,
            type,
            fromPersonId: parent,
            toPersonId: childId,
            status: 'unknown'
          })
        }
      }
    }
  }
  return relationships
}

export function inspectReferences(text: string): GedcomReferenceIssue[] {
  const roots = parseGedcom(text)
  const personIds = new Set(roots.filter((record) => record.tag === 'INDI').map((record) => record.xref))
  const familyIds = new Set(roots.filter((record) => record.tag === 'FAM').map((record) => record.xref))
  const issues: GedcomReferenceIssue[] = []
  for (const root of roots) {
    for (const child of root.children) {
      const expected = root.tag === 'FAM' && ['HUSB', 'WIFE', 'CHIL'].includes(child.tag)
        ? personIds
        : root.tag === 'INDI' && ['FAMC', 'FAMS'].includes(child.tag)
          ? familyIds
          : undefined
      if (expected && child.value !== voidPointer && !expected.has(child.value)) {
        issues.push({
          recordId: root.xref ?? root.tag,
          tag: child.tag,
          targetId: child.value,
          lineNumber: child.lineNumber
        })
      }
    }
  }
  return issues
}

export function selectImportRelationships(
  text: string,
  allowPartial: boolean
): { relationships: Relationship[]; issues: GedcomReferenceIssue[]; skippedFamilies: number } {
  const issues = inspectReferences(text)
  if (issues.length > 0 && !allowPartial) {
    throw new Error('Ein Teilimport mit ungeklärten Referenzen muss ausdrücklich bestätigt werden.')
  }
  const familyIds = new Set(
    parseGedcom(text).filter((record) => record.tag === 'FAM').map((record) => record.xref)
  )
  const skippedFamilies = new Set(
    issues.map((issue) => issue.recordId).filter((id) => familyIds.has(id))
  )
  const relationships = parseRelationships(text).filter((relationship) =>
    ![...skippedFamilies].some((id) => relationship.id.startsWith(`${id}:`))
  )
  return { relationships, issues, skippedFamilies: skippedFamilies.size }
}
