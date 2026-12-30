import Database from 'better-sqlite3'
import { createMigrationBackup } from './backup-service'
import { applyMigrations, pendingMigrations } from './migrate'
import { hasTable, migrations as allMigrations, readSchemaVersion, type Migration } from './schema'

/**
 * Öffnet die Datenbank und bringt sie auf den aktuellen Stand. Enthält sie bereits Daten,
 * entsteht vorher eine Sicherung; scheitert diese, bleibt die Datenbank unverändert.
 */
export function openDatabase(path: string, migrations: Migration[] = allMigrations): Database.Database {
  const database = new Database(path)
  try {
    const pending = pendingMigrations(database, migrations)
    database.pragma('journal_mode = WAL')
    if (pending.length > 0 && hasTable(database, 'people')) {
      createMigrationBackup(database, path, readSchemaVersion(database))
    }
    applyMigrations(database, pending)
    return database
  } catch (error) {
    database.close()
    throw error
  }
}
