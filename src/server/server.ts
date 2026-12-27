import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { errorMessage } from '../shared/error-message'
import { EventLog } from '../main/event-log'
import { maxFileBytes } from '../main/sync-files'
import { exchangeHeader } from '../main/sync-remote'
import { isAllowed, requiredRole, type Role } from '../shared/roles'
import { guestPath } from '../shared/guest-access'
import { defaultSettings } from '../shared/settings'
import type { GuestAccessStatus } from '../shared/types'
import { exchangePath, formatConnectionCode } from '../shared/sync-place'
import { Accounts, sessionDays, type Account } from './accounts'
import type { ServerConfig } from './config'
import { demoLimits, DemoTrees } from './demo'
import { answerExchange } from './exchange'
import { TooManyAttempts } from './guest-access'
import { callbackPath, OidcLogin } from './oidc'
import { ChangedElsewhere, Tree } from './tree'

const maxRequest = 10 * 1024 * 1024
const maxUpload = 100 * 1024 * 1024
const dayMs = 24 * 60 * 60 * 1000

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png'
}

export const contentSecurityPolicy = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
  + "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

class SignedOut extends HttpError {}

function readCookies(request: IncomingMessage): Map<string, string> {
  return new Map((request.headers.cookie ?? '').split(';').map((entry) => {
    const [name, ...value] = entry.trim().split('=')
    return [name, value.join('=')] as const
  }))
}

async function readBody(request: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, 'Die Datei ist zu groß.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

/** Nur diese Dateien liefert der Server aus; ein Pfad aus einer Anfrage erreicht das Dateisystem nie. */
function readPublicFiles(folder: string): Map<string, { type: string; body: Buffer }> {
  return new Map(readdirSync(folder, { recursive: true, withFileTypes: true }).flatMap((entry) => {
    const type = contentTypes[extname(entry.name)]
    if (!entry.isFile() || !type) return []
    const file = join(entry.parentPath, entry.name)
    return [[file.slice(folder.length).replaceAll('\\', '/').replace(/^\/?/, '/'), { type, body: readFileSync(file) }]]
  }))
}

/** Die Seite mit dem Passwortfeld darf als einzige ein Formular absenden, und nur an diesen Server. */
const guestPagePolicy = contentSecurityPolicy.replace("form-action 'none'", "form-action 'self'")

/** „content“ ist HTML und enthält deshalb nur feste Texte. */
function simplePage(title: string, content: string): string {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} – Ancestry Bonsai</title>
<link rel="stylesheet" href="/anmeldung.css"></head>
<body><h1>Ancestry Bonsai</h1>${content}</body></html>`
}

const messagePage = (title: string, message: string, link = '/login'): string =>
  simplePage(title, `<p>${message}</p><p><a href="${link}">Anmelden</a></p>`)

const guestPage = (visiting: boolean, problem?: string): string => simplePage('Stammbaum ansehen', `<p>Mit dem Passwort, das Sie bekommen haben, können Sie den
Stammbaum ansehen.</p>${problem ? `<p role="alert">${problem}</p>` : ''}
<form method="post" action="${guestPath}"><label for="password">Passwort</label>
<input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Stammbaum ansehen</button></form>${visiting ? '' : '\n<p><a href="/login">Mit eigenem Konto anmelden</a></p>'}`)

export interface RunningServer {
  server: Server
  port: number
  close: () => Promise<void>
}

export async function startServer(
  config: ServerConfig, publicDir: string, writeLog: (line: string) => void = console.log
): Promise<RunningServer> {
  const log = new EventLog('', writeLog)
  log.level = config.logLevel
  const files = readPublicFiles(publicDir)
  const page = files.get('/server.html')
  if (!page) throw new Error('Die Oberfläche fehlt. Bitte zuerst bauen.')

  let accounts: Accounts | undefined
  if (config.oidc) {
    mkdirSync(config.dataDir, { recursive: true })
    accounts = new Accounts(join(config.dataDir, 'konten.sqlite'), config.oidc.roles)
  }
  const demo = config.demoFile ? await DemoTrees.load(config, log) : undefined
  const tree = demo ? undefined : new Tree(config, log, accounts)
  const isHealthy = (): boolean => tree?.isHealthy() ?? true
  const login = config.oidc && new OidcLogin(config.oidc, config.origin)

  const secure = config.origin.startsWith('https:')
  // „__Host-“ verhindert, dass eine andere Anwendung derselben Domain das Cookie setzt.
  const [sessionCookie, loginCookie, demoCookie, guestCookie] = ['bonsai-session', 'bonsai-login', 'bonsai-demo', 'bonsai-gast']
    .map((name) => secure ? `__Host-${name}` : name)
  const cookie = (name: string, value: string, maxAge: number): string =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`

  function send(response: ServerResponse, status: number, type: string, body: string | Buffer): void {
    response.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) }).end(body)
  }
  const sendJson = (response: ServerResponse, status: number, body: unknown): void =>
    send(response, status, 'application/json; charset=utf-8', JSON.stringify(body))
  function redirect(response: ServerResponse, location: string, cookies: string[] = []): void {
    response.writeHead(303, { Location: location, 'Set-Cookie': cookies }).end()
  }

  const guestHost = config.guestOrigin && new URL(config.guestOrigin).host
  /** Über die zweite Adresse gibt es nur den Lesezugang: keine Konten, keinen Abgleich, keine Änderungen. */
  const isVisiting = (request: IncomingMessage): boolean =>
    guestHost !== undefined && request.headers.host?.toLowerCase() === guestHost

  /** Fremde Seiten sollen im Namen eines angemeldeten Browsers nichts auslösen können. */
  function assertOwnPage(request: IncomingMessage): void {
    const { origin, host } = request.headers
    const own = isVisiting(request) ? config.guestOrigin : config.origin
    const allowed = origin === own
      || (config.demoFile && origin && URL.canParse(origin) && new URL(origin).host === host)
    if (!allowed) throw new HttpError(403, `Die Anfrage kommt nicht von der eingestellten Adresse ${own}.`)
  }

  /** Wer hier zuletzt mit dem Passwort hineinkam, landet nach dem Ablauf wieder dort statt beim Anmeldedienst. */
  const loginPath = (request: IncomingMessage): string =>
    isVisiting(request) || readCookies(request).has(guestCookie) ? guestPath : '/login'

  function findTree(request: IncomingMessage): Tree {
    if (tree) return tree
    const visitor = readCookies(request).get(demoCookie)
    if (!DemoTrees.isVisitor(visitor)) {
      throw new HttpError(400, 'Die Demo merkt sich Ihre Änderungen über ein Cookie. Bitte erlauben Sie es und laden Sie '
        + 'die Seite neu.')
    }
    const copy = demo!.find(visitor)
    if (!copy) throw new HttpError(503, 'Gerade sind zu viele Besucher in der Demo. Bitte versuchen Sie es in einigen Minuten erneut.')
    return copy
  }

  async function answerApi(request: IncomingMessage, response: ServerResponse, channel: string): Promise<void> {
    if (request.method !== 'POST') throw new HttpError(405, 'Nur POST ist erlaubt.')
    assertOwnPage(request)
    const token = readCookies(request).get(sessionCookie)
    if (channel === 'session:end') {
      accounts?.signOut(token)
      response.setHeader('Set-Cookie', cookie(sessionCookie, '', 0))
      sendJson(response, 200, { result: null })
      return
    }
    const visiting = isVisiting(request)
    const account: Account | undefined = visiting ? undefined : accounts?.find(token)
    const isGuest = !account && accounts !== undefined && accounts.guests.isSignedIn(token)
    const role: Role | undefined = account?.role ?? (isGuest ? 'viewer' : undefined)
    if (accounts && !role) {
      // Nicht 401: Öffentliche Proxys zählen das oft als Angriff und sperren die ganze Internetadresse des Besuchers.
      throw new SignedOut(visiting ? 403 : 401, 'Ihre Anmeldung ist abgelaufen. Öffnen Sie die App in einem neuen Tab, melden Sie sich '
        + 'dort an und versuchen Sie es hier erneut.')
    }
    if (!requiredRole(channel)) throw new HttpError(404, 'Diese Funktion gibt es nur in der Desktop-App.')
    // Besucher haben kein Konto, in dem Einstellungen stehen könnten.
    if (role && (!isAllowed(role, channel) || (isGuest && channel === 'settings:save'))) {
      const error = new HttpError(403, requiredRole(channel) === 'admin' ? 'Das dürfen nur Konten mit der Rolle „Verwalten“.'
        : 'Hier können Sie den Stammbaum nur ansehen.')
      log.failure(...channel.split(':', 2) as [string, string], error)
      throw error
    }
    if (channel === 'session:info') {
      sendJson(response, 200, {
        result: { demo: Boolean(config.demoFile), ...(isGuest ? { guest: true, role } : account ? { name: account.name, role } : {}) }
      })
      return
    }
    if (accounts && channel.startsWith('guest:')) {
      sendJson(response, 200, { result: await answerGuests(accounts, request, channel) })
      return
    }
    if (isGuest && channel === 'settings:get') {
      sendJson(response, 200, { result: defaultSettings })
      return
    }
    if (accounts && account && channel.startsWith('access:')) {
      sendJson(response, 200, { result: await answerAccess(accounts, account, request, channel) })
      return
    }
    const tree = findTree(request)
    if (role === 'viewer' && !channel.startsWith('settings:')) {
      sendJson(response, 200, await tree.answerViewer(channel, await readArguments(request)))
      return
    }
    const known = request.headers['x-revision']?.toString()
    if (channel === 'gedcom:select') {
      const name = decodeURIComponent(request.headers['x-file-name']?.toString() ?? '') || 'import.ged'
      sendJson(response, 200, await tree.checkGedcom(name, await readBody(request, demo ? demoLimits.request : maxUpload)))
      return
    }
    if (channel === 'backup:restore') {
      if (demo) throw new HttpError(403, 'In der Demo lassen sich keine Sicherungen einspielen.')
      sendJson(response, 200, await tree.restore(await readBody(request, maxUpload)))
      return
    }
    if (!tree.handles(channel)) throw new HttpError(404, 'Diese Funktion gibt es nur in der Desktop-App.')
    sendJson(response, 200, await tree.answer(channel, await readArguments(request), account?.id, known))
  }

  async function readArguments(request: IncomingMessage): Promise<unknown[]> {
    let args: unknown
    try {
      args = JSON.parse((await readBody(request, demo ? demoLimits.request : maxRequest)).toString('utf8') || '[]')
    } catch (error) {
      throw error instanceof HttpError ? error : new HttpError(400, 'Die Anfrage ist unlesbar.')
    }
    if (!Array.isArray(args)) throw new HttpError(400, 'Die Anfrage ist unlesbar.')
    return args
  }

  /** Zugänge der Desktop-Apps zum Abgleich-Ordner dieses Servers. */
  async function answerAccess(accounts: Accounts, account: Account, request: IncomingMessage, channel: string): Promise<unknown> {
    const [input] = await readArguments(request)
    switch (channel) {
      case 'access:list': return accounts.listAccess()
      case 'access:create': {
        const access = accounts.createAccess(account.id, input)
        log.success('auth', 'access-created')
        return formatConnectionCode(config.origin, access)
      }
      case 'access:remove':
        accounts.removeAccess(input)
        log.success('auth', 'access-removed')
        return null
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
  }

  const withUrl = (status: Omit<GuestAccessStatus, 'url'>): GuestAccessStatus =>
    ({ ...status, url: (config.guestOrigin ?? config.origin) + guestPath })

  async function answerGuests(accounts: Accounts, request: IncomingMessage, channel: string): Promise<unknown> {
    const [password] = await readArguments(request)
    switch (channel) {
      case 'guest:status': return withUrl(accounts.guests.status)
      case 'guest:set-password': {
        const status = await accounts.guests.setPassword(password)
        log.success('auth', 'guest-password-set')
        return withUrl(status)
      }
      case 'guest:remove': {
        const status = accounts.guests.remove()
        log.success('auth', 'guest-access-removed')
        return withUrl(status)
      }
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
  }

  /** Anmeldung mit dem gemeinsamen Passwort. */
  async function answerGuestLogin(accounts: Accounts, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const html = contentTypes['.html']
    const visiting = isVisiting(request)
    response.setHeader('Content-Security-Policy', guestPagePolicy)
    // Mit „no-referrer“ schickt der Browser beim Absenden des Formulars „Origin: null“.
    response.setHeader('Referrer-Policy', 'same-origin')
    if (!accounts.guests.status.enabled) {
      const message = 'Der Zugang mit Passwort ist ausgeschaltet.'
      send(response, 404, html, visiting ? simplePage('Kein Zugang', `<p>${message}</p>`) : messagePage('Kein Zugang', message))
      return
    }
    // Das Passwort würde die Anmeldung mit Konto ersetzen, auch in anderen Tabs mit offener Arbeit.
    if (!visiting && accounts.find(readCookies(request).get(sessionCookie))) {
      send(response, request.method === 'POST' ? 409 : 200, html, simplePage('Schon angemeldet',
        `<p>Sie sind in diesem Browser mit Ihrem Konto angemeldet und brauchen kein Passwort.</p>
<p>Möchten Sie sehen, was Besucher sehen, öffnen Sie diese Adresse in einem privaten Fenster.</p>
<p><a href="/">Zum Stammbaum</a></p>`))
      return
    }
    if (request.method !== 'POST') {
      send(response, 200, html, guestPage(visiting))
      return
    }
    assertOwnPage(request)
    const password = new URLSearchParams((await readBody(request, 10_000)).toString('utf8')).get('password')
    try {
      const token = await accounts.guests.signIn(password)
      if (!token) {
        log.failure('auth', 'guest-sign-in', new Error('Das Passwort stimmt nicht.'))
        send(response, 403, html, guestPage(visiting, 'Das Passwort stimmt nicht.'))
        return
      }
      accounts.signOut(readCookies(request).get(sessionCookie))
      log.success('auth', 'guest-signed-in')
      redirect(response, '/', [
        cookie(sessionCookie, token, sessionDays * dayMs / 1000), cookie(guestCookie, '1', 365 * dayMs / 1000)
      ])
    } catch (error) {
      if (!(error instanceof TooManyAttempts)) throw error
      log.failure('auth', 'guest-sign-in', error)
      send(response, 429, html, guestPage(visiting, error.message))
    }
  }

  /**
   * Für Desktop-Apps, ohne Browser und Cookie: Es zählt allein der Zugang des Geräts. Er öffnet nur die verschlüsselten
   * Dateien, nicht den Stammbaum; dafür braucht das Gerät zusätzlich das Kennwort des Abgleichs.
   */
  async function answerDevice(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    response.setHeader(exchangeHeader, '1')
    const access = request.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1]
    if (!config.syncDir || !accounts?.hasAccess(access)) throw new HttpError(401, 'Dieser Zugang gilt nicht.')
    const method = request.method ?? 'GET'
    try {
      const { status, body } = await answerExchange(config.syncDir, method, path, () => readBody(request, maxFileBytes))
      send(response, status, typeof body === 'string' ? 'application/json; charset=utf-8' : 'application/octet-stream', body)
    } catch (error) {
      if (error instanceof HttpError) throw error
      log.failure('sync', 'exchange', error)
      const isFull = (error as NodeJS.ErrnoException).code === 'ENOSPC'
      throw new HttpError(isFull ? 507 : 503, isFull ? 'Auf dem Server ist kein Speicherplatz mehr frei.'
        : 'Der Server erreicht seinen Abgleich-Ordner gerade nicht.')
    }
    if (method === 'PUT') tree?.syncSoon()
  }

  async function answerPage(request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> {
    if (accounts && url.pathname === guestPath && ['GET', 'HEAD', 'POST'].includes(request.method ?? '')) {
      await answerGuestLogin(accounts, request, response)
      return
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'Nur GET ist erlaubt.')
    const html = contentTypes['.html']
    const visiting = isVisiting(request)
    if (visiting && url.pathname === '/login') {
      redirect(response, guestPath)
      return
    }
    if (url.pathname === '/') {
      const token = readCookies(request).get(sessionCookie)
      if (accounts && (visiting || !accounts.find(token)) && !accounts.guests.isSignedIn(token)) redirect(response, loginPath(request))
      else {
        if (demo && !DemoTrees.isVisitor(readCookies(request).get(demoCookie))) {
          response.setHeader('Set-Cookie', cookie(demoCookie, DemoTrees.newVisitor(), 24 * 60 * 60))
        }
        send(response, 200, html, page!.body)
      }
      return
    }
    if (login && accounts && url.pathname === '/login') {
      try {
        const { url: target, state } = await login.start()
        redirect(response, target, [cookie(loginCookie, state, 600)])
      } catch (error) {
        log.failure('auth', 'start', error)
        send(response, 502, html, messagePage('Anmeldung', 'Der Anmeldedienst ist gerade nicht erreichbar.'))
      }
      return
    }
    if (login && accounts && !visiting && url.pathname === callbackPath) {
      try {
        const { subject, name, groups } = await login.finish(url.searchParams, readCookies(request).get(loginCookie))
        const role = accounts.findRole(groups)
        if (!role) {
          accounts.shutOut(config.oidc!.issuer, subject)
          log.failure('auth', 'no-role', new Error(groups ? 'Keine der Gruppen gehört zu einer Rolle.'
            : 'Der Anmeldedienst nennt keine Gruppen.'))
          response.setHeader('Set-Cookie', [cookie(sessionCookie, '', 0), cookie(loginCookie, '', 0)])
          send(response, 403, html, messagePage('Kein Zugang', 'Ihr Konto hat hier noch keine Rolle. Bitte wenden Sie '
            + 'sich an den Betreiber und melden Sie sich danach neu an.'))
          return
        }
        const { isNew, token } = accounts.signIn(config.oidc!.issuer, subject, name, role)
        log.success('auth', isNew ? 'account-created' : 'signed-in')
        redirect(response, '/', [
          cookie(sessionCookie, token, sessionDays * dayMs / 1000), cookie(loginCookie, '', 0), cookie(guestCookie, '', 0)
        ])
      } catch (error) {
        log.failure('auth', 'finish', error)
        send(response, 400, html, messagePage('Anmeldung', 'Die Anmeldung hat nicht geklappt. Bitte versuchen Sie es noch einmal.'))
      }
      return
    }
    if (url.pathname === '/logged-out') {
      send(response, 200, html, messagePage('Abgemeldet', 'Sie sind abgemeldet.', loginPath(request)))
      return
    }
    const file = url.pathname === '/server.html' ? undefined : files.get(url.pathname)
    if (!file) throw new HttpError(404, 'Diese Seite gibt es nicht.')
    if (url.pathname.startsWith('/assets/')) response.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    send(response, 200, file.type, file.body)
  }

  const server = createServer(async (request, response) => {
    response.setHeader('Content-Security-Policy', contentSecurityPolicy)
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Cache-Control', 'no-store')
    if (demo || isVisiting(request)) response.setHeader('X-Robots-Tag', 'noindex')
    let channel: string | undefined
    try {
      const target = request.url ?? '/'
      if (!target.startsWith('/') || !URL.canParse(target, config.origin)) throw new HttpError(400, 'Ungültige Adresse.')
      const url = new URL(target.replace(/^\/+/, '/'), config.origin)
      if (url.pathname === '/health') {
        send(response, isHealthy() ? 200 : 503, 'text/plain', isHealthy() ? 'ok' : 'error')
        return
      }
      channel = url.pathname.match(/^\/api\/([\w:-]+)$/)?.[1]
      if (channel) await answerApi(request, response, channel)
      else if (!isVisiting(request) && url.pathname.startsWith(exchangePath)) await answerDevice(request, response, url.pathname.slice(exchangePath.length))
      else await answerPage(request, response, url)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : error instanceof ChangedElsewhere ? 409 : 400
      if (status === 400 && channel) log.failure(...channel.split(':', 2) as [string, string], error)
      if (response.headersSent) {
        response.destroy()
        return
      }
      // Den Rest einer zu großen Datei nicht noch einlesen.
      if (status === 413) response.setHeader('Connection', 'close')
      sendJson(response, status, {
        error: errorMessage(error), ...(error instanceof SignedOut ? { signedOut: true } : {}),
        revision: error instanceof ChangedElsewhere ? error.revision : undefined
      })
    }
  })

  const backUp = (): void => {
    // Der Fehler steht schon im Protokoll; am nächsten Versuch soll er nichts ändern.
    void tree?.backUpDaily().catch(() => {})
  }
  backUp()
  const timer = demo ? setInterval(() => demo.removeIdle(), 60 * 1000) : setInterval(backUp, 60 * 60 * 1000)

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(config.port, config.address, resolve)
  })
  tree?.startSync()
  log.success('app', 'start', { demo: Boolean(config.demoFile) })
  return {
    server,
    port: (server.address() as AddressInfo).port,
    close: async () => {
      clearInterval(timer)
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeIdleConnections()
      await tree?.close()
      await demo?.close()
      server.closeAllConnections()
      await closed
      accounts?.close()
      log.success('app', 'quit')
    }
  }
}
