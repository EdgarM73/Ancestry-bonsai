import type Database from 'better-sqlite3'
import { createHmac, randomBytes } from 'node:crypto'
import { tokensPerEntry } from '../shared/person-match'
import { strongOverlap } from '../shared/person-match-index'
import {
  decodeEntries, editionHeader, matchEdition, matchPaths, parsePublicKey, type RemoteContact, type RemoteMatch, type StoredEntry
} from '../shared/person-match-remote'
import { Accesses, openServiceDatabase, ServiceError, type ServiceHandler, type ServiceRequest } from './service'

export interface ExchangeServiceConfig {
  dataDir: string
  /** Öffentlicher Schlüssel des Schlüsseldienstes; Kennzeichen mit einem anderen passten zu keinem. */
  publicKey: string
  maxEntries: number
  /** Hochladen ist aufwendig, und jedes Mal ließe sich etwas Neues ausprobieren. */
  uploadsPerDay: number
}

export const exchangeDefaults = { maxEntries: 10_000, uploadsPerDay: 20 }

const maxContactLength = 300
const entrySize = 16 + tokensPerEntry * 16

interface EntryRow {
  key: number
  id: string
  tokens: Buffer
}

const splitTokens = (tokens: Uint8Array): Buffer[] =>
  Array.from({ length: tokensPerEntry }, (_, index) => Buffer.from(tokens.subarray(index * 16, (index + 1) * 16)))

/** Vergleicht Kennzeichen verschiedener Konten. Was sie bedeuten, weiß dieser Dienst nicht. */
export class ExchangeService {
  readonly database: Database.Database
  readonly accesses: Accesses
  private readonly edition: string
  private readonly secret: Buffer

  constructor(
    private readonly config: ExchangeServiceConfig, clear = false, private readonly now: () => number = Date.now
  ) {
    parsePublicKey(config.publicKey)
    this.edition = matchEdition(config.publicKey)
    this.database = openServiceDatabase(config.dataDir, 'austausch.sqlite')
    try {
      this.accesses = new Accesses(this.database)
      this.database.exec(`
        CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS entries (
          key INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
          id TEXT NOT NULL, tokens BLOB NOT NULL, UNIQUE (account, id)
        );
        CREATE TABLE IF NOT EXISTS tokens (
          token BLOB NOT NULL, entry INTEGER NOT NULL REFERENCES entries (key) ON DELETE CASCADE, PRIMARY KEY (token, entry)
        ) WITHOUT ROWID;
        CREATE INDEX IF NOT EXISTS tokens_by_entry ON tokens (entry);
        CREATE TABLE IF NOT EXISTS matches (
          first INTEGER NOT NULL REFERENCES entries (key) ON DELETE CASCADE,
          second INTEGER NOT NULL REFERENCES entries (key) ON DELETE CASCADE,
          shared INTEGER NOT NULL, found_at TEXT NOT NULL, PRIMARY KEY (first, second)
        ) WITHOUT ROWID;
        CREATE INDEX IF NOT EXISTS matches_by_second ON matches (second);
        CREATE TABLE IF NOT EXISTS contacts (
          account INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
          other INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
          contact TEXT NOT NULL, PRIMARY KEY (account, other)
        ) WITHOUT ROWID;
        CREATE TABLE IF NOT EXISTS uploads (
          account INTEGER PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE, day TEXT NOT NULL, amount INTEGER NOT NULL
        );
      `)
      if (clear) this.clear()
      const known = this.setting('edition', () => this.edition)
      if (known !== this.edition) {
        throw new Error('Regeln oder Schlüssel haben sich geändert, die gespeicherten Kennzeichen passen nicht mehr. '
          + 'Der Befehl „leeren“ löscht sie; danach laden alle neu hoch.')
      }
      this.secret = Buffer.from(this.setting('secret', () => randomBytes(32).toString('base64')), 'base64')
    } catch (error) {
      this.database.close()
      throw error
    }
  }

  private setting(name: string, create: () => string): string {
    this.database.prepare('INSERT OR IGNORE INTO settings (name, value) VALUES (?, ?)').run(name, create())
    return (this.database.prepare('SELECT value FROM settings WHERE name = ?').get(name) as { value: string }).value
  }

  /** Löscht alle Einträge und Zustimmungen; die Zugänge bleiben. */
  private clear(): void {
    this.database.transaction(() => {
      this.database.exec("DELETE FROM contacts; DELETE FROM entries; DELETE FROM settings WHERE name = 'edition'")
    })()
  }

  /** Zufällig wirkende, aber gleichbleibende Kennung, aus der sich nichts ableiten lässt. */
  private code(kind: string, ...parts: Array<string | number>): string {
    return createHmac('sha256', this.secret).update(JSON.stringify([kind, ...parts])).digest('base64url').slice(0, 22)
  }

  /** Steht nur gegenüber „viewer“ für „other“; zwei Empfänger können ihre Codes nicht abgleichen. */
  private partnerCode(viewer: number, other: number): string {
    return this.code('partner', viewer, other)
  }

  private countUpload(account: number): void {
    const day = new Date(this.now()).toISOString().slice(0, 10)
    const row = this.database.prepare('SELECT amount FROM uploads WHERE account = ? AND day = ?').get(account, day) as
      { amount: number } | undefined
    if ((row?.amount ?? 0) >= this.config.uploadsPerDay) {
      throw new ServiceError(429, 'Heute wurde schon zu oft hochgeladen. Bitte versuchen Sie es morgen wieder.')
    }
    this.database.prepare('INSERT OR REPLACE INTO uploads (account, day, amount) VALUES (?, ?, ?)')
      .run(account, day, (row?.amount ?? 0) + 1)
  }

  /** Ersetzt den Bestand des Kontos. Unveränderte Einträge bleiben unberührt, samt ihren Treffern. */
  private replaceEntries(account: number, entries: StoredEntry[]): void {
    const { database } = this
    const existing = new Map((database.prepare('SELECT key, id, tokens FROM entries WHERE account = ?').all(account) as EntryRow[])
      .map((row) => [row.id, row]))
    // Nur der Tag: An einer genauen Zeit könnten zwei Empfänger erkennen, dass sie dasselbe Gegenüber haben.
    const foundAt = new Date(this.now()).toISOString().slice(0, 10)
    const removeEntry = database.prepare('DELETE FROM entries WHERE key = ?')
    const addEntry = database.prepare('INSERT INTO entries (account, id, tokens) VALUES (?, ?, ?)')
    const addToken = database.prepare('INSERT INTO tokens (token, entry) VALUES (?, ?)')
    const addMatch = database.prepare('INSERT INTO matches (first, second, shared, found_at) VALUES (?, ?, ?, ?)')
    const findOthers = database.prepare(
      'SELECT entry FROM tokens JOIN entries ON entries.key = tokens.entry WHERE token = ? AND account <> ?').pluck()
    // Ein geänderter Eintrag wird neu angelegt; bekannte Treffer behalten dabei ihr Datum.
    const findKnown = database.prepare(`SELECT first + second - @key AS other, found_at AS foundAt FROM matches
      WHERE first = @key OR second = @key`)
    for (const { id, tokens } of entries) {
      const before = existing.get(id)
      existing.delete(id)
      if (before && Buffer.compare(before.tokens, tokens) === 0) continue
      const dates = new Map<number, string>()
      if (before) {
        for (const { other, foundAt: date } of findKnown.all({ key: before.key }) as Array<{ other: number; foundAt: string }>) {
          dates.set(other, date)
        }
        removeEntry.run(before.key)
      }
      const key = Number(addEntry.run(account, id, Buffer.from(tokens)).lastInsertRowid)
      const shared = new Map<number, number>()
      for (const token of splitTokens(tokens)) {
        for (const other of findOthers.all(token, account) as number[]) shared.set(other, (shared.get(other) ?? 0) + 1)
        addToken.run(token, key)
      }
      for (const [other, amount] of shared) {
        addMatch.run(Math.min(key, other), Math.max(key, other), amount, dates.get(other) ?? foundAt)
      }
    }
    for (const { key } of existing.values()) removeEntry.run(key)
  }

  private async upload({ account, headers, readBody }: ServiceRequest): Promise<{ entries: number }> {
    if (headers[editionHeader] !== this.edition) {
      throw new ServiceError(409, 'Diese Kennzeichen gehören zu einem anderen Schlüssel oder einer anderen Programmversion. '
        + 'Bitte die App aktualisieren oder eine neue Einladung anfordern.')
    }
    const bytes = await readBody(this.config.maxEntries * entrySize)
    if (bytes.length % entrySize !== 0) throw new ServiceError(400, 'Die Einträge sind unvollständig.')
    const entries = decodeEntries(bytes)
    if (new Set(entries.map(({ id }) => id)).size < entries.length
      || entries.some(({ tokens }) => new Set(splitTokens(tokens).map((token) => token.toString('hex'))).size < tokensPerEntry)) {
      throw new ServiceError(400, 'Ein Eintrag oder Kennzeichen kommt doppelt vor.')
    }
    this.countUpload(account)
    this.database.transaction(() => this.replaceEntries(account, entries))()
    return { entries: entries.length }
  }

  /** Behält das Konto, damit Kontingente nicht durch Löschen von vorn beginnen. */
  private deleteAll(account: number): null {
    this.database.transaction(() => {
      this.database.prepare('DELETE FROM entries WHERE account = ?').run(account)
      this.database.prepare('DELETE FROM contacts WHERE account = @account OR other = @account').run({ account })
    })()
    return null
  }

  private matches(account: number, minimum: number): RemoteMatch[] {
    const rows = this.database.prepare(`
      SELECT own.id AS entry, own.tokens AS ownTokens, other.id AS otherEntry, other.account AS other,
        other.tokens AS otherTokens, found_at AS foundAt
      FROM entries own
      JOIN (SELECT first AS mine, second AS theirs, shared, found_at FROM matches
        UNION ALL SELECT second, first, shared, found_at FROM matches) pairs ON pairs.mine = own.key
      JOIN entries other ON other.key = pairs.theirs
      WHERE own.account = ? AND shared >= ? ORDER BY found_at DESC, shared DESC
    `).all(account, minimum) as Array<{
      entry: string; ownTokens: Buffer; otherEntry: string; other: number; otherTokens: Buffer; foundAt: string
    }>
    return rows.map(({ entry, ownTokens, otherEntry, other, otherTokens, foundAt }) => {
      const theirs = new Set(splitTokens(otherTokens).map((token) => token.toString('hex')))
      return {
        id: this.code('match', account, entry, other, otherEntry), entry, partner: this.partnerCode(account, other),
        tokens: splitTokens(ownTokens).map((token) => token.toString('hex')).filter((token) => theirs.has(token)), foundAt
      }
    })
  }

  private partners(account: number): number[] {
    return this.database.prepare(`
      SELECT DISTINCT other.account FROM entries own
      JOIN (SELECT first AS mine, second AS theirs FROM matches UNION ALL SELECT second, first FROM matches) pairs
        ON pairs.mine = own.key
      JOIN entries other ON other.key = pairs.theirs WHERE own.account = @account
      UNION SELECT other FROM contacts WHERE account = @account
    `).pluck().all({ account }) as number[]
  }

  private contacts(account: number): RemoteContact[] {
    const find = this.database.prepare('SELECT contact FROM contacts WHERE account = ? AND other = ?').pluck()
    return this.partners(account).map((other) => {
      const allowed = find.get(account, other) !== undefined
      const contact = allowed ? find.get(other, account) as string | undefined : undefined
      return { partner: this.partnerCode(account, other), allowed, ...(contact === undefined ? {} : { contact }) }
    })
  }

  private async setContact({ account, readBody }: ServiceRequest): Promise<null> {
    let input: { partner?: unknown; contact?: unknown } | null
    try {
      input = JSON.parse((await readBody(10_000)).toString('utf8'))
    } catch (error) {
      throw error instanceof ServiceError ? error : new ServiceError(400, 'Die Anfrage ist unlesbar.')
    }
    const other = this.partners(account).find((partner) => this.partnerCode(account, partner) === input?.partner)
    if (other === undefined) throw new ServiceError(404, 'Mit diesem Stammbaum gibt es keinen Treffer mehr.')
    if (input!.contact === null) {
      this.database.prepare('DELETE FROM contacts WHERE account = ? AND other = ?').run(account, other)
      return null
    }
    const contact = typeof input!.contact === 'string' ? input!.contact.trim() : ''
    if (!contact || contact.length > maxContactLength) {
      throw new ServiceError(400, `Bitte Kontaktangaben mit höchstens ${maxContactLength} Zeichen angeben.`)
    }
    this.database.prepare('INSERT OR REPLACE INTO contacts (account, other, contact) VALUES (?, ?, ?)').run(account, other, contact)
    return null
  }

  readonly handle: ServiceHandler = (request) => {
    const { account, method, path, query } = request
    switch (`${method} ${path}`) {
      case `PUT ${matchPaths.entries}`: return this.upload(request)
      case `DELETE ${matchPaths.entries}`: return this.deleteAll(account)
      case `GET ${matchPaths.matches}`: return this.matches(account, query.get('alle') === '1' ? 1 : strongOverlap)
      case `GET ${matchPaths.contacts}`: return this.contacts(account)
      case `POST ${matchPaths.contacts}`: return this.setContact(request)
      default: return undefined
    }
  }
}
