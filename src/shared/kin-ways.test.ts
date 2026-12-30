import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parsePeople, parseRelationships } from './gedcom'
import { decodeGedcom } from './gedcom-import'
import { findKinWays } from './kin-ways'
import type { Relationship } from './types'

const link = (fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship =>
  ({ id: `${fromPersonId}-${toPersonId}-${type}`, type, fromPersonId, toPersonId, status: 'active' })
const parents = (child: string, ...ids: string[]): Relationship[] => ids.map((id) => link(id, child))
const short = (first: string, second: string, relationships: Relationship[]): string[] =>
  findKinWays(first, second, relationships).ways.map((way) =>
    `${way.first.join('>')}|${way.ancestors.join('+')}|${way.second.join('>')}`
    + (way.origin === 'birth' ? '' : ` ${way.origin}`)
    + (way.partner ? ` ${way.partner.side}:${way.partner.personId}` : ''))

/** Zwei Großeltern, zwei Kinder mit Partnern, je ein Enkel. */
const family = [
  link('opa', 'oma', 'partner'), ...parents('karl', 'opa', 'oma'), ...parents('eva', 'opa', 'oma'),
  link('karl', 'ute', 'partner'), ...parents('paul', 'karl', 'ute'),
  link('eva', 'max', 'partner'), ...parents('lisa', 'eva', 'max')
]

describe('Wege zwischen zwei Personen', () => {
  it('führen gerade hinauf und hinunter', () => {
    expect(short('paul', 'karl', family)).toEqual(['paul|karl|'])
    expect(short('paul', 'opa', family)).toEqual(['paul>karl|opa|'])
    expect(short('opa', 'paul', family)).toEqual(['|opa|paul>karl'])
  })

  it('fassen ein Paar zusammen und zählen Geschwister nur einmal', () => {
    const deeper = [...family, ...parents('opa', 'uropa')]
    expect(short('karl', 'eva', deeper)).toEqual(['karl|opa+oma|eva'])
    expect(short('paul', 'lisa', deeper)).toEqual(['paul>karl|opa+oma|lisa>eva'])
    expect(short('paul', 'eva', deeper)).toEqual(['paul>karl|opa+oma|eva'])
  })

  it('zeigen Vorfahr und Onkel zugleich', () => {
    // „vater“ ist mit seiner Nichte Elternteil von „kind“.
    const close = [...parents('vater', 'ahn'), ...parents('bruder', 'ahn'), ...parents('nichte', 'bruder'),
      ...parents('kind', 'vater', 'nichte')]
    expect(short('kind', 'vater', close)).toEqual(['kind|vater|', 'kind>nichte>bruder|ahn|vater'])
  })

  it('nennen Adoption vor leiblichen Wegen, sonst leibliche zuerst', () => {
    const adopted = [...family, link('eva', 'paul', 'adoptive_parent_child')]
    expect(short('paul', 'eva', adopted)).toEqual(['paul|eva| adoptive', 'paul>karl|opa+oma|eva'])
    // Als Geschwister gelten Paul und Lisa zuerst, der leibliche Weg folgt.
    expect(short('paul', 'lisa', adopted)).toEqual(['paul|eva|lisa adoptive', 'paul>karl|opa+oma|lisa>eva'])
    expect(short('kind', 'pflege', [link('pflege', 'kind', 'foster_parent_child')])).toEqual(['kind|pflege| foster'])
  })

  it('zählen gleiche Linien über leibliche und Adoptiveltern einmal', () => {
    expect(short('a', 'b', [...parents('a', 'v', 'm'), ...parents('b', 'v'), link('m', 'b', 'adoptive_parent_child')]))
      .toEqual(['a|v|b'])
    expect(short('a', 'v', [link('v', 'a'), link('v', 'a', 'foster_parent_child')])).toEqual(['a|v|'])
  })

  it('führen über genau eine Partnerschaft', () => {
    expect(short('karl', 'ute', family)).toEqual(['|karl| second:ute'])
    expect(short('eva', 'ute', family)).toEqual(['eva|opa+oma|karl second:ute'])
    expect(short('ute', 'eva', family)).toEqual(['karl|opa+oma|eva first:ute'])
    expect(short('ute', 'opa', family)).toEqual(['karl|opa| first:ute'])
    expect(short('opa', 'ute', family)).toEqual(['|opa|karl second:ute'])
    expect(short('ute', 'lisa', family)).toEqual(['karl|opa+oma|lisa>eva first:ute'])
  })

  it('kennen Stiefeltern, aber keine eigene Mutter als Stiefmutter', () => {
    const again = [...family, link('karl', 'neu', 'partner')]
    expect(short('paul', 'neu', again)).toEqual(['paul|karl| second:neu'])
    expect(short('neu', 'paul', again)).toEqual(['|karl|paul first:neu'])
    expect(short('paul', 'ute', again)).toEqual(['paul|ute|'])
    expect(short('ute', 'paul', again)).toEqual(['|ute|paul'])
    expect(short('paul', 'oma', again)).toEqual(['paul>karl|oma|'])
    expect(short('oma', 'paul', again)).toEqual(['|oma|paul>karl'])
  })

  it('nennen Eltern nicht noch einmal als Partner eines Verwandten', () => {
    // Karl ist Pauls Vater und zugleich der Bruder seiner Adoptivmutter Eva.
    const adopted = [...family, link('eva', 'paul', 'adoptive_parent_child')]
    expect(short('paul', 'ute', adopted)).toEqual(['paul|ute|'])
    expect(short('ute', 'paul', adopted)).toEqual(['|ute|paul'])
  })

  it('merken sich Heirat und Ende der Partnerschaft', () => {
    const partner = (more: Partial<Relationship>) =>
      findKinWays('a', 'b', [{ ...link('a', 'b', 'partner'), ...more }]).ways[0].partner
    expect(partner({})).toMatchObject({ married: false, ended: false })
    expect(partner({ marriage: {} })).toMatchObject({ married: true, ended: false })
    expect(partner({ marriage: {}, divorce: {} })).toMatchObject({ married: true, ended: true })
    expect(partner({ status: 'ended' })).toMatchObject({ married: false, ended: true })
  })

  it('nennen sonst die kürzeste Kette', () => {
    // Die Eltern von Ute und Max sind nur über zwei Ehen verbunden.
    const far = [...family, ...parents('ute', 'uv'), ...parents('max', 'mv')]
    const { ways, chain } = findKinWays('uv', 'mv', far)
    expect(ways).toEqual([])
    expect(chain[0]).toEqual({ personId: 'uv' })
    expect(chain.slice(1).map(({ personId, relation }) => `${relation} ${personId}`).join(', '))
      .toMatch(/^child ute, partner karl, parent (opa|oma), child eva, partner max, parent mv$/)
    expect(findKinWays('paul', 'opa', far).chain).toEqual([])
    expect(findKinWays('paul', 'fremd', far)).toEqual({ ways: [], limited: false, chain: [] })
  })

  it('enden auch bei widersprüchlichen Kreisen', () => {
    const circle = [link('a', 'b'), link('b', 'c'), link('c', 'a')]
    expect(findKinWays('a', 'b', circle).ways.length).toBeGreaterThan(0)
    expect(findKinWays('a', 'a', circle).ways).toEqual([])
  })

  it('brechen bei sehr vielen Verwandtenehen ab und sagen es', () => {
    // Jede Generation besteht aus zwei Geschwistern, die wieder Eltern sind: 2^n Linien.
    const inbred = Array.from({ length: 24 }, (_, index) =>
      ['x', 'y'].flatMap((name) => parents(`${name}${index}`, `x${index + 1}`, `y${index + 1}`))).flat()
    const started = performance.now()
    const { ways, limited } = findKinWays('x0', 'y0', inbred)
    expect(limited).toBe(true)
    expect(ways[0]).toMatchObject({ first: ['x0'], second: ['y0'], ancestors: ['x1', 'y1'] })
    expect(performance.now() - started).toBeLessThan(2000)
  })
})

describe('Wege in den Beispielstammbäumen', () => {
  const load = (fileName: string) => {
    const text = decodeGedcom(readFileSync(join(process.cwd(), 'test', 'beispiele', fileName)))
    return { people: parsePeople(text), relationships: parseRelationships(text) }
  }

  it('verbinden Frodo und Bilbo dreifach', () => {
    const { people, relationships } = load('mittelerde.ged')
    const id = (name: string): string => people.find((person) => `${person.firstName} ${person.lastName}` === name)!.id
    const name = (wanted: string): string => people.find((person) => person.id === wanted)!.firstName
    const steps = (first: string, second: string) => findKinWays(id(first), id(second), relationships).ways
      .map((way) => [way.first.length, way.second.length, way.ancestors.map(name).join('+'), way.origin])
    expect(steps('Frodo Beutlin', 'Bilbo Beutlin')).toEqual([
      [1, 0, 'Bilbo', 'adoptive'], [3, 2, 'Gerontius+Adamanta', 'birth'], [4, 3, 'Balbo+Berylla', 'birth']
    ])
    expect(steps('Bilbo Beutlin', 'Frodo Beutlin').map((way) => way.slice(0, 2))).toEqual([[0, 1], [2, 3], [3, 4]])
  })

  it('sind auch bei vielen Verwandtenehen schnell gefunden', () => {
    const { people, relationships } = load('game-of-thrones.ged')
    let slowest = 0
    let most = 0
    for (let index = 0; index < people.length; index++) {
      for (let other = index % 7; other < people.length; other += 7) {
        const started = performance.now()
        const { ways, limited } = findKinWays(people[index].id, people[other].id, relationships)
        slowest = Math.max(slowest, performance.now() - started)
        most = Math.max(most, ways.length)
        expect(limited).toBe(false)
      }
    }
    expect(most).toBeGreaterThan(5)
    expect(slowest).toBeLessThan(200)
  })
})
