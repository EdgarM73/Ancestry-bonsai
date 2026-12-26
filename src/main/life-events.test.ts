import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openDatabase } from './database'
import {
  createPerson, createRelationship, listPeople, listRelationships, updatePerson, updateRelationship
} from './people-db'
import { migrations } from './schema'

const directories: string[] = []

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const gedcom = [
  '0 HEAD', '1 GEDC', '2 VERS 7.0',
  '0 @I1@ INDI', '1 NAME Anna /Eins/', '1 DEAT', '2 DATE 1970', '2 PLAC Ulm',
  '0 @I2@ INDI', '1 NAME Bert /Eins/', '1 DEAT',
  '0 @I3@ INDI', '1 NAME Carl /Eins/',
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 MARR', '2 DATE 1900', '1 DIV',
  '0 @F2@ FAM', '1 HUSB @I3@', '1 MARR',
  '0 TRLR'
].join('\n')

describe('Nachtrag aus früheren Importen', () => {
  it('ergänzt nur Lebensdaten und übersteht unlesbare Originaldateien', () => {
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-events-test-'))
    directories.push(directory)
    const path = join(directory, 'database.sqlite')
    // Stand von Schema 2, wie ihn die vorige Programmversion hinterlassen hat.
    const old = openDatabase(path, migrations.filter((migration) => migration.version <= 2))
    old.exec(`
      INSERT INTO people (id, first_name, last_name, birth_date, created_at, updated_at) VALUES
        ('a', 'Umbenannt', 'Eins', '1880', 'alt', 'alt'), ('b', 'Bert', 'Eins', NULL, 'alt', 'alt'),
        ('c', 'Carl', 'Eins', NULL, 'alt', 'alt');
      INSERT INTO relationships
        (id, relationship_type, from_person_id, to_person_id, status, created_at, updated_at)
        VALUES ('r', 'partner', 'a', 'b', 'unknown', 'alt', 'alt');
    `)
    const addSource = old.prepare("INSERT INTO gedcom_import_sources VALUES (?, 'x.ged', '7.0', ?, ?)")
    addSource.run('kaputt', Buffer.from('kein gedcom'), '2026-01-01')
    addSource.run('erster', Buffer.from(gedcom), '2026-01-02')
    addSource.run('zweiter', Buffer.from(gedcom.replace('1970', '1999').replace('1900', '1999')), '2026-01-03')
    const addMapping = old.prepare('INSERT INTO gedcom_person_mappings VALUES (?, ?, ?)')
    for (const source of ['erster', 'zweiter']) {
      addMapping.run(source, '@I1@', 'a')
      addMapping.run(source, '@I2@', 'b')
      addMapping.run(source, '@I3@', 'c')
    }
    old.close()

    const database = openDatabase(path)
    const people = new Map(listPeople(database).map((person) => [person.id, person]))
    expect(people.get('a')).toMatchObject({
      firstName: 'Umbenannt', birthDate: '1880', death: { date: '1970', place: 'Ulm' }
    })
    expect(people.get('b')?.death).toEqual({})
    expect(people.get('c')?.death).toBeUndefined()
    expect(listRelationships(database)).toEqual([{
      id: 'r', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'ended',
      marriage: { date: '1900' }, divorce: {}
    }])
    database.close()
  })
})

describe('Nachtrag von Notizen', () => {
  it('ergänzt Beschreibungen nur zum unveränderten Datum und überschreibt nichts', () => {
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-events-test-'))
    directories.push(directory)
    const path = join(directory, 'database.sqlite')
    const old = openDatabase(path, migrations.filter((migration) => migration.version <= 3))
    old.exec(`
      INSERT INTO people (id, first_name, last_name, birth_date, deceased, death_date, created_at, updated_at)
        VALUES ('a', 'Anna', 'Neu', '1900', 1, '1970', 'alt', 'alt'),
               ('b', 'Bert', 'Test', '1899-05-03', 0, NULL, 'alt', 'alt');
      INSERT INTO relationships (id, relationship_type, from_person_id, to_person_id, status,
        married, marriage_date, created_at, updated_at)
        VALUES ('r', 'partner', 'b', 'a', 'active', 1, '1920', 'alt', 'alt');
      INSERT INTO gedcom_import_sources VALUES ('q', 'x.ged', '7.0', CAST('${[
        '0 HEAD', '0 @I1@ INDI', '1 NAME Anna /Test/', '1 BIRT', '2 DATE 1900', '2 TYPE Platzhalter',
        '1 DEAT', '2 DATE 1970', '2 TYPE Herzversagen', '1 NOTE Eins', '2 CONT Zwei',
        '0 @I2@ INDI', '1 NAME Bert /Test/', '1 BIRT', '2 DATE 1900', '2 TYPE Platzhalter',
        '1 DEAT', '2 TYPE Unfall',
        '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 NOTE Paar', '1 MARR', '2 DATE 1920', '2 TYPE kirchlich', '0 TRLR'
      ].join('\n')}' AS BLOB), '2026-01-01');
      INSERT INTO gedcom_person_mappings VALUES ('q', '@I1@', 'a'), ('q', '@I2@', 'b');
    `)
    old.close()

    const database = openDatabase(path)
    const people = new Map(listPeople(database).map((person) => [person.id, person]))
    expect(people.get('a')).toMatchObject({
      lastName: 'Neu', birthDescription: 'Platzhalter', death: { date: '1970', description: 'Herzversagen' },
      notes: 'Eins\nZwei'
    })
    expect(people.get('b')?.birthDescription).toBeUndefined()
    expect(people.get('b')?.death).toBeUndefined()
    expect(listRelationships(database)[0]).toMatchObject({
      marriage: { date: '1920', description: 'kirchlich' }, notes: 'Paar'
    })
    updatePerson(database, { ...people.get('a')!, notes: ' geändert\nneu ' })
    updateRelationship(database, { ...listRelationships(database)[0], notes: undefined })
    expect(listPeople(database).find((person) => person.id === 'a')?.notes).toBe('geändert\nneu')
    expect(listRelationships(database)[0].notes).toBeUndefined()
    database.close()
  })
})

describe('Lebensdaten speichern', () => {
  it('bewahrt den Tod beim Umbenennen und entfernt ihn nur ausdrücklich', () => {
    const database = openDatabase(':memory:')
    createPerson(database, { id: 'a', firstName: 'Anna', lastName: 'Test', death: { date: ' 1970 ', place: '' } })
    const [anna] = listPeople(database)
    expect(anna.death).toEqual({ date: '1970' })
    updatePerson(database, { ...anna, firstName: 'Annette' })
    expect(listPeople(database)[0]).toMatchObject({ firstName: 'Annette', death: { date: '1970' } })
    updatePerson(database, { ...anna, death: undefined })
    expect(listPeople(database)[0].death).toBeUndefined()
    database.close()
  })

  it('ändert Status, Heirat und Scheidung nur bei Partnerschaften', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b', 'c']) createPerson(database, { id, firstName: id, lastName: 'Test' })
    const pair = createRelationship(database, {
      id: '', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active', marriage: { date: '1950' }
    })
    const child = createRelationship(database, {
      id: '', type: 'parent_child', fromPersonId: 'a', toPersonId: 'c', status: 'active', marriage: {}
    })
    const find = (id: string) => listRelationships(database).find((entry) => entry.id === id)
    expect(find(child.id)?.marriage).toBeUndefined()
    updateRelationship(database, { ...pair, status: 'ended', divorce: { place: 'Ulm' } })
    updateRelationship(database, { ...child, status: 'unknown', divorce: {} })
    expect(find(pair.id)).toMatchObject({ status: 'ended', marriage: { date: '1950' }, divorce: { place: 'Ulm' } })
    expect(find(child.id)).toMatchObject({ status: 'unknown', fromPersonId: 'a' })
    expect(find(child.id)?.divorce).toBeUndefined()
    expect(() => updateRelationship(database, { ...pair, id: 'fehlt' })).toThrow('nicht gefunden')
    database.close()
  })
})
