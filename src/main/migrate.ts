import type Database from 'better-sqlite3'
import { captureBackfill } from './sync-db'
import { migrations as allMigrations, readSchemaVersion, type Migration } from './schema'

/** Welche Umstellungen dieser Datenbank noch fehlen. */
export function pendingMigrations(database: Database.Database, migrations: Migration[] = allMigrations): Migration[] {
  const version = readSchemaVersion(database)
  const latest = migrations[migrations.length - 1].version
  if (version > latest) {
    throw new Error(
      `Die Datenbank stammt aus einer neueren Programmversion (Schema ${version}, unterstützt bis ${latest}).`
    )
  }
  return migrations.filter((migration) => migration.version > version)
}

/** Führt alle fehlenden Umstellungen zusammen oder gar nicht aus; eine Sicherung gibt es dann schon. */
export function applyMigrations(database: Database.Database, pending: Migration[]): void {
  if (pending.length > 0) {
    // Beim Umbau von Tabellen dürfen Verweise vorübergehend fehlen; in Transaktionen nicht umschaltbar.
    database.pragma('foreign_keys = OFF')
    database.transaction(() => {
      for (const migration of pending) migration.up(database)
      const backfills = pending.flatMap(({ backfill }) => backfill ?? [])
      // Erst jetzt hat die Datenbank den Aufbau, den der Abgleich kennt; auch bei einem Sprung über mehrere Schemas.
      if (backfills.length > 0) captureBackfill(database, () => { for (const backfill of backfills) backfill(database) })
      database.prepare("INSERT OR REPLACE INTO metadata (key, value) VALUES ('schema_version', ?)")
        .run(String(pending[pending.length - 1].version))
    })()
  }
  database.pragma('foreign_keys = ON')
}
