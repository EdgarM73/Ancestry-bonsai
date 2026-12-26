import { existsSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Device, pair, password, settle, shared } from '../main/sync-test-computers'
import { syncFolderName } from '../main/sync-folder'
import { snapshot } from '../main/sync-test-devices'
import { updatePerson } from '../main/people-db'
import { parseConnectionCode } from '../shared/sync-place'
import { openDatabase } from '../main/database'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'

let issuer: FakeIssuer
let dataDir: string

beforeEach(async () => {
  issuer = await startIssuer()
  dataDir = tempFolder()
})
afterEach(cleanUp)

const start = (env: Record<string, string> = {}): Promise<TestServer> => startTestServer({ ...oidcEnv(issuer, dataDir), ...env })

async function signIn({ origin }: TestServer): Promise<Client> {
  const client = new Client(origin)
  await client.open('/login')
  await client.call('people:list')
  return client
}

const namesOf = async (client: Client): Promise<string[]> =>
  (await client.call('people:list')).map((person: { firstName: string }) => person.firstName).sort()
const add = (client: Client, firstName: string): Promise<unknown> =>
  client.call('people:create', { id: '', firstName, lastName: 'Muster' })

/** Verbindet den Server über seine Oberfläche mit dem Abgleich, der an seinem Ort liegt. */
async function joinServer(client: Client): Promise<void> {
  expect(await client.call('sync:select-folder')).toMatchObject({ exists: true })
  await client.call('sync:join', password)
  await client.call('people:list')
}

async function connect(device: Device, client: Client): Promise<string> {
  const code: string = await client.call('access:create', device.name)
  await device.service.selectServer(code)
  return code
}

/** Der Bestand des Servers, gelesen aus seiner Datenbank. */
function serverSnapshot(): unknown {
  const database = openDatabase(join(dataDir, 'ancestry-bonsai.sqlite'))
  try {
    return snapshot(database)
  } finally {
    database.close()
  }
}

/** Beide Wege enden im selben Verhalten; „place“ verbindet einen Computer mit dem Ort des Servers. */
const ways: Array<[string, () => Record<string, string>, (device: Device, client: Client) => Promise<unknown>]> = [
  ['über einen Ordner', () => ({ SYNC_DIR: shared }), (device) => device.service.selectFolder(shared)],
  ['über die Webadresse', () => ({}), connect],
  ['über die Webadresse in eine Freigabe', () => ({ SYNC_DIR: shared }), connect]
]

describe.each(ways)('Server und Desktop-App %s', (_name, env, place) => {
  it('gleichen in beiden Richtungen ab und enden im selben Bestand', async () => {
    const server = await start(env())
    const client = await signIn(server)
    const laptop = new Device('Laptop')
    laptop.person('Anna', { birthDate: '1900' })
    await place(laptop, client)
    await laptop.service.setUp(password)

    await joinServer(client)
    expect(await namesOf(client)).toEqual(['Anna'])

    await add(client, 'Berta')
    await client.call('sync:check')
    await laptop.sync()
    expect(laptop.names()).toEqual(['Anna', 'Berta'])

    laptop.person('Clara')
    await laptop.sync()
    const status = await client.call('sync:check')
    expect(status).toMatchObject({ state: 'ready', incoming: 0, open: 0 })
    expect(status.otherDevices.map(({ name }: { name: string }) => name)).toEqual(['Laptop'])
    expect(await namesOf(client)).toEqual(['Anna', 'Berta', 'Clara'])

    // Löschen und Ändern kommen ebenso an.
    await client.call('people:delete', laptop.find('Berta').id)
    await client.call('sync:check')
    await laptop.sync()
    expect(laptop.names()).toEqual(['Anna', 'Clara'])
    expect(laptop.failures).toEqual([])
    await server.close()
    expect(serverSnapshot()).toEqual(snapshot(laptop.database))
  })

  it('zeigen einen Widerspruch auf dem Server; die Entscheidung gilt überall', async () => {
    const server = await start(env())
    const client = await signIn(server)
    const laptop = new Device('Laptop')
    laptop.person('Anna', { notes: 'alt' })
    await place(laptop, client)
    await laptop.service.setUp(password)
    await joinServer(client)

    const [anna] = await client.call('people:list')
    await client.call('people:update', { ...anna, notes: 'vom Server' })
    updatePerson(laptop.database, { ...laptop.find('Anna'), notes: 'vom Laptop' })
    await laptop.sync()
    expect((await client.call('sync:check')).open).toBe(1)
    const { conflicts: [conflict] } = await client.call('sync:list-open')
    expect(conflict.choices.map(({ device }: { device: string }) => device).sort()).toEqual(['Dieser Server', 'Laptop'])
    const choice = conflict.choices.find(({ value }: { value: unknown[] }) => value[0] === 'vom Server')
    await client.call('people:list')
    await client.call('sync:decide', {
      kind: 'value', table: conflict.table, id: conflict.id, group: conflict.group, value: choice.value
    })
    expect((await client.call('sync:check')).open).toBe(0)
    expect(await laptop.sync()).toMatchObject({ open: 0 })
    expect(laptop.find('Anna').notes).toBe('vom Server')
  })

  it('räumen gemeinsam auf, und ein neues Gerät erhält danach alles', async () => {
    Device.cleanUpFrom = 4
    const server = await start(env())
    const client = await signIn(server)
    const laptop = new Device('Laptop')
    laptop.person('Anna')
    await place(laptop, client)
    await laptop.service.setUp(password)
    await joinServer(client)
    for (let number = 1; number <= 9; number++) {
      laptop.person(`Kind ${number}`)
      await laptop.sync()
      await client.call('sync:check')
    }
    for (let round = 0; round < 4; round++) {
      await laptop.sync()
      await client.call('sync:check')
    }
    const root = env()['SYNC_DIR'] ?? join(dataDir, 'abgleich')
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    expect(files.some((name) => /stand-\d+\.bin$/.test(name))).toBe(true)
    expect(files.filter((name) => /[\\/]\d{6}\.bin$/.test(name)).length).toBeLessThan(6)
    expect(files.filter((name) => name.endsWith('.tmp'))).toEqual([])

    const newcomer = new Device('Neu')
    await place(newcomer, client)
    await newcomer.service.join(password)
    expect(snapshot(newcomer.database)).toEqual(snapshot(laptop.database))
  })
})

describe('Server als Gerät', () => {
  it('ist die Grundlage, wenn dort schon ein Stammbaum liegt, und mischt beide Wege', async () => {
    const server = await start({ SYNC_DIR: shared })
    const client = await signIn(server)
    await add(client, 'Anna')
    expect(await client.call('sync:select-folder')).toEqual({ folder: join(shared, syncFolderName), exists: false })
    await client.call('sync:set-up', password)
    await client.call('people:list')

    const [byFolder, byServer] = [new Device('Ordner'), new Device('Web')]
    await byFolder.join()
    await connect(byServer, client)
    await byServer.service.join(password)
    byFolder.person('Berta')
    await byFolder.sync()
    await byServer.sync()
    expect(byServer.names()).toEqual(['Anna', 'Berta'])
    byServer.person('Clara')
    await byServer.sync()
    await client.call('sync:check')
    expect(await namesOf(client)).toEqual(['Anna', 'Berta', 'Clara'])
  })

  it('lehnt eine Änderung ab, wenn inzwischen eine fremde übernommen wurde; Nachsehen allein ändert den Stand nicht', async () => {
    const server = await start({ SYNC_DIR: shared })
    const client = await signIn(server)
    await add(client, 'Anna')
    await client.call('sync:select-folder')
    await client.call('sync:set-up', password)
    await client.call('people:list')
    const laptop = new Device('Laptop')
    await laptop.join()

    const before = client.revision
    await client.call('sync:check')
    await client.call('sync:list-open')
    expect(client.revision).toBe(before)

    const other = client.copy()
    await other.call('people:list')
    laptop.person('Berta')
    await laptop.sync()
    await client.call('sync:check')
    await expect(add(other, 'Clara')).rejects.toThrow('inzwischen an anderer Stelle geändert')
    await add(other, 'Clara')
    expect(await namesOf(client)).toEqual(['Anna', 'Berta', 'Clara'])
  })

  it('löst einen Abgleich über einen Cloud-Ordner ab, ohne dass etwas verloren geht', async () => {
    const [laptop, computer] = await pair()
    computer.person('Berta')
    await settle(laptop, computer)
    const client = await signIn(await start())
    for (const device of [laptop, computer]) await device.service.leave()
    await connect(laptop, client)
    await laptop.service.setUp(password)
    await connect(computer, client)
    await computer.service.join(password)
    await joinServer(client)
    computer.person('Clara')
    await computer.sync()
    await client.call('sync:check')
    await laptop.sync()
    expect(laptop.names()).toEqual(['Anna', 'Berta', 'Clara'])
    expect(await namesOf(client)).toEqual(['Anna', 'Berta', 'Clara'])
  })

  it('gleicht nach einem Neustart ohne Kennwort weiter ab und legt beim Beenden noch alles ab', async () => {
    const first = await start({ SYNC_DIR: shared })
    let client = await signIn(first)
    await add(client, 'Anna')
    await client.call('sync:select-folder')
    await client.call('sync:set-up', password)
    await client.call('people:list')
    const laptop = new Device('Laptop')
    await laptop.join()
    await add(client, 'Berta')
    await first.close()
    await laptop.sync()
    expect(laptop.names()).toEqual(['Anna', 'Berta'])

    laptop.person('Clara')
    await laptop.sync()
    const second = await start({ SYNC_DIR: shared })
    client = await signIn(second)
    expect(await client.call('sync:check')).toMatchObject({ state: 'ready' })
    expect(await namesOf(client)).toEqual(['Anna', 'Berta', 'Clara'])
    // Weder Kennwort noch Schlüssel gehören ins Protokoll.
    const { key } = JSON.parse(readFileSync(join(dataDir, 'geraeteabgleich.json'), 'utf8'))
    for (const secret of [password, key]) expect([...first.log, ...second.log].join('\n')).not.toContain(secret)
  })

  it('findet den Abgleich auch, wenn der Ordner umgezogen ist', async () => {
    const first = await start()
    const client = await signIn(first)
    await add(client, 'Anna')
    await client.call('sync:select-folder')
    await client.call('sync:set-up', password)
    await first.close()
    renameSync(join(dataDir, 'abgleich', syncFolderName), join(shared, syncFolderName))
    const second = await signIn(await start({ SYNC_DIR: shared }))
    expect(await second.call('sync:check')).toMatchObject({ state: 'ready', folder: join(shared, syncFolderName) })
  })

  it('hält nach dem Wiederherstellen einer Sicherung an, bis jemand entscheidet', async () => {
    const server = await start({ SYNC_DIR: shared })
    const client = await signIn(server)
    await add(client, 'Anna')
    await client.call('sync:select-folder')
    await client.call('sync:set-up', password)
    const { content } = await client.call('backup:create')
    await client.call('people:list')
    await add(client, 'Berta')
    await client.call('sync:check')
    await client.upload('backup:restore', 'alt.abk', new Uint8Array(Buffer.from(content, 'base64')))
    expect(await client.call('sync:check')).toMatchObject({ state: 'diverged' })
    await client.call('people:list')
    await client.call('sync:join')
    expect(await namesOf(client)).toEqual(['Anna', 'Berta'])
  })

  it('nennt ein falsches Kennwort, einen fehlenden Ordner und bietet in der Demo keinen Abgleich an', async () => {
    const laptop = new Device('Laptop')
    laptop.person('Anna')
    await laptop.service.selectFolder(shared)
    await laptop.service.setUp(password)
    const client = await signIn(await start({ SYNC_DIR: shared }))
    await client.call('sync:select-folder')
    await expect(client.call('sync:join', 'ganz falsches Kennwort')).rejects.toThrow('Kennwort stimmt nicht')
    expect(await client.call('sync:check')).toMatchObject({ state: 'off' })

    dataDir = tempFolder()
    const missing = await signIn(await start({ SYNC_DIR: join(shared, 'gibt-es-nicht') }))
    await expect(missing.call('sync:select-folder')).rejects.toThrow('SYNC_DIR')

    const demo = await startTestServer({ DEMO: '1', DEMO_FILE: 'test/beispiele/mittelerde.ged', SYNC_DIR: shared })
    const visitor = new Client(demo.origin)
    await visitor.get('/')
    await expect(visitor.call('sync:check')).rejects.toThrow('nur in der Desktop-App')
    expect((await fetch(`${demo.origin}/abgleich/`)).status).toBe(401)
  })
})

describe('Zugang eines Geräts', () => {
  it('gilt nur mit gültigem Schlüssel, nur für die Dateien des Abgleichs und nicht für den Stammbaum', async () => {
    const server = await start()
    const client = await signIn(server)
    const { access } = parseConnectionCode(await client.call('access:create', 'Laptop'))
    const ask = (path: string, init: RequestInit = {}, token = access): Promise<Response> =>
      fetch(`${server.origin}${path}`, { ...init, headers: { Authorization: `Bearer ${token}` } })

    expect((await fetch(`${server.origin}/abgleich/`)).status).toBe(401)
    expect((await client.get('/abgleich/')).status).toBe(401)
    expect((await ask('/abgleich/', {}, 'x'.repeat(43))).status).toBe(401)
    expect(await (await ask('/abgleich/')).json()).toEqual([])
    expect((await ask('/api/people:list', { method: 'POST', body: '[]' })).status).toBe(403)

    for (const path of [
      '..%2fkonten.sqlite', '%2e%2e/konten.sqlite', 'baum/geraet/konten.sqlite', 'baum/geraet/000001.bin.exe', 'baum/..%2f/000001.bin',
      'a\\..\\..\\x', 'baum/geraet/tief/000001.bin', 'baum/.x.tmp', 'geraet.bin'
    ]) {
      expect((await ask(`/abgleich/${path}`)).status, path).toBe(404)
      expect((await ask(`/abgleich/${path}`, { method: 'PUT', body: 'x' })).status, path).toBeOneOf([404, 405])
    }
    expect((await ask('/abgleich/abgleich.json', { method: 'DELETE' })).status).toBe(405)
    expect((await ask('/abgleich/baum/', { method: 'DELETE' })).status).toBe(405)
    expect((await ask('/abgleich/', { method: 'POST' })).status).toBe(405)
    expect(existsSync(join(dataDir, 'konten.sqlite'))).toBe(true)

    // Der Schlüssel liegt nirgends im Klartext.
    const stored = readdirSync(dataDir).filter((name) => name.startsWith('konten')).map((name) => readFileSync(join(dataDir, name)))
    expect(Buffer.concat(stored).includes(access)).toBe(false)
    expect(server.log.join('\n')).not.toContain(access)
  })

  it('lässt sich widerrufen und erneuern, ohne dass Änderungen verloren gehen', async () => {
    const server = await start()
    const client = await signIn(server)
    const laptop = new Device('Laptop')
    laptop.person('Anna')
    const code = await connect(laptop, client)
    await laptop.service.setUp(password)
    await joinServer(client)
    expect(readFileSync(laptop.config, 'utf8')).not.toContain(parseConnectionCode(code).access)

    const [entry] = await client.call('access:list')
    expect(entry).toMatchObject({ name: 'Laptop', account: 'Frodo', usedAt: new Date().toISOString().slice(0, 10) })
    await client.call('access:remove', entry.id)
    laptop.person('Berta')
    const status = await laptop.service.check()
    expect(status.state).toBe('unreachable')
    expect(status.message).toContain('neuen Verbindungscode')

    await laptop.service.renewAccess(await client.call('access:create', 'Laptop'))
    await client.call('sync:check')
    expect(await namesOf(client)).toEqual(['Anna', 'Berta'])
  })

  it('braucht ohne Schlüsselspeicher nach dem Neustart nur das Kennwort', async () => {
    const client = await signIn(await start())
    const laptop = new Device('Laptop', { protect: async () => undefined, reveal: async () => undefined })
    laptop.person('Anna')
    await connect(laptop, client)
    await laptop.service.setUp(password)
    laptop.start()
    expect(await laptop.service.check()).toMatchObject({ state: 'locked' })
    await expect(laptop.service.unlock('ganz falsches Kennwort')).rejects.toThrow('Kennwort stimmt nicht')
    expect(await laptop.service.unlock(password)).toMatchObject({ state: 'ready' })
  })

  it('meldet einen abgeschalteten Server als nicht erreichbar und holt danach alles nach', async () => {
    const server = await start()
    const client = await signIn(server)
    const laptop = new Device('Laptop')
    laptop.person('Anna')
    await connect(laptop, client)
    await laptop.service.setUp(password)
    await server.close()
    laptop.person('Berta')
    expect(await laptop.service.check()).toMatchObject({ state: 'unreachable', message: 'Der Server antwortet nicht.' })

    const again = await start({ PORT: String(server.port), ORIGIN: server.origin })
    const second = await signIn({ ...again, origin: server.origin })
    expect(await laptop.service.check()).toMatchObject({ state: 'ready' })
    await joinServer(second)
    expect(await namesOf(second)).toEqual(['Anna', 'Berta'])
  })

  it('nimmt nur vollständige Codes mit sicherer Adresse an', () => {
    const access = 'a'.repeat(43)
    expect(parseConnectionCode(` https://baum.example/abgleich/#${access}\n`)).toEqual({ folder: 'https://baum.example/abgleich/', access })
    for (const code of ['', 'https://baum.example', `https://baum.example/abgleich/#${access.slice(1)}`, `https://baum.example/#${access}`]) {
      expect(() => parseConnectionCode(code)).toThrow('kein vollständiger Verbindungscode')
    }
    expect(() => parseConnectionCode(`http://baum.example/abgleich/#${access}`)).toThrow('https://')
  })
})

it.skipIf(process.platform === 'win32')('schreibt in eine Freigabe so, dass auch andere Benutzer hineinschreiben können', async () => {
  const client = await signIn(await start({ SYNC_DIR: shared }))
  await add(client, 'Anna')
  await client.call('sync:select-folder')
  await client.call('sync:set-up', password)
  for (const entry of readdirSync(shared, { recursive: true, withFileTypes: true })) {
    expect(statSync(join(entry.parentPath, entry.name)).mode & 0o777, entry.name).toBe(entry.isDirectory() ? 0o777 : 0o666)
  }
  expect(statSync(join(dataDir, 'geraeteabgleich.json')).mode & 0o777).toBe(0o600)
})
