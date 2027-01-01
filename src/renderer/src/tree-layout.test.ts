import { describe, expect, it } from 'vitest'
import type { Person, Relationship } from '../../shared/types'
import {
  cardHeight, cardWidth, collectHiddenBranch, layoutFamilyTree, portraitCardWidth, limitPeople, peopleByProximity, selectVisible, type TreeLayout
} from './tree-layout'

function people(...ids: string[]): Person[] {
  return ids.map((id) => ({ id, firstName: id, lastName: 'Test' }))
}

function relation(
  fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'
): Relationship {
  return { id: `${type}:${fromPersonId}:${toPersonId}`, type, fromPersonId, toPersonId, status: 'unknown' }
}

function family(parents: string[], children: string[]): Relationship[] {
  return [
    ...(parents.length === 2 ? [relation(parents[0], parents[1], 'partner')] : []),
    ...children.flatMap((child) => parents.map((parent) => relation(parent, child)))
  ]
}

function node(layout: TreeLayout, id: string) {
  return layout.nodes.find((entry) => entry.person.id === id)!
}

function expectNoOverlap(layout: TreeLayout): void {
  for (const [index, left] of layout.nodes.entries()) {
    expect(left.x).toBeGreaterThanOrEqual(-0.01)
    expect(left.x + cardWidth).toBeLessThanOrEqual(layout.width + 0.01)
    expect(left.y + cardHeight).toBeLessThanOrEqual(layout.height + 0.01)
    for (const right of layout.nodes.slice(index + 1)) {
      const overlaps = Math.abs(left.x - right.x) < cardWidth - 0.01 && Math.abs(left.y - right.y) < cardHeight
      expect(overlaps, `${left.person.id} / ${right.person.id}`).toBe(false)
    }
  }
}

describe('Stammbaum-Layout', () => {
  it('kommt mit einem leeren Bestand zurecht', () => {
    expect(layoutFamilyTree([], [])).toMatchObject({ width: 0, height: 0, nodes: [], lines: [] })
  })

  it('stellt Paare nebeneinander und Kinder mittig darunter', () => {
    const layout = layoutFamilyTree(people('A', 'B', 'K1', 'K2'), family(['A', 'B'], ['K1', 'K2']))
    expectNoOverlap(layout)
    expect(node(layout, 'A').y).toBe(node(layout, 'B').y)
    expect(node(layout, 'K1').y).toBe(node(layout, 'K2').y)
    expect(node(layout, 'K1').y).toBeGreaterThan(node(layout, 'A').y + cardHeight)
    expect(node(layout, 'A').x + node(layout, 'B').x)
      .toBeCloseTo(node(layout, 'K1').x + node(layout, 'K2').x, 0)
    expect(layout.lines).toHaveLength(2)
  })

  it('stellt eingeheiratete Familien in die passende Generation', () => {
    const layout = layoutFamilyTree(people('U1', 'U2', 'G1', 'G2', 'S1', 'S2', 'P', 'Q', 'K'), [
      ...family(['U1', 'U2'], ['G1']), ...family(['G1', 'G2'], ['P']),
      ...family(['S1', 'S2'], ['Q']), ...family(['P', 'Q'], ['K'])
    ])
    expectNoOverlap(layout)
    expect(node(layout, 'S1').y).toBe(node(layout, 'G1').y)
    expect(node(layout, 'P').y).toBe(node(layout, 'Q').y)
  })

  it('stellt eine Person mit zwei Partnerschaften zwischen beide', () => {
    const layout = layoutFamilyTree(people('X', 'P1', 'P2', 'K1', 'K2'), [
      ...family(['X', 'P1'], ['K1']), ...family(['X', 'P2'], ['K2'])
    ])
    expectNoOverlap(layout)
    const order = ['X', 'P1', 'P2'].sort((a, b) => node(layout, a).x - node(layout, b).x)
    expect(order[1]).toBe('X')
  })

  it('stellt Kinder auch bei einer Ehe zwischen Generationen unter alle Eltern', () => {
    const layout = layoutFamilyTree(people('A', 'B', 'C', 'N', 'K'), [
      ...family(['A'], ['B', 'C']), ...family(['B'], ['N']), ...family(['C', 'N'], ['K'])
    ])
    expectNoOverlap(layout)
    expect(node(layout, 'N').y).toBe(node(layout, 'C').y)
    expect(node(layout, 'N').y).toBeGreaterThan(node(layout, 'B').y)
    expect(node(layout, 'K').y).toBeGreaterThan(node(layout, 'N').y)
  })

  it('zeigt Adoptiveltern zusätzlich zu leiblichen Eltern', () => {
    const layout = layoutFamilyTree(people('A', 'B', 'C', 'D', 'K'), [
      ...family(['A', 'B'], ['K']), relation('C', 'D', 'partner'),
      relation('C', 'K', 'adoptive_parent_child'), relation('D', 'K', 'adoptive_parent_child')
    ])
    expectNoOverlap(layout)
    expect(layout.lines.filter((line) => line.type === 'adoptive_parent_child')).toHaveLength(1)
    expect(node(layout, 'C').y).toBe(node(layout, 'A').y)
  })

  it('endet auch bei Kreisen und widersprüchlichen Angaben', () => {
    const layout = layoutFamilyTree(people('A', 'B', 'C', 'D'), [
      relation('A', 'B'), relation('B', 'C'), relation('C', 'A'),
      relation('A', 'D'), relation('A', 'D', 'partner'), relation('A', 'A'), relation('A', 'fehlt')
    ])
    expect(layout.nodes).toHaveLength(4)
    expectNoOverlap(layout)
  })

  it('sammelt Personen ohne Beziehung unter dem Baum', () => {
    const layout = layoutFamilyTree(people('A', 'K', 'E1', 'E2'), family(['A'], ['K']))
    expectNoOverlap(layout)
    expect(node(layout, 'E1').y).toBe(layout.unconnectedY)
    expect(layout.unconnectedY).toBeGreaterThan(node(layout, 'K').y + cardHeight)
  })

  it('verteilt 500 Personen ohne Überlappung in vertretbarer Zeit', () => {
    const ids = Array.from({ length: 500 }, (_, index) => `P${index}`)
    const relationships: Relationship[] = []
    // Je zwei aufeinanderfolgende Personen sind ein Paar mit bis zu drei Kindern.
    for (let child = 2; child < 500; child += 2) {
      const parent = Math.floor((child / 2 - 1) / 3) * 2
      relationships.push(relation(ids[parent], ids[child]), relation(ids[parent + 1], ids[child]))
    }
    for (let index = 0; index < 500; index += 2) {
      relationships.push(relation(ids[index], ids[index + 1], 'partner'))
    }
    const layout = layoutFamilyTree(people(...ids), relationships)
    expect(layout.nodes).toHaveLength(500)
    expectNoOverlap(layout)
  }, 5000)
})

describe('Ausschnitt und Zweige', () => {
  it('ordnet Personen nach Nähe zur Ausgangsperson', () => {
    const relationships = [relation('A', 'B'), relation('B', 'C')]
    expect(peopleByProximity(people('X', 'A', 'B', 'C'), relationships, 'C').map((person) => person.id))
      .toEqual(['C', 'B', 'A', 'X'])
  })

  it('blendet mit den Nachkommen auch deren Partner und Schwiegereltern aus', () => {
    const relationships = [
      ...family(['A', 'B'], ['K']), ...family(['S'], ['Q']), ...family(['K', 'Q'], ['E']),
      ...family(['O'], ['A']), relation('X', 'Y')
    ]
    expect([...collectHiddenBranch('A', new Set(['K', 'E']), relationships)].sort())
      .toEqual(['E', 'K', 'Q', 'S'])
  })
})

describe('Ausschnitt des Stammbaums', () => {
  const everyone = people('g', 'e', 'k', 'fremd')
  const relationships = [relation('g', 'e'), relation('e', 'k')]
  const shown = (state: Parameters<typeof selectVisible>[2], selected: string | null) =>
    selectVisible(everyone, relationships, state, selected).map(({ id }) => id)

  it('folgt Ansicht, Generationen und ausgeblendetem Zweig', () => {
    expect(shown({ mode: 'all', steps: 0, collapsedRootId: null }, null)).toEqual(['g', 'e', 'k', 'fremd'])
    expect(shown({ mode: 'ancestors', steps: 1, collapsedRootId: null }, 'k')).toEqual(['e', 'k'])
    expect(shown({ mode: 'ancestors', steps: 1, collapsedRootId: null }, null)).toHaveLength(4)
    expect(shown({ mode: 'all', steps: 0, collapsedRootId: 'e' }, null)).toEqual(['g', 'e', 'fremd'])
  })

  it('umfasst höchstens 500 Personen samt der ausgewählten', () => {
    const many = people(...Array.from({ length: 501 }, (_, index) => `p${index}`))
    expect(limitPeople(many.slice(0, 500), [], 'p3')).toEqual(many.slice(0, 500))
    const limited = limitPeople(many, [], 'p500')
    expect(limited).toHaveLength(500)
    expect(limited[0].id).toBe('p500')
  })
})

describe('Breitere Karten für Porträts', () => {
  const persons = people('opa', 'oma', 'vater', 'mutter', 'kind', 'tante', 'allein')
  const relations = [
    ...family(['opa', 'oma'], ['vater', 'tante']), ...family(['vater', 'mutter'], ['kind'])
  ]

  it('ändern ohne Angabe nichts', () => {
    const usual = layoutFamilyTree(persons, relations)
    expect(usual.cardWidth).toBe(cardWidth)
    expect(layoutFamilyTree(persons, relations, cardWidth)).toEqual(usual)
  })

  it('überlappen nicht, und die Linien treffen die Kartenmitten', () => {
    const wide = layoutFamilyTree(persons, relations, portraitCardWidth)
    expect(wide.cardWidth).toBe(206)
    for (const [index, left] of wide.nodes.entries()) {
      for (const right of wide.nodes.slice(index + 1)) {
        expect(left.y !== right.y || Math.abs(left.x - right.x) >= portraitCardWidth).toBe(true)
      }
    }
    expect(Math.max(...wide.nodes.map((entry) => entry.x + portraitCardWidth))).toBeLessThanOrEqual(wide.width + 0.01)
    const child = node(wide, 'kind')
    const parents = wide.lines.find((line) => line.type === 'parent_child' && line.personIds.includes('kind'))!
    expect(parents.path).toContain(`M${child.x + portraitCardWidth / 2} `)
    const couple = wide.lines.find((line) => line.type === 'partner' && line.personIds.includes('vater'))!
    const [left, right] = [node(wide, 'vater'), node(wide, 'mutter')].sort((a, b) => a.x - b.x)
    expect(couple.path).toBe(`M${left.x + portraitCardWidth} ${left.y + cardHeight / 2}H${right.x}`)
  })
})
