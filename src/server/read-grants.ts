import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { anniversaryKinds } from '../shared/anniversaries'
import type { ReadAccess, ReadAccessInput, ReadAccessUse } from '../shared/types'
import { hashToken, randomToken } from './ai-grants'

const maxGrants = 50

export type ReadGrant = ReadAccessInput & { id: string; accountId: string }

interface Row {
  id: string
  accountId: string
  name: string
  use: ReadAccessUse
  kinds: string
  includePrivate: number
  hideAge: number
  usedAt: string | null
}

const columns = `read_access.id, account_id AS accountId, read_access.name, purpose AS use, kinds, include_private AS includePrivate,
  hide_age AS hideAge, used_at AS usedAt`

const toInput = ({ name, use, kinds, includePrivate, hideAge }: Row): ReadAccessInput => ({
  name, use, kinds: JSON.parse(kinds) as ReadAccessInput['kinds'], includePrivate: includePrivate === 1, hideAge: hideAge === 1
})

function readInput(input: unknown): ReadAccessInput {
  const { name, use, kinds, includePrivate, hideAge } = (input ?? {}) as Record<keyof ReadAccessInput, unknown>
  const shortName = typeof name === 'string' ? name.trim().slice(0, 60) : ''
  if (!shortName) throw new Error('Bitte einen Namen für den Zugang eingeben.')
  if (use !== 'programm' && use !== 'kalender') throw new Error('Diese Verwendung gibt es nicht.')
  const wanted: unknown[] = Array.isArray(kinds) ? kinds : []
  if (wanted.length === 0) throw new Error('Bitte mindestens eine Art von Jahrestagen auswählen.')
  if (!wanted.every((kind) => (anniversaryKinds as readonly unknown[]).includes(kind))) {
    throw new Error('Diese Art von Jahrestagen gibt es nicht.')
  }
  return {
    name: shortName, use, kinds: anniversaryKinds.filter((kind) => wanted.includes(kind)),
    includePrivate: includePrivate === true, hideAge: hideAge === true
  }
}

/** Zugänge von Programmen, die Jahrestage lesen. Von den Schlüsseln steht nur die Prüfsumme in der Datei. */
export class ReadGrants {
  constructor(private readonly database: Database.Database) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS read_access (
        id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        name TEXT NOT NULL, purpose TEXT NOT NULL, kinds TEXT NOT NULL, include_private INTEGER NOT NULL, hide_age INTEGER NOT NULL,
        created_at TEXT NOT NULL, used_at TEXT
      );
    `)
  }

  /** Liefert den Schlüssel; danach kennt ihn nur noch das Programm. */
  create(accountId: string, input: unknown): { id: string; key: string } {
    const { name, use, kinds, includePrivate, hideAge } = readInput(input)
    if ((this.database.prepare('SELECT COUNT(*) FROM read_access').pluck().get() as number) >= maxGrants) {
      throw new Error(`Mehr als ${maxGrants} Zugänge sind nicht möglich. Bitte entfernen Sie zuerst einen.`)
    }
    const [id, key] = [randomUUID(), randomToken()]
    this.database.prepare(`
      INSERT INTO read_access (id, token_hash, account_id, name, purpose, kinds, include_private, hide_age, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, hashToken(key), accountId, name, use, JSON.stringify(kinds), Number(includePrivate), Number(hideAge),
      new Date().toISOString())
    return { id, key }
  }

  /** Merkt sich auch den Tag der Benutzung. */
  find(key: string, use: ReadAccessUse): ReadGrant | undefined {
    const row = this.database.prepare(`SELECT ${columns} FROM read_access WHERE token_hash = ? AND purpose = ?`)
      .get(hashToken(key), use) as Row | undefined
    if (!row) return undefined
    const today = new Date().toISOString().slice(0, 10)
    if (row.usedAt !== today) this.database.prepare('UPDATE read_access SET used_at = ? WHERE id = ?').run(today, row.id)
    return { ...toInput(row), id: row.id, accountId: row.accountId }
  }

  /** Wer verwaltet, sieht die Zugänge aller Konten. */
  list(): Array<ReadAccess & { accountId: string }> {
    const rows = this.database.prepare(`
      SELECT ${columns}, accounts.name AS account, read_access.created_at AS createdAt
      FROM read_access JOIN accounts ON accounts.id = account_id ORDER BY read_access.created_at, read_access.rowid
    `).all() as Array<Row & { account: string; createdAt: string }>
    return rows.map((row) => ({
      ...toInput(row), id: row.id, accountId: row.accountId, account: row.account, createdAt: row.createdAt,
      ...(row.usedAt ? { usedAt: row.usedAt } : {})
    }))
  }

  remove(id: unknown): void {
    this.database.prepare('DELETE FROM read_access WHERE id = ?').run(String(id))
  }
}
