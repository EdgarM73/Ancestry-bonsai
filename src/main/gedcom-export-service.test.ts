import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parsePeople } from '../shared/gedcom'
import { openDatabase } from './database'
import { exportGedcomFile } from './gedcom-export-service'
import { createPerson, importPeople, listPeople, softDeletePerson } from './people-db'

const directories: string[] = []

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('GEDCOM-Exportdatei', () => {
  it('ersetzt eine vorhandene Datei und übernimmt nur aktive Personen', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-export-test-'))
    directories.push(directory)
    const filePath = join(directory, 'export.ged')
    writeFileSync(filePath, 'alt')
    const database = openDatabase(':memory:')
    createPerson(database, { id: 'a', firstName: 'Anna', lastName: 'Test', private: true })
    createPerson(database, { id: 'b', firstName: 'Bert', lastName: 'Test' })
    createPerson(database, { id: 'c', firstName: 'Carl', lastName: 'Test' })
    softDeletePerson(database, 'c')

    const report = await exportGedcomFile(database, filePath, { version: '7.0', privatePeople: 'exclude' })
    expect(report).toEqual({ filePath, people: 1, families: 0, protectedPeople: 1, losses: [] })
    expect(parsePeople(readFileSync(filePath, 'utf8')).map((person) => person.firstName)).toEqual(['Bert'])
    expect(readdirSync(directory)).toEqual(['export.ged'])
    database.close()
  })

  it('bewahrt die Kennzeichnung als privat beim erneuten Import', () => {
    const database = openDatabase(':memory:')
    importPeople(database, [{ id: 'a', firstName: 'Anna', lastName: 'Test', private: true }])
    expect(listPeople(database)[0].private).toBe(true)
    database.close()
  })
})
