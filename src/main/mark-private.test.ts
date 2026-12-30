import type Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import type { Person } from '../shared/types'
import { openDatabase } from './database'
import { createPerson, listPeople, markPrivate, softDeletePerson, updatePerson } from './people-db'
import { listConflicts } from './sync-db'
import { exchange, openDevices } from './sync-test-devices'

function open(): Database.Database {
  const database = openDatabase(':memory:')
  for (const id of ['a', 'b', 'c']) {
    createPerson(database, {
      id, firstName: `Vorname ${id}`, lastName: 'Test', birthDate: '1960', notes: 'Notiz',
      names: [{ id: `name-${id}`, firstName: 'Anders', lastName: 'Früher' }], events: [{ id: `beruf-${id}`, type: 'OCCU', date: '1990' }]
    } as Person)
  }
  createPerson(database, { id: 'privat', firstName: 'Schon', lastName: 'Privat', private: true })
  return database
}
const privateIds = (database: Database.Database): string[] =>
  listPeople(database).filter((person) => person.private).map(({ id }) => id).sort()

describe('Mehrere Personen als privat kennzeichnen', () => {
  it('ändert nur die Kennzeichnung der genannten', () => {
    const database = open()
    const before = listPeople(database)
    expect(markPrivate(database, ['a', 'c'], true)).toEqual(['a', 'c'])
    expect(privateIds(database)).toEqual(['a', 'c', 'privat'])
    expect(listPeople(database)).toEqual(before.map((person) => ({ ...person, private: person.id !== 'b' })))
  })

  it('nennt nur, wen es wirklich geändert hat, und nimmt genau das zurück', () => {
    const database = open()
    softDeletePerson(database, 'b')
    const changed = markPrivate(database, ['a', 'a', 'b', 'privat', 'gibt-es-nicht'], true)
    expect(changed).toEqual(['a'])
    expect(markPrivate(database, changed, false)).toEqual(['a'])
    expect(privateIds(database)).toEqual(['privat'])
    expect(markPrivate(database, [], true)).toEqual([])
  })

  it('merkt sich den Zeitpunkt nur bei Geänderten', () => {
    const database = open()
    database.exec("UPDATE people SET updated_at = 'früher'")
    markPrivate(database, ['a', 'privat'], true)
    expect(database.prepare("SELECT id FROM people WHERE updated_at <> 'früher'").pluck().all()).toEqual(['a'])
  })

  it.each([[undefined], ['a'], [['a', 5]], [[null]]])('lehnt %j ab', (ids) => {
    const database = open()
    expect(() => markPrivate(database, ids as string[], true)).toThrow('Die Auswahl ist ungültig.')
    expect(privateIds(database)).toEqual(['privat'])
  })

  it('kennzeichnet bei einem Fehler niemanden', () => {
    const database = open()
    database.exec("CREATE TEMP TRIGGER stop BEFORE UPDATE ON people WHEN old.id = 'b' BEGIN SELECT RAISE(ABORT, 'voll'); END")
    expect(() => markPrivate(database, ['a', 'b'], true)).toThrow('voll')
    expect(privateIds(database)).toEqual(['privat'])
  })

  it('lässt beim Abgleich andere Änderungen an derselben Person bestehen', () => {
    const devices = openDevices(2, (database) => createPerson(database, { id: 'p', firstName: 'Anna', lastName: 'Test' }))
    const [first, second] = devices
    const [person] = listPeople(first)
    markPrivate(first, [person.id], true)
    updatePerson(second, { ...listPeople(second)[0], firstName: 'Berta' })
    exchange(devices)
    for (const device of devices) {
      expect(listPeople(device)).toMatchObject([{ firstName: 'Berta', private: true }])
      expect(listConflicts(device)).toEqual([])
    }
  })
})
