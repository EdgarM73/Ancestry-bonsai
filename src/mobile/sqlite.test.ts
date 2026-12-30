import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import BetterSqlite3 from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { asMain } from './backup'
import { copyDatabase, openBytes } from './sqlite'

const sqlite3 = await sqlite3InitModule()
let real: BetterSqlite3.Database
let mobile: BetterSqlite3.Database

beforeEach(() => {
  real = new BetterSqlite3(':memory:')
  mobile = asMain(openBytes(sqlite3, undefined))
  for (const database of [real, mobile]) {
    database.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT UNIQUE, amount REAL, data BLOB, raw)')
    database.exec('CREATE TABLE child (t_id INTEGER REFERENCES t(id))')
  }
})
afterEach(() => {
  real.close()
  mobile.close()
})

/** Ergebnis oder Fehler samt Art und Kennung. */
function outcome(database: BetterSqlite3.Database, action: (database: BetterSqlite3.Database) => unknown): unknown {
  try {
    return { result: action(database) }
  } catch (error) {
    const { name, message, code } = error as Error & { code?: string }
    return { name, message, code }
  }
}

const cases: Record<string, (database: BetterSqlite3.Database) => unknown> = {
  'Werte aller Arten': (db) => {
    db.prepare('INSERT INTO t (name, amount, data, raw) VALUES (?, ?, ?, ?)').run('Zoë 🌳\0Ende', 1.5, Buffer.from([0, 1, 255]), 7)
    db.prepare('INSERT INTO t (name, amount, data, raw) VALUES (?, ?, ?, ?)').run('', undefined, Buffer.alloc(0), null)
    return db.prepare('SELECT *, typeof(raw) AS kind, typeof(data) AS dataKind FROM t').all()
  },
  'Zahl in einer Textspalte': (db) => {
    db.prepare('INSERT INTO t (name) VALUES (?)').run(1)
    return db.prepare('SELECT name FROM t').pluck().get()
  },
  'große Ganzzahl': (db) => db.prepare('SELECT ? AS value').get(9007199254740991n),
  'get, all, raw und pluck': (db) => {
    db.exec("INSERT INTO t (name) VALUES ('a'), ('b')")
    return [
      db.prepare('SELECT id, name FROM t WHERE name = ?').get('b'), db.prepare('SELECT id FROM t WHERE name = ?').get('c'),
      db.prepare('SELECT id, name FROM t').raw().all(), db.prepare('SELECT name FROM t').pluck().all(),
      [...db.prepare('SELECT name FROM t').iterate()]
    ]
  },
  'Zahl der Änderungen': (db) => [
    db.prepare("INSERT INTO t (name) VALUES ('a'), ('b')").run(), db.prepare('UPDATE t SET amount = 1').run().changes,
    db.prepare('DELETE FROM t WHERE id = 99').run().changes, db.prepare('CREATE TABLE neu (a)').run().changes
  ],
  'benannte Werte': (db) => db.prepare('SELECT @a AS a, :b AS b').get({ a: 1, b: 'x' }),
  'fehlender benannter Wert': (db) => db.prepare('SELECT @a').get({ b: 1 }),
  'zu wenige Werte': (db) => db.prepare('SELECT ?, ?').get(1),
  'zu viele Werte': (db) => db.prepare('SELECT ?').get(1, 2),
  'Wahrheitswert': (db) => db.prepare('SELECT ?').get(true),
  'Datum': (db) => db.prepare('SELECT ?').get(new Date(0)),
  'doppelter Eintrag': (db) => db.exec("INSERT INTO t (name) VALUES ('a'); INSERT INTO t (name) VALUES ('a')"),
  'fehlender Verweis': (db) => db.prepare('INSERT INTO child VALUES (99)').run(),
  'unbekannte Tabelle': (db) => db.prepare('SELECT * FROM fehlt'),
  'kein Befehl': (db) => db.prepare(' -- nur ein Kommentar'),
  'zwei Befehle': (db) => db.prepare('SELECT 1; SELECT 2'),
  'get auf einen schreibenden Befehl': (db) => db.prepare("INSERT INTO t (name) VALUES ('a')").get(),
  'Pragma': (db) => [db.pragma('foreign_keys', { simple: true }), db.pragma('foreign_key_check'), db.pragma('table_info(child)')],
  'Schreiben während des Lesens': (db) => {
    db.exec("INSERT INTO t (name) VALUES ('a'), ('b')")
    for (const _row of db.prepare('SELECT * FROM t').iterate()) db.prepare("UPDATE t SET name = 'c'").run()
  },
  'verworfene Transaktion': (db) => {
    const failed = outcome(db, () => db.transaction(() => {
      db.exec("INSERT INTO t (name) VALUES ('a')")
      throw new Error('Abbruch')
    })())
    return [failed, db.prepare('SELECT count(*) FROM t').pluck().get(), db.inTransaction]
  },
  'innerer Fehler nimmt nur das Innere zurück': (db) => {
    db.transaction(() => {
      db.exec("INSERT INTO t (name) VALUES ('außen')")
      outcome(db, () => db.transaction(() => {
        db.exec("INSERT INTO t (name) VALUES ('innen')")
        throw new Error('Abbruch')
      })())
    })()
    return db.prepare('SELECT name FROM t').pluck().all()
  },
  'asynchrone Transaktion': (db) => [outcome(db, () => db.transaction(async () => undefined)()), db.inTransaction],
  'Umlaute und Groß-/Kleinschreibung': (db) => db.prepare("SELECT 'Ä' LIKE 'ä' AS umlaut, 'A' LIKE 'a' AS latin, lower('Ä') AS lower").get(),
  'geschlossene Datenbank': (db) => {
    const other = db === real ? new BetterSqlite3(':memory:') : asMain(openBytes(sqlite3, undefined))
    other.close()
    return [other.open, outcome(other, () => other.prepare('SELECT 1'))]
  }
}

describe('SQLite als WebAssembly verhält sich wie better-sqlite3', () => {
  it.each(Object.entries(cases))('%s', (_name, action) => {
    expect(outcome(mobile, action)).toEqual(outcome(real, action))
  })

  it('räumt vorbereitete Befehle auf und bleibt dabei richtig', () => {
    for (let index = 0; index < 500; index++) expect(mobile.prepare(`SELECT ${index} + ?`).pluck().get(1)).toBe(index + 1)
  })

  it('tauscht Dateien in beide Richtungen aus und ersetzt einen Bestand ganz', () => {
    real.exec("INSERT INTO t (name) VALUES ('Desktop')")
    const fromDesktop = openBytes(sqlite3, real.serialize())
    expect(fromDesktop.prepare('SELECT name FROM t').pluck().all()).toEqual(['Desktop'])
    mobile.exec("INSERT INTO t (name) VALUES ('weg')")
    copyDatabase(fromDesktop, mobile as never)
    fromDesktop.close()
    mobile.exec("INSERT INTO t (name) VALUES ('Handy')")
    const back = new BetterSqlite3(mobile.serialize())
    expect(back.prepare('SELECT name FROM t ORDER BY id').pluck().all()).toEqual(['Desktop', 'Handy'])
    expect(back.pragma('integrity_check', { simple: true })).toBe('ok')
    back.close()
  })
})
