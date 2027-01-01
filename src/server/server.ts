import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { errorMessage } from '../shared/error-message'
import { EventLog } from '../main/event-log'
import { maxFileBytes, photoPath, picturePath } from '../shared/sync-place'
import { isPictureId, maxPictureBytes } from '../main/sync-pictures'
import { isPhotoFile } from '../shared/media'
import { exchangeHeader } from '../main/sync-remote'
import { isAllowed, requiredRole, roleNames, type Role } from '../shared/roles'
import { guestPath } from '../shared/guest-access'
import { defaultSettings } from '../shared/settings'
import type { GuestAccessStatus, ServerAiStatus } from '../shared/types'
import { invitationPath, type Invitation } from '../shared/invitation'
import { exchangePath, formatConnectionCode, formatPairingLink, pairingPath, redeemPath } from '../shared/sync-place'
import { Accounts, invitedSessionDays, sessionDays, type Account } from './accounts'
import { randomToken } from './ai-grants'
import { answerAiTools } from './ai-mcp'
import { AiOAuth, aiPaths } from './ai-oauth'
import { isSafeOrigin, type ServerConfig } from './config'
import { demoLimits, DemoTrees } from './demo'
import { answerExchange } from './exchange'
import { TooManyAttempts } from './guest-access'
import { HttpError, readBody, send, sendJson } from './http'
import { callbackPath, OidcLogin } from './oidc'
import { answerReader, createReader, listReaders, readPath } from './read-api'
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

class SignedOut extends HttpError {}

function readCookies(request: IncomingMessage): Map<string, string> {
  return new Map((request.headers.cookie ?? '').split(';').map((entry) => {
    const [name, ...value] = entry.trim().split('=')
    return [name, value.join('=')] as const
  }))
}

/** Ohne Punkte am Ende und ohne den üblichen Port: Das meint dieselbe Adresse. */
function readHost(value: string): { name: string; host: string } {
  const [, name, port] = value.toLowerCase().match(/^(.*?)\.*(?::0*(\d*))?$/) ?? ['', value, '']
  return { name, host: port && port !== '80' && port !== '443' ? `${name}:${port}` : name }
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

/** Nur die Seiten für Passwort, Einladung und KI-Programme dürfen ein Formular absenden, und nur an diesen Server. */
const formPagePolicy = contentSecurityPolicy.replace("form-action 'none'", "form-action 'self'")

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

/** „content“ ist HTML und enthält deshalb nur feste Texte oder solche aus „escapeHtml“. */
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

const alreadySignedIn = (hint: string): string => simplePage('Schon angemeldet',
  `<p>Sie sind in diesem Browser mit Ihrem Konto angemeldet${hint}</p>
<p><a href="/">Zum Stammbaum</a></p>`)

const aiExpired = simplePage('KI verbinden', '<p>Diese Anfrage gilt nicht mehr. Bitte beginnen Sie im KI-Programm neu.</p><p><a href="/">Zum Stammbaum</a></p>')

function aiPage(id: string, { program, returnTo }: { program: string; returnTo: URL }, account: Account): string {
  const target = `<strong>${escapeHtml(returnTo.host)}</strong>`
  return simplePage('KI verbinden', `<p>„<strong>${escapeHtml(program)}</strong>“ möchte auf Ihren Stammbaum zugreifen.</p>
<p>Zurück geht es zu: ${returnTo.protocol === 'http:' ? `einem Programm auf diesem Computer (${target})` : target}<br>
Angemeldet als: ${escapeHtml(account.name)} (${roleNames[account.role]})</p>
<p>Die KI kann Personen suchen und lesen, aber nichts ändern.</p>
<p>Was die KI liest, geht an deren Anbieter. Als privat gekennzeichnete Personen bekommt sie nicht.</p>
<p>Erlauben Sie das nur, wenn Sie das Verbinden gerade selbst begonnen haben.</p>
<form method="post" action="${aiPaths.authorize}"><input type="hidden" name="request" value="${id}.${account.id}">
<button name="decision" value="allow">Erlauben</button><button class="secondary" name="decision" value="deny">Ablehnen</button></form>`)
}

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
  const demo = config.demoFiles ? await DemoTrees.load(config, log) : undefined
  const tree = demo ? undefined : new Tree(config, log, accounts)
  const isHealthy = (): boolean => tree?.isHealthy() ?? true
  const login = config.oidc && new OidcLogin(config.oidc, config.origin)

  const ai = accounts && config.aiOrigin
    ? new AiOAuth({ origin: config.origin, aiOrigin: config.aiOrigin, redirectUris: config.aiRedirectUris, accounts, log }) : undefined

  const secure = config.origin.startsWith('https:')
  // „__Host-“ verhindert, dass eine andere Anwendung derselben Domain das Cookie setzt.
  const [sessionCookie, loginCookie, demoCookie, demoTreeCookie, guestCookie, aiCookie] = ['bonsai-session', 'bonsai-login', 'bonsai-demo', 'bonsai-demo-baum', 'bonsai-gast', 'bonsai-ki']
    .map((name) => secure ? `__Host-${name}` : name)
  const cookie = (name: string, value: string, maxAge: number): string =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`

  function redirect(response: ServerResponse, location: string, cookies: string[] = []): void {
    response.writeHead(303, { Location: location, 'Set-Cookie': cookies }).end()
  }

  const guestHost = config.guestOrigin && new URL(config.guestOrigin).host
  const [ownHost, aiHost] = [new URL(config.origin).host, config.aiOrigin && new URL(config.aiOrigin).host]
  /**
   * Die Adresse, unter der die Anfrage kam. Davon hängt ab, was erlaubt ist; der Name einer beschränkten Adresse mit einem
   * fremden Port zählt deshalb als diese und nicht als Hauptadresse.
   */
  function hostOf(request: IncomingMessage): string {
    const { name, host } = readHost(request.headers.host ?? '')
    const known = [ownHost, guestHost, aiHost].filter((entry) => entry !== undefined)
    if (known.includes(host) || name === readHost(ownHost).name) return host
    return known.find((entry) => readHost(entry).name === name) ?? host
  }
  /**
   * Über die zweite Adresse gibt es im Browser nur den Lesezugang: keine Konten, keinen Abgleich, keine Änderungen. Ist sie
   * zugleich die Adresse für KI-Programme, beantwortet „answerAi“ deren Pfade schon vorher.
   */
  const isVisiting = (request: IncomingMessage): boolean => guestHost !== undefined && hostOf(request) === guestHost
  /** Unter einer eigenen Adresse für KI-Programme gibt es sonst nichts. */
  const isAiOnly = (request: IncomingMessage): boolean =>
    aiHost !== undefined && hostOf(request) === aiHost && aiHost !== ownHost && aiHost !== guestHost

  /** Eingeladene, die nur ansehen, kommen auch über die zweite Adresse hinein: Sie sehen dort dasselbe wie Besucher mit Passwort. */
  function accountOf(request: IncomingMessage): Account | undefined {
    const account = accounts?.find(readCookies(request).get(sessionCookie))
    return isVisiting(request) && !(account?.invited && account.role === 'viewer') ? undefined : account
  }

  /** Fremde Seiten sollen im Namen eines angemeldeten Browsers nichts auslösen können. */
  function assertOwnPage(request: IncomingMessage): void {
    const { origin, host } = request.headers
    const own = isVisiting(request) ? config.guestOrigin : config.origin
    const allowed = origin === own
      || (config.demoFiles && origin && URL.canParse(origin) && new URL(origin).host === host)
    if (!allowed) throw new HttpError(403, `Die Anfrage kommt nicht von der eingestellten Adresse ${own}.`)
  }

  /** Wer hier zuletzt mit dem Passwort hineinkam, landet nach dem Ablauf wieder dort statt beim Anmeldedienst. */
  const loginPath = (request: IncomingMessage): string =>
    isVisiting(request) || readCookies(request).has(guestCookie) ? guestPath : '/login'

  function visitorOf(request: IncomingMessage): string {
    const visitor = readCookies(request).get(demoCookie)
    if (!DemoTrees.isVisitor(visitor)) {
      throw new HttpError(400, 'Die Demo merkt sich Ihre Änderungen über ein Cookie. Bitte erlauben Sie es und laden Sie '
        + 'die Seite neu.')
    }
    return visitor
  }

  function assertPlace(copy: Tree | undefined): Tree {
    if (!copy) throw new HttpError(503, 'Gerade sind zu viele Besucher in der Demo. Bitte versuchen Sie es in einigen Minuten erneut.')
    return copy
  }

  const findTree = (request: IncomingMessage): Tree =>
    tree ?? assertPlace(demo!.find(visitorOf(request), readCookies(request).get(demoTreeCookie)))

  const describeDemo = (request: IncomingMessage): ReturnType<DemoTrees['describe']> =>
    demo?.describe(readCookies(request).get(demoCookie), readCookies(request).get(demoTreeCookie)) ?? {}

  /** Antwortet mit „changed“, ohne zu wechseln, wenn dabei Änderungen des Besuchers verloren gingen. */
  async function selectDemoTree(demo: DemoTrees, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const visitor = visitorOf(request)
    const [id, discard] = await readArguments(request)
    if (!demo.has(id)) throw new HttpError(400, 'Diesen Stammbaum gibt es in der Demo nicht.')
    const current = findTree(request)
    if (current.isChanged && discard !== true) {
      sendJson(response, 200, { result: 'changed', revision: current.revision })
      return
    }
    const { revision } = assertPlace(demo.select(visitor, id))
    response.setHeader('Set-Cookie', cookie(demoTreeCookie, id, 24 * 60 * 60))
    sendJson(response, 200, { result: 'selected', revision })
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
    const account = accountOf(request)
    const isGuest = !account && accounts !== undefined && accounts.guests.isSignedIn(token)
    const role: Role | undefined = account?.role ?? (isGuest ? 'viewer' : undefined)
    if (accounts && !role) {
      // Nicht 401: Öffentliche Proxys zählen das oft als Angriff und sperren die ganze Internetadresse des Besuchers.
      throw new SignedOut(visiting ? 403 : 401, 'Ihre Anmeldung ist abgelaufen. Öffnen Sie die App in einem neuen Tab, melden Sie sich '
        + 'dort an und versuchen Sie es hier erneut.')
    }
    if (demo && channel === 'demo:select') {
      await selectDemoTree(demo, request, response)
      return
    }
    if (!requiredRole(channel)) throw new HttpError(404, 'Diese Funktion gibt es nur in der Desktop-App.')
    // Besucher haben kein Konto, in dem Einstellungen stehen könnten.
    if (role && (!isAllowed(role, channel) || (isGuest && (channel === 'settings:save' || channel.startsWith('ai:'))))) {
      const error = new HttpError(403, requiredRole(channel) === 'admin' ? 'Das dürfen nur Konten mit der Rolle „Verwalten“.'
        : 'Hier können Sie den Stammbaum nur ansehen.')
      log.failure(...channel.split(':', 2) as [string, string], error)
      throw error
    }
    if (channel === 'session:info') {
      sendJson(response, 200, {
        result: { demo: Boolean(demo), ...describeDemo(request), ...(isGuest ? { guest: true, role } : account
          ? { name: account.name, role, ...(account.invited ? { invited: true } : {}) } : {}) }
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
    if (accounts && account && channel.startsWith('reader:')) {
      sendJson(response, 200, { result: await answerReaders(accounts, account, request, channel) })
      return
    }
    if (accounts && account && channel.startsWith('ai:')) {
      // Verbinden geht nur unter der Hauptadresse; hier fehlt deshalb der ganze Bereich.
      if (visiting && channel !== 'ai:status') throw new HttpError(403, 'Das geht nur über die Hauptadresse.')
      sendJson(response, 200, { result: visiting ? null : await answerAiSettings(accounts, account, request, channel) })
      return
    }
    if (accounts && account && channel.startsWith('account:')) {
      sendJson(response, 200, { result: await answerAccounts(accounts, account, request, channel) })
      return
    }
    if (accounts && channel.startsWith('invite:')) {
      sendJson(response, 200, { result: await answerInvitations(accounts, request, channel) })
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
    if (channel === 'media:add-photo') {
      if (demo) throw new HttpError(403, 'In der Demo lassen sich keine Bilder hochladen.')
      sendJson(response, 200, await addPhoto(tree, request, account?.id, known))
      return
    }
    if (!tree.handles(channel)) throw new HttpError(404, 'Diese Funktion gibt es nur in der Desktop-App.')
    sendJson(response, 200, await tree.answer(channel, await readArguments(request), account?.id, known))
  }

  /** Die Anfrage trägt in der ersten Zeile die Angaben zum Medium als JSON, danach das Bild unverändert. */
  async function addPhoto(
    tree: Tree, request: IncomingMessage, accountId: string | undefined, known: string | undefined
  ): Promise<unknown> {
    // Neben dem Bild braucht es Platz für Titel und Notizen.
    const body = await readBody(request, maxPictureBytes + 64 * 1024, 'Das Bild ist zu groß.')
    const end = body.indexOf(10)
    if (end >= 0 && body.length - end - 1 > maxPictureBytes) throw new HttpError(413, 'Das Bild ist zu groß.')
    let media: unknown
    try {
      media = JSON.parse(body.subarray(0, Math.max(end, 0)).toString('utf8'))
    } catch {
      throw new HttpError(400, 'Die Anfrage ist unlesbar.')
    }
    try {
      return await tree.answer('media:add-photo', [media, body.subarray(end + 1)], accountId, known)
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException
      // Fehler des Datenträgers nennen Pfade; die gehören nur ins Protokoll.
      if (!code || error instanceof ChangedElsewhere) throw error
      log.failure('media', 'add-photo', error)
      const isFull = code === 'ENOSPC'
      throw new HttpError(isFull ? 507 : 503,
        isFull ? 'Auf dem Server ist kein Speicherplatz mehr frei.' : 'Der Server kann das Foto gerade nicht speichern.')
    }
  }

  /** Liefert „false“, wenn die Anfrage nichts mit KI-Programmen zu tun hat. */
  async function answerAi(request: IncomingMessage, response: ServerResponse, url: URL): Promise<boolean> {
    const isAiPath = (Object.values(aiPaths) as string[]).includes(url.pathname)
    if (!isAiPath && !isAiOnly(request)) return false
    if (isAiPath && ai && accounts?.ai.enabled) {
      const host = hostOf(request)
      if (url.pathname === aiPaths.authorize) {
        if (host === ownHost) {
          await answerConsent(ai, request, response, url)
          return true
        }
      } else if (host === aiHost) {
        if (url.pathname === aiPaths.mcp) await answerAiTools(request, response, { aiOrigin: config.aiOrigin!, accounts, tree: tree!, log })
        else await ai.answer(request, response, url.pathname)
        return true
      }
    }
    if (ai && !accounts?.ai.enabled && url.pathname === aiPaths.authorize && hostOf(request) === ownHost) {
      send(response, 404, contentTypes['.html'], simplePage('KI verbinden', '<p>Der KI-Zugang ist ausgeschaltet. Einschalten kann ihn, wer den Server verwaltet.</p><p><a href="/">Zum Stammbaum</a></p>'))
      return true
    }
    throw new HttpError(404, 'Diese Seite gibt es nicht.')
  }

  /** Hier erlaubt ein angemeldetes Konto einem KI-Programm den Zugang. */
  async function answerConsent(ai: AiOAuth, request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> {
    const html = contentTypes['.html']
    const browser = readCookies(request).get(aiCookie)
    const account = accountOf(request)
    response.setHeader('Content-Security-Policy', formPagePolicy)
    // Mit „no-referrer“ schickt der Browser beim Absenden des Formulars „Origin: null“.
    response.setHeader('Referrer-Policy', 'same-origin')
    if (request.method === 'POST') {
      assertOwnPage(request)
      const fields = new URLSearchParams((await readBody(request, 10_000)).toString('utf8'))
      const [id, shownTo = ''] = (fields.get('request') ?? '').split('.')
      if (!account && ai.describe(id, browser)) {
        // Eine Weiterleitung zum Anmeldedienst hielte „form-action“ auf.
        send(response, 403, html, messagePage('KI verbinden', 'Ihre Anmeldung ist abgelaufen. Melden Sie sich neu an, dann erscheint die Frage noch einmal.'))
        return
      }
      const target = account && ai.decide(id, browser, account, shownTo, fields.get('decision') === 'allow')
      if (target) redirect(response, target)
      else send(response, 400, html, aiExpired)
      return
    }
    if (request.method !== 'GET') throw new HttpError(405, 'Nur GET und POST sind erlaubt.')
    if (url.search) {
      const owner = browser && /^[\w-]{43}$/.test(browser) ? browser : randomToken()
      const begun = ai.begin(url.searchParams, owner)
      if ('problem' in begun) send(response, 400, html, simplePage('KI verbinden', `<p>${begun.problem}</p>`))
      // Ohne die Angaben in der Adresse, damit sie nicht im Verlauf stehen und die Anmeldung hierher zurückführen kann.
      else redirect(response, 'redirect' in begun ? begun.redirect : aiPaths.authorize, [cookie(aiCookie, owner, 600)])
      return
    }
    if (!account) {
      redirect(response, '/login')
      return
    }
    const id = ai.waiting(browser)
    const shown = id && ai.describe(id, browser)
    if (!shown) {
      send(response, 400, html, aiExpired)
      return
    }
    // Chromium wendet „form-action“ auch auf die Weiterleitung nach dem Absenden an.
    response.setHeader('Content-Security-Policy', formPagePolicy.replace("form-action 'self'", `form-action 'self' ${shown.returnTo.origin}`))
    send(response, 200, html, aiPage(id, shown, account))
  }

  /** Verbindungen mit KI-Programmen in den Einstellungen. */
  async function answerAiSettings(accounts: Accounts, account: Account, request: IncomingMessage, channel: string): Promise<ServerAiStatus> {
    const isManager = account.role === 'admin'
    const [id] = await readArguments(request)
    switch (channel) {
      case 'ai:status': break
      case 'ai:enable':
        if (!isSafeOrigin(new URL(config.aiOrigin!))) {
          throw new Error('KI-Programme brauchen eine Adresse mit https://. Bitte AI_ORIGIN einstellen, siehe Docker.md.')
        }
        accounts.ai.setEnabled(true)
        log.success('ai', 'enabled')
        break
      case 'ai:disable':
        accounts.ai.setEnabled(false)
        log.success('ai', 'disabled')
        break
      case 'ai:remove':
        if (typeof id !== 'string' || !accounts.ai.remove(id, isManager ? undefined : account.id)) {
          throw new Error('Diese Verbindung gibt es nicht mehr.')
        }
        log.success('ai', 'disconnected')
        break
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
    return {
      enabled: accounts.ai.enabled, url: config.aiOrigin! + aiPaths.mcp,
      connections: accounts.ai.list(isManager ? undefined : account.id).map(({ accountId, account: owner, ...entry }) => ({
        ...entry, own: accountId === account.id, ...(isManager ? { account: owner } : {}),
        ...(accounts.currentRole(accountId) ? {} : { dormant: true })
      }))
    }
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
      case 'access:pair': {
        // Fehlt der Abgleich, soll das beim Anlegen auffallen und nicht erst am Handy.
        await tree!.shareSyncKey()
        return formatPairingLink(config.origin, accounts.createPairing(account.id, input))
      }
      case 'access:remove':
        accounts.removeAccess(input)
        log.success('auth', 'access-removed')
        return null
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
  }

  /** Zugänge von Programmen, die Jahrestage lesen. */
  async function answerReaders(accounts: Accounts, account: Account, request: IncomingMessage, channel: string): Promise<unknown> {
    const [input] = await readArguments(request)
    switch (channel) {
      case 'reader:list': return listReaders({ accounts, tree: tree!, timeZone: config.timeZone })
      case 'reader:create': {
        const created = createReader(accounts, account.id, config.origin, input)
        log.success('auth', 'reader-created')
        return created
      }
      case 'reader:remove':
        accounts.readers.remove(input)
        log.success('auth', 'reader-removed')
        return null
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
  }

  /** Wer ein Konto hat und was daran hängt. */
  async function answerAccounts(accounts: Accounts, account: Account, request: IncomingMessage, channel: string): Promise<unknown> {
    const [id, devices] = await readArguments(request)
    switch (channel) {
      case 'account:list': return accounts.listAccounts(account.id)
      case 'account:sign-out':
        // Der Browser, in dem man gerade sitzt, bleibt angemeldet.
        accounts.signOutEverywhere(id, {
          keep: id === account.id ? readCookies(request).get(sessionCookie) : undefined, devices: devices === true
        })
        ai?.forgetAccount(id as string)
        log.success('auth', 'account-signed-out')
        return null
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
  }

  /** Über die zweite Adresse darf man nur ansehen; wer bearbeiten soll, braucht die Hauptadresse. */
  const invitationTo = (name: string, role: Role, token: string): Invitation =>
    ({ name, url: (role === 'viewer' && config.guestOrigin || config.origin) + invitationPath + token })

  /** Konten für Verwandte und Bekannte, die keines beim Anmeldedienst haben. */
  async function answerInvitations(accounts: Accounts, request: IncomingMessage, channel: string): Promise<unknown> {
    const [input, role] = await readArguments(request)
    switch (channel) {
      case 'invite:create': {
        const token = accounts.createInvitation(input, role)
        log.success('auth', 'invitation-created')
        return invitationTo(String(input).trim(), role as Role, token)
      }
      case 'invite:renew': {
        const { name, role, token } = accounts.renewInvitation(input)
        log.success('auth', 'invitation-renewed')
        return invitationTo(name, role, token)
      }
      case 'invite:remove':
        accounts.removeInvited(input)
        log.success('auth', 'invited-account-removed')
        return null
      default: throw new HttpError(404, 'Diese Funktion gibt es nicht.')
    }
  }

  /** Der Aufruf allein nimmt nichts an, denn Nachrichten-Apps rufen Links für eine Vorschau von selbst ab. */
  async function answerInvitation(accounts: Accounts, request: IncomingMessage, response: ServerResponse, token: string): Promise<void> {
    const html = contentTypes['.html']
    response.setHeader('Content-Security-Policy', formPagePolicy)
    // Der Code steht in der Adresse. Mit „same-origin“ schickte der Browser sie beim Laden der nächsten Seiten mit, und
    // ein Reverse Proxy schriebe sie in sein Protokoll. Mit „no-referrer“ käme beim Absenden „Origin: null“.
    response.setHeader('Referrer-Policy', 'strict-origin')
    const role = accounts.findInvitation(token)
    if (!role || (isVisiting(request) && role !== 'viewer')) {
      send(response, 404, html, simplePage('Einladung', '<p>Diese Einladung gilt nicht mehr. Bitte lassen Sie sich eine neue schicken.</p>'))
      return
    }
    // Sonst ersetzte die Einladung ein Konto mit mehr Rechten, etwa wenn jemand den eigenen QR-Code ausprobiert.
    if (accountOf(request)) {
      send(response, request.method === 'POST' ? 409 : 200, html, alreadySignedIn('. Die Einladung bleibt gültig; öffnen Sie sie auf dem Gerät der eingeladenen Person.'))
      return
    }
    if (request.method !== 'POST') {
      send(response, 200, html, simplePage('Einladung', `<p>Sie sind eingeladen, den Stammbaum ${role === 'viewer' ? 'anzusehen' : 'anzusehen und zu bearbeiten'}.</p>
<p>Die Einladung gilt einmal und nur für diesen Browser. Dafür speichert er ein Cookie.</p>
<form method="post"><button type="submit">Einladung annehmen</button></form>`))
      return
    }
    assertOwnPage(request)
    const session = accounts.acceptInvitation(token)
    if (!session) throw new HttpError(404, 'Diese Einladung gilt nicht mehr.')
    accounts.signOut(readCookies(request).get(sessionCookie))
    log.success('auth', 'invitation-accepted')
    redirect(response, '/', [cookie(sessionCookie, session, invitedSessionDays * dayMs / 1000), cookie(guestCookie, '', 0)])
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
    response.setHeader('Content-Security-Policy', formPagePolicy)
    // Mit „no-referrer“ schickt der Browser beim Absenden des Formulars „Origin: null“.
    response.setHeader('Referrer-Policy', 'same-origin')
    if (!accounts.guests.status.enabled) {
      const message = 'Der Zugang mit Passwort ist ausgeschaltet.'
      send(response, 404, html, visiting ? simplePage('Kein Zugang', `<p>${message}</p>`) : messagePage('Kein Zugang', message))
      return
    }
    // Das Passwort würde die Anmeldung mit Konto ersetzen, auch in anderen Tabs mit offener Arbeit.
    if (accountOf(request)) {
      send(response, request.method === 'POST' ? 409 : 200, html, alreadySignedIn(` und brauchen kein Passwort.</p>
<p>Möchten Sie sehen, was Besucher sehen, öffnen Sie diese Adresse in einem privaten Fenster.`))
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
   * Tauscht den Code aus einem QR-Code gegen alles, was ein eigenes Gerät zum Abgleich braucht. Der Schlüssel öffnet den ganzen
   * Stammbaum; deshalb legt nur „Verwalten“ solche Codes an, und sie gelten einmal und wenige Minuten.
   */
  async function redeemPairing(accounts: Accounts, request: IncomingMessage, response: ServerResponse, token = ''): Promise<void> {
    if (request.method !== 'POST') throw new HttpError(405, 'Nur POST ist erlaubt.')
    const redeemed = accounts.redeemPairing(token)
    if (!redeemed) throw new HttpError(403, 'Dieser QR-Code gilt nicht mehr. Bitte legen Sie auf dem Server einen neuen an.')
    log.success('auth', 'device-paired')
    sendJson(response, 200, {
      access: redeemed.access, key: await tree!.shareSyncKey(), settings: accounts.readSettings(redeemed.accountId)
    })
  }

  /**
   * Für Desktop-Apps, ohne Browser und Cookie: Es zählt allein der Zugang des Geräts. Er öffnet nur die verschlüsselten
   * Dateien, nicht den Stammbaum; dafür braucht das Gerät zusätzlich das Kennwort des Abgleichs.
   */
  async function answerDevice(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    response.setHeader(exchangeHeader, '1')
    const access = request.headers.authorization?.match(/^Bearer ([\w-]{43})$/)?.[1]
    if (config.syncDir && accounts && path === redeemPath) {
      await redeemPairing(accounts, request, response, access)
      return
    }
    if (!config.syncDir || !accounts?.hasAccess(access)) throw new HttpError(401, 'Dieser Zugang gilt nicht.')
    const method = request.method ?? 'GET'
    // Einen älteren Server erkennt das Gerät am Fehler 404; ein fehlendes Bild steht deshalb in der Antwort selbst.
    const pictureId = path.startsWith(picturePath) ? path.slice(picturePath.length) : ''
    if (isPictureId(pictureId)) {
      if (method !== 'GET') throw new HttpError(405, 'Nur GET ist erlaubt.')
      send(response, 200, 'application/octet-stream', await tree!.sealedPicture(pictureId))
      return
    }
    const photo = path.startsWith(photoPath) ? path.slice(photoPath.length) : ''
    if (isPhotoFile(photo) && method !== 'PUT') throw new HttpError(405, 'Nur PUT ist erlaubt.')
    try {
      if (isPhotoFile(photo)) {
        const sealed = await readBody(request, maxPictureBytes + 1024)
        if (!await tree!.acceptPhoto(photo, sealed)) throw new HttpError(409, 'Unter diesem Namen liegt schon ein anderes Foto.')
        send(response, 200, 'application/octet-stream', '')
        return
      }
      const { status, body } = await answerExchange(config.syncDir, method, path, () => readBody(request, maxFileBytes))
      send(response, status, typeof body === 'string' ? 'application/json; charset=utf-8' : 'application/octet-stream', body)
    } catch (error) {
      if (error instanceof HttpError) throw error
      log.failure('sync', photo ? 'photo' : 'exchange', error)
      const { code } = error as NodeJS.ErrnoException
      if (photo && !code) throw new HttpError(400, errorMessage(error))
      const isFull = code === 'ENOSPC'
      throw new HttpError(isFull ? 507 : 503, isFull ? 'Auf dem Server ist kein Speicherplatz mehr frei.'
        : photo ? 'Der Server kann das Foto gerade nicht speichern.' : 'Der Server erreicht seinen Abgleich-Ordner gerade nicht.')
    }
    if (method === 'PUT') tree?.syncSoon()
  }

  async function answerPage(request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> {
    if (accounts && url.pathname === guestPath && ['GET', 'HEAD', 'POST'].includes(request.method ?? '')) {
      await answerGuestLogin(accounts, request, response)
      return
    }
    if (accounts && url.pathname.startsWith(invitationPath) && ['GET', 'HEAD', 'POST'].includes(request.method ?? '')) {
      await answerInvitation(accounts, request, response, url.pathname.slice(invitationPath.length))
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
      const account = accountOf(request)
      if (accounts && !account && !accounts.guests.isSignedIn(token)) redirect(response, loginPath(request))
      else {
        // Hält auch das Cookie so lange gültig wie die Anmeldung.
        if (account?.invited) response.setHeader('Set-Cookie', cookie(sessionCookie, token!, invitedSessionDays * dayMs / 1000))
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
        const isConnecting = accounts.ai.enabled && ai?.waiting(readCookies(request).get(aiCookie)) !== undefined
        redirect(response, isConnecting ? aiPaths.authorize : '/', [
          cookie(sessionCookie, token, sessionDays * dayMs / 1000), cookie(loginCookie, '', 0), cookie(guestCookie, '', 0)
        ])
      } catch (error) {
        log.failure('auth', 'finish', error)
        send(response, 400, html, messagePage('Anmeldung', 'Die Anmeldung hat nicht geklappt. Bitte versuchen Sie es noch einmal.'))
      }
      return
    }
    if (accounts && !visiting && url.pathname === pairingPath) {
      send(response, 200, html, simplePage('Gerät verbinden', `<p>Diesen QR-Code liest die Android-App von Ancestry Bonsai.</p>
<p>Öffnen Sie dort <strong>Menü → Einstellungen → Geräteabgleich</strong> und tippen Sie auf <strong>QR-Code scannen</strong>.</p>`))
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
    if (demo || isVisiting(request) || isAiOnly(request)) response.setHeader('X-Robots-Tag', 'noindex')
    let channel: string | undefined
    try {
      const target = request.url ?? '/'
      if (!target.startsWith('/') || !URL.canParse(target, config.origin)) throw new HttpError(400, 'Ungültige Adresse.')
      const url = new URL(target.replace(/^\/+/, '/'), config.origin)
      if (await answerAi(request, response, url)) return
      if (url.pathname.startsWith(readPath)) {
        // „GUEST_ORIGIN“ und „AI_ORIGIN“ sind oft öffentlich.
        if (!accounts || !tree || hostOf(request) !== ownHost) throw new HttpError(404, 'Diese Seite gibt es nicht.')
        try {
          await answerReader(request, response, url, { accounts, tree, origin: config.origin, timeZone: config.timeZone, log })
        } catch (error) {
          if (error instanceof HttpError) throw error
          log.failure('read', 'answer', error)
          throw new HttpError(500, 'Die Jahrestage lassen sich gerade nicht lesen. Näheres steht im Protokoll des Servers.')
        }
        return
      }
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
  log.success('app', 'start', { demo: Boolean(demo) })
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
