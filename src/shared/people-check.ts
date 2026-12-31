import { ageProblem, dateProblem, lifeProblem, yearsBetween } from './date-check'
import { foreignCalendarOf } from './foreign-calendar'
import { displayName } from './person-name'
import { sortPeople } from './person-search'
import { shortHash } from './short-hash'
import type { Person, Relationship } from './types'

export type HintGroup = 'impossible' | 'unlikely' | 'living' | 'unclear' | 'gaps'

export interface Hint {
  /** Regel, Kennung der Person und Prüfwert der beteiligten Angaben; enthält keine Namen und Daten. */
  key: string
  group: HintGroup
  personId: string
  text: string
}

export const longestLife = 110
const oldestMother = 55

/** Das Jahr am Ende der Angabe; folgt noch etwas wie „v. Chr.“, ist es eine andere Zeitrechnung. */
export function plainYear(date: string | undefined): number | undefined {
  const match = date?.match(/(?<!\d)(\d{4})(?:-\d{1,2}){0,2}[\s.?)]*$/)
  const year = match && Number(match[1])
  return year && !foreignCalendarOf(date!, year) ? year : undefined
}

/** Auch Jahre wie „44 v. Chr.“, „19 VSY“ oder „HEBREW 5600“ zählen; „12. Mai“ nicht. */
const hasYear = (date: string | undefined): boolean =>
  /(?<!\d)\d{3,4}(?!\d)|FRENCH[ _]R/.test(date ?? '') || /\d\s*\p{L}[\p{L}.\s]*$/u.test(date ?? '')

export const isBuried = ({ events }: Person): boolean => (events ?? []).some(({ type }) => type === 'BURI' || type === 'CREM')

/**
 * Sucht im ganzen Bestand nach unstimmigen Angaben, geordnet nach Namen. „allRelationships“ enthält auch die
 * Beziehungen zu ausgeblendeten Personen, damit deren Verwandte nicht als „ohne Beziehung“ gelten.
 */
export function checkPeople(
  people: Person[], relationships: Relationship[], thisYear: number, allRelationships = relationships
): Hint[] {
  const hintsOf = new Map<string, Hint[]>(sortPeople(people, 'lastName').map(({ id }) => [id, []]))
  const byId = new Map(people.map((person) => [person.id, person]))
  const add = (group: HintGroup, rule: string, personId: string, text: string | undefined, ...basis: Array<string | undefined>): void => {
    if (text) hintsOf.get(personId)?.push({ key: `${rule}:${personId}:${shortHash(JSON.stringify(basis))}`, group, personId, text })
  }
  const addDate = (label: string, personId: string, date: string | undefined, id?: string): void => {
    const problem = dateProblem(date)
    add('impossible', 'date', personId, problem && `${label}: ${problem}`, label, date, id)
  }

  for (const person of people) {
    const { id, birthDate, death } = person
    addDate('Geburt', id, birthDate)
    addDate('Tod', id, death?.date)
    for (const event of person.events ?? []) addDate('Ereignis', id, event.date, event.id)
    add('impossible', 'life', id, lifeProblem(person), birthDate, death?.date)
    const age = yearsBetween(birthDate, death?.date)
    if (age !== undefined && age > longestLife) {
      add('unlikely', 'age', id, `Wäre ${age} Jahre alt geworden.`, birthDate, death?.date)
    }
    const year = plainYear(birthDate)
    if (!death && !isBuried(person) && !person.private) {
      if (year !== undefined && year >= thisYear - longestLife && year <= thisYear) {
        add('living', 'living', id, `Geboren ${year}, kein Tod erfasst, nicht als privat gekennzeichnet.`, birthDate)
      } else if (!hasYear(birthDate)) {
        add('unclear', 'unclear', id, 'Weder Geburtsjahr noch Tod erfasst, nicht als privat gekennzeichnet.', birthDate)
      }
    }
  }

  const related = new Set(allRelationships.flatMap(({ fromPersonId, toPersonId }) => [fromPersonId, toPersonId]))
  for (const { id, type, fromPersonId, toPersonId, marriage, divorce } of relationships) {
    const [from, to] = [byId.get(fromPersonId), byId.get(toPersonId)]
    if (type === 'partner') {
      const first = from ?? to
      if (first) {
        addDate('Heirat', first.id, marriage?.date, id)
        addDate('Scheidung', first.id, divorce?.date, id)
      }
      for (const partner of [from, to]) {
        if (!partner) continue
        const { birthDate, death } = partner
        if ((yearsBetween(birthDate, marriage?.date) ?? 0) < 0) {
          add('unlikely', 'early-marriage', partner.id, 'Die Heirat läge vor der Geburt.', birthDate, marriage?.date, id)
        }
        if ((yearsBetween(death?.date, marriage?.date) ?? 0) > 0) {
          add('unlikely', 'late-marriage', partner.id, 'Die Heirat läge nach dem Tod.', death?.date, marriage?.date, id)
        }
      }
    } else if (type === 'parent_child' && from && to) {
      const problem = ageProblem(type, from, to)
      add('impossible', 'parent', to.id, problem && `${displayName(from)}: ${problem}`, from.birthDate, to.birthDate, from.id)
      if (from.sex?.trim().toUpperCase() !== 'F') continue
      const age = yearsBetween(from.birthDate, to.birthDate)
      if (age !== undefined && age > oldestMother) {
        add('unlikely', 'mother', to.id, `Die Mutter (${displayName(from)}) wäre bei der Geburt etwa ${age} Jahre alt gewesen.`,
          from.birthDate, to.birthDate, from.id)
      }
      if ((yearsBetween(from.death?.date, to.birthDate) ?? 0) > 0) {
        add('unlikely', 'orphan', to.id, `Geboren nach dem Tod der Mutter (${displayName(from)}).`,
          from.death?.date, to.birthDate, from.id)
      }
    }
  }

  for (const { id, birthDate } of people) {
    if (!related.has(id)) add('gaps', 'alone', id, 'Ohne Beziehung zu anderen Personen.')
    if (!hasYear(birthDate)) add('gaps', 'no-year', id, 'Ohne Geburtsjahr.', birthDate)
  }
  return [...hintsOf.values()].flat()
}
