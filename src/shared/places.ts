import { eventLabel } from './details'
import { foldText } from './person-match-names'
import { yearOf } from './person-search'
import { editDistance } from './similar-names'
import { dayInYear, eraOf } from './timeline'
import type { LifeEvent, Person, PlaceAccuracy, Relationship } from './types'

export type PlaceKind = 'birth' | 'death' | 'marriage' | 'divorce' | 'event'

/** Ein Ereignis an einem Ort. */
export interface PlaceEntry {
  kind: PlaceKind
  /** Kennung der Person, der Beziehung oder des weiteren Ereignisses. */
  id: string
  /** Der gespeicherte Text, auch mit Leerzeichen am Rand. */
  place: string
  label: string
  date?: string
  accuracy?: PlaceAccuracy
  people: Person[]
}

export interface KnownPlace {
  name: string
  entries: PlaceEntry[]
}

export interface PlaceChange {
  kind: PlaceKind
  id: string
  from: string
  to: string
}

/** Eigener Schlüssel eines Eintrags; Kennungen allein sind je Art verschieden. */
export const placeKey = ({ kind, id }: Pick<PlaceEntry, 'kind' | 'id'>): string => `${kind} ${id}`

function yearAt(date: string | undefined): number {
  const year = yearOf(date)
  return year === undefined ? Infinity : eraOf(date).startsWith('v.') ? -year : year
}

/** Nach Jahr und Tag; Undatiertes zuletzt. */
export function compareDates(left: { date?: string }, right: { date?: string }): number {
  const [first, second] = [yearAt(left.date), yearAt(right.date)]
  if (first !== second) return first < second ? -1 : 1
  return Number(!left.date) - Number(!right.date) || dayInYear(left.date) - dayInYear(right.date)
}

/** Alle Orte nach Namen, ihre Ereignisse nach Jahr. */
export function listPlaces(people: Person[], relationships: Relationship[]): KnownPlace[] {
  const places = new Map<string, PlaceEntry[]>()
  const byId = new Map(people.map((person) => [person.id, person]))
  function add(kind: PlaceKind, id: string, label: string, { date, place, placeAccuracy }: LifeEvent, owners: Person[]): void {
    const name = place?.trim()
    if (!place || !name) return
    const entry = { kind, id, place, label, date: date?.trim() || undefined, accuracy: placeAccuracy, people: owners }
    const entries = places.get(name)
    if (entries) entries.push(entry)
    else places.set(name, [entry])
  }
  const addEvents = (events: Person['events'], owners: Person[]): void => {
    for (const event of events ?? []) {
      add('event', event.id, [eventLabel(event), event.value].filter(Boolean).join(': '), event, owners)
    }
  }
  for (const person of people) {
    add('birth', person.id, 'Geburt', { date: person.birthDate, place: person.birthPlace, placeAccuracy: person.birthPlaceAccuracy }, [person])
    addEvents(person.events, [person])
    if (person.death) add('death', person.id, 'Tod', person.death, [person])
  }
  for (const { id, fromPersonId, toPersonId, marriage, divorce, events } of relationships) {
    const owners = [byId.get(fromPersonId), byId.get(toPersonId)].filter((person) => person !== undefined)
    // Ist eine der beiden Personen ausgeblendet, gehört auch der Ort nicht hierher.
    if (owners.length < 2) continue
    if (marriage) add('marriage', id, 'Heirat', marriage, owners)
    addEvents(events, owners)
    if (divorce) add('divorce', id, 'Scheidung', divorce, owners)
  }
  const { compare } = new Intl.Collator('de', { numeric: true })
  return [...places].map(([name, entries]) => ({ name, entries: entries.sort(compareDates) }))
    .sort((left, right) => compare(left.name, right.name))
}

/** Einträge an einem Ort, die unter „shown“ fehlen, weil eine beteiligte private Person ausgeblendet ist. */
export function countHiddenAt(name: string, shown: KnownPlace[], people: Person[], relationships: Relationship[]): number {
  const countAt = (places: KnownPlace[]): number => places.find((place) => place.name === name)?.entries.length ?? 0
  return countAt(listPlaces(people, relationships)) - countAt(shown)
}

interface Spelling {
  name: string
  /** Der Teil vor dem ersten Komma oder der ersten Klammer, ohne Zahlen und Akzente. */
  main: string
  /** Zusätze dahinter und alle Zahlen. */
  rest: Set<string>
}

function readSpelling(name: string): Spelling {
  const [main, ...rest] = name.split(/[,;(/]/)
  return { name, main: foldText(main), rest: new Set([...foldText(rest.join(' ')).split(' '), ...name.match(/\d+/g) ?? []].filter(Boolean)) }
}

/** „Neustadt, Holstein“ und „Neustadt, Sachsen“ sind verschiedene Orte. */
const isCompatible = (left: Spelling, right: Spelling): boolean =>
  [...left.rest].every((word) => right.rest.has(word)) || [...right.rest].every((word) => left.rest.has(word))

const shortestTypo = 5

/** Je Ort die Schreibweisen, die denselben meinen könnten. */
export function similarPlaces(names: string[]): Map<string, string[]> {
  const spellings = names.map(readSpelling).filter(({ main }) => main)
  const byMain = new Map<string, Spelling[]>()
  for (const spelling of spellings) byMain.set(spelling.main, [...byMain.get(spelling.main) ?? [], spelling])
  // Zwei Wörter mit einem Tippfehler werden gleich, wenn in jedem höchstens ein Buchstabe fehlt; so bleibt der Vergleich aller Paare erspart.
  const byKey = new Map<string, string[]>()
  for (const main of byMain.keys()) {
    if (main.length < shortestTypo) continue
    const keys = new Set([main, ...Array.from(main, (_, index) => main.slice(0, index) + main.slice(index + 1))])
    for (const key of keys) {
      const group = byKey.get(key)
      if (group) group.push(main)
      else byKey.set(key, [main])
    }
  }
  const related = new Map([...byMain.keys()].map((main) => [main, new Set([main])]))
  const relate = (left: string, right: string): void => {
    related.get(left)!.add(right)
    related.get(right)!.add(left)
  }
  for (const main of byMain.keys()) {
    const words = main.split(' ')
    for (let count = 1; count < words.length; count++) {
      const start = words.slice(0, count).join(' ')
      if (byMain.has(start)) relate(main, start)
    }
  }
  for (const group of byKey.values()) {
    group.forEach((left, index) => {
      for (const right of group.slice(index + 1)) if (editDistance(left, right) <= 1) relate(left, right)
    })
  }
  const result = new Map<string, string[]>()
  for (const spelling of spellings) {
    const similar = [...related.get(spelling.main)!].flatMap((main) => byMain.get(main)!)
      .filter((other) => other !== spelling && isCompatible(spelling, other)).map(({ name }) => name)
    if (similar.length > 0) result.set(spelling.name, similar.sort((left, right) => left.localeCompare(right, 'de')))
  }
  return result
}
