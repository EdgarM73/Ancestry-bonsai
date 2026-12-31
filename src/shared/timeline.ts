import { readExactDay, yearsBetween } from './date-check'
import { describeEvent, eventLabel } from './details'
import { familyOf, type Relative } from './kinship'
import { formatEvent, formatPlace, shortenDate } from './life-event'
import { yearOf } from './person-search'
import type { LifeEvent, Person, Relationship } from './types'

export interface TimelineEntry {
  key: string
  /** Gekürzte Angabe; fehlt ohne Datum. */
  when?: string
  /** Ungefähres Alter in Jahren. */
  age?: number
  text: string
  /** Der Angehörige, dessen Name auf den Text folgt. */
  person?: Person
  /** Ort und Beschreibung, wenn sie nicht schon im Text stehen. */
  after?: string
  /** Betrifft einen Angehörigen, nicht die Person selbst. */
  kin: boolean
  /** Lässt sich in die Zeitrechnung der Person einordnen. */
  dated: boolean
}

type Draft = Pick<TimelineEntry, 'key' | 'text' | 'person' | 'after'> & { date?: string; rank?: number; kin?: boolean }

/** Kürzel hinter der letzten Zahl, zum Beispiel „D. Z.“ oder „AC“; leer bei der üblichen Zeitrechnung. */
export function eraOf(date: string | undefined): string {
  if (yearOf(date) === undefined) return ''
  const rest = date!.slice(date!.search(/\D*$/))
  return rest.match(/^\s*((?:[nv]\.\s*)?(?:\p{Lu}\.\s*){1,3}|\p{Lu}{2,4}(?!\p{L}))/u)?.[1].replace(/\s/g, '') ?? ''
}

/** Reihenfolge im selben Jahr; alles Übrige steht dazwischen. */
const ranks: Record<string, number> = { BIRT: 0, DEAT: 2, BURI: 3, CREM: 3, PROB: 3 }

const childNames: Record<Relationship['type'], [female: string, male: string, unknown: string]> = {
  parent_child: ['der Tochter', 'des Sohnes', 'des Kindes'],
  adoptive_parent_child: ['der Adoptivtochter', 'des Adoptivsohnes', 'des Adoptivkindes'],
  foster_parent_child: ['der Pflegetochter', 'des Pflegesohnes', 'des Pflegekindes'],
  partner: ['', '', '']
}
const parentNames: typeof childNames = {
  parent_child: ['der Mutter', 'des Vaters', 'des Elternteils'],
  adoptive_parent_child: ['der Adoptivmutter', 'des Adoptivvaters', 'des Adoptivelternteils'],
  foster_parent_child: ['der Pflegemutter', 'des Pflegevaters', 'des Pflegeelternteils'],
  partner: ['der Partnerin', 'des Partners', 'von']
}

const called = (names: typeof childNames, { person, relationship }: Relative): string =>
  names[relationship.type][person.sex === 'F' ? 0 : person.sex === 'M' ? 1 : 2]

function placed(label: string, { place, placeAccuracy, description }: LifeEvent): string {
  return [place ? `${label} in ${formatPlace(place, placeAccuracy)}` : label, description].filter(Boolean).join(', ')
}

const withoutDate = (event: LifeEvent): string | undefined => formatEvent({ ...event, date: undefined }) || undefined

function ageAt(birthDate: string | undefined, date: string | undefined): number | undefined {
  const [birth, day] = [readExactDay(birthDate), readExactDay(date)]
  const years = yearsBetween(birthDate, date)
  if (years === undefined || !birth || !day) return years
  return years - Number(day.month < birth.month || (day.month === birth.month && day.day < birth.day))
}

/** Vergleichbar innerhalb eines Jahres; 0 ohne genauen Tag. */
export function dayInYear(date: string | undefined): number {
  const day = readExactDay(date)
  return day ? day.month * 100 + day.day : 0
}

/** Das Leben einer Person nach der Zeit; was sich nicht einordnen lässt, steht am Ende. */
export function buildTimeline(person: Person, people: Person[], relationships: Relationship[]): TimelineEntry[] {
  const { birthDate, death } = person
  const { parents, partners, children } = familyOf(person.id, people, relationships)
  const own: Draft[] = []
  if (birthDate || person.birthPlace || person.birthDescription) {
    own.push({
      key: 'birth', date: birthDate, rank: 0,
      text: placed('Geburt', { place: person.birthPlace, placeAccuracy: person.birthPlaceAccuracy, description: person.birthDescription })
    })
  }
  for (const event of person.events ?? []) {
    own.push({ key: event.id, date: event.date, rank: ranks[event.type], text: describeEvent({ ...event, date: undefined }) })
  }
  for (const { person: partner, relationship: { id, marriage, divorce, events } } of partners) {
    if (marriage) own.push({ key: `${id} marriage`, date: marriage.date, text: 'Heirat mit', person: partner, after: withoutDate(marriage) })
    if (divorce) own.push({ key: `${id} divorce`, date: divorce.date, text: 'Scheidung von', person: partner, after: withoutDate(divorce) })
    for (const event of events ?? []) {
      // Bei „Anderes Ereignis“ ist die Beschreibung schon die Bezeichnung.
      const description = event.type === 'EVEN' || event.type === 'FACT' ? undefined : event.description
      own.push({
        key: `${id} ${event.id}`, date: event.date, text: `${eventLabel(event)} mit`, person: partner,
        after: [event.value, withoutDate({ ...event, description })].filter(Boolean).join(', ') || undefined
      })
    }
  }
  if (death) own.push({ key: 'death', date: death.date, rank: ranks['DEAT'], text: placed('Tod', death) })

  const births = children.map((child): Draft => ({
    key: `${child.relationship.id} birth`, date: child.person.birthDate, text: `Geburt ${called(childNames, child)}`, person: child.person, kin: true
  }))
  const deaths = [...parents, ...partners, ...children].map((relative): Draft => ({
    key: `${relative.relationship.id} death`, date: relative.person.death?.date, person: relative.person, kin: true,
    text: `Tod ${called(children.includes(relative) ? childNames : parentNames, relative)}`
  }))

  const era = eraOf([birthDate, ...own.map(({ date }) => date)].find((date) => yearOf(date) !== undefined))
  // „v. A. E.“ und Ähnliches zählt rückwärts.
  const direction = era.startsWith('v.') ? -1 : 1
  const yearIn = (date: string | undefined): number | undefined => {
    const year = eraOf(date) === era ? yearOf(date) : undefined
    return year && year * direction
  }
  const [from, to] = [yearIn(birthDate) ?? -Infinity, yearIn(death?.date) ?? Infinity]
  const isDuringLife = ({ date }: Draft): boolean => {
    const year = yearIn(date)
    if (year === undefined || year < from || year > to) return false
    const [day, last] = [dayInYear(date), dayInYear(death?.date)]
    return year !== to || !day || !last || day <= last
  }
  const drafts = [...own, ...births.filter(({ date }) => yearIn(date) !== undefined), ...deaths.filter(isDuringLife)]

  // Im selben Jahr: die Geburt, Einträge ohne Tag, dann die mit Tag; Tod und Bestattung ohne genauen Tag zuletzt.
  const place = ({ date, rank = 1 }: Draft): number[] => {
    const [year, day] = [yearIn(date) ?? Infinity, dayInYear(date)]
    const last = rank > 1 && (!day || (rank > 2 && year === to && !dayInYear(death?.date)))
    const part = rank === 0 ? 0 : last ? 3 : day ? 2 : 1
    return [year, part, part === 2 ? day : 0, rank, day]
  }
  const compare = (left: Draft, right: Draft): number => {
    const [a, b] = [place(left), place(right)]
    // Undatiertes behält die Reihenfolge der Eintragung.
    if (a[0] === Infinity && b[0] === Infinity) return Number(!left.date) - Number(!right.date)
    const index = a.findIndex((value, position) => value !== b[position])
    return index < 0 ? 0 : a[index] < b[index] ? -1 : 1
  }
  return drafts.sort(compare).map(({ key, date, rank, text, person: relative, after, kin = false }): TimelineEntry => {
    const year = yearIn(date)
    const age = key !== 'birth' && rank !== 3 && year !== undefined && year <= to ? ageAt(birthDate, date) : undefined
    return {
      key, when: date?.trim() ? shortenDate(date.trim()) : undefined, age: age !== undefined && age >= 0 ? age : undefined,
      text, person: relative, after, kin, dated: year !== undefined
    }
  })
}
