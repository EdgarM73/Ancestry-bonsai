import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  describeFact, mayBeCompared, prepareUpload, rateReports, tokensPerEntry, treeFeatures, type MatchTree, type PreparedUpload
} from './person-match'
import { MatchIndex, strongOverlap } from './person-match-index'
import { answerKeyRequest, createMatchKeys, protectInputs } from './person-match-key'
import { colognePhonetics, foldText, givenNameKeys, matchDate, placeKey, surnameKeys } from './person-match-names'
import { inventTree, retellTree } from './person-match-test-trees'
import type { Person, Relationship } from './types'

const today = new Date('2026-12-27')
const person = (id: string, firstName: string, lastName: string, more: Partial<Person> = {}): Person =>
  ({ id, firstName, lastName, ...more })
const parentOf = (from: string, to: string): Relationship =>
  ({ id: `${from}-${to}`, type: 'parent_child', fromPersonId: from, toPersonId: to, status: 'unknown' })
const inputsOf = (tree: MatchTree): string[] =>
  treeFeatures(tree, today).flatMap(({ features }) => features.map(({ input }) => input))

/** Ersetzt die Schlüsselfunktion, wo es nur um den Vergleich geht. */
function quickUpload(tree: MatchTree): PreparedUpload {
  const people = treeFeatures(tree, today)
  return prepareUpload(people, new Map(people.flatMap(({ features }) => features.map(({ input }) =>
    [input, createHash('sha256').update(input).digest('hex').slice(0, 32)] as const))))
}

function compare(left: MatchTree, right: MatchTree) {
  const [first, second] = [quickUpload(left), quickUpload(right)]
  const index = new MatchIndex()
  index.replace('links', first.entries)
  index.replace('rechts', second.entries)
  return {
    first, second,
    left: rateReports(index.reportsFor('links'), first.local),
    right: rateReports(index.reportsFor('rechts'), second.local)
  }
}

describe('Vereinheitlichung', () => {
  it('führt Schreibweisen zusammen', () => {
    expect(foldText('  MÜLLER-Lüdenscheid ')).toBe('muller ludenscheid')
    expect(foldText('Mueller')).toBe(foldText('Müller'))
    expect(foldText('IŞIK Yıldız')).toBe('isik yildiz')
    for (const [one, other] of [['Johann', 'Hans'], ['Katharina', 'Catharina'], ['Joseph', 'Josef'], ['Carl', 'Karl']]) {
      expect(givenNameKeys(one)).toEqual(givenNameKeys(other))
    }
    expect(givenNameKeys('Aegon IV. J.')).toEqual(['agon'])
    for (const [one, other] of [['Meyer', 'Maier'], ['Schmidt', 'Schmitt'], ['von Berg', 'Berg']]) {
      expect(surnameKeys(one)).toEqual(surnameKeys(other))
    }
    expect(surnameKeys('Müller')).not.toEqual(surnameKeys('Schneider'))
    expect(surnameKeys('Иванов')).toEqual(['иванов'])
    expect(placeKey('Frankfurt am Main, Hessen')).toBe(placeKey('Frankfurt (Main)'))
    expect(placeKey('')).toBeUndefined()
  })

  it('rechnet die Kölner Phonetik', () => {
    expect(colognePhonetics('wikipedia')).toBe('3412')
    expect(colognePhonetics('breschnew')).toBe('17863')
  })

  it('liest nur vergleichbare Daten', () => {
    expect(matchDate('3.5.1850')).toEqual({ year: 1850, exact: true, day: '3 MAY 1850' })
    expect(matchDate('1850-05-03')).toEqual(matchDate('3 MAY 1850'))
    expect(matchDate('um 1850')).toEqual({ year: 1850, exact: false })
    expect(matchDate('Mai 1850')).toBeUndefined()
    expect(matchDate('@#DJULIAN@ 3 MAY 1750')).toEqual({ year: 1750, exact: true })
    for (const text of ['vor 1850', 'nach 1850', '27 v. A. E.', 'zwischen 1850 und 1860', undefined]) {
      expect(matchDate(text)).toBeUndefined()
    }
  })
})

describe('Schutz', () => {
  it('lässt private und möglicherweise lebende Personen weg', () => {
    expect(mayBeCompared(person('1', 'Anna', 'Berg', { birthDate: '1850' }), today)).toBe(true)
    expect(mayBeCompared(person('1', 'Anna', 'Berg', { birthDate: '1916' }), today)).toBe(true)
    expect(mayBeCompared(person('1', 'Anna', 'Berg', { birthDate: '1917' }), today)).toBe(false)
    expect(mayBeCompared(person('1', 'Anna', 'Berg'), today)).toBe(false)
    expect(mayBeCompared(person('1', 'Anna', 'Berg', { birthDate: '1980', death: {} }), today)).toBe(true)
    expect(mayBeCompared(person('1', 'Anna', 'Berg', { birthDate: '1850', private: true }), today)).toBe(false)
  })

  it('verrät auch über Verstorbene keine lebenden oder privaten Angehörigen', () => {
    const child = person('k', 'Paul', 'Berg', { birthDate: '1.2.1990', death: { date: '1995' } })
    const old = person('a', 'Paul', 'Berg', { birthDate: '1.2.1850' })
    const relationships = [parentOf('v', 'k'), parentOf('v', 'a')]
    const father = person('v', 'Dietmar', 'Berg')
    const usesFather = (people: Person[]): boolean => inputsOf({ people, relationships }).some((text) => text.includes('ditmar'))
    expect(usesFather([child, father])).toBe(false)
    expect(usesFather([old, father])).toBe(true)
    expect(usesFather([old, { ...father, private: true }])).toBe(false)
  })

  it('verbindet in jedem Merkmal mindestens drei Angaben', () => {
    const features = treeFeatures(inventTree(3, 200), today).flatMap((entry) => entry.features)
    expect(features.length).toBeGreaterThan(1000)
    expect(features.every(({ facts }) => facts.length >= 3)).toBe(true)
  })

  it('lädt je Person gleich viele Kennzeichen und keinen Klartext hoch', () => {
    const tree = inventTree(4, 100)
    const { entries } = quickUpload(tree)
    expect(entries.every(({ tokens }) => new Set(tokens).size === tokensPerEntry)).toBe(true)
    expect(Object.keys(entries[0]).sort()).toEqual(['id', 'tokens'])
    expect(entries.some(({ id }) => tree.people.some((entry) => entry.id === id))).toBe(false)
  })
})

describe('Erneutes Hochladen', () => {
  it('lässt Füllwerte nicht am Wechsel erkennen', () => {
    const people = treeFeatures(inventTree(4, 50), today)
    const tokens = new Map(people.flatMap(({ features }) => features.map(({ input }) =>
      [input, createHash('sha256').update(input).digest('hex').slice(0, 32)] as const)))
    const first = prepareUpload(people, tokens)
    expect(prepareUpload(people, tokens, first).entries).toEqual(first.entries)

    // Kommt ein Merkmal hinzu, wechselt genau ein Wert.
    const [{ personId, features }] = people
    const before = prepareUpload([{ personId, features: features.slice(1) }], tokens)
    const [after] = prepareUpload([{ personId, features }], tokens, before).entries
    expect(after.id).toBe(before.entries[0].id)
    expect(after.tokens.filter((token) => !before.entries[0].tokens.includes(token))).toHaveLength(1)
  })
})

describe('Kennzeichen', () => {
  it('bleiben gleich, solange die Version gleich bleibt', () => {
    // Schlägt das fehl, passen neue Kennzeichen nicht mehr zu den hochgeladenen: matchVersion erhöhen.
    expect(inputsOf({
      people: [person('1', 'Johann', 'Müller', { birthDate: '3.5.1850', birthPlace: 'Gießen' })], relationships: []
    })).toEqual([
      '["bonsai-personenabgleich",1,"name-geburtstag","657","johan","3 MAY 1850"]',
      '["bonsai-personenabgleich",1,"geburtstag-ort","johan","3 MAY 1850","gisen"]',
      '["bonsai-personenabgleich",1,"name-jahr-ort","657","johan","1850","gisen"]',
      '["bonsai-personenabgleich",1,"name-zeit-ort","657","johan","185","gisen"]',
      '["bonsai-personenabgleich",1,"name-zeit-ort","657","johan","+185","gisen"]'
    ])
  })

  it('hängen vom Schlüssel ab, aber nicht vom Gerät', async () => {
    const keys = createMatchKeys()
    const otherKeys = createMatchKeys()
    const seen: string[] = []
    const ask = async (blinded: Uint8Array[]) => {
      seen.push(...blinded.map((value) => Buffer.from(value).toString('hex')))
      return answerKeyRequest(keys, blinded)
    }
    const first = await protectInputs(['a', 'b'], keys.publicKey, ask)
    expect(await protectInputs(['b', 'a', 'a'], keys.publicKey, ask)).toEqual(first)
    // Der Schlüsseldienst kann nicht erkennen, dass zweimal dasselbe gefragt wurde.
    expect(new Set(seen).size).toBe(4)
    const other = await protectInputs(['a'], otherKeys.publicKey, async (blinded) => answerKeyRequest(otherKeys, blinded))
    expect(other.get('a')).not.toBe(first.get('a'))
    // Ein untergeschobener Schlüssel fällt auf.
    await expect(protectInputs(['a'], keys.publicKey, async (blinded) => answerKeyRequest(otherKeys, blinded)))
      .rejects.toThrow()
    expect(() => answerKeyRequest(keys, [])).toThrow('ungültige Größe')
  })
})

describe('Vergleich', () => {
  it('meldet beiden Seiten dieselbe Person mit derselben Bewertung', async () => {
    const mine: MatchTree = {
      people: [
        person('1', 'Johann Georg', 'Müller', { birthDate: '3.5.1850', birthPlace: 'Gießen' }),
        person('2', 'Peter', 'Müller', { birthDate: '1820' }),
        person('3', 'Anna', 'Schulz', { birthDate: '7.8.1852', death: { date: '1901' } })
      ],
      relationships: [parentOf('2', '1')]
    }
    const theirs: MatchTree = {
      people: [
        person('x', 'Hans', 'Mueller', { birthDate: '1850-05-03', birthPlace: 'Giessen, Hessen' }),
        person('y', 'Anna', 'Schneider', { birthDate: '7.8.1852' })
      ],
      relationships: []
    }
    const keys = createMatchKeys()
    const upload = async (tree: MatchTree): Promise<PreparedUpload> => prepareUpload(
      treeFeatures(tree, today),
      await protectInputs(inputsOf(tree), keys.publicKey, async (blinded) => answerKeyRequest(keys, blinded))
    )
    const [first, second] = [await upload(mine), await upload(theirs)]
    const index = new MatchIndex()
    index.replace('ich', first.entries)
    index.replace('du', second.entries)
    const [match, ...others] = rateReports(index.reportsFor('ich'), first.local)
    expect(others).toEqual([])
    expect(match).toMatchObject({ personId: '1', otherAccount: 'du', score: 35, level: 'possible' })
    expect([...match.facts].sort()).toEqual(['birthDay', 'birthPlace', 'givenName', 'surname'])
    expect(rateReports(index.reportsFor('du'), second.local)).toMatchObject([{ personId: 'x', otherAccount: 'ich', score: 35 }])

    index.remove('du')
    expect(index.reportsFor('ich')).toEqual([])
  })

  it('erkennt eine Frau unter Geburts- und Ehename', () => {
    const dates = { birthDate: '3.5.1850', birthPlace: 'Gießen', death: { date: '9.1.1910' } }
    const { left } = compare(
      { people: [person('1', 'Anna', 'Müller', dates)], relationships: [] },
      { people: [person('x', 'Anna', 'Schneider', dates)], relationships: [] }
    )
    expect(left).toMatchObject([{ personId: '1', level: 'likely' }])
  })

  it('verwechselt weder Namensvettern noch Geschwister', () => {
    const siblings = (id: string, firstName: string): MatchTree => ({
      people: [
        person(id, firstName, 'Müller', { birthDate: '3.5.1850', birthPlace: 'Gießen' }),
        person('v', 'Peter', 'Müller', { birthDate: '1820' }), person('m', 'Eva', 'Koch', { birthDate: '1822' })
      ],
      relationships: [parentOf('v', id), parentOf('m', id)]
    })
    expect(compare(siblings('1', 'Anna'), siblings('x', 'Jakob')).left.some(({ personId }) => personId === '1')).toBe(false)
    const namesake = (id: string, birthDate: string): MatchTree =>
      ({ people: [person(id, 'Johann', 'Müller', { birthDate, birthPlace: 'Gießen' })], relationships: [] })
    expect(compare(namesake('1', '1850'), namesake('x', '1850')).left).toEqual([])
    expect(compare(namesake('1', '3.5.1850'), namesake('x', '3.5.1880')).left).toEqual([])
  })

  it('findet die meisten Personen trotz anderer Schreibweisen, Lücken und Fehler', () => {
    const tree = inventTree(1001, 500)
    const { left, right, first, second } = compare(tree, retellTree(tree, 5001))
    const correct = left.filter((match) => `neu-${match.personId}` === second.local.get(match.otherEntry)!.personId)
    expect(new Set(correct.map(({ personId }) => personId)).size / tree.people.length).toBeGreaterThan(0.7)
    const index = new MatchIndex()
    index.replace('links', first.entries)
    index.replace('rechts', second.entries)
    expect(index.reportsFor('links', strongOverlap).length / tree.people.length).toBeGreaterThan(0.5)
    // Alles „Wahrscheinliche“ muss stimmen.
    expect(left.filter((match) => match.level === 'likely' && !correct.includes(match))).toEqual([])
    expect(right.map(({ score }) => score)).toEqual(left.map(({ score }) => score))
  })

  it('meldet unter fremden Stammbäumen fast nichts', () => {
    const uploads = Array.from({ length: 20 }, (_, index) => quickUpload(inventTree(index + 1, 300)))
    const index = new MatchIndex()
    uploads.forEach(({ entries }, account) => index.replace(String(account), entries))
    const matches = uploads.flatMap(({ local }, account) => rateReports(index.reportsFor(String(account)), local))
    expect(matches.filter(({ level }) => level === 'likely')).toEqual([])
    // Auch ohne Bewertung genügt dem Server die Zahl gleicher Kennzeichen.
    const strong = uploads.flatMap((_, account) => index.reportsFor(String(account), strongOverlap))
    expect(strong.length / 2).toBeLessThan(3)
    // Jeder Treffer erscheint auf beiden Seiten; verglichen werden rund 17 Millionen Paare.
    expect(matches.length / 2).toBeLessThan(10)
  })

  it('nimmt nur vollständige Einträge an und ersetzt frühere', () => {
    const index = new MatchIndex()
    const { entries } = quickUpload(inventTree(5, 50))
    expect(() => index.replace('ich', [{ ...entries[0], tokens: entries[0].tokens.slice(1) }])).toThrow('ungültig')
    expect(() => index.replace('ich', [entries[0], entries[0]])).toThrow('ungültig')
    index.replace('ich', entries)
    index.replace('du', entries)
    expect(index.reportsFor('ich').length).toBeGreaterThanOrEqual(entries.length)
    index.replace('du', [])
    expect(index.reportsFor('ich')).toEqual([])
  })
})

describe('describeFact', () => {
  it('nennt jede Angabe verständlich', () => {
    expect(describeFact({ kind: 'surname', value: '0768' })).toBe('Nachname nach Klang (0768)')
    expect(describeFact({ kind: 'surname', value: '李' })).toBe('Nachname „李“')
    expect(describeFact({ kind: 'birthDay', value: '3 MAR 1850' })).toBe('Geburtstag „3.3.1850“')
    expect(describeFact({ kind: 'birthPlace', value: 'ulm' })).toBe('Geburtsort „ulm“')
  })

  it('nennt den Zeitraum, in dem die Geburt liegt', () => {
    for (const year of [1850, 1854, 1855, 1859]) {
      const [{ features }] = treeFeatures({
        people: [person('a', 'Anna', 'Ahrens', { birthDate: `ABT ${year}`, birthPlace: 'Ulm', death: {} })], relationships: []
      }, today)
      const spans = features.flatMap(({ facts }) => facts).filter(({ kind }) => kind === 'birthPeriod').map(describeFact)
      expect(new Set(spans).size).toBe(2)
      for (const span of spans) {
        const [from, to] = span.match(/\d+/g)!.map(Number)
        expect(from <= year && year <= to, `${year}: ${span}`).toBe(true)
      }
    }
  })
})
