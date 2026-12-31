import { describe, expect, it } from 'vitest'
import { prepareImportPeople } from './gedcom-dedup'
import { assertRelationshipAllowed, assertRelationshipChange } from './relationship'
import { defaultSettings, normalizeSettings, parseSettings } from './settings'
import type { Relationship } from './types'

function link(fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship {
  return { id: `${fromPersonId}${toPersonId}${type}`, type, fromPersonId, toPersonId, status: 'unknown' }
}

describe('Beziehungen prüfen', () => {
  it('erkennt Kreise und doppelte Beziehungen, auch umgekehrte Partnerschaften', () => {
    const existing = [link('a', 'b'), link('b', 'c'), link('a', 'd', 'partner')]
    const check = (input: Relationship) => () => assertRelationshipAllowed(existing, { ...input, id: '' })
    expect(check(link('c', 'a'))).toThrow('Vorfahr')
    expect(check(link('a', 'b'))).toThrow('bereits vorhanden')
    expect(check(link('d', 'a', 'partner'))).toThrow('bereits vorhanden')
    expect(check(link('a', 'a'))).toThrow('sich selbst')
    expect(check(link('a', 'c'))).not.toThrow()
  })

  it('schützt die Angaben einer Partnerschaft beim Wechsel der Art', () => {
    const partner = link('a', 'b', 'partner')
    const input = { ...partner, type: 'parent_child' as const }
    expect(() => assertRelationshipChange([partner], partner, input, false)).not.toThrow()
    expect(() => assertRelationshipChange([partner], { ...partner, marriage: {} }, input, false)).toThrow('noch Angaben')
    expect(() => assertRelationshipChange([partner], partner, input, true)).toThrow('noch Angaben')
    expect(() => assertRelationshipChange([partner], partner, { ...input, toPersonId: 'c' }, false)).toThrow('beteiligten')
  })

  it('legt eine in der App geänderte Beziehung beim erneuten Import nicht noch einmal an', () => {
    const people = ['x', 'y'].map((id) => ({ id, firstName: id, lastName: 'Test' }))
    const known = new Map(people.map(({ id }) => [id, { personId: id, unchanged: true }]))
    const result = prepareImportPeople(
      people, people, [link('x', 'y')], { x: 'x', y: 'y' }, [link('x', 'y', 'adoptive_parent_child')], known
    )
    expect(result).toMatchObject({ relationships: [], skippedRelationships: 1 })
  })
})

describe('Einstellungen', () => {
  it('ersetzt unbekannte Werte durch die Vorgabe', () => {
    expect(parseSettings('kein JSON')).toEqual(defaultSettings)
    expect(parseSettings(undefined)).toEqual(defaultSettings)
    expect(normalizeSettings({ pageSize: 7, treeMode: 'near', hidePrivate: 'ja' }))
      .toEqual({ ...defaultSettings, treeMode: 'near' })
    expect(normalizeSettings({ treeMode: 'fan' }).treeMode).toBe('fan')
    expect(normalizeSettings({ treeMode: 'aus einer neueren Version' }).treeMode).toBe('all')
  })

  it('begrenzt die ausgeblendeten Hinweise und verwirft fremde Werte', () => {
    expect(defaultSettings.checkedHints).toEqual([])
    expect(normalizeSettings({ checkedHints: 'a' }).checkedHints).toEqual([])
    expect(normalizeSettings({ checkedHints: ['a', 7, null, 'x'.repeat(300), 'b', 'a'] }).checkedHints).toEqual(['a', 'b'])
    const many = Array.from({ length: 2005 }, (_, index) => `h${index}`)
    expect(normalizeSettings({ checkedHints: many }).checkedHints).toEqual(many.slice(5))
  })
})
