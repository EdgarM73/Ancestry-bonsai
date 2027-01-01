import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { EventLog } from '../main/event-log'
import { isAllowed, requiredRole, roleChannels, type Role } from '../shared/roles'
import { Accounts } from './accounts'
import { readConfig } from './config'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'
import { Tree } from './tree'

afterEach(cleanUp)

const roleEnv = { ROLE_ADMIN_GROUP: 'verwalten', ROLE_EDITOR_GROUP: 'bearbeiten', ROLE_VIEWER_GROUP: 'ansehen' }

/** Unabhängig von der Tabelle notiert, damit ein Versehen dort auffällt. */
const adminOnly = [
  'access:create', 'access:list', 'access:pair', 'access:remove', 'account:list', 'account:sign-out', 'ai:disable', 'ai:enable', 'backup:create', 'backup:restore', 'gedcom:check-export',
  'gedcom:export', 'gedcom:import', 'gedcom:select', 'guest:remove', 'guest:set-password', 'guest:status', 'invite:create',
  'invite:remove', 'invite:renew', 'reader:create', 'reader:list', 'reader:remove', 'sync:join', 'sync:leave', 'sync:publish', 'sync:remove-device',
  'sync:select-folder', 'sync:set-up', 'sync:unlock'
]

const viewerAllowed = [
  'ai:remove', 'ai:status', 'media:list', 'media:preview', 'participants:list', 'people:list', 'places:list-details',
  'portraits:list', 'relationships:list', 'repositories:list', 'session:end', 'session:info', 'settings:get',
  'settings:save', 'sources:list', 'tree:revision'
]

async function start(env: Record<string, string> = roleEnv): Promise<{ issuer: FakeIssuer; dataDir: string; server: TestServer }> {
  const issuer = await startIssuer()
  const dataDir = tempFolder()
  return { issuer, dataDir, server: await startTestServer({ ...oidcEnv(issuer, dataDir), ...env }) }
}

const restart = async (server: TestServer, issuer: FakeIssuer, dataDir: string, env: Record<string, string>): Promise<void> => {
  await server.close()
  await startTestServer({ ...oidcEnv(issuer, dataDir), PORT: String(server.port), ORIGIN: server.origin, ...env })
}

async function signIn(server: TestServer, issuer: FakeIssuer, groups: unknown, sub = 'person-1'): Promise<Client> {
  issuer.claims = { sub, groups }
  const client = new Client(server.origin)
  expect((await client.open('/login')).status).toBe(200)
  await client.call('people:list')
  return client
}

const statusOf = async (client: Client, channel: string): Promise<number> => (await client.post(channel, 'kein JSON')).status
const person = (firstName: string) => ({ id: '', firstName, lastName: 'Beutlin', birthDate: '', birthPlace: '', private: true })

describe('Einstellungen der Rollen', () => {
  const read = (env: Record<string, string>) => readConfig({
    OIDC_ISSUER: 'https://id.example', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b', ...env
  }).oidc

  it('sind freiwillig und fragen sonst nach den Gruppen', () => {
    expect(read({ ROLE_ADMIN_GROUP: ' ', ROLE_EDITOR_GROUP: '' })).toMatchObject({ scopes: 'openid profile' })
    expect(read({})?.roles).toBeUndefined()
    expect(read(roleEnv)).toMatchObject({
      scopes: 'openid profile groups', roles: [
        { role: 'admin', group: 'verwalten' }, { role: 'editor', group: 'bearbeiten' }, { role: 'viewer', group: 'ansehen' }
      ]
    })
    expect(read({ ROLE_ADMIN_GROUP: 'verwalten' })?.roles).toEqual([{ role: 'admin', group: 'verwalten' }])
    expect(read({ ...roleEnv, OIDC_SCOPES: 'openid rollen' })?.scopes).toBe('openid rollen')
  })

  it('lehnen ab, was niemanden verwalten ließe oder mehrdeutig ist', () => {
    expect(() => read({ ROLE_EDITOR_GROUP: 'bearbeiten' })).toThrow('ROLE_ADMIN_GROUP')
    expect(() => read({ ROLE_ADMIN_GROUP: 'a', ROLE_EDITOR_GROUP: 'a' })).toThrow('verschiedene')
    expect(() => read({ ROLE_VIEWER_GROUP: 'ansehen' })).toThrow('ROLE_ADMIN_GROUP')
    expect(() => read({ ...roleEnv, ROLE_VIEWER_GROUP: 'bearbeiten' })).toThrow('verschiedene')
  })
})

describe('Rechte je Anfrage', () => {
  it('nennen genau die Anfragen, die der Server kennt', async () => {
    const config = readConfig({
      DATA_DIR: tempFolder(), OIDC_ISSUER: 'https://id.example', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b'
    })
    const tree = new Tree(config, new EventLog('', () => {}))
    const known = [...tree.channels, 'session:info', 'session:end', 'gedcom:select', 'backup:restore',
      'access:list', 'access:create', 'access:pair', 'access:remove', 'account:list', 'account:sign-out', 'invite:create', 'invite:renew', 'invite:remove', 'guest:status', 'guest:set-password', 'guest:remove',
      'ai:status', 'ai:enable', 'ai:disable', 'ai:remove', 'reader:list', 'reader:create', 'reader:remove']
    await tree.close()
    expect([...roleChannels].sort()).toEqual([...new Set(known)].sort())
    expect(roleChannels.filter((channel) => requiredRole(channel) === 'admin').sort()).toEqual(adminOnly)
    expect(roleChannels.filter((channel) => requiredRole(channel) === 'viewer').sort()).toEqual(viewerAllowed)
    expect(roleChannels.some((channel) => isAllowed('unbekannt' as Role, channel))).toBe(false)
  })

  it.each<[Role, string]>([
    ['admin', 'verwalten'], ['editor', 'bearbeiten'], ['viewer', 'ansehen']
  ])('gelten für die Rolle %s', async (role, group) => {
    const { server, issuer } = await start()
    const client = await signIn(server, issuer, [group])
    expect(await client.call('session:info')).toEqual({ name: 'Frodo', role, demo: false })
    // „session:end“ beendet die Anmeldung und kommt deshalb zuletzt.
    for (const channel of [...roleChannels.filter((name) => name !== 'session:end'), 'session:end']) {
      const status = await statusOf(client, channel)
      const denied = role === 'editor' ? adminOnly.includes(channel) : role === 'viewer' && !viewerAllowed.includes(channel)
      if (denied) expect(status, channel).toBe(403)
      else expect([200, 400], `${channel}: ${status}`).toContain(status)
    }
    expect(await statusOf(client, 'people:list')).toBe(401)
  })

  it('verbieten Unbekanntes jeder Rolle', async () => {
    const { server, issuer } = await start()
    const client = await signIn(server, issuer, ['verwalten'])
    for (const channel of ['constructor', '__proto__', 'people:', 'log:show', 'access:other']) {
      expect(await statusOf(client, channel), channel).toBe(404)
    }
  })

  it('lassen Bearbeiter arbeiten, aber nichts mitnehmen oder ersetzen', async () => {
    const { server, issuer } = await start()
    const client = await signIn(server, issuer, ['bearbeiten'])
    await client.call('people:create', person('Frodo'))
    const [frodo] = await client.call('people:list')
    await client.call('people:update', { ...frodo, firstName: 'Bilbo' })
    await client.call('people:delete', frodo.id)
    await client.call('people:restore', frodo.id)
    expect(await client.call('people:list')).toMatchObject([{ firstName: 'Bilbo', private: true }])

    await expect(client.call('backup:create')).rejects.toThrow('Verwalten')
    await expect(client.call('gedcom:export', { version: '7.0', privatePeople: 'include' }, true)).rejects.toThrow('Verwalten')
    await expect(client.upload('backup:restore', 'x.abk', new Uint8Array([1]))).rejects.toThrow('Verwalten')
    await expect(client.call('access:create', 'Laptop')).rejects.toThrow('Verwalten')
    expect(await client.call('people:list')).toHaveLength(1)
    const denied = server.log.map((line) => JSON.parse(line)).filter(({ result }) => result === 'error')
    expect(denied.map(({ module, event }) => `${module}:${event}`))
      .toEqual(['backup:create', 'gedcom:export', 'backup:restore', 'access:create'])
    expect(server.log.join()).not.toMatch(/Frodo|Bilbo|person-1|Laptop/)
  })
})

describe('Rolle aus den Gruppen', () => {
  it('ist bei mehreren die mit den meisten Rechten', async () => {
    const { server, issuer } = await start()
    const client = await signIn(server, issuer, ['andere', 'bearbeiten', 'verwalten'])
    expect(await client.call('session:info')).toMatchObject({ role: 'admin' })
    expect(await (await signIn(server, issuer, 'bearbeiten', 'person-2')).call('session:info')).toMatchObject({ role: 'editor' })
  })

  it('kommt notfalls aus der Benutzerauskunft, aber nur für dasselbe Konto', async () => {
    const { server, issuer } = await start()
    issuer.userInfo = { sub: 'person-1', groups: ['bearbeiten'] }
    expect(await (await signIn(server, issuer, undefined)).call('session:info')).toMatchObject({ role: 'editor', name: 'Frodo' })
    issuer.userInfo = { sub: 'person-9', groups: ['verwalten'] }
    expect((await new Client(server.origin).open('/login')).status).toBe(403)
  })

  it.each([
    ['fremder Gruppe', ['andere']], ['anderer Schreibweise', ['Verwalten', 'verwalten ']], ['leerer Liste', []],
    ['fehlender Angabe', undefined], ['unbrauchbarer Angabe', [{ name: 'verwalten' }, 1]]
  ])('fehlt bei %s, dann gibt es keinen Zugang', async (_name, groups) => {
    const { server, issuer } = await start()
    issuer.claims = { groups }
    const client = new Client(server.origin)
    const page = await client.open('/login')
    expect(page.status).toBe(403)
    expect(await page.text()).toContain('noch keine Rolle')
    expect(await statusOf(client, 'people:list')).toBe(401)
    expect(server.log.join()).toContain('no-role')
    expect(server.log.join()).not.toMatch(/Frodo|person-1|account-created/)
  })

  it('wirkt nach einer neuen Anmeldung in allen Browsern des Kontos', async () => {
    const { server, issuer } = await start()
    const first = await signIn(server, issuer, ['verwalten'])
    const other = await signIn(server, issuer, ['verwalten'], 'person-2')
    await signIn(server, issuer, ['bearbeiten'])
    expect(await statusOf(first, 'backup:create')).toBe(403)
    issuer.claims = { groups: [] }
    expect((await new Client(server.origin).open('/login')).status).toBe(403)
    expect(await statusOf(first, 'people:list')).toBe(401)
    expect(await other.call('session:info')).toMatchObject({ role: 'admin' })
  })
})

describe('Einschalten der Rollen', () => {
  it('beendet alte Anmeldungen und behält Konten, Einstellungen und Stammbaum', async () => {
    const { server, issuer, dataDir } = await start({})
    const client = await signIn(server, issuer, undefined)
    await client.call('people:create', person('Frodo'))
    await client.call('settings:save', { ...await client.call('settings:get'), pageSize: 100 })

    await restart(server, issuer, dataDir, roleEnv)
    expect(await statusOf(client, 'people:list')).toBe(401)
    const editor = await signIn(server, issuer, ['bearbeiten'])
    expect(await editor.call('people:list')).toHaveLength(1)
    expect(await editor.call('settings:get')).toMatchObject({ pageSize: 100 })
  })

  it('macht nach geänderten Gruppen eine neue Anmeldung nötig', async () => {
    const { server, issuer, dataDir } = await start()
    const client = await signIn(server, issuer, ['verwalten'])
    await restart(server, issuer, dataDir, { ROLE_ADMIN_GROUP: 'chefs', ROLE_EDITOR_GROUP: 'verwalten' })
    expect(await statusOf(client, 'people:list')).toBe(401)
  })

  it('ergänzt Kontendateien aus Version 2.1', () => {
    const path = join(tempFolder(), 'konten.sqlite')
    new Accounts(path).close()
    const old = new Database(path)
    old.exec('ALTER TABLE sessions DROP COLUMN role; ALTER TABLE sessions DROP COLUMN rules;')
    old.close()
    // Ohne Gruppen bleibt eine Anmeldung aus 2.1 gültig und darf wie bisher alles.
    const before = new Accounts(path)
    const { token } = before.signIn('https://id.example', 'a', 'A', 'admin')
    before.close()
    const raw = new Database(path)
    raw.exec('ALTER TABLE sessions DROP COLUMN role; ALTER TABLE sessions DROP COLUMN rules;')
    raw.close()
    const same = new Accounts(path)
    expect(same.find(token)).toMatchObject({ name: 'A', role: 'admin' })
    same.close()
    const withRoles = new Accounts(path, [{ role: 'admin', group: 'verwalten' }])
    expect(withRoles.find(token)).toBeUndefined()
    withRoles.close()
  })
})
