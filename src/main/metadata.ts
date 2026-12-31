import type Database from 'better-sqlite3'

/** Einstellungen stehen in der Datenbank und wandern deshalb mit Sicherungen und der portablen Version mit. */
export type MetadataKey = 'media_folder' | 'backup_folder' | 'settings' | 'browser_transfer'

export function readMetadata(database: Database.Database, key: MetadataKey): string | undefined {
  return (database.prepare('SELECT value FROM metadata WHERE key = ?').get(key) as { value: string } | undefined)?.value
}

export function deleteMetadata(database: Database.Database, key: MetadataKey): void {
  database.prepare('DELETE FROM metadata WHERE key = ?').run(key)
}

export function saveMetadata(database: Database.Database, key: MetadataKey, value: string): void {
  database.prepare(`
    INSERT INTO metadata (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value)
}
