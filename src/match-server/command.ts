import { EventLog } from '../main/event-log'
import { readOidc } from '../server/config'
import { formatInvitation } from '../shared/person-match-remote'
import { startAdmin, type AdminOptions } from './admin'
import { exchangeServiceTexts, keyServiceTexts } from './admin-pages'
import { exchangeDefaults, ExchangeService } from './exchange-service'
import { defaultQuota, KeyService } from './key-service'
import { runService, type RunningService } from './service'

export const usage = `Aufruf: node main.mjs <schluessel|austausch> [Befehl]
  ohne Befehl         Dienst starten
  einladen <Name>     Zugang anlegen und Einladung ausgeben
  liste               Zugänge anzeigen
  entfernen <Nummer>  Zugang und alles, was dazu gehört, löschen
nur „schluessel“:
  oeffentlich         öffentlichen Schlüssel ausgeben, für PUBLIC_KEY des Austauschservers
nur „austausch“:
  leeren              alle Kennzeichen löschen, nötig nach einem neuen Schlüssel oder neuen Regeln`

function readNumber(env: NodeJS.ProcessEnv, name: string, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  const text = env[name]?.trim()
  const value = text ? Number(text) : fallback
  if (!Number.isInteger(value) || value < (name.endsWith('PORT') ? 0 : 1) || value > max) throw new Error(`${name} ist ungültig.`)
  return value
}

function readOrigin(env: NodeJS.ProcessEnv, name = 'ORIGIN'): string {
  const value = env[name]?.trim() ?? ''
  const url = URL.canParse(value) ? new URL(value) : undefined
  if (!url || !/^https?:$/.test(url.protocol) || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} muss eine Adresse ohne Pfad nennen, zum Beispiel https://abgleich.example.org.`)
  }
  return url.origin
}

/** Ohne ADMIN_ORIGIN gibt es keine Verwaltungsseite; mit ihr sind Anmeldedienst und Gruppe Pflicht. */
function readAdmin(env: NodeJS.ProcessEnv): Pick<AdminOptions, 'origin' | 'port' | 'group' | 'oidc'> & { serviceOrigin: string } | undefined {
  if (!env['ADMIN_ORIGIN']?.trim()) return undefined
  const [origin, serviceOrigin] = [readOrigin(env, 'ADMIN_ORIGIN'), readOrigin(env)]
  if (origin === serviceOrigin) throw new Error('ADMIN_ORIGIN muss eine andere Adresse nennen als ORIGIN.')
  const oidc = readOidc({ ...env, ROLE_EDITOR_GROUP: '', ROLE_VIEWER_GROUP: '' })
  const group = oidc.roles?.[0].group
  if (!group) throw new Error('ROLE_ADMIN_GROUP fehlt. Sonst dürfte jedes Konto Einladungen ausstellen.')
  return { origin, serviceOrigin, port: readNumber(env, 'ADMIN_PORT', 8081, 65535), group, oidc }
}

function openService(name: string | undefined, env: NodeJS.ProcessEnv, clear: boolean): KeyService | ExchangeService {
  const dataDir = env['DATA_DIR']?.trim()
  if (!dataDir) throw new Error('DATA_DIR fehlt.')
  if (name === 'schluessel') return new KeyService({ dataDir, quota: readNumber(env, 'QUOTA', defaultQuota) })
  const publicKey = env['PUBLIC_KEY']?.trim()
  if (!publicKey) throw new Error('PUBLIC_KEY fehlt. Der Schlüsseldienst gibt ihn mit dem Befehl „oeffentlich“ aus.')
  return new ExchangeService({
    dataDir, publicKey, maxEntries: readNumber(env, 'MAX_ENTRIES', exchangeDefaults.maxEntries, 50_000),
    uploadsPerDay: readNumber(env, 'UPLOADS_PER_DAY', exchangeDefaults.uploadsPerDay)
  }, clear)
}

/** Führt einen Befehl des Betreibers aus oder startet den Dienst; nur dann gibt es ein Ergebnis. */
export async function runCommand(
  args: string[], env: NodeJS.ProcessEnv, print: (line: string) => void
): Promise<RunningService | undefined> {
  const [name, command, value, ...rest] = args
  const isKey = name === 'schluessel'
  const allowed = [undefined, 'einladen', 'liste', 'entfernen', isKey ? 'oeffentlich' : 'leeren']
  const needsValue = command === 'einladen' || command === 'entfernen'
  if ((!isKey && name !== 'austausch') || !allowed.includes(command) || rest.length > 0 || needsValue !== (value !== undefined)) {
    throw new Error(usage)
  }
  const origin = command === 'einladen' ? readOrigin(env) : ''
  const admin = command === undefined ? readAdmin(env) : undefined
  const service = openService(name, env, command === 'leeren')
  const invite = (serviceOrigin: string, person: string): string => formatInvitation({
    origin: serviceOrigin, access: service.accesses.create(person),
    ...(service instanceof KeyService ? { publicKey: service.publicKey } : {})
  })
  if (command === undefined) {
    const log = new EventLog('', print)
    const address = env['LISTEN_ADDRESS']?.trim() || '127.0.0.1'
    try {
      const listen = address === '*' ? {} : { address }
      const port = readNumber(env, 'PORT', 8080, 65535)
      const page = admin && await startAdmin({
        ...admin, ...listen, log, accesses: service.accesses, invite: (person) => invite(admin.serviceOrigin, person),
        texts: service instanceof KeyService ? keyServiceTexts(service.publicKey) : exchangeServiceTexts
      })
      try {
        const running = await runService(isKey ? 'key' : 'exchange', service.database, service.accesses, service.handle, {
          ...listen, port, log
        })
        return page ? { ...running, close: () => page.close().then(running.close) } : running
      } catch (error) {
        await page?.close()
        throw error
      }
    } catch (error) {
      service.database.close()
      throw error
    }
  }
  try {
    if (command === 'einladen') {
      print(invite(origin, value))
    } else if (command === 'liste') {
      for (const { id, name: person, createdAt, usedAt } of service.accesses.list()) {
        print(`${id}\t${person}\tseit ${createdAt.slice(0, 10)}\t${usedAt ? `zuletzt ${usedAt}` : 'noch nie benutzt'}`)
      }
    } else if (command === 'entfernen') {
      service.accesses.remove(Number(value))
      print('Der Zugang ist entfernt.')
    } else if (service instanceof KeyService) print(service.publicKey)
    else print('Alle Kennzeichen und Zustimmungen sind gelöscht. Die Zugänge bestehen weiter.')
  } finally {
    service.database.close()
  }
  return undefined
}

