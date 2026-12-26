import { collectKin } from './kinship'
import type { Person, Relationship } from './types'

/** Filtert nach allen Namen, Geburtsort und Geburtsdatum; jedes Suchwort muss vorkommen. */
export function filterPeople(people: Person[], query: string): Person[] {
  const words = query.toLocaleLowerCase('de').split(/\s+/).filter(Boolean)
  if (words.length === 0) return people
  return people.filter((person) => {
    const text = [
      person.firstName, person.lastName, person.nickname, person.callName, person.birthPlace, person.birthDate,
      ...(person.names ?? []).flatMap((name) => [name.firstName, name.lastName, name.nickname, name.callName])
    ]
      .filter(Boolean).join(' ').toLocaleLowerCase('de')
    return words.every((word) => text.includes(word))
  })
}

/** Die erste drei- oder vierstellige Jahreszahl einer freien Datumsangabe; Jahre vor Christus zählen nicht. */
export function yearOf(date: string | undefined): number | undefined {
  if (!date || /\b(?:BCE|BC|B\.C\.)|v\.\s*Chr/i.test(date)) return undefined
  const year = date.match(/(?<!\d)\d{3,4}(?!\d)/)?.[0]
  return year ? Number(year) : undefined
}

export type PersonSort = 'lastName' | 'firstName' | 'birthYear'

export interface PersonFilter {
  query: string
  lastName: string
  /** Leer für alle, „unknown“ für fehlende oder andere Angaben. */
  sex: '' | 'M' | 'F' | 'unknown'
  bornFrom: string
  bornTo: string
  birthPlace: string
  life: '' | 'living' | 'deceased'
  privacy: '' | 'private' | 'public'
  relations: '' | 'none' | 'any'
  /** Beschränkt die Liste auf einen Familienzweig. */
  branch?: { personId: string; direction: 'ancestors' | 'descendants' }
}

export const emptyFilter: PersonFilter = {
  query: '', lastName: '', sex: '', bornFrom: '', bornTo: '', birthPlace: '', life: '', privacy: '', relations: ''
}

/** Wie viele Einschränkungen außer dem Suchtext gesetzt sind. */
export function countFilters({ query: _query, ...filter }: PersonFilter): number {
  return Object.values(filter).filter((value) => typeof value === 'string' ? value.trim() : value).length
}

const lower = (text: string | undefined): string => (text ?? '').trim().toLocaleLowerCase('de')

export function applyFilter(people: Person[], relationships: Relationship[], filter: PersonFilter): Person[] {
  const from = Number.parseInt(filter.bornFrom, 10)
  const to = Number.parseInt(filter.bornTo, 10)
  const place = lower(filter.birthPlace)
  const related = filter.relations
    ? new Set(relationships.flatMap(({ fromPersonId, toPersonId }) => [fromPersonId, toPersonId]))
    : undefined
  const branch = filter.branch && collectKin(filter.branch.personId, relationships, filter.branch.direction)
  return filterPeople(people, filter.query).filter((person) => {
    if (filter.lastName && person.lastName.trim() !== filter.lastName) return false
    if (filter.sex) {
      const sex = person.sex?.trim().toUpperCase()
      if (filter.sex === 'unknown' ? sex === 'M' || sex === 'F' : sex !== filter.sex) return false
    }
    if (!Number.isNaN(from) || !Number.isNaN(to)) {
      const year = yearOf(person.birthDate)
      if (year === undefined || year < from || year > to) return false
    }
    if (place && !lower(person.birthPlace).includes(place)) return false
    if (filter.life && (filter.life === 'deceased') !== Boolean(person.death)) return false
    if (filter.privacy && (filter.privacy === 'private') !== Boolean(person.private)) return false
    if (related && (filter.relations === 'any') !== related.has(person.id)) return false
    return !branch || branch.has(person.id)
  })
}

const compare = new Intl.Collator('de', { sensitivity: 'base', numeric: true }).compare

/** Fehlende Angaben stehen am Ende. */
export function sortPeople(people: Person[], sort: PersonSort): Person[] {
  const text = (left: string, right: string): number =>
    Number(!left.trim()) - Number(!right.trim()) || compare(left.trim(), right.trim())
  const byLastName = (left: Person, right: Person): number =>
    text(left.lastName, right.lastName) || text(left.firstName, right.firstName) || byYear(left, right)
  const byYear = (left: Person, right: Person): number => {
    const [a, b] = [yearOf(left.birthDate) ?? 10000, yearOf(right.birthDate) ?? 10000]
    return a - b
  }
  const orders: Record<PersonSort, (left: Person, right: Person) => number> = {
    lastName: byLastName,
    firstName: (left, right) => text(left.firstName, right.firstName) || byLastName(left, right),
    birthYear: (left, right) => byYear(left, right) || byLastName(left, right)
  }
  return [...people].sort(orders[sort])
}

/** Alle Nachnamen mit der Zahl ihrer Träger, alphabetisch. */
export function countLastNames(people: Person[]): Array<[string, number]> {
  const counts = new Map<string, number>()
  for (const person of people) {
    const name = person.lastName.trim()
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts].sort((left, right) => compare(left[0], right[0]))
}
