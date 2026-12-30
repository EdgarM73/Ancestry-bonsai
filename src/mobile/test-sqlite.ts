/** Ersetzt in den Tests better-sqlite3: SQLite als WebAssembly, dazu Laden und Speichern der Datei wie eine echte Datenbank. */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { openBytes, SqliteError, WasmDatabase } from './sqlite'

const sqlite3 = await sqlite3InitModule()

export default class Database {
  constructor(path: string, { readonly = false, fileMustExist = false } = {}) {
    if (path === ':memory:') return openBytes(sqlite3, undefined) as never
    if (!existsSync(dirname(path))) throw new TypeError('Cannot open database because the directory does not exist')
    if (!existsSync(path) && (readonly || fileMustExist)) throw new SqliteError('unable to open database file', 'SQLITE_CANTOPEN')
    let database: WasmDatabase
    const save = (): void => { if (!readonly) writeFileSync(path, database.serialize()) }
    database = openBytes(sqlite3, existsSync(path) ? readFileSync(path) : undefined, path, { onCommit: () => save() })
    if (!existsSync(path)) writeFileSync(path, '')
    if (readonly) database.pragma('query_only = ON')
    const prepare = database.prepare.bind(database)
    return Object.assign(database, {
      // Diesen Befehl braucht nur die Sicherung des Desktops; das WebAssembly käme an die Datei nicht heran.
      prepare: (sql: string) => sql === 'VACUUM INTO ?'
        ? { run: (target: string) => writeFileSync(target, database.serialize()) } : prepare(sql),
      backup: async (target: string) => writeFileSync(target, database.serialize())
    }) as never
  }
}
