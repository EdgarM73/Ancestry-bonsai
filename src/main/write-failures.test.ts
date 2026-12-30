import type Database from 'better-sqlite3'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Person } from '../shared/types'
import { createBackup, validateAndRestore } from './backup-service'
import { openDatabase } from './database'
import { exportGedcomFile } from './gedcom-export-service'
import { createPerson, importGedcomRecords, listPeople } from './people-db'

/** Der nächste Schreibvorgang bricht nach der Hälfte ab, wie bei einem vollen Datenträger. */
const disk = vi.hoisted(() => ({ full: false }))
vi.mock('node:fs/promises', async (original) => {
  const actual = await original<typeof import('node:fs/promises')>()
  const noSpace = (): Error => Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
  return {
    ...actual,
    writeFile: async (path: string, data: string | Buffer, options?: object) => {
      if (!disk.full) return actual.writeFile(path, data, options)
      await actual.writeFile(path, data.slice(0, data.length / 2), options)
      throw noSpace()
    },
    copyFile: async (from: string, to: string, mode?: number) => {
      if (disk.full) throw noSpace()
      return actual.copyFile(from, to, mode)
    }
  }
})

const directories: string[] = []
const opened: Database.Database[] = []

function open(path: string): Database.Database {
  const database = openDatabase(path)
  opened.push(database)
  return database
}

function setup(): { directory: string; path: string; database: Database.Database } {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-failure-test-'))
  directories.push(directory)
  const path = join(directory, 'ancestry-bonsai.sqlite')
  const database = open(path)
  createPerson(database, { id: 'alt', firstName: 'Vorhanden', lastName: 'Test' })
  return { directory, path, database }
}

afterEach(() => {
  disk.full = false
  for (const database of opened.splice(0)) if (database.open) database.close()
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const manyPeople = Array.from({ length: 3000 }, (_, index): Person =>
  ({ id: `neu${index}`, firstName: `Person ${index}`, lastName: 'Import', notes: 'x'.repeat(500) }))
const importSource = {
  fileName: 'gross.ged', version: '7.0', bytes: Buffer.from('synthetisch'),
  mapping: manyPeople.map(({ id }) => ({ sourceId: `@${id}@`, personId: id }))
}

describe('Speichermangel', () => {
  it('nimmt einen Import vollständig zurück, wenn die Datenbank nicht mehr wachsen kann', () => {
    const { path, database } = setup()
    const pages = database.pragma('page_count', { simple: true }) as number
    database.pragma(`max_page_count = ${pages + 50}`)
    expect(() => importGedcomRecords(database, manyPeople, [], importSource)).toThrow(/full/)
    expect(listPeople(database).map(({ id }) => id)).toEqual(['alt'])
    database.close()

    const reopened = open(path)
    expect(reopened.pragma('integrity_check', { simple: true })).toBe('ok')
    expect(listPeople(reopened).map(({ id }) => id)).toEqual(['alt'])
    expect(importGedcomRecords(reopened, manyPeople, [], importSource).importedPeople).toBe(3000)
  })

  it('lässt beim Sichern die vorherige Sicherung unberührt', async () => {
    const { directory, database } = setup()
    const archive = join(directory, 'sicherung.abk')
    writeFileSync(archive, 'vorherige Sicherung')
    disk.full = true
    await expect(createBackup(database, archive)).rejects.toThrow('ENOSPC')
    expect(readFileSync(archive, 'utf8')).toBe('vorherige Sicherung')
    expect(readdirSync(directory).filter((name) => name.endsWith('.tmp'))).toEqual([])
  })

  it('lässt beim Export die vorherige Datei unberührt', async () => {
    const { directory, database } = setup()
    const filePath = join(directory, 'export.ged')
    writeFileSync(filePath, 'vorheriger Export')
    disk.full = true
    await expect(exportGedcomFile(database, filePath, { version: '7.0', privatePeople: 'exclude' })).rejects.toThrow('ENOSPC')
    expect(readFileSync(filePath, 'utf8')).toBe('vorheriger Export')
    expect(readdirSync(directory).filter((name) => name.endsWith('.tmp'))).toEqual([])
  })

  it('lässt beim Wiederherstellen den Bestand geöffnet und unverändert', async () => {
    const { directory, path, database } = setup()
    const archive = join(directory, 'sicherung.abk')
    await createBackup(database, archive)
    createPerson(database, { id: 'neu', firstName: 'Neu', lastName: 'Test' })
    const close = vi.fn()
    disk.full = true
    await expect(validateAndRestore(archive, path, close, vi.fn())).rejects.toThrow('ENOSPC')
    expect(close).not.toHaveBeenCalled()
    expect(listPeople(database)).toHaveLength(2)
    expect(readdirSync(directory).filter((name) => /restore|rollback/.test(name))).toEqual([])
  })
})

describe('Abbruch während des Schreibens', () => {
  /** Kopiert die Dateien im laufenden Betrieb; das entspricht dem Stand auf dem Datenträger nach einem Absturz. */
  function crashCopy(path: string, directory: string): string {
    const copy = join(directory, 'nach-absturz.sqlite')
    for (const suffix of ['', '-wal']) if (existsSync(path + suffix)) copyFileSync(path + suffix, copy + suffix)
    return copy
  }

  // Kopiert eine offene Datei mitten im Befehl; für den Browser prüft das ein Abbruch des ganzen Programms.
  it.skipIf(process.env['SQLITE_WASM'])('verwirft einen angefangenen Import nach dem Neustart', () => {
    const { directory, path, database } = setup()
    // Mit kleinem Zwischenspeicher stehen schon vor dem Abschluss Daten auf dem Datenträger.
    database.pragma('cache_size = 10')
    let copy = ''
    database.function('absturz', () => {
      copy = crashCopy(path, directory)
      throw new Error('Absturz')
    })
    database.exec(`CREATE TEMP TRIGGER absturz AFTER INSERT ON people WHEN NEW.id = 'neu2999' BEGIN SELECT absturz(); END`)
    expect(() => importGedcomRecords(database, manyPeople, [], importSource)).toThrow('Absturz')
    expect(readFileSync(`${copy}-wal`).includes('Person 100')).toBe(true)

    const restarted = open(copy)
    expect(restarted.pragma('integrity_check', { simple: true })).toBe('ok')
    expect(listPeople(restarted).map(({ id }) => id)).toEqual(['alt'])
  })

  it('behält nach dem Neustart jede abgeschlossene Änderung', () => {
    const { directory, path, database } = setup()
    importGedcomRecords(database, manyPeople, [], importSource)
    const restarted = open(crashCopy(path, directory))
    expect(restarted.pragma('integrity_check', { simple: true })).toBe('ok')
    expect(listPeople(restarted)).toHaveLength(3001)
  })
})
