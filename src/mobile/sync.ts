import { SyncService, type KeyStore, type SyncStore } from '../main/sync-service'
import { databaseRequests, type Requests } from '../main/requests'
import { exchangeHeader, SyncPlaceError } from '../main/sync-remote'
import { exchangePath, formatConnectionCode, isPairingLink, parsePairingLink, redeemPath } from '../shared/sync-place'
import type { ConflictDecision, SyncSetupResult } from '../shared/types'
import { asMain, packBackup } from './backup'
import { hostFetch, type Host } from './host'
import type { Store } from './requests'

const redeemMs = 20_000

/** Was ein eigenes Gerät mit dem QR-Code vom Server bekommt. */
interface Pairing {
  code: string
  key: Buffer
  settings: unknown
}

/** Löst den Code ein; danach gilt er nicht mehr. */
async function redeem(fetch: ReturnType<typeof hostFetch>, link: string): Promise<Pairing> {
  const { folder, access: token } = parsePairingLink(link)
  let response: Response
  try {
    response = await fetch(folder + redeemPath, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(redeemMs)
    })
  } catch (cause) {
    if (cause instanceof SyncPlaceError) throw cause
    throw new Error('Der Server antwortet nicht. Ist das Handy im selben Netz wie der Server?', { cause })
  }
  const answer = response.headers.has(exchangeHeader)
    ? await response.json().catch(() => undefined) as Record<string, unknown> | undefined : undefined
  if (typeof answer?.error === 'string') throw new Error(answer.error.slice(0, 300))
  if (!response.ok || typeof answer?.access !== 'string' || typeof answer.key !== 'string') {
    throw new Error('Unter dieser Adresse antwortet kein passender Server. Vielleicht braucht er eine neuere Version.')
  }
  return {
    code: formatConnectionCode(folder.slice(0, -exchangePath.length), answer.access), key: Buffer.from(answer.key, 'base64'),
    settings: answer.settings
  }
}

const optional = (password: unknown): string | undefined => password ? String(password) : undefined

/** Ohne brauchbaren Schlüsselspeicher fragt die App nach dem Kennwort; ein Fehler darf den Abgleich nicht anhalten. */
const keysOf = (host: Host): KeyStore => ({
  protect: (text) => host.protect(text).catch(() => undefined),
  reveal: (text) => host.reveal(text).catch(() => undefined)
})

/** Der Geräteabgleich der Android-App. Er kennt nur Server, denn gemeinsame Ordner gibt es auf dem Handy nicht. */
export function mobileSync(store: Store, host: Host): { service: SyncService; requests: Requests } {
  let deviceName: string | undefined
  const files: SyncStore = {
    readConfig: () => store.syncConfig.read(),
    writeConfig: (text) => store.syncConfig.write(text),
    removeConfig: () => store.syncConfig.remove(),
    async backUpDaily() {
      if (!await host.hasDailyBackup()) await host.keepBackup('vor-abgleich-', (await packBackup(store.sqlite3, store.database)).archive)
      // Ältere räumt schon das Ablegen auf.
      return () => undefined
    },
    async backUpBefore() {
      await host.keepBackup('vor-einrichten-', (await packBackup(store.sqlite3, store.database)).archive)
      return 'in dieser App unter „Sicherung“'
    }
  }
  const fetch = hostFetch(host)
  const service = new SyncService({
    database: () => asMain(store.database),
    store: files,
    get deviceName() {
      return deviceName ?? 'Android-Handy'
    },
    keys: keysOf(host),
    fetch
  })
  const requests: Requests = {
    'sync:check': () => service.check(),
    'sync:apply': () => service.apply(),
    'sync:select-server': (code: unknown) => service.selectServer(String(code)),
    'sync:pair': async (link: unknown): Promise<SyncSetupResult> => {
      const { code, key, settings } = await redeem(fetch, String(link))
      await service.selectServer(code)
      const result = await service.join(key)
      await databaseRequests(() => asMain(store.database))['settings:save'](settings)
      return result
    },
    'sync:renew-access': async (code: unknown) =>
      service.renewAccess(isPairingLink(String(code)) ? (await redeem(fetch, String(code))).code : String(code)),
    'sync:set-up': (password: unknown) => service.setUp(String(password)),
    'sync:join': (password: unknown) => service.join(optional(password)),
    'sync:publish': (password: unknown) => service.publishForAll(optional(password)),
    'sync:unlock': (password: unknown) => service.unlock(String(password)),
    'sync:leave': () => service.leave(),
    'sync:remove-device': (device: unknown) => service.removeDevice(String(device)),
    'sync:list-open': () => service.listOpen(),
    'sync:decide': (decision: ConflictDecision) => service.decide(decision)
  }
  return {
    service,
    requests: Object.fromEntries(Object.entries(requests).map(([channel, action]) => [channel, async (...args: unknown[]) => {
      deviceName ??= await host.deviceName().catch(() => undefined)
      return action(...args)
    }]))
  }
}
