import { describe, expect, it } from 'vitest'
import { countGroups, mediaShowingPrivate, printablePortraits, protectPeople } from './private-people'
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

describe('Porträts beim Weitergeben', () => {
  const records = {
    people,
    relationships: [...relationships, { id: 'paar', type: 'partner' as const, fromPersonId: 'g', toPersonId: 'e', status: 'unknown' as const }],
    participants: [{ id: 't', personId: 'g', fact: 'birth' as const, participantId: 'e', role: 'witness' as const }],
    sourceRecords: { sources: [], citations: [{ id: 'c', sourceId: 'q', personId: 'e', fact: 'birth' as const }] },
    mediaRecords: {
      media: [],
      links: [
        { id: '1', mediaId: 'selbst', personId: 'e' },
        { id: '2', mediaId: 'paarbild', relationshipId: 'paar' },
        { id: '3', mediaId: 'urkunde', sourceId: 'q' },
        { id: '4', mediaId: 'taufe', personId: 'g', fact: 'birth' as const },
        { id: '5', mediaId: 'frei', personId: 'g' }
      ]
    }
  }

  it('erkennt Bilder, die eine private Person zeigen oder nennen können', () => {
    expect([...mediaShowingPrivate(records)].sort()).toEqual(['paarbild', 'selbst', 'taufe', 'urkunde'])
  })

  it('gibt Porträts privater Personen nur mit „Anzeigen“ weiter', () => {
    const portraits = new Map([['g', { mediaId: 'frei' }], ['k', { mediaId: 'selbst' }], ['e', { mediaId: 'anderes' }]])
    const shown = (mode: 'include' | 'replace' | 'exclude') =>
      [...printablePortraits(portraits, people, mode, new Set(['selbst'])).keys()].sort()
    expect(shown('include')).toEqual(['e', 'g', 'k'])
    expect(shown('replace')).toEqual(['g'])
    expect(shown('exclude')).toEqual(['g'])
  })
})
