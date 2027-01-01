import { auth, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js'
import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { OAuthClientInformationMixed, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js'
import { request as httpRequest } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../shared/roles'
import type { ServerAiStatus } from '../shared/types'
import { aiPaths } from './ai-oauth'
import { aiRedirect, aiState, callTool, confirm, connectAi, postMcp, renew } from './test-ai'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'
import { Tree } from './tree'

const day = 24 * 60 * 60_000
const groups: Record<Role, string> = { admin: 'verwalten', editor: 'bearbeiten', viewer: 'ansehen' }
const roleEnv = { ROLE_ADMIN_GROUP: 'verwalten', ROLE_EDITOR_GROUP: 'bearbeiten', ROLE_VIEWER_GROUP: 'ansehen' }
let issuer: FakeIssuer
let server: TestServer
let ai: string
let frodo: Client

async function signIn(role: Role = 'admin', sub = 'person-1', name = 'Frodo'): Promise<Client> {
  issuer.claims = { sub, name, groups: [groups[role]] }
  const client = new Client(server.origin)
  expect((await client.open('/login')).status).toBe(200)
  await client.call('people:list')
  return client
}

async function start(env: Record<string, string> = { AI_ORIGIN: 'http://localhost:{port}' }): Promise<void> {
  issuer = await startIssuer()
  server = await startTestServer({ ...oidcEnv(issuer, tempFolder()), ...roleEnv, ...env })
  ai = `http://localhost:${server.port}`
  frodo = await signIn()
}

const pass = (ms: number): void => void vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms })
afterEach(async () => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  await cleanUp()
})

const person = (firstName: string, isPrivate = false) =>
  ({ id: '', firstName, lastName: 'Beutlin', birthDate: '', birthPlace: '', private: isPrivate })
const search = (token: string, suche = 'Beutlin') => callTool(ai, token, 'personen_suchen', { suche })
const namesOf = ({ value }: { value: { personen: unknown[] } }): string => JSON.stringify(value.personen)

describe('Lesen über /mcp', () => {
  beforeEach(async () => {
    await start()
    await frodo.call('ai:enable')
  })

  /** Ein Programm mit dem OAuth-Client des MCP-Pakets; merkt sich seine Angaben wie ein echtes. */
  function newSdkProgram() {
    let information: OAuthClientInformationMixed | undefined
    let tokens: OAuthTokens | undefined
    let [verifier, page] = ['', '']
    const provider: OAuthClientProvider = {
      redirectUrl: aiRedirect,
      clientMetadata: { client_name: 'Testprogramm', redirect_uris: [aiRedirect], token_endpoint_auth_method: 'none' },
      state: () => aiState, clientInformation: () => information, saveClientInformation: (value) => { information = value },
      tokens: () => tokens, saveTokens: (value) => { tokens = value }, redirectToAuthorization: (url) => { page = url.href },
      saveCodeVerifier: (value) => { verifier = value }, codeVerifier: () => verifier,
      invalidateCredentials: (scope) => {
        if (scope === 'all' || scope === 'client') information = undefined
        if (scope === 'all' || scope === 'tokens') tokens = undefined
      }
    }
    const serverUrl = ai + aiPaths.mcp
    const connect = async (): Promise<void> => {
      expect(await auth(provider, { serverUrl })).toBe('REDIRECT')
      const authorizationCode = (await confirm(frodo, page)).searchParams.get('code')!
      expect(await auth(provider, { serverUrl, authorizationCode })).toBe('AUTHORIZED')
    }
    return { provider, serverUrl, connect, tokens: () => tokens!, setTokens: (value: OAuthTokens) => { tokens = value } }
  }

  it('klappt mit dem OAuth-Client des MCP-Pakets', async () => {
    await frodo.call('people:create', person('Bilbo'))
    const { provider, serverUrl, connect, tokens } = newSdkProgram()
    await connect()
    const client = new McpClient({ name: 'test', version: '1' })
    // Der Zugang ist abgelaufen; das Programm erneuert ihn von selbst.
    const before = tokens().access_token
    pass(61 * 60_000)
    await client.connect(new StreamableHTTPClientTransport(new URL(serverUrl), { authProvider: provider }))
    expect(tokens().access_token).not.toBe(before)
    expect(client.getInstructions()).toContain('nur zum Lesen')
    expect(client.getServerVersion()?.version).toMatch(/^\d+\.\d+\.\d+/)
    expect(JSON.stringify((await client.callTool({ name: 'personen_suchen', arguments: { suche: 'Bilbo' } })).content)).toContain('Bilbo')
    await client.close()
  })

  it('bekommt gemeinsam als privat Gekennzeichnete sofort nicht mehr', async () => {
    const ids: string[] = []
    for (const name of ['Bilbo', 'Primula', 'Drogo']) ids.push((await frodo.call('people:create', person(name))).id)
    const { accessToken: token } = await connectAi(ai, frodo)
    for (const name of ['Bilbo', 'Primula', 'Drogo']) expect(namesOf(await search(token))).toContain(name)
    await frodo.call('people:mark-private', ids.slice(0, 2), true)
    const left = namesOf(await search(token))
    expect(left).toContain('Drogo')
    expect(left).not.toMatch(/Bilbo|Primula/)
    await frodo.call('people:mark-private', ids.slice(0, 2), false)
    expect(namesOf(await search(token))).toContain('Bilbo')
  })

  it('lässt sich nach einer verlorenen Antwort von selbst neu verbinden', async () => {
    const program = newSdkProgram()
    await program.connect()
    const old = program.tokens()
    expect(await auth(program.provider, { serverUrl: program.serverUrl })).toBe('AUTHORIZED')
    // Das Programm kennt nur den alten Wert und versucht es erst nach der Frist wieder.
    program.setTokens(old)
    pass(2 * 60_000)
    await program.connect()
    expect((await search(program.tokens().access_token)).isError).toBe(false)
  })

  it.each<Role>(['admin', 'editor', 'viewer'])('zeigt der Rolle %s nur Lesewerkzeuge und nichts Privates', async (role) => {
    for (const entry of [person('Bilbo'), person('Geheim', true)]) await frodo.call('people:create', entry)
    const people = await frodo.call('people:list') as Array<{ id: string; firstName: string }>
    const idOf = (name: string): string => people.find(({ firstName }) => firstName === name)!.id
    await frodo.call('relationships:create', {
      id: '', type: 'partner', fromPersonId: idOf('Bilbo'), toPersonId: idOf('Geheim'), status: 'married'
    })
    const { accessToken } = await connectAi(ai, await signIn(role, 'person-2', 'Bilbo'))

    const listed = await (await postMcp(ai, accessToken, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).json() as any
    expect(listed.result.tools.map(({ name }: { name: string }) => name)).toEqual(['personen_suchen', 'person_lesen'])
    for (const tool of ['person_erstellen', 'import_vorschlagen', 'person_loeschen']) {
      expect(await callTool(ai, accessToken, tool, {})).toMatchObject({ isError: true, text: 'Dieses Werkzeug gibt es nicht.' })
    }
    const found = await search(accessToken)
    expect(found.value.treffer).toBe(1)
    expect(namesOf(found)).not.toContain('Geheim')
    const read = await callTool(ai, accessToken, 'person_lesen', { id: idOf('Bilbo') })
    expect(read.text).not.toContain('Geheim')
    expect(read.value.partner).toEqual([])
    if (role === 'viewer') expect(read.value).not.toHaveProperty('hinweis')
    else expect(read.value.hinweis).toContain('als privat gekennzeichnet')
    expect((await callTool(ai, accessToken, 'person_lesen', { id: idOf('Geheim') })).isError).toBe(true)
    expect(await frodo.call('people:list')).toHaveLength(2)
  })

  it('verlangt einen gültigen Zugang und nennt den Weg dorthin', async () => {
    const { accessToken, refreshToken } = await connectAi(ai, frodo)
    const ping = { jsonrpc: '2.0', id: 1, method: 'ping' }
    const hint = `Bearer resource_metadata="${ai}/.well-known/oauth-protected-resource/mcp"`
    for (const token of [undefined, 'x'.repeat(43), refreshToken]) {
      const response = await postMcp(ai, token, ping)
      expect(response.status).toBe(401)
      expect(response.headers.get('www-authenticate')).toBe(hint)
    }
    expect((await postMcp(ai, undefined, ping, { Cookie: frodo.cookieHeader })).status).toBe(401)
    expect((await postMcp(ai, accessToken, ping)).status).toBe(200)
    pass(61 * 60_000)
    expect((await postMcp(ai, accessToken, ping)).status).toBe(401)
  })

  it('öffnet weder den Browserzugang noch den Geräteabgleich', async () => {
    const { accessToken } = await connectAi(ai, frodo)
    const headers = { Authorization: `Bearer ${accessToken}`, Origin: server.origin }
    for (const path of ['/api/people:list', '/abgleich/', '/abgleich/x']) {
      expect((await fetch(server.origin + path, { method: 'POST', body: '[]', headers })).status, path).toBe(401)
    }
  })

  it('lehnt ab, was keine Anfrage eines Programms ist', async () => {
    const { accessToken } = await connectAi(ai, frodo)
    const headers = { Authorization: `Bearer ${accessToken}` }
    expect((await postMcp(ai, accessToken, '{}', { Origin: 'https://example.org' })).status).toBe(403)
    expect((await postMcp(ai, accessToken, { jsonrpc: '2.0', id: 1, method: 'ping' }, { Origin: ai })).status).toBe(200)
    const get = await fetch(ai + aiPaths.mcp, { headers })
    expect(get.status).toBe(405)
    expect(get.headers.get('allow')).toBe('POST')
    expect((await postMcp(ai, accessToken, 'kein JSON')).status).toBe(400)
    expect((await postMcp(ai, accessToken, 'x'.repeat(5 * 1024 * 1024 + 1))).status).toBe(413)
  })

  it('folgt der Rolle und ruht nach 30 Tagen, ohne die Verbindung zu verlieren', async () => {
    await frodo.call('people:create', person('Geheim', true))
    let { clientId, accessToken, refreshToken } = await connectAi(ai, frodo)
    const spy = vi.spyOn(Tree.prototype, 'answerAi')
    await search(accessToken)
    await signIn('viewer')
    await search(accessToken)
    expect(spy.mock.calls.map(([role]) => role)).toEqual(['admin', 'viewer'])

    pass(31 * day)
    const response = await renew(ai, clientId, refreshToken)
    expect(response.status).toBe(200)
    accessToken = (await response.json() as { access_token: string }).access_token
    const dormant = await search(accessToken)
    expect(dormant.isError).toBe(true)
    expect(dormant.text).toContain('Bitte melden Sie sich im Stammbaum neu an')
    const admin = await signIn('admin', 'person-2', 'Bilbo')
    expect((await admin.call('ai:status')).connections).toMatchObject([{ account: 'Frodo', dormant: true }])
    await signIn('editor')
    expect((await search(accessToken)).isError).toBe(false)
  })

  it('endet mit Verbindung, Konto oder Schalter', async () => {
    const { accessToken } = await connectAi(ai, frodo)
    await frodo.call('ai:disable')
    expect((await postMcp(ai, accessToken, {})).status).toBe(404)
    await frodo.call('ai:enable')
    expect((await search(accessToken)).isError).toBe(false)
    const [{ id }] = (await frodo.call('ai:status')).connections
    await frodo.call('ai:remove', id)
    expect((await postMcp(ai, accessToken, {})).status).toBe(401)

    const { url } = await frodo.call('invite:create', 'Sam', 'editor')
    const sam = new Client(server.origin)
    expect((await sam.submitForm(new URL(url).pathname, {})).status).toBe(303)
    const other = await connectAi(ai, sam)
    expect((await search(other.accessToken)).isError).toBe(false)
    await frodo.call('invite:remove', (await frodo.call('account:list')).find(({ origin }: { origin: string }) => origin === 'invited').id)
    expect((await postMcp(ai, other.accessToken, {})).status).toBe(401)
  })

  it('liest nach dem Einspielen einer Sicherung den neuen Bestand', async () => {
    await frodo.call('people:create', person('Bilbo'))
    const { content } = await frodo.call('backup:create')
    await frodo.call('people:create', person('Drogo'))
    const { accessToken } = await connectAi(ai, frodo)
    expect((await search(accessToken)).value.treffer).toBe(2)
    await frodo.upload('backup:restore', 'x.abk', new Uint8Array(Buffer.from(content, 'base64')))
    const found = await search(accessToken)
    expect(namesOf(found)).toContain('Bilbo')
    expect(namesOf(found)).not.toContain('Drogo')
  })

  it('verrät bei einem Fehler nichts und protokolliert keinen Suchtext', async () => {
    const { accessToken } = await connectAi(ai, frodo)
    await search(accessToken, 'Suchwort')
    vi.spyOn(Tree.prototype, 'answerAi').mockRejectedValueOnce(new Error('disk image is malformed'))
    const failed = await search(accessToken, 'Suchwort')
    expect(failed).toMatchObject({ isError: true, text: 'In der App ist ein Fehler aufgetreten.' })
    const lines = server.log.map((line) => JSON.parse(line)).filter(({ event }) => event === 'tool')
    expect(lines).toMatchObject([{ module: 'ai', result: 'ok', tool: 'personen_suchen' }, { module: 'ai', result: 'error', message: 'disk image is malformed' }])
    expect(server.log.join()).not.toMatch(/Suchwort|Beutlin|Frodo/)
  })
})

describe('Verwalten der Verbindungen', () => {
  const statusOf = async (client: Client, channel: string): Promise<number> => (await client.post(channel, '[]')).status

  it('zeigt jedem die eigenen und nur „Verwalten“ alle', async () => {
    await start()
    expect(await frodo.call('ai:status')).toEqual({ enabled: false, url: `${ai}/mcp`, connections: [] })
    expect((await frodo.call('ai:enable')).enabled).toBe(true)
    const [bilbo, sam] = [await signIn('editor', 'person-2', 'Bilbo'), await signIn('viewer', 'person-3', 'Sam')]
    await connectAi(ai, frodo, 'Eins')
    await connectAi(ai, bilbo, 'Zwei')
    await connectAi(ai, sam, 'Drei')
    const all = await frodo.call('ai:status') as ServerAiStatus
    expect(all.connections).toMatchObject([
      { program: 'Eins', account: 'Frodo', own: true }, { program: 'Zwei', account: 'Bilbo', own: false },
      { program: 'Drei', account: 'Sam', own: false }
    ])
    for (const [client, index] of [[bilbo, 1], [sam, 2]] as Array<[Client, number]>) {
      const own = await client.call('ai:status') as ServerAiStatus
      expect(own.connections).toEqual([{ id: all.connections[index].id, program: all.connections[index].program, own: true, createdAt: expect.any(String) }])
      await expect(client.call('ai:remove', all.connections[0].id)).rejects.toThrow('Diese Verbindung gibt es nicht mehr.')
      expect(await statusOf(client, 'ai:enable')).toBe(403)
      expect(await statusOf(client, 'ai:disable')).toBe(403)
    }
    expect((await bilbo.call('ai:remove', all.connections[1].id)).connections).toEqual([])
    expect((await frodo.call('ai:remove', all.connections[2].id)).connections).toMatchObject([{ program: 'Eins' }])
  })

  it('gibt es weder für Besucher noch in der Demo', async () => {
    await start({ AI_ORIGIN: 'http://localhost:{port}', GUEST_ORIGIN: 'http://localhost:{port}' })
    await frodo.call('guest:set-password', 'langes Passwort')
    const channels = ['ai:status', 'ai:enable', 'ai:disable', 'ai:remove']
    for (const origin of [server.origin, ai]) {
      const visitor = new Client(origin)
      expect((await visitor.submitForm('/ansehen', { password: 'langes Passwort' })).status).toBe(303)
      for (const channel of channels) expect(await statusOf(visitor, channel), origin + channel).toBe(403)
    }
    const { url } = await frodo.call('invite:create', 'Sam', 'viewer')
    const sam = new Client(ai)
    await sam.submitForm(new URL(url).pathname, {})
    expect(await sam.call('ai:status')).toBeNull()
    expect(await statusOf(sam, 'ai:remove')).toBe(403)

    const demo = new Client((await startTestServer({ DEMO: '1', DEMO_FILE: 'test/beispiele/mittelerde.ged' })).origin)
    await demo.open('/')
    expect(await statusOf(demo, 'people:list')).toBe(200)
    for (const channel of channels) expect(await statusOf(demo, channel), channel).toBe(404)
    for (const path of Object.values(aiPaths)) expect((await demo.get(path)).status, path).toBe(404)
  })

  it('lässt sich ohne https:// nicht einschalten', async () => {
    await start({ ORIGIN: 'http://nas.example:8080' }).catch(() => undefined)
    // Anfragen an eine Adresse, die es nur im Kopf der Anfrage gibt.
    const cookies = new Map<string, string>()
    const ask = (method: string, path: string, body = ''): Promise<{ status: number; location: string; text: string }> =>
      new Promise((resolve, reject) => {
        const sent = httpRequest({
          host: '127.0.0.1', port: server.port, method, path, headers: {
            Host: 'nas.example:8080', Origin: 'http://nas.example:8080', Cookie: [...cookies].map((entry) => entry.join('=')).join('; ')
          }
        }, async (response) => {
          for (const cookie of response.headers['set-cookie'] ?? []) {
            const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/)!
            cookies.set(name, value)
          }
          let text = ''
          for await (const chunk of response) text += chunk
          resolve({ status: response.statusCode!, location: response.headers.location ?? '', text })
        }).on('error', reject)
        sent.end(body)
      })
    issuer.claims = { groups: ['verwalten'] }
    const back = await fetch((await ask('GET', '/login')).location, { redirect: 'manual' })
    const { pathname, search: query } = new URL(back.headers.get('location')!)
    expect((await ask('GET', pathname + query)).status).toBe(303)
    const enabled = await ask('POST', '/api/ai:enable', '[]')
    expect(enabled.status).toBe(400)
    expect(enabled.text).toContain('https://')
    expect(JSON.parse((await ask('POST', '/api/ai:status', '[]')).text).result.enabled).toBe(false)
  })
})
