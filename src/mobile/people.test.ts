import { beforeEach, describe, expect, it } from 'vitest'
import { installTestApi } from './test-api'

describe('Personen in der Browser-Variante', () => {
  beforeEach(() => void installTestApi())

  it('creates, lists, searches and soft-deletes a person', async () => {
    const { api } = window
    const person = await api.createPerson({
      id: '',
      firstName: 'Ada',
      lastName: 'Lovelace',
      birthPlace: 'London',
      birthDescription: 'geschätzt',
      death: { description: 'Krankheit' },
      notes: 'Eins\nZwei'
    })
    expect(await api.listPeople()).toHaveLength(1)
    expect(await api.searchPeople('London')).toHaveLength(1)
    const details = { birthDescription: 'geschätzt', death: { description: 'Krankheit' }, notes: 'Eins\nZwei' }
    expect((await api.listPeople())[0]).toMatchObject(details)
    await api.updatePerson({ ...person, firstName: 'Augusta' })
    expect((await api.listPeople())[0]).toMatchObject({ firstName: 'Augusta', ...details })

    const child = await api.createPerson({ id: '', firstName: 'Kind', lastName: 'Lovelace' })
    await api.createRelationship({
      id: '', type: 'parent_child', fromPersonId: person.id, toPersonId: child.id, status: 'active'
    })
    expect(await api.listRelationships()).toHaveLength(1)

    await api.deletePerson(person.id)
    expect(await api.listPeople()).toHaveLength(1)
    expect(await api.listRelationships()).toHaveLength(0)
    await api.restorePerson(person.id)
    expect(await api.listPeople()).toHaveLength(2)
    expect(await api.listRelationships()).toHaveLength(1)
  })

  it('verwaltet Quellen und Belege', async () => {
    const { api } = window
    await api.createPerson({ id: 'a', firstName: 'Anna', lastName: 'Test' })
    const source = await api.saveSource({ id: '', title: ' Brief ' })
    const citation = await api.saveCitation({ id: '', sourceId: source.id, personId: 'a', fact: 'birth' })
    await api.saveCitation({ ...citation, page: 'S. 3' })
    expect(await api.listSources()).toMatchObject({ sources: [{ title: 'Brief' }], citations: [{ page: 'S. 3' }] })
    await expect(api.saveSource({ ...source, title: '' })).rejects.toThrow('Titel')
    await expect(api.saveCitation({ ...citation, fact: 'divorce' })).rejects.toThrow('Angabe')
    await api.deletePerson('a')
    expect(await api.listSources()).toEqual({ sources: [], citations: [] })
    await api.restorePerson('a')
    await api.deleteSource(source.id)
    expect(await api.listSources()).toEqual({ sources: [], citations: [] })
  })

  it('speichert und entfernt die Genauigkeit von Orten', async () => {
    const { api } = window
    const person = await api.createPerson({
      id: '', firstName: 'Olga', lastName: 'Ort', birthPlace: 'Ulm', birthPlaceAccuracy: 'uncertain',
      events: [{ id: 'o1', type: 'RESI', place: 'Bonn', placeAccuracy: 'approximate' }, { id: 'o2', type: 'BURI', placeAccuracy: 'uncertain' }]
    })
    const find = async () => (await api.listPeople()).find((entry) => entry.id === person.id)!
    expect(await find()).toMatchObject({ birthPlaceAccuracy: 'uncertain', events: [{ placeAccuracy: 'approximate' }, { id: 'o2' }] })
    expect((await find()).events![1].placeAccuracy).toBeUndefined()
    await api.updatePerson({ ...person, birthPlaceAccuracy: undefined })
    expect((await find()).birthPlaceAccuracy).toBeUndefined()
  })

  it('verwaltet weitere Namen und Ereignisse mit ihren Belegen', async () => {
    const { api } = window
    const person = await api.createPerson({
      id: '', firstName: 'Nora', lastName: 'Neuname', nickname: 'Nori',
      names: [{ id: 'n1', firstName: '', lastName: ' Altname ', type: 'birth' }, { id: 'n2', firstName: ' ', lastName: '' }],
      events: [{ id: 'e1', type: 'BURI', place: ' Ulm ' }, { id: 'e2', type: 'EVEN' }]
    })
    const other = await api.createPerson({ id: '', firstName: 'Ole', lastName: 'Neuname' })
    const find = async () => (await api.listPeople()).find((entry) => entry.id === person.id)!
    expect(await find()).toMatchObject({
      nickname: 'Nori', names: [{ id: 'n1', lastName: 'Altname', type: 'birth' }], events: [{ id: 'e1', place: 'Ulm' }]
    })
    expect((await find()).names).toHaveLength(1)
    expect((await find()).events).toHaveLength(1)
    expect(await api.searchPeople('Nora')).toHaveLength(1)

    const source = await api.saveSource({ id: '', title: 'Friedhofsbuch' })
    const citation = { id: '', sourceId: source.id, personId: person.id, fact: 'event' as const, detailId: 'e1' }
    await api.saveCitation(citation)
    await expect(api.saveCitation({ ...citation, personId: other.id })).rejects.toThrow('nicht gefunden')
    await expect(api.saveCitation({ ...citation, fact: 'name' })).rejects.toThrow('nicht gefunden')
    await expect(api.saveCitation({ ...citation, personId: 'fehlt' })).rejects.toThrow('nicht gefunden')

    const { names: _names, events: _events, ...basic } = await find()
    await api.updatePerson(basic)
    expect(await find()).toMatchObject({ names: [{ id: 'n1' }], events: [{ id: 'e1' }] })
    expect((await api.listSources()).citations).toMatchObject([{ fact: 'event', detailId: 'e1' }])
    await api.updatePerson({ ...basic, names: [], events: [] })
    expect([(await find()).names ?? [], (await find()).events ?? []]).toEqual([[], []])
    expect((await api.listSources()).citations).toMatchObject([{ fact: 'general' }])
    await expect(api.updatePerson({ ...basic, events: [{ id: '', type: 'ENGA' }] })).rejects.toThrow('Ereignisses')

    const couple = await api.createRelationship({
      id: '', type: 'partner', fromPersonId: person.id, toPersonId: other.id, status: 'active',
      events: [{ id: '', type: 'ENGA', date: '1950' }]
    })
    const events = async () => (await api.listRelationships()).find((entry) => entry.id === couple.id)!.events
    await api.updateRelationship({ ...couple, events: undefined })
    expect(await events()).toMatchObject([{ type: 'ENGA', date: '1950' }])
    await api.updateRelationship({ ...couple, events: [] })
    expect(await events() ?? []).toEqual([])
  })
})

it('Handy: Beteiligte, Archive, Ortsangaben und Aufgaben lassen sich speichern, löschen und zurückholen', async () => {
  installTestApi()
  const { api } = window
  const { id } = await api.createPerson({ id: '', firstName: 'Ada', lastName: 'Muster', birthPlace: 'Ulm' })
  const entry = await api.saveParticipant({ id: '', personId: id, fact: 'birth', role: 'witness', name: 'Eva' })
  await api.saveRepository({ id: '', name: 'Kreisarchiv' })
  await api.savePlaceDetails({ name: 'Ulm', latitude: 48.4, longitude: 9.99 })
  await api.saveTask({ id: '', text: 'Suchen', personId: id })
  expect(await api.listParticipants()).toMatchObject([{ name: 'Eva' }])
  expect(await api.listRepositories()).toMatchObject([{ name: 'Kreisarchiv' }])
  expect(await api.listPlaceDetails()).toMatchObject([{ name: 'Ulm', latitude: 48.4 }])
  expect(await api.listTasks()).toMatchObject([{ text: 'Suchen' }])
  await api.deleteParticipant(entry.id)
  expect(await api.listParticipants()).toEqual([])
  await api.restoreRecord('participant', entry.id)
  expect(await api.listParticipants()).toHaveLength(1)
})
