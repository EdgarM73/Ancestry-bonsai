import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { collectKin } from './kinship'
import { familyUnits, listAncestors, listDescendants, type PersonList } from './person-list'
import type { Person, Relationship } from './types'

const person = (id: string, sex?: string, birthDate?: string): Person => ({ id, firstName: id, lastName: '', sex, birthDate })
const link = (fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship =>
  ({ id: `${type} ${fromPersonId} ${toPersonId}`, type, fromPersonId, toPersonId, status: 'unknown' })
const none = new Set<string>()
const numbers = ({ entries }: PersonList): string[] => entries.map(({ number, personId, see }) =>
  `${number} ${personId}${see ? ` siehe ${see}` : ''}`)

describe('Ahnenliste', () => {
  const people = [person('Kind'), person('Vater', 'M'), person('Mutter', 'F'), person('Opa', 'M'), person('Oma', 'F')]

  it('vergibt Kekule-Nummern', () => {
    // Von Hand: Mutter der Mutter ist 2 · 3 + 1 = 7, Vater des Vaters 2 · 2 = 4.
    const list = listAncestors('Kind', people,
      [link('Mutter', 'Kind'), link('Vater', 'Kind'), link('Oma', 'Mutter'), link('Opa', 'Vater')], Infinity, none)
    expect(numbers(list)).toEqual(['1 Kind', '2 Vater', '3 Mutter', '4 Opa', '7 Oma'])
    expect(list.entries.map(({ generation }) => generation)).toEqual([0, 1, 1, 2, 2])
    expect(list).toMatchObject({ limited: false, cut: false })
  })

  it('führt mehrfache Vorfahren einmal aus und verweist sonst auf die kleinere Nummer', () => {
    const list = listAncestors('Kind', [...people, person('Ur', 'M')],
      [link('Vater', 'Kind'), link('Mutter', 'Kind'), link('Opa', 'Vater'), link('Opa', 'Mutter'), link('Ur', 'Opa')], Infinity, none)
    expect(numbers(list)).toEqual(['1 Kind', '2 Vater', '3 Mutter', '4 Opa', '6 Opa siehe 4', '8 Ur'])
  })

  it('endet bei einem Kreis', () => {
    expect(numbers(listAncestors('Kind', people, [link('Vater', 'Kind'), link('Kind', 'Vater')], Infinity, none)))
      .toEqual(['1 Kind', '2 Vater', '4 Kind siehe 1'])
  })

  it('rechnet auch jenseits von 53 Generationen genau', () => {
    const line = Array.from({ length: 61 }, (_, index) => person(`p${index}`, 'F'))
    const list = listAncestors('p0', line, line.slice(1).map(({ id }, index) => link(id, `p${index}`)), Infinity, none)
    expect(list.entries.at(-1)).toMatchObject({ number: '2305843009213693951', generation: 60 })
  })

  it('verliert bei gleichem oder fehlendem Geschlecht und bei dritten Eltern niemanden', () => {
    const parents = (...sexes: Array<string | undefined>): PersonList => listAncestors('k',
      [person('k'), ...sexes.map((sex, index) => person(`e${index}`, sex))], sexes.map((_, index) => link(`e${index}`, 'k')), Infinity, none)
    expect(numbers(parents('F', 'F'))).toEqual(['1 k', '2 e1', '3 e0'])
    expect(numbers(parents('M', 'M'))).toEqual(['1 k', '2 e0', '3 e1'])
    expect(numbers(parents(undefined, undefined))).toEqual(['1 k', '2 e0', '3 e1'])
    expect(numbers(parents(undefined, 'M'))).toEqual(['1 k', '2 e1', '3 e0'])
    expect(numbers(parents('F'))).toEqual(['1 k', '3 e0'])
    expect(numbers(parents(undefined))).toEqual(['1 k', '2 e0'])
    const three = parents('M', 'F', 'M')
    expect(numbers(three)).toEqual(['1 k', '2 e0', '3 e1'])
    expect(three.entries[0].otherParentIds).toEqual(['e2'])
  })

  it('folgt Adoptiveltern nur, wenn keine leiblichen erfasst sind', () => {
    const adopted = link('Opa', 'Kind', 'adoptive_parent_child')
    const both = listAncestors('Kind', people, [adopted, link('Vater', 'Kind')], Infinity, none)
    expect(numbers(both)).toEqual(['1 Kind', '2 Vater'])
    expect(both.entries[0].otherParentIds).toEqual(['Opa'])
    const only = listAncestors('Kind', people, [adopted, link('Oma', 'Kind', 'foster_parent_child')], Infinity, none)
    expect(only.entries.map(({ number, origin }) => [number, origin])).toEqual([['1', undefined], ['2', 'adoptive'], ['3', 'foster']])
  })

  it('begrenzt die Tiefe und lässt Weggelassene samt ihrer Linie aus', () => {
    const links = [link('Vater', 'Kind'), link('Mutter', 'Kind'), link('Opa', 'Vater'), link('Oma', 'Mutter')]
    const short = listAncestors('Kind', people, links, 1, none)
    expect(numbers(short)).toEqual(['1 Kind', '2 Vater', '3 Mutter'])
    expect(short.limited).toBe(true)
    const cut = listAncestors('Kind', people, links, Infinity, new Set(['Vater']))
    expect(numbers(cut)).toEqual(['1 Kind', '3 Mutter', '7 Oma'])
    expect(cut).toMatchObject({ limited: false, cut: true })
    expect(listAncestors('Kind', people, links, Infinity, new Set(['Kind'])).entries).toEqual([])
  })

  it('nennt eine Partnerschaft nur einmal', () => {
    const list = listAncestors('Kind', people,
      [link('Vater', 'Kind'), link('Mutter', 'Kind'), link('Mutter', 'Vater', 'partner')], Infinity, none)
    expect(list.entries.map(({ partners }) => partners.map(({ personId }) => personId))).toEqual([[], ['Mutter'], []])
  })
})

describe('Nachkommenliste', () => {
  const people = [person('A'), person('B'), person('C'), person('Alt', 'F', '1900'), person('Jung', 'M', '1910'),
    person('Ohne'), person('Enkel')]

  it('gliedert nach Geburtsjahr und nennt den anderen Elternteil, wenn er nicht eindeutig ist', () => {
    const list = listDescendants('A', people, [
      link('A', 'B', 'partner'), link('C', 'A', 'partner'), link('A', 'Ohne'), link('A', 'Jung'), link('C', 'Jung'),
      link('A', 'Alt'), link('B', 'Alt'), link('Alt', 'Enkel', 'adoptive_parent_child')
    ], Infinity, none)
    expect(numbers(list)).toEqual(['1 A', '1.1 Alt', '1.1.1 Enkel', '1.2 Jung', '1.3 Ohne'])
    expect(list.entries[0].partners.map(({ personId }) => personId)).toEqual(['B', 'C'])
    expect(list.entries.map(({ coParentIds }) => coParentIds)).toEqual([[], ['B'], [], ['C'], []])
    expect(list.entries[2].origin).toBe('adoptive')
  })

  it('nennt bei Pflegekindern nicht die leiblichen Eltern als anderen Elternteil', () => {
    const list = listDescendants('A', people, [link('A', 'Jung', 'foster_parent_child'), link('B', 'Jung'), link('C', 'Jung')], Infinity, none)
    expect(list.entries[1]).toMatchObject({ origin: 'foster', coParentIds: [] })
  })

  it('schweigt über den anderen Elternteil, wenn es nur einen Partner gibt', () => {
    const list = listDescendants('A', people, [link('A', 'B', 'partner'), link('A', 'Alt'), link('B', 'Alt')], Infinity, none)
    expect(list.entries[1].coParentIds).toEqual([])
    expect(listDescendants('A', people, [link('A', 'Alt'), link('B', 'Alt')], Infinity, none).entries[1].coParentIds).toEqual(['B'])
  })

  it('führt Kinder zweier Nachkommen nur einmal aus', () => {
    const list = listDescendants('A', people, [
      link('A', 'Alt'), link('A', 'Jung'), link('Alt', 'Jung', 'partner'), link('Alt', 'Enkel'), link('Jung', 'Enkel')
    ], Infinity, none)
    expect(numbers(list)).toEqual(['1 A', '1.1 Alt', '1.1.1 Enkel', '1.2 Jung', '1.2.1 Enkel siehe 1.1.1'])
    expect(list.entries[1].partners).toMatchObject([{ personId: 'Jung', see: '1.2' }])
  })

  it('bevorzugt die früheste Generation, damit bei begrenzter Tiefe niemand fehlt', () => {
    const list = listDescendants('A', people, [
      link('A', 'Alt'), link('Alt', 'B'), link('B', 'Jung'), link('A', 'Jung'), link('Jung', 'Enkel')
    ], 3, none)
    expect(numbers(list)).toEqual(['1 A', '1.1 Alt', '1.1.1 B', '1.1.1.1 Jung siehe 1.2', '1.2 Jung', '1.2.1 Enkel'])
  })

  it('verweist bei einem Partner, der schon bei jemand anderem steht', () => {
    const list = listDescendants('A', people,
      [link('A', 'Alt'), link('A', 'Jung'), link('Alt', 'C', 'partner'), link('Jung', 'C', 'partner')], Infinity, none)
    expect(list.entries.map(({ partners }) => partners.map(({ see }) => see))).toEqual([[], [undefined], ['1.1']])
  })

  it('lässt Weggelassene samt ihren Nachkommen aus, ohne eine Lücke zu nummerieren', () => {
    const list = listDescendants('A', people, [link('A', 'Alt'), link('A', 'Jung'), link('Alt', 'Enkel')], Infinity, new Set(['Alt']))
    expect(numbers(list)).toEqual(['1 A', '1.1 Jung'])
    expect(list.cut).toBe(true)
  })
})

describe('Familien einer Person', () => {
  const people = ['A', 'B', 'C', 'k1', 'k2', 'k3'].map((id) => person(id))
  const links = [link('A', 'B', 'partner'), link('A', 'k3'), link('A', 'k2'), link('C', 'k2'), link('A', 'k1'), link('B', 'k1')]
  const shown = (hidden = none): Array<[string | undefined, string[]]> => familyUnits('A', people, links, hidden)
    .map(({ partnerId, children }) => [partnerId, children.map(({ personId }) => personId)])

  it('trennt nach dem anderen Elternteil', () => {
    expect(shown()).toEqual([['B', ['k1']], ['C', ['k2']], [undefined, ['k3']]])
    expect(familyUnits('k1', people, [], none)).toEqual([{ children: [] }])
  })

  it('nennt Weggelassene nicht', () => {
    expect(shown(new Set(['B', 'k2']))).toEqual([[undefined, ['k3', 'k1']]])
  })
})

describe.each(['mittelerde', 'game-of-thrones', 'star-wars'])('Beispielstammbaum %s', (name) => {
  /** Nur Personen, Geschlecht und Familien; das genügt für die Nummern. */
  const people: Person[] = []
  const relationships: Relationship[] = []
  for (const record of readFileSync(`test/beispiele/${name}.ged`, 'utf8').split(/\r?\n(?=0 )/)) {
    const [, id, tag] = record.match(/^0 (@[^@]+@) (INDI|FAM)/) ?? []
    if (tag === 'INDI') people.push(person(id, record.match(/\n1 SEX (\w)/)?.[1]))
    if (tag !== 'FAM') continue
    const parents = [...record.matchAll(/\n1 (?:HUSB|WIFE) (@[^@]+@)/g)].map(([, parent]) => parent)
    if (parents.length === 2) relationships.push(link(parents[0], parents[1], 'partner'))
    for (const [, child] of record.matchAll(/\n1 CHIL (@[^@]+@)/g)) relationships.push(...parents.map((parent) => link(parent, child)))
  }
  const detailed = ({ entries }: PersonList): string[] => entries.filter(({ see }) => !see).map(({ personId }) => personId).sort()

  it('führt von jeder Person aus alle Vorfahren und Nachkommen genau einmal aus', () => {
    expect(people.length).toBeGreaterThan(20)
    for (const { id } of people) {
      const ancestors = listAncestors(id, people, relationships, Infinity, none)
      const others = new Set(ancestors.entries.flatMap(({ otherParentIds }) => otherParentIds))
      const listed = detailed(ancestors)
      expect(new Set(listed).size).toBe(listed.length)
      // Nur Dritteltern und deren eigene Vorfahren dürfen fehlen, und die Dritteltern sind genannt.
      const beyond = new Set([...others].flatMap((other) => [...collectKin(other, relationships, 'ancestors')]))
      const missing = [...collectKin(id, relationships, 'ancestors')].filter((ancestor) => !listed.includes(ancestor))
      expect(missing.filter((ancestor) => !beyond.has(ancestor))).toEqual([])
      expect(detailed(listDescendants(id, people, relationships, Infinity, none)))
        .toEqual([...collectKin(id, relationships, 'descendants')].sort())
    }
  })

  it('verweist nur auf Nummern, die es gibt, und vergibt keine zweimal', () => {
    for (const { id } of people) {
      for (const list of [listAncestors, listDescendants]) {
        const { entries } = list(id, people, relationships, Infinity, none)
        const known = new Map(entries.map((entry) => [entry.number, entry]))
        expect(known.size).toBe(entries.length)
        for (const { see, personId } of entries) if (see) expect(known.get(see)).toMatchObject({ personId, see: undefined })
      }
    }
  })
})
