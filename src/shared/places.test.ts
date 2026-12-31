import { describe, expect, it } from 'vitest'
import { countHiddenAt, listPlaces, similarPlaces } from './places'
import type { Person, Relationship } from './types'

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: 'Test', ...more })

describe('Orte sammeln', () => {
  it('nennt jedes Ereignis mit seiner Person', () => {
    const people = [
      person('a', {
        birthPlace: 'Ulm ', birthDate: '1850', birthPlaceAccuracy: 'uncertain', death: { place: 'Köln' },
        events: [{ id: 'e', type: 'OCCU', value: 'Schmied', place: 'Ulm', date: '1870' }, { id: 'ohne', type: 'RESI', place: ' ' }]
      }),
      person('b')
    ]
    const relationships: Relationship[] = [{
      id: 'p', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'ended', marriage: { place: 'Ulm', date: '1875' },
      divorce: { place: 'Ulm' }, events: [{ id: 'v', type: 'ENGA', place: 'Ulm', date: '1874' }]
    }]
    const [koeln, ulm] = listPlaces(people, relationships)
    expect(koeln).toMatchObject({ name: 'Köln', entries: [{ kind: 'death', id: 'a', label: 'Tod' }] })
    expect(ulm.name).toBe('Ulm')
    expect(ulm.entries.map(({ kind, id, place, label, people }) => [kind, id, place, label, people.length])).toEqual([
      ['birth', 'a', 'Ulm ', 'Geburt', 1], ['event', 'e', 'Ulm', 'Beruf: Schmied', 1], ['event', 'v', 'Ulm', 'Verlobung', 2],
      ['marriage', 'p', 'Ulm', 'Heirat', 2], ['divorce', 'p', 'Ulm', 'Scheidung', 2]
    ])
    expect(ulm.entries[0].accuracy).toBe('uncertain')
    expect(listPlaces([person('a')], relationships)).toEqual([])
  })

  it('zählt, was wegen ausgeblendeter Personen fehlt', () => {
    const [shown, hidden] = [person('a', { birthPlace: 'Ulm' }), person('b', { birthPlace: 'Ulm ', death: { place: 'Bonn' }, private: true })]
    const marriage: Relationship = { id: 'p', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active', marriage: { place: 'Ulm' } }
    const count = (name: string, visible: Person[]): number =>
      countHiddenAt(name, listPlaces(visible, visible.length > 1 ? [marriage] : []), [shown, hidden], [marriage])
    // Die Geburt der privaten Person und ihre Heirat.
    expect(count('Ulm', [shown])).toBe(2)
    expect(count('Bonn', [shown])).toBe(1)
    expect(count('Ulm', [shown, hidden])).toBe(0)
    expect(count('Köln', [shown])).toBe(0)
  })

  it('ordnet nach der Zeit, Undatiertes zuletzt', () => {
    const dates = ['1900', undefined, '12.3.1850', '100 v. A. E.', '2.1.1850', '200 v. A. E.', '44 v. Chr.']
    const people = dates.map((birthDate, index) => person(`${index}`, { birthDate, birthPlace: 'Rom' }))
    expect(listPlaces(people, [])[0].entries.map(({ date }) => date))
      .toEqual(['200 v. A. E.', '100 v. A. E.', '2.1.1850', '12.3.1850', '1900', '44 v. Chr.', undefined])
  })
})

describe('Ähnliche Schreibweise', () => {
  it.each([
    ['Ulm', 'Ulm, Württemberg'], ['Ulm', 'Ulm a. d. Donau'], ['Ulm, Württemberg', 'Ulm a. d. Donau'], ['ulm', 'Ulm'],
    ['Nürnberg', 'Nuernberg'], ['Nürnberg', 'Nürnbreg'], ['Stuttgart', 'Stutgart, Württemberg'], ['Ulm', '89073 Ulm'],
    ['Ulm, Württemberg', 'Ulm, Württemberg, Deutschland'], ['Bad Homburg', 'Badhomburg']
  ])('%s und %s', (left, right) => {
    expect(similarPlaces([left, right])).toEqual(new Map([[left, [right]], [right, [left]]]))
  })

  it.each([
    ['Neustadt, Holstein', 'Neustadt, Sachsen'], ['Halle', 'Hameln'], ['Rom', 'Rot'], ['Ulm', 'Ulmen'], ['Bezirk 1', 'Bezirk 2'],
    ['Köln', 'Bonn'], ['1', '2']
  ])('nicht %s und %s', (left, right) => {
    expect(similarPlaces([left, right]).size).toBe(0)
  })

  it('bleibt bei 3.000 Orten ohne spürbare Verzögerung', () => {
    const syllables = ['ber', 'lin', 'mün', 'stadt', 'hof', 'kir', 'chen', 'bach', 'feld', 'dorf', 'heim', 'burg', 'al', 'ost', 'wald']
    const names = Array.from({ length: 3000 }, (_, index) =>
      `${syllables[index % 15]}${syllables[Math.floor(index / 15) % 15]}${syllables[Math.floor(index / 225) % 15]}, Kreis ${index % 7}`)
    const start = performance.now()
    similarPlaces(names)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
