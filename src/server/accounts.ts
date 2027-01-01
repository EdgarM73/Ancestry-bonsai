import Database from 'better-sqlite3'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { ListedAccount } from '../shared/account'
import { invitationDays, type InvitedAccount, type InvitedRole } from '../shared/invitation'
import type { Role } from '../shared/roles'
import { normalizeSettings, parseSettings } from '../shared/settings'
import { pairingMinutes } from '../shared/sync-place'
import type { AppSettings, DeviceAccess } from '../shared/types'
import { AiGrants } from './ai-grants'
import type { RoleGroups } from './config'
import { GuestAccess } from './guest-access'
import { ReadGrants } from './read-grants'

export const sessionDays = 7
/** Eingeladene können sich nicht selbst neu anmelden. Jede Benutzung verlängert ihre Anmeldung wieder auf diese Zeit. */
export const invitedSessionDays = 365
/** So lange darf eine KI ohne neue Anmeldung ihres Kontos arbeiten: Nur dabei erfährt der Server eine entzogene Rolle. */
const aiRoleDays = 30

export interface Account {
  id: string
  name: string
  role: Role
  /** Durch eine Einladung entstanden, ohne Konto beim Anmeldedienst. */
  invited: boolean
}

/** Steht bei eingeladenen Konten an der Stelle des Anmeldedienstes, der sonst immer eine Adresse ist. */
const invitedIssuer = 'einladung'
const dayMs = 24 * 60 * 60 * 1000
const today = (): string => new Date().toISOString().slice(0, 10)
const newToken = (): string => randomBytes(32).toString('base64url')

function readName(input: unknown, problem: string): string {
  const name = typeof input === 'string' ? input.trim().slice(0, 60) : ''
  if (!name) throw new Error(problem)
  return name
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
  readonly ai: AiGrants
  readonly readers: ReadGrants
  /** Codes für eigene Geräte. Sie gelten so kurz, dass sie einen Neustart nicht überdauern müssen. */
  private readonly pairings = new Map<string, { accountId: string; name: string; expiresAt: number }>()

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
      CREATE TABLE IF NOT EXISTS invitations (
        token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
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
    // Nur eingeladene Konten haben eine feste Rolle; bei allen anderen bestimmt sie der Anmeldedienst.
    // Die Spalte heißt anders als bei den Geräten, sonst fände Version 2.2 deren „used_at“ nach einem Rückschritt nicht mehr eindeutig.
    if (!(this.database.pragma('table_info(accounts)') as Array<{ name: string }>).some(({ name }) => name === 'role')) {
      this.database.exec('ALTER TABLE accounts ADD COLUMN role TEXT; ALTER TABLE accounts ADD COLUMN last_used TEXT;')
    }
    if (!(this.database.pragma('table_info(accounts)') as Array<{ name: string }>).some(({ name }) => name === 'last_role')) {
      this.database.exec(`
        ALTER TABLE accounts ADD COLUMN last_role TEXT; ALTER TABLE accounts ADD COLUMN last_rules TEXT;
        ALTER TABLE accounts ADD COLUMN signed_in_at INTEGER;
      `)
    }
    this.adoptSignIns()
    this.guests = new GuestAccess(this.database)
    this.ai = new AiGrants(this.database)
    this.readers = new ReadGrants(this.database)
  }

  /** Ein älterer Server füllt die Spalten zur letzten Anmeldung nicht; deshalb zählt bei jedem Start auch eine jüngere Anmeldung. */
  private adoptSignIns(): void {
    this.database.prepare(`
      UPDATE accounts SET (last_role, last_rules, signed_in_at) = (
        SELECT role, rules, expires_at - @length FROM sessions
        WHERE account_id = accounts.id AND expires_at > @now ORDER BY expires_at DESC LIMIT 1
      ) WHERE role IS NULL AND COALESCE(signed_in_at, 0) < (
        SELECT MAX(expires_at) - @length FROM sessions WHERE account_id = accounts.id AND expires_at > @now
      )
    `).run({ length: sessionDays * dayMs, now: Date.now() })
  }

  /** Was eine KI im Namen dieses Kontos gerade darf. „undefined“: Es muss sich zuerst neu anmelden. */
  currentRole(accountId: string): Role | undefined {
    const row = this.database.prepare(`
      SELECT COALESCE(role, CASE WHEN last_rules = ? AND signed_in_at > ? THEN last_role END) FROM accounts WHERE id = ?
    `).pluck().get(this.rules, Date.now() - aiRoleDays * dayMs, accountId)
    return (row as Role | null | undefined) ?? undefined
  }

  /** Die zuletzt bekannte Rolle, ohne zeitliche Grenze: Sonst fiele eine Anzeige aus, nur weil sich länger niemand anmeldet. */
  lastRole(accountId: string): Role | undefined {
    const row = this.database.prepare('SELECT COALESCE(role, CASE WHEN last_rules = ? THEN last_role END) FROM accounts WHERE id = ?')
      .pluck().get(this.rules, accountId)
    return (row as Role | null | undefined) ?? undefined
  }

  /** Bei mehreren Gruppen zählt die mit den meisten Rechten. Ohne passende Gruppe gibt es keine Rolle. */
  findRole(groups: string[] = []): Role | undefined {
    return this.roles ? this.roles.find(({ group }) => groups.includes(group))?.role : 'admin'
  }

  /** Beendet alle Anmeldungen und KI-Verbindungen eines Kontos, das keine Rolle mehr hat. */
  shutOut(issuer: string, subject: string): void {
    this.database.transaction(() => {
      const id = this.database.prepare('SELECT id FROM accounts WHERE issuer = ? AND subject = ?').pluck().get(issuer, subject)
      if (typeof id !== 'string') return
      this.database.prepare('DELETE FROM sessions WHERE account_id = ?').run(id)
      this.database.prepare('UPDATE accounts SET last_role = NULL, last_rules = NULL, signed_in_at = NULL WHERE id = ?').run(id)
      this.ai.removeAll(id)
    })()
  }

  /** Legt das Konto bei der ersten Anmeldung an. Wer hineindarf, entscheidet der Anmeldedienst. */
  signIn(
    issuer: string, subject: string, name: string, role: Role
  ): { account: Account; isNew: boolean; token: string } {
    return this.database.transaction(() => {
      const known = this.database.prepare('SELECT id FROM accounts WHERE issuer = ? AND subject = ?')
        .get(issuer, subject) as { id: string } | undefined
      const id = known?.id ?? randomUUID()
      const now = Date.now()
      this.database.prepare(`
        INSERT INTO accounts (id, issuer, subject, name, created_at, last_role, last_rules, signed_in_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (issuer, subject) DO UPDATE SET name = excluded.name, last_role = excluded.last_role,
          last_rules = excluded.last_rules, signed_in_at = excluded.signed_in_at
      `).run(id, issuer, subject, name, new Date(now).toISOString(), role, this.rules, now)
      const token = newToken()
      this.database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
      // Eine geänderte Rolle gilt sofort auch in den anderen Browsern dieses Kontos.
      this.database.prepare('UPDATE sessions SET role = ? WHERE account_id = ? AND rules = ?').run(role, id, this.rules)
      this.database.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, role, rules) VALUES (?, ?, ?, ?, ?)')
        .run(hash(token), id, now + sessionDays * dayMs, role, this.rules)
      return { account: { id, name, role, invited: false }, isNew: !known, token }
    })()
  }

  find(token: string | undefined): Account | undefined {
    if (!token) return undefined
    const row = this.database.prepare(`
      SELECT accounts.id, accounts.name, COALESCE(accounts.role, sessions.role) AS role, accounts.role AS invitedRole,
        accounts.last_used AS usedAt
      FROM sessions JOIN accounts ON accounts.id = sessions.account_id
      WHERE token_hash = ? AND expires_at > ? AND (accounts.role IS NOT NULL OR rules = ?)
    `).get(hash(token), Date.now(), this.rules) as
      { id: string; name: string; role: Role; invitedRole: string | null; usedAt: string | null } | undefined
    if (!row) return undefined
    const { id, name, role } = row
    const invited = row.invitedRole !== null
    if (invited) {
      if (row.usedAt !== today()) this.database.prepare('UPDATE accounts SET last_used = ? WHERE id = ?').run(today(), id)
      this.database.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ? AND expires_at < ?')
        .run(Date.now() + invitedSessionDays * dayMs, hash(token), Date.now() + (invitedSessionDays - 1) * dayMs)
    }
    return { id, name, role, invited }
  }

  /** Legt das Konto schon an; benutzbar wird es erst, wenn jemand die Einladung annimmt. */
  createInvitation(input: unknown, role: unknown): string {
    const name = readName(input, 'Bitte einen Namen für die eingeladene Person eingeben.')
    if (role !== 'viewer' && role !== 'editor') throw new Error('Diese Rolle lässt sich nicht per Einladung vergeben.')
    const id = randomUUID()
    return this.database.transaction(() => {
      this.database.prepare('INSERT INTO accounts (id, issuer, subject, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, invitedIssuer, id, name, role, new Date().toISOString())
      return this.addInvitation(id)
    })()
  }

  private addInvitation(accountId: string): string {
    const token = newToken()
    this.database.prepare('DELETE FROM invitations WHERE account_id = ? OR expires_at <= ?').run(accountId, Date.now())
    this.database.prepare('INSERT INTO invitations (token_hash, account_id, expires_at) VALUES (?, ?, ?)')
      .run(hash(token), accountId, Date.now() + invitationDays * dayMs)
    return token
  }

  /** Für ein weiteres oder neues Gerät derselben Person; eine noch offene Einladung gilt danach nicht mehr. */
  renewInvitation(id: unknown): { token: string; name: string; role: InvitedRole } {
    const account = this.listInvited().find((entry) => entry.id === id)
    if (!account) throw new Error('Dieses Konto gibt es nicht mehr.')
    return { token: this.addInvitation(account.id), name: account.name, role: account.role }
  }

  /** Wofür die Einladung gilt. Nachsehen verbraucht sie nicht, denn Nachrichten-Apps rufen Links von selbst ab. */
  findInvitation(token: string): InvitedRole | undefined {
    return this.database.prepare(`
      SELECT accounts.role FROM invitations JOIN accounts ON accounts.id = account_id WHERE token_hash = ? AND expires_at > ?
    `).pluck().get(hash(token), Date.now()) as InvitedRole | undefined
  }

  /** Gilt genau einmal; liefert die Anmeldung für diesen Browser. */
  acceptInvitation(token: string): string | undefined {
    return this.database.transaction(() => {
      const accountId = this.database.prepare('DELETE FROM invitations WHERE token_hash = ? AND expires_at > ? RETURNING account_id')
        .pluck().get(hash(token), Date.now()) as string | undefined
      if (!accountId) return undefined
      const session = newToken()
      this.database.prepare(`
        INSERT INTO sessions (token_hash, account_id, expires_at, role, rules) SELECT ?, id, ?, role, '' FROM accounts WHERE id = ?
      `).run(hash(session), Date.now() + invitedSessionDays * dayMs, accountId)
      return session
    })()
  }

  listInvited(): InvitedAccount[] {
    const rows = this.database.prepare(`
      SELECT accounts.id, name, role, created_at AS createdAt, last_used AS usedAt,
        (SELECT expires_at FROM invitations WHERE account_id = accounts.id AND expires_at > ?) AS openUntil
      FROM accounts WHERE issuer = ? ORDER BY created_at, accounts.id
    `).all(Date.now(), invitedIssuer) as Array<Omit<InvitedAccount, 'usedAt' | 'openUntil'> & { usedAt: string | null; openUntil: number | null }>
    return rows.map(({ usedAt, openUntil, ...row }) => ({
      ...row, ...(usedAt ? { usedAt } : {}), ...(openUntil ? { openUntil: new Date(openUntil).toISOString() } : {})
    }))
  }

  /** Meldet die Person überall ab und verwirft eine offene Einladung. Was sie geändert hat, bleibt. */
  removeInvited(id: unknown): void {
    const account = this.listInvited().find((entry) => entry.id === id)
    if (!account) return
    this.ai.removeAll(account.id)
    this.database.prepare('DELETE FROM accounts WHERE id = ?').run(account.id)
  }

  /** Alle, die ein Konto haben. Besucher mit dem gemeinsamen Passwort haben keines. */
  listAccounts(ownId: string): ListedAccount[] {
    const invited = new Map(this.listInvited().map((entry) => [entry.id, entry]))
    const devices = this.listAccessByAccount()
    const ai = this.ai.list().map(({ accountId }) => accountId)
    const readers = this.readers.list().map(({ accountId }) => accountId)
    const rows = this.database.prepare('SELECT id, name, signed_in_at AS signedInAt FROM accounts ORDER BY created_at, rowid')
      .all() as Array<{ id: string; name: string; signedInAt: number | null }>
    return rows.map(({ id, name, signedInAt }) => {
      const invitation = invited.get(id)
      const role = this.lastRole(id)
      return {
        id, name, origin: invitation ? 'invited' : 'oidc', own: id === ownId, ...(role ? { role } : {}),
        ...(!invitation && signedInAt ? { signedInAt: new Date(signedInAt).toISOString() } : {}),
        ...(invitation?.usedAt ? { usedAt: invitation.usedAt } : {}),
        ...(invitation?.openUntil ? { openUntil: invitation.openUntil } : {}),
        devices: devices.get(id) ?? [], aiConnections: ai.filter((owner) => owner === id).length,
        readers: readers.filter((owner) => owner === id).length
      }
    })
  }

  private listAccessByAccount(): Map<string, string[]> {
    const rows = this.database.prepare('SELECT account_id AS accountId, name FROM device_access ORDER BY created_at, rowid')
      .all() as Array<{ accountId: string; name: string }>
    const names = new Map<string, string[]>()
    for (const { accountId, name } of rows) names.set(accountId, [...(names.get(accountId) ?? []), name])
    return names
  }

  /**
   * Beendet Anmeldungen, KI-Verbindungen und alles, woraus gleich wieder ein Zugang würde. Rolle und Lesezugänge bleiben:
   * Anders als bei „shutOut“ hat das Konto seine Rolle nicht verloren. „keep“ ist die Anmeldung, die bestehen bleibt.
   */
  signOutEverywhere(id: unknown, { keep, devices }: { keep?: string; devices: boolean }): void {
    this.database.transaction(() => {
      if (typeof id !== 'string' || !this.database.prepare('SELECT 1 FROM accounts WHERE id = ?').get(id)) {
        throw new Error('Dieses Konto gibt es nicht mehr.')
      }
      this.database.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash <> ?').run(id, hash(keep ?? ''))
      this.database.prepare('DELETE FROM invitations WHERE account_id = ?').run(id)
      if (devices) this.database.prepare('DELETE FROM device_access WHERE account_id = ?').run(id)
      this.ai.removeAll(id)
      for (const [key, pairing] of this.pairings) if (pairing.accountId === id) this.pairings.delete(key)
    })()
  }

  signOut(token: string | undefined): void {
    if (!token) return
    this.database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token))
    this.guests.signOut(token)
  }

  /** Zugang für ein Gerät zum Abgleich-Ordner. Ihn selbst kennt danach nur noch das Gerät. */
  createAccess(accountId: string, input: unknown): string {
    const name = readName(input, 'Bitte einen Namen für das Gerät eingeben.')
    const token = newToken()
    this.database.prepare('INSERT INTO device_access (id, token_hash, account_id, name, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(randomUUID(), hash(token), accountId, name, new Date().toISOString())
    return token
  }

  /** Der Zugang selbst entsteht erst, wenn ein Gerät den Code einlöst. */
  createPairing(accountId: string, input: unknown): string {
    const name = readName(input, 'Bitte einen Namen für das Gerät eingeben.')
    for (const [key, { expiresAt }] of this.pairings) if (expiresAt <= Date.now()) this.pairings.delete(key)
    const token = newToken()
    this.pairings.set(hash(token), { accountId, name, expiresAt: Date.now() + pairingMinutes * 60 * 1000 })
    return token
  }

  /** Gilt genau einmal. */
  redeemPairing(token: string): { access: string; accountId: string } | undefined {
    const pairing = this.pairings.get(hash(token))
    this.pairings.delete(hash(token))
    if (!pairing || pairing.expiresAt <= Date.now()) return undefined
    return { access: this.createAccess(pairing.accountId, pairing.name), accountId: pairing.accountId }
  }

  /** Wer verwaltet, sieht alle Zugänge: Ein verlorenes Gerät soll jeder Verwalter sperren können. */
  listAccess(): DeviceAccess[] {
    const rows = this.database.prepare(`
      SELECT device_access.id, device_access.name, accounts.name AS account, device_access.created_at AS createdAt,
        device_access.used_at AS usedAt
      FROM device_access JOIN accounts ON accounts.id = account_id ORDER BY device_access.created_at, device_access.id
    `).all() as Array<Omit<DeviceAccess, 'usedAt'> & { usedAt: string | null }>
    return rows.map(({ usedAt, ...row }) => ({ ...row, ...(usedAt ? { usedAt } : {}) }))
  }

  removeAccess(id: unknown): void {
    this.database.prepare('DELETE FROM device_access WHERE id = ?').run(String(id))
  }

  hasAccess(token: string | undefined): boolean {
    if (!token) return false
    const row = this.database.prepare('SELECT id, used_at AS usedAt FROM device_access WHERE token_hash = ?')
      .get(hash(token)) as { id: string; usedAt: string | null } | undefined
    if (row && row.usedAt !== today()) this.database.prepare('UPDATE device_access SET used_at = ? WHERE id = ?').run(today(), row.id)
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
