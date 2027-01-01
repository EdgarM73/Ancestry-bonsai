import type Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FurtherEvent, Participant, Person } from '../shared/types'
import { openDatabase } from './database'
import { listDeletedRecords, restoreRecord } from './deleted-records'
import { createGedcomExport } from './gedcom-export'
import { deleteMedia, linkMedia, listMedia, listStoredMedia, saveMedia } from './media-db'
import { mergePeople, undoMerge } from './merge-people'
import {
  addRelationship, createPerson, listPeople, listRelationships, softDeletePerson, updatePerson, updateRelationship
} from './people-db'
import { renamePlaces } from './places-db'
import { maxPortraitBytes } from '../shared/media'
import { deletePortrait, listPortraits, savePortrait } from './portraits-db'
import {
  deleteParticipant, deleteRepository, deleteTask, listParticipants, listPlaceDetails, listRepositories, listTasks,
  saveParticipant, savePlaceDetails, saveRepository, saveTask
} from './research-db'
import { deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'
import { exchange, expectValid, openDevices, snapshot } from './sync-test-devices'

type Data = Database.Database

let database: Data
beforeEach(() => {
  database = openDatabase(':memory:')
})
afterEach(() => database.close())

const add = (data: Data, id: string, more: Partial<Person> = {}): Person =>
  createPerson(data, { id, firstName: id, lastName: 'Muster', ...more })
const baptism = (id: string): FurtherEvent => ({ id, type: 'BAPM', date: '1900', place: 'Ulm' })
const take = (data: Data, more: Partial<Participant>): Participant =>
  saveParticipant(data, { id: '', fact: 'birth', role: 'godparent', ...more })
const jpeg = (length = 9): string => {
  const bytes = Buffer.alloc(length, 1)
  bytes.set([0xff, 0xd8, 0xff], 0)
  bytes.set([0xff, 0xd9], length - 2)
  return `data:image/jpeg;base64,${bytes.toString('base64')}`
}
const medium = (data: Data, title = 'Bild'): string => saveMedia(data, { id: '', title, file: `${title}.jpg` }).id
const portrait = (data: Data, personId: string, mediaId: string): string =>
  savePortrait(data, { personId, mediaId, x: 0.1, y: 0.2, size: 0.5, url: jpeg() }).id

describe('Beteiligte', () => {
  it('werden angelegt, geändert und gelöscht', () => {
    add(database, 'kind', { events: [baptism('taufe')] })
    add(database, 'patin')
    const entry = take(database, { personId: 'kind', fact: 'event', detailId: 'taufe', participantId: 'patin', notes: ' aus Ulm ' })
    expect(listParticipants(database)).toEqual([{
      id: entry.id, personId: 'kind', fact: 'event', detailId: 'taufe', participantId: 'patin', role: 'godparent', notes: 'aus Ulm'
    }])
    saveParticipant(database, { ...entry, participantId: undefined, name: 'Eva Fremd', role: 'other', roleText: 'Amme' })
    expect(listParticipants(database)).toMatchObject([{ id: entry.id, name: 'Eva Fremd', role: 'other', roleText: 'Amme' }])
    deleteParticipant(database, entry.id)
    expect(listParticipants(database)).toEqual([])
    expect(() => deleteParticipant(database, entry.id)).toThrow('nicht gefunden')
    expect(() => saveParticipant(database, entry)).toThrow('nicht gefunden')
  })

  it('brauchen ein passendes Ereignis und eine Person oder einen Namen', () => {
    add(database, 'a', { events: [baptism('taufe')] })
    add(database, 'b')
    for (const wrong of [
      {}, { personId: 'a' }, { personId: 'a', name: ' ' }, { personId: 'a', fact: 'marriage' as const, name: 'X' },
      { personId: 'a', fact: 'event' as const, name: 'X' }, { personId: 'b', fact: 'event' as const, detailId: 'taufe', name: 'X' },
      { personId: 'a', detailId: 'taufe', name: 'X' }, { personId: 'a', relationshipId: 'x', name: 'X' },
      { personId: 'a', name: 'X', role: 'other' as const }, { personId: 'a', name: 'X', role: 'toString' as 'other' },
      { personId: 'a', participantId: 'fehlt' }, { personId: 'fehlt', name: 'X' }
    ]) expect(() => take(database, wrong), JSON.stringify(wrong)).toThrow()
    expect(listParticipants(database)).toEqual([])
  })

  it('verschwinden mit ihrem Ereignis und kehren mit ihm zurück, einzeln gelöschte nicht', () => {
    const person = add(database, 'kind', { events: [baptism('taufe'), { id: 'beruf', type: 'OCCU', value: 'Bäcker' }] })
    const [stays, gone] = ['Eva', 'Udo'].map((name) =>
      take(database, { personId: 'kind', fact: 'event', detailId: 'taufe', name }))
    deleteParticipant(database, gone.id)
    // Zeitpunkte unterscheiden sich sonst nur zufällig.
    database.prepare("UPDATE participants SET deleted_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").run(gone.id)
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'participant', title: 'Udo', owners: ['kind'] }])
    updatePerson(database, { ...person, events: person.events!.filter(({ id }) => id !== 'taufe') })
    expect(listParticipants(database)).toEqual([])
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'event', id: 'taufe', owners: ['kind'] }])
    expect(() => restoreRecord(database, 'participant', gone.id)).toThrow('nicht wiederhergestellt')
    restoreRecord(database, 'event', 'taufe')
    expect(listParticipants(database).map(({ id }) => id)).toEqual([stays.id])
    expect(listPeople(database)[0].events).toHaveLength(2)
    restoreRecord(database, 'participant', gone.id)
    expect(listParticipants(database)).toHaveLength(2)
    expect(listDeletedRecords(database)).toEqual([])
  })

  it('fehlen, solange Person, Ereignis oder Partnerschaft fehlt', () => {
    for (const id of ['a', 'b', 'c']) add(database, id)
    const partner = addRelationship(database, {
      id: '', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active', marriage: { date: '1920' }
    })
    take(database, { relationshipId: partner.id, fact: 'marriage', participantId: 'c', role: 'best_man' })
    take(database, { personId: 'a', fact: 'death', participantId: 'c', role: 'informant' })
    expect(listParticipants(database)).toHaveLength(1)
    updatePerson(database, { ...listPeople(database).find(({ id }) => id === 'a')!, death: {} })
    expect(listParticipants(database)).toHaveLength(2)
    expect(() => updateRelationship(database, { ...partner, type: 'parent_child', marriage: undefined })).toThrow('noch Angaben')
    updateRelationship(database, { ...partner, marriage: undefined })
    expect(listParticipants(database)).toHaveLength(1)
    softDeletePerson(database, 'c')
    expect(listParticipants(database)).toEqual([])
  })

  it('sperren den Wechsel der Art nicht mehr, wenn es ihre Heirat nicht mehr gibt', () => {
    for (const id of ['a', 'b', 'c']) add(database, id)
    const partner = addRelationship(database, {
      id: '', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active', marriage: { date: '1920' }
    })
    take(database, { relationshipId: partner.id, fact: 'marriage', participantId: 'c', role: 'best_man' })
    updateRelationship(database, { ...partner, marriage: undefined })
    updateRelationship(database, { ...partner, type: 'parent_child', marriage: undefined })
    expect(listRelationships(database)).toMatchObject([{ type: 'parent_child' }])
    // Ein übriger Eintrag machte die Beziehung beim nächsten Abgleich wieder zur Partnerschaft.
    expect(database.prepare('SELECT id FROM participants WHERE deleted_at IS NULL').all()).toEqual([])
    expect(listDeletedRecords(database).filter(({ kind }) => kind === 'participant')).toEqual([])
  })
})

describe('Archive, Orte und Aufgaben', () => {
  it('ein gelöschtes Archiv kehrt samt seinen Quellen zurück', () => {
    const { id } = saveRepository(database, { id: '', name: ' Kreisarchiv ', address: 'Markt 1\nUlm', url: 'https://archiv.example' })
    const source = saveSource(database, { id: '', title: 'Kirchenbuch', repositoryId: id, callNumber: 'KB 12' })
    expect(listSourceRecords(database).sources).toMatchObject([{ repositoryId: id, callNumber: 'KB 12' }])
    // Ein Formular, das die neuen Angaben nicht kennt, ändert sie nicht; leerer Text entfernt sie.
    saveSource(database, { id: source.id, title: 'Taufbuch' })
    expect(listSourceRecords(database).sources).toMatchObject([{ title: 'Taufbuch', repositoryId: id, callNumber: 'KB 12' }])
    deleteRepository(database, id)
    expect(listRepositories(database)).toEqual([])
    expect(listSourceRecords(database).sources[0]).not.toHaveProperty('repositoryId')
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'repository', title: 'Kreisarchiv', detail: 'Markt 1, Ulm', owners: [] }])
    // Das Formular kennt das gelöschte Archiv nicht und darf den Verweis nicht verlieren.
    saveSource(database, { ...listSourceRecords(database).sources[0], title: 'Taufbuch' })
    restoreRecord(database, 'repository', id)
    expect(listSourceRecords(database).sources).toMatchObject([{ repositoryId: id }])
    saveSource(database, { id: source.id, title: 'Taufbuch', repositoryId: '', callNumber: '' })
    expect(listSourceRecords(database).sources).toEqual([{ id: source.id, title: 'Taufbuch' }])
    expect(() => saveRepository(database, { id: '', name: ' ' })).toThrow('Namen')
    expect(() => saveSource(database, { id: '', title: 'X', repositoryId: 'fehlt' })).toThrow('nicht gefunden')
    expect(listSourceRecords(database).sources).toHaveLength(1)
  })

  it('Ortsangaben ziehen beim Umbenennen mit und überstehen das Rückgängigmachen', () => {
    add(database, 'a', { birthPlace: 'Ulm' })
    add(database, 'b', { birthPlace: 'Bonn' })
    savePlaceDetails(database, { name: 'Ulm', parent: 'Württemberg', latitude: 48.39841111, longitude: 9.99, otherNames: [{ name: 'Hulma', period: 'um 850' }] })
    const saved = { parent: 'Württemberg', latitude: 48.398411, longitude: 9.99, otherNames: [{ name: 'Hulma', period: 'um 850' }] }
    const done = renamePlaces(database, [{ kind: 'birth', id: 'a', from: 'Ulm', to: 'Ulm an der Donau' }])
    expect(listPlaceDetails(database)).toEqual([{ name: 'Ulm', ...saved }, { name: 'Ulm an der Donau', ...saved }])
    renamePlaces(database, done.map(({ from, to, ...change }) => ({ ...change, from: to, to: from })))
    expect(listPlaceDetails(database)[0]).toEqual({ name: 'Ulm', ...saved })
    savePlaceDetails(database, { name: 'Bonn', notes: 'eigene Notiz' })
    renamePlaces(database, [{ kind: 'birth', id: 'a', from: 'Ulm', to: 'Bonn' }])
    expect(listPlaceDetails(database)[0]).toEqual({ name: 'Bonn', notes: 'eigene Notiz' })
    for (const wrong of [
      { name: '' }, { name: 'Ulm', latitude: 1 }, { name: 'Ulm', latitude: 91, longitude: 0 },
      { name: 'Ulm', latitude: Number.NaN, longitude: 0 }
    ]) expect(() => savePlaceDetails(database, wrong)).toThrow()
  })

  it('kein Ort liegt in sich selbst, auch nicht über Umwege oder nach dem Umbenennen', () => {
    savePlaceDetails(database, { name: 'Söflingen', parent: 'Ulm' })
    savePlaceDetails(database, { name: 'Ulm', parent: 'Württemberg', notes: 'Stadt' })
    for (const [name, parent] of [['Ulm', 'Ulm'], ['Ulm', 'Söflingen'], ['Württemberg', 'Söflingen']]) {
      expect(() => savePlaceDetails(database, { name, parent }), name).toThrow('liegt')
    }
    expect(listPlaceDetails(database)).toHaveLength(2)
    add(database, 'a', { birthPlace: 'Ulm' })
    add(database, 'b', { birthPlace: 'Söflingen' })
    renamePlaces(database, [{ kind: 'birth', id: 'a', from: 'Ulm', to: 'Württemberg' }])
    expect(listPlaceDetails(database).find(({ name }) => name === 'Württemberg')).toEqual({ name: 'Württemberg', notes: 'Stadt' })
    // Ein durch den Abgleich entstandener Kreis an anderer Stelle hält das Speichern nicht auf.
    database.prepare("UPDATE place_details SET parent = 'Söflingen' WHERE name = 'Württemberg'").run()
    expect(savePlaceDetails(database, { name: 'Donautal', parent: 'Ulm' })).toMatchObject({ parent: 'Ulm' })
    expect(() => savePlaceDetails(database, { name: 'Ulm', parent: 'Württemberg' })).toThrow('liegt')
    expect(savePlaceDetails(database, { name: 'Württemberg' })).toMatchObject({ name: 'Württemberg' })
  })

  it('Aufgaben gehören zu einer Person, einer Partnerschaft oder niemandem', () => {
    add(database, 'a')
    const free = saveTask(database, { id: '', text: ' Archiv anschreiben ' })
    const own = saveTask(database, { id: '', text: 'Taufe suchen', personId: 'a' })
    expect(listTasks(database).map(({ text }) => text)).toEqual(['Archiv anschreiben', 'Taufe suchen'])
    expect(saveTask(database, { ...own, doneAt: '2026-12-31T10:00:00.000Z' })).toEqual({ ...own, doneAt: '2026-12-31T10:00:00.000Z' })
    softDeletePerson(database, 'a')
    expect(listTasks(database)).toEqual([free])
    deleteTask(database, free.id)
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'task', title: 'Archiv anschreiben', owners: [] }])
    restoreRecord(database, 'task', free.id)
    expect(listTasks(database)).toEqual([free])
    for (const wrong of [{ text: ' ' }, { text: 'X', personId: 'a' }, { text: 'X', relationshipId: 'fehlt' }, { text: 'X', doneAt: 'gestern' }]) {
      expect(() => saveTask(database, { id: '', ...wrong })).toThrow()
    }
  })
})

describe('Porträts und Ziele der Medien', () => {
  it('ein Porträt ersetzt das vorige und kehrt mit seinem Medium zurück', () => {
    add(database, 'a')
    const [first, second] = [medium(database, 'eins'), medium(database, 'zwei')]
    portrait(database, 'a', first)
    const id = portrait(database, 'a', second)
    expect(listPortraits(database, ['a', 'fehlt'])).toEqual([{ id, personId: 'a', mediaId: second, x: 0.1, y: 0.2, size: 0.5, url: jpeg() }])
    expect(listPortraits(database, [])).toEqual([])
    deleteMedia(database, second)
    expect(listPortraits(database, ['a'])).toEqual([])
    const replacement = portrait(database, 'a', first)
    restoreRecord(database, 'media', second)
    expect(listPortraits(database, ['a']).map((entry) => entry.id)).toEqual([replacement])
    deleteMedia(database, first)
    restoreRecord(database, 'media', first)
    expect(listPortraits(database, ['a']).map((entry) => entry.id)).toEqual([replacement])
    deletePortrait(database, replacement)
    expect(listPortraits(database, ['a'])).toEqual([])
    expectValid(database)
  })

  it('ein Porträt ist ein kleines JPEG', () => {
    add(database, 'a')
    const mediaId = medium(database)
    const save = (more: object): unknown => savePortrait(database, { personId: 'a', mediaId, x: 0, y: 0, size: 1, url: jpeg(), ...more })
    expect(() => save({ url: jpeg(maxPortraitBytes) })).not.toThrow()
    for (const wrong of [
      { url: jpeg(maxPortraitBytes + 1) }, { url: 'data:image/png;base64,AAAA' }, { url: 'data:image/jpeg;base64,AAAA' }, { url: null },
      { x: -0.1 }, { size: 0 }, { size: 1.1 }, { x: '0' }, { personId: 'fehlt' }, { mediaId: 'fehlt' }
    ]) expect(() => save(wrong), JSON.stringify(wrong).slice(0, 60)).toThrow()
    expect(() => listPortraits(database, 'a' as unknown as string[])).toThrow('ungültig')
  })

  it('ein Medium steht bei Person, Ereignis, Beleg oder Quelle, dort aber nur einmal', () => {
    add(database, 'a', { events: [baptism('taufe')] })
    add(database, 'b')
    const mediaId = medium(database)
    const source = saveSource(database, { id: '', title: 'Kirchenbuch' })
    const citation = saveCitation(database, { id: '', sourceId: source.id, personId: 'a', fact: 'birth' })
    const region = { x: 0.1, y: 0.1, width: 0.2, height: 0.3 }
    const targets = [
      { personId: 'a', region }, { personId: 'a', fact: 'birth' as const }, { personId: 'a', fact: 'event' as const, detailId: 'taufe' },
      { personId: 'a', citationId: citation.id }, { sourceId: source.id }
    ]
    for (const target of targets) {
      const link = linkMedia(database, { mediaId, ...target })
      expect(listMedia(database).links).toContainEqual({ mediaId, id: link.id, ...target })
      expect(() => linkMedia(database, { mediaId, ...target, region: undefined })).toThrow('bereits zugeordnet')
    }
    for (const wrong of [
      {}, { personId: 'a', sourceId: source.id }, { sourceId: 'fehlt' }, { sourceId: source.id, fact: 'birth' as const },
      { personId: 'b', citationId: citation.id }, { personId: 'b', fact: 'event' as const, detailId: 'taufe' },
      { personId: 'a', fact: 'birth' as const, citationId: citation.id }, { personId: 'b', region: { ...region, width: 0 } }
    ]) expect(() => linkMedia(database, { mediaId, ...wrong }), JSON.stringify(wrong)).toThrow()
    deleteMedia(database, mediaId)
    restoreRecord(database, 'media', mediaId)
    expect(listMedia(database).links).toHaveLength(targets.length)
  })
})

describe('Ein Medium nur an einer Quelle', () => {
  it('steht in der Liste, aus der Handy und Sicherung ihre Bilder holen, bis die Quelle gelöscht ist', () => {
    const source = saveSource(database, { id: '', title: 'Kirchenbuch' })
    const mediaId = medium(database)
    linkMedia(database, { mediaId, sourceId: source.id })
    expect(listMedia(database).media.map(({ id }) => id)).toEqual([mediaId])
    deleteSource(database, source.id)
    expect(listMedia(database)).toEqual({ media: [], links: [] })
    expect(listStoredMedia(database).map(({ id }) => id)).toEqual([mediaId])
    restoreRecord(database, 'source', source.id)
    expect(listMedia(database).media).toHaveLength(1)
  })
})

describe('Export eines Mediums an Quelle und Beleg', () => {
  it('nennt die Datei, auch wenn keine Person sie direkt hat', () => {
    add(database, 'a')
    const source = saveSource(database, { id: '', title: 'Kirchenbuch' })
    const citation = saveCitation(database, { id: '', sourceId: source.id, personId: 'a', fact: 'birth' })
    const atSource = saveMedia(database, { id: '', title: 'Registerseite', file: 'register.png' })
    const atCitation = saveMedia(database, { id: '', title: 'Urkunde', file: 'urkunde.png' })
    linkMedia(database, { mediaId: atSource.id, sourceId: source.id })
    linkMedia(database, { mediaId: atCitation.id, personId: 'a', citationId: citation.id })
    for (const version of ['5.5.1', '7.0'] as const) {
      const { text } = createGedcomExport(database, { version, privatePeople: 'exclude' }, true)
      expect(text, version).toContain('FILE register.png')
      expect(text, version).toContain('FILE urkunde.png')
    }
  })
})

describe('Zusammenführen und Trennen', () => {
  /** „a“ und „b“ sind dieselbe Person; „c“ ist mit „b“ verbunden. */
  function prepare(data: Data): void {
    for (const id of ['a', 'c', 'd']) add(data, id)
    add(data, 'b', { birthDate: '1900', events: [baptism('taufe')] })
    const source = saveSource(data, { id: '', title: 'Kirchenbuch' })
    const citation = saveCitation(data, { id: '', sourceId: source.id, personId: 'b', fact: 'birth' })
    take(data, { personId: 'b', participantId: 'c' })
    take(data, { personId: 'b', fact: 'event', detailId: 'taufe', name: 'Eva Fremd' })
    take(data, { personId: 'c', participantId: 'b' })
    const mediaId = medium(data)
    linkMedia(data, { mediaId, personId: 'b' })
    linkMedia(data, { mediaId, personId: 'b', fact: 'event', detailId: 'taufe' })
    linkMedia(data, { mediaId, personId: 'b', citationId: citation.id })
    portrait(data, 'b', mediaId)
    saveTask(data, { id: '', text: 'Taufe suchen', personId: 'b' })
  }
  const visible = (data: Data): unknown => ({
    people: listPeople(data), relationships: listRelationships(data), sources: listSourceRecords(data), media: listMedia(data),
    participants: listParticipants(data), tasks: listTasks(data), portraits: listPortraits(data, ['a', 'b', 'c', 'd']),
    deleted: listDeletedRecords(data)
  })

  it('nimmt alles mit und stellt es genau wieder her', () => {
    prepare(database)
    const before = visible(database)
    mergePeople(database, 'a', 'b', { name: 'first' })
    const events = listPeople(database).find(({ id }) => id === 'a')!.events!
    const participants = listParticipants(database)
    expect(participants).toHaveLength(3)
    expect(participants).toContainEqual(expect.objectContaining({ personId: 'a', fact: 'birth', participantId: 'c' }))
    expect(participants).toContainEqual(expect.objectContaining({ personId: 'a', fact: 'event', detailId: events[0].id, name: 'Eva Fremd' }))
    expect(participants).toContainEqual(expect.objectContaining({ personId: 'c', participantId: 'a' }))
    expect(listTasks(database)).toMatchObject([{ text: 'Taufe suchen', personId: 'a' }])
    expect(listPortraits(database, ['a'])).toMatchObject([{ personId: 'a', url: jpeg() }])
    const { links } = listMedia(database)
    const { citations } = listSourceRecords(database)
    expect(links).toHaveLength(3)
    expect(links).toContainEqual(expect.objectContaining({ personId: 'a', fact: 'event', detailId: events[0].id }))
    expect(links).toContainEqual(expect.objectContaining({ personId: 'a', citationId: citations[0].id }))
    expectValid(database)
    undoMerge(database, 'b')
    expect(visible(database)).toEqual(before)
    expectValid(database)
  })

  it('behält ein eigenes Porträt', () => {
    prepare(database)
    const own = portrait(database, 'a', medium(database, 'eigenes'))
    mergePeople(database, 'a', 'b', { name: 'first' })
    expect(listPortraits(database, ['a']).map(({ id }) => id)).toEqual([own])
  })

  it('ergibt auf zwei Geräten zugleich denselben Stand; eine abgehakte Aufgabe bleibt es', () => {
    const devices = openDevices(2, prepare)
    const [first, second] = devices
    mergePeople(first, 'a', 'b', { name: 'first' })
    mergePeople(second, 'a', 'b', { name: 'first' })
    exchange(devices)
    exchange(devices)
    expect(snapshot(first)).toEqual(snapshot(second))
    expect(listParticipants(first)).toHaveLength(3)
    expect(listTasks(first)).toHaveLength(1)
    expect(listPortraits(first, ['a'])).toHaveLength(1)
    saveTask(second, { ...listTasks(second)[0], doneAt: '2026-12-31T10:00:00.000Z' })
    undoMerge(first, 'b')
    exchange(devices)
    exchange(devices)
    for (const device of devices) {
      expectValid(device)
      expect(listTasks(device)).toMatchObject([{ personId: 'b', doneAt: '2026-12-31T10:00:00.000Z' }])
      expect(listParticipants(device)).toHaveLength(3)
    }
    expect(snapshot(first)).toEqual(snapshot(second))
    for (const device of devices) device.close()
  })
})
