import { describe, expect, it } from 'vitest'
import { countFilters, emptyFilter, findPeople, type PersonFilter } from './person-filter'
import { countLastNames, filterPeople, sortPeople, yearOf } from './person-search'
import type { Person, Relationship } from './types'

const people: Person[] = [
  { id: '1', firstName: 'Ömer', lastName: 'Beispiel', birthPlace: 'Köln', birthDate: '12 JAN 1900' },
  { id: '2', firstName: 'Anna', lastName: 'Muster' }
]
const ids = (query: string) => filterPeople(people, query).map((person) => person.id)

describe('Personensuche', () => {
  it('liefert ohne Suchtext alle Personen', () => {
    expect(ids('')).toEqual(['1', '2'])
    expect(ids('  ')).toEqual(['1', '2'])
  })

  it('sucht in Name, Ort und Datum unabhängig von Groß-/Kleinschreibung', () => {
    expect(ids('ömer')).toEqual(['1'])
    expect(ids('KÖLN')).toEqual(['1'])
    expect(ids('1900')).toEqual(['1'])
    expect(ids('muster anna')).toEqual(['2'])
    expect(ids('anna beispiel')).toEqual([])
  })
})

describe('Personenfilter', () => {
  const family: Person[] = [
    { id: 'a', firstName: 'Anna', lastName: 'Muster', sex: 'F', birthDate: '3 MAR 1850', birthPlace: 'Ulm', death: {} },
    { id: 'b', firstName: 'Bert', lastName: 'Muster', sex: 'M', birthDate: 'ABT 1880', birthPlace: 'Neu-Ulm', private: true },
    { id: 'c', firstName: 'Clara', lastName: 'Äpfel', birthPlace: 'Köln' }
  ]
  const relationships: Relationship[] = [
    { id: 'r', type: 'parent_child', fromPersonId: 'a', toPersonId: 'b', status: 'active' }
  ]
  const found = (changes: Partial<PersonFilter>) =>
    findPeople(family, relationships, { ...emptyFilter, ...changes }).found.map(({ id }) => id)

  it('schränkt nach jeder Angabe ein', () => {
    expect(found({})).toEqual(['a', 'b', 'c'])
    expect(found({ lastName: 'Muster' })).toEqual(['a', 'b'])
    expect(found({ sex: 'F' })).toEqual(['a'])
    expect(found({ sex: 'unknown' })).toEqual(['c'])
    expect(found({ birthPlace: ' ulm ' })).toEqual(['a', 'b'])
    expect(found({ life: 'deceased' })).toEqual(['a'])
    expect(found({ privacy: 'public' })).toEqual(['a', 'c'])
    expect(found({ relations: 'none' })).toEqual(['c'])
    expect(found({ branch: { personId: 'b', direction: 'ancestors' } })).toEqual(['a', 'b'])
  })

  it('lässt beim Geburtsjahr Personen ohne Jahr weg und verknüpft alle Filter', () => {
    expect(found({ bornFrom: '1860' })).toEqual(['b'])
    expect(found({ bornTo: '1880' })).toEqual(['a', 'b'])
    expect(found({ bornFrom: '1800', bornTo: '1870' })).toEqual(['a'])
    expect(found({ lastName: 'Muster', query: 'bert', sex: 'F' })).toEqual([])
  })

  it('zählt gesetzte Filter ohne den Suchtext', () => {
    expect(countFilters({ ...emptyFilter, query: 'x' })).toBe(0)
    expect(countFilters({ ...emptyFilter, sex: 'M', branch: { personId: 'a', direction: 'ancestors' } })).toBe(2)
  })

  it('liest das Jahr aus freien Datumsangaben', () => {
    expect(['3 MAR 1850', '1850-03-01', '01.03.1850', 'BET 1850 AND 1860', 'um 845', '12 JAN', '44 BCE', '120 v. Chr.']
      .map(yearOf)).toEqual([1850, 1850, 1850, 1850, 845, undefined, undefined, undefined])
  })

  it('sortiert deutsch und stellt fehlende Angaben ans Ende', () => {
    const more = [{ id: 'd', firstName: 'Dora', lastName: '' }, ...family]
    expect(sortPeople(more, 'lastName').map(({ id }) => id)).toEqual(['c', 'a', 'b', 'd'])
    expect(sortPeople(more, 'birthYear').map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd'])
    expect(sortPeople(more, 'firstName').map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd'])
    expect(countLastNames(more)).toEqual([['Äpfel', 1], ['Muster', 2]])
  })
})
