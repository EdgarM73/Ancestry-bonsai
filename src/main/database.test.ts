import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { validateAndRestore } from './backup-service'
import { openDatabase } from './database'
import { createPerson, listPeople } from './people-db'
import { currentSchemaVersion, hasTable, migrations, readSchemaVersion, type Migration } from './schema'

const directories: string[] = []

function setup(): { directory: string; path: string } {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-schema-test-'))
  directories.push(directory)
  return { directory, path: join(directory, 'database.sqlite') }
}

/** Datenbank der ersten Programmversion: Schema "1", ohne spätere Tabellen und Spalten. */
function createLegacyDatabase(path: string): void {
  const database = new Database(path)
  database.pragma('journal_mode = WAL')
  database.exec(`
    CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO metadata VALUES ('schema_version', '1');
    CREATE TABLE people (
      id TEXT PRIMARY KEY, first_name TEXT NOT NULL, last_name TEXT NOT NULL,
      birth_date TEXT, birth_place TEXT, sex TEXT, deleted_at TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    INSERT INTO people VALUES ('alt', 'Alte', 'Person', '1900', 'Ulm', 'F', NULL, 'alt', 'alt');
  `)
  database.close()
}

const backups = (directory: string) => readdirSync(directory).filter((name) => name.endsWith('.abk'))

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('Datenbankschema', () => {
  it('nummeriert Migrationen lückenlos aufsteigend', () => {
    expect(migrations.map((migration) => migration.version)).toEqual(migrations.map((_, index) => index + 2))
  })

  it('legt eine neue Datenbank ohne Sicherung an und öffnet sie erneut unverändert', () => {
    const { directory, path } = setup()
    const database = openDatabase(path)
    expect(readSchemaVersion(database)).toBe(currentSchemaVersion)
    expect(database.pragma('foreign_keys', { simple: true })).toBe(1)
    createPerson(database, { id: 'neu', firstName: 'Neue', lastName: 'Person' })
    database.close()

    const reopened = openDatabase(path)
    expect(listPeople(reopened)).toHaveLength(1)
    reopened.close()
    expect(backups(directory)).toEqual([])
  })

  it('aktualisiert einen alten Bestand und legt vorher eine wiederherstellbare Sicherung an', async () => {
    const { directory, path } = setup()
    createLegacyDatabase(path)
    let database = openDatabase(path)
    expect(readSchemaVersion(database)).toBe(currentSchemaVersion)
    expect(hasTable(database, 'gedcom_person_mappings')).toBe(true)
    expect(listPeople(database)).toEqual([{
      id: 'alt', firstName: 'Alte', lastName: 'Person', birthDate: '1900', birthPlace: 'Ulm', sex: 'F', private: false
    }])
    expect(backups(directory)).toHaveLength(1)

    createPerson(database, { id: 'neu', firstName: 'Neue', lastName: 'Person' })
    await validateAndRestore(
      join(directory, backups(directory)[0]), path,
      () => database.close(),
      () => (database = openDatabase(path))
    )
    expect(listPeople(database).map((person) => person.id)).toEqual(['alt'])
    database.close()
  })

  it('macht eine fehlgeschlagene Migration vollständig rückgängig', () => {
    const { directory, path } = setup()
    openDatabase(path).close()
    const failing: Migration[] = [...migrations, {
      version: currentSchemaVersion + 1,
      up: (database) => {
        database.exec('CREATE TABLE halbfertig (id TEXT)')
        throw new Error('Migration fehlgeschlagen')
      }
    }]
    expect(() => openDatabase(path, failing)).toThrow('Migration fehlgeschlagen')
    expect(backups(directory)).toHaveLength(1)
    const database = openDatabase(path)
    expect(hasTable(database, 'halbfertig')).toBe(false)
    expect(readSchemaVersion(database)).toBe(currentSchemaVersion)
    database.close()
  })

  it('öffnet keine Datenbank aus einer neueren Programmversion', () => {
    const { path } = setup()
    const database = openDatabase(path)
    database.prepare("UPDATE metadata SET value = '999' WHERE key = 'schema_version'").run()
    database.close()
    expect(() => openDatabase(path)).toThrow('neueren Programmversion')
  })
})
