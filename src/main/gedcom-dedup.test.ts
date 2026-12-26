import { describe, expect, it } from 'vitest'
import { findDuplicateCandidates, prepareImportPeople } from '../shared/gedcom-dedup'
import type { Person, Relationship } from '../shared/types'

const existing: Person[] = [{ id: 'existing', firstName: 'Ada', lastName: 'Lovelace', sex: 'F' }]
const incoming: Person[] = [
  { id: '@I1@', firstName: 'ADA', lastName: 'Lovelace' },
  { id: '@I2@', firstName: 'Child', lastName: 'Lovelace' }
]
const relationships: Relationship[] = [{
  id: '@F1@:parent:@I1@:@I2@',
  type: 'parent_child', fromPersonId: '@I1@', toPersonId: '@I2@', status: 'unknown'
}]

describe('GEDCOM-Dublettenentscheidung', () => {
  it('fordert eine Entscheidung und verknüpft bestehende Personen ohne Änderung', () => {
    expect(findDuplicateCandidates(incoming, existing)).toHaveLength(1)
    expect(() => prepareImportPeople(incoming, existing, relationships, {})).toThrow('Entscheidung')
    const result = prepareImportPeople(incoming, existing, relationships, { '@I1@': 'existing' })
    expect(result.people).toHaveLength(1)
    expect(result.linkedPeople).toBe(1)
    expect(result.relationships[0].fromPersonId).toBe('existing')
    expect(result.relationships[0].toPersonId).toBe(result.people[0].id)
    expect(existing[0].sex).toBe('F')
    expect(result.mapping).toContainEqual({ sourceId: '@I1@', personId: 'existing' })
  })

  it('erstellt nach Entscheidung eigene UUIDs und lehnt veraltete Entscheidungen ab', () => {
    const result = prepareImportPeople(incoming, existing, relationships, { '@I1@': 'new' })
    expect(result.people).toHaveLength(2)
    expect(result.people[0].id).not.toBe('@I1@')
    expect(result.relationships[0].fromPersonId).toBe(result.people[0].id)
    expect(() => prepareImportPeople(incoming, existing, relationships, { '@I1@': 'unknown' }))
      .toThrow('ungültig oder veraltet')
  })

  it('behält eine bereits vorhandene Partnerschaft auch bei umgekehrter Reihenfolge bei', () => {
    const both = [...existing, { id: 'existing-child', firstName: 'Child', lastName: 'Lovelace' }]
    const partner: Relationship = { ...relationships[0], type: 'partner' }
    const result = prepareImportPeople(incoming, both, [partner], {
      '@I1@': 'existing', '@I2@': 'existing-child'
    }, [{
      id: 'existing-relation', type: 'partner', fromPersonId: 'existing-child',
      toPersonId: 'existing', status: 'ended'
    }])
    expect(result.relationships).toEqual([])
    expect(result.skippedRelationships).toBe(1)
  })
})
