import Database from 'better-sqlite3'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Role } from '../shared/roles'
import { normalizeSettings, parseSettings } from '../shared/settings'
import type { AppSettings, DeviceAccess } from '../shared/types'
import type { RoleGroups } from './config'
import { GuestAccess } from './guest-access'

export const sessionDays = 7

export interface Account {
  id: string
  name: string
  role: Role
}

const hash = (token: string): string => createHash('sha256').update(token).digest('hex')

/**
 * Konten und Anmeldungen. Sie liegen in einer eigenen Datei, damit Sicherungen des Stammbaums keine
 * enthalten, zur Desktop-App passen und beim Wiederherstellen niemanden abmelden.
 */
export class Accounts {
  private readonly database: Database.Database
  /** Welche Gruppen beim Vergeben der Rolle galten. Ändern sie sich, ist jede ältere Anmeldung ungültig. */
  private readonly rules: string
  /** Besucher mit dem gemeinsamen Passwort; sie haben kein Konto. */
  readonly guests: GuestAccess

  constructor(path: string, private readonly roles?: RoleGroups) {
    this.rules = roles ? JSON.stringify(roles) : ''
    this.database = new Database(path)
    this.database.pragma('journal_mode = WAL')
    this.database.pragma('foreign_keys = ON')
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY, issuer TEXT NOT NULL, subject TEXT NOT NULL, name TEXT NOT NULL, settings TEXT,
        created_at TEXT NOT NULL, UNIQUE (issuer, subject)
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS device_access (
        id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        name TEXT NOT NULL, created_at TEXT NOT NULL, used_at TEXT
      );
    `)
    // Anmeldungen aus Version 2.1 kennen keine Rolle. Ohne eingestellte Gruppen gelten sie weiter.
    const columns = this.database.pragma('table_info(sessions)') as Array<{ name: string }>
    if (!columns.some(({ name }) => name === 'role')) {
      this.database.exec(`
        ALTER TABLE sessions ADD COLUMN role TEXT NOT NULL DEFAULT 'admin';
        ALTER TABLE sessions ADD COLUMN rules TEXT NOT NULL DEFAULT '';
      `)
    }
    this.guests = new GuestAccess(this.database)
  }

  /** Bei mehreren Gruppen zählt die mit den meisten Rechten. Ohne passende Gruppe gibt es keine Rolle. */
  findRole(groups: string[] = []): Role | undefined {
    return this.roles ? this.roles.find(({ group }) => groups.includes(group))?.role : 'admin'
  }

  /** Beendet alle Anmeldungen eines Kontos, das keine Rolle mehr hat. */
  shutOut(issuer: string, subject: string): void {
    this.database.prepare(`
      DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE issuer = ? AND subject = ?)
    `).run(issuer, subject)
  }

  /** Legt das Konto bei der ersten Anmeldung an. Wer hineindarf, entscheidet der Anmeldedienst. */
  signIn(
    issuer: string, subject: string, name: string, role: Role
  ): { account: Account; isNew: boolean; token: string } {
    return this.database.transaction(() => {
      const known = this.database.prepare('SELECT id FROM accounts WHERE issuer = ? AND subject = ?')
        .get(issuer, subject) as { id: string } | undefined
      const id = known?.id ?? randomUUID()
      this.database.prepare(`
        INSERT INTO accounts (id, issuer, subject, name, created_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (issuer, subject) DO UPDATE SET name = excluded.name
      `).run(id, issuer, subject, name, new Date().toISOString())
      const token = randomBytes(32).toString('base64url')
      this.database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
      // Eine geänderte Rolle gilt sofort auch in den anderen Browsern dieses Kontos.
      this.database.prepare('UPDATE sessions SET role = ? WHERE account_id = ? AND rules = ?').run(role, id, this.rules)
      this.database.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, role, rules) VALUES (?, ?, ?, ?, ?)')
        .run(hash(token), id, Date.now() + sessionDays * 24 * 60 * 60 * 1000, role, this.rules)
      return { account: { id, name, role }, isNew: !known, token }
    })()
  }

  find(token: string | undefined): Account | undefined {
    if (!token) return undefined
    return this.database.prepare(`
      SELECT accounts.id, accounts.name, sessions.role FROM sessions JOIN accounts ON accounts.id = sessions.account_id
      WHERE token_hash = ? AND expires_at > ? AND rules = ?
    `).get(hash(token), Date.now(), this.rules) as Account | undefined
  }

  signOut(token: string | undefined): void {
    if (!token) return
    this.database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token))
    this.guests.signOut(token)
  }

  /** Zugang für ein Gerät zum Abgleich-Ordner. Ihn selbst kennt danach nur noch das Gerät. */
  createAccess(accountId: string, input: unknown): string {
    const name = typeof input === 'string' ? input.trim().slice(0, 60) : ''
    if (!name) throw new Error('Bitte einen Namen für das Gerät eingeben.')
    const token = randomBytes(32).toString('base64url')
    this.database.prepare('INSERT INTO device_access (id, token_hash, account_id, name, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(randomUUID(), hash(token), accountId, name, new Date().toISOString())
    return token
  }

  /** Wer verwaltet, sieht alle Zugänge: Ein verlorenes Gerät soll jeder Verwalter sperren können. */
  listAccess(): DeviceAccess[] {
    const rows = this.database.prepare(`
      SELECT device_access.id, device_access.name, accounts.name AS account, device_access.created_at AS createdAt,
        used_at AS usedAt
      FROM device_access JOIN accounts ON accounts.id = account_id ORDER BY device_access.created_at, device_access.id
    `).all() as Array<Omit<DeviceAccess, 'usedAt'> & { usedAt: string | null }>
    return rows.map(({ usedAt, ...row }) => ({ ...row, ...(usedAt ? { usedAt } : {}) }))
  }

  removeAccess(id: unknown): void {
    this.database.prepare('DELETE FROM device_access WHERE id = ?').run(String(id))
  }

  hasAccess(token: string | undefined): boolean {
    if (!token) return false
    const today = new Date().toISOString().slice(0, 10)
    const row = this.database.prepare('SELECT id, used_at AS usedAt FROM device_access WHERE token_hash = ?')
      .get(hash(token)) as { id: string; usedAt: string | null } | undefined
    if (row && row.usedAt !== today) this.database.prepare('UPDATE device_access SET used_at = ? WHERE id = ?').run(today, row.id)
    return row !== undefined
  }

  readSettings(accountId: string): AppSettings {
    const row = this.database.prepare('SELECT settings FROM accounts WHERE id = ?').get(accountId)
    return parseSettings((row as { settings: string | null } | undefined)?.settings)
  }

  saveSettings(accountId: string, input: unknown): void {
    this.database.prepare('UPDATE accounts SET settings = ? WHERE id = ?')
      .run(JSON.stringify(normalizeSettings(input)), accountId)
  }

  close(): void {
    this.database.close()
  }
}
