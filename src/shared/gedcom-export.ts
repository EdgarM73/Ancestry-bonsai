import { toGedcomDate } from './gedcom-date'
import { eventLabel, hasValue, nameTypeLabels } from './details'
import { placeAccuracyTag, voidPointer } from './gedcom'
import { escapeText, textLines } from './gedcom-lines'
import { parentsKey, PreservedContent } from './gedcom-preserve'
import type { PreservedOriginals } from './gedcom-preserve'
import { collectKin } from './kinship'
import { toFileExtension } from './media'
import { gedcomOccasions } from './participants'
import { protectPeople } from './private-people'
import { eventFactLabels } from './research'
import type {
  Citation, CitedFact, FurtherEvent, GedcomExportCheck, GedcomExportOptions, GedcomExportVersion, LifeEvent, Media, MediaRecords, Person,
  MediaLink, PersonName, Relationship, ResearchRecords, Source, SourceRecords
} from './types'

type ParentType = Exclude<Relationship['type'], 'partner'>

interface Family {
  parents: string[]
  children: Array<{ id: string; type: ParentType }>
  marriage?: LifeEvent
  divorce?: LifeEvent
  notes?: string
  events: FurtherEvent[]
  relationshipIds: string[]
}

export interface GedcomExportResult extends GedcomExportCheck {
  text: string
}

const noOriginals: PreservedOriginals = { files: [], sourceIds: new Map(), mediaIds: new Map() }

const noResearch: ResearchRecords = { participants: [], repositories: [], places: [], tasks: [], portraits: [] }

const pedigree: Record<ParentType, string> = {
  parent_child: 'birth',
  adoptive_parent_child: 'adopted',
  foster_parent_child: 'foster'
}

function groupBy<T>(entries: T[], key: (entry: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const entry of entries) {
    const group = groups.get(key(entry))
    if (group) group.push(entry)
    else groups.set(key(entry), [entry])
  }
  return groups
}

function pairKey(left: string, right: string): string {
  return JSON.stringify([left, right].sort())
}

/** Zu Nachkommen gehören auch deren Partner und die anderen Elternteile, sonst fehlte jeweils die halbe Familie. */
function selectBranch(
  relationships: Relationship[], { personId, direction }: NonNullable<GedcomExportOptions['branch']>
): Set<string> {
  const branch = collectKin(personId, relationships, direction)
  if (direction === 'ancestors') return branch
  const selected = new Set(branch)
  for (const { type, fromPersonId, toPersonId } of relationships) {
    if (type === 'partner') {
      if (branch.has(fromPersonId)) selected.add(toPersonId)
      if (branch.has(toPersonId)) selected.add(fromPersonId)
    } else if (branch.has(toPersonId) && toPersonId !== personId) {
      selected.add(fromPersonId)
    }
  }
  return selected
}

/** Verweise ohne Ziel; in einer richtigen Datei gibt es keine. */
export function findDanglingPointers(text: string): string[] {
  const lines = text.split(/\r?\n/)
  const known = new Set(lines.flatMap((line) => line.match(/^0 (@[^@]+@) /)?.[1] ?? []))
  return lines.flatMap((line) => line.match(/^\d+ \w+ (@[^@]+@)$/)?.[1] ?? [])
    .filter((pointer) => pointer !== voidPointer && !known.has(pointer))
}

function buildFamilies(people: Person[], relationships: Relationship[]): Family[] {
  const families = new Map<string, Family>()
  const familyOf = (parents: string[]): Family => {
    const key = JSON.stringify([...parents].sort())
    let family = families.get(key)
    if (!family) {
      family = { parents, children: [], events: [], relationshipIds: [] }
      families.set(key, family)
    }
    return family
  }

  const partners = new Set<string>()
  const parentsOf = new Map<string, Map<ParentType, string[]>>(people.map((person) => [person.id, new Map()]))
  for (const { id, type, fromPersonId, toPersonId, marriage, divorce, notes, events } of relationships) {
    if (type === 'partner') {
      partners.add(pairKey(fromPersonId, toPersonId))
      const family = familyOf([fromPersonId, toPersonId])
      family.marriage ??= marriage
      family.divorce ??= divorce
      family.notes ??= notes
      family.events.push(...events ?? [])
      family.relationshipIds.push(id)
      continue
    }
    const byType = parentsOf.get(toPersonId)!
    const parents = byType.get(type) ?? []
    if (!parents.includes(fromPersonId)) parents.push(fromPersonId)
    byType.set(type, parents)
  }

  for (const [id, byType] of parentsOf) {
    for (const [type, parents] of byType) {
      // Eine GEDCOM-Familie kennt höchstens zwei Eltern; Paare gehören dabei zusammen.
      const remaining = [...parents]
      while (remaining.length > 0) {
        const first = remaining.shift()!
        let partner = remaining.findIndex((other) => partners.has(pairKey(first, other)))
        if (partner < 0 && parents.length === 2 && remaining.length === 1) partner = 0
        const members = partner < 0 ? [first] : [first, ...remaining.splice(partner, 1)]
        familyOf(members).children.push({ id, type })
      }
    }
  }
  return [...families.values()]
}

function dateLines(level: number, value: string | undefined, version: GedcomExportVersion): string[] {
  const date = value?.trim()
  if (!date) return []
  const structured = toGedcomDate(date, version)
  if (structured) return [`${level} DATE ${structured}`]
  return version === '7.0'
    ? [`${level} DATE`, `${level + 1} PHRASE ${escapeText(date, version)}`]
    : [`${level} DATE (${escapeText(date.replace(/^\((.*)\)$/, '$1'), version)})`]
}

export function citationLines(
  level: number, citation: Citation, sourceRef: string, version: GedcomExportVersion
): string[] {
  const data = [
    ...dateLines(level + 2, citation.date, version),
    ...textLines(level + 2, 'TEXT', citation.text, version)
  ]
  return [
    `${level} SOUR ${sourceRef}`,
    // GEDCOM 5.5.1 erlaubt für die Fundstelle 248 Zeichen.
    ...textLines(level + 1, 'PAGE', citation.page, version, 248),
    ...(data.length > 0 ? [`${level + 1} DATA`, ...data] : []),
    ...(citation.quality === undefined ? [] : [`${level + 1} QUAY ${citation.quality}`]),
    ...textLines(level + 1, 'NOTE', citation.notes, version)
  ]
}

export function sourceLines(source: Source, ref: string, version: GedcomExportVersion): string[] {
  return [
    `0 ${ref} SOUR`,
    ...textLines(1, 'TITL', source.title, version),
    ...textLines(1, 'AUTH', source.author, version),
    ...textLines(1, 'PUBL', source.publication, version),
    ...textLines(1, 'ABBR', source.abbreviation, version),
    ...textLines(1, 'TEXT', source.text, version),
    ...textLines(1, 'NOTE', source.notes, version)
  ]
}

function mediaLines(media: Media, ref: string, version: GedcomExportVersion): string[] {
  const format = media.format ?? 'application/octet-stream'
  return [
    `0 ${ref} OBJE`,
    `1 FILE ${escapeText(media.file, version)}`,
    `2 FORM ${escapeText(version === '7.0' ? format : toFileExtension(format), version)}`,
    `2 TITL ${escapeText(media.title, version)}`,
    ...textLines(1, 'NOTE', media.notes, version)
  ]
}

function placeLines(
  { place, placeAccuracy }: Pick<LifeEvent, 'place' | 'placeAccuracy'>, version: GedcomExportVersion
): string[] {
  const text = place?.trim()
  if (!text) return []
  return [`2 PLAC ${escapeText(text, version)}`, ...(placeAccuracy ? [`3 ${placeAccuracyTag} ${placeAccuracy}`] : [])]
}

export function eventLines(tag: string, event: LifeEvent | undefined, version: GedcomExportVersion): string[] {
  if (!event) return []
  const date = event.date?.trim()
  const place = event.place?.trim()
  const description = event.description?.trim()
  // "Y" bestätigt ein Ereignis, von dem weder Datum noch Ort bekannt ist.
  const lines = [date || place ? `1 ${tag}` : `1 ${tag} Y`]
  if (description) lines.push(`2 TYPE ${escapeText(description, version)}`)
  lines.push(...dateLines(2, date, version))
  lines.push(...placeLines(event, version))
  return lines
}

function birthOf(person: Person): LifeEvent | undefined {
  const { birthDate: date, birthPlace: place, birthPlaceAccuracy: placeAccuracy, birthDescription: description } = person
  return [date, place, description].some((value) => value?.trim()) ? { date, place, placeAccuracy, description } : undefined
}

export function furtherEventLines(event: FurtherEvent, version: GedcomExportVersion): string[] {
  const { type, value, date, place, description } = event
  const named = type === 'EVEN' || type === 'FACT'
  const lines = value ? textLines(1, type, value, version) : [`1 ${type}${date || place || hasValue(type) ? '' : ' Y'}`]
  // Ein allgemeines Ereignis muss in GEDCOM 7.0 benannt sein.
  const title = description?.trim() || (named && version === '7.0' ? 'Ereignis' : undefined)
  return [
    ...lines,
    ...(title ? [`2 TYPE ${escapeText(title, version)}`] : []),
    ...dateLines(2, date, version),
    ...placeLines(event, version),
    ...textLines(2, 'NOTE', event.notes, version)
  ]
}

function nameTypeLines(type: string | undefined, version: GedcomExportVersion): string[] {
  const text = type?.trim()
  if (!text) return []
  if (version === '5.5.1') return [`2 TYPE ${escapeText(text, version)}`]
  return Object.hasOwn(nameTypeLabels, text)
    ? [`2 TYPE ${text.toUpperCase()}`] : ['2 TYPE OTHER', `3 PHRASE ${escapeText(text, version)}`]
}

export function nameLines(person: Omit<PersonName, 'id'>, version: GedcomExportVersion): string[] {
  const first = escapeText(person.firstName, version)
  const last = escapeText(person.lastName, version)
  const nickname = escapeText(person.nickname ?? '', version)
  const callName = escapeText(person.callName ?? '', version)
  if (!first && !last && !nickname) return []
  // Schrägstriche begrenzen im NAME-Wert den Nachnamen und dürfen darin nicht vorkommen.
  const plain = (value: string): string => value.replace(/\//g, ' ')
  return [
    `1 NAME ${[plain(first), last && `/${plain(last)}/`].filter(Boolean).join(' ')}`.trimEnd(),
    ...nameTypeLines(person.type, version),
    ...(first ? [`2 GIVN ${first}`] : []),
    ...(last ? [`2 SURN ${last}`] : []),
    ...(nickname ? [`2 NICK ${nickname}`] : []),
    ...(callName ? [`2 _RUFNAME ${callName}`] : [])
  ]
}

export function sexLines(person: Person): string[] {
  const sex = person.sex?.trim().toUpperCase()
  if (!sex) return []
  return [`1 SEX ${['M', 'F', 'X', 'U'].includes(sex) ? sex : 'U'}`]
}

export function buildGedcom(
  everyone: Person[], everyRelationship: Relationship[], options: GedcomExportOptions,
  { sources, citations }: SourceRecords = { sources: [], citations: [] },
  { media, links }: MediaRecords = { media: [], links: [] },
  originals = noOriginals, { participants, repositories, places, tasks, portraits } = noResearch
): GedcomExportResult {
  const { version, privatePeople } = options
  const branch = options.branch && selectBranch(everyRelationship, options.branch)
  const allPeople = branch ? everyone.filter((person) => branch.has(person.id)) : everyone
  const allRelationships = branch ? everyRelationship.filter(({ fromPersonId, toPersonId }) =>
    branch.has(fromPersonId) && branch.has(toPersonId)) : everyRelationship
  const protectedPeople = privatePeople === 'include'
    ? 0 : allPeople.filter((person) => person.private).length
  const people = protectPeople(allPeople, privatePeople)
  const personById = new Map(people.map((person) => [person.id, person]))
  const relationships = allRelationships.filter((relationship) =>
    personById.has(relationship.fromPersonId) && personById.has(relationship.toPersonId))
  const families = buildFamilies(people, relationships)

  const citationsOf = new Map<string, Citation[]>()
  for (const citation of citations) {
    const owner = citation.personId ?? citation.relationshipId
    if (owner) citationsOf.set(owner, [...citationsOf.get(owner) ?? [], citation])
  }
  const sourceRef = new Map(sources.map((source, index) => [source.id, `@S${index + 1}@`]))
  const usedSources = new Set<string>()
  const mediaRef = new Map(media.map((entry, index) => [entry.id, `@O${index + 1}@`]))
  const usedMedia = new Set<string>()
  const personRef = new Map(people.map((person, index) => [person.id, `@I${index + 1}@`]))
  const isPlaceholder = (id: string): boolean => privatePeople === 'replace' && Boolean(personById.get(id)?.private)
  const familyRef = new Map(families.map((family, index) => [parentsKey(family.parents), `@F${index + 1}@`]))
  const repositoryRef = new Map(repositories.map(({ id }, index) => [id, `@R${index + 1}@`]))
  const usedRepositories = new Set<string>()
  const placeByName = new Map(places.map((place) => [place.name, place]))
  const usedPlaces = new Set<string>()
  const preserved = new PreservedContent(originals, relationships, version, {
    person: (id) => isPlaceholder(id) ? undefined : personRef.get(id),
    details: (id) => personById.get(id)!,
    repository: (id) => {
      if (repositoryRef.has(id)) usedRepositories.add(id)
      return repositoryRef.get(id)
    },
    coordinates: (name) => {
      usedPlaces.add(name)
      const { latitude, longitude } = placeByName.get(name) ?? {}
      return latitude === undefined || longitude === undefined ? undefined : { latitude, longitude }
    },
    family: (parents) => parents.some(isPlaceholder) ? undefined : familyRef.get(parentsKey(parents)),
    source: (id) => {
      if (sourceRef.has(id)) usedSources.add(id)
      return sourceRef.get(id)
    },
    media: (id) => {
      if (mediaRef.has(id)) usedMedia.add(id)
      return mediaRef.get(id)
    }
  })
  for (const { status, divorce } of relationships) {
    if (status === 'ended' && !divorce) preserved.lose(['_STATUS'], 'Beziehungsstatus „Beendet“ ohne Scheidung')
  }
  const ownerOf = (entry: { personId?: string; relationshipId?: string }): string => entry.personId ?? entry.relationshipId ?? ''
  const participantsOf = groupBy(participants, ownerOf)
  const linksOf = groupBy(links.filter((link) => mediaRef.has(link.mediaId)), (link) => link.sourceId ?? ownerOf(link))
  const mediaLinesOf = (level: number, selected: MediaLink[]): string[] =>
    [...new Set(selected.map(({ mediaId }) => mediaId))].map((id) => {
      usedMedia.add(id)
      return `${level} OBJE ${mediaRef.get(id)}`
    })

  /** Eine Angabe mit ihren Zeilen; „path“ nennt sie im Bericht, „label“ in GEDCOM 5.5.1 bei Beteiligten. */
  interface Fact { fact: CitedFact; lines: string[]; detailId?: string; path: string[]; label: string }
  /**
   * Hängt Belege, Medien und Beteiligte an die Zeilen der jeweiligen Angabe. Fehlt die Angabe selbst, stehen Belege und
   * Medien beim Datensatz, denn ein leeres Ereignis würde als eingetreten gelten.
   */
  const withRecords = (ownerIds: string[], facts: Fact[], rest: string[]): string[] => {
    const remaining = new Set(ownerIds.flatMap((id) => citationsOf.get(id) ?? []).filter(({ sourceId }) => sourceRef.has(sourceId)))
    const ownLinks = new Set(ownerIds.flatMap((id) => linksOf.get(id) ?? []))
    const ownParticipants = ownerIds.flatMap((id) => participantsOf.get(id) ?? [])
    const personLinesOf: string[] = []
    const takeLinks = (level: number, isWanted: (link: MediaLink) => boolean): string[] => {
      const selected = [...ownLinks].filter(isWanted)
      for (const link of selected) ownLinks.delete(link)
      return mediaLinesOf(level, selected)
    }
    const write = (level: number, selected: Citation[]): string[] => selected.flatMap((citation) => {
      remaining.delete(citation)
      usedSources.add(citation.sourceId)
      return [
        ...preserved.citation(citation, level, citationLines(level, citation, sourceRef.get(citation.sourceId)!, version)),
        ...takeLinks(level + 1, ({ citationId }) => citationId === citation.id)
      ]
    })
    const factLines = facts.flatMap(({ fact, lines, detailId, path, label }) => {
      const present = ownParticipants.filter((entry) => entry.fact === fact && entry.detailId === detailId)
        .map((entry) => preserved.participant(entry, path, entry.personId ? { event: label } : undefined))
      const presentLines = present.flatMap(({ event }) => event)
      personLinesOf.push(...present.flatMap(({ person }) => person))
      // Geboren ist jeder; der Tod oder eine Heirat stünde dagegen schon fest.
      const own = lines.length === 0 && presentLines.length > 0 && fact === 'birth' ? ['1 BIRT'] : lines
      return own.length === 0 ? [] : [
        ...own, ...presentLines,
        ...write(2, [...remaining].filter((citation) => citation.fact === fact && citation.detailId === detailId)),
        ...takeLinks(2, (link) => link.fact === fact && link.detailId === detailId)
      ]
    })
    const general = write(1, [...remaining])
    return [...factLines, ...takeLinks(1, () => true), ...rest, ...general, ...personLinesOf]
  }

  const eventFacts = (events: FurtherEvent[] | undefined, owner: 'INDI' | 'FAM'): Fact[] => (events ?? []).map((event) => ({
    fact: 'event', lines: preserved.furtherEvent(event.id, furtherEventLines(event, version), event), detailId: event.id,
    path: [owner, event.type], label: gedcomOccasions[event.type] ?? `(${eventLabel(event)})`
  }))
  const nameFact = (lines: string[], detailId?: string): Fact => ({ fact: 'name', lines, detailId, path: ['INDI', 'NAME'], label: '' })
  const fixedFact = (fact: 'birth' | 'death' | 'marriage' | 'divorce', path: string[], lines: string[]): Fact =>
    ({ fact, lines, path, label: gedcomOccasions[fact] ?? `(${eventFactLabels[fact]})` })

  const asChild = new Map<string, string[]>(people.map((person) => [person.id, []]))
  const asParent = new Map<string, string[]>(people.map((person) => [person.id, []]))
  const familyLines = families.flatMap((family) => {
    const ref = familyRef.get(parentsKey(family.parents))!
    // Heirat, Scheidung, Notizen und Belege verraten auch etwas über eine Person, die nur als Platzhalter erscheint.
    const hidesParent = family.parents.some(isPlaceholder)
    const lines = [`0 ${ref} FAM`]
    // HUSB und WIFE sind in GEDCOM feste Plätze; ohne passendes Geschlecht zählt die Reihenfolge.
    const sexOf = (id: string): string | undefined => personById.get(id)!.sex?.trim().toUpperCase()
    const [first, second] = family.parents
    const swap = second === undefined
      ? sexOf(first) === 'F'
      : (sexOf(first) === 'F' && sexOf(second) !== 'F') || (sexOf(second) === 'M' && sexOf(first) !== 'M')
    const [husband, wife] = swap ? [second, first] : [first, second]
    if (husband !== undefined) lines.push(`1 HUSB ${personRef.get(husband)}`)
    if (wife !== undefined) lines.push(`1 WIFE ${personRef.get(wife)}`)
    for (const parent of family.parents) asParent.get(parent)!.push(`1 FAMS ${ref}`)
    for (const id of new Set(family.children.map((child) => child.id))) {
      lines.push(`1 CHIL ${personRef.get(id)}`)
    }
    for (const child of family.children) {
      const type = pedigree[child.type]
      const link = [`1 FAMC ${ref}`, `2 PEDI ${version === '7.0' ? type.toUpperCase() : type}`]
      asChild.get(child.id)!.push(...hidesParent || isPlaceholder(child.id)
        ? link : preserved.childLink(child.id, family.parents, link, type))
    }
    if (!hidesParent) {
      lines.push(...withRecords(family.relationshipIds, [
        fixedFact('marriage', ['FAM', 'MARR'], preserved.familyEvent(
          family.parents, 'MARR', eventLines('MARR', family.marriage, version), family.marriage, husband)),
        fixedFact('divorce', ['FAM', 'DIV'], preserved.familyEvent(
          family.parents, 'DIV', eventLines('DIV', family.divorce, version), family.divorce, husband)),
        ...eventFacts(family.events, 'FAM')
      ], [
        ...textLines(1, 'NOTE', family.notes, version),
        ...preserved.family(family.parents)
      ]))
    }
    return lines
  })

  const header = version === '7.0'
    ? ['0 HEAD', '1 GEDC', '2 VERS 7.0', '1 SOUR ANCESTRY_BONSAI', '2 NAME Ancestry Bonsai']
    : [
        '0 HEAD', '1 SOUR ANCESTRY_BONSAI', '2 NAME Ancestry Bonsai', '1 SUBM @U1@',
        '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8',
        '0 @U1@ SUBM', '1 NAME Unbekannt'
      ]
  const personLines = people.flatMap((person) => {
    const hidden = isPlaceholder(person.id)
    const birth = birthOf(person)
    const { id, death } = person
    const mainName = nameLines({ ...person, type: person.nameType }, version)
    const [birthLines, deathLines] = [eventLines('BIRT', birth, version), eventLines('DEAT', death, version)]
    return [
      `0 ${personRef.get(person.id)} INDI`,
      ...(person.private ? [`1 RESN ${version === '7.0' ? 'CONFIDENTIAL' : 'confidential'}`] : []),
      ...withRecords(hidden ? [] : [id], [
        nameFact(hidden ? mainName : preserved.name(id, undefined, mainName, person)),
        ...(person.names ?? []).map((name) => nameFact(preserved.name(id, name.id, nameLines(name, version), name), name.id)),
        fixedFact('birth', ['INDI', 'BIRT'], hidden ? birthLines : preserved.personEvent(id, 'BIRT', birthLines, birth)),
        fixedFact('death', ['INDI', 'DEAT'], hidden ? deathLines : preserved.personEvent(id, 'DEAT', deathLines, death)),
        ...eventFacts(person.events, 'INDI')
      ], [
        ...sexLines(person),
        ...asChild.get(person.id)!,
        ...asParent.get(person.id)!,
        ...textLines(1, 'NOTE', person.notes, version),
        ...(hidden ? [] : preserved.person(id, Boolean(person.private)))
      ])
    ]
  })
  // Nicht zugeordnete Quellen und Medien könnten zu ausgelassenen Personen gehören.
  const everyoneIncluded = protectedPeople === 0 && !branch
  if (everyoneIncluded) {
    for (const { id } of sources) if (!citations.some((citation) => citation.sourceId === id)) usedSources.add(id)
    for (const { id } of media) if (!links.some((link) => link.mediaId === id)) usedMedia.add(id)
    for (const { id } of repositories) if (!sources.some(({ repositoryId }) => repositoryId === id)) usedRepositories.add(id)
  }
  // Übernommene Angaben können weitere Quellen und Medien nennen, deshalb so lange, bis keine mehr dazukommen.
  const sourceTexts = new Map<string, string[]>()
  const mediaTexts = new Map<string, string[]>()
  for (let size = -1; size !== usedSources.size + usedMedia.size;) {
    size = usedSources.size + usedMedia.size
    for (const source of sources) {
      if (!usedSources.has(source.id) || sourceTexts.has(source.id)) continue
      sourceTexts.set(source.id, [
        ...sourceLines(source, sourceRef.get(source.id)!, version), ...preserved.archive(source),
        ...(linksOf.get(source.id) ?? []).flatMap((link) =>
          preserved.mediaOfSource(source.id, link.mediaId, mediaLinesOf(1, [link]))),
        ...preserved.source(source.id)
      ])
    }
    for (const entry of media) {
      if (!usedMedia.has(entry.id) || mediaTexts.has(entry.id)) continue
      mediaTexts.set(entry.id, preserved.mediaRecord(entry.id, mediaLines(entry, mediaRef.get(entry.id)!, version)))
    }
  }
  const repositoryLines = repositories.filter(({ id }) => usedRepositories.has(id))
    .flatMap((repository) => preserved.repository(repository, repositoryRef.get(repository.id)!))
  // Was GEDCOM nicht kennt, steht nur als Zahl im Bericht, und zu ausgelassenen Personen nicht einmal so.
  const isIncluded = (id: string): boolean => personRef.has(id) && !isPlaceholder(id)
  const includedOwners = new Set([
    ...people.map(({ id }) => id).filter(isIncluded),
    ...relationships.filter(({ fromPersonId, toPersonId }) => isIncluded(fromPersonId) && isIncluded(toPersonId)).map(({ id }) => id)
  ])
  const loseEach = (entries: unknown[], path: string, label: string): void => entries.forEach(() => preserved.lose([path], label))
  loseEach(tasks.filter((task) => ownerOf(task) ? includedOwners.has(ownerOf(task)) : everyoneIncluded), '_TASK', 'Aufgaben')
  loseEach(links.filter((link) => link.region && includedOwners.has(ownerOf(link))), '_REGION', 'Ausschnitte auf Bildern')
  loseEach(portraits.filter(({ personId }) => includedOwners.has(personId)), '_PORTRAIT', 'Porträts')
  loseEach(places.filter(({ name, otherNames, parent, notes }) => (otherNames?.length || parent || notes)
    && (usedPlaces.has(name) || everyoneIncluded)), '_PLACE', 'Frühere Namen, übergeordnete Orte und Notizen zu Orten')
  const lines = [
    ...header,
    ...personLines,
    ...familyLines,
    ...sources.flatMap(({ id }) => sourceTexts.get(id) ?? []),
    ...media.flatMap(({ id }) => mediaTexts.get(id) ?? []),
    ...repositoryLines,
    ...preserved.extraRecords(everyoneIncluded),
    '0 TRLR'
  ]
  return {
    text: `${version === '7.0' ? '\uFEFF' : ''}${lines.join('\r\n')}\r\n`,
    people: people.length,
    families: families.length,
    protectedPeople,
    losses: preserved.losses()
  }
}
