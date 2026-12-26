import { mkdtempSync, rmSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { createBackup, validateAndRestore } from '../main/backup-service'
import { openDatabase } from '../main/database'
import { localGedcomFiles, readLocalGedcom } from '../local-gedcom'
import { inspectGedcom, parsePeople, parseRelationships } from './gedcom'
import {
  createPerson,
  importPeople,
  importRelationships,
  createRelationship,
  listPeople,
  listRelationships,
  removeRelationship,
  restorePerson,
  searchPeople,
  softDeletePerson,
  updatePerson
} from '../main/people-db'

const directories: string[] = []

function temporaryDirectory(prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix))
  directories.push(directory)
  return directory
}

// Die Datenbanken können echte Personendaten enthalten und dürfen auch nach Fehlern nicht liegen bleiben.
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('Person service', () => {
  it('creates, searches, updates, soft-deletes and restores a person', () => {
    const directory = temporaryDirectory('ancestry-bonsai-person-')
    const databasePath = join(directory, 'person.sqlite')
    const database = openDatabase(databasePath)

    const person = createPerson(database, {
      id: '',
      firstName: 'Ada',
      lastName: 'Lovelace',
      birthPlace: 'London',
      private: true
    })
    expect(person.id).toBeTruthy()
    expect(searchPeople(database, 'Ada')).toHaveLength(1)

    database.exec(`
      CREATE TRIGGER reject_name_update BEFORE UPDATE OF given_name ON person_names
      BEGIN SELECT RAISE(ABORT, 'name update failed'); END;
    `)
    expect(() => updatePerson(database, { ...person, firstName: 'Augusta' })).toThrow('name update failed')
    expect(listPeople(database)[0].firstName).toBe('Ada')
    database.exec('DROP TRIGGER reject_name_update')

    updatePerson(database, { ...person, lastName: '' })
    expect(listPeople(database)[0]).toMatchObject({ firstName: 'Ada', lastName: '' })
    expect(() => updatePerson(database, { ...person, firstName: ' ', lastName: '' })).toThrow('mindestens einen')
    expect(() => createPerson(database, { id: '', firstName: '', lastName: '' })).toThrow('mindestens einen')

    updatePerson(database, { ...person, firstName: 'Augusta Ada', birthDate: '1815' })
    expect(searchPeople(database, '1815')).toHaveLength(1)

    database.prepare(`
      INSERT INTO person_names (id, person_id, name_type, deleted_at)
      VALUES ('old-name', ?, 'other', '2000-01-01')
    `).run(person.id)
    softDeletePerson(database, person.id)
    expect(listPeople(database)).toHaveLength(0)

    restorePerson(database, person.id)
    expect(listPeople(database)).toHaveLength(1)
    expect(database.prepare("SELECT deleted_at FROM person_names WHERE id = 'old-name'").get())
      .toEqual({ deleted_at: '2000-01-01' })
    database.close()
    unlinkSync(databasePath)
  })
})

describe('Relationship service', () => {
  it('creates unique parent-child links and rejects cycles', () => {
    const directory = temporaryDirectory('ancestry-bonsai-rel-')
    const databasePath = join(directory, 'relationship.sqlite')
    const database = openDatabase(databasePath)

    const parent = createPerson(database, { id: '', firstName: 'Ada', lastName: 'Parent' })
    const child = createPerson(database, { id: '', firstName: 'Grace', lastName: 'Child' })
    const relation = createRelationship(database, {
      id: '',
      type: 'parent_child',
      fromPersonId: parent.id,
      toPersonId: child.id,
      status: 'active'
    })
    expect(listRelationships(database)).toHaveLength(1)
    softDeletePerson(database, child.id)
    expect(listRelationships(database)).toHaveLength(0)
    restorePerson(database, child.id)
    expect(listRelationships(database)).toHaveLength(1)
    expect(() => createRelationship(database, {
      id: '',
      type: 'parent_child',
      fromPersonId: parent.id,
      toPersonId: child.id,
      status: 'active'
    })).toThrow('bereits vorhanden')
    expect(() => createRelationship(database, {
      id: '',
      type: 'parent_child',
      fromPersonId: child.id,
      toPersonId: parent.id,
      status: 'active'
    })).toThrow('Vorfahr-/Nachfahrenkreis')

    removeRelationship(database, relation.id)
    expect(listRelationships(database)).toHaveLength(0)
    database.close()
    unlinkSync(databasePath)
  })
})

describe('Backup service', () => {
  it('creates and restores a verified backup archive', async () => {
    const directory = temporaryDirectory('ancestry-bonsai-backup-')
    const databasePath = join(directory, 'ancestry.sqlite')
    const archivePath = join(directory, 'backup.abk')
    let database = openDatabase(databasePath)
    createPerson(database, { id: '', firstName: 'Backup', lastName: 'Person' })

    const report = await createBackup(database, archivePath)
    expect(report.people).toBe(1)
    expect(report.sha256).toMatch(/^[a-f0-9]{64}$/)

    const restored = await validateAndRestore(
      archivePath,
      databasePath,
      () => database.close(),
      () => {
        database = openDatabase(databasePath)
        return database
      }
    )
    expect(restored.people).toBe(1)
    expect(listPeople(database)).toHaveLength(1)

    database.close()
    unlinkSync(databasePath)
    unlinkSync(archivePath)
  })
})

describe.skipIf(localGedcomFiles.length === 0)('GEDCOM imports', () => {
  it.each(localGedcomFiles)('recognizes %s', (fileName) => {
    const summary = inspectGedcom(readLocalGedcom(fileName).toString('utf8'))
    expect(summary).toMatchObject({ people: 233, families: 79 })
    expect(['7.0', '5.5.1']).toContain(summary.version)
  })

  it.each(localGedcomFiles)('extracts people and relationships from %s', (fileName) => {
    const text = readLocalGedcom(fileName).toString('utf8')
    const people = parsePeople(text)
    expect(people).toHaveLength(233)
    expect(people[0].id).toBe('@I0000@')
    expect(parseRelationships(text).length).toBeGreaterThan(0)
  })

  it.each(localGedcomFiles)('imports 233 people from %s into SQLite and restores them after reopening', (fileName) => {
    const databasePath = join(temporaryDirectory('ancestry-bonsai-'), 'ancestry.sqlite')
    const database = openDatabase(databasePath)
    const text = readLocalGedcom(fileName).toString('utf8')
    expect(importPeople(database, parsePeople(text))).toEqual({ importedPeople: 233, replacedPeople: 0 })
    const relationshipCount = importRelationships(database, parseRelationships(text))
    expect(listPeople(database)).toHaveLength(233)
    expect(relationshipCount).toBeGreaterThan(0)
    database.close()

    const reopened = new Database(databasePath, { readonly: true })
    expect(listPeople(reopened)).toHaveLength(233)
    reopened.close()
  })
})
