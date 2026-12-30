import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { MatchFeature, PreparedUpload } from '../shared/person-match'

export interface MatchConfig {
  keyOrigin: string
  exchangeOrigin: string
  publicKey: string
  /** Prüfwert des Zugangs zum Austauschserver; zeigt, ob eine neue Einladung zum selben Konto gehört. */
  account: string
  /** Beide Einladungen, vom Betriebssystem geschützt; fehlt, wenn es das nicht kann. */
  access?: string
  uploadedAt?: string
  /** Der gespeicherte Stand ist noch nicht bestätigt; beim Austauschserver liegt vielleicht noch der vorige. */
  unsent?: boolean
}

/**
 * Was dieses Gerät über den Personenabgleich weiß. Eine eigene Datei, damit nichts davon mit Sicherungen oder dem
 * Geräteabgleich wandert. Sie enthält Klartext aus dem Stammbaum und ist so vertraulich wie dessen Datenbank.
 */
export class MatchStore {
  private readonly database: Database.Database

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true })
    this.database = new Database(path)
    try {
      this.database.pragma('foreign_keys = ON')
      // Gelöschtes soll auch in der Datei nicht lesbar bleiben.
      this.database.pragma('secure_delete = ON')
      this.database.exec(`
        CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS tokens (input TEXT PRIMARY KEY, token TEXT NOT NULL) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, person TEXT NOT NULL, tokens TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS features (
          entry TEXT NOT NULL REFERENCES entries (id) ON DELETE CASCADE, token TEXT NOT NULL, feature TEXT NOT NULL,
          PRIMARY KEY (entry, token)
        ) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS partners (number INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE);
        CREATE TABLE IF NOT EXISTS seen (key TEXT PRIMARY KEY);
      `)
    } catch (error) {
      this.database.close()
      throw error
    }
  }

  close(): void {
    this.database.close()
  }

  get config(): MatchConfig | undefined {
    const text = this.database.prepare("SELECT value FROM settings WHERE name = 'config'").pluck().get() as string | undefined
    return text === undefined ? undefined : JSON.parse(text)
  }

  set config(config: MatchConfig) {
    this.database.prepare("INSERT OR REPLACE INTO settings (name, value) VALUES ('config', ?)").run(JSON.stringify(config))
  }

  /** Übernimmt neue Einladungen. Kennzeichen gelten nur für ihren Schlüssel, Treffer nur für ihr Konto. */
  replaceConfig(config: MatchConfig): void {
    const before = this.config
    this.database.transaction(() => {
      if (before?.publicKey !== config.publicKey) this.database.exec('DELETE FROM entries; DELETE FROM tokens')
      if (before?.account !== config.account) this.database.exec('DELETE FROM partners; DELETE FROM seen')
      this.config = config
    })()
  }

  tokens(): Map<string, string> {
    return new Map((this.database.prepare('SELECT input, token FROM tokens').raw().all()) as Array<[string, string]>)
  }

  addTokens(tokens: Map<string, string>): void {
    const add = this.database.prepare('INSERT OR REPLACE INTO tokens (input, token) VALUES (?, ?)')
    this.database.transaction(() => {
      for (const [input, token] of tokens) add.run(input, token)
    })()
  }

  /** Vergisst Klartext, der in keinem Eintrag mehr vorkommt. */
  keepTokens(inputs: Set<string>): void {
    const remove = this.database.prepare('DELETE FROM tokens WHERE input = ?')
    this.database.transaction(() => {
      for (const input of this.tokens().keys()) if (!inputs.has(input)) remove.run(input)
    })()
  }

  /** Der zuletzt vorbereitete Stand. */
  upload(): PreparedUpload {
    const local: PreparedUpload['local'] = new Map()
    const entries = (this.database.prepare('SELECT id, person, tokens FROM entries ORDER BY id').all() as
      Array<{ id: string; person: string; tokens: string }>).map(({ id, person, tokens }) => {
      local.set(id, { personId: person, features: new Map() })
      return { id, tokens: tokens.split(' ') }
    })
    for (const { entry, token, feature } of this.database.prepare('SELECT entry, token, feature FROM features').all() as
      Array<{ entry: string; token: string; feature: string }>) {
      local.get(entry)!.features.set(token, JSON.parse(feature) as MatchFeature)
    }
    return { entries, local }
  }

  saveUpload({ entries, local }: PreparedUpload): void {
    const addEntry = this.database.prepare('INSERT INTO entries (id, person, tokens) VALUES (?, ?, ?)')
    const addFeature = this.database.prepare('INSERT INTO features (entry, token, feature) VALUES (?, ?, ?)')
    this.database.transaction(() => {
      this.database.exec('DELETE FROM entries')
      for (const { id, tokens } of entries) {
        const { personId, features } = local.get(id)!
        addEntry.run(id, personId, tokens.join(' '))
        for (const [token, feature] of features) addFeature.run(id, token, JSON.stringify(feature))
      }
    })()
  }

  uploadedPeople(): string[] {
    return this.database.prepare('SELECT person FROM entries').pluck().all() as string[]
  }

  /** Bleibt je Gegenüber gleich, damit sich Stammbäume unterscheiden lassen, ohne den Code zu zeigen. */
  partnerNumber(code: string): number {
    this.database.prepare('INSERT OR IGNORE INTO partners (code) VALUES (?)').run(code)
    return this.database.prepare('SELECT number FROM partners WHERE code = ?').pluck().get(code) as number
  }

  isSeen(key: string): boolean {
    return this.database.prepare('SELECT 1 FROM seen WHERE key = ?').get(key) !== undefined
  }

  markSeen(keys: string[]): void {
    const add = this.database.prepare('INSERT OR IGNORE INTO seen (key) VALUES (?)')
    this.database.transaction(() => keys.forEach((key) => add.run(key)))()
  }
}
