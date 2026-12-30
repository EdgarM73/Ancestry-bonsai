import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApi } from '../shared/api'
import { openDatabase } from '../main/database'
import { EventLog } from '../main/event-log'
import { listPeople } from '../main/people-db'
import { readConfig } from './config'
import { demoLimits, DemoTrees } from './demo'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'
import type { Tree } from './tree'

afterEach(cleanUp)

const sampleFile = (name: string): string => join(process.cwd(), 'test', 'beispiele', name)
const readSample = (name: string): Uint8Array<ArrayBuffer> => new Uint8Array(readFileSync(sampleFile(name)))

async function start(more: Record<string, string> = {}): Promise<{
  issuer: FakeIssuer; dataDir: string; server: TestServer; client: Client
}> {
  const issuer = await startIssuer()
  const dataDir = tempFolder()
  const server = await startTestServer({ ...oidcEnv(issuer, dataDir), ...more })
  return { issuer, dataDir, server, client: new Client(server.origin) }
}

async function signedIn(more: Record<string, string> = {}): ReturnType<typeof start> {
  const started = await start(more)
  await started.client.open('/')
  await started.client.call('people:list')
  return started
}

const person = (firstName: string) => ({
  id: '', firstName, lastName: 'Beutlin', birthDate: '', birthPlace: '', private: false
})

describe('Einstellungen des Servers', () => {
  it('verlangen eine Anmeldung, solange es keine Demo ist', () => {
    expect(() => readConfig({})).toThrow('OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET')
    expect(readConfig({ DEMO: '1' })).toMatchObject({
      demoFiles: ['demo/mittelerde.ged', 'demo/star-wars.ged', 'demo/game-of-thrones.ged'], port: 8080
    })
    expect(readConfig({ DEMO: '1', DEMO_FILE: ' a.ged, b.ged ,' }).demoFiles).toEqual(['a.ged', 'b.ged'])
    expect(readConfig({ DEMO: '1' }).oidc).toBeUndefined()
  })

  it('öffnen den Anschluss ohne Angabe nur auf diesem Rechner', () => {
    expect(readConfig({ DEMO: '1' }).address).toBe('127.0.0.1')
    expect(readConfig({ DEMO: '1', LISTEN_ADDRESS: '0.0.0.0' }).address).toBe('0.0.0.0')
    expect(readConfig({ DEMO: '1', LISTEN_ADDRESS: '*' }).address).toBeUndefined()
  })

  it('lehnen ungültige Werte ab', () => {
    const oidc = { OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b' }
    expect(() => readConfig({ DEMO: '1', PORT: 'x' })).toThrow('PORT')
    expect(() => readConfig({ DEMO: '1', LOG_LEVEL: 'laut' })).toThrow('LOG_LEVEL')
    expect(() => readConfig({ DEMO: '1', ORIGIN: 'https://a.example/pfad' })).toThrow('ORIGIN')
    expect(() => readConfig({ DEMO: '1', ORIGIN: 'ftp://a.example' })).toThrow('ORIGIN')
    expect(() => readConfig({ ...oidc, OIDC_ISSUER: 'http://id.example' })).toThrow('https')
    expect(readConfig({ ...oidc, OIDC_ISSUER: 'https://id.example/', BACKUP_DIR: '/b', MEDIA_DIR: '/m' })).toMatchObject({
      oidc: { issuer: 'https://id.example', scopes: 'openid profile' }, backupDir: '/b', mediaDir: '/m'
    })
  })
})

describe('Anmeldung', () => {
  it('legt beim ersten Mal ein Konto an und erkennt es wieder', async () => {
    const { server, client, issuer } = await start()
    expect((await client.get('/')).headers.get('location')).toBe('/login')
    const page = await client.open('/')
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('Oberfläche')
    expect(await client.call('session:info')).toEqual({ name: 'Frodo', role: 'admin', demo: false })

    issuer.claims = { name: 'Frodo Beutlin' }
    const second = new Client(server.origin)
    await second.open('/login')
    expect(await second.call('session:info')).toMatchObject({ name: 'Frodo Beutlin' })
    const events = server.log.map((line) => JSON.parse(line)).filter(({ module }) => module === 'auth')
    expect(events.map(({ event }) => event)).toEqual(['account-created', 'signed-in'])
    expect(server.log.join()).not.toMatch(/Frodo|person-1/)
  })

  it('holt den Namen notfalls beim Anbieter ab', async () => {
    const { client, issuer } = await start()
    issuer.claims = { name: undefined }
    issuer.userInfo = { sub: 'person-1', preferred_username: 'sam' }
    await client.open('/login')
    expect(await client.call('session:info')).toMatchObject({ name: 'sam' })
  })

  it.each([
    ['Aussteller', { iss: 'https://fremd.example' }], ['Empfänger', { aud: 'andere' }],
    ['mehreren Empfängern', { aud: ['bonsai', 'andere'] }], ['Ablauf', { exp: 1 }], ['Nonce', { nonce: 'x' }],
    ['Kennung', { sub: '' }]
  ])('lehnt ein Token mit falschem Wert ab: %s', async (_name, claims) => {
    const { client, issuer } = await start()
    issuer.claims = claims
    expect((await client.open('/login')).status).toBe(400)
    await expect(client.call('people:list')).rejects.toThrow('abgelaufen')
  })

  it('nimmt eine Rückkehr nur im selben Browser und nur einmal an', async () => {
    const { server, client } = await start()
    const target = (await client.get('/login')).headers.get('location')!
    const back = (await client.get(target)).headers.get('location')!
    expect((await new Client(server.origin).get(back)).status).toBe(400)
    expect((await client.get(back)).headers.get('location')).toBe('/')
    expect((await client.get(back)).status).toBe(400)
  })

  it('meldet einen Ausfall des Anbieters verständlich', async () => {
    const server = await startTestServer({
      DATA_DIR: tempFolder(), OIDC_ISSUER: 'http://127.0.0.1:9', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b'
    })
    const page = await new Client(server.origin).open('/')
    expect(page.status).toBe(502)
    expect(await page.text()).toContain('nicht erreichbar')
  })

  it('endet mit dem Abmelden und übersteht einen Neustart', async () => {
    const { client, server, issuer, dataDir } = await signedIn()
    await server.close()
    await startTestServer({ ...oidcEnv(issuer, dataDir), PORT: String(server.port), ORIGIN: server.origin })
    expect(await client.call('session:info')).toMatchObject({ name: 'Frodo' })
    const cookieBefore = client.copy()
    await client.call('session:end')
    await expect(cookieBefore.call('people:list')).rejects.toThrow('abgelaufen')
  })
})

describe('Schutz des Servers', () => {
  it('beantwortet ohne Anmeldung keine Anfrage', async () => {
    const { server } = await start()
    const stranger = new Client(server.origin)
    for (const channel of ['people:list', 'gedcom:select', 'backup:restore', 'backup:create', 'session:info']) {
      expect((await stranger.post(channel, '[]')).status, channel).toBe(401)
    }
  })

  it('lehnt Anfragen fremder Seiten ab', async () => {
    const { client } = await signedIn()
    expect((await client.post('people:list', '[]', { Origin: 'https://fremd.example' })).status).toBe(403)
    expect((await client.post('session:end', '[]', { Origin: 'null' })).status).toBe(403)
    expect((await client.get('/api/people:list')).status).toBe(405)
  })

  it('liefert nur die Dateien der Oberfläche aus', async () => {
    const { server, client } = await signedIn()
    expect((await client.get('/assets/app.js')).headers.get('cache-control')).toContain('immutable')
    const status = (path: string): Promise<number | undefined> => new Promise((resolve, reject) => {
      request({ port: server.port, path }, (response) => {
        response.resume()
        resolve(response.statusCode)
      }).on('error', reject).end()
    })
    for (const path of ['/server.html', '/../konten.sqlite', '/%2e%2e/konten.sqlite', '/konten.sqlite', '//fremd.example/x']) {
      expect(await status(path), path).toBe(404)
    }
    const page = await client.get('/')
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
    expect(page.headers.get('cache-control')).toBe('no-store')
  })

  it('kennt jede Anfrage der Oberfläche oder lehnt sie als Desktop-Funktion ab', async () => {
    const { client } = await signedIn()
    const channels: string[] = []
    const api = createApi((channel) => {
      channels.push(channel)
      return Promise.resolve()
    }) as unknown as Record<string, () => unknown>
    for (const call of Object.values(api)) call()
    const missing: string[] = []
    for (const channel of channels) {
      if ((await client.post(channel, 'kein JSON')).status === 404) missing.push(channel)
    }
    expect(missing.filter((channel) => !/^(?:ai|match|sync|storage):/.test(channel)))
      .toEqual(['log:show', 'log:clear', 'media:offline', 'media:keep', 'media:add-photo', 'media:clear-offline', 'media:select-file', 'media:select-folder', 'print:start', 'print:pdf'])
    for (const channel of ['constructor', '__proto__', 'toString']) {
      expect((await client.post(channel, '[]')).status, channel).toBe(404)
    }
  })

  it('zeigt Bilder nur aus dem Medienordner', async () => {
    const root = tempFolder()
    const mediaDir = join(root, 'medien')
    mkdirSync(mediaDir)
    const png = Buffer.from('89504e470d0a1a0a00000000', 'hex')
    writeFileSync(join(mediaDir, 'bild.png'), png)
    writeFileSync(join(root, 'geheim.png'), png)
    const { client } = await signedIn({ MEDIA_DIR: mediaDir })
    const preview = async (file: string): Promise<unknown> =>
      client.call('media:preview', (await client.call('media:save', { id: '', title: 'Bild', file })).id)
    expect(await preview('bild.png')).toHaveProperty('url')
    expect(await preview('C:\\Users\\frodo\\bild.png')).toHaveProperty('url')
    for (const file of [join(root, 'geheim.png'), '../geheim.png', '/etc/passwd']) {
      expect(await preview(file), file).toHaveProperty('problem')
    }
    expect(await client.call('media:list')).not.toHaveProperty('folder')
  })
})

describe('Gemeinsames Arbeiten', () => {
  it('lehnt eine Änderung auf veraltetem Stand einmal ab', async () => {
    const { server, client } = await signedIn()
    const other = new Client(server.origin)
    await other.open('/')
    await other.call('people:list')
    await client.call('people:create', person('Frodo'))
    await client.call('people:create', person('Bilbo'))
    await expect(other.call('people:create', person('Drogo'))).rejects.toThrow('an anderer Stelle geändert')
    expect(await other.call('people:list')).toHaveLength(2)
    await other.call('people:create', person('Drogo'))
    expect(await client.call('people:list')).toHaveLength(3)
  })

  it('führt Einstellungen je Konto', async () => {
    const { server, client, issuer } = await signedIn()
    issuer.claims = { sub: 'person-2', name: 'Sam' }
    const other = new Client(server.origin)
    await other.open('/')
    await client.call('settings:save', { ...await client.call('settings:get'), pageSize: 100 })
    expect(await client.call('settings:get')).toMatchObject({ pageSize: 100 })
    expect(await other.call('settings:get')).toMatchObject({ pageSize: 25 })
  })
})

const samples = [
  { fileName: 'star-wars.ged', people: 45, families: 16, relationships: 35 },
  { fileName: 'mittelerde.ged', people: 257, families: 135, relationships: 351 }
]

describe.each(samples)('Beispielstammbaum $fileName auf dem Server', ({ fileName, people, families, relationships }) => {
  it('übersteht Import, Neustart, Export, Sicherung und Wiederherstellung', async () => {
    const { client, server, issuer, dataDir } = await signedIn()
    const preview = await client.upload('gedcom:select', `Ordner/${fileName}`, readSample(fileName))
    expect(preview).toMatchObject({ fileName, summary: { people, families }, duplicateCandidates: [], referenceIssues: [] })
    await client.call('gedcom:import', preview.filePath, false, {})
    await expect(client.call('gedcom:import', preview.filePath, false, {})).rejects.toThrow('erneut auswählen')

    await server.close()
    await startTestServer({ ...oidcEnv(issuer, dataDir), PORT: String(server.port), ORIGIN: server.origin })
    const before = await client.call('people:list')
    expect(before).toHaveLength(people)
    expect(await client.call('relationships:list')).toHaveLength(relationships)

    for (const version of ['7.0', '5.5.1']) {
      const options = { version, privatePeople: 'include' }
      const { losses } = await client.call('gedcom:check-export', options)
      const { report, content } = await client.call('gedcom:export', options, losses.length > 0)
      expect(report).toMatchObject({ people, families })
      expect(report.filePath).toMatch(/^stammbaum-\d{4}-\d\d-\d\d\.ged$/)
      const again = await client.upload('gedcom:select', 'wieder.ged', new Uint8Array(Buffer.from(content, 'base64')))
      expect(again.summary).toMatchObject({ people, families, version })
    }

    const { report, content } = await client.call('backup:create')
    expect(report).toMatchObject({ people })
    await client.call('people:delete', before[0].id)
    expect(await client.call('people:list')).toHaveLength(people - 1)
    const bytes = new Uint8Array(Buffer.from(content, 'base64'))
    expect(await client.upload('backup:restore', 'sicherung.abk', bytes)).toMatchObject({ people })
    expect(await client.call('people:list')).toEqual(before)
    expect(await client.call('session:info')).toMatchObject({ name: 'Frodo' })
  })
})

describe('Sicherungen des Servers', () => {
  it('lassen den Bestand bei einer unbrauchbaren Datei unverändert', async () => {
    const { client } = await signedIn()
    await client.call('people:create', person('Frodo'))
    await expect(client.upload('backup:restore', 'x.abk', new Uint8Array([1, 2, 3]))).rejects.toThrow('Sicherungsarchiv')
    expect(await client.call('people:list')).toHaveLength(1)
  })

  it('entstehen täglich, höchstens einmal, und ersetzen nur eigene', async () => {
    const backupDir = tempFolder()
    for (let day = 10; day < 30; day++) writeFileSync(join(backupDir, `ancestry-bonsai-auto-2026-01-${day}.abk`), '')
    writeFileSync(join(backupDir, 'eigene.abk'), 'x')
    const { client } = await signedIn({ BACKUP_DIR: backupDir })
    await client.call('people:list')
    // Die Sicherung vom Start läuft neben den Anfragen; zuletzt entfernt sie die ältesten.
    const files = await vi.waitFor(() => {
      const names = readdirSync(backupDir)
      if (names.includes('ancestry-bonsai-auto-2026-01-10.abk')) throw new Error('noch nicht fertig')
      return names
    }, 10_000)
    expect(files).toContain('eigene.abk')
    expect(files.filter((file) => file.includes('auto'))).toHaveLength(14)
    expect(files).not.toContain('ancestry-bonsai-auto-2026-01-10.abk')
  })
})

describe('Demo', () => {
  const env = { DEMO: '1', DEMO_FILE: sampleFile('mittelerde.ged') }

  it('zeigt Mittelerde ohne Anmeldung und vergisst Änderungen beim Neustart', async () => {
    const dataDir = join(tempFolder(), 'daten')
    const server = await startTestServer({ ...env, DATA_DIR: dataDir })
    const client = new Client(server.origin)
    expect((await client.get('/')).status).toBe(200)
    expect(await client.call('session:info')).toEqual({ demo: true })
    const people = await client.call('people:list')
    expect(people).toHaveLength(257)
    await client.call('people:delete', people[0].id)
    expect(await client.call('people:list')).toHaveLength(256)
    await server.close()
    expect(existsSync(dataDir)).toBe(false)

    const second = await startTestServer({ ...env, DATA_DIR: dataDir })
    const again = new Client(second.origin)
    await again.get('/')
    expect(await again.call('people:list')).toHaveLength(257)
    expect((await again.get('/login')).status).toBe(404)
  })

  it('rührt einen vorhandenen Stammbaum im Datenordner nicht an', async () => {
    const dataDir = tempFolder()
    openDatabase(join(dataDir, 'ancestry-bonsai.sqlite')).close()
    const server = await startTestServer({ ...env, DATA_DIR: dataDir })
    const client = new Client(server.origin)
    await client.get('/')
    await client.call('people:list')
    await server.close()
    const database = openDatabase(join(dataDir, 'ancestry-bonsai.sqlite'))
    expect(listPeople(database)).toEqual([])
    database.close()
  })

  async function visit(origin: string): Promise<Client> {
    const client = new Client(origin)
    const page = await client.get('/')
    expect(page.headers.get('x-robots-tag')).toBe('noindex')
    await client.call('people:list')
    return client
  }

  it('gibt jedem Besucher eine eigene Kopie', async () => {
    const server = await startTestServer(env)
    const [one, two] = [await visit(server.origin), await visit(server.origin)]
    await one.call('people:create', person('Echte'))
    const preview = await one.upload('gedcom:select', 'privat.ged', readSample('star-wars.ged'))
    await one.call('gedcom:import', preview.filePath, false, {})
    expect(await one.call('people:list')).toHaveLength(303)
    expect(await two.call('people:list')).toHaveLength(257)
    await expect(two.call('gedcom:import', preview.filePath, false, {})).rejects.toThrow('erneut auswählen')
    await one.get('/')
    expect(await one.call('people:list')).toHaveLength(303)
  })

  describe('mit mehreren Stammbäumen', () => {
    const several = { ...env, DEMO_FILE: ['mittelerde', 'star-wars', 'game-of-thrones'].map((name) => sampleFile(`${name}.ged`)).join(',') }
    const trees = [
      { id: 'mittelerde', name: 'Mittelerde' }, { id: 'star-wars', name: 'Star Wars' },
      { id: 'game-of-thrones', name: 'Game of Thrones' }
    ]
    const select = async (client: Client, id: unknown, discard = false): Promise<any> => {
      const response = await client.post('demo:select', JSON.stringify([id, discard]))
      client.keep(response)
      const answer = await response.json()
      if (!response.ok) throw new Error(answer.error)
      return answer.result
    }

    it('beginnt mit dem ersten und wechselt nur für diesen Besucher', async () => {
      const server = await startTestServer(several)
      const [one, two] = [await visit(server.origin), await visit(server.origin)]
      expect(await one.call('session:info')).toEqual({ demo: true, demoTrees: trees, demoTree: 'mittelerde' })
      expect(await one.call('people:list')).toHaveLength(257)
      expect(await select(one, 'star-wars')).toBe('selected')
      expect(await one.call('session:info')).toMatchObject({ demoTree: 'star-wars' })
      expect(await one.call('people:list')).toHaveLength(45)
      expect(await select(one, 'game-of-thrones')).toBe('selected')
      expect(await one.call('people:list')).toHaveLength(174)
      expect(await two.call('people:list')).toHaveLength(257)
    })

    it('verwirft Änderungen erst nach der Rückfrage', async () => {
      const client = await visit((await startTestServer(several)).origin)
      await client.call('people:create', person('Echte'))
      expect(await select(client, 'star-wars')).toBe('changed')
      expect(await client.call('people:list')).toHaveLength(258)
      expect(await client.call('session:info')).toMatchObject({ demoTree: 'mittelerde' })
      expect(await select(client, 'star-wars', true)).toBe('selected')
      expect(await client.call('people:list')).toHaveLength(45)
      expect(await select(client, 'mittelerde')).toBe('selected')
      expect(await client.call('people:list')).toHaveLength(257)
    })

    it('merkt sich die Wahl über einen Neustart und lehnt Unbekanntes ab', async () => {
      const first = await startTestServer(several)
      const client = await visit(first.origin)
      await expect(select(client, '../geheim')).rejects.toThrow('gibt es in der Demo nicht')
      await expect(select(client, null)).rejects.toThrow('gibt es in der Demo nicht')
      await select(client, 'star-wars')
      await first.close()
      const again = client.copy(await startTestServer(several).then(({ origin }) => origin))
      expect(await again.call('session:info')).toMatchObject({ demoTree: 'star-wars' })
      expect(await again.call('people:list')).toHaveLength(45)
    })

    it('nimmt auch beim Wechsel nur eigene Anfragen und bestehende Besucher an', async () => {
      const server = await startTestServer(several)
      const client = await visit(server.origin)
      expect((await client.post('demo:select', '["star-wars"]', { Origin: 'https://example.org' })).status).toBe(403)
      await expect(select(new Client(server.origin), 'star-wars')).rejects.toThrow('Cookie')
    })
  })

  it('kennt die Auswahl außerhalb der Demo nicht', async () => {
    const { client } = await signedIn()
    expect((await client.post('demo:select', '["star-wars"]')).status).toBe(404)
  })

  it('verlangt das Cookie und lehnt große Dateien und Sicherungen ab', async () => {
    const server = await startTestServer(env)
    await expect(new Client(server.origin).call('people:list')).rejects.toThrow('Cookie')
    const client = await visit(server.origin)
    const large = new Uint8Array(demoLimits.request + 1)
    expect((await client.post('gedcom:select', large)).status).toBe(413)
    expect((await client.post('people:create', large)).status).toBe(413)
    expect((await client.post('backup:restore', 'x')).status).toBe(403)
    expect(await client.call('people:list')).toHaveLength(257)
  })

  it('zeigt keine Dateien des Servers als Bild', async () => {
    const client = await visit((await startTestServer(env)).origin)
    const file = join(tempFolder(), 'geheim.png')
    writeFileSync(file, Buffer.from('89504e470d0a1a0a', 'hex'))
    const text = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '0 @I1@ INDI', '1 NAME A /B/', '1 OBJE @M1@',
      '0 @M1@ OBJE', `1 FILE ${file}`, '2 FORM png', '0 TRLR'].join('\n')
    const { filePath } = await client.upload('gedcom:select', 'a.ged', new TextEncoder().encode(text))
    await client.call('gedcom:import', filePath, true, {})
    const { media } = await client.call('media:list')
    expect(media).toHaveLength(1)
    expect(await client.call('media:preview', media[0].id)).toEqual({ problem: 'Die Datei wurde nicht gefunden.' })
  })

  it('begrenzt Besucher und Größe und räumt unbenutzte Kopien weg', async () => {
    const log = new EventLog('', () => {})
    const limits = { ...demoLimits, visitors: 2, idleMs: 1000, keptMs: 100, database: 1024 * 1024 }
    const demo = await DemoTrees.load(readConfig(env), log, limits)
    const count = async (tree: Tree): Promise<number> =>
      ((await tree.answer('people:list', [], undefined, undefined)).result as unknown[]).length
    const first = demo.find('a', undefined, 0)!
    expect(demo.find('b', undefined, 50)).toBeDefined()
    expect(demo.find('c', undefined, 60)).toBeUndefined()
    expect(demo.find('a', undefined, 90)).toBe(first)
    // „b“ ist am längsten unbenutzt und macht Platz, „a“ bleibt.
    const third = demo.find('c', undefined, 160)!
    expect(await count(third)).toBe(257)
    expect(demo.find('a', undefined, 170)).toBe(first)

    let failure: unknown
    for (let step = 0; step < 100 && !failure; step++) {
      await third.answer('people:create', [{ ...person('A'), notes: 'x'.repeat(50_000) }],
        undefined, third.revision).catch((error: unknown) => { failure = error })
    }
    expect(String(failure)).toContain('full')
    expect(await count(third)).toBeGreaterThan(257)
    expect(await count(first)).toBe(257)

    demo.removeIdle(5000)
    const fresh = demo.find('a', undefined, 5000)!
    expect(fresh).not.toBe(first)
    expect(await count(fresh)).toBe(257)
    await demo.close()
  })
})
