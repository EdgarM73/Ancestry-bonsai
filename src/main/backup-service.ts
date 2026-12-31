import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import { copyFile, mkdtemp, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { constants, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import type { BackupReport } from '../shared/types'
import {
  assertChecksum, assertManifest, assertRestorable, databaseEntryName, describeSnapshot, manifestEntryName
} from './backup-format'
import { assertPictureList, pictureListName, type PictureList } from './media-backup'

/** Packt eine abgeschlossene Datenbankkopie mit Manifest und Prüfsumme in ein Archiv. */
function buildArchive(
  snapshotPath: string, pictures?: PictureList
): { archive: Buffer; people: number; createdAt: string; sha256: string } {
  const databaseBuffer = readFileSync(snapshotPath)
  const snapshot = new Database(snapshotPath, { readonly: true })
  try {
    const manifest = describeSnapshot(snapshot, databaseBuffer)
    const zip = new AdmZip()
    zip.addFile(databaseEntryName, databaseBuffer)
    zip.addFile(manifestEntryName, Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
    // Frühere Versionen lesen nur die beiden Einträge davor und übergehen diesen.
    if (pictures) zip.addFile(pictureListName, Buffer.from(JSON.stringify(pictures, null, 2), 'utf8'))
    return {
      archive: zip.toBuffer(), people: manifest.personCount, createdAt: manifest.createdAt, sha256: manifest.sha256
    }
  } finally {
    snapshot.close()
  }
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
  archivePath: string,
  pictures?: PictureList
): Promise<BackupReport> {
  // „mkdtemp“ legt den Ordner so an, dass ihn unter Linux und macOS kein anderer Benutzer lesen kann.
  const tempDir = await mkdtemp(join(tmpdir(), 'ancestry-bonsai-'))
  const databasePath = join(tempDir, 'ancestry-bonsai.sqlite')

  try {
    await database.backup(databasePath)
    const { archive, ...details } = buildArchive(databasePath, pictures)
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

function openArchive(archivePath: string): AdmZip {
  try {
    return new AdmZip(archivePath)
  } catch {
    throw new Error('Die Datei ist kein lesbares Sicherungsarchiv.')
  }
}

/** Welche Bilder neben der Sicherung liegen; fehlt bei Sicherungen ohne Bilder. Eine unbrauchbare Liste ist ein Fehler. */
export function readPictureList(archivePath: string): PictureList | undefined {
  const entry = openArchive(archivePath).getEntry(pictureListName)
  if (!entry) return undefined
  let list: unknown
  try {
    list = JSON.parse(entry.getData().toString('utf8'))
  } catch {
    // Dieselbe Meldung wie bei einem unbrauchbaren Inhalt.
  }
  assertPictureList(list)
  return list
}

export async function validateAndRestore(
  archivePath: string,
  targetDatabasePath: string,
  closeDatabase: () => void,
  reopenDatabase: () => Database.Database
): Promise<{ people: number; createdAt: string }> {
  const tempDir = await mkdtemp(join(tmpdir(), 'ancestry-bonsai-restore-'))

  try {
    const zip = openArchive(archivePath)
    const manifestEntry = zip.getEntry(manifestEntryName)
    const databaseEntry = zip.getEntry(databaseEntryName)
    if (!manifestEntry || !databaseEntry) {
      throw new Error('Das Sicherungsarchiv ist unvollständig.')
    }
    const manifest: unknown = JSON.parse(manifestEntry.getData().toString('utf8'))
    assertManifest(manifest)

    const restoredDatabasePath = join(tempDir, 'ancestry-bonsai.sqlite')
    const databaseBuffer = databaseEntry.getData()
    assertChecksum(manifest, databaseBuffer)
    await writeFile(restoredDatabasePath, databaseBuffer)

    const staged = new Database(restoredDatabasePath, { readonly: true })
    let personCount: number
    try {
      personCount = assertRestorable(staged, manifest)
    } finally {
      staged.close()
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
