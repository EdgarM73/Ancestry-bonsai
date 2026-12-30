import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { asMain } from './backup'
import formerRecords from './former-browser-records.json'
import { installTestApi, memoryStore } from './test-api'
import { storeFormerRecords, transferFormerRecords, type FormerRecords } from './transfer'

/** Mit der früheren Browser-Variante erzeugt: Import, danach Änderungen und Gelöschtes. */
const former = formerRecords as unknown as FormerRecords
const name = 'ancestry-bonsai-mobile'

function fill(records: Partial<FormerRecords>): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 3)
    request.onupgradeneeded = () => {
      for (const [store, entries] of Object.entries(records)) {
        const target = request.result.createObjectStore(store, { keyPath: 'id' })
        for (const entry of entries) target.put(entry)
      }
    }
    request.onsuccess = () => {
      request.result.close()
      resolve()
    }
    request.onerror = () => reject(request.error)
  })
}

beforeEach(() => new Promise<void>((resolve, reject) => {
  const request = indexedDB.deleteDatabase(name)
  request.onsuccess = () => resolve()
  request.onerror = () => reject(request.error)
}))

describe('Übernahme aus der früheren Browser-Variante', () => {
  it('übernimmt Personen, Beziehungen, Belege, Gelöschtes und frühere Importe', async () => {
    await fill(former)
    const store = installTestApi(memoryStore())
    await transferFormerRecords(asMain(store.database))
    const { api } = window
    const people = await api.listPeople()
    expect(people.map(({ id }) => id).sort()).toEqual(former.people.filter((entry) => !entry.deletedAt).map(({ id }) => id).sort())
    expect(people.find(({ firstName }) => firstName === 'Anna')).toMatchObject({
      birthDate: '1900', notes: 'Erste Zeile\nZweite Zeile', names: [{ lastName: 'Altname' }], events: [{ type: 'BURI', place: 'Ulm' }]
    })
    expect(people.find(({ firstName }) => firstName === 'Bert')).toMatchObject({ private: true, birthPlace: 'Bonn', birthPlaceAccuracy: 'approximate' })
    expect(await api.listRelationships()).toHaveLength(3)
    const { sources, citations } = await api.listSources()
    expect(sources).toMatchObject([{ title: 'Kirchenbuch' }])
    expect(citations).toHaveLength(former.citations.filter((entry) => !entry.deletedAt).length)

    const [deletedSource] = await api.listDeletedRecords()
    await api.restoreRecord(deletedSource.kind, deletedSource.id)
    expect((await api.listSources()).citations).toHaveLength(former.citations.length)
    const [emil] = await api.listDeletedPeople()
    await api.restorePerson(emil.id)
    expect(await api.listRelationships()).toHaveLength(4)
    expect(store.database.prepare('SELECT original_content FROM gedcom_import_sources').pluck().get()!.toString())
      .toBe(former.imports[0].text)
    expect(store.database.pragma('foreign_key_check')).toEqual([])

    // Beim nächsten Start geschieht nichts mehr.
    await transferFormerRecords(asMain(store.database))
    expect(await api.listPeople()).toHaveLength(4)
  })

  it('kommt mit der ersten Fassung und ohne frühere Ablage zurecht', async () => {
    const empty = memoryStore()
    await transferFormerRecords(asMain(empty.database))
    expect((await indexedDB.databases()).map((entry) => entry.name)).not.toContain(name)
    // Aus einer GEDCOM-Datei konnten auch Personen ohne Namen kommen.
    await fill({ people: [{ id: 'a', firstName: 'Anna', lastName: 'Test' }, { id: 'b', firstName: '', lastName: '' }], relationships: [] })
    await transferFormerRecords(asMain(empty.database))
    expect(empty.database.prepare('SELECT id FROM people').pluck().all().sort()).toEqual(['a', 'b'])
  })

  it('übernimmt bei einem Fehler nichts und nennt die Ursache', async () => {
    const [first] = former.relationships.filter(({ type }) => type === 'parent_child')
    const circle = { ...first, id: 'kreis', fromPersonId: first.toPersonId, toPersonId: first.fromPersonId }
    await fill({ ...former, relationships: [...former.relationships, circle] })
    const store = memoryStore()
    await expect(transferFormerRecords(asMain(store.database))).rejects.toThrow('noch vorhanden')
    expect(store.database.prepare('SELECT count(*) FROM people').pluck().get()).toBe(0)
    expect(() => storeFormerRecords(asMain(store.database), former)).not.toThrow()
  })
})
