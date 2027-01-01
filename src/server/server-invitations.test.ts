import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { invitationDays, invitationPath, type Invitation } from '../shared/invitation'
import { Accounts, invitedSessionDays } from './accounts'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type TestServer } from './test-server'

afterEach(async () => {
  vi.useRealTimers()
  await cleanUp()
})

const dayMs = 24 * 60 * 60 * 1000
const roles = { ROLE_ADMIN_GROUP: 'verwalten', ROLE_EDITOR_GROUP: 'bearbeiten', ROLE_VIEWER_GROUP: 'ansehen' }

async function start(env: Record<string, string> = roles) {
  const issuer = await startIssuer()
  issuer.claims = { groups: ['verwalten'] }
  const dataDir = tempFolder()
  const all = { ...oidcEnv(issuer, dataDir), ...env }
  const server = await startTestServer(all)
  const admin = new Client(server.origin)
  await admin.open('/login')
  await admin.call('people:list')
  await admin.call('people:create', { id: '', firstName: 'Bilbo', lastName: 'Beutlin' })
  await admin.call('people:create', { id: '', firstName: 'Geheim', lastName: 'Beutlin', private: true })
  return { server, admin, dataDir, env: all }
}

async function accept(url: string, client = new Client(new URL(url).origin), origin = client.origin): Promise<{ client: Client; response: Response }> {
  const response = await fetch(url, { method: 'POST', redirect: 'manual', headers: { Origin: origin, Cookie: client.cookieHeader } })
  client.keep(response)
  return { client, response }
}

const names = async (client: Client): Promise<string[]> =>
  (await client.call('people:list')).map(({ firstName }: { firstName: string }) => firstName).sort()

const invite = (admin: Client, name: string, role: string): Promise<Invitation> => admin.call('invite:create', name, role)

describe('Einladungen', () => {
  it('geben genau die gewählte Rolle, auch ohne eingestellte Gruppen', async () => {
    for (const env of [roles, {}]) {
      const { admin } = await start(env as Record<string, string>)
      const { client: viewer, response } = await accept((await invite(admin, ' Rosie ', 'viewer')).url)
      expect([response.status, response.headers.get('location')]).toEqual([303, '/'])
      expect((await viewer.get('/')).status).toBe(200)
      expect(await viewer.call('session:info')).toEqual({ name: 'Rosie', role: 'viewer', invited: true, demo: false })
      expect(await names(viewer)).toEqual(['Bilbo'])
      await expect(viewer.call('people:create', { id: '', firstName: 'X', lastName: 'Y' })).rejects.toThrow('nur ansehen')

      const { client: editor } = await accept((await invite(admin, 'Merry', 'editor')).url)
      expect(await names(editor)).toEqual(['Bilbo', 'Geheim'])
      await editor.call('people:create', { id: '', firstName: 'Pippin', lastName: 'Tuk' })
      for (const channel of ['invite:list', 'invite:create', 'access:pair', 'access:create', 'backup:create']) {
        expect((await editor.post(channel, '[]')).status, channel).toBe(403)
      }
    }
  })

  it('lassen sich nicht zum Verwalten und nicht ohne Namen erstellen', async () => {
    const { admin } = await start()
    for (const role of ['admin', '', undefined]) await expect(invite(admin, 'Rosie', role as string)).rejects.toThrow('Rolle')
    await expect(invite(admin, ' ', 'viewer')).rejects.toThrow('Namen')
    expect(await admin.call('invite:list')).toEqual([])
  })

  it('gelten einmal, aber eine Vorschau verbraucht sie nicht', async () => {
    const { admin } = await start()
    const { url } = await invite(admin, 'Rosie', 'viewer')
    for (let i = 0; i < 2; i++) {
      const page = await fetch(url)
      expect(page.status).toBe(200)
      expect(page.headers.getSetCookie()).toEqual([])
      expect(page.headers.get('content-security-policy')).toContain("form-action 'self'")
      expect(await page.text()).toContain('Einladung annehmen')
    }
    expect((await accept(url)).response.status).toBe(303)
    const second = await accept(url)
    expect(second.response.status).toBe(404)
    expect(second.client.cookieHeader).toBe('')
    expect((await fetch(url)).status).toBe(404)
    expect((await fetch(`${admin.origin}${invitationPath}`)).status).toBe(404)
  })

  it('geben den Code nicht als Herkunft an die nächste Seite weiter', async () => {
    const { admin } = await start()
    const { url } = await invite(admin, 'Rosie', 'viewer')
    // „strict-origin“ nennt nur die Adresse der Website. „no-referrer“ ginge nicht: Dann käme „Origin: null“, und das Annehmen scheiterte.
    const policy = (response: Response): string | null => response.headers.get('referrer-policy')
    expect(policy(await fetch(url))).toBe('strict-origin')
    expect(policy((await accept(url, admin)).response)).toBe('strict-origin')
    expect(policy((await accept(url)).response)).toBe('strict-origin')
    expect(policy(await fetch(url))).toBe('strict-origin')
  })

  it('nimmt keine fremde Seite an', async () => {
    const { admin } = await start()
    const { url } = await invite(admin, 'Rosie', 'viewer')
    expect((await accept(url, undefined, 'https://fremd.example')).response.status).toBe(403)
    expect((await accept(url)).response.status).toBe(303)
  })

  it('ersetzen keine Anmeldung mit mehr Rechten', async () => {
    const { admin } = await start()
    const { url } = await invite(admin, 'Rosie', 'viewer')
    expect((await accept(url, admin)).response.status).toBe(409)
    expect(await admin.call('session:info')).toMatchObject({ role: 'admin' })
    expect((await accept(url)).response.status).toBe(303)
  })

  it('stehen in der Liste, lassen sich erneuern und entziehen', async () => {
    const { admin, server } = await start()
    const first = await invite(admin, 'Rosie', 'editor')
    const [open] = await admin.call('invite:list')
    expect(open).toMatchObject({ name: 'Rosie', role: 'editor', openUntil: expect.any(String) })
    const second: Invitation = await admin.call('invite:renew', open.id)
    expect((await accept(first.url)).response.status).toBe(404)
    const { client: phone } = await accept(second.url)
    await phone.call('people:list')
    const { client: tablet } = await accept((await admin.call('invite:renew', open.id)).url)
    expect(await names(tablet)).toEqual(await names(phone))
    expect(await admin.call('invite:list')).toEqual([
      { id: open.id, name: 'Rosie', role: 'editor', createdAt: open.createdAt, usedAt: new Date().toISOString().slice(0, 10) }
    ])
    await admin.call('invite:remove', open.id)
    for (const client of [phone, tablet]) expect((await client.post('people:list', '[]')).status).toBe(401)
    await expect(admin.call('invite:renew', open.id)).rejects.toThrow('nicht mehr')
    expect(server.log.join('\n')).not.toMatch(/Rosie/)
  })

  it('entziehen nie ein Konto des Anmeldedienstes', async () => {
    const { admin, dataDir } = await start()
    const database = new Database(join(dataDir, 'konten.sqlite'), { readonly: true })
    const id = database.prepare('SELECT id FROM accounts').pluck().get()
    database.close()
    await admin.call('invite:remove', id)
    await expect(admin.call('invite:renew', id)).rejects.toThrow('nicht mehr')
    expect(await admin.call('session:info')).toMatchObject({ role: 'admin' })
  })

  it('überstehen einen Neustart und andere Gruppen', async () => {
    const { admin, server, env } = await start()
    const { client } = await accept((await invite(admin, 'Rosie', 'viewer')).url)
    await server.close()
    await startTestServer({ ...env, PORT: String(server.port), ORIGIN: server.origin, ROLE_ADMIN_GROUP: 'andere' })
    expect(await client.call('session:info')).toMatchObject({ role: 'viewer' })
    expect((await admin.post('people:list', '[]')).status).toBe(401)
  })

  it('führen zum Ansehen über die zweite Adresse, zum Bearbeiten nur über die erste', async () => {
    const guest = 'http://localhost:{port}'
    const { admin, server } = await start({ ...roles, GUEST_ORIGIN: guest })
    const outside = guest.replace('{port}', String(server.port))
    const viewing = await invite(admin, 'Rosie', 'viewer'), editing = await invite(admin, 'Merry', 'editor')
    expect(new URL(viewing.url).origin).toBe(outside)
    expect(new URL(editing.url).origin).toBe(server.origin)
    const { client: viewer } = await accept(viewing.url)
    expect((await viewer.get('/')).status).toBe(200)
    expect(await names(viewer)).toEqual(['Bilbo'])
    expect((await accept(editing.url.replace(server.origin, outside))).response.status).toBe(404)
    // Auch eine Anmeldung zum Bearbeiten gilt über die zweite Adresse nicht.
    const { client: editor } = await accept(editing.url)
    const elsewhere = await fetch(`${outside}/api/people:list`, { method: 'POST', body: '[]', headers: { Origin: outside, Cookie: editor.cookieHeader } })
    expect(elsewhere.status).toBe(403)
  })
})

it('löst den QR-Code für ein eigenes Gerät nicht über die zweite Adresse ein', async () => {
  const { admin, server } = await start({ ...roles, GUEST_ORIGIN: 'http://localhost:{port}' })
  await admin.call('sync:select-folder')
  await admin.call('sync:set-up', 'Apfelbaum im Garten 7')
  const link = new URL(await admin.call('access:pair', 'Pixel'))
  expect(link.origin).toBe(server.origin)
  const redeem = (origin: string): Promise<Response> =>
    fetch(`${origin}/abgleich/einrichten`, { method: 'POST', headers: { Authorization: `Bearer ${link.hash.slice(1)}` } })
  const refused = await redeem(`http://localhost:${server.port}`)
  expect(refused.status).toBeGreaterThanOrEqual(400)
  expect(await refused.text()).not.toMatch(/"key"|"access"/)
  expect(await admin.call('access:list')).toEqual([])
  expect((await redeem(server.origin)).status).toBe(200)
})

describe('Zeiten', () => {
  const setUp = () => {
    vi.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z'), toFake: ['Date'] })
    const accounts = new Accounts(join(tempFolder(), 'konten.sqlite'))
    const { account } = accounts.signIn('https://id.example', 'a', 'Frodo', 'admin')
    return { accounts, account }
  }
  const later = (ms: number): void => void vi.setSystemTime(Date.now() + ms)

  it('begrenzen offene Einladungen und verlängern benutzte Anmeldungen', () => {
    const { accounts } = setUp()
    const late = accounts.createInvitation('Zu spät', 'viewer')
    const token = accounts.createInvitation('Rosie', 'viewer')
    const session = accounts.acceptInvitation(token)!
    later(invitationDays * dayMs)
    expect(accounts.findInvitation(late)).toBeUndefined()
    expect(accounts.acceptInvitation(late)).toBeUndefined()
    later((invitedSessionDays - 10) * dayMs)
    expect(accounts.find(session)).toMatchObject({ name: 'Rosie', invited: true })
    later((invitedSessionDays - 1) * dayMs)
    expect(accounts.find(session)).toBeDefined()
    later((invitedSessionDays + 1) * dayMs)
    expect(accounts.find(session)).toBeUndefined()
    accounts.close()
  })

  it('begrenzen den QR-Code für ein eigenes Gerät, der nur einmal gilt', () => {
    const { accounts, account } = setUp()
    const late = accounts.createPairing(account.id, 'Pixel')
    later(10 * 60 * 1000)
    expect(accounts.redeemPairing(late)).toBeUndefined()
    expect(accounts.listAccess()).toEqual([])
    const token = accounts.createPairing(account.id, 'Pixel')
    expect(accounts.hasAccess(accounts.redeemPairing(token)!.access)).toBe(true)
    expect(accounts.redeemPairing(token)).toBeUndefined()
    accounts.close()
  })
})

it('ergänzt eine Kontendatei aus Version 2.2', () => {
  const path = join(tempFolder(), 'konten.sqlite')
  const old = new Database(path)
  old.exec(`
    CREATE TABLE accounts (id TEXT PRIMARY KEY, issuer TEXT NOT NULL, subject TEXT NOT NULL, name TEXT NOT NULL, settings TEXT,
      created_at TEXT NOT NULL, UNIQUE (issuer, subject));
    INSERT INTO accounts VALUES ('1', 'https://id.example', 'a', 'Frodo', NULL, '2026-12-27');
  `)
  old.close()
  for (let i = 0; i < 2; i++) {
    const accounts = new Accounts(path)
    expect(accounts.listInvited()).toHaveLength(i)
    accounts.createInvitation('Rosie', 'viewer')
    accounts.close()
  }
})
