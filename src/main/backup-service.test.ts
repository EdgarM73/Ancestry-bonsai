import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import type Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBackup, validateAndRestore } from './backup-service'
import { openDatabase } from './database'
import { createPerson } from './people-db'
import { currentSchemaVersion } from './schema'

const directories: string[] = []

function setup(): { path: string; archive: string; database: Database.Database } {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-backup-test-'))
  directories.push(directory)
  const path = join(directory, 'database.sqlite')
  const database = openDatabase(path)
  createPerson(database, { id: 'original', firstName: 'Erste', lastName: 'Person' })
  return { path, archive: join(directory, 'backup.abk'), database }
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('Sicherung und Wiederherstellung', () => {
  it('lehnt ein inkonsistentes Manifest vor Änderungen am Bestand ab', async () => {
    const { path, archive, database } = setup()
    try {
      await createBackup(database, archive)
      const zip = new AdmZip(archive)
      const manifest = JSON.parse(zip.readAsText('manifest.json'))
      manifest.personCount = 99
      zip.updateFile('manifest.json', Buffer.from(JSON.stringify(manifest)))
      zip.writeZip(archive)
      const close = vi.fn()
      const reopen = vi.fn()

      await expect(validateAndRestore(archive, path, close, reopen)).rejects.toThrow('Personenanzahl')
      expect(close).not.toHaveBeenCalled()
      expect(reopen).not.toHaveBeenCalled()
      expect(database.prepare('SELECT id FROM people').all()).toEqual([{ id: 'original' }])
    } finally {
      database.close()
    }
  })

  it('meldet eine Datei, die kein Archiv ist, verständlich', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-backup-test-'))
    try {
      const archivePath = join(directory, 'kaputt.abk')
      writeFileSync(archivePath, 'kein Archiv')
      let closed = false
      await expect(validateAndRestore(
        archivePath, join(directory, 'database.sqlite'),
        () => { closed = true },
        () => { throw new Error('unerwartet') }
      )).rejects.toThrow('kein lesbares Sicherungsarchiv')
      expect(closed).toBe(false)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('lehnt Sicherungen aus einer neueren Programmversion ab', async () => {
    const { path, archive, database } = setup()
    try {
      await createBackup(database, archive)
      const zip = new AdmZip(archive)
      const manifest = JSON.parse(zip.readAsText('manifest.json'))
      expect(manifest.databaseVersion).toBe(String(currentSchemaVersion))
      manifest.databaseVersion = String(currentSchemaVersion + 1)
      zip.updateFile('manifest.json', Buffer.from(JSON.stringify(manifest)))
      zip.writeZip(archive)
      await expect(validateAndRestore(archive, path, vi.fn(), vi.fn())).rejects.toThrow('nicht kompatibel')
    } finally {
      database.close()
    }
  })

  it('stellt den vorherigen Bestand wieder her, wenn das Öffnen des Restores scheitert', async () => {
    const setupResult = setup()
    let database = setupResult.database
    try {
      await createBackup(database, setupResult.archive)
      createPerson(database, { id: 'new', firstName: 'Neue', lastName: 'Person' })
      let attempts = 0
      await expect(validateAndRestore(
        setupResult.archive,
        setupResult.path,
        () => database.close(),
        () => {
          attempts++
          if (attempts === 1) throw new Error('Öffnen fehlgeschlagen')
          database = openDatabase(setupResult.path)
          return database
        }
      )).rejects.toThrow('Öffnen fehlgeschlagen')
      expect(database.prepare('SELECT id FROM people ORDER BY id').all())
        .toEqual([{ id: 'new' }, { id: 'original' }])
    } finally {
      if (database.open) database.close()
    }
  })
})
