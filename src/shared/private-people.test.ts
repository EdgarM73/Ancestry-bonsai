import { describe, expect, it } from 'vitest'
import { countGroups, protectPeople } from './private-people'
import type { Person, Relationship } from './types'

const people: Person[] = [
  { id: 'g', firstName: 'Anna', lastName: 'Beispiel' },
  { id: 'e', firstName: 'Clara', lastName: 'Beispiel', birthDate: '1970', death: { date: '2020' }, private: true },
  { id: 'k', firstName: 'Bert', lastName: 'Beispiel' }
]
const child = (fromPersonId: string, toPersonId: string): Relationship =>
  ({ id: `${fromPersonId}-${toPersonId}`, type: 'parent_child', fromPersonId, toPersonId, status: 'unknown' })
const relationships = [child('g', 'e'), child('e', 'k')]

describe('Private Personen', () => {
  it('werden weggelassen, ersetzt oder gezeigt', () => {
    expect(protectPeople(people, 'exclude').map(({ id }) => id)).toEqual(['g', 'k'])
    expect(protectPeople(people, 'replace')[1]).toEqual({ id: 'e', firstName: 'Privat', lastName: '', private: true })
    expect(protectPeople(people, 'include')).toEqual(people)
  })

  it('verbinden Teile eines Baums', () => {
    expect(countGroups(people, relationships)).toBe(1)
    expect(countGroups(protectPeople(people, 'exclude'), relationships)).toBe(2)
    expect(countGroups([], relationships)).toBe(0)
  })

  it('zählen auf Wunsch nur Gruppen mit bestimmten Personen', () => {
    const more = [...people, { id: 'x', firstName: 'Xaver', lastName: 'Allein', private: true }]
    expect(countGroups(more, relationships)).toBe(2)
    expect(countGroups(more, relationships, (person) => !person.private)).toBe(1)
  })
})
