import { describe, expect, it } from 'vitest'
import { collectKin, describeFamily, familyOf } from './kinship'
import type { Person, Relationship } from './types'

const people: Person[] = ['opa', 'vater', 'mutter', 'kind', 'schwester', 'enkel', 'fremd']
  .map((id) => ({ id, firstName: id, lastName: '' }))
const link = (fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship =>
  ({ id: `${fromPersonId}-${toPersonId}`, type, fromPersonId, toPersonId, status: 'active' })
const relationships = [
  link('opa', 'vater'), link('vater', 'mutter', 'partner'), link('vater', 'kind'), link('mutter', 'kind'),
  link('mutter', 'schwester', 'adoptive_parent_child'), link('kind', 'enkel')
]
const kin = (...args: [string, 'ancestors' | 'descendants' | 'near', number?]) =>
  [...collectKin(args[0], relationships, args[1], args[2])].sort()

describe('Verwandtschaft', () => {
  it('sammelt Vorfahren und Nachkommen, auf Wunsch begrenzt', () => {
    expect(kin('kind', 'ancestors')).toEqual(['kind', 'mutter', 'opa', 'vater'])
    expect(kin('kind', 'ancestors', 1)).toEqual(['kind', 'mutter', 'vater'])
    expect(kin('opa', 'descendants')).toEqual(['enkel', 'kind', 'opa', 'vater'])
    expect(kin('opa', 'descendants', 1)).toEqual(['opa', 'vater'])
  })

  it('folgt im Umkreis auch Partnerschaften', () => {
    expect(kin('vater', 'near', 1)).toEqual(['kind', 'mutter', 'opa', 'vater'])
    expect(kin('fremd', 'near')).toEqual(['fremd'])
  })

  it('beschreibt Personen über Eltern, sonst Partner, sonst Kinder', () => {
    const describe = (id: string) => describeFamily(familyOf(id, people, relationships))
    expect(describe('kind')).toBe('Kind von vater und mutter')
    expect(describe('mutter')).toBe('Partner: vater')
    expect(describe('opa')).toBe('Elternteil von vater')
    expect(describe('fremd')).toBe('')
  })

  it('endet auch bei widersprüchlichen Kreisen', () => {
    expect([...collectKin('a', [link('a', 'b'), link('b', 'a')], 'descendants')]).toEqual(['a', 'b'])
  })

  it('ordnet die unmittelbare Familie', () => {
    const family = familyOf('kind', people, relationships)
    expect(family.parents.map(({ person }) => person.id)).toEqual(['vater', 'mutter'])
    expect(family.children.map(({ person }) => person.id)).toEqual(['enkel'])
    expect(family.siblings.map(({ id }) => id)).toEqual(['schwester'])
    expect(familyOf('mutter', people, relationships).partners.map(({ person }) => person.id)).toEqual(['vater'])
  })
})
