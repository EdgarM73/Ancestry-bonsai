import { join } from 'node:path'
import type { AppSettings } from '../shared/types'
import type { SyncDirectory } from './exchange'

export interface OidcConfig {
  issuer: string
  clientId: string
  clientSecret: string
  scopes: string
}

export interface ServerConfig {
  dataDir: string
  /** Fehlt bei „*“: Node.js nimmt dann IPv6 und IPv4 an, ohne IPv6 im System nur IPv4. */
  address?: string
  port: number
  /** Adresse im Browser, ohne Schrägstrich am Ende. */
  origin: string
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

function readOidc(env: NodeJS.ProcessEnv): OidcConfig {
  const missing = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'].filter((name) => !env[name]?.trim())
  if (missing.length > 0) {
    throw new Error(`Ohne Anmeldung startet der Server nicht. Es fehlt: ${missing.join(', ')}.`)
  }
  const issuer = parseUrl('OIDC_ISSUER', env['OIDC_ISSUER']!.trim())
  if (issuer.protocol !== 'https:' && !isLocal(issuer)) throw new Error('OIDC_ISSUER muss mit https:// beginnen.')
  return {
    issuer: issuer.href.replace(/\/+$/, ''),
    clientId: env['OIDC_CLIENT_ID']!.trim(),
    clientSecret: env['OIDC_CLIENT_SECRET']!.trim(),
    scopes: env['OIDC_SCOPES']?.trim() || 'openid profile'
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
  const origin = parseUrl('ORIGIN', env['ORIGIN']?.trim() || `http://localhost:${port}`)
  if (origin.pathname !== '/' || origin.search || origin.hash) throw new Error('ORIGIN darf keinen Pfad enthalten.')
  const dataDir = env['DATA_DIR']?.trim() || '/var/lib/ancestry-bonsai'
  const syncDir = env['SYNC_DIR']?.trim()
  return {
    dataDir,
    ...(address === '*' ? {} : { address }),
    port,
    origin: origin.origin,
    logLevel,
    ...(env['BACKUP_DIR']?.trim() ? { backupDir: env['BACKUP_DIR'].trim() } : {}),
    ...(env['MEDIA_DIR']?.trim() ? { mediaDir: env['MEDIA_DIR'].trim() } : {}),
    ...(demo ? {} : { syncDir: syncDir ? { path: syncDir, shared: true } : { path: join(dataDir, 'abgleich'), shared: false } }),
    ...(demo ? { demoFile: env['DEMO_FILE']?.trim() || 'demo/mittelerde.ged' } : { oidc: readOidc(env) })
  }
}
