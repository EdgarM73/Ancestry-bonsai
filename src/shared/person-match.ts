import { givenNameKeys, matchDate, placeKey, surnameKeys, unique } from './person-match-names'
import type { Person, Relationship } from './types'

/*
 * Personenvergleich zwischen fremden Stammbäumen, siehe docs/Konzept-Personenabgleich.md.
 *
 * Aus jeder Person entstehen mehrere Merkmale. Jedes verbindet mehrere Angaben, etwa Name, Geburtsjahr und
 * Geburtsort: Einzelne Angaben ließen sich an ihrer Häufigkeit erkennen. Der Klartext eines Merkmals verlässt das
 * Gerät nie; erst protectInputs aus person-match-key.ts macht daraus ein Kennzeichen zum Hochladen.
 */

/** Teil jedes Merkmals. Bei jeder Änderung an Regeln oder Vereinheitlichung erhöhen. */
export const matchVersion = 1

/** So viele Kennzeichen hat jeder Eintrag; Zufallswerte füllen auf und verbergen, wie viel über jemanden bekannt ist. */
export const tokensPerEntry = 64

/** Ohne Sterbeangabe gilt jemand erst nach so vielen Jahren als verstorben. */
const assumedLifespan = 110

export type FactKind = 'surname' | 'givenName' | 'birthDay' | 'birthYear' | 'birthPeriod' | 'birthPlace'
  | 'deathDay' | 'deathYear' | 'parent' | 'partner' | 'marriageDay'

export const factLabels: Record<FactKind, string> = {
  surname: 'Nachname', givenName: 'Vorname', birthDay: 'Geburtstag', birthYear: 'Geburtsjahr',
  birthPeriod: 'ungefähre Geburtszeit', birthPlace: 'Geburtsort', deathDay: 'Todestag', deathYear: 'Sterbejahr',
  parent: 'Eltern', partner: 'Partner', marriageDay: 'Hochzeitstag'
}

export interface Fact {
  kind: FactKind
  value: string
}

const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** Eine Angabe so, wie sie in ein Kennzeichen eingeht, also schon vereinheitlicht. */
export function describeFact({ kind, value }: Fact): string {
  if (kind === 'surname' && /^\d+$/.test(value)) return `Nachname nach Klang (${value})`
  if (kind === 'birthPeriod') {
    const start = Number(value.replace('+', '')) * 10 - (value.startsWith('+') ? 5 : 0)
    return `Geburt zwischen ${start} und ${start + 9}`
  }
  const [, day, month, year] = value.match(/^(\d+) ([A-Z]{3}) (\d+)$/) ?? []
  return `${factLabels[kind]} „${month ? `${day}.${months.indexOf(month) + 1}.${year}` : value}“`
}

export interface MatchFeature {
  /** Klartext; nur für die Schlüsselfunktion auf diesem Gerät. */
  input: string
  facts: Fact[]
}

export interface PersonFeatures {
  personId: string
  features: MatchFeature[]
}

export interface MatchTree {
  people: Person[]
  relationships: Relationship[]
}

/** Private und möglicherweise lebende Personen nehmen nie teil. */
export function mayBeCompared(person: Person, today = new Date()): boolean {
  if (person.private) return false
  if (person.death) return true
  const birth = matchDate(person.birthDate)
  return birth !== undefined && birth.year <= today.getFullYear() - assumedLifespan
}

export function treeFeatures({ people, relationships }: MatchTree, today = new Date()): PersonFeatures[] {
  const byId = new Map(people.map((person) => [person.id, person]))
  const parents = new Map<string, Person[]>()
  const partners = new Map<string, Array<{ person: Person; relationship: Relationship }>>()
  const add = <T>(map: Map<string, T[]>, id: string, value: T): void => {
    map.set(id, [...map.get(id) ?? [], value])
  }
  for (const relationship of relationships) {
    const from = byId.get(relationship.fromPersonId)
    const to = byId.get(relationship.toPersonId)
    if (!from || !to) continue
    if (relationship.type === 'parent_child') add(parents, to.id, from)
    if (relationship.type === 'partner') {
      add(partners, from.id, { person: to, relationship })
      add(partners, to.id, { person: from, relationship })
    }
  }

  return people.filter((person) => mayBeCompared(person, today)).flatMap((person) => {
    // Auch Angehörige fließen nur ein, wenn sie selbst teilnehmen dürften oder sicher zu alt sind.
    const birthYear = matchDate(person.birthDate)?.year ?? Infinity
    const allowed = (relative: Person, bornBefore: number): boolean => !relative.private
      && (mayBeCompared(relative, today) || birthYear <= today.getFullYear() - bornBefore)
    const features = personFeatures(
      person,
      (parents.get(person.id) ?? []).filter((parent) => allowed(parent, assumedLifespan)),
      (partners.get(person.id) ?? []).filter((partner) => allowed(partner.person, assumedLifespan + 40))
    )
    return features.length > 0 ? [{ personId: person.id, features }] : []
  })
}

function personFeatures(
  person: Person, parents: Person[], partners: Array<{ person: Person; relationship: Relationship }>
): MatchFeature[] {
  const names = [person, ...person.names ?? []]
  const facts = (kind: FactKind, values: Array<string | undefined>): Fact[] =>
    unique(values.filter((value) => value !== undefined && value !== '')).map((value) => ({ kind, value: value! }))
  const firstName = (relative: Person): string | undefined => givenNameKeys(relative.firstName)[0]

  const surname = facts('surname', names.flatMap((name) => surnameKeys(name.lastName))).slice(0, 3)
  const givenName = facts('givenName', [
    ...givenNameKeys(person.callName ?? '').slice(0, 1), ...names.flatMap((name) => givenNameKeys(name.firstName))
  ]).slice(0, 2)
  const birth = matchDate(person.birthDate)
  const death = matchDate(person.death?.date)
  const birthDay = facts('birthDay', [birth?.day])
  const birthYear = facts('birthYear', [birth?.exact ? String(birth.year) : undefined])
  // Zwei versetzte Jahrzehnte: Bei höchstens fünf Jahren Abstand stimmt mindestens eines überein.
  const birthPeriod = facts('birthPeriod', birth
    ? [`${Math.floor(birth.year / 10)}`, `+${Math.floor((birth.year + 5) / 10)}`] : [])
  const birthPlace = facts('birthPlace', [person.birthPlaceAccuracy ? undefined : placeKey(person.birthPlace)])
  const deathDay = facts('deathDay', [death?.day])
  const deathYear = facts('deathYear', [death?.exact ? String(death.year) : undefined])
  const parent = facts('parent', parents.map(firstName).sort()).slice(0, 2)
  const bothParents = parent.length === 2 ? [parent] : []
  const partner = facts('partner', partners.map(({ person: other }) => firstName(other))).slice(0, 3)
  const marriageDay = facts('marriageDay',
    partners.map(({ relationship }) => matchDate(relationship.marriage?.date)?.day)).slice(0, 2)

  // Nach Aussagekraft geordnet, weil bei sehr vielen Namen nur die ersten Platz haben. Der Vorname gehört immer
  // dazu, sonst passten Geschwister zueinander. Ohne Nachnamen passen Einträge unter Geburts- und Ehename.
  const rules: Array<[string, Array<Array<Fact | Fact[]>>]> = [
    ['name-geburtstag', [surname, givenName, birthDay]],
    ['name-todestag', [surname, givenName, deathDay]],
    ['name-hochzeitstag', [surname, givenName, marriageDay]],
    ['geburtstag-ort', [givenName, birthDay, birthPlace]],
    ['geburtstag-todestag', [givenName, birthDay, deathDay]],
    ['geburtstag-eltern', [givenName, birthDay, bothParents]],
    ['name-jahre', [surname, givenName, birthYear, deathYear]],
    ['name-jahr-ort', [surname, givenName, birthYear, birthPlace]],
    ['name-eltern', [surname, givenName, bothParents]],
    ['name-zeit-ort', [surname, givenName, birthPeriod, birthPlace]],
    ['name-zeit-elternteil', [surname, givenName, birthPeriod, parent]],
    ['name-zeit-partner', [surname, givenName, birthPeriod, partner]]
  ]
  const features = new Map<string, MatchFeature>()
  for (const [rule, parts] of rules) {
    for (const combination of combine(parts)) {
      const input = JSON.stringify(['bonsai-personenabgleich', matchVersion, rule, ...combination.map((fact) => fact.value)])
      features.set(input, { input, facts: combination })
    }
  }
  return [...features.values()].slice(0, tokensPerEntry)
}

/** Alle Kombinationen aus je einem Wert jeder Gruppe; fehlt eine Gruppe, gibt es keine. */
function combine(groups: Array<Array<Fact | Fact[]>>): Fact[][] {
  return groups.reduce<Fact[][]>(
    (combinations, group) => combinations.flatMap((start) => group.map((next) => [...start, ...[next].flat()])), [[]]
  )
}

/**
 * Wie selten eine Übereinstimmung zufällig ist, in Bit: 10 heißt etwa eins zu tausend. Es sind Schätzwerte für
 * deutschsprachige Bestände.
 */
const factWeights: Record<FactKind, number> = {
  surname: 8, givenName: 5, birthDay: 16, birthYear: 7, birthPeriod: 4, birthPlace: 6,
  deathDay: 14, deathYear: 5, parent: 4, partner: 4, marriageDay: 14
}

export const matchThresholds = { possible: 28, likely: 38 }

export interface MatchRating {
  score: number
  level: 'none' | 'possible' | 'likely'
  /** Die übereinstimmenden Angaben, damit der Benutzer den Hinweis beurteilen kann. */
  facts: FactKind[]
}

/**
 * Bewertet die Merkmale, die zwei Einträge gemeinsam haben. Merkmale überschneiden sich, deshalb zählt jede Angabe
 * nur einmal. Beide Seiten kennen genau dieselben gemeinsamen Merkmale und kommen zum selben Ergebnis.
 */
export function rateMatch(shared: MatchFeature[]): MatchRating {
  const values = new Map<FactKind, Set<string>>()
  for (const { kind, value } of shared.flatMap((feature) => feature.facts)) {
    values.set(kind, (values.get(kind) ?? new Set()).add(value))
  }
  // Der Tag enthält das Jahr und das Jahr den Zeitraum.
  if (values.has('birthDay')) values.delete('birthYear')
  if (values.has('birthDay') || values.has('birthYear')) values.delete('birthPeriod')
  if (values.has('deathDay')) values.delete('deathYear')
  let score = 0
  for (const [kind, found] of values) score += factWeights[kind] * (kind === 'parent' ? Math.min(found.size, 2) : 1)
  return {
    score,
    level: score >= matchThresholds.likely ? 'likely' : score >= matchThresholds.possible ? 'possible' : 'none',
    facts: [...values.keys()]
  }
}

/** Das wird hochgeladen: eine Zufallskennung und immer gleich viele Kennzeichen. */
export interface UploadEntry {
  id: string
  tokens: string[]
}

/** Das bleibt auf dem Gerät und löst Treffer wieder auf. */
export interface LocalEntry {
  personId: string
  features: Map<string, MatchFeature>
}

export interface PreparedUpload {
  entries: UploadEntry[]
  local: Map<string, LocalEntry>
}

/**
 * „tokens“ ordnet jedem Klartext sein Kennzeichen aus protectInputs zu. „previous“ ist der zuletzt hochgeladene Stand:
 * Kennung und Füllwerte bleiben erhalten, sonst fielen die Füllwerte beim nächsten Hochladen durch ihren Wechsel auf.
 */
export function prepareUpload(
  people: PersonFeatures[], tokens: Map<string, string>, previous?: PreparedUpload
): PreparedUpload {
  const earlier = new Map((previous?.entries ?? []).map((entry) => {
    const { personId, features } = previous!.local.get(entry.id)!
    return [personId, { id: entry.id, padding: entry.tokens.filter((token) => !features.has(token)) }]
  }))
  const local = new Map<string, LocalEntry>()
  const entries = people.map(({ personId, features }) => {
    const own = new Map(features.map((feature) => {
      const token = tokens.get(feature.input)
      if (!token) throw new Error('Zu einem Merkmal fehlt das Kennzeichen.')
      return [token, feature]
    }))
    const known = earlier.get(personId)
    const id = known?.id ?? crypto.randomUUID()
    local.set(id, { personId, features: own })
    const padding = Array.from({ length: tokensPerEntry - own.size }, (_, index) => known?.padding[index] ?? randomToken())
    // Sortiert, damit die Reihenfolge weder die Regel noch die Zufallswerte verrät.
    return { id, tokens: [...own.keys(), ...padding].sort() }
  })
  // Auch die Reihenfolge der Personen könnte den Stammbaum erkennen lassen.
  return { entries: entries.sort((left, right) => left.id < right.id ? -1 : 1), local }
}

function randomToken(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export interface RatedMatch extends MatchRating {
  personId: string
  otherAccount: string
  otherEntry: string
}

/** Wertet auf dem Gerät aus, was der Austauschserver meldet, die deutlichsten Treffer zuerst. */
export function rateReports(
  reports: Array<{ entry: string; otherAccount: string; otherEntry: string; tokens: string[] }>,
  local: PreparedUpload['local']
): RatedMatch[] {
  return reports.flatMap(({ entry, otherAccount, otherEntry, tokens }) => {
    const own = local.get(entry)
    if (!own) return []
    const rating = rateMatch(tokens.flatMap((token) => own.features.get(token) ?? []))
    return rating.level === 'none' ? [] : [{ personId: own.personId, otherAccount, otherEntry, ...rating }]
  }).sort((left, right) => right.score - left.score)
}
