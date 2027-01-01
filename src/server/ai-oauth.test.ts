import { get as httpGet } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aiPaths } from './ai-oauth'
import { readConfig } from './config'
import { aiRedirect, aiState, authorizePath, confirm, connectAi, newProgram, redeem, register, renew, requestOn } from './test-ai'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'

describe('Einstellungen des KI-Zugangs', () => {
  const read = (env: Record<string, string>) => readConfig({
    ORIGIN: 'https://a.example.org', OIDC_ISSUER: 'https://id.example.org', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b', ...env
  })

  it('nehmen ohne Angabe die Adresse des Servers', () => {
    expect(read({})).toMatchObject({ aiOrigin: 'https://a.example.org', aiRedirectUris: [] })
    expect(read({ ORIGIN: 'http://nas.example:8080' }).aiOrigin).toBe('http://nas.example:8080')
    // So reicht compose.swag.yaml nicht gesetzte Werte weiter.
    expect(read({ AI_ORIGIN: '', AI_REDIRECT_URIS: ' ' })).toMatchObject({ aiOrigin: 'https://a.example.org', aiRedirectUris: [] })
  })

  it('erlauben eine eigene Adresse und die der Besucher', () => {
    expect(read({ AI_ORIGIN: 'https://b.example.org/' }).aiOrigin).toBe('https://b.example.org')
    expect(read({ AI_ORIGIN: 'https://b.example.org', GUEST_ORIGIN: 'https://b.example.org' }).aiOrigin).toBe('https://b.example.org')
    expect(read({ AI_ORIGIN: 'http://localhost:8080' }).aiOrigin).toBe('http://localhost:8080')
  })

  it('lehnen unverschlüsselte Adressen und Pfade ab', () => {
    expect(() => read({ AI_ORIGIN: 'http://b.example.org' })).toThrow('AI_ORIGIN muss mit https:// beginnen')
    expect(() => read({ AI_ORIGIN: 'https://b.example.org/mcp' })).toThrow('Pfad')
  })

  it('nehmen weitere Rückkehradressen nur vollständig und verschlüsselt', () => {
    expect(read({ AI_REDIRECT_URIS: 'https://x.example/cb, https://y.example/cb,' }).aiRedirectUris)
      .toEqual(['https://x.example/cb', 'https://y.example/cb'])
    for (const value of ['http://x.example/cb', 'https://x.example/cb#teil', 'https://name:wort@x.example/cb', 'x.example']) {
      expect(() => read({ AI_REDIRECT_URIS: value }), value).toThrow('AI_REDIRECT_URIS')
    }
  })

  it('gibt es in der Demo nicht', () => {
    expect(readConfig({ DEMO: '1', AI_ORIGIN: 'https://b.example.org' })).not.toHaveProperty('aiOrigin')
  })
})

const roles = { ROLE_ADMIN_GROUP: 'verwalten', ROLE_EDITOR_GROUP: 'bearbeiten', ROLE_VIEWER_GROUP: 'ansehen' }
let issuer: FakeIssuer
let server: TestServer
let dataDir: string
/** Adresse der KI-Programme; „server.origin“ ist die im Heimnetz. */
let ai: string
let frodo: Client

async function signIn(group = 'verwalten', sub = 'person-1', name = 'Frodo'): Promise<Client> {
  issuer.claims = { sub, name, groups: [group] }
  const client = new Client(server.origin)
  expect((await client.open('/login')).status).toBe(200)
  return client
}

async function start(env: Record<string, string> = { AI_ORIGIN: 'http://localhost:{port}' }, enabled = true): Promise<void> {
  issuer = await startIssuer()
  dataDir = tempFolder()
  server = await startTestServer({ ...oidcEnv(issuer, dataDir), ...roles, ...env })
  ai = env['AI_ORIGIN'] ? `http://localhost:${server.port}` : server.origin
  frodo = await signIn()
  if (enabled) await frodo.call('ai:enable')
}

afterEach(async () => {
  vi.useRealTimers()
  await cleanUp()
})
const pass = (ms: number): void => void vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms })
const statusOf = async (url: string, method = 'GET'): Promise<number> => (await fetch(url, { method, redirect: 'manual' })).status
const codeOf = (url: URL): string => url.searchParams.get('code') ?? ''

describe('Adressen des KI-Zugangs', () => {
  const publicPaths = Object.values(aiPaths).filter((path) => path !== aiPaths.authorize)

  it('gibt es ausgeschaltet nirgends', async () => {
    await start(undefined, false)
    for (const origin of [ai, server.origin]) {
      for (const path of Object.values(aiPaths)) {
        expect(await statusOf(origin + path), origin + path).toBe(404)
        expect(await statusOf(origin + path, 'POST'), origin + path).toBe(404)
      }
    }
  })

  it('sind unter der eigenen Adresse die einzigen', async () => {
    await start()
    for (const path of publicPaths) {
      expect(await statusOf(ai + path), path).not.toBe(404)
      expect(await statusOf(server.origin + path), path).toBe(404)
    }
    for (const path of ['/oauth/authorize', '/', '/login', '/ansehen', '/health', '/anmeldung.css', '/abgleich/', '/einladung/x']) {
      expect(await statusOf(ai + path), path).toBe(404)
    }
    expect(await statusOf(`${ai}/api/people:list`, 'POST')).toBe(404)
    expect(await statusOf(`${server.origin}/oauth/authorize`)).toBe(303)
    expect(await statusOf(`${server.origin}/health`)).toBe(200)
  })

  it('ergänzen die Besucheradresse, ohne dort sonst etwas zu ändern', async () => {
    await start({ AI_ORIGIN: 'http://localhost:{port}', GUEST_ORIGIN: 'http://localhost:{port}' })
    expect(await statusOf(ai + aiPaths.server)).toBe(200)
    expect(await statusOf(ai + aiPaths.authorize)).toBe(404)
    expect((await fetch(`${ai}/`, { redirect: 'manual' })).headers.get('location')).toBe('/ansehen')
    expect(await statusOf(`${ai}/api/people:list`, 'POST')).toBe(403)
  })

  it('liegen ohne eigene Angabe unter der Hauptadresse', async () => {
    await start({})
    for (const path of publicPaths) expect(await statusOf(ai + path), path).not.toBe(404)
    expect(await statusOf(`${ai}/oauth/authorize`)).toBe(303)
    expect((await connectAi(ai, frodo)).accessToken).toMatch(/^[\w-]{43}$/)
  })

  it('erkennt auch andere Schreibweisen des Hosts', async () => {
    await start({ AI_ORIGIN: 'https://ki.example.org' })
    const ask = (host: string, path: string): Promise<number> => new Promise((resolve, reject) => {
      httpGet({ host: '127.0.0.1', port: server.port, path, headers: { Host: host } }, (response) => {
        response.resume()
        resolve(response.statusCode!)
      }).on('error', reject)
    })
    for (const host of ['ki.example.org', 'KI.example.org', 'ki.example.org:443', 'ki.example.org.', 'ki.example.org:444', 'ki.example.org:0443', 'ki.example.org..']) {
      expect(await ask(host, '/login'), host).toBe(404)
      expect(await ask(host, aiPaths.server), host).toBe(200)
    }
  })

  it('nennen, wo sich Programme anmelden', async () => {
    await start()
    expect(await (await fetch(ai + aiPaths.resource)).json()).toMatchObject({ resource: `${ai}/mcp`, authorization_servers: [ai] })
    expect(await (await fetch(ai + aiPaths.server)).json()).toEqual({
      issuer: ai, authorization_endpoint: `${server.origin}/oauth/authorize`, token_endpoint: `${ai}/oauth/token`,
      registration_endpoint: `${ai}/oauth/register`, revocation_endpoint: `${ai}/oauth/revoke`, response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none']
    })
  })
})

describe('Anmeldung der Programme', () => {
  it('erlaubt nur bekannte Rückkehradressen', async () => {
    await start({ AI_ORIGIN: 'http://localhost:{port}', AI_REDIRECT_URIS: 'https://ki.example/cb' })
    for (const uri of ['https://claude.ai/api/mcp/auth_callback', 'http://localhost:1/cb', 'http://127.0.0.1:1/cb', 'https://ki.example/cb']) {
      expect((await register(ai, [uri])).status, uri).toBe(201)
    }
    for (const uris of [
      ['https://claude.ai/api/mcp/auth_callback/'], ['https://claude.ai.example/api/mcp/auth_callback'], ['http://localhost.example/cb'],
      ['http://localhost@example.org/cb'], ['https://localhost/cb'], ['javascript:alert(1)'], ['https://ki.example/cb?x=1'], [1], [], undefined,
      'http://localhost/cb', ['http://localhost/1', 'https://example.org/2'], Array.from({ length: 6 }, (_, index) => `http://localhost/${index}`)
    ]) {
      // „undefined“ stünde hier für die Vorgabe der Hilfe.
      const response = await register(ai, uris ?? null)
      expect(response.status, String(uris)).toBe(400)
      expect(await response.json()).toMatchObject({ error: 'invalid_redirect_uri' })
    }
  })

  it('beantwortet Unlesbares und zu Großes, ohne zu scheitern', async () => {
    await start()
    const send = (path: string, body: string) => fetch(ai + path, { method: 'POST', body })
    for (const body of ['', 'null', '[]', '{', '"x"']) expect((await send(aiPaths.register, body)).status, body).toBe(400)
    expect((await send(aiPaths.token, '')).status).toBe(401)
    for (const path of [aiPaths.register, aiPaths.token, aiPaths.revoke]) {
      expect((await send(path, 'x'.repeat(70_000))).status, path).toBe(413)
    }
  })
})

describe('Bestätigungsseite', () => {
  beforeEach(() => start())

  it('leitet Unbekanntes nirgendwohin weiter', async () => {
    const id = await newProgram(ai)
    for (const [clientId, redirect] of [['x', aiRedirect], [id, 'https://example.org/'], [id, 'http://localhost:3118/anders']]) {
      const response = await frodo.get(authorizePath(ai, clientId, { redirect_uri: redirect }))
      expect(response.status).toBe(400)
      expect(response.headers.get('location')).toBeNull()
    }
    expect((await frodo.get(authorizePath(ai, id, { redirect_uri: 'http://localhost:9999/callback' }))).status).toBe(303)
  })

  it('meldet dem Programm falsche Verfahren', async () => {
    const id = await newProgram(ai)
    for (const [changes, error] of [
      [{ response_type: 'token' }, 'unsupported_response_type'], [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ code_challenge: 'kurz' }, 'invalid_request'], [{ resource: 'https://example.org/mcp' }, 'invalid_target']
    ] as Array<[Record<string, string>, string]>) {
      const url = new URL((await frodo.get(authorizePath(ai, id, changes))).headers.get('location')!)
      expect(url.origin + url.pathname).toBe(aiRedirect)
      expect(Object.fromEntries(url.searchParams)).toEqual({ error, state: aiState })
    }
  })

  it('kommt nach der Anmeldung von selbst wieder und führt zum Programm zurück', async () => {
    const client = new Client(server.origin)
    const first = await client.get(authorizePath(ai, await newProgram(ai)))
    // „state“ und Prüfwert bleiben so nicht in der Adresszeile.
    expect(first.headers.get('location')).toBe('/oauth/authorize')
    expect((await client.get('/oauth/authorize')).headers.get('location')).toBe('/login')
    const page = await (await client.open('/login')).text()
    expect(page).toContain('Testprogramm')
    const back = await client.submitForm('/oauth/authorize', { request: requestOn(page), decision: 'allow' })
    expect(back.status).toBe(303)
    const url = new URL(back.headers.get('location')!)
    expect(url.origin + url.pathname).toBe(aiRedirect)
    expect(url.searchParams.get('state')).toBe(aiState)
    expect(codeOf(url)).toMatch(/^[\w-]{43}$/)
    // Danach führt die Anmeldung wieder zum Stammbaum.
    expect(await (await client.open('/login')).text()).toContain('Oberfläche')
  })

  it('verlangt ein Konto, das gemeinsame Passwort genügt nicht', async () => {
    await frodo.call('guest:set-password', 'langes Passwort')
    const visitor = new Client(server.origin)
    expect((await visitor.submitForm('/ansehen', { password: 'langes Passwort' })).status).toBe(303)
    await visitor.get(authorizePath(ai, await newProgram(ai)))
    expect((await visitor.get('/oauth/authorize')).headers.get('location')).toBe('/login')
  })

  it('nennt Programm, Ziel, Konto und Rolle, Fremdes nur als Text', async () => {
    const claude = 'https://claude.ai/api/mcp/auth_callback'
    const show = async (name: string): Promise<{ page: string; policy: string }> => {
      const response = await frodo.open(authorizePath(ai, await newProgram(ai, [claude], name), { redirect_uri: claude }))
      return { page: await response.text(), policy: response.headers.get('content-security-policy')! }
    }
    const { page, policy } = await show('Claude')
    for (const text of ['Claude', '<strong>claude.ai</strong>', 'Frodo', 'Verwalten', 'nichts ändern']) expect(page).toContain(text)
    expect(policy).toContain("form-action 'self' https://claude.ai;")
    const attack = (await show('<img src=x onerror=alert(1)>')).page
    expect(attack).not.toContain('<img')
    expect(attack).toContain('&#60;img')
    expect((await show('n'.repeat(500))).page.match(/n{30,}/)![0]).toHaveLength(60)
    // Zeichen, die die Leserichtung umkehren, könnten den Satz verfälschen.
    expect((await show('Cl\u202eaude\u0007')).page).not.toMatch(/[\u202e\u0007]/)
    expect((await frodo.get('/')).headers.get('content-security-policy')).toContain("form-action 'none'")
  })

  it('führt nach dem Ablehnen mit einer Absage zurück', async () => {
    const url = await confirm(frodo, authorizePath(ai, await newProgram(ai)), 'deny')
    expect(Object.fromEntries(url.searchParams)).toEqual({ error: 'access_denied', state: aiState })
  })

  it('gilt nur für diesen Browser, dieses Konto und die eigene Seite', async () => {
    const page = await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text()
    const fields = { request: requestOn(page), decision: 'allow' }
    for (const origin of [null, 'null', 'https://example.org', ai]) {
      expect((await frodo.submitForm('/oauth/authorize', fields, origin)).status, String(origin)).toBe(403)
    }
    const other = await signIn('verwalten', 'person-2', 'Bilbo')
    expect((await other.submitForm('/oauth/authorize', fields)).headers.get('location')).toBeNull()
    // Derselbe Browser, inzwischen mit einem anderen Konto.
    const switched = frodo.copy()
    issuer.claims = { sub: 'person-2', name: 'Bilbo', groups: ['ansehen'] }
    await switched.get((await (async () => {
      const login = await switched.get('/login')
      return switched.get(login.headers.get('location')!)
    })()).headers.get('location')!)
    expect((await switched.submitForm('/oauth/authorize', fields)).headers.get('location')).toBeNull()
    // Für das richtige Konto gilt die Anfrage weiter.
    expect((await frodo.submitForm('/oauth/authorize', fields)).status).toBe(303)
  })

  it('gilt nicht für ein Konto, das sich inzwischen in einem anderen Tab angemeldet hat', async () => {
    const request = requestOn(await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text())
    issuer.claims = { sub: 'person-2', name: 'Bilbo', groups: ['ansehen'] }
    const page = await (await frodo.open('/login')).text()
    expect(page).toContain('Bilbo')
    // Der erste Tab zeigt noch „Frodo (Verwalten)“.
    expect((await frodo.submitForm('/oauth/authorize', { request, decision: 'allow' })).headers.get('location')).toBeNull()
    expect((await frodo.submitForm('/oauth/authorize', { request: requestOn(page), decision: 'allow' })).status).toBe(303)
  })

  it('verspricht nach der Anmeldung nichts, was schon verfallen ist', async () => {
    const request = requestOn(await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text())
    await frodo.call('session:end')
    pass(11 * 60_000)
    expect(await (await frodo.submitForm('/oauth/authorize', { request, decision: 'allow' })).text()).toContain('gilt nicht mehr')
  })

  it('erklärt, dass der Zugang inzwischen aus ist', async () => {
    const request = requestOn(await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text())
    await frodo.call('ai:disable')
    const response = await frodo.submitForm('/oauth/authorize', { request, decision: 'allow' })
    expect(response.status).toBe(404)
    expect(response.headers.get('content-type')).toContain('text/html')
    expect(await response.text()).toContain('ausgeschaltet')
  })

  it('erklärt verfallene und doppelt abgeschickte Anfragen', async () => {
    const request = requestOn(await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text())
    const submit = () => frodo.submitForm('/oauth/authorize', { request, decision: 'allow' })
    expect((await submit()).status).toBe(303)
    const again = await submit()
    expect(again.headers.get('location')).toBeNull()
    expect(await again.text()).toContain('Diese Anfrage gilt nicht mehr. Bitte beginnen Sie im KI-Programm neu.')
    const late = requestOn(await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text())
    pass(2 * 60 * 60_000)
    const response = await frodo.submitForm('/oauth/authorize', { request: late, decision: 'allow' })
    expect(response.headers.get('location')).toBeNull()
    expect(await response.text()).toContain('gilt nicht mehr')
    expect((await frodo.get('/oauth/authorize')).status).toBe(400)
  })

  it('unterscheidet zwei offene Anfragen desselben Browsers', async () => {
    const pages = []
    for (const name of ['Eins', 'Zwei']) pages.push(await (await frodo.open(authorizePath(ai, await newProgram(ai, undefined, name)))).text())
    expect(pages[0]).toContain('Eins')
    expect(pages[1]).toContain('Zwei')
    for (const page of pages) {
      expect((await frodo.submitForm('/oauth/authorize', { request: requestOn(page), decision: 'allow' })).status).toBe(303)
    }
  })

  it('leitet nach abgelaufener Anmeldung nicht aus dem Formular heraus weiter', async () => {
    const request = requestOn(await (await frodo.open(authorizePath(ai, await newProgram(ai)))).text())
    await frodo.call('session:end')
    const response = await frodo.submitForm('/oauth/authorize', { request, decision: 'allow' })
    // Die Regel „form-action“ hielte eine Weiterleitung zum Anmeldedienst auf.
    expect(response.status).toBe(403)
    expect(await response.text()).toContain('href="/login"')
  })
})

describe('Zugang der Programme', () => {
  beforeEach(() => start())
  const newCode = async (clientId: string): Promise<string> => codeOf(await confirm(frodo, authorizePath(ai, clientId)))
  const refusal = async (response: Response): Promise<[number, string]> =>
    [response.status, ((await response.json()) as { error: string }).error]

  it('kommt nur einmal, rechtzeitig und mit allen passenden Angaben', async () => {
    const [id, other] = [await newProgram(ai), await newProgram(ai)]
    for (const changes of [
      { code_verifier: 'w'.repeat(50) }, { client_id: other }, { redirect_uri: 'http://localhost:3119/callback' }, { code: 'x' }
    ] as Array<Record<string, string>>) expect(await refusal(await redeem(ai, id, await newCode(id), changes))).toEqual([400, 'invalid_grant'])
    expect(await refusal(await redeem(ai, id, await newCode(id), { resource: 'https://example.org' }))).toEqual([400, 'invalid_target'])
    expect(await refusal(await redeem(ai, id, 'x', { grant_type: 'password' }))).toEqual([400, 'unsupported_grant_type'])

    const code = await newCode(id)
    const response = await redeem(ai, id, code)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({
      access_token: expect.stringMatching(/^[\w-]{43}$/), refresh_token: expect.stringMatching(/^[\w-]{43}$/), token_type: 'Bearer', expires_in: 3600
    })
    expect(await refusal(await redeem(ai, id, code))).toEqual([400, 'invalid_grant'])
    const late = await newCode(id)
    pass(61_000)
    expect(await refusal(await redeem(ai, id, late))).toEqual([400, 'invalid_grant'])
  })

  it('fehlt, wenn das Konto inzwischen keine Rolle mehr hat', async () => {
    const id = await newProgram(ai)
    const code = await newCode(id)
    issuer.claims = { groups: [] }
    expect((await new Client(server.origin).open('/login')).status).toBe(403)
    expect(await refusal(await redeem(ai, id, code))).toEqual([400, 'invalid_grant'])
  })

  it('übersteht einen Neustart; ein unbekanntes Programm soll sich neu anmelden', async () => {
    const { clientId, refreshToken } = await connectAi(ai, frodo)
    await server.close()
    server = await startTestServer({
      ...oidcEnv(issuer, dataDir), ...roles, PORT: String(server.port), ORIGIN: server.origin, AI_ORIGIN: ai
    })
    expect((await renew(ai, clientId, refreshToken)).status).toBe(200)
    const [{ id }] = (await frodo.call('ai:status')).connections
    await frodo.call('ai:remove', id)
    expect(await refusal(await renew(ai, clientId, refreshToken))).toEqual([401, 'invalid_client'])
  })

  it('endet durch Widerruf, der immer bestätigt wird', async () => {
    const { clientId, accessToken } = await connectAi(ai, frodo)
    const revoke = (token: string) => fetch(ai + aiPaths.revoke, { method: 'POST', body: new URLSearchParams({ client_id: clientId, token }) })
    expect((await revoke('x')).status).toBe(200)
    expect((await frodo.call('ai:status')).connections).toHaveLength(1)
    expect((await revoke(accessToken)).status).toBe(200)
    expect((await frodo.call('ai:status')).connections).toEqual([])
  })

  it('hinterlässt im Protokoll Ereignisse, aber keine Werte und Namen', async () => {
    const id = await newProgram(ai)
    const code = await newCode(id)
    const tokens = await (await redeem(ai, id, code)).json() as Record<string, string>
    const next = await (await renew(ai, id, tokens['refresh_token'])).json() as Record<string, string>
    pass(61_000)
    // Mit der Verbindung ist auch das Programm weg; nur so meldet es sich von selbst neu an.
    expect(await refusal(await renew(ai, id, tokens['refresh_token']))).toEqual([401, 'invalid_client'])
    const log = server.log.join()
    for (const secret of [id, code, aiState, ...[tokens, next].flatMap((entry) => [entry['access_token'], entry['refresh_token']]), 'Testprogramm', 'Frodo']) {
      expect(log).not.toContain(secret)
    }
    const events = server.log.map((line) => JSON.parse(line)).filter(({ module }) => module === 'ai').map(({ event }) => event)
    expect(events).toEqual(['enabled', 'program-registered', 'connected', 'refreshed', 'refresh-reused'])
  })
})

describe('Überall abmelden', () => {
  beforeEach(() => start())

  it('lässt aus einer vorher erteilten Bestätigung keine Verbindung mehr entstehen', async () => {
    const id = await newProgram(ai)
    const code = codeOf(await confirm(frodo, authorizePath(ai, id)))
    const [own] = await frodo.call('account:list')
    await frodo.call('account:sign-out', own.id, false)
    const response = await redeem(ai, id, code)
    expect([response.status, ((await response.json()) as { error: string }).error]).toEqual([400, 'invalid_grant'])
    expect((await frodo.call('ai:status')).connections).toEqual([])
  })
})
