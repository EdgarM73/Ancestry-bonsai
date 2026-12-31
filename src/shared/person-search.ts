import { foreignCalendarOf } from './foreign-calendar'
import { collectKin } from './kinship'
import type { Person } from './types'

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

/** Alle drei- oder vierstelligen Jahreszahlen einer freien Datumsangabe; Jahre vor Christus und fremder Kalender zählen nicht. */
export function yearsIn(date: string | undefined): number[] {
  if (!date || /\b(?:BCE|BC|B\.C\.)|v\.\s*Chr/i.test(date)) return []
  return [...date.matchAll(/(?<!\d)\d{3,4}(?!\d)/g)].map(([year]) => Number(year)).filter((year) => !foreignCalendarOf(date, year))
}

export const yearOf = (date: string | undefined): number | undefined => yearsIn(date)[0]

export type PersonSort = 'lastName' | 'firstName' | 'birthYear'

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
