import { describe, expect, it } from 'vitest'
import {
  formatCoordinates, isInsideItself, parentChain, parentsOf, parseCoordinates, publicPlaceDetails, withParents
} from './place-details'
import type { PlaceDetails } from './types'

const details: PlaceDetails[] = [
  { name: 'Söflingen', parent: 'Ulm' }, { name: 'Ulm', parent: 'Württemberg', notes: 'x' }, { name: 'Alt-Ulm', parent: 'Bayern' }
]
const loop = [{ name: 'A', parent: 'B' }, { name: 'B', parent: 'C' }, { name: 'C', parent: 'B' }]

describe('Übergeordnete Orte', () => {
  it('stehen vom nächsten zum fernsten und enden vor einer Wiederholung', () => {
    expect(parentChain('Söflingen', parentsOf(details))).toEqual(['Ulm', 'Württemberg'])
    expect(parentChain('Köln', parentsOf(details))).toEqual([])
    expect(parentChain('A', parentsOf(loop))).toEqual(['B', 'C'])
    expect(parentChain('B', parentsOf(loop))).toEqual(['C'])
    expect(parentChain('X', parentsOf([{ name: 'X', parent: 'X' }]))).toEqual([])
  })

  it('verraten, ob ein Ort in sich selbst liegt', () => {
    expect(['A', 'B', 'C'].map((name) => isInsideItself(name, parentsOf(loop)))).toEqual([false, true, true])
    expect(isInsideItself('Söflingen', parentsOf(details))).toBe(false)
    expect(isInsideItself('X', parentsOf([{ name: 'X', parent: 'X' }]))).toBe(true)
  })

  it('kommen zur Liste dazu, alte Schreibweisen nicht', () => {
    const entry = { kind: 'birth' as const, id: 'a', place: 'Söflingen', label: 'Geburt', people: [] }
    const places = withParents([{ name: 'Söflingen', entries: [entry] }], details)
    expect(places).toEqual([{ name: 'Söflingen', entries: [entry] }, { name: 'Ulm', entries: [] }, { name: 'Württemberg', entries: [] }])
    expect(withParents([{ name: 'A', entries: [entry] }], loop).map(({ name }) => name)).toEqual(['A', 'B', 'C'])
  })

  it('fehlen für andere, wenn sie nur bei privaten Personen vorkommen', () => {
    const shown = new Set(['Söflingen'])
    expect(publicPlaceDetails(details, shown, shown)).toEqual(details.slice(0, 2))
    expect(publicPlaceDetails(details, shown, new Set(['Söflingen', 'Ulm']))).toEqual([{ name: 'Söflingen' }])
    expect(publicPlaceDetails(details, shown, new Set(['Söflingen', 'Württemberg']))).toEqual([details[0], { name: 'Ulm', notes: 'x' }])
    expect(publicPlaceDetails(details, new Set(), new Set(['Söflingen']))).toEqual([])
  })
})

describe('Koordinaten', () => {
  it.each([
    ['48.4011, 9.9876', 48.4011, 9.9876], [' 48.4011 9.9876 ', 48.4011, 9.9876], ['48.4011,9.9876', 48.4011, 9.9876],
    ['48,4011, 9,9876', 48.4011, 9.9876], ['48,4011; 9,9876', 48.4011, 9.9876], ['48,4011 9,9876', 48.4011, 9.9876],
    ['-33.9, 18', -33.9, 18], ['48, 9', 48, 9], ['(48.4011, 9.9876)', 48.4011, 9.9876], ['0, 0', 0, 0], ['90, -180', 90, -180],
    ['48.40111111, 9.98', 48.401111, 9.98]
  ])('%j wird gelesen', (text, latitude, longitude) => {
    expect(parseCoordinates(text)).toEqual({ latitude, longitude })
    expect(parseCoordinates(formatCoordinates({ latitude, longitude }))).toEqual({ latitude, longitude })
  })

  it.each(['48.4011', '48,4011', '91, 9', '48, 181', 'Ulm', '48.4 9.9 1', '48° 24′ N, 9° 59′ O', '1e1, 2', '48.4011, ', 'NaN, 1', '48.4.1, 9'])(
    '%j wird abgelehnt', (text) => expect(() => parseCoordinates(text)).toThrow('48.4011, 9.9876'))

  it('leer heißt keine', () => {
    expect(parseCoordinates('  ')).toBeUndefined()
    expect(formatCoordinates({})).toBe('')
  })
})
