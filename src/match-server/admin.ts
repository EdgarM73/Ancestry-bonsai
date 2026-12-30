import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { EventLog } from '../main/event-log'
import type { OidcConfig } from '../server/config'
import { callbackPath, OidcLogin } from '../server/oidc'
import { confirmPage, invitationPage, listPage, messagePage, signInPage, type AdminTexts } from './admin-pages'
import { readBody, ServiceError, type Accesses } from './service'

const sessionMs = 8 * 60 * 60 * 1000
const maxSessions = 100

export interface AdminOptions {
  /** Adresse der Verwaltung im Browser. */
  origin: string
  address?: string
  port: number
  /** Nur wer beim Anmeldedienst zu dieser Gruppe gehört, darf verwalten. */
  group: string
  oidc: OidcConfig
  accesses: Accesses
  texts: AdminTexts
  invite: (name: string) => string
  log: EventLog
}

interface Session {
  name: string
  expires: number
  /** Gilt für ein einziges Absenden: Neu laden legt keinen zweiten Zugang an, und fremde Seiten kennen es nicht. */
  formKey: string
}

const random = (): string => randomBytes(32).toString('base64url')

function isSame(left: string, right: string): boolean {
  const [one, other] = [Buffer.from(left), Buffer.from(right)]
  return one.length === other.length && timingSafeEqual(one, other)
}

function readCookie(request: IncomingMessage, name: string): string | undefined {
  const entry = (request.headers.cookie ?? '').split(';').map((text) => text.trim()).find((text) => text.startsWith(`${name}=`))
  return entry?.slice(name.length + 1)
}

/**
 * Verwaltungsseite eines Dienstes, für dessen Betreiber. Sie hat einen eigenen Anschluss, damit ein Proxy, der den Dienst
 * nach außen bringt, sie nicht versehentlich mitnimmt.
 */
export async function startAdmin(options: AdminOptions): Promise<{ port: number; close: () => Promise<void> }> {
  const { origin, accesses, texts, log } = options
  const login = new OidcLogin(options.oidc, origin)
  const sessions = new Map<string, Session>()
  const secure = origin.startsWith('https:')
  const [sessionCookie, loginCookie] = ['abgleich-verwaltung', 'abgleich-anmeldung'].map((name) => secure ? `__Host-${name}` : name)
  const cookie = (name: string, value: string, maxAge: number): string =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`

  function findSession(request: IncomingMessage): { token: string; session: Session } | undefined {
    const token = readCookie(request, sessionCookie)
    const session = token ? sessions.get(token) : undefined
    if (!token || !session) return undefined
    if (session.expires > Date.now()) return { token, session }
    sessions.delete(token)
    return undefined
  }

  function redirect(response: ServerResponse, location: string, cookies: string[] = []): void {
    response.writeHead(303, { Location: location, 'Set-Cookie': cookies }).end()
  }

  async function finishLogin(request: IncomingMessage, response: ServerResponse, query: URLSearchParams): Promise<void> {
    const { name, groups } = await login.finish(query, readCookie(request, loginCookie))
    if (!groups?.includes(options.group)) {
      log.success('admin', 'refused')
      response.setHeader('Set-Cookie', cookie(loginCookie, '', 0))
      throw new ServiceError(403, 'Ihr Konto darf diesen Dienst nicht verwalten.')
    }
    for (const [token, { expires }] of sessions) {
      if (expires > Date.now() && sessions.size < maxSessions) break
      sessions.delete(token)
    }
    const token = random()
    sessions.set(token, { name, expires: Date.now() + sessionMs, formKey: random() })
    log.success('admin', 'login')
    redirect(response, '/', [cookie(sessionCookie, token, sessionMs / 1000), cookie(loginCookie, '', 0)])
  }

  async function answer(request: IncomingMessage, response: ServerResponse, nonce: string): Promise<void> {
    const send = (html: string, status = 200): void => {
      response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) }).end(html)
    }
    // Ein fremder Name, der auf diese Adresse zeigt, soll nicht als eigene Seite gelten.
    if (request.headers.host?.toLowerCase() !== new URL(origin).host) throw new ServiceError(404, 'Diese Seite gibt es nicht.')
    const target = request.url ?? '/'
    if (!target.startsWith('/') || !URL.canParse(`http://dienst${target}`)) throw new ServiceError(400, 'Ungültige Adresse.')
    const { pathname, searchParams } = new URL(`http://dienst${target}`)
    const found = findSession(request)

    if (request.method === 'GET') {
      if (pathname === '/login') {
        const { url, state } = await login.start().catch((error) => {
          log.failure('admin', 'login', error)
          throw new ServiceError(502, 'Der Anmeldedienst ist gerade nicht erreichbar.')
        })
        redirect(response, url, [cookie(loginCookie, state, 600)])
        return
      }
      if (pathname === callbackPath) {
        await finishLogin(request, response, searchParams).catch((error) => {
          if (error instanceof ServiceError) throw error
          log.failure('admin', 'login', error)
          throw new ServiceError(400, 'Die Anmeldung hat nicht geklappt. Bitte versuchen Sie es noch einmal.')
        })
        return
      }
      if (pathname !== '/' && pathname !== '/entfernen') throw new ServiceError(404, 'Diese Seite gibt es nicht.')
      if (!found) {
        send(signInPage(texts, nonce))
        return
      }
      const { name, formKey } = found.session
      if (pathname === '/') {
        send(listPage(texts, nonce, { user: name, formKey, accesses: accesses.list() }))
        return
      }
      const access = accesses.list().find(({ id }) => String(id) === searchParams.get('id'))
      if (!access) throw new ServiceError(404, 'Diesen Zugang gibt es nicht mehr.')
      send(confirmPage(texts, nonce, { user: name, formKey, access }))
      return
    }

    if (request.method !== 'POST') throw new ServiceError(405, 'Das ist hier nicht möglich.')
    if (request.headers.origin !== origin) throw new ServiceError(403, `Die Anfrage kommt nicht von der eingestellten Adresse ${origin}.`)
    if (!found) throw new ServiceError(403, 'Ihre Anmeldung ist abgelaufen. Es wurde nichts geändert.')
    const form = new URLSearchParams((await readBody(request, 10_000)).toString('utf8'))
    const { token, session } = found
    if (!isSame(form.get('formKey') ?? '', session.formKey)) {
      throw new ServiceError(409, 'Dieses Formular wurde schon abgeschickt oder ist veraltet. Es wurde nichts geändert.')
    }
    session.formKey = random()
    if (pathname === '/abmelden') {
      sessions.delete(token)
      redirect(response, '/', [cookie(sessionCookie, '', 0)])
    } else if (pathname === '/einladen') {
      const name = (form.get('name') ?? '').trim()
      const isRepeated = accesses.list().some((access) => access.name === name)
      const code = options.invite(name)
      log.success('admin', 'invite')
      send(invitationPage(texts, nonce, { user: session.name, formKey: session.formKey, name, code, isRepeated }))
    } else if (pathname === '/entfernen') {
      const id = Number(form.get('id'))
      if (!accesses.list().some((access) => access.id === id)) throw new ServiceError(404, 'Diesen Zugang gibt es nicht mehr.')
      accesses.remove(id)
      log.success('admin', 'remove')
      redirect(response, '/')
    } else throw new ServiceError(404, 'Diese Seite gibt es nicht.')
  }

  const server = createServer(async (request, response) => {
    const nonce = randomBytes(16).toString('base64')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Cache-Control', 'no-store')
    // Mit „no-referrer“ schickte der Browser beim Absenden „Origin: null“.
    response.setHeader('Referrer-Policy', 'same-origin')
    response.setHeader('Content-Security-Policy', `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; `
      + "base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    try {
      await answer(request, response, nonce)
    } catch (error) {
      if (!(error instanceof ServiceError)) log.failure('admin', 'request', error)
      if (response.headersSent) {
        response.destroy()
        return
      }
      const status = error instanceof ServiceError ? error.status : 500
      if (status === 413) response.setHeader('Connection', 'close')
      const html = messagePage(texts, nonce, error instanceof ServiceError ? error.message : 'Der Dienst hat gerade ein Problem.')
      response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' }).end(html)
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, options.address, resolve)
  })
  return {
    port: (server.address() as AddressInfo).port,
    close: async () => {
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      server.closeAllConnections()
      await closed
    }
  }
}
