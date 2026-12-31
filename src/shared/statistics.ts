import { yearsBetween } from './date-check'
import { longestLife } from './people-check'
import type { PersonFilter } from './person-filter'
import { countLastNames, yearOf } from './person-search'
import { eraOf } from './timeline'
import type { Person, Relationship, SourceRecords } from './types'

export interface Count {
  label: string
  count: number
  /** Öffnet die Personenliste mit genau diesen Personen. */
  filter?: Partial<PersonFilter>
}

export interface Average {
  /** Fehlt bei zu wenigen Angaben. */
  mean?: number
  count: number
}

/** Die häufigsten Einträge und wie viele verschiedene es insgesamt gibt. */
export interface Ranking {
  top: Count[]
  different: number
  /** Personen mit dieser Angabe. */
  known: number
}

export interface Statistics {
  people: number
  partnerships: number
  /** Personen in der längsten Linie von Vorfahr zu Nachkomme. */
  generations: number
  sources: number
  uncited: number
  births: Count[]
  birthsKnown: number
  deaths: Count[]
  deathsKnown: number
  deceased: number
  /** Jahre verschiedener Zeitrechnungen stehen in denselben Jahrzehnten. */
  mixedEras: boolean
  deathAge: Average
  deathAges: Array<Average & { label: string }>
  marriageAge: Average
  /** Eheleute, je Heirat gezählt. */
  spouses: number
  marriageAges: Array<Average & { label: string }>
  lastNames: Ranking
  firstNames: Ranking
  birthPlaces: Ranking
}

/** Darunter sagt ein Mittelwert zu wenig aus. */
export const smallestSample = 10
const topCount = 10
const maxDecades = 40

const compare = new Intl.Collator('de', { sensitivity: 'base', numeric: true }).compare

function rank(values: Array<string | undefined>, filter?: (label: string) => Partial<PersonFilter>): Ranking {
  const counts = new Map<string, number>()
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
  const all = [...counts].sort((left, right) => right[1] - left[1] || compare(left[0], right[0]))
  return {
    top: all.slice(0, topCount).map(([label, count]) => ({ label, count, ...(filter && { filter: filter(label) }) })),
    different: all.length, known: all.reduce((sum, [, count]) => sum + count, 0)
  }
}

function byDecade(years: number[], withFilter: boolean): Count[] {
  const counts = new Map<number, number>()
  for (const year of years) {
    const decade = Math.floor(year / 10) * 10
    counts.set(decade, (counts.get(decade) ?? 0) + 1)
  }
  const used = [...counts.keys()].sort((left, right) => left - right)
  const [first, last] = [used[0], used.at(-1)!]
  const decades = used.length > 0 && (last - first) / 10 < maxDecades
    ? Array.from({ length: (last - first) / 10 + 1 }, (_, index) => first + index * 10) : used
  return decades.map((decade) => {
    const count = counts.get(decade) ?? 0
    return {
      label: `${decade}–${decade + 9}`, count,
      ...(withFilter && count > 0 && { filter: { bornFrom: String(decade), bornTo: String(decade + 9) } })
    }
  })
}

const average = (ages: number[]): Average => ({
  count: ages.length,
  ...(ages.length >= smallestSample && { mean: Math.round(ages.reduce((sum, age) => sum + age, 0) / ages.length) })
})

interface Age { birthDate: string | undefined; years: number }

function byCentury(ages: Age[]): Array<Average & { label: string }> {
  const groups = new Map<string, { century: number; era: string; years: number[] }>()
  for (const { birthDate, years } of ages) {
    const born = yearOf(birthDate)
    // Jahre vor Christus und fremder Kalender gehören in keines dieser Jahrhunderte.
    if (born === undefined) continue
    const [century, era] = [Math.ceil(born / 100), eraOf(birthDate)]
    const key = `${era} ${century}`
    const group = groups.get(key) ?? { century, era, years: [] }
    group.years.push(years)
    groups.set(key, group)
  }
  return [...groups.values()].sort((left, right) => compare(left.era, right.era) || left.century - right.century)
    .map(({ century, era, years }) => ({ label: [`${century}. Jahrhundert`, era].filter(Boolean).join(' '), ...average(years) }))
}

/** Unmögliche und unwahrscheinliche Alter meldet „Bestand prüfen“; hier verzerrten sie nur den Mittelwert. */
function ageOf({ birthDate }: Person, date: string | undefined): Age[] {
  const years = yearsBetween(birthDate, date)
  return years !== undefined && years >= 0 && years <= longestLife ? [{ birthDate, years }] : []
}

/** Schicht für Schicht von den Personen ohne Eltern abwärts; wer in einem Kreis steckt, kommt nie an die Reihe. */
function countGenerations(people: Person[], relationships: Relationship[]): number {
  const waiting = new Map(people.map(({ id }) => [id, 0]))
  const children = new Map<string, string[]>()
  for (const { type, fromPersonId, toPersonId } of relationships) {
    if (type === 'partner' || !waiting.has(fromPersonId) || !waiting.has(toPersonId)) continue
    waiting.set(toPersonId, waiting.get(toPersonId)! + 1)
    children.set(fromPersonId, [...children.get(fromPersonId) ?? [], toPersonId])
  }
  let level = [...waiting].filter(([, parents]) => parents === 0).map(([id]) => id)
  let generations = 0
  while (level.length > 0) {
    generations++
    const following: string[] = []
    for (const child of level.flatMap((id) => children.get(id) ?? [])) {
      waiting.set(child, waiting.get(child)! - 1)
      if (waiting.get(child) === 0) following.push(child)
    }
    level = following
  }
  return generations
}

export function buildStatistics(people: Person[], relationships: Relationship[], { sources, citations }: SourceRecords): Statistics {
  const byId = new Map(people.map((person) => [person.id, person]))
  const partnerships = relationships.filter(({ type }) => type === 'partner')
  const cited = new Set(citations.map(({ personId }) => personId))
  const yearsOf = (dates: Array<string | undefined>): number[] => dates.map(yearOf).filter((year) => year !== undefined)
  const births = yearsOf(people.map(({ birthDate }) => birthDate))
  const deaths = yearsOf(people.map(({ death }) => death?.date))
  const eras = new Set(people.flatMap(({ birthDate, death }) => [birthDate, death?.date])
    .filter((date) => yearOf(date) !== undefined).map(eraOf))

  const deathAges = people.flatMap((person) => ageOf(person, person.death?.date))
  const spouses = partnerships.filter(({ marriage }) => marriage).flatMap(({ marriage, fromPersonId, toPersonId }) =>
    [fromPersonId, toPersonId].flatMap((id) => byId.has(id) ? [{ person: byId.get(id)!, date: marriage!.date }] : []))
  const marriageAges = spouses.flatMap(({ person, date }) => ageOf(person, date))

  const lastNames = countLastNames(people)
  return {
    people: people.length, partnerships: partnerships.length, generations: countGenerations(people, relationships),
    sources: sources.length, uncited: people.filter(({ id }) => !cited.has(id)).length,
    births: byDecade(births, true), birthsKnown: births.length,
    deaths: byDecade(deaths, false), deathsKnown: deaths.length, deceased: people.filter(({ death }) => death).length,
    mixedEras: eras.size > 1,
    deathAge: average(deathAges.map(({ years }) => years)), deathAges: byCentury(deathAges),
    marriageAge: average(marriageAges.map(({ years }) => years)), spouses: spouses.length, marriageAges: byCentury(marriageAges),
    lastNames: rank(lastNames.flatMap(([name, count]) => Array<string>(count).fill(name)), (lastName) => ({ lastName })),
    firstNames: rank(people.map(({ callName, firstName }) => callName?.trim() || firstName.trim().split(/\s+/)[0])),
    birthPlaces: rank(people.map(({ birthPlace }) => birthPlace?.trim()), (birthPlace) => ({ birthPlace }))
  }
}
