import type Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Relationship } from '../shared/types'
import { openDatabase } from './database'
import { restoreRecord } from './deleted-records'
import { deleteMedia, findMedia, linkMedia, listMedia, saveMedia, saveMediaFolder, unlinkMedia } from './media-db'
import { readMetadata, saveMetadata } from './metadata'
import {
  addRelationship, createPerson, listPeople, listRelationships, removeRelationship, restorePerson, searchPeople,
  softDeletePerson, updatePerson, updateRelationship
} from './people-db'
import { renamePlaces } from './places-db'
import { deletePortrait, listPortraits, savePortrait } from './portraits-db'
import {
  deleteParticipant, deleteRepository, deleteTask, listParticipants, listPlaceDetails, listRepositories, listTasks, saveParticipant,
  savePlaceDetails, saveRepository, saveTask
} from './research-db'
import { deleteCitation, deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'

const attacks = [
  "'; DROP TABLE people; --",
  "x' OR '1'='1",
  '"; DELETE FROM relationships; --',
  "') UNION SELECT value FROM metadata --",
  "Robert'); UPDATE people SET last_name = 'gehackt'; --"
]

let database: Database.Database
let schema: unknown[]
const readSchema = (): unknown[] => database.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all()

beforeEach(() => {
  database = openDatabase(':memory:')
  schema = readSchema()
  createPerson(database, { id: 'a', firstName: 'Anna', lastName: 'Test' })
  createPerson(database, { id: 'b', firstName: 'Bert', lastName: 'Test' })
})

afterEach(() => {
  expect(readSchema()).toEqual(schema)
  expect(listPeople(database).filter(({ id }) => ['a', 'b'].includes(id)).map(({ lastName }) => lastName))
    .toEqual(['Test', 'Test'])
  database.close()
})

describe.each(attacks)('SQL in Eingaben: %s', (text) => {
  it('bleibt in allen Angaben einer Person reiner Text', () => {
    const event = { date: text, place: text, description: text }
    const saved = createPerson(database, {
      id: text, firstName: text, lastName: text, birthDate: text, birthPlace: text, birthDescription: text, sex: text,
      notes: text, nickname: text, callName: text, nameType: text, death: event,
      names: [{ id: `${text}n`, firstName: text, lastName: text, type: text }],
      events: [{ id: `${text}e`, type: 'OCCU', value: text, ...event, notes: text }]
    })
    updatePerson(database, saved)
    const stored = listPeople(database).find(({ id }) => id === text)
    expect(stored).toMatchObject({
      firstName: text, lastName: text, birthDate: text, birthPlace: text, notes: text, nickname: text, callName: text,
      death: event, names: [{ firstName: text, lastName: text }], events: [{ value: text, ...event, notes: text }]
    })
    expect(listPeople(database)).toHaveLength(3)
    softDeletePerson(database, text)
    restorePerson(database, text)
    expect(listPeople(database)).toHaveLength(3)
  })

  it('findet in der Suche nichts anderes', () => {
    expect(searchPeople(database, text)).toEqual([])
  })

  it('trifft als Kennung keinen fremden Eintrag', () => {
    const source = saveSource(database, { id: '', title: 'Quelle' })
    const media = saveMedia(database, { id: '', title: 'Bild', file: 'a.jpg' })
    const partner: Relationship = { id: '', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active' }
    addRelationship(database, partner)
    for (const action of [
      () => softDeletePerson(database, text), () => restorePerson(database, text),
      () => updatePerson(database, { id: text, firstName: 'X', lastName: 'Y' }),
      () => removeRelationship(database, text), () => updateRelationship(database, { ...partner, id: text }),
      () => addRelationship(database, { ...partner, type: 'parent_child', toPersonId: text }),
      () => deleteSource(database, text), () => deleteCitation(database, text),
      () => saveCitation(database, { id: '', sourceId: text, personId: 'a', fact: 'general' }),
      () => saveCitation(database, { id: '', sourceId: source.id, personId: text, fact: 'general' }),
      () => saveCitation(database, { id: '', sourceId: source.id, personId: 'a', fact: 'event', detailId: text }),
      () => deleteMedia(database, text), () => findMedia(database, text), () => unlinkMedia(database, text),
      () => linkMedia(database, { mediaId: media.id, personId: text }),
      () => deleteParticipant(database, text), () => deleteRepository(database, text), () => deleteTask(database, text),
      () => deletePortrait(database, text), () => saveTask(database, { id: '', text: 'X', personId: text }),
      () => saveTask(database, { id: text, text: 'X' }), () => saveRepository(database, { id: text, name: 'X' }),
      () => saveParticipant(database, { id: '', personId: 'a', fact: 'birth', participantId: text, role: 'witness' }),
      () => saveParticipant(database, { id: '', personId: 'a', fact: text as 'birth', name: 'X', role: 'witness' }),
      () => linkMedia(database, { mediaId: media.id, sourceId: text }),
      () => linkMedia(database, { mediaId: media.id, personId: 'a', citationId: text }),
      () => savePortrait(database, { personId: 'a', mediaId: text, x: 0, y: 0, size: 1, url: text }),
      () => restoreRecord(database, 'event', text), () => restoreRecord(database, 'participant', text),
      () => restoreRecord(database, 'repository', text), () => restoreRecord(database, 'task', text),
      () => restoreRecord(database, 'source', text), () => restoreRecord(database, 'media', text),
      () => restoreRecord(database, 'citation', text), () => restoreRecord(database, text as 'source', source.id)
    ]) expect(action).toThrow()
    expect(renamePlaces(database, [{ kind: 'birth', id: text, from: text, to: text + text }])).toEqual([])
    expect(() => renamePlaces(database, [{ kind: text as 'birth', id: 'a', from: '', to: text }])).toThrow('ungültig')
    expect(listRelationships(database)).toHaveLength(1)
    expect(listSourceRecords(database).sources).toHaveLength(1)
    expect(listMedia(database).media).toHaveLength(1)
    expect(listPortraits(database, [text])).toEqual([])
  })

  it('bleibt in Beteiligten, Archiven, Orten und Aufgaben reiner Text', () => {
    saveParticipant(database, { id: '', personId: 'a', fact: 'birth', name: text, role: 'other', roleText: text, notes: text })
    const archive = saveRepository(database, { id: '', name: text, address: text, url: text, notes: text })
    saveSource(database, { id: '', title: 'Quelle', repositoryId: archive.id, callNumber: text })
    savePlaceDetails(database, { name: text, parent: `${text}!`, notes: text, otherNames: [{ name: text, period: text }] })
    saveTask(database, { id: '', text, description: text })
    expect(listParticipants(database)).toMatchObject([{ name: text, roleText: text, notes: text }])
    expect(listRepositories(database)).toMatchObject([{ name: text, address: text, url: text, notes: text }])
    expect(listSourceRecords(database).sources).toMatchObject([{ repositoryId: archive.id, callNumber: text }])
    expect(listPlaceDetails(database)).toEqual([{ name: text, parent: `${text}!`, notes: text, otherNames: [{ name: text, period: text }] }])
    expect(listTasks(database)).toMatchObject([{ text, description: text }])
  })

  it('bleibt in Quellen, Belegen, Medien, Beziehungen und Einstellungen reiner Text', () => {
    const source = saveSource(database, {
      id: '', title: text, author: text, publication: text, abbreviation: text, text, notes: text
    })
    saveCitation(database, { id: '', sourceId: source.id, personId: 'a', fact: 'birth', page: text, date: text, text, notes: text })
    const media = saveMedia(database, { id: '', title: text, file: text, notes: text })
    linkMedia(database, { mediaId: media.id, personId: 'a' })
    addRelationship(database, {
      id: '', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active', marriage: { place: text }, notes: text
    })
    saveMediaFolder(database, text)
    saveMetadata(database, 'backup_folder', text)
    expect(listSourceRecords(database)).toMatchObject({
      sources: [{ title: text, author: text, text, notes: text }], citations: [{ page: text, date: text, text, notes: text }]
    })
    expect(listMedia(database)).toMatchObject({ media: [{ title: text, file: text, notes: text }], folder: text })
    expect(listRelationships(database)).toMatchObject([{ marriage: { place: text }, notes: text }])
    expect(readMetadata(database, 'backup_folder')).toBe(text)
  })
})
