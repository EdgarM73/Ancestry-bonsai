import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readOnlyChannels } from '../shared/api'
import type { Role } from '../shared/roles'
import type { ReadAccess, ReadAccessInput } from '../shared/types'
import { readConfig } from './config'
import { todayIn } from './read-api'
import { Tree } from './tree'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'

const groups: Record<Role, string> = { admin: 'verwalten', editor: 'bearbeiten', viewer: 'ansehen' }
const roleEnv = { ROLE_ADMIN_GROUP: 'verwalten', ROLE_EDITOR_GROUP: 'bearbeiten', ROLE_VIEWER_GROUP: 'ansehen' }
const secret = { birthPlace: 'GEHEIM', notes: 'GEHEIM' }
let issuer: FakeIssuer
let server: TestServer
let frodo: Client

async function signIn(role: Role = 'admin', sub = 'person-1'): Promise<Client> {
  issuer.claims = { sub, name: 'Frodo', groups: [groups[role]] }
  const client = new Client(server.origin)
  expect((await client.open('/login')).status).toBe(200)
  await client.call('people:list')
  return client
}

// In Weltzeit noch der 9. März, in Berlin schon der 10.
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-09T23:30:00Z') })
  issuer = await startIssuer()
  server = await startTestServer({
    ...oidcEnv(issuer, tempFolder()), ...roleEnv, GUEST_ORIGIN: 'http://gast.localhost:{port}', AI_ORIGIN: 'http://localhost:{port}'
  })
  frodo = await signIn()
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  await cleanUp()
})

const person = (firstName: string, birthDate: string, isPrivate = false) =>
  ({ id: '', firstName, lastName: 'Probe', birthDate, ...secret, private: isPrivate })
const add = (...given: Parameters<typeof person>): Promise<{ id: string }> => frodo.call('people:create', person(...given))
const create = (more: Partial<ReadAccessInput> = {}): Promise<{ id: string; url: string; key?: string }> => frodo.call('reader:create', {
  name: 'Home Assistant', use: 'programm', kinds: ['geburtstag', 'todestag', 'hochzeitstag'], includePrivate: false, hideAge: false, ...more
})
const keyOf = async (more: Partial<ReadAccessInput> = {}): Promise<string> => (await create(more)).key!
const calendarOf = async (more: Partial<ReadAccessInput> = {}): Promise<string> => new URL((await create({ use: 'kalender', ...more })).url).pathname
const get = (path: string, key?: string, init: RequestInit = {}): Promise<Response> => fetch(server.origin + path, {
  ...init, headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...init.headers as Record<string, string> }
})
const list = (key: string, query = ''): Promise<Response> => get(`/lesen/v1/jahrestage${query}`, key)
const textsOf = async (response: Response): Promise<string[]> => {
  expect(response.status).toBe(200)
  return (await response.json()).jahrestage.map(({ text }: { text: string }) => text)
}

describe('Zeitzone', () => {
  const read = (TZ?: string) => readConfig({
    OIDC_ISSUER: 'https://id.example', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b', ...(TZ === undefined ? {} : { TZ })
  }).timeZone

  it('kommt aus TZ', () => {
    expect([read(), read(' '), read('Europe/Vienna')]).toEqual(['Europe/Berlin', 'Europe/Berlin', 'Europe/Vienna'])
    expect(() => read('Mond/Krater')).toThrow('TZ ist keine bekannte Zeitzone.')
  })

  it('bestimmt den heutigen Tag', () => {
    const time = new Date('2027-03-09T23:30:00Z')
    expect(todayIn('Europe/Berlin', time)).toBe('2027-03-10')
    expect(todayIn('UTC', time)).toBe('2027-03-09')
  })
})

describe('Jahrestage als JSON', () => {
  it('kommen wie im Entwurf', async () => {
    const { id } = await add('Anna', '12.3.1987')
    const response = await list(await keyOf())
    expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(response.headers.has('access-control-allow-origin')).toBe(false)
    expect(await response.json()).toEqual({
      stand: '2027-03-10',
      jahrestage: [{
        art: 'geburtstag', datum: '2027-03-12', inTagen: 2, jahre: 40, rund: true, personen: [{ id, name: 'Anna Probe' }],
        text: 'Anna Probe wird 40'
      }]
    })
  })

  it('beachten Zeitraum, Anzahl und runde Jahre', async () => {
    for (const [name, date] of [['Heute', '10.3.1990'], ['Bald', '20.3.1987'], ['Ende', '9.4.1990'], ['Spät', '10.4.1990']]) await add(name, date)
    const key = await keyOf()
    expect(await textsOf(await list(key))).toEqual(['Heute Probe wird 37', 'Bald Probe wird 40', 'Ende Probe wird 37'])
    expect(await textsOf(await list(key, '?tage=0'))).toEqual(['Heute Probe wird 37'])
    expect(await textsOf(await list(key, '?tage=366'))).toHaveLength(4)
    expect(await textsOf(await list(key, '?anzahl=1'))).toEqual(['Heute Probe wird 37'])
    expect(await textsOf(await list(key, '?anzahl=500&rund=1'))).toEqual(['Bald Probe wird 40'])
  })

  it('wählen die Arten im Rahmen des Zugangs', async () => {
    const karl = { ...person('Karl', '12.3.1920'), death: { date: '13.3.2000' } }
    await frodo.call('people:create', karl)
    const both = await keyOf({ kinds: ['todestag', 'gedenktag'] })
    expect(await textsOf(await list(both))).toEqual(['27. Todestag von Karl Probe'])
    expect(await textsOf(await list(both, '?arten=gedenktag,todestag'))).toHaveLength(2)
    expect(await textsOf(await list(await keyOf({ kinds: ['gedenktag'] })))).toEqual(['107. Geburtstag von Karl Probe'])
    expect((await list(both, '?arten=geburtstag')).status).toBe(403)
  })

  it.each(['tage=-1', 'tage=367', 'tage=1.5', 'tage=', 'anzahl=0', 'anzahl=501', 'arten=', 'arten=x', 'rund=0', 'rund=ja', 'monat=3',
    'tage=1&tage=2'])('lehnen „%s“ ab', async (query) => {
    const response = await list(await keyOf(), `?${query}`)
    expect(response.status).toBe(400)
    expect((await response.json()).error).toMatch(/\.$/)
  })

  it('verraten das Alter nicht, wenn es fehlen soll', async () => {
    await add('Anna', '12.3.1987')
    const key = await keyOf({ hideAge: true })
    // Die Kennung der Person ist zufällig und kann jede Zahl enthalten.
    const text = (await (await list(key)).text()).replace(/"id":"[^"]*"/g, '')
    expect(text).toContain('Geburtstag von Anna Probe')
    expect(text).not.toMatch(/jahre"|rund|1987|40/)
    expect((await list(key, '?rund=1')).status).toBe(400)
  })
})

describe('Private Personen', () => {
  it('fehlen, auch als Partner, bis der Zugang sie erlaubt', async () => {
    const [eva, paul, lena] = [await add('Eva', '12.3.1960', true), await add('Paul', '13.3.1960'), await add('Lena', '14.3.1990')]
    await frodo.call('relationships:create', {
      type: 'partner', fromPersonId: eva.id, toPersonId: paul.id, status: 'active', marriage: { date: '15.3.1987' }
    })
    await frodo.call('people:delete', lena.id)
    const [open, all] = [await list(await keyOf()), await list(await keyOf({ includePrivate: true }))]
    expect(await textsOf(open)).toEqual(['Paul Probe wird 67'])
    const text = await all.text()
    for (const part of ['Eva Probe wird 67', '40. Hochzeitstag von Eva und Paul Probe']) expect(text).toContain(part)
    expect(text).not.toMatch(/GEHEIM|Lena|private/)
  })

  it('fehlen auch im Kalender, sobald mehrere gemeinsam gekennzeichnet sind', async () => {
    const ids = [(await add('Eva', '12.3.1960')).id, (await add('Lena', '14.3.1990')).id]
    await add('Paul', '13.3.1960')
    const [open, all] = [await calendarOf(), await calendarOf({ includePrivate: true })]
    const count = async (path: string): Promise<number> => ((await (await get(path)).text()).match(/SUMMARY:/g) ?? []).length
    expect([await count(open), await count(all)]).toEqual([3, 3])
    await frodo.call('people:mark-private', ids, true)
    expect([await count(open), await count(all)]).toEqual([1, 3])
  })

  it('zählt die Liste der Zugänge, wenn sie fehlen', async () => {
    await add('Eva', '12.3.1960', true)
    await add('Paul', '13.3.1960')
    await keyOf()
    await keyOf({ includePrivate: true })
    await keyOf({ kinds: ['todestag'] })
    expect((await frodo.call('reader:list')).map(({ hidden }: ReadAccess) => hidden)).toEqual([1, undefined, 0])
  })
})

describe('Kalender', () => {
  it('reicht ein Jahr und beachtet die Einstellungen des Zugangs', async () => {
    await add('Anna', '10.3.1987')
    await add('Bert', '9.3.1987')
    await add('Eva', '12.3.1960', true)
    const path = await calendarOf()
    const response = await get(path)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/calendar; charset=utf-8')
    const text = await response.text()
    expect(text.match(/SUMMARY:.*/g)).toEqual(['SUMMARY:Anna Probe wird 40', 'SUMMARY:Bert Probe wird 41'])
    expect(text).toContain('DTSTAMP:20270309T233000Z')
    const hidden = await (await get(await calendarOf({ includePrivate: true, hideAge: true }))).text()
    expect(hidden.match(/SUMMARY:.*/g)).toEqual(
      ['Anna', 'Eva', 'Bert'].map((name) => `SUMMARY:Geburtstag von ${name} Probe`))
  })

  it('gibt es nicht mit falschem Schlüssel', async () => {
    const [path, key] = [await calendarOf(), await keyOf()]
    for (const wrong of [`/lesen/v1/kalender/${key}.ics`, `/lesen/v1/kalender/${'x'.repeat(43)}.ics`, path.replace('.ics', ''), '/lesen/v1/kalender/.ics']) {
      expect((await get(wrong)).status, wrong).toBe(404)
    }
  })
})

describe('Zugang', () => {
  it('braucht den richtigen Schlüssel im Kopf „Authorization“', async () => {
    const key = await keyOf()
    const calendarKey = (await calendarOf()).match(/([\w-]{43})\.ics$/)![1]
    for (const response of [await get('/lesen/v1/jahrestage'), await list('x'.repeat(43)), await list(calendarKey),
      await get(`/lesen/v1/jahrestage?key=${key}`), await get('/lesen/v1/jahrestage', undefined, { headers: { Cookie: frodo.cookieHeader } })]) {
      expect(response.status).toBe(401)
      expect(response.headers.get('www-authenticate')).toBe('Bearer')
    }
  })

  it('gilt nur unter der Hauptadresse', async () => {
    const [key, path] = [await keyOf(), await calendarOf()]
    const { request } = await import('node:http')
    const statusUnder = (host: string, target: string): Promise<number> => new Promise((resolve, reject) => {
      request({ host: '127.0.0.1', port: server.port, path: target, headers: { Host: host, Authorization: `Bearer ${key}` } },
        (response) => { response.resume(); resolve(response.statusCode!) }).on('error', reject).end()
    })
    for (const target of ['/lesen/v1/jahrestage', path]) {
      expect(await statusUnder(`127.0.0.1:${server.port}`, target)).toBe(200)
      for (const name of ['gast.localhost', 'localhost', 'fremd.example']) {
        expect(await statusUnder(`${name}:${server.port}`, target), `${name} ${target}`).toBe(404)
      }
    }
  })

  it('erlaubt nur Lesen und keine fremden Webseiten', async () => {
    const key = await keyOf()
    const post = await get('/lesen/v1/jahrestage', key, { method: 'POST' })
    expect([post.status, post.headers.get('allow')]).toEqual([405, 'GET, HEAD'])
    const head = await get('/lesen/v1/jahrestage', key, { method: 'HEAD' })
    expect([head.status, await head.text()]).toEqual([200, ''])
    expect((await get('/lesen/v1/jahrestage', key, { headers: { Origin: 'https://boese.example' } })).status).toBe(403)
    expect((await get('/lesen/v1/jahrestage', key, { headers: { Origin: server.origin } })).status).toBe(200)
    for (const path of ['/lesen/v1/', '/lesen/v1/personen', '/lesen/v2/jahrestage']) expect((await get(path, key)).status).toBe(404)
  })

  it('ruht ohne die Rolle „Verwalten“ und gilt nach dem Entfernen nicht mehr', async () => {
    const [key, path] = [await keyOf(), await calendarOf()]
    vi.setSystemTime(Date.now() + 40 * 24 * 60 * 60_000)
    expect([(await list(key)).status, (await get(path)).status]).toEqual([200, 200])
    await signIn('editor')
    expect([(await list(key)).status, (await get(path)).status]).toEqual([403, 403])
    frodo = await signIn('admin', 'person-2')
    const readers: ReadAccess[] = await frodo.call('reader:list')
    expect(readers.map(({ dormant }) => dormant)).toEqual([true, true])
    await signIn('admin')
    expect([(await list(key)).status, (await get(path)).status]).toEqual([200, 200])
    for (const { id } of readers) await frodo.call('reader:remove', id)
    expect([(await list(key)).status, (await get(path)).status]).toEqual([401, 404])
  })

  it('meldet einen Fehler des Servers als solchen und schreibt ihn ins Protokoll', async () => {
    const [key, path] = [await keyOf(), await calendarOf()]
    vi.spyOn(Tree.prototype, 'readAnniversaryRecords').mockImplementation(async () => { throw new Error('disk I/O error') })
    for (const response of [await list(key), await get(path)]) {
      expect(response.status).toBe(500)
      expect((await response.json()).error).toBe('Die Jahrestage lassen sich gerade nicht lesen. Näheres steht im Protokoll des Servers.')
    }
    const failures = server.log.filter((line) => line.includes('"module":"read"'))
    expect(failures.map((line) => JSON.parse(line))).toMatchObject([{ event: 'answer', result: 'error' }, { event: 'answer', result: 'error' }])
    for (const part of [key, path, 'lesen/v1']) expect(failures.join()).not.toContain(part)
  })

  it('steht nicht im Protokoll, ebenso wenig Namen', async () => {
    await add('Anna', '12.3.1987')
    const [key, path] = [await keyOf(), await calendarOf()]
    await list(key)
    await list(key, '?tage=x')
    await get(path)
    const log = server.log.join('\n')
    const [{ id }] = await frodo.call('reader:list')
    expect(server.log.map((line) => JSON.parse(line)).filter(({ module }) => module === 'read'))
      .toMatchObject([{ event: 'list', access: id, count: 1 }, { event: 'calendar', count: 1 }])
    for (const part of [key, path, 'lesen/v1', 'Anna', 'Home Assistant']) expect(log).not.toContain(part)
  })
})

describe('Verwalten der Zugänge', () => {
  it('dürfen nur Verwalter', async () => {
    await keyOf()
    for (const role of ['editor', 'viewer'] as const) {
      const other = await signIn(role, role)
      for (const channel of ['reader:list', 'reader:create', 'reader:remove']) expect((await other.post(channel, '[]')).status).toBe(403)
    }
  })

  it('nennt den Schlüssel nur beim Anlegen und hält den Stand der Oberfläche', async () => {
    const created = await create()
    expect(created).toEqual({ id: expect.any(String), url: `${server.origin}/lesen/v1/jahrestage`, key: expect.stringMatching(/^[\w-]{43}$/) })
    const calendar = await create({ use: 'kalender' })
    expect(calendar).toEqual({ id: expect.any(String), url: expect.stringMatching(/\/lesen\/v1\/kalender\/[\w-]{43}\.ics$/) })
    const entries: ReadAccess[] = await frodo.call('reader:list')
    expect(entries.map(({ id }) => id)).toEqual([created.id, calendar.id])
    const readers = JSON.stringify(entries)
    expect(readers).not.toContain(created.key)
    expect(readers).not.toContain(calendar.url.slice(-47, -4))
    expect(readers).not.toContain('accountId')
    // Sonst vergäße der Browser seinen Stand, und der Server lehnte die nächste Änderung ab.
    for (const channel of ['reader:list', 'reader:create', 'reader:remove']) expect(readOnlyChannels.has(channel)).toBe(true)
    await expect(create({ name: '' })).rejects.toThrow('Bitte einen Namen')
  })
})

it('Lesezugänge liefern nach Beteiligten, Ortsangaben und Aufgaben dasselbe wie vorher', async () => {
  const { id } = await add('Sam', '1980-03-12')
  const [key, calendar] = [await keyOf(), await calendarOf()]
  const answers = async (): Promise<string[]> => [await (await list(key)).text(), await (await get(calendar)).text()]
  const before = await answers()
  expect(before.join()).toContain('Sam')
  await frodo.call('participants:save', { id: '', personId: id, fact: 'birth', role: 'witness', name: 'GEHEIM' })
  await frodo.call('places:save-details', { name: 'GEHEIM', notes: 'GEHEIM' })
  await frodo.call('tasks:save', { id: '', text: 'GEHEIM', personId: id })
  expect(await answers()).toEqual(before)
})
