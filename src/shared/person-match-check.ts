import { displayName } from './person-name'
import {
  factLabels, matchThresholds, mayBeCompared, prepareUpload, rateMatch, treeFeatures, type FactKind, type MatchTree, type PreparedUpload
} from './person-match'
import { isWorthNotice, MatchIndex } from './person-match-index'
import { matchDate, placeKey } from './person-match-names'
import type { Person } from './types'

/*
 * Vergleicht zwei Stammbäume auf demselben Rechner, um Regeln und Gewichte an echten Daten zu prüfen, siehe
 * scripts/personen-vergleichen.mjs. Die Schlüsselfunktion fehlt hier: Sie ändert nichts am Ergebnis, und ohne
 * Hochladen gibt es nichts zu schützen.
 */

/** Unter der Grenze, aber nah genug, um übersehene Personen zu finden. */
const nearMiss = matchThresholds.possible - 6

export interface TreeCheck {
  people: number
  private: number
  maybeLiving: number
  /** Dürften teilnehmen, haben aber für kein einziges Merkmal genug Angaben. */
  tooLittleData: number
  compared: number
  withBirthDay: number
  withBirthYear: number
  withBirthPlace: number
}

export interface CheckedPair {
  level: 'likely' | 'possible' | 'near'
  score: number
  sharedTokens: number
  /** Ob die App von sich aus darauf hinweisen würde. */
  notifies: boolean
  facts: FactKind[]
  left: string[]
  right: string[]
}

export interface MatchCheck {
  left: TreeCheck
  right: TreeCheck
  /** Die deutlichsten Treffer zuerst; enthält Namen und Daten. */
  pairs: CheckedPair[]
}

export async function checkTrees(left: MatchTree, right: MatchTree, today = new Date()): Promise<MatchCheck> {
  const [first, second] = [await localUpload(left, today), await localUpload(right, today)]
  const index = new MatchIndex()
  index.replace('left', first.entries)
  index.replace('right', second.entries)
  const [describeLeft, describeRight] = [describer(left), describer(right)]
  const pairs = index.reportsFor('left').flatMap(({ entry, otherEntry, tokens }): CheckedPair[] => {
    const own = first.local.get(entry)!
    const { score, level, facts } = rateMatch(tokens.map((token) => own.features.get(token)!))
    if (score < nearMiss) return []
    return [{
      level: level === 'none' ? 'near' : level, score, facts,
      sharedTokens: tokens.length, notifies: isWorthNotice(level, tokens.length),
      left: describeLeft(own.personId), right: describeRight(second.local.get(otherEntry)!.personId)
    }]
  })
  pairs.sort((one, other) => other.score - one.score || other.sharedTokens - one.sharedTokens)
  return {
    left: summarize(left, first, today), right: summarize(right, second, today), pairs
  }
}

async function localUpload(tree: MatchTree, today: Date): Promise<PreparedUpload> {
  const people = treeFeatures(tree, today)
  const tokens = new Map<string, string>()
  for (const { input } of people.flatMap(({ features }) => features)) {
    if (tokens.has(input)) continue
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)))
    tokens.set(input, [...hash.subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join(''))
  }
  return prepareUpload(people, tokens)
}

function summarize({ people }: MatchTree, { entries }: PreparedUpload, today: Date): TreeCheck {
  const allowed = people.filter((person) => mayBeCompared(person, today))
  const count = (test: (person: Person) => boolean): number => allowed.filter(test).length
  const hidden = people.filter((person) => person.private).length
  return {
    people: people.length,
    private: hidden,
    maybeLiving: people.length - hidden - allowed.length,
    tooLittleData: allowed.length - entries.length,
    compared: entries.length,
    withBirthDay: count((person) => matchDate(person.birthDate)?.day !== undefined),
    withBirthYear: count((person) => matchDate(person.birthDate) !== undefined),
    withBirthPlace: count((person) => !person.birthPlaceAccuracy && placeKey(person.birthPlace) !== undefined)
  }
}

export const describedFields = ['Name', 'Geburt', 'Tod', 'Eltern', 'Partner']

/** Was ein Mensch braucht, um einen Treffer zu beurteilen, in der Reihenfolge von describedFields. */
function describer({ people, relationships }: MatchTree): (personId: string) => string[] {
  const byId = new Map(people.map((person) => [person.id, person]))
  const relatives = new Map<string, { parents: string[]; partners: string[] }>()
  const of = (id: string) => {
    const found = relatives.get(id) ?? { parents: [], partners: [] }
    relatives.set(id, found)
    return found
  }
  for (const { type, fromPersonId, toPersonId } of relationships) {
    const [from, to] = [byId.get(fromPersonId), byId.get(toPersonId)]
    if (!from || !to) continue
    if (type === 'parent_child') of(to.id).parents.push(displayName(from))
    if (type === 'partner') {
      of(from.id).partners.push(displayName(to))
      of(to.id).partners.push(displayName(from))
    }
  }
  return (personId) => {
    const person = byId.get(personId)!
    const event = (date?: string, place?: string): string => [date, place].filter(Boolean).join(', ')
    return [
      displayName(person), event(person.birthDate, person.birthPlace), event(person.death?.date, person.death?.place),
      of(personId).parents.join(' / '), of(personId).partners.join(' / ')
    ]
  }
}

const levelLabels: Record<CheckedPair['level'], string> = {
  likely: 'wahrscheinlich', possible: 'möglich', near: 'knapp darunter'
}

/** Nur Zahlen, damit sich das Ergebnis ohne Bedenken weitergeben lässt. */
export function checkSummary({ left, right, pairs }: MatchCheck): string {
  const row = (label: string, one: number, other: number): string =>
    `  ${label.padEnd(34)}${String(one).padStart(8)}${String(other).padStart(8)}`
  const found = (level: CheckedPair['level']): string => {
    const matching = pairs.filter((pair) => pair.level === level)
    const reported = matching.filter((pair) => pair.notifies).length
    return `  ${levelLabels[level].padEnd(34)}${String(matching.length).padStart(8)}${String(reported).padStart(8)}`
  }
  return [
    `  ${''.padEnd(34)}${'Datei 1'.padStart(8)}${'Datei 2'.padStart(8)}`,
    row('Personen', left.people, right.people),
    row('weggelassen: privat', left.private, right.private),
    row('weggelassen: lebt vielleicht', left.maybeLiving, right.maybeLiving),
    row('weggelassen: zu wenige Angaben', left.tooLittleData, right.tooLittleData),
    row('verglichen', left.compared, right.compared),
    '',
    'Angaben bei Personen, die teilnehmen dürfen:',
    row('Geburtstag', left.withBirthDay, right.withBirthDay),
    row('Geburtsjahr, auch ungefähr', left.withBirthYear, right.withBirthYear),
    row('Geburtsort', left.withBirthPlace, right.withBirthPlace),
    '',
    `  ${'Paare'.padEnd(34)}${'Gerät'.padStart(8)}${'Hinweis'.padStart(8)}`,
    found('likely'), found('possible'), found('near')
  ].join('\n')
}

/** Tabelle für Excel zum Beurteilen; enthält personenbezogene Daten. */
export function checkTable({ pairs }: MatchCheck): string {
  const header = [
    'Stimmt? (ja/nein)', 'Stufe', 'Punkte', 'Gleiche Kennzeichen', 'App weist hin', 'Übereinstimmung',
    ...describedFields.flatMap((field) => [`${field} 1`, `${field} 2`])
  ]
  const rows = pairs.map((pair) => [
    '', levelLabels[pair.level], String(pair.score), String(pair.sharedTokens), pair.notifies ? 'ja' : 'nein',
    pair.facts.map((fact) => factLabels[fact]).join(', '),
    ...pair.left.flatMap((text, index) => [text, pair.right[index]])
  ])
  return `\uFEFF${[header, ...rows].map((cells) => cells.map(tableCell).join(';')).join('\r\n')}\r\n`
}

function tableCell(text: string): string {
  // Ein fremder Name darf in Excel nicht als Formel ausgeführt werden.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}
