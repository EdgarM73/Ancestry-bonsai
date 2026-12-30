import type { MatchTree } from './person-match'
import type { Person, Relationship } from './types'

/** Erfundene Stammbäume mit ungleich häufigen Namen, wie in echten Beständen; gleicher Startwert, gleiches Ergebnis. */
export function randomSource(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32
  }
}

const men = ['Johann', 'Friedrich', 'Heinrich', 'Wilhelm', 'Karl', 'Georg', 'Jakob', 'Peter', 'Christian', 'Michael',
  'Andreas', 'Ludwig', 'August', 'Josef', 'Franz', 'Matthias', 'Anton', 'Martin', 'Adam', 'Hermann', 'Otto', 'Paul']
const women = ['Anna', 'Maria', 'Katharina', 'Elisabeth', 'Margaretha', 'Barbara', 'Magdalena', 'Sophie', 'Christina',
  'Dorothea', 'Johanna', 'Wilhelmine', 'Luise', 'Emma', 'Bertha', 'Eva', 'Ursula', 'Helene', 'Martha', 'Klara']
const commonSurnames = ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz',
  'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann']
const starts = ['Berg', 'Stein', 'Wald', 'Feld', 'Bach', 'Eich', 'Linden', 'Birk', 'Korn', 'Hof', 'Brun', 'Grun', 'Roten',
  'Alten', 'Neu', 'Ober', 'Nieder', 'Mittel', 'Hasel', 'Buch']
const ends = ['mann', 'er', 'hauer', 'meier', 'holz', 'ing', 'berger', 'müller', 'huber', 'schmied', 'inger', 'ke']
const placeEnds = ['heim', 'dorf', 'hausen', 'burg', 'stadt', 'weiler', 'bach', 'feld', 'kirchen', 'ried', 'au', 'rode']
const combineAll = (left: string[], right: string[]): string[] => right.flatMap((end) => left.map((start) => start + end))
const surnames = [...commonSurnames, ...combineAll(starts, ends)]
const places = combineAll(starts, placeEnds)
const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** Die vorderen Einträge sind deutlich häufiger. */
const pick = (values: string[], random: () => number): string => values[Math.floor(values.length * random() ** 2)]

export function inventTree(seed: number, size: number): MatchTree {
  const random = randomSource(seed)
  const people: Person[] = []
  const relationships: Relationship[] = []
  const date = (year: number): string => `${1 + Math.floor(random() * 28)} ${pick(months, random)} ${year}`
  const addPerson = (sex: 'M' | 'F', lastName: string, year: number, place: string): Person => {
    const names = sex === 'M' ? men : women
    const first = pick(names, random)
    const second = random() < 0.4 ? ` ${pick(names, random)}` : ''
    const person: Person = {
      id: `${seed}-${people.length}`, firstName: first + second, lastName, sex,
      birthDate: date(year), birthPlace: place, death: { date: date(year + Math.floor(random() * 85)), place }
    }
    people.push(person)
    return person
  }
  const link = (type: Relationship['type'], from: Person, to: Person, extra: Partial<Relationship> = {}): void => {
    relationships.push({
      id: `${seed}-r${relationships.length}`, type, fromPersonId: from.id, toPersonId: to.id, status: 'unknown', ...extra
    })
  }
  const openCouples: Array<{ father: Person; mother: Person; year: number; place: string }> = []
  const marry = (husband: Person, year: number, place: string): void => {
    const wife = addPerson('F', pick(surnames, random), year + Math.floor(random() * 8), place)
    link('partner', husband, wife, { marriage: { date: date(year + 26) } })
    openCouples.push({ father: husband, mother: wife, year: year + 27, place })
  }
  while (people.length < size) {
    const couple = openCouples.shift()
    if (!couple || couple.year > 1890) {
      const year = 1680 + Math.floor(random() * 120)
      const place = pick(places, random)
      marry(addPerson('M', pick(surnames, random), year, place), year, place)
      continue
    }
    const children = 1 + Math.floor(random() * 6)
    for (let index = 0; index < children; index++) {
      const year = couple.year + index * 2
      const child = addPerson(random() < 0.5 ? 'M' : 'F', couple.father.lastName, year, couple.place)
      link('parent_child', couple.father, child)
      link('parent_child', couple.mother, child)
      if (child.sex === 'M' && random() < 0.6) {
        marry(child, year, random() < 0.6 ? couple.place : pick(places, random))
      }
    }
  }
  return { people, relationships }
}

const spellings: Array<[RegExp, string]> = [
  [/^Johann\b/, 'Johannes'], [/Katharina/, 'Catharina'], [/Margaretha/, 'Margarete'], [/Friedrich/, 'Friederich'],
  [/Karl/, 'Carl'], [/Josef/, 'Joseph'], [/Sophie/, 'Sophia'], [/meier$/, 'mayer'], [/^Meyer$/, 'Maier'],
  [/^Schmidt$/, 'Schmitt'], [/ü/g, 'ue'], [/ä/g, 'ae'], [/^Schulz$/, 'Schultz'], [/mann$/, 'man']
]

/** Derselbe Bestand, wie ihn ein anderer Forscher erfasst hätte: andere Schreibweisen, Lücken und Fehler. */
export function retellTree(tree: MatchTree, seed: number): MatchTree {
  const random = randomSource(seed)
  const respell = (text: string): string => spellings.reduce(
    (current, [pattern, replacement]) => random() < 0.5 ? current.replace(pattern, replacement) : current, text
  )
  const retellDate = (text: string | undefined): string | undefined => {
    const year = Number(text?.slice(-4))
    const chance = random()
    if (!text || chance < 0.2) return undefined
    if (chance < 0.4) return String(year)
    if (chance < 0.5) return `um ${year + Math.floor(random() * 5) - 2}`
    if (chance < 0.55) return text.replace(/^\d+/, String(1 + Math.floor(random() * 28)))
    return text
  }
  const husbands = new Map(tree.relationships.filter(({ type }) => type === 'partner')
    .map(({ fromPersonId, toPersonId }) => [toPersonId, tree.people.find(({ id }) => id === fromPersonId)!]))
  return {
    people: tree.people.map((person) => {
      const husband = husbands.get(person.id)
      return {
        ...person,
        id: `neu-${person.id}`,
        firstName: respell(random() < 0.3 ? person.firstName.split(' ')[0] : person.firstName),
        lastName: respell(husband && random() < 0.3 ? husband.lastName : person.lastName),
        birthDate: retellDate(person.birthDate),
        birthPlace: random() < 0.3 ? undefined : random() < 0.3 ? `${person.birthPlace}, Hessen` : person.birthPlace,
        death: { date: retellDate(person.death?.date) }
      }
    }),
    relationships: tree.relationships.filter(() => random() < 0.85).map((relationship) => ({
      ...relationship,
      id: `neu-${relationship.id}`,
      fromPersonId: `neu-${relationship.fromPersonId}`,
      toPersonId: `neu-${relationship.toPersonId}`,
      ...(relationship.marriage ? { marriage: { date: retellDate(relationship.marriage.date) } } : {})
    }))
  }
}
