import Database from 'better-sqlite3'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { EventLog } from '../main/event-log'
import { errorMessage } from '../shared/error-message'

export class ServiceError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export interface AccessInfo {
  id: number
  /** Nur für den Betreiber, damit er den Zugang wiedererkennt. */
  name: string
  createdAt: string
  usedAt: string | null
}

const hashAccess = (access: string): string => createHash('sha256').update(access).digest('hex')

/**
 * Zugänge eines Dienstes. Es gibt sie nur auf Einladung des Betreibers, und jeder Dienst hat seine eigenen: Mit dem
 * Zugang zum einen lässt sich beim anderen nichts anfangen.
 */
export class Accesses {
  constructor(private readonly database: Database.Database) {
    database.exec(`CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, access_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL, used_at TEXT
    )`)
  }

  /** Der Zugang ist nur jetzt bekannt; gespeichert wird sein Prüfwert. */
  create(input: string): string {
    const name = input.trim()
    if (!name || name.length > 100) throw new ServiceError(400, 'Bitte einen Namen mit höchstens 100 Zeichen angeben.')
    const access = randomBytes(32).toString('base64url')
    this.database.prepare('INSERT INTO accounts (name, access_hash, created_at) VALUES (?, ?, ?)')
      .run(name, hashAccess(access), new Date().toISOString())
    return access
  }

  list(): AccessInfo[] {
    return this.database.prepare('SELECT id, name, created_at AS createdAt, used_at AS usedAt FROM accounts ORDER BY id')
      .all() as AccessInfo[]
  }

  /** Alles, was zum Konto gehört, löscht die Datenbank mit. */
  remove(id: number): void {
    if (this.database.prepare('DELETE FROM accounts WHERE id = ?').run(id).changes === 0) {
      throw new Error('Diesen Zugang gibt es nicht.')
    }
  }

  find(access: string | undefined): number | undefined {
    if (!access) return undefined
    const row = this.database.prepare('SELECT id, used_at AS usedAt FROM accounts WHERE access_hash = ?')
      .get(hashAccess(access)) as { id: number; usedAt: string | null } | undefined
    const today = new Date().toISOString().slice(0, 10)
    if (row && row.usedAt !== today) this.database.prepare('UPDATE accounts SET used_at = ? WHERE id = ?').run(today, row.id)
    return row?.id
  }
}

export function openServiceDatabase(folder: string, fileName: string): Database.Database {
  mkdirSync(folder, { recursive: true })
  const database = new Database(join(folder, fileName))
  database.pragma('journal_mode = WAL')
  database.pragma('foreign_keys = ON')
  // Gelöschtes soll auch in der Datei nicht lesbar bleiben.
  database.pragma('secure_delete = ON')
  return database
}

export interface ServiceRequest {
  account: number
  method: string
  path: string
  query: URLSearchParams
  headers: IncomingMessage['headers']
  readBody: (limit: number) => Promise<Buffer>
}

/** Buffer geht als Bytes hinaus, alles andere als JSON; undefined heißt: Diese Adresse gibt es nicht. */
export type ServiceHandler = (request: ServiceRequest) => unknown

export interface ServiceOptions {
  /** Fehlt bei „*“. */
  address?: string
  port: number
  log: EventLog
}

export interface RunningService {
  port: number
  close: () => Promise<void>
}

export async function readBody(request: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > limit) throw new ServiceError(413, 'Die Anfrage ist zu groß.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function runService(
  name: string, database: Database.Database, accesses: Accesses, handle: ServiceHandler, { address, port, log }: ServiceOptions
): Promise<RunningService> {
  const server = createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Cache-Control', 'no-store')
    const send = (status: number, body: unknown): void => {
      const bytes = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body ?? null))
      response.writeHead(status, {
        'Content-Type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json; charset=utf-8',
        'Content-Length': bytes.length
      }).end(bytes)
    }
    try {
      const target = request.url ?? '/'
      if (!target.startsWith('/') || !URL.canParse(`http://dienst${target}`)) throw new ServiceError(400, 'Ungültige Adresse.')
      const url = new URL(`http://dienst${target}`)
      if (url.pathname === '/health') {
        database.prepare('SELECT 1').get()
        send(200, 'ok')
        return
      }
      const account = accesses.find(request.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1])
      // Nicht 401: Öffentliche Proxys zählen das oft als Angriff und sperren die ganze Internetadresse.
      if (account === undefined) throw new ServiceError(403, 'Dieser Zugang gilt nicht. Bitte wenden Sie sich an den Betreiber.')
      const answer = await handle({
        account, method: request.method ?? 'GET', path: url.pathname, query: url.searchParams, headers: request.headers,
        readBody: (limit) => readBody(request, limit)
      })
      if (answer === undefined) throw new ServiceError(404, 'Diese Adresse gibt es nicht.')
      send(200, answer)
    } catch (error) {
      if (!(error instanceof ServiceError)) log.failure(name, 'request', error)
      if (response.headersSent) {
        response.destroy()
        return
      }
      const status = error instanceof ServiceError ? error.status : 500
      if (status === 413) response.setHeader('Connection', 'close')
      send(status, { error: error instanceof ServiceError ? errorMessage(error) : 'Der Dienst hat gerade ein Problem.' })
    }
  })
  // Zwischen zwei Anfragen rechnet das Gerät. Mit der Vorgabe von fünf Sekunden träfe die nächste bei langsamen Geräten
  // auf eine Verbindung, die gerade geschlossen wird.
  server.keepAliveTimeout = 75_000
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, address, resolve)
  })
  log.success(name, 'start')
  return {
    port: (server.address() as AddressInfo).port,
    close: async () => {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeIdleConnections()
      // Laufende Anfragen bekommen kurz Zeit; Docker wartet selbst nur zehn Sekunden.
      const timer = setTimeout(() => server.closeAllConnections(), 5000)
      await closed
      clearTimeout(timer)
      database.close()
      log.success(name, 'quit')
    }
  }
}
