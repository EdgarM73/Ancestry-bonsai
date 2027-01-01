import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readConfig } from './config'
import { startServer, type RunningServer } from './server'

const closers: Array<() => unknown> = []

export async function cleanUp(): Promise<void> {
  for (const close of closers.splice(0).reverse()) await close()
}

export function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'bonsai-server-test-'))
  closers.push(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  closers.push(() => new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections()
  }))
  return (server.address() as AddressInfo).port
}

export interface FakeIssuer {
  url: string
  /** Überschreibt einzelne Angaben des nächsten Tokens. */
  claims: Record<string, unknown>
  userInfo: Record<string, unknown>
}

/** Ein Anmeldedienst nur für den Test; prüft Kennung, Geheimnis, Rückkehradresse und PKCE wie ein echter. */
export async function startIssuer(): Promise<FakeIssuer> {
  const codes = new Map<string, URLSearchParams>()
  const issuer: FakeIssuer = { url: '', claims: {}, userInfo: {} }
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, issuer.url)
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    }
    if (url.pathname === '/.well-known/openid-configuration') {
      json(200, {
        issuer: issuer.url, authorization_endpoint: `${issuer.url}/authorize`, token_endpoint: `${issuer.url}/token`,
        userinfo_endpoint: `${issuer.url}/userinfo`
      })
    } else if (url.pathname === '/authorize') {
      const code = `code-${codes.size}`
      codes.set(code, url.searchParams)
      const back = new URL(url.searchParams.get('redirect_uri')!)
      back.searchParams.set('code', code)
      back.searchParams.set('state', url.searchParams.get('state')!)
      response.writeHead(302, { Location: back.href }).end()
    } else if (url.pathname === '/token') {
      let body = ''
      for await (const chunk of request) body += chunk
      const given = new URLSearchParams(body)
      const asked = codes.get(given.get('code') ?? '')
      codes.delete(given.get('code') ?? '')
      const challenge = createHash('sha256').update(given.get('code_verifier') ?? '').digest('base64url')
      if (!asked || challenge !== asked.get('code_challenge') || given.get('redirect_uri') !== asked.get('redirect_uri')
        || request.headers.authorization !== `Basic ${Buffer.from('bonsai:geheim').toString('base64')}`) {
        json(400, { error: 'invalid_grant' })
        return
      }
      const claims = {
        iss: issuer.url, aud: 'bonsai', sub: 'person-1', name: 'Frodo', nonce: asked.get('nonce'),
        exp: Math.floor(Date.now() / 1000) + 60, ...issuer.claims
      }
      json(200, { access_token: 'zugang', id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` })
    } else json(200, issuer.userInfo)
  })
  issuer.url = `http://127.0.0.1:${await listen(server)}`
  return issuer
}

/** Ein Browser mit eigenen Cookies. */
export class Client {
  private readonly cookies = new Map<string, string>()
  revision = ''

  constructor(readonly origin: string) {}

  /** Derselbe Browser mit den Cookies, die er jetzt hat. */
  copy(origin = this.origin): Client {
    const copy = new Client(origin)
    for (const [name, value] of this.cookies) copy.cookies.set(name, value)
    return copy
  }

  get cookieHeader(): string {
    return [...this.cookies].map((entry) => entry.join('=')).join('; ')
  }

  async get(path: string): Promise<Response> {
    const url = new URL(path, this.origin)
    const own = url.origin === this.origin
    const response = await fetch(url, {
      redirect: 'manual', headers: own ? { Cookie: this.cookieHeader } : {}
    })
    if (own) this.keep(response)
    return response
  }

  /** Merkt sich die Cookies einer Antwort. */
  keep(response: Response): void {
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/)!
      if (value) this.cookies.set(name, value)
      else this.cookies.delete(name)
    }
  }

  /** Folgt allen Weiterleitungen, auch über den Anmeldedienst. */
  async open(path: string): Promise<Response> {
    let response = await this.get(path)
    for (let step = 0; step < 6 && response.headers.has('location'); step++) {
      response = await this.get(response.headers.get('location')!)
    }
    return response
  }

  post(channel: string, body: BodyInit, headers: Record<string, string> = {}): Promise<Response> {
    return fetch(`${this.origin}/api/${channel}`, {
      method: 'POST', body,
      headers: {
        Origin: this.origin, 'X-Revision': this.revision,
        Cookie: this.cookieHeader, ...headers
      }
    })
  }

  /** Schickt ein Formular ab, ohne der Weiterleitung zu folgen. */
  async submitForm(path: string, fields: Record<string, string>, origin: string | null = this.origin): Promise<Response> {
    const response = await fetch(new URL(path, this.origin), {
      method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
      headers: { Cookie: this.cookieHeader, ...(origin === null ? {} : { Origin: origin }) }
    })
    this.keep(response)
    return response
  }

  private async read(response: Response): Promise<any> {
    const answer = await response.json()
    if (answer.revision) this.revision = answer.revision
    if (!response.ok) throw new Error(answer.error)
    return answer.result
  }

  async call(channel: string, ...args: unknown[]): Promise<any> {
    return this.read(await this.post(channel, JSON.stringify(args)))
  }

  async upload(channel: string, name: string, bytes: Uint8Array<ArrayBuffer>): Promise<any> {
    return this.read(await this.post(channel, bytes, { 'X-File-Name': encodeURIComponent(name) }))
  }
}

export interface TestServer extends RunningServer {
  origin: string
  log: string[]
}

/** „{port}“ in den Einstellungen steht für den vergebenen Port. */
export async function startTestServer(env: Record<string, string>): Promise<TestServer> {
  const publicDir = tempFolder()
  mkdirSync(join(publicDir, 'assets'))
  writeFileSync(join(publicDir, 'server.html'), '<!doctype html><title>Oberfläche</title>')
  writeFileSync(join(publicDir, 'assets', 'app.js'), '1')
  // Die eigene Adresse steht erst fest, wenn der Port vergeben ist; deshalb wird er vorher reserviert.
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = (probe.address() as AddressInfo).port
  await new Promise((resolve) => probe.close(resolve))
  const origin = `http://127.0.0.1:${port}`
  const log: string[] = []
  const given = Object.fromEntries(Object.entries(env).map(([name, value]) => [name, value.replace('{port}', String(port))]))
  const running = await startServer(
    readConfig({ PORT: String(port), ORIGIN: origin, ...given }), publicDir, (line) => log.push(line))
  let closed: Promise<void> | undefined
  const close = (): Promise<void> => closed ??= running.close()
    // Der Test soll nach einem Neustart keine Verbindung zum alten Server weiterverwenden.
    .then(() => new Promise((resolve) => setTimeout(resolve, 100)))
  closers.push(close)
  return { ...running, close, origin, log }
}

export const oidcEnv = (issuer: FakeIssuer, dataDir: string): Record<string, string> => ({
  DATA_DIR: dataDir, OIDC_ISSUER: issuer.url, OIDC_CLIENT_ID: 'bonsai', OIDC_CLIENT_SECRET: 'geheim'
})

/** Ein JPEG ohne Kameraangaben, wie es beim Neuzeichnen entsteht; „size“ füllt die Bilddaten. */
export const tinyJpeg = (size = 8): Buffer<ArrayBuffer> => Buffer.concat([
  Buffer.from('ffd8ffe000104a46494600010100000100010000ffda000300', 'hex'), Buffer.alloc(size, 7), Buffer.from('ffd9', 'hex')
])
