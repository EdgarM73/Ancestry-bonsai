import { describe, expect, it } from 'vitest'
import { overlaps, pathBoxes, planPrint, px, suggestSize, type Box, type Paper, type PrintSize } from './print-layout'

const tree = (width: number, height: number) => ({ width: px(width), height: px(height) })
const box = (x: number, y: number, width: number, height: number): Box =>
  ({ x: px(x), y: px(y), width: px(width), height: px(height) })
const full = (width: number, height: number): Box => box(0, 0, width, height)

describe('Blätter für den Ausdruck', () => {
  it.each<[string, number, number, Paper, PrintSize, { landscape: boolean; scale: number; sheets: number }]>([
    ['Ahnen auf ein Blatt', 317, 129, 'A4', 'fit', { landscape: true, scale: 0.874, sheets: 1 }],
    ['hoher Baum', 150, 600, 'A4', 'fit', { landscape: false, scale: 0.428, sheets: 1 }],
    ['kleiner Baum wird nicht vergrößert', 100, 50, 'A4', 'fit', { landscape: true, scale: 1, sheets: 1 }],
    ['nahe Familie', 712, 129, 'A4', 'tiles', { landscape: true, scale: 1, sheets: 3 }],
    ['nahe Familie auf A3', 712, 129, 'A3', 'tiles', { landscape: true, scale: 1, sheets: 2 }],
    ['genau ein Blatt', 277, 170, 'A4', 'tiles', { landscape: true, scale: 1, sheets: 1 }],
    ['Gesamtbaum', 3571, 1749, 'A4', 'large', { landscape: true, scale: 1, sheets: 1 }],
    ['zu groß für ein PDF', 8000, 1000, 'A4', 'large', { landscape: true, scale: 0.6325, sheets: 1 }]
  ])('%s', (_name, width, height, paper, size, expected) => {
    const plan = planPrint(tree(width, height), [full(width, height)], paper, size)
    expect(plan.landscape).toBe(expected.landscape)
    expect(plan.scale).toBeCloseTo(expected.scale, 2)
    expect(plan.sheets).toHaveLength(expected.sheets)
  })

  it('bemisst das große Blatt nach dem Baum, höchstens 5,08 m', () => {
    const page = (width: number, height: number) =>
      planPrint(tree(width, height), [full(width, height)], 'A4', 'large').page
    expect(page(3571, 1749).width).toBeCloseTo(px(3591))
    expect(page(3571, 1749).height).toBeCloseTo(px(1789))
    expect(page(8000, 1000).width).toBeCloseTo(px(5080))
    expect(page(1000, 8000).height).toBeCloseTo(px(5080))
  })

  it('überlappt benachbarte Blätter und deckt den ganzen Baum ab', () => {
    const { sheets } = planPrint(tree(712, 129), [full(712, 129)], 'A4', 'tiles')
    expect(sheets[0].part.x).toBe(0)
    for (const [index, { part }] of sheets.slice(1).entries()) {
      const before = sheets[index].part
      expect(before.x + before.width - part.x).toBeCloseTo(px(10))
    }
    const last = sheets[sheets.length - 1].part
    expect(last.x + last.width).toBeGreaterThanOrEqual(px(712) - 0.01)
  })

  it('lässt leere Blätter weg und behält die Lage der übrigen', () => {
    const { sheets } = planPrint(tree(712, 400), [box(0, 0, 40, 19), box(672, 381, 40, 19)], 'A4', 'tiles')
    expect(sheets.map(({ row, column }) => [row, column])).toEqual([[1, 1], [3, 3]])
  })

  it('behält ein Blatt, durch das nur eine Linie läuft', () => {
    const line = { x: 0, y: px(60), width: px(712), height: 0 }
    const { sheets } = planPrint(tree(712, 129), [box(0, 0, 40, 19), box(672, 0, 40, 19), line], 'A4', 'tiles')
    expect(sheets).toHaveLength(3)
  })

  it('schlägt ein Blatt vor, solange die Schrift lesbar bleibt', () => {
    expect(suggestSize(tree(317, 129), 'A4')).toBe('fit')
    expect(suggestSize(tree(712, 129), 'A4')).toBe('tiles')
  })

  it('liest die Strecken eines Linienpfads', () => {
    expect(pathBoxes('M0 10V20M0 20H900')).toEqual([
      { x: 0, y: 10, width: 0, height: 10 }, { x: 0, y: 20, width: 900, height: 0 }
    ])
    expect(pathBoxes('M10 72v14H200v-14')).toEqual([
      { x: 10, y: 72, width: 0, height: 14 }, { x: 10, y: 86, width: 190, height: 0 }, { x: 200, y: 72, width: 0, height: 14 }
    ])
  })

  it('zählt auch Strecken ohne Höhe als Berührung', () => {
    expect(overlaps({ x: 0, y: 20, width: 900, height: 0 }, { x: 100, y: 0, width: 50, height: 50 })).toBe(true)
    expect(overlaps({ x: 0, y: 60, width: 900, height: 0 }, { x: 100, y: 0, width: 50, height: 50 })).toBe(false)
  })
})
