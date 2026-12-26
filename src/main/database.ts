import Database from 'better-sqlite3'
import { createMigrationBackup } from './backup-service'
import { hasTable, migrations as allMigrations, readSchemaVersion, type Migration } from './schema'

/**
 * Öffnet die Datenbank und bringt sie auf den aktuellen Stand. Enthält sie bereits Daten,
 * entsteht vorher eine Sicherung; scheitert diese, bleibt die Datenbank unverändert.
 */
export function openDatabase(path: string, migrations: Migration[] = allMigrations): Database.Database {
  const database = new Database(path)
  try {
    const version = readSchemaVersion(database)
    const latest = migrations[migrations.length - 1].version
    if (version > latest) {
      throw new Error(
        `Die Datenbank stammt aus einer neueren Programmversion (Schema ${version}, unterstützt bis ${latest}).`
      )
    }
    database.pragma('journal_mode = WAL')

    const pending = migrations.filter((migration) => migration.version > version)
    if (pending.length > 0) {
      if (hasTable(database, 'people')) createMigrationBackup(database, path, version)
      // Beim Umbau von Tabellen dürfen Verweise vorübergehend fehlen; in Transaktionen nicht umschaltbar.
      database.pragma('foreign_keys = OFF')
      database.transaction(() => {
        for (const migration of pending) migration.up(database)
        database.prepare("INSERT OR REPLACE INTO metadata (key, value) VALUES ('schema_version', ?)")
          .run(String(latest))
      })()
    }
    database.pragma('foreign_keys = ON')
    return database
  } catch (error) {
    database.close()
    throw error
  }
}
