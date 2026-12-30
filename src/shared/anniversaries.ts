import { readExactDay } from './date-check'
import { partnerEventLabels, personEventLabels } from './details'
import { isBuried, longestLife, plainYear } from './people-check'
import { displayName } from './person-name'
import type { Person, Relationship } from './types'

/** Auch die Reihenfolge am selben Tag. */
export const anniversaryKinds = ['geburtstag', 'todestag', 'hochzeitstag', 'gedenktag', 'weitere'] as const
export type AnniversaryKind = typeof anniversaryKinds[number]
export const defaultKinds: AnniversaryKind[] = ['geburtstag', 'todestag', 'hochzeitstag']

export interface Anniversary {
  art: AnniversaryKind
  /** JJJJ-MM-TT */
  datum: string
  inTagen: number
  /** Beide fehlen bei „hideAge“. */
  jahre?: number
  rund?: boolean
  personen: Array<{ id: string; name: string }>
  text: string
}

/** „key“ ist für denselben Jahrestag jedes Jahr gleich und enthält keine Namen. */
export type KeyedAnniversary = Anniversary & { key: string }

export interface AnniversaryOptions {
  /** Heutiger Tag als JJJJ-MM-TT. */
  today: string
  kinds: readonly AnniversaryKind[]
  /** 0 bis 366; 0 heißt nur heute. */
  days: number
  roundOnly?: boolean
  hideAge?: boolean
}

const dayMs = 24 * 60 * 60 * 1000
const longestMarriage = 80
/** Beruf, Wohnort oder Testament sind keine Jahrestage. */
const personEvents = new Set(['BAPM', 'CHR', 'CHRA', 'CONF', 'FCOM', 'BARM', 'BASM', 'BLES', 'ORDN', 'GRAD'])
const partnerEvents = new Set(['ENGA'])
const weddings: Record<number, string> = { 25: 'Silberne', 50: 'Goldene', 60: 'Diamantene', 65: 'Eiserne' }

const isRound = (years: number): boolean => years % 10 === 0 || years === 25 || years === 75

/** In Jahren ohne Schalttag zählt für den 29. Februar der 28. */
function dayIn(year: number, month: number, day: number): number {
  const time = Date.UTC(year, month - 1, day)
  return new Date(time).getUTCMonth() === month - 1 ? time : Date.UTC(year, month, 0)
}

function coupleName(first: Person, second: Person): string {
  const lastName = first.lastName.trim()
  return lastName && lastName === second.lastName.trim() && first.firstName.trim() && second.firstName.trim()
    ? `${first.firstName.trim()} und ${displayName(second)}` : `${displayName(first)} und ${displayName(second)}`
}

/** Der nächste Termin jedes Jahrestags. Private Personen kennt die Funktion nicht; sie müssen vorher fehlen. */
export function findAnniversaries(
  people: Person[], relationships: Relationship[], { today, kinds, days, roundOnly, hideAge }: AnniversaryOptions
): KeyedAnniversary[] {
  const start = Date.parse(today)
  const thisYear = new Date(start).getUTCFullYear()
  const found: KeyedAnniversary[] = []

  function add(
    art: AnniversaryKind, key: string, date: string | undefined, personen: Person[], textOf: (years: number) => string, plain: string
  ): void {
    const exact = kinds.includes(art) ? readExactDay(date) : undefined
    if (!exact) return
    for (const year of [thisYear, thisYear + 1, thisYear + 2]) {
      const inTagen = (dayIn(year, exact.month, exact.day) - start) / dayMs
      if (inTagen < 0) continue
      const jahre = year - exact.year
      if (jahre < 1) continue
      const rund = isRound(jahre) || (art === 'geburtstag' && jahre === 18)
      if (inTagen > days || (roundOnly && !rund)) return
      found.push({
        key, art, datum: new Date(start + inTagen * dayMs).toISOString().slice(0, 10), inTagen, ...(hideAge ? {} : { jahre, rund }),
        personen: personen.map((person) => ({ id: person.id, name: displayName(person) })), text: hideAge ? plain : textOf(jahre)
      })
      return
    }
  }
  // Nur die Bezeichnung: Inhalt, Beschreibung und Notiz eines Ereignisses gehen nie hinaus.
  const addEvent = ({ id, date }: { id: string; date?: string }, label: string, personen: Person[], name: string): void => {
    const plain = `${label} von ${name}`
    add('weitere', `ereignis:${id}`, date, personen, (years) => `${plain} vor ${years} ${years === 1 ? 'Jahr' : 'Jahren'}`, plain)
  }

  const yearsSince = (date: string | undefined): number => {
    const year = plainYear(date)
    return year === undefined ? 0 : thisYear - year
  }
  const isDeceased = (person: Person): boolean =>
    person.death !== undefined || isBuried(person) || yearsSince(person.birthDate) > longestLife

  for (const person of people) {
    const name = displayName(person)
    const birthday = `Geburtstag von ${name}`
    if (isDeceased(person)) {
      add('gedenktag', `geburt:${person.id}`, person.birthDate, [person], (years) => `${years}. ${birthday}`, birthday)
    } else {
      add('geburtstag', `geburt:${person.id}`, person.birthDate, [person], (years) => `${name} wird ${years}`, birthday)
    }
    add('todestag', `tod:${person.id}`, person.death?.date, [person], (years) => `${years}. Todestag von ${name}`, `Todestag von ${name}`)
    for (const event of person.events ?? []) {
      if (personEvents.has(event.type)) addEvent(event, personEventLabels[event.type], [person], name)
    }
  }

  const byId = new Map(people.map((person) => [person.id, person]))
  for (const { id, type, fromPersonId, toPersonId, status, marriage, divorce, events = [] } of relationships) {
    const [first, second] = [byId.get(fromPersonId), byId.get(toPersonId)]
    if (type !== 'partner' || !first || !second || status === 'ended' || divorce
      || events.some((event) => event.type === 'ANUL')) continue
    const name = coupleName(first, second)
    const plain = `Hochzeitstag von ${name}`
    const past = isDeceased(first) || isDeceased(second) || yearsSince(marriage?.date) > longestMarriage
    add(past ? 'gedenktag' : 'hochzeitstag', `heirat:${id}`, marriage?.date, [first, second],
      (years) => !past && weddings[years] ? `${weddings[years]} Hochzeit von ${name}` : `${years}. ${plain}`, plain)
    for (const event of events) {
      if (partnerEvents.has(event.type)) addEvent(event, partnerEventLabels[event.type], [first, second], name)
    }
  }

  const order = (art: AnniversaryKind): number => anniversaryKinds.indexOf(art)
  return found.sort((a, b) => a.inTagen - b.inTagen || order(a.art) - order(b.art) || a.text.localeCompare(b.text, 'de'))
}
