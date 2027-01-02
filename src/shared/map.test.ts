import { describe, expect, it } from 'vitest'
import { mapPoints, osmLink, osmSearchLink } from './map'
import type { KnownPlace, PlaceEntry } from './places'
import type { PlaceAccuracy, PlaceDetails } from './types'

describe('Verweise zu OpenStreetMap', () => {
  it('setzt eine Marke auf die Koordinaten', () => {
    expect(osmLink(48.4011, 9.9876)).toBe('https://www.openstreetmap.org/?mlat=48.4011&mlon=9.9876#map=12/48.4011/9.9876')
    expect(osmLink(-33.5, -70)).toBe('https://www.openstreetmap.org/?mlat=-33.5&mlon=-70#map=12/-33.5/-70')
  })

  it('sucht nach dem Ortstext', () => {
    expect(osmSearchLink('Ulm & Söflingen')).toBe('https://www.openstreetmap.org/search?query=Ulm%20%26%20S%C3%B6flingen')
  })
})

const place = (name: string, ...accuracies: (PlaceAccuracy | undefined)[]): KnownPlace => ({
  name, entries: accuracies.map((accuracy, i): PlaceEntry => ({ kind: 'birth', id: `${name}${i}`, place: name, label: 'Geburt', accuracy, people: [] }))
})
const at = (name: string, latitude: number, longitude: number, parent?: string): PlaceDetails => ({ name, latitude, longitude, parent })

describe('Punkte der Karte', () => {
  it('zeigt Orte mit Koordinaten samt der Zahl ihrer Ereignisse und zählt die übrigen', () => {
    const result = mapPoints([place('Ulm', undefined, undefined), place('Köln', undefined)], [at('Ulm', 48.4, 10)])
    expect(result).toEqual({ points: [{ name: 'Ulm', latitude: 48.4, longitude: 10, events: 2 }], missing: 1 })
  })

  it('zeigt einen Ort ohne Koordinaten beim nächsten übergeordneten mit welchen, als ungefähr, und zählt ihn weiter', () => {
    const details = [{ name: 'Söflingen', parent: 'Ulm Stadt' }, { name: 'Ulm Stadt', parent: 'Kreis Ulm' }, at('Kreis Ulm', 48.5, 9.9)]
    const result = mapPoints([place('Söflingen', undefined), place('Ulm Stadt'), place('Kreis Ulm')], details)
    expect(result.points).toEqual([
      { name: 'Söflingen', latitude: 48.5, longitude: 9.9, events: 1, accuracy: 'approximate', from: 'Kreis Ulm' },
      // Ohne eigenes Ereignis erscheint ein Ort nur mit eigenen Koordinaten.
      { name: 'Kreis Ulm', latitude: 48.5, longitude: 9.9, events: 0 }
    ])
    expect(result.missing).toBe(2)
  })

  it('endet bei Orten, die ineinander liegen', () => {
    const loop = [{ name: 'A', parent: 'B' }, { name: 'B', parent: 'A' }]
    expect(mapPoints([place('A', undefined)], loop)).toEqual({ points: [], missing: 1 })
  })

  it('ist nur dann ungenau, wenn es alle Einträge sind', () => {
    const accuracy = (...values: (PlaceAccuracy | undefined)[]) =>
      mapPoints([place('Ulm', ...values)], [at('Ulm', 1, 2)]).points[0].accuracy
    expect(accuracy('approximate', 'approximate')).toBe('approximate')
    expect(accuracy('approximate', 'uncertain')).toBe('uncertain')
    expect(accuracy('uncertain', undefined)).toBeUndefined()
    expect(accuracy()).toBeUndefined()
  })
})
