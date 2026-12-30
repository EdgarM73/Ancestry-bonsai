import type { Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import type Database from 'better-sqlite3'
import {
  assertChecksum, assertManifest, assertRestorable, databaseEntryName, describeSnapshot, manifestEntryName, type BackupManifest
} from '../main/backup-format'
import { applyMigrations, pendingMigrations } from '../main/migrate'
import { openBytes, type WasmDatabase } from './sqlite'
import { readZip, writeZip } from './zip'

const maxDatabaseBytes = 1024 * 1024 * 1024

/** „src/main“ kennt nur die Typen von better-sqlite3; die Nachbildung hat dieselben Funktionen, soweit benutzt. */
export const asMain = (database: WasmDatabase): Database.Database => database as unknown as Database.Database

export async function packBackup(sqlite3: Sqlite3Static, database: WasmDatabase): Promise<{ archive: Uint8Array; manifest: BackupManifest }> {
  // Beschrieben wird die Kopie: Während des Packens darf am Stammbaum weitergearbeitet werden.
  const content = database.serialize()
  const snapshot = openBytes(sqlite3, content)
  let manifest: BackupManifest
  try {
    manifest = describeSnapshot(asMain(snapshot), content)
  } finally {
    snapshot.close()
  }
  const archive = await writeZip({
    [databaseEntryName]: content, [manifestEntryName]: new TextEncoder().encode(JSON.stringify(manifest, null, 2))
  })
  return { archive, manifest }
}

/** Prüft ein Archiv vollständig und liefert seinen Bestand auf dem aktuellen Stand, ohne den bisherigen zu berühren. */
export async function unpackBackup(
  sqlite3: Sqlite3Static, archive: Uint8Array
): Promise<{ staged: WasmDatabase; people: number; createdAt: string }> {
  const entries = readZip(archive, maxDatabaseBytes)
  const [manifestEntry, databaseEntry] = [entries.get(manifestEntryName), entries.get(databaseEntryName)]
  if (!manifestEntry || !databaseEntry) throw new Error('Das Sicherungsarchiv ist unvollständig.')
  const manifest: unknown = JSON.parse(new TextDecoder().decode(await manifestEntry()))
  assertManifest(manifest)
  const content = await databaseEntry()
  assertChecksum(manifest, content)
  const staged = openBytes(sqlite3, content)
  try {
    const people = assertRestorable(asMain(staged), manifest)
    applyMigrations(asMain(staged), pendingMigrations(asMain(staged)))
    return { staged, people, createdAt: manifest.createdAt }
  } catch (error) {
    staged.close()
    throw error
  }
}
