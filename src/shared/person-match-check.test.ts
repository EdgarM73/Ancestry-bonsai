import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { inspectReferences, parsePeople, parseRelationships } from './gedcom'
import { checkSummary, checkTable, checkTrees } from './person-match-check'
import { inventTree, retellTree } from './person-match-test-trees'

const today = new Date('2026-12-27')

it('zählt, vergleicht und nennt in der Zusammenfassung keine Namen', async () => {
  const tree = inventTree(12, 150)
  const other = retellTree(tree, 13)
  const birthDate = '3 MAY 1990'
  tree.people.push(
    { id: 'p', firstName: 'Privat', lastName: 'Geheim', private: true },
    { id: 'l', firstName: 'Lebend', lastName: 'Geheim', birthDate },
    { id: 'o', firstName: 'Otto', lastName: 'Kargmann', death: {} }
  )
  const check = await checkTrees(tree, other, today)
  expect(check.left).toMatchObject({ people: tree.people.length, private: 1, maybeLiving: 1, tooLittleData: 1 })
  expect(check.left.compared).toBe(tree.people.length - 3)
  expect(check.pairs.filter(({ level }) => level === 'likely').length).toBeGreaterThan(50)
  expect(check.pairs.some(({ level }) => level === 'near')).toBe(true)
  const summary = checkSummary(check)
  expect(tree.people.some(({ lastName }) => summary.includes(lastName))).toBe(false)
  expect(checkTable(check)).not.toContain('Geheim')
})

it('macht die Tabelle für Excel ungefährlich', () => {
  const table = checkTable({
    left: {} as never, right: {} as never,
    pairs: [{
      level: 'possible', score: 29, sharedTokens: 6, notifies: true, facts: ['surname'],
      left: ['=1+1', '', '', '', ''], right: ['Anna "Anni"; Berg', '', '', '', '']
    }]
  })
  expect(table).toContain('"\'=1+1";"Anna ""Anni""; Berg"')
})

it('findet in den gemischten Beispielstammbäumen genau die gemeinsamen Personen', async () => {
  const [left, right] = ['mittelerde-mit-westeros.ged', 'westeros-mit-mittelerde.ged'].map((name) => {
    const text = readFileSync(join(process.cwd(), 'test', 'beispiele', name), 'utf8')
    expect(inspectReferences(text)).toEqual([])
    return { people: parsePeople(text), relationships: parseRelationships(text) }
  })
  const { pairs } = await checkTrees(left, right, today)
  const found = (level: string): string[] =>
    pairs.filter((pair) => pair.level === level).map((pair) => `${pair.left[0]} = ${pair.right[0]}`).sort()
  expect(found('likely')).toEqual([
    'Arya Stark = Arya Stark', 'Bilbo Beutlin = Bilbo Beutlin', 'Catelyn Tully = Catelyn Stark',
    'Edard Stark = Eddard Stark', 'Elanor Gamdschie = Elanor Gamdschie', 'Primula Beutlin = Primula Brandibock',
    'Robb Stark = Robb Stark'
  ])
  expect(found('possible')).toEqual([
    'Belladonna Beutlin = Belladonna Tuk', 'Benjen Stark = Benjen Stark', 'Bungo Beutlin = Bungo Beutlin',
    'Drogo Beutlin = Drogo Beutlyn', 'Frodo Beutlin = Frodo Baggins', 'Liana Stark = Lyanna Stark',
    'Rosie Gamdschie = Rosie Gamdschie'
  ])
  // Absichtlich nicht gefunden werden Sansa (privat), Bran, Samwise Gamgee und Personen ohne Datum.
  expect(found('near')).toEqual(['Hamfast Gamdschie = Hamfast Gamdschie', 'Rickard Stark = Rickard Stark'])
})
