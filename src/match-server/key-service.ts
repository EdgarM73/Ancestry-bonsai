import type Database from 'better-sqlite3'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { answerKeyRequest, createMatchKeys, keyBatchSize, type MatchKeys } from '../shared/person-match-key'
import {
  encodeKeyAnswer, formatPublicKey, matchPaths, parsePublicKey, pointBytes, splitPoints
} from '../shared/person-match-remote'
import { Accesses, openServiceDatabase, ServiceError, type ServiceHandler } from './service'

const quotaDays = 30
const dayMs = 24 * 60 * 60 * 1000

/**
 * Ein Bestand mit 5.000 Personen braucht beim ersten Mal gut 90.000 Werte. Weniger schlösse größere Stammbäume aus,
 * mehr erleichtert das Ausprobieren.
 */
export const defaultQuota = 150_000

export interface KeyServiceConfig {
  dataDir: string
  /** Werte je Zugang in 30 Tagen. */
  quota: number
}

/** Rechnet den geheimen Schlüssel ein, ohne Merkmale oder Kennzeichen zu sehen. */
export class KeyService {
  readonly database: Database.Database
  readonly accesses: Accesses
  private readonly keys: MatchKeys

  constructor(private readonly config: KeyServiceConfig, private readonly now: () => number = Date.now) {
    this.database = openServiceDatabase(config.dataDir, 'schluesseldienst.sqlite')
    try {
      this.accesses = new Accesses(this.database)
      this.database.exec(`
        CREATE TABLE IF NOT EXISTS usage (
          account INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, day INTEGER NOT NULL, amount INTEGER NOT NULL,
          PRIMARY KEY (account, day)
        );
        CREATE TABLE IF NOT EXISTS key_check (id INTEGER PRIMARY KEY CHECK (id = 1), public_key TEXT NOT NULL);
      `)
      this.keys = this.loadKeys()
    } catch (error) {
      this.database.close()
      throw error
    }
  }

  get publicKey(): string {
    return formatPublicKey(this.keys.publicKey)
  }

  /**
   * Legt den Schlüssel nur beim allerersten Start an. Ein stillschweigend neuer Schlüssel machte alle hochgeladenen
   * Kennzeichen wertlos, ohne dass es jemand bemerkt.
   */
  private loadKeys(): MatchKeys {
    const file = join(this.config.dataDir, 'schluessel.json')
    const known = (this.database.prepare('SELECT public_key AS publicKey FROM key_check').get() as
      { publicKey: string } | undefined)?.publicKey
    if (!existsSync(file)) {
      if (known) throw new Error('Die Datei schluessel.json fehlt. Bitte aus der Sicherung zurückholen.')
      const keys = createMatchKeys()
      const text = JSON.stringify({ geheim: formatPublicKey(keys.secretKey), oeffentlich: formatPublicKey(keys.publicKey) })
      writeFileSync(file, `${text}\n`, { flag: 'wx', mode: 0o600 })
    }
    let keys: MatchKeys
    try {
      const { geheim, oeffentlich } = JSON.parse(readFileSync(file, 'utf8'))
      keys = { secretKey: parsePublicKey(geheim), publicKey: parsePublicKey(oeffentlich) }
    } catch {
      throw new Error('Die Datei schluessel.json ist unlesbar. Bitte aus der Sicherung zurückholen.')
    }
    const publicKey = formatPublicKey(keys.publicKey)
    if (known && known !== publicKey) throw new Error('Die Datei schluessel.json enthält einen anderen Schlüssel als bisher.')
    if (!known) this.database.prepare('INSERT INTO key_check (id, public_key) VALUES (1, ?)').run(publicKey)
    return keys
  }

  private free(account: number): number {
    const since = Math.floor(this.now() / dayMs) - quotaDays
    const { used } = this.database.prepare('SELECT COALESCE(SUM(amount), 0) AS used FROM usage WHERE account = ? AND day > ?')
      .get(account, since) as { used: number }
    return Math.max(0, this.config.quota - used)
  }

  /** Zählt vor dem Rechnen, sonst ließe sich die Grenze mit gleichzeitigen oder ungültigen Anfragen umgehen. */
  private charge(account: number, amount: number): void {
    if (amount > this.free(account)) {
      throw new ServiceError(429, `Das Kontingent von ${this.config.quota} Merkmalen in ${quotaDays} Tagen ist erschöpft. `
        + 'Bitte versuchen Sie es an einem anderen Tag wieder.')
    }
    const day = Math.floor(this.now() / dayMs)
    this.database.transaction(() => {
      this.database.prepare('DELETE FROM usage WHERE day <= ?').run(day - quotaDays)
      this.database.prepare(`INSERT INTO usage (account, day, amount) VALUES (?, ?, ?)
        ON CONFLICT (account, day) DO UPDATE SET amount = amount + excluded.amount`).run(account, day, amount)
    })()
  }

  readonly handle: ServiceHandler = async ({ account, method, path, readBody }) => {
    if (path === matchPaths.quota && method === 'GET') return { limit: this.config.quota, free: this.free(account) }
    if (path !== matchPaths.evaluate || method !== 'POST') return undefined
    const bytes = await readBody(keyBatchSize * pointBytes)
    if (bytes.length === 0 || bytes.length % pointBytes !== 0) throw new ServiceError(400, 'Die Anfrage hat eine ungültige Größe.')
    const blinded = splitPoints(bytes)
    this.charge(account, blinded.length)
    try {
      return Buffer.from(encodeKeyAnswer(answerKeyRequest(this.keys, blinded)))
    } catch {
      throw new ServiceError(400, 'Die Anfrage enthält ungültige Werte.')
    }
  }
}
