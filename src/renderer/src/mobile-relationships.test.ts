import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '../../shared/settings'
import { installMobileStore } from './mobile-store'

const relation = { id: '', type: 'parent_child' as const, fromPersonId: 'a', toPersonId: 'b', status: 'active' as const }

describe('Beziehungen und Einstellungen im Browser', () => {
  beforeEach(async () => {
    await new Promise<void>((resolve) => {
      const request = indexedDB.deleteDatabase('ancestry-bonsai-mobile')
      request.onsuccess = () => resolve()
    })
    const stored = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value)
    })
    vi.stubGlobal('window', {})
    installMobileStore()
    for (const id of ['a', 'b']) await window.api.createPerson({ id, firstName: id, lastName: 'Test' })
  })

  it('ändert die Art, tauscht die Personen und verhindert Kreise', async () => {
    const { id } = await window.api.createRelationship(relation)
    await expect(window.api.createRelationship({ ...relation, fromPersonId: 'b', toPersonId: 'a' })).rejects.toThrow('Vorfahr')
    await window.api.updateRelationship({ ...relation, id, type: 'adoptive_parent_child', fromPersonId: 'b', toPersonId: 'a' })
    expect(await window.api.listRelationships()).toMatchObject([{ id, type: 'adoptive_parent_child', fromPersonId: 'b' }])
    await window.api.updateRelationship({ ...relation, id, type: 'partner', marriage: {} })
    await expect(window.api.updateRelationship({ ...relation, id })).rejects.toThrow('noch Angaben')
  })

  it('legt eine neue Person nur zusammen mit ihrer Beziehung an', async () => {
    const newPerson = { id: '', firstName: 'Neu', lastName: '' }
    const { toPersonId } = await window.api.createRelationship({ ...relation, toPersonId: '' }, newPerson)
    expect((await window.api.listPeople()).find((person) => person.id === toPersonId)).toMatchObject({ firstName: 'Neu' })
    await expect(window.api.createRelationship({ ...relation, fromPersonId: 'fehlt', toPersonId: '' }, newPerson))
      .rejects.toThrow('nicht gefunden')
    expect(await window.api.listPeople()).toHaveLength(3)
  })

  it('holt gelöschte Quellen und Belege zurück', async () => {
    const { id: relationshipId } = await window.api.createRelationship({ ...relation, type: 'partner' })
    const source = await window.api.saveSource({ id: '', title: 'Buch' })
    const cite = (page: string, owner: object) =>
      window.api.saveCitation({ id: '', sourceId: source.id, fact: 'general', page, ...owner })
    const earlier = await cite('1', { personId: 'a' })
    await cite('2', { personId: 'b' })
    await cite('3', { relationshipId })
    await window.api.deleteCitation(earlier.id)
    expect((await window.api.listSources()).citations).toHaveLength(2)
    expect(await window.api.listDeletedRecords()).toMatchObject([{ kind: 'citation', owners: ['a'] }])
    await new Promise((resolve) => setTimeout(resolve, 5))
    await window.api.deleteSource(source.id)
    expect(await window.api.listSources()).toEqual({ sources: [], citations: [] })
    await expect(window.api.saveSource(source)).rejects.toThrow('nicht gefunden')
    await expect(window.api.restoreRecord('citation', earlier.id)).rejects.toThrow('nicht wiederhergestellt')
    // Der Browser liefert Einträge nach zufälliger Kennung sortiert.
    const [deleted, ...others] = await window.api.listDeletedRecords()
    expect([deleted.kind, others.length]).toEqual(['source', 0])
    expect(new Set(deleted.owners)).toEqual(new Set(['b', relationshipId]))
    // Gelöschte Belege hindern eine Partnerschaft nicht am Wechsel der Art und kehren danach nicht zu ihr zurück.
    await window.api.updateRelationship({ ...relation, id: relationshipId })
    await window.api.restoreRecord('source', source.id)
    expect((await window.api.listSources()).citations.map(({ page }) => page)).toEqual(['2'])
    await window.api.restoreRecord('citation', earlier.id)
    expect((await window.api.listSources()).citations).toHaveLength(2)
    expect(await window.api.listDeletedRecords()).toEqual([])
  })

  it('listet entfernte Personen und merkt sich Einstellungen', async () => {
    await window.api.deletePerson('b')
    expect(await window.api.listDeletedPeople()).toMatchObject([{ id: 'b' }])
    await window.api.restorePerson('b')
    expect(await window.api.listDeletedPeople()).toEqual([])
    expect(await window.api.getSettings()).toEqual(defaultSettings)
    await window.api.saveSettings({ ...defaultSettings, hidePrivate: true })
    expect((await window.api.getSettings()).hidePrivate).toBe(true)
  })
})
