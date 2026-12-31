import type Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { listPlaces, type PlaceChange } from '../shared/places'
import { openDatabase } from './database'
import { createGedcomExport } from './gedcom-export'
import { addRelationship, createPerson, listPeople, listRelationships, softDeletePerson, updatePerson } from './people-db'
import { renamePlaces } from './places-db'
import { listConflicts } from './sync-db'
import { exchange, openDevices } from './sync-test-devices'

function fill(database: Database.Database): void {
  const place = 'Ulm a. d. Donau'
  createPerson(database, {
    id: 'a', firstName: 'Anna', lastName: 'Test', birthDate: '1850', birthPlace: `${place} `, birthPlaceAccuracy: 'uncertain',
    death: { date: '1920', place, description: 'Fieber' }, events: [{ id: 'e', type: 'OCCU', value: 'Weberin', place, notes: 'Notiz' }]
  })
  createPerson(database, { id: 'b', firstName: 'Bert', lastName: 'Test', birthPlace: 'Ulm' })
  addRelationship(database, {
    id: 'p', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'ended', marriage: { date: '1875', place }, divorce: { place },
    events: [{ id: 'v', type: 'ENGA', place }]
  })
}
function open(): Database.Database {
  const database = openDatabase(':memory:')
  fill(database)
  return database
}
const read = (database: Database.Database) => ({ people: listPeople(database), relationships: listRelationships(database) })
const placesOf = (database: Database.Database) => listPlaces(listPeople(database), listRelationships(database))
const changesTo = (database: Database.Database, to: string): PlaceChange[] =>
  placesOf(database).filter(({ name }) => name === 'Ulm a. d. Donau')
    .flatMap(({ entries }) => entries.map(({ kind, id, place }) => ({ kind, id, from: place, to })))
const back = (changes: PlaceChange[]): PlaceChange[] => changes.map(({ from, to, ...entry }) => ({ ...entry, from: to, to: from }))

describe('Schreibweise eines Ortes ändern', () => {
  it('ändert alle Arten von Ereignissen und sonst nichts, auch wieder zurück', () => {
    const database = open()
    const before = read(database)
    const changes = changesTo(database, 'Ulm')
    expect(changes).toHaveLength(6)
    const applied = renamePlaces(database, changes)
    expect(applied).toEqual(changes)
    expect(placesOf(database).map(({ name, entries }) => [name, entries.length])).toEqual([['Ulm', 7]])
    expect(JSON.parse(JSON.stringify(read(database)).replaceAll(/Ulm a\. d\. Donau ?/g, 'Ulm')))
      .toEqual(JSON.parse(JSON.stringify(before).replaceAll(/Ulm a\. d\. Donau ?/g, 'Ulm')))
    expect(renamePlaces(database, back(applied))).toHaveLength(6)
    expect(read(database)).toEqual(before)
  })

  it('steht danach auch im Export', () => {
    const database = open()
    renamePlaces(database, changesTo(database, 'Ulm'))
    const { text } = createGedcomExport(database, { version: '7.0', privatePeople: 'include' }, true)
    expect(text.match(/PLAC .*/g)).toEqual(Array(7).fill('PLAC Ulm'))
  })

  it('lässt aus, was inzwischen anders lautet, entfernt wurde oder unbekannt ist', () => {
    const database = open()
    const changes = changesTo(database, 'Ulm')
    updatePerson(database, { ...listPeople(database).find(({ id }) => id === 'a')!, birthPlace: 'Köln' })
    database.exec("UPDATE people SET updated_at = 'früher'")
    const unknown: PlaceChange = { kind: 'event', id: 'gibt-es-nicht', from: 'Ulm a. d. Donau', to: 'Ulm' }
    expect(renamePlaces(database, [...changes, unknown]).map(({ kind }) => kind)).not.toContain('birth')
    expect(listPeople(database).find(({ id }) => id === 'a')?.birthPlace).toBe('Köln')
    expect(database.prepare("SELECT id FROM people WHERE updated_at <> 'früher'").pluck().all()).toEqual(['a'])
    softDeletePerson(database, 'b')
    expect(renamePlaces(database, [{ kind: 'birth', id: 'b', from: 'Ulm', to: 'Bonn' }])).toEqual([])
    expect(renamePlaces(database, [])).toEqual([])
  })

  it.each([
    [undefined], ['a'], [[null]], [[{ kind: 'birth', id: 'a', from: 'Ulm' }]], [[{ kind: 'notes', id: 'a', from: 'Ulm', to: 'Bonn' }]],
    [[{ kind: 'constructor', id: 'a', from: 'Ulm', to: 'Bonn' }]], [[{ kind: 'birth', id: 'b', from: 'Ulm', to: ' ' }]]
  ])('lehnt %j ab', (changes) => {
    const database = open()
    const before = read(database)
    expect(() => renamePlaces(database, changes as PlaceChange[])).toThrow('Die Änderung der Orte ist ungültig.')
    expect(read(database)).toEqual(before)
  })

  it('ändert bei einem Fehler nichts', () => {
    const database = open()
    const before = read(database)
    database.exec("CREATE TEMP TRIGGER stop BEFORE UPDATE ON relationships BEGIN SELECT RAISE(ABORT, 'voll'); END")
    expect(() => renamePlaces(database, changesTo(database, 'Ulm'))).toThrow('voll')
    expect(read(database)).toEqual(before)
  })

  it('kommt beim Abgleich mit anderen Änderungen aus und fragt nur beim selben Ereignis', () => {
    const devices = openDevices(2, fill)
    const [first, second] = devices
    renamePlaces(first, changesTo(first, 'Ulm'))
    updatePerson(second, { ...listPeople(second).find(({ id }) => id === 'a')!, firstName: 'Berta' })
    exchange(devices)
    for (const device of devices) {
      expect(placesOf(device).map(({ name }) => name)).toEqual(['Ulm'])
      expect(listPeople(device).find(({ id }) => id === 'a')?.firstName).toBe('Berta')
      expect(listConflicts(device)).toEqual([])
    }
    renamePlaces(first, [{ kind: 'birth', id: 'b', from: 'Ulm', to: 'Ulm, Württemberg' }])
    updatePerson(second, { ...listPeople(second).find(({ id }) => id === 'b')!, birthDate: '1849' })
    exchange(devices)
    for (const device of devices) expect(listConflicts(device)).toMatchObject([{ table: 'people', id: 'b', group: 'birth' }])
  })
})
