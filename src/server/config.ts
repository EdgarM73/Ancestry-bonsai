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
  /** Zweite Adresse, über die nur der Lesezugang mit Passwort geht. */
  guestOrigin?: string
  logLevel: AppSettings['logLevel']
  backupDir?: string
  mediaDir?: string
  /** Ort des Geräteabgleichs; fehlt nur bei der Demo. */
  syncDir?: SyncDirectory
  /** Fehlt nur bei der Demo; ohne Anmeldung startet der Server sonst nicht. */
  oidc?: OidcConfig
  /** Datei mit dem Stammbaum der Demo. Diese hat keine Anmeldung und behält nichts. */
  demoFile?: string
}

const isLocal = ({ hostname }: URL): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)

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

function readOidc(env: NodeJS.ProcessEnv): OidcConfig {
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
    logLevel,
    ...(env['BACKUP_DIR']?.trim() ? { backupDir: env['BACKUP_DIR'].trim() } : {}),
    ...(env['MEDIA_DIR']?.trim() ? { mediaDir: env['MEDIA_DIR'].trim() } : {}),
    ...(demo ? {} : { syncDir: syncDir ? { path: syncDir, shared: true } : { path: join(dataDir, 'abgleich'), shared: false } }),
    ...(demo ? { demoFile: env['DEMO_FILE']?.trim() || 'demo/mittelerde.ged' } : { oidc: readOidc(env) })
  }
}
