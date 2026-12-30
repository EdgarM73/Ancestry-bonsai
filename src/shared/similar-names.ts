import { foldText, givenNameKeys, surnameKeys } from './person-match-names'
import { filterPeople, sortPeople } from './person-search'
import type { Person } from './types'

export const maxSimilar = 20

interface Entry {
  person: Person
  /** Alle Namen in Einzelwörtern ohne Akzente. */
  words: string[]
  sounds: Set<string>
  givenNames: Set<string>
}
export type SimilarIndex = readonly Entry[]

/** Klang und Formen aller Namen; einmal je Bestand berechnet, damit das Suchen beim Tippen schnell bleibt. */
export function buildSimilarIndex(people: Person[]): SimilarIndex {
  return people.map((person) => {
    const names = [person, ...(person.names ?? [])]
    const given = names.flatMap(({ firstName, nickname, callName }) => [firstName, nickname, callName]).filter(Boolean).join(' ')
    const surnames = names.map(({ lastName }) => lastName).filter(Boolean).join(' ')
    return {
      person,
      words: [...new Set(foldText(`${given} ${surnames}`).split(' '))].filter(Boolean),
      sounds: new Set(surnameKeys(surnames)),
      givenNames: new Set(givenNameKeys(given))
    }
  })
}

/** Zahl der Tippfehler zwischen zwei Wörtern; zwei vertauschte Nachbarn zählen als einer. */
export function editDistance(left: string, right: string): number {
  let [older, previous]: number[][] = [[], Array.from({ length: right.length + 1 }, (_, index) => index)]
  for (let row = 1; row <= left.length; row++) {
    const current = [row]
    for (let column = 1; column <= right.length; column++) {
      const replaced = previous[column - 1] + Number(left[row - 1] !== right[column - 1])
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, replaced)
      if (row > 1 && column > 1 && left[row - 1] === right[column - 2] && left[row - 2] === right[column - 1]) {
        current[column] = Math.min(current[column], older[column - 2] + 1)
      }
    }
    [older, previous] = [previous, current]
  }
  return previous[right.length]
}

const allowedErrors = (word: string): number => word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0

/** Liefert, wie weit ein Name höchstens vom Suchwort abweicht, oder nichts, wenn keiner ähnlich ist. */
function matchWord(word: string): (entry: Entry) => number | undefined {
  const allowed = allowedErrors(word)
  // Bei drei Buchstaben klängen zu viele Namen gleich.
  const sounds = allowed ? surnameKeys(word) : []
  const givenNames = allowed ? givenNameKeys(word) : []
  return (entry) => {
    const near = Math.min(...entry.words
      .filter((name) => Math.abs(name.length - word.length) <= allowed).map((name) => editDistance(word, name)))
    if (near <= allowed) return near
    const isSimilar = sounds.some((sound) => entry.sounds.has(sound)) || givenNames.some((name) => entry.givenNames.has(name))
    return isSimilar ? Math.min(...entry.words.map((name) => editDistance(word, name))) : undefined
  }
}

/** Ähnlichste zuerst, ohne die genauen Treffer; Angaben mit Ziffern müssen genau stimmen. */
export function findSimilar(index: SimilarIndex, query: string): Person[] {
  const words = query.split(/\s+/).filter(Boolean)
  if (!words.some((word) => foldText(word))) return []
  const people = index.map(({ person }) => person)
  const exact = new Set(filterPeople(people, query))
  const conditions = words.map((word) => {
    const found = new Set(filterPeople(people, word))
    const parts = /\d/.test(word) ? [] : foldText(word).split(' ').filter(Boolean).map(matchWord)
    return (entry: Entry): number | undefined => {
      if (found.has(entry.person)) return 0
      const errors = parts.map((match) => match(entry))
      return errors.length === 0 || errors.includes(undefined) ? undefined : (errors as number[]).reduce((sum, count) => sum + count, 0)
    }
  })
  const errorsOf = new Map<Person, number>()
  for (const entry of index) {
    if (exact.has(entry.person)) continue
    let sum: number | undefined = 0
    for (const condition of conditions) {
      const errors: number | undefined = condition(entry)
      sum = errors === undefined ? undefined : sum + errors
      if (sum === undefined) break
    }
    if (sum !== undefined) errorsOf.set(entry.person, sum)
  }
  return sortPeople([...errorsOf.keys()], 'lastName')
    .sort((left, right) => errorsOf.get(left)! - errorsOf.get(right)!)
    .slice(0, maxSimilar)
}
