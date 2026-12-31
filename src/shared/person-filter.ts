import { partnerEventLabels, personEventLabels } from './details'
import { collectKin } from './kinship'
import { toMimeType } from './media'
import { longestLife } from './people-check'
import { filterPeople, yearOf, yearsIn } from './person-search'
import { eraOf } from './timeline'
import type { Citation, FurtherEvent, Media, MediaLink, Person, Relationship } from './types'

/** Leere Texte schränken nichts ein. */
export interface PersonFilter {
  query: string
  lastName: string
  /** „unknown“ für fehlende oder andere Angaben. */
  sex: '' | 'M' | 'F' | 'unknown'
  bornFrom: string
  bornTo: string
  birthPlace: string
  life: '' | 'living' | 'deceased'
  privacy: '' | 'private' | 'public'
  relations: '' | 'none' | 'any'
  /** Ort eines beliebigen Ereignisses, auch einer Partnerschaft. */
  place: string
  livedFrom: string
  livedTo: string
  /** Kürzel aus „filterEvents“; leer für jedes Ereignis. */
  eventType: string
  /** Leer heißt vorhanden. */
  eventState: '' | 'missing'
  eventText: string
  missing: '' | 'birthDate' | 'birthPlace' | 'deathDate' | 'parents'
  citation: '' | 'none' | 'birth' | 'weak'
  pictures: '' | 'none' | 'any'
  /** Beschränkt die Liste auf einen Familienzweig. */
  branch?: { personId: string; direction: 'ancestors' | 'descendants' }
}

export const emptyFilter: PersonFilter = {
  query: '', lastName: '', sex: '', bornFrom: '', bornTo: '', birthPlace: '', life: '', privacy: '', relations: '',
  place: '', livedFrom: '', livedTo: '', eventType: '', eventState: '', eventText: '', missing: '', citation: '', pictures: ''
}

const choices: Partial<Record<keyof PersonFilter, readonly string[]>> = {
  sex: ['M', 'F', 'unknown'], life: ['living', 'deceased'], privacy: ['private', 'public'], relations: ['none', 'any'],
  eventState: ['missing'], missing: ['birthDate', 'birthPlace', 'deathDate', 'parents'], citation: ['none', 'birth', 'weak'],
  pictures: ['none', 'any']
}
const maxText = 200

/** Übergeht Unbekanntes, etwa aus einer anderen Programmversion. */
export function normalizeFilter(input: unknown): PersonFilter {
  const given = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const texts = Object.keys(emptyFilter).map((name) => {
    const [value, allowed] = [given[name], choices[name as keyof PersonFilter]]
    return [name, typeof value === 'string' && value.length <= maxText && (!allowed || allowed.includes(value)) ? value : '']
  })
  const { personId, direction } = (given['branch'] ?? {}) as Record<string, unknown>
  return {
    ...Object.fromEntries(texts) as unknown as PersonFilter,
    ...(typeof personId === 'string' && personId.length <= maxText && (direction === 'ancestors' || direction === 'descendants')
      && { branch: { personId, direction } })
  }
}

export const sameFilter = (first: PersonFilter, second: PersonFilter): boolean =>
  JSON.stringify(normalizeFilter(first)) === JSON.stringify(normalizeFilter(second))

const { BIRT: _birth, DEAT: _death, ...personEvents } = personEventLabels

/** Ereignisse der Person und ihrer Partnerschaften, alphabetisch. */
export const filterEvents: Array<[type: string, label: string]> =
  Object.entries({ ...partnerEventLabels, ...personEvents, MARR: 'Heirat', DIV: 'Scheidung' })
    .sort(([, left], [, right]) => left.localeCompare(right, 'de'))

const hasEventFilter = ({ eventType, eventState, eventText }: PersonFilter): boolean =>
  Boolean(eventType || eventState || eventText.trim())

/** Wie viele Einschränkungen außer dem Suchtext gesetzt sind; die drei Felder zum Ereignis sind eine. */
export function countFilters(filter: PersonFilter): number {
  const { query: _query, eventType: _type, eventState: _state, eventText: _text, ...single } = filter
  return Number(hasEventFilter(filter))
    + Object.values(single).filter((value) => typeof value === 'string' ? value.trim() : value).length
}

interface Span { min: number; max: number }

/** Bei „um 1900“ so viele Jahre nach beiden Seiten. */
const vagueness = 5

/** Die Jahre, in denen ein Tag dieser Angabe liegen kann. */
function spanOf(date: string | undefined): Span | undefined {
  const years = yearsIn(date)
  // Rückwärts gezählte Jahre lassen sich mit den anderen nicht vergleichen.
  if (years.length === 0 || eraOf(date).startsWith('v.')) return undefined
  const [min, max, text] = [Math.min(...years), Math.max(...years), date!.trim()]
  if (years.length === 1) {
    if (/^(?:vor|bis|bef|to)\b/i.test(text)) return { min: -Infinity, max }
    if (/^(?:nach|ab|seit|von|aft|from)\b/i.test(text)) return { min, max: Infinity }
  }
  const isVague = /^(?:um|ca|circa|etwa|gegen|wohl|geschätzt|abt|est|cal)\b|\?/i.test(text)
  return isVague ? { min: min - vagueness, max: max + vagueness } : { min, max }
}

/** Zeiten, zu denen die Person nach einem Ereignis gelebt hat; bei „von 1880 bis 1890“ in beiden Jahren. */
function aliveSpans(date: string | undefined): Span[] {
  if (/^(?:von|ab|seit|bis|from|to)\b/i.test(date?.trim() ?? '') && !eraOf(date).startsWith('v.')) {
    return yearsIn(date).map((year) => ({ min: year, max: year }))
  }
  const span = spanOf(date)
  return span ? [span] : []
}

const [burials, notAlive] = [['BURI', 'CREM'], ['BURI', 'CREM', 'PROB', 'BIRT', 'DEAT']]

/** „perhaps“, wenn Angaben fehlen, ungenau sind oder einander widersprechen. */
export function livedBetween(person: Person, partnerships: Relationship[], from: number, to: number): 'yes' | 'perhaps' | 'no' {
  const events = person.events ?? []
  const birth = spanOf(person.birthDate) ?? { min: -Infinity, max: Infinity }
  const burialYears = events.filter(({ type }) => burials.includes(type)).map(({ date }) => spanOf(date)?.max ?? Infinity)
  const death = spanOf(person.death?.date) ?? { min: -Infinity, max: Math.min(Infinity, ...burialYears) }
  const alive = [
    ...events.filter(({ type }) => !notAlive.includes(type)).map(({ date }) => date),
    ...partnerships.flatMap(({ marriage, divorce }) => [marriage?.date, divorce?.date])
  ].flatMap(aliveSpans)

  if ([...alive, death].some(({ max }) => max < birth.min) || alive.some(({ min }) => min > death.max)) return 'perhaps'
  const latestBirth = Math.min(birth.max, death.max, ...alive.map(({ max }) => max))
  const earliestDeath = Math.max(birth.min, death.min, ...alive.map(({ min }) => min))
  if (latestBirth <= to && earliestDeath >= from) return 'yes'
  const earliestBirth = Math.max(birth.min, earliestDeath - longestLife)
  const latestDeath = Math.min(death.max, latestBirth + longestLife)
  return earliestBirth > to || latestDeath < from ? 'no' : 'perhaps'
}

export interface FilterRecords {
  citations: Citation[]
  links: MediaLink[]
  media: Media[]
  /** Auch die Beziehungen zu ausgeblendeten Personen, damit deren Kinder nicht als elternlos gelten. */
  allRelationships: Relationship[]
}

export interface FilterResult {
  found: Person[]
  /** Passt zu allem anderen, nur ob die Person im gesuchten Zeitraum lebte, ist offen. */
  perhaps: Person[]
}

const lower = (text: string | undefined): string => (text ?? '').trim().toLocaleLowerCase('de')

function groupBy<T>(entries: T[], keysOf: (entry: T) => Array<string | undefined>): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const entry of entries) {
    for (const key of new Set(keysOf(entry))) {
      if (key === undefined) continue
      const group = groups.get(key)
      if (group) group.push(entry)
      else groups.set(key, [entry])
    }
  }
  return groups
}

export function findPeople(
  people: Person[], relationships: Relationship[], filter: PersonFilter, records: Partial<FilterRecords> = {}
): FilterResult {
  const { citations = [], links = [], media = [], allRelationships = relationships } = records
  const [bornFrom, bornTo, livedFrom, livedTo] = [filter.bornFrom, filter.bornTo, filter.livedFrom, filter.livedTo]
    .map((text) => Number.parseInt(text, 10))
  const [birthPlace, place, eventText] = [lower(filter.birthPlace), lower(filter.place), lower(filter.eventText)]
  const related = filter.relations
    ? new Set(relationships.flatMap(({ fromPersonId, toPersonId }) => [fromPersonId, toPersonId]))
    : undefined
  const branch = filter.branch && collectKin(filter.branch.personId, relationships, filter.branch.direction)
  const partnerships = groupBy(relationships.filter(({ type }) => type === 'partner'),
    ({ fromPersonId, toPersonId }) => [fromPersonId, toPersonId])
  const withParents = new Set(allRelationships.filter(({ type }) => type !== 'partner').map(({ toPersonId }) => toPersonId))
  const citationsOf = groupBy(filter.citation ? citations : [], ({ personId }) => [personId])
  const pictures = new Set(media.filter(({ format, file }) => toMimeType(format, file)?.startsWith('image/')).map(({ id }) => id))
  const pictured = new Set(links.filter(({ mediaId }) => pictures.has(mediaId)).map(({ personId }) => personId))

  const eventsOf = (person: Person): FurtherEvent[] => [
    ...person.events ?? [],
    ...(partnerships.get(person.id) ?? []).flatMap(({ id, marriage, divorce, events }) => [
      ...(marriage ? [{ ...marriage, id, type: 'MARR' }] : []), ...(divorce ? [{ ...divorce, id, type: 'DIV' }] : []), ...events ?? []
    ])
  ]

  function matches(person: Person): boolean {
    if (filter.lastName && person.lastName.trim() !== filter.lastName) return false
    if (filter.sex) {
      const sex = person.sex?.trim().toUpperCase()
      if (filter.sex === 'unknown' ? sex === 'M' || sex === 'F' : sex !== filter.sex) return false
    }
    if (!Number.isNaN(bornFrom) || !Number.isNaN(bornTo)) {
      const year = yearOf(person.birthDate)
      if (year === undefined || year < bornFrom || year > bornTo) return false
    }
    if (birthPlace && !lower(person.birthPlace).includes(birthPlace)) return false
    if (filter.life && (filter.life === 'deceased') !== Boolean(person.death)) return false
    if (filter.privacy && (filter.privacy === 'private') !== Boolean(person.private)) return false
    if (related && (filter.relations === 'any') !== related.has(person.id)) return false
    if (branch && !branch.has(person.id)) return false
    if (place && ![person.birthPlace, person.death?.place, ...eventsOf(person).map((event) => event.place)]
      .some((entry) => lower(entry).includes(place))) return false
    if (hasEventFilter(filter)) {
      const exists = eventsOf(person).some((event) => (!filter.eventType || event.type === filter.eventType)
        && [event.value, event.description, event.place, event.notes].filter(Boolean).join('\n').toLocaleLowerCase('de').includes(eventText))
      if (exists === (filter.eventState === 'missing')) return false
    }
    if (filter.missing === 'birthDate' && person.birthDate?.trim()) return false
    if (filter.missing === 'birthPlace' && person.birthPlace?.trim()) return false
    if (filter.missing === 'deathDate' && (!person.death || person.death.date?.trim())) return false
    if (filter.missing === 'parents' && withParents.has(person.id)) return false
    if (filter.citation) {
      const own = citationsOf.get(person.id) ?? []
      if (filter.citation === 'none' && own.length > 0) return false
      if (filter.citation === 'birth'
        && (!(person.birthDate || person.birthPlace) || own.some(({ fact }) => fact === 'birth'))) return false
      if (filter.citation === 'weak' && (own.length === 0 || own.some(({ quality }) => quality === undefined || quality > 1))) return false
    }
    return !filter.pictures || (filter.pictures === 'any') === pictured.has(person.id)
  }

  const matching = filterPeople(people, filter.query).filter(matches)
  if (Number.isNaN(livedFrom) && Number.isNaN(livedTo)) return { found: matching, perhaps: [] }
  // Ein Jahr allein ist der ganze Zeitraum; vertauschte Jahre werden geordnet.
  const first = Number.isNaN(livedFrom) ? -Infinity : livedFrom
  const last = Number.isNaN(livedTo) ? first : livedTo
  const result: FilterResult = { found: [], perhaps: [] }
  for (const person of matching) {
    const lived = livedBetween(person, partnerships.get(person.id) ?? [], Math.min(first, last), Math.max(first, last))
    if (lived !== 'no') result[lived === 'yes' ? 'found' : 'perhaps'].push(person)
  }
  return result
}
