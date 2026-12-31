import { describe, expect, it } from 'vitest'
import { buildFan, fanGenerations, fanLineHeight, type Fan } from './fan-chart'
import type { Person, Relationship } from './types'

const person = (id: string, sex?: string): Person => ({ id, firstName: id, lastName: '', sex })
const link = (fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship =>
  ({ id: `${fromPersonId}-${toPersonId}`, type, fromPersonId, toPersonId, status: 'unknown' })
const placed = ({ cells }: Fan): Record<number, string> =>
  Object.fromEntries(cells.flatMap(({ number, personId }) => personId ? [[number, personId]] : []))

describe('Fächer', () => {
  const people = [person('Kind'), person('Mutter', 'F'), person('Vater', 'M'), person('Opa', 'M'), person('Ahn', 'M')]

  it('stellt Väter nach links und lässt Lücken als leere Felder stehen', () => {
    const fan = buildFan('Kind', people, [link('Mutter', 'Kind'), link('Vater', 'Kind'), link('Opa', 'Mutter')], 3)
    expect(placed(fan)).toEqual({ 1: 'Kind', 2: 'Vater', 3: 'Mutter', 6: 'Opa' })
    expect(fan).toMatchObject({ filled: 3, possible: 14 })
    expect(fan.cells).toHaveLength(15)
    expect(fan.cells.filter(({ generation }) => generation === 3).map(({ branch }) => branch)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
    const [, left, right] = fan.cells.map(({ path }) => Math.min(...[...path.matchAll(/[ML](-?[\d.]+)/g)].map(([, x]) => Number(x))))
    expect(left).toBeLessThan(right)
  })

  it('zeigt mehrfache Vorfahren in jedem ihrer Felder und wird bei einem Kreis fertig', () => {
    const both = buildFan('Kind', people, [link('Mutter', 'Kind'), link('Vater', 'Kind'), link('Ahn', 'Mutter'), link('Ahn', 'Vater')], 3)
    expect(placed(both)).toMatchObject({ 4: 'Ahn', 6: 'Ahn' })
    expect(buildFan('Kind', people, [link('Vater', 'Kind'), link('Kind', 'Vater')], 7)).toMatchObject({ filled: 7, possible: 254 })
  })

  it('folgt Adoptiv- und Pflegeeltern nur ohne leibliche und kennzeichnet sie', () => {
    const adopted = [link('Vater', 'Kind', 'adoptive_parent_child'), link('Opa', 'Vater', 'foster_parent_child')]
    expect(buildFan('Kind', people, adopted, 3).cells.filter(({ origin }) => origin).map(({ number, origin }) => [number, origin]))
      .toEqual([[2, 'adoptive'], [4, 'foster']])
    expect(placed(buildFan('Kind', people, [...adopted, link('Mutter', 'Kind')], 3))).toEqual({ 1: 'Kind', 3: 'Mutter' })
  })

  it('beendet die Linie an weggelassenen Personen', () => {
    const relationships = [link('Vater', 'Kind'), link('Opa', 'Vater')]
    expect(placed(buildFan('Kind', people, relationships, 3, new Set(['Vater'])))).toEqual({ 1: 'Kind' })
    expect(placed(buildFan('Kind', people, relationships, 3, new Set(['Kind'])))).toEqual({})
    expect(placed(buildFan('fehlt', people, relationships, 3))).toEqual({})
  })

  it.each(fanGenerations)('hält bei %i Generationen jeden Text im eigenen Feld, aufrecht und mit Platz für den Namen', (generations) => {
    const fan = buildFan('Kind', people, [], generations)
    const radius = (generation: number): number => {
      const cell = fan.cells.find((entry) => entry.generation === generation)!
      return Number(cell.path.match(/A([\d.]+)/)![1])
    }
    for (const { number, generation, box, lines } of fan.cells) {
      const step = 180 / 2 ** generation
      const from = 180 - (number - 2 ** generation) * step
      expect(Math.abs(box.rotate)).toBeLessThan(90)
      expect(lines).toBeGreaterThanOrEqual(generation === 7 ? 1 : 2)
      expect(lines * fanLineHeight).toBeLessThanOrEqual(box.height)
      for (const x of [box.x, box.x + box.width]) {
        for (const y of [box.y, box.y + box.height]) {
          const turn = box.rotate * Math.PI / 180
          const [right, down] = [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]
          const [distance, angle] = [Math.hypot(right, down), Math.atan2(-down, right) * 180 / Math.PI]
          expect(distance).toBeLessThanOrEqual(radius(generation))
          if (generation > 0) expect(distance).toBeGreaterThanOrEqual(radius(generation - 1))
          expect(angle).toBeLessThanOrEqual(from)
          expect(angle).toBeGreaterThanOrEqual(from - step)
        }
      }
    }
  })
})
