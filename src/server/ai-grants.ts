import type Database from 'better-sqlite3'
import { createHash, randomBytes, randomUUID } from 'node:crypto'

const dayMs = 24 * 60 * 60 * 1000
const [accessMs, refreshMs, programMs] = [60 * 60 * 1000, 90 * dayMs, dayMs]
/** Ging die Antwort unterwegs verloren, kennt das Programm nur den alten Wert. */
const graceMs = 60 * 1000
const maxUnconnected = 100

export interface AiProgram {
  id: string
  name: string
  redirectUris: string[]
}

export interface AiTokens {
  accessToken: string
  refreshToken: string
  /** Sekunden. */
  expiresIn: number
}

export interface AiGrant {
  id: string
  accountId: string
  account: string
  program: string
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
}

export const randomToken = (): string => randomBytes(32).toString('base64url')
export const hashToken = (token: string, encoding: 'hex' | 'base64url' = 'hex'): string =>
  createHash('sha256').update(token).digest(encoding)
const unconnected = 'NOT EXISTS (SELECT 1 FROM ai_grants WHERE program_id = ai_programs.id)'

/** KI-Programme und ihre Verbindungen mit Konten. Von Zugängen und Erneuerungen steht nur die Prüfsumme in der Datei. */
export class AiGrants {
  constructor(private readonly database: Database.Database) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS ai_access (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS ai_programs (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, redirect_uris TEXT NOT NULL, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ai_grants (
        id TEXT PRIMARY KEY, program_id TEXT NOT NULL REFERENCES ai_programs(id) ON DELETE CASCADE,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, created_at TEXT NOT NULL, used_at TEXT
      );
      CREATE TABLE IF NOT EXISTS ai_tokens (
        token_hash TEXT PRIMARY KEY, grant_id TEXT NOT NULL REFERENCES ai_grants(id) ON DELETE CASCADE,
        kind TEXT NOT NULL, expires_at INTEGER NOT NULL, replaced_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS ai_tokens_grant ON ai_tokens (grant_id);
    `)
  }

  get enabled(): boolean {
    return this.database.prepare('SELECT enabled FROM ai_access').pluck().get() === 1
  }

  /** Beim Ausschalten bleiben die Verbindungen bestehen und ruhen nur. */
  setEnabled(enabled: boolean): void {
    this.database.prepare('INSERT OR REPLACE INTO ai_access (id, enabled) VALUES (1, ?)').run(enabled ? 1 : 0)
  }

  /** Jeder kann Programme anmelden, deshalb sind die ohne Verbindung begrenzt. Das älteste weicht, sonst sperrten Fremde alle aus. */
  register(name: string, redirectUris: string[]): AiProgram {
    return this.database.transaction(() => {
      this.prune()
      this.database.prepare(`
        DELETE FROM ai_programs WHERE id IN (
          SELECT id FROM ai_programs WHERE ${unconnected} ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET ?
        )
      `).run(maxUnconnected - 1)
      const id = randomToken()
      this.database.prepare('INSERT INTO ai_programs (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)')
        .run(id, name, JSON.stringify(redirectUris), Date.now())
      return { id, name, redirectUris }
    })()
  }

  findProgram(id: string): AiProgram | undefined {
    const row = this.database.prepare('SELECT id, name, redirect_uris AS uris FROM ai_programs WHERE id = ?')
      .get(id) as { id: string; name: string; uris: string } | undefined
    return row && { id: row.id, name: row.name, redirectUris: JSON.parse(row.uris) as string[] }
  }

  /** Legt die Verbindung an und ersetzt eine ältere desselben Kontos mit demselben Programm. */
  connect(programId: string, accountId: string): AiTokens {
    return this.database.transaction(() => {
      this.database.prepare('DELETE FROM ai_grants WHERE program_id = ? AND account_id = ?').run(programId, accountId)
      const id = randomUUID()
      this.database.prepare('INSERT INTO ai_grants (id, program_id, account_id, created_at) VALUES (?, ?, ?, ?)')
        .run(id, programId, accountId, new Date().toISOString())
      const tokens = this.issue(id)
      // Erst jetzt: Vorher zählte das Programm noch als unverbunden und verschwände, wenn es älter als einen Tag ist.
      this.prune()
      return tokens
    })()
  }

  /** „reused“: Ein ersetzter Wert kam nach der Frist wieder. Vermutlich hat ihn jemand kopiert; die Verbindung ist getrennt. */
  refresh(programId: string, refreshToken: string): AiTokens | 'unknown' | 'reused' {
    return this.database.transaction(() => {
      const row = this.database.prepare(`
        SELECT grant_id AS grantId, replaced_at AS replacedAt FROM ai_tokens JOIN ai_grants ON ai_grants.id = grant_id
        WHERE token_hash = ? AND kind = 'refresh' AND expires_at > ? AND program_id = ?
      `).get(hashToken(refreshToken), Date.now(), programId) as { grantId: string; replacedAt: number | null } | undefined
      if (!row) return 'unknown'
      if (row.replacedAt !== null && row.replacedAt + graceMs < Date.now()) {
        this.remove(row.grantId)
        return 'reused'
      }
      this.database.prepare('UPDATE ai_tokens SET replaced_at = COALESCE(replaced_at, ?) WHERE token_hash = ?')
        .run(Date.now(), hashToken(refreshToken))
      this.prune()
      return this.issue(row.grantId)
    })()
  }

  /** Merkt sich auch den Tag der Benutzung. */
  findByAccess(accessToken: string): { id: string; accountId: string } | undefined {
    const row = this.database.prepare(`
      SELECT ai_grants.id, account_id AS accountId, used_at AS usedAt
      FROM ai_tokens JOIN ai_grants ON ai_grants.id = grant_id WHERE token_hash = ? AND kind = 'access' AND expires_at > ?
    `).get(hashToken(accessToken), Date.now()) as { id: string; accountId: string; usedAt: string | null } | undefined
    if (!row) return undefined
    const today = new Date().toISOString().slice(0, 10)
    if (row.usedAt !== today) this.database.prepare('UPDATE ai_grants SET used_at = ? WHERE id = ?').run(today, row.id)
    return { id: row.id, accountId: row.accountId }
  }

  /** Trennt die Verbindung, zu der dieser Zugang oder diese Erneuerung gehört. */
  revoke(programId: string, token: string): void {
    const id = this.database.prepare(`
      SELECT grant_id FROM ai_tokens JOIN ai_grants ON ai_grants.id = grant_id WHERE token_hash = ? AND program_id = ?
    `).pluck().get(hashToken(token), programId) as string | undefined
    if (id) this.remove(id)
  }

  /** Ohne Konto alle Verbindungen, sonst nur dessen eigene. */
  list(accountId?: string): AiGrant[] {
    const rows = this.database.prepare(`
      SELECT ai_grants.id, account_id AS accountId, accounts.name AS account, ai_programs.name AS program, ai_grants.created_at AS createdAt, used_at AS usedAt
      FROM ai_grants JOIN ai_programs ON ai_programs.id = program_id JOIN accounts ON accounts.id = account_id
      WHERE account_id = COALESCE(?, account_id)
        AND EXISTS (SELECT 1 FROM ai_tokens WHERE grant_id = ai_grants.id AND kind = 'refresh' AND expires_at > ?)
      ORDER BY ai_grants.created_at, ai_grants.id
    `).all(accountId ?? null, Date.now()) as Array<Omit<AiGrant, 'usedAt'> & { usedAt: string | null }>
    return rows.map(({ usedAt, ...row }) => ({ ...row, ...(usedAt ? { usedAt } : {}) }))
  }

  /** Mit der letzten Verbindung verschwindet das Programm. Nur dann meldet es sich neu an, statt an der alten Kennung festzuhalten. */
  remove(grantId: string, accountId?: string): boolean {
    return this.database.transaction(() => {
      const programId = this.database.prepare(`
        DELETE FROM ai_grants WHERE id = ? AND account_id = COALESCE(?, account_id) RETURNING program_id
      `).pluck().get(grantId, accountId ?? null) as string | undefined
      if (!programId) return false
      this.database.prepare(`DELETE FROM ai_programs WHERE id = ? AND ${unconnected}`).run(programId)
      return true
    })()
  }

  removeAll(accountId: string): void {
    const ids = this.database.prepare('SELECT id FROM ai_grants WHERE account_id = ?').pluck().all(accountId) as string[]
    for (const id of ids) this.remove(id)
  }

  private issue(grantId: string): AiTokens {
    const [accessToken, refreshToken] = [randomToken(), randomToken()]
    const add = this.database.prepare('INSERT INTO ai_tokens (token_hash, grant_id, kind, expires_at) VALUES (?, ?, ?, ?)')
    add.run(hashToken(accessToken), grantId, 'access', Date.now() + accessMs)
    add.run(hashToken(refreshToken), grantId, 'refresh', Date.now() + refreshMs)
    return { accessToken, refreshToken, expiresIn: accessMs / 1000 }
  }

  /** Ersetzte Erneuerungen bleiben bis zu ihrem Ablauf, sonst fiele eine spätere Wiederholung nicht auf. */
  private prune(): void {
    this.database.prepare('DELETE FROM ai_tokens WHERE expires_at <= ?').run(Date.now())
    this.database.prepare(`
      DELETE FROM ai_grants WHERE NOT EXISTS (SELECT 1 FROM ai_tokens WHERE grant_id = ai_grants.id AND kind = 'refresh')
    `).run()
    this.database.prepare(`DELETE FROM ai_programs WHERE created_at <= ? AND ${unconnected}`).run(Date.now() - programMs)
  }
}
