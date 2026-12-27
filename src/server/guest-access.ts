import type Database from 'better-sqlite3'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { GuestAccessStatus } from '../shared/types'
import { minPasswordLength } from '../shared/guest-access'

type Status = Omit<GuestAccessStatus, 'url'>

const sessionMs = 7 * 24 * 60 * 60 * 1000
/** Gilt für alle zusammen: Hinter einem Reverse Proxy kennt der Server die Adresse der Besucher nicht verlässlich. */
export const guestLimits = { failures: 20, windowMs: 15 * 60 * 1000 }

export class TooManyAttempts extends Error {}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')
/** Handys hängen gern ein Leerzeichen an, und Umlaute kommen in zwei Schreibweisen vor. */
const clean = (password: unknown): string => typeof password === 'string' ? password.normalize('NFC').trim() : ''

const derive = (password: string, salt: string): Promise<Buffer> => new Promise((resolve, reject) => {
  scrypt(password, Buffer.from(salt, 'base64'), 32, { N: 16384, r: 8, p: 5 }, (error, key) => {
    if (error) reject(error)
    else resolve(key)
  })
})

/** Der Lesezugang mit einem gemeinsamen Passwort, ohne Konto beim Anmeldedienst. */
export class GuestAccess {
  private attempts: number[] = []

  constructor(private readonly database: Database.Database, private readonly now: () => number = Date.now) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS guest_access (
        id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL, password_hash TEXT NOT NULL, changed_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS guest_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    `)
  }

  private read(): { salt: string; hash: string; changedAt: string } | undefined {
    return this.database.prepare('SELECT salt, password_hash AS hash, changed_at AS changedAt FROM guest_access')
      .get() as { salt: string; hash: string; changedAt: string } | undefined
  }

  get status(): Status {
    const row = this.read()
    return row ? { enabled: true, changedAt: row.changedAt } : { enabled: false }
  }

  /** Schaltet den Zugang ein oder ändert das Passwort. Beides meldet alle Besucher ab. */
  async setPassword(input: unknown): Promise<Status> {
    const password = clean(input)
    if (password.length < minPasswordLength) {
      throw new Error(`Das Passwort braucht mindestens ${minPasswordLength} Zeichen.`)
    }
    const salt = randomBytes(16).toString('base64')
    const hash = (await derive(password, salt)).toString('base64')
    this.database.transaction(() => {
      this.database.prepare('INSERT OR REPLACE INTO guest_access (id, salt, password_hash, changed_at) VALUES (1, ?, ?, ?)')
        .run(salt, hash, new Date(this.now()).toISOString())
      this.database.prepare('DELETE FROM guest_sessions').run()
    })()
    this.attempts = []
    return this.status
  }

  remove(): Status {
    this.database.transaction(() => {
      this.database.prepare('DELETE FROM guest_access').run()
      this.database.prepare('DELETE FROM guest_sessions').run()
    })()
    return this.status
  }

  /** Liefert die Kennung der Anmeldung oder nichts, wenn das Passwort nicht stimmt. */
  async signIn(input: unknown): Promise<string | undefined> {
    const stored = this.read()
    if (!stored) return undefined
    const time = this.now()
    this.attempts = this.attempts.filter((attempt) => attempt > time - guestLimits.windowMs)
    if (this.attempts.length >= guestLimits.failures) {
      throw new TooManyAttempts('Es gab zu viele Fehlversuche. Bitte versuchen Sie es in einer Viertelstunde noch einmal.')
    }
    // Vor der Prüfung gezählt, sonst ließe sich die Grenze mit gleichzeitigen Versuchen umgehen.
    this.attempts.push(time)
    const key = await derive(clean(input).slice(0, 1000), stored.salt)
    if (!timingSafeEqual(key, Buffer.from(stored.hash, 'base64'))) return undefined
    const counted = this.attempts.indexOf(time)
    if (counted >= 0) this.attempts.splice(counted, 1)
    // Inzwischen kann jemand das Passwort geändert oder den Zugang ausgeschaltet haben.
    if (this.read()?.hash !== stored.hash) return undefined
    const token = randomBytes(32).toString('base64url')
    this.database.prepare('DELETE FROM guest_sessions WHERE expires_at <= ?').run(time)
    this.database.prepare('INSERT INTO guest_sessions (token_hash, expires_at) VALUES (?, ?)')
      .run(hashToken(token), time + sessionMs)
    return token
  }

  isSignedIn(token: string | undefined): boolean {
    return token !== undefined && this.database.prepare(
      'SELECT 1 FROM guest_sessions WHERE token_hash = ? AND expires_at > ?').get(hashToken(token), this.now()) !== undefined
  }

  signOut(token: string): void {
    this.database.prepare('DELETE FROM guest_sessions WHERE token_hash = ?').run(hashToken(token))
  }
}
