import { join } from 'node:path'
import type { AppSettings } from '../shared/types'
import type { Role } from '../shared/roles'
import type { SyncDirectory } from './exchange'

/** Zu jeder Rolle die Gruppe beim Anmeldedienst, geordnet nach Rechten. */
export type RoleGroups = Array<{ role: Role; group: string }>

export interface OidcConfig {
  issuer: string
  clientId: string
  clientSecret: string
  scopes: string
  /** Fehlt, solange der Betreiber keine Gruppen einstellt; dann darf jedes Konto alles. */
  roles?: RoleGroups
}

export interface ServerConfig {
  dataDir: string
  /** Fehlt bei „*“: Node.js nimmt dann IPv6 und IPv4 an, ohne IPv6 im System nur IPv4. */
  address?: string
  port: number
  /** Adresse im Browser, ohne Schrägstrich am Ende. */
  origin: string
  /** Zweite Adresse für den Lesezugang mit Passwort. Ist sie zugleich „aiOrigin“, gibt es dort auch „/mcp“ und die Anmeldung der KI-Programme. */
  guestOrigin?: string
  /** Adresse für KI-Programme. Ohne eigene Angabe dieselbe wie „origin“; fehlt nur bei der Demo. */
  aiOrigin?: string
  /** Weitere erlaubte Rückkehradressen von KI-Programmen, genau wie eingestellt. */
  aiRedirectUris: string[]
  logLevel: AppSettings['logLevel']
  /** Bestimmt, welcher Tag bei den Jahrestagen heute ist. */
  timeZone: string
  backupDir?: string
  mediaDir?: string
  /** Ort des Geräteabgleichs; fehlt nur bei der Demo. */
  syncDir?: SyncDirectory
  /** Fehlt nur bei der Demo; ohne Anmeldung startet der Server sonst nicht. */
  oidc?: OidcConfig
  /** Dateien mit den Stammbäumen der Demo, der erste zu Beginn. Sie hat keine Anmeldung und behält nichts. */
  demoFiles?: string[]
}

const defaultDemoFiles = ['demo/mittelerde.ged', 'demo/star-wars.ged', 'demo/game-of-thrones.ged']

function readDemoFiles(env: Record<string, string | undefined>): string[] {
  const files = (env['DEMO_FILE'] ?? '').split(',').map((file) => file.trim()).filter(Boolean)
  return files.length > 0 ? files : defaultDemoFiles
}

const isLocal = ({ hostname }: URL): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)

/** Verschlüsselt oder auf dem eigenen Computer. */
export const isSafeOrigin = (url: URL): boolean => url.protocol === 'https:' || isLocal(url)

function parseUrl(name: string, value: string): URL {
  if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(`${name} ist keine gültige Adresse.`)
  }
  return new URL(value)
}

function parseOrigin(name: string, value: string): URL {
  const url = parseUrl(name, value)
  if (url.pathname !== '/' || url.search || url.hash) throw new Error(`${name} darf keinen Pfad enthalten.`)
  return url
}

/** Beide Adressen teilen sich die Art der Cookies, deshalb müssen beide verschlüsselt sein oder keine. */
function readGuestOrigin(env: NodeJS.ProcessEnv, origin: URL): string | undefined {
  const value = env['GUEST_ORIGIN']?.trim()
  if (!value) return undefined
  const url = parseOrigin('GUEST_ORIGIN', value)
  if (url.protocol !== origin.protocol) throw new Error('GUEST_ORIGIN und ORIGIN müssen beide mit https:// beginnen.')
  if (url.host === origin.host) throw new Error('GUEST_ORIGIN muss eine andere Adresse nennen als ORIGIN.')
  return url.origin
}

/** Hier gehen Zugänge über die Leitung, deshalb nur verschlüsselt. */
function readAiOrigin(env: NodeJS.ProcessEnv, origin: URL): string {
  const value = env['AI_ORIGIN']?.trim()
  // Ob „ORIGIN“ verschlüsselt ist, zählt erst beim Einschalten; der Server soll ohne KI-Zugang wie bisher starten.
  if (!value) return origin.origin
  const url = parseOrigin('AI_ORIGIN', value)
  if (!isSafeOrigin(url)) throw new Error('AI_ORIGIN muss mit https:// beginnen.')
  return url.origin
}

function readAiRedirectUris(env: NodeJS.ProcessEnv): string[] {
  const uris = (env['AI_REDIRECT_URIS'] ?? '').split(',').map((uri) => uri.trim()).filter(Boolean)
  for (const uri of uris) {
    const { protocol, hash, username, password } = parseUrl('AI_REDIRECT_URIS', uri)
    if (protocol !== 'https:' || hash || username || password) {
      throw new Error('AI_REDIRECT_URIS darf nur vollständige Adressen mit https:// enthalten.')
    }
  }
  return uris
}

function readRoles(env: NodeJS.ProcessEnv): RoleGroups | undefined {
  const names: Array<[Role, string]> = [
    ['admin', 'ROLE_ADMIN_GROUP'], ['editor', 'ROLE_EDITOR_GROUP'], ['viewer', 'ROLE_VIEWER_GROUP']
  ]
  const roles = names.flatMap(([role, name]) => {
    const group = env[name]?.trim()
    return group ? [{ role, group }] : []
  })
  if (roles.length === 0) return undefined
  if (roles[0].role !== 'admin') {
    throw new Error('ROLE_ADMIN_GROUP fehlt. Ohne diese Gruppe könnte niemand den Server verwalten.')
  }
  if (new Set(roles.map(({ group }) => group)).size < roles.length) {
    throw new Error('ROLE_ADMIN_GROUP, ROLE_EDITOR_GROUP und ROLE_VIEWER_GROUP müssen verschiedene Gruppen nennen.')
  }
  return roles
}

export function readOidc(env: NodeJS.ProcessEnv): OidcConfig {
  const missing = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'].filter((name) => !env[name]?.trim())
  if (missing.length > 0) {
    throw new Error(`Ohne Anmeldung startet der Server nicht. Es fehlt: ${missing.join(', ')}.`)
  }
  const issuer = parseUrl('OIDC_ISSUER', env['OIDC_ISSUER']!.trim())
  if (issuer.protocol !== 'https:' && !isLocal(issuer)) throw new Error('OIDC_ISSUER muss mit https:// beginnen.')
  const roles = readRoles(env)
  return {
    issuer: issuer.href.replace(/\/+$/, ''),
    clientId: env['OIDC_CLIENT_ID']!.trim(),
    clientSecret: env['OIDC_CLIENT_SECRET']!.trim(),
    scopes: env['OIDC_SCOPES']?.trim() || (roles ? 'openid profile groups' : 'openid profile'),
    ...(roles ? { roles } : {})
  }
}

function readTimeZone(env: NodeJS.ProcessEnv): string {
  const timeZone = env['TZ']?.trim() || 'Europe/Berlin'
  try {
    new Intl.DateTimeFormat('de-DE', { timeZone })
  } catch {
    throw new Error('TZ ist keine bekannte Zeitzone.')
  }
  return timeZone
}

export function readConfig(env: NodeJS.ProcessEnv): ServerConfig {
  const address = env['LISTEN_ADDRESS']?.trim() || '127.0.0.1'
  const port = Number(env['PORT']?.trim() || 8080)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT ist ungültig.')
  const logLevel = env['LOG_LEVEL']?.trim() || 'all'
  if (logLevel !== 'all' && logLevel !== 'errors' && logLevel !== 'off') {
    throw new Error('LOG_LEVEL muss „all“, „errors“ oder „off“ sein.')
  }
  const demo = env['DEMO']?.trim() === '1'
  const origin = parseOrigin('ORIGIN', env['ORIGIN']?.trim() || `http://localhost:${port}`)
  const guestOrigin = demo ? undefined : readGuestOrigin(env, origin)
  const dataDir = env['DATA_DIR']?.trim() || '/var/lib/ancestry-bonsai'
  const syncDir = env['SYNC_DIR']?.trim()
  return {
    dataDir,
    ...(address === '*' ? {} : { address }),
    port,
    origin: origin.origin,
    ...(guestOrigin ? { guestOrigin } : {}),
    ...(demo ? {} : { aiOrigin: readAiOrigin(env, origin) }),
    aiRedirectUris: demo ? [] : readAiRedirectUris(env),
    logLevel,
    timeZone: readTimeZone(env),
    ...(env['BACKUP_DIR']?.trim() ? { backupDir: env['BACKUP_DIR'].trim() } : {}),
    ...(env['MEDIA_DIR']?.trim() ? { mediaDir: env['MEDIA_DIR'].trim() } : {}),
    ...(demo ? {} : { syncDir: syncDir ? { path: syncDir, shared: true } : { path: join(dataDir, 'abgleich'), shared: false } }),
    ...(demo ? { demoFiles: readDemoFiles(env) } : { oidc: readOidc(env) })
  }
}
