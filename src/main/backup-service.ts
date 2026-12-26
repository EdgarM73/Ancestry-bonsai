import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { constants, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { currentSchemaVersion, readSchemaVersion } from './schema'

export interface BackupReport {
  fileName: string
  people: number
  createdAt: string
  sha256: string
}

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex')
}

/** Packt eine abgeschlossene Datenbankkopie mit Manifest und Prüfsumme in ein Archiv. */
function buildArchive(snapshotPath: string): { archive: Buffer; people: number; createdAt: string; sha256: string } {
  const databaseBuffer = readFileSync(snapshotPath)
  const snapshot = new Database(snapshotPath, { readonly: true })
  let people: number
  let version: number
  try {
    people = (snapshot.prepare(
      'SELECT COUNT(*) AS count FROM people WHERE deleted_at IS NULL'
    ).get() as { count: number }).count
    version = readSchemaVersion(snapshot)
  } finally {
    snapshot.close()
  }
  const createdAt = new Date().toISOString()
  const checksum = sha256(databaseBuffer)
  const manifest = {
    application: 'Ancestry Bonsai',
    formatVersion: 1,
    databaseVersion: String(version),
    createdAt,
    sha256: checksum,
    personCount: people,
    fileName: 'ancestry-bonsai.sqlite'
  }
  const zip = new AdmZip()
  zip.addFile('ancestry-bonsai.sqlite', databaseBuffer)
  zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
  return { archive: zip.toBuffer(), people, createdAt, sha256: checksum }
}

/** Sichert den Stand vor einer Migration neben der Datenbank und liefert den Pfad des Archivs. */
export function createMigrationBackup(
  database: Database.Database, databasePath: string, version: number
): string {
  const tempDir = mkdtempSync(join(tmpdir(), 'ancestry-bonsai-migration-'))
  try {
    const snapshotPath = join(tempDir, 'ancestry-bonsai.sqlite')
    database.prepare('VACUUM INTO ?').run(snapshotPath)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const archivePath = join(dirname(databasePath), `vor-migration-schema-${version}-${timestamp}.abk`)
    writeFileSync(archivePath, buildArchive(snapshotPath).archive, { flag: 'wx' })
    return archivePath
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

export async function createBackup(
  database: Database.Database,
  archivePath: string
): Promise<BackupReport> {
  const tempDir = join(tmpdir(), `ancestry-bonsai-${randomUUID()}`)
  await mkdir(tempDir, { recursive: true })
  const databasePath = join(tempDir, 'ancestry-bonsai.sqlite')

  try {
    await database.backup(databasePath)
    const { archive, ...details } = buildArchive(databasePath)
    const temporaryArchive = join(dirname(archivePath), `.ancestry-backup-${randomUUID()}.tmp`)
    try {
      await writeFile(temporaryArchive, archive, { flag: 'wx' })
      await rename(temporaryArchive, archivePath)
    } finally {
      await rm(temporaryArchive, { force: true })
    }

    return { fileName: archivePath, ...details }
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

export async function validateAndRestore(
  archivePath: string,
  targetDatabasePath: string,
  closeDatabase: () => void,
  reopenDatabase: () => Database.Database
): Promise<{ people: number; createdAt: string }> {
  const tempDir = join(tmpdir(), `ancestry-bonsai-restore-${randomUUID()}`)
  await mkdir(tempDir, { recursive: true })

  try {
    let zip: AdmZip
    try {
      zip = new AdmZip(archivePath)
    } catch {
      throw new Error('Die Datei ist kein lesbares Sicherungsarchiv.')
    }
    const manifestEntry = zip.getEntry('manifest.json')
    const databaseEntry = zip.getEntry('ancestry-bonsai.sqlite')
    if (!manifestEntry || !databaseEntry) {
      throw new Error('Das Sicherungsarchiv ist unvollständig.')
    }
    const manifest = JSON.parse(manifestEntry.getData().toString('utf8')) as {
      application: string
      formatVersion: number
      databaseVersion: string
      createdAt: string
      sha256: string
      personCount: number
      fileName: string
    }
    if (
      manifest.application !== 'Ancestry Bonsai'
      || manifest.formatVersion !== 1
      || !/^[1-9]\d*$/.test(manifest.databaseVersion)
      || Number(manifest.databaseVersion) > currentSchemaVersion
      || manifest.fileName !== 'ancestry-bonsai.sqlite'
      || typeof manifest.createdAt !== 'string'
      || !Number.isSafeInteger(manifest.personCount)
      || manifest.personCount < 0
      || typeof manifest.sha256 !== 'string'
    ) {
      throw new Error('Das Sicherungsformat ist mit dieser Anwendungsversion nicht kompatibel.')
    }

    const restoredDatabasePath = join(tempDir, 'ancestry-bonsai.sqlite')
    const databaseBuffer = databaseEntry.getData()
    if (sha256(databaseBuffer) !== manifest.sha256) {
      throw new Error('Die Prüfsumme der Sicherung ist ungültig.')
    }
    await writeFile(restoredDatabasePath, databaseBuffer)

    const staged = new Database(restoredDatabasePath, { readonly: true })
    let personCount = 0
    try {
      if (staged.pragma('integrity_check', { simple: true }) !== 'ok') {
        throw new Error('Die gesicherte Datenbank ist beschädigt.')
      }
      if (readSchemaVersion(staged) > currentSchemaVersion) {
        throw new Error('Die Sicherung stammt aus einer neueren Programmversion.')
      }
      const row = staged.prepare(
        'SELECT COUNT(*) AS count FROM people WHERE deleted_at IS NULL'
      ).get() as { count: number }
      personCount = row.count
    } finally {
      staged.close()
    }
    if (personCount !== manifest.personCount) {
      throw new Error('Die Personenanzahl entspricht nicht dem Sicherungsmanifest.')
    }

    const stagedPath = join(dirname(targetDatabasePath), `.ancestry-restore-${randomUUID()}.sqlite`)
    const originalRollbackPath = `${targetDatabasePath}.rollback-${randomUUID()}`
    try {
      await copyFile(restoredDatabasePath, stagedPath, constants.COPYFILE_EXCL)
      closeDatabase()
      try {
        await rename(targetDatabasePath, originalRollbackPath)
      } catch (error) {
        try {
          reopenDatabase()
        } catch (reopenError) {
          throw new AggregateError([error, reopenError], 'Datenbank konnte nicht wieder geöffnet werden.')
        }
        throw error
      }
      try {
        await rename(stagedPath, targetDatabasePath)
        reopenDatabase()
      } catch (error) {
        try {
          await rm(targetDatabasePath, { force: true })
          await rename(originalRollbackPath, targetDatabasePath)
          reopenDatabase()
        } catch (rollbackError) {
          throw new AggregateError(
            [error, rollbackError],
            `Wiederherstellung fehlgeschlagen; Sicherung des vorherigen Bestands: ${originalRollbackPath}`
          )
        }
        throw error
      }
      await unlink(originalRollbackPath)
    } finally {
      await rm(stagedPath, { force: true })
    }
    return { people: personCount, createdAt: manifest.createdAt }
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}
