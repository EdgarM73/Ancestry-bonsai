import { describe, expect, it } from 'vitest'
import { addRelationship, softDeletePerson, updatePerson } from './people-db'
import type { OpenConflict, Person, Relationship } from '../shared/types'
import { Device, pair, settle } from './sync-test-computers'

describe('Offene Angaben', () => {
  const open = async (device: Device): Promise<OpenConflict[]> => (await device.service.listOpen()).conflicts

  it('zeigt beide Fassungen mit Gerät und übernimmt die Entscheidung überall', async () => {
    const [first, second] = await pair()
    updatePerson(first.database, { ...first.find('Anna'), birthDate: '1901', birthPlace: 'Ulm' })
    updatePerson(second.database, { ...second.find('Anna'), birthDate: '1902', private: true })
    await settle(first, second)
    expect(await first.sync()).toMatchObject({ open: 1 })
    const [conflict] = await open(first)
    expect(conflict).toMatchObject({ kind: 'value', title: 'Geburt', isText: false, people: [{ name: 'Anna Muster' }] })
    expect(conflict.private).toBe(true)
    expect(conflict.choices.map(({ device }) => device).sort()).toEqual(['Dieses Gerät', 'Rechner'])
    const ulm = conflict.choices.find(({ device }) => device === 'Dieses Gerät')!
    expect(ulm.lines).toEqual([{ label: 'Datum', text: '1901' }, { label: 'Ort', text: 'Ulm' }])
    await first.service.decide({ kind: 'value', table: conflict.table, id: conflict.id, group: conflict.group!, value: ulm.value })
    await settle(first, second)
    expect(second.find('Anna')).toMatchObject({ birthDate: '1901', birthPlace: 'Ulm' })
    expect(await second.sync()).toMatchObject({ open: 0 })
  })

  it('beschreibt Notizen, Löschungen, Kreise und Partnerangaben', async () => {
    const [first, second] = await pair()
    for (const name of ['Bernd', 'Clara']) first.person(name)
    const relationship = (from: string, to: string, more: Partial<Relationship> = {}): Relationship => ({
      id: '', type: 'parent_child', status: 'active', fromPersonId: first.find(from).id, toPersonId: first.find(to).id, ...more
    })
    const partner = addRelationship(first.database, relationship('Anna', 'Clara', { type: 'partner' }))
    await settle(first, second)

    updatePerson(first.database, { ...first.find('Anna'), notes: 'Eins' })
    updatePerson(second.database, { ...second.find('Anna'), notes: 'Zwei' })
    softDeletePerson(first.database, first.find('Clara').id)
    updatePerson(second.database, { ...second.find('Clara'), sex: 'F' })
    addRelationship(first.database, relationship('Anna', 'Bernd'))
    addRelationship(second.database, { ...relationship('Bernd', 'Anna') })
    await settle(first, second)

    const conflicts = await open(second)
    expect(conflicts.map(({ kind, title }) => [kind, title])).toEqual(expect.arrayContaining([
      ['value', 'Notizen'], ['deleted', 'Person'], ['cycle', 'Beziehung: Elternteil des Kindes']
    ]))
    const deleted = conflicts.find(({ kind }) => kind === 'deleted')!
    await second.service.decide({ kind: 'deletion', table: deleted.table, id: deleted.id, keep: true })
    const cycle = conflicts.find(({ kind }) => kind === 'cycle')!
    await second.service.decide({ kind: 'deletion', table: cycle.table, id: cycle.id, keep: false })
    const notes = conflicts.find(({ group }) => group === 'notes')!
    expect(notes.isText).toBe(true)
    await second.service.decide({ kind: 'value', table: notes.table, id: notes.id, group: 'notes', value: ['Eins\n\nZwei'] })
    await settle(first, second)
    expect(await open(first)).toEqual([])
    expect(first.find('Anna').notes).toBe('Eins\n\nZwei')

    first.database.prepare("UPDATE relationships SET relationship_type = 'parent_child' WHERE id = ?").run(partner.id)
    second.database.prepare('UPDATE relationships SET married = 1 WHERE id = ?').run(partner.id)
    await settle(first, second)
    const kind = (await open(first)).find((entry) => entry.kind === 'partner')!
    expect(kind.choices[0].lines[0]).toEqual({ label: 'Art', text: 'Ehe oder Partnerschaft' })
    await first.service.decide({ kind: 'value', table: kind.table, id: kind.id, group: kind.group!, value: kind.choices[0].value })
    await settle(first, second)
    expect(await open(second)).toEqual([])
  })

  it('weist auf dieselbe, auf zwei Geräten angelegte Person hin', async () => {
    const [first, second] = await pair()
    first.person('Clara', { birthDate: '1910', birthPlace: 'Ulm' })
    second.person('clara ')
    second.person('Anna', { birthDate: '1950' })
    await settle(first, second)
    expect(await first.sync()).toMatchObject({ open: 1 })
    const { duplicates } = await first.service.listOpen()
    expect(duplicates).toHaveLength(1)
    expect(duplicates[0].people.map(({ detail }) => detail).sort()).toEqual(['', '* 1910 Ulm'])
    await first.service.decide({ kind: 'not-duplicate', key: duplicates[0].key })
    expect(await first.sync()).toMatchObject({ open: 0 })
  })
})
