import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServerApi } from '../renderer/src/server-api'
import { guestPath } from '../shared/guest-access'
import { roleChannels } from '../shared/roles'
import { defaultSettings } from '../shared/settings'
import { readConfig } from './config'
import { GuestAccess, guestLimits, TooManyAttempts } from './guest-access'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'

afterEach(async () => {
  vi.unstubAllGlobals()
  await cleanUp()
})

const password = 'drei bunte Zwerge'
const secret = 'GEHEIM'
const png = Buffer.from('89504e470d0a1a0a00000000', 'hex')

interface Started { issuer: FakeIssuer; dataDir: string; env: Record<string, string>; server: TestServer; admin: Client }

async function start(more: Record<string, string> = {}): Promise<Started> {
  const issuer = await startIssuer()
  const dataDir = tempFolder()
  const mediaDir = join(tempFolder(), 'medien')
  mkdirSync(mediaDir)
  writeFileSync(join(mediaDir, 'bild.png'), png)
  const env = { MEDIA_DIR: mediaDir, ROLE_ADMIN_GROUP: 'verwalten', ROLE_VIEWER_GROUP: 'ansehen', ...more }
  const server = await startTestServer({ ...oidcEnv(issuer, dataDir), ...env })
  return { issuer, dataDir, env, server, admin: await signIn(server, issuer, 'verwalten') }
}

async function signIn(server: TestServer, issuer: FakeIssuer, group: string, sub = 'person-1'): Promise<Client> {
  issuer.claims = { sub, groups: [group] }
  const client = new Client(server.origin)
  expect((await client.open('/login')).status).toBe(200)
  await client.call('people:list')
  return client
}

async function enter(client: Client, given: string, origin = client.origin): Promise<Response> {
  const response = await fetch(`${client.origin}${guestPath}`, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ password: given }), headers: { Origin: origin, Cookie: client.cookieHeader }
  })
  client.keep(response)
  return response
}

/** Jede Angabe, die Besucher nicht sehen dürfen, enthält „GEHEIM“. */
async function fill(admin: Client): Promise<{ hiddenMedia: string[]; shownMedia: string }> {
  await admin.call('people:list')
  const person = async (firstName: string, isPrivate: boolean, notes = ''): Promise<string> =>
    (await admin.call('people:create', { id: '', firstName, lastName: 'Beutlin', private: isPrivate, notes })).id
  const bilbo = await person('Bilbo', false)
  const primula = await person('Primula', false)
  const frodo = await person(`${secret} Frodo`, true, `${secret} Notiz`)
  const removed = await person(`${secret} Lobelia`, true)
  const relate = async (from: string, to: string, notes: string): Promise<string> =>
    (await admin.call('relationships:create', {
      id: '', type: 'partner', fromPersonId: from, toPersonId: to, status: 'active', notes
    })).id
  const open = await relate(bilbo, primula, 'Verbindung')
  const closed = await relate(bilbo, frodo, `${secret} Verbindung`)

  const source = async (title: string): Promise<string> => (await admin.call('sources:save', { id: '', title })).id
  const cite = (sourceId: string, owner: object, text: string): Promise<unknown> =>
    admin.call('citations:save', { id: '', sourceId, fact: 'general', text, ...owner })
  const shared = await source('Kirchenbuch')
  await cite(shared, { personId: bilbo }, 'Beleg Bilbo')
  await cite(shared, { relationshipId: open }, 'Beleg Paar')
  await cite(shared, { personId: frodo }, `${secret} Beleg`)
  await cite(await source(`${secret} Ausweis`), { personId: frodo }, `${secret} Text`)
  await cite(await source(`${secret} Brief`), { relationshipId: closed }, `${secret} Text`)
  await source(`${secret} ohne Verknüpfung`)

  const media = async (title: string, ...owners: object[]): Promise<string> => {
    const { id } = await admin.call('media:save', { id: '', title, file: `C:\\Users\\${secret}\\bild.png` })
    for (const owner of owners) await admin.call('media:link', { mediaId: id, ...owner })
    return id
  }
  const shownMedia = await media('Bilbo am Tor', { personId: bilbo }, { relationshipId: open })
  const hiddenMedia = [
    await media(`${secret} nur Frodo`, { personId: frodo }),
    await media(`${secret} Gruppenbild`, { personId: bilbo }, { personId: frodo }),
    await media(`${secret} Paar`, { personId: bilbo }, { relationshipId: closed }),
    await media(`${secret} mit gelöschter Person`, { personId: bilbo }, { personId: removed }),
    await media(`${secret} ohne Verknüpfung`)
  ]
  await admin.call('people:delete', removed)
  return { hiddenMedia, shownMedia }
}

describe('Ansehen ohne private Personen', () => {
  it.each(['mit Konto', 'mit Passwort'])('%s zeigt nur, was zu sichtbaren Personen gehört', async (way) => {
    const { server, issuer, admin } = await start()
    const { hiddenMedia, shownMedia } = await fill(admin)
    let viewer = new Client(server.origin)
    if (way === 'mit Konto') viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    else {
      await admin.call('guest:set-password', password)
      expect((await enter(viewer, password)).headers.get('location')).toBe('/')
    }

    const people = await viewer.call('people:list')
    expect(people.map((person: { firstName: string }) => person.firstName).sort()).toEqual(['Bilbo', 'Primula'])
    expect(await viewer.call('relationships:list')).toHaveLength(1)
    const { sources, citations } = await viewer.call('sources:list')
    expect(sources.map((source: { title: string }) => source.title)).toEqual(['Kirchenbuch'])
    expect(citations).toHaveLength(2)
    const { media, links, ...rest } = await viewer.call('media:list')
    expect(media).toMatchObject([{ id: shownMedia, title: 'Bilbo am Tor', file: 'bild.png' }])
    expect(links).toHaveLength(2)
    expect(rest).toEqual({})
    expect(await viewer.call('media:preview', shownMedia)).toHaveProperty('url')
    for (const id of [...hiddenMedia, 'gibt-es-nicht']) {
      expect(await admin.call('media:preview', shownMedia)).toHaveProperty('url')
      await expect(viewer.call('media:preview', id)).rejects.toThrow('Medium wurde nicht gefunden.')
    }

    // Kein Kanal darf auch nur einen Rest verraten; der Verwalter sieht zum Vergleich alles.
    const everything = async (client: Client): Promise<string> => (await Promise.all(roleChannels
      .filter((channel) => channel !== 'session:end' && !channel.startsWith('backup:') && !channel.startsWith('sync:'))
      .map(async (channel) => (await client.post(channel, '[]')).text()))).join('\n')
    expect(await everything(viewer)).not.toContain(secret)
    expect(await everything(admin)).toContain(secret)
  })

  it('nennt zu Ereignissen, Archiven, Orten und Porträts nichts von privaten Personen', async () => {
    const { server, issuer, admin } = await start()
    await admin.call('people:list')
    const person = async (firstName: string, more: object = {}): Promise<string> =>
      (await admin.call('people:create', { id: '', firstName, lastName: 'Beutlin', ...more })).id
    const bilbo = await person('Bilbo', { birthPlace: 'Hobbingen', events: [{ id: 'fest', type: 'EVEN', value: 'Fest', place: 'Festwiese' }] })
    const frodo = await person(`${secret} Frodo`, { private: true, birthPlace: `${secret} Bockland` })
    const sam = await person('Sam')
    const godparent = (entry: object): Promise<{ id: string }> =>
      admin.call('participants:save', { id: '', role: 'godparent', fact: 'birth', ...entry })
    const shownEntry = await godparent({ personId: bilbo, participantId: sam })
    await godparent({ personId: bilbo, participantId: frodo, notes: secret })
    await godparent({ personId: bilbo, name: `${secret} Name` })
    await godparent({ personId: frodo, participantId: sam, notes: secret })
    await admin.call('participants:save', { id: '', personId: bilbo, fact: 'event', detailId: 'fest', participantId: frodo, role: 'witness' })
    await admin.call('tasks:save', { id: '', text: `${secret} Aufgabe`, personId: bilbo })

    const archive = async (name: string): Promise<string> => (await admin.call('repositories:save', { id: '', name, notes: `${secret} Notiz` })).id
    const source = async (title: string, repositoryId: string, ...owners: string[]): Promise<string> => {
      const { id } = await admin.call('sources:save', { id: '', title, repositoryId, callNumber: 'KB 1' })
      for (const personId of owners) await admin.call('citations:save', { id: '', sourceId: id, fact: 'general', personId })
      return id
    }
    const open = await archive('Kreisarchiv')
    const own = await source('Kirchenbuch', open, bilbo)
    const mixed = await source('Chronik', open, bilbo, frodo)
    await source(`${secret} Ausweis`, await archive(`${secret} Archiv`), frodo)
    const parents = { Hobbingen: 'Westviertel', Westviertel: 'Auenland', Auenland: undefined, Festwiese: `${secret} Bockland`, [`${secret} Bockland`]: undefined }
    for (const [name, parent] of Object.entries(parents)) {
      await admin.call('places:save-details', { name, parent, notes: `${secret} Notiz` })
    }
    await admin.call('places:save-details', { name: 'Alte Schreibweise' })
    // Auch der Ort einer privaten Person im Papierkorb bleibt verborgen.
    const lobelia = await person(`${secret} Lobelia`, { private: true, events: [{ id: 'umzug', type: 'RESI', place: `${secret} Hartbottel` }] })
    await admin.call('people:delete', lobelia)
    await admin.call('places:save-details', { name: 'Auenland', parent: `${secret} Hartbottel` })

    const media = async (title: string, ...links: object[]): Promise<string> => {
      const { id } = await admin.call('media:save', { id: '', title, file: 'bild.png' })
      for (const link of links) await admin.call('media:link', { mediaId: id, ...link })
      return id
    }
    const shownMedia = await media('Bilbo', { personId: bilbo }, { sourceId: own })
    const hidden = [
      await media(`${secret} nur an der Quelle`, { sourceId: own }),
      await media(`${secret} Quelle nennt Frodo`, { personId: bilbo }, { sourceId: mixed }),
      await media(`${secret} Frodo war dabei`, { personId: bilbo, fact: 'event', detailId: 'fest' }),
      await media(`${secret} Porträt`, { personId: sam })
    ]
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]).toString('base64')
    const portrait = (personId: string, mediaId: string): Promise<{ id: string }> => admin.call('portraits:save', {
      personId, mediaId, x: 0, y: 0, size: 1, url: `data:image/jpeg;base64,${jpeg}`
    })
    const shownPortrait = await portrait(bilbo, shownMedia)
    await portrait(frodo, hidden[3])
    await portrait(sam, hidden[3])

    const viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    expect(await viewer.call('participants:list')).toMatchObject([{ id: shownEntry.id, participantId: sam }])
    expect((await viewer.call('repositories:list')).map(({ name }: { name: string }) => name)).toEqual(['Kreisarchiv'])
    expect(await viewer.call('places:list-details')).toEqual([
      { name: 'Auenland' }, { name: 'Festwiese' }, { name: 'Hobbingen', parent: 'Westviertel' }, { name: 'Westviertel', parent: 'Auenland' }
    ])
    const { media: pictures, links } = await viewer.call('media:list')
    expect(pictures.map(({ id }: { id: string }) => id)).toEqual([shownMedia])
    expect(links).toHaveLength(2)
    expect((await viewer.call('portraits:list', [bilbo, frodo, sam])).map(({ id }: { id: string }) => id)).toEqual([shownPortrait.id])
    for (const id of hidden) {
      expect(await admin.call('media:preview', id)).toHaveProperty('url')
      await expect(viewer.call('media:preview', id)).rejects.toThrow('Medium wurde nicht gefunden.')
    }
    await expect(viewer.call('tasks:list')).rejects.toThrow('nur ansehen')
    for (const channel of ['participants:list', 'repositories:list', 'places:list-details', 'media:list', 'sources:list']) {
      expect(JSON.stringify(await viewer.call(channel)), channel).not.toContain(secret)
    }
    expect(await admin.call('participants:list')).toHaveLength(5)
    expect(await admin.call('tasks:list')).toHaveLength(1)
  })

  it('folgt sofort, wenn jemand als privat gekennzeichnet wird', async () => {
    const { server, issuer, admin } = await start()
    const { shownMedia } = await fill(admin)
    const viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    const bilbo = (await admin.call('people:list')).find((person: { firstName: string }) => person.firstName === 'Bilbo')
    await admin.call('people:update', { ...bilbo, private: true })
    expect(await viewer.call('people:list')).toHaveLength(1)
    expect(await viewer.call('relationships:list')).toEqual([])
    expect(await viewer.call('sources:list')).toEqual({ sources: [], citations: [] })
    expect(await viewer.call('media:list')).toEqual({ media: [], links: [] })
    await expect(viewer.call('media:preview', shownMedia)).rejects.toThrow('nicht gefunden')
  })

  it('folgt auch, wenn mehrere auf einmal als privat gekennzeichnet werden', async () => {
    const { server, issuer, admin } = await start()
    const { shownMedia } = await fill(admin)
    const viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    const shown = (await viewer.call('people:list')).map(({ id }: { id: string }) => id)
    await expect(viewer.call('people:mark-private', shown, true)).rejects.toThrow('nur ansehen')
    expect([...await admin.call('people:mark-private', shown, true)].sort()).toEqual([...shown].sort())
    expect(await viewer.call('people:list')).toEqual([])
    expect(await viewer.call('relationships:list')).toEqual([])
    expect(await viewer.call('sources:list')).toEqual({ sources: [], citations: [] })
    await expect(viewer.call('media:preview', shownMedia)).rejects.toThrow('nicht gefunden')
    await admin.call('people:mark-private', shown, false)
    expect((await viewer.call('people:list')).map(({ id }: { id: string }) => id)).toEqual(shown)
    expect(await viewer.call('media:list')).toMatchObject({ media: [{ id: shownMedia }] })
  })

  it('kennzeichnet niemanden, wenn der Stammbaum inzwischen anders ist', async () => {
    const { server, issuer, admin } = await start()
    await fill(admin)
    const other = await signIn(server, issuer, 'verwalten', 'person-3')
    const isPrivate = async (): Promise<boolean[]> =>
      (await other.call('people:list')).map((person: { private: boolean }) => person.private).sort()
    const open = (await admin.call('people:list')).filter((person: { private: boolean }) => !person.private)
    const ids = open.map(({ id }: { id: string }) => id)
    await other.call('people:list')
    await other.call('people:create', { id: '', firstName: 'Neu', lastName: 'Test' })
    const before = await isPrivate()
    await expect(admin.call('people:mark-private', ids, true)).rejects.toThrow('inzwischen an anderer Stelle geändert')
    expect(await isPrivate()).toEqual(before)
    await admin.call('people:list')
    expect(await admin.call('people:mark-private', ids, true)).toHaveLength(ids.length)
  })

  it('ändert Orte nur mit der Rolle „Bearbeiten“ und auf dem aktuellen Stand', async () => {
    const { server, issuer, admin } = await start()
    const viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    const { id } = await admin.call('people:create', { id: '', firstName: 'Neu', lastName: 'Test', birthPlace: 'Ulm' })
    const changes = [{ kind: 'birth', id, from: 'Ulm', to: 'Bonn' }]
    await expect(viewer.call('places:rename', changes)).rejects.toThrow('nur ansehen')
    const other = await signIn(server, issuer, 'verwalten', 'person-3')
    await other.call('people:list')
    await other.call('people:create', { id: '', firstName: 'Noch', lastName: 'Jemand' })
    await expect(admin.call('places:rename', changes)).rejects.toThrow('inzwischen an anderer Stelle geändert')
    await admin.call('people:list')
    expect(await admin.call('places:rename', changes)).toEqual(changes)
    expect((await viewer.call('people:list')).map(({ birthPlace }: { birthPlace?: string }) => birthPlace)).toContain('Bonn')
  })

  it('ändert nichts und behält Einstellungen nur mit Konto', async () => {
    const { server, issuer, admin } = await start()
    const viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    await expect(viewer.call('people:create', { id: '', firstName: 'A', lastName: 'B' })).rejects.toThrow('nur ansehen')
    await viewer.call('settings:save', { ...defaultSettings, pageSize: 100 })
    expect(await viewer.call('settings:get')).toMatchObject({ pageSize: 100 })

    await admin.call('guest:set-password', password)
    const guest = new Client(server.origin)
    await enter(guest, password)
    await expect(guest.call('settings:save', defaultSettings)).rejects.toThrow('nur ansehen')
    expect(await guest.call('settings:get')).toEqual(defaultSettings)
    expect(await guest.call('session:info')).toEqual({ demo: false, guest: true, role: 'viewer' })
    for (const channel of roleChannels.filter((name) => !name.startsWith('session:'))) {
      const allowed = ['media:list', 'media:preview', 'participants:list', 'people:list', 'places:list-details', 'portraits:list',
        'relationships:list', 'repositories:list', 'settings:get', 'sources:list', 'tree:revision'].includes(channel)
      expect((await guest.post(channel, '[]')).status, channel)
        .toBe(!allowed ? 403 : ['media:preview', 'portraits:list'].includes(channel) ? 400 : 200)
    }
    expect(await admin.call('people:list')).toEqual([])
  })
})

describe('Lesezugang mit Passwort', () => {
  it('ist ausgeschaltet, bis jemand mit der Rolle „Verwalten“ ein Passwort festlegt', async () => {
    const { server, issuer, admin } = await start()
    const guest = new Client(server.origin)
    expect((await guest.get(guestPath)).status).toBe(404)
    expect((await enter(guest, '')).status).toBe(404)
    expect(await admin.call('guest:status')).toMatchObject({ enabled: false })
    await expect(admin.call('guest:set-password', 'zu kurz')).rejects.toThrow('mindestens 8')
    await expect(admin.call('guest:set-password')).rejects.toThrow('mindestens 8')
    const viewer = await signIn(server, issuer, 'ansehen', 'person-2')
    expect((await viewer.post('guest:set-password', JSON.stringify([password]))).status).toBe(403)

    // Genau acht Zeichen genügen.
    expect(await admin.call('guest:set-password', 'Zwerge-8')).toMatchObject({ enabled: true })
    expect(await admin.call('guest:set-password', password)).toMatchObject({ enabled: true })
    const page = await guest.get(guestPath)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-security-policy')).toContain("form-action 'self'")
    expect(page.headers.get('referrer-policy')).toBe('same-origin')
    expect((await guest.get('/')).headers.get('content-security-policy')).toContain("form-action 'none'")
  })

  it('verlangt das richtige Passwort von der eigenen Seite', async () => {
    const { server, admin } = await start()
    await admin.call('guest:set-password', password)
    const guest = new Client(server.origin)
    const wrong = await enter(guest, '<script>falsch</script>')
    expect(wrong.status).toBe(403)
    expect(wrong.headers.getSetCookie()).toEqual([])
    expect(await wrong.text()).not.toContain('falsch')
    expect((await enter(guest, password, 'https://fremd.example')).status).toBe(403)
    expect((await enter(guest, password, 'null')).status).toBe(403)
    expect((await guest.post('people:list', '[]')).status).toBe(401)
    // Handys ergänzen gern ein Leerzeichen.
    expect((await enter(guest, `${password} `)).status).toBe(303)
    expect((await guest.get('/')).status).toBe(200)
    expect(server.log.join()).not.toMatch(/Zwerge|falsch/)
    expect(server.log.join()).toContain('guest-signed-in')
  })

  it('ersetzt eine Anmeldung mit Konto nicht', async () => {
    const { server, admin } = await start()
    await admin.call('guest:set-password', password)
    const page = await admin.get(guestPath)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('privaten Fenster')
    const response = await enter(admin, password)
    expect(response.status).toBe(409)
    expect(response.headers.getSetCookie()).toEqual([])
    expect(await admin.call('session:info')).toMatchObject({ role: 'admin' })
    await admin.call('guest:set-password', 'ein anderes Passwort')
    // Nach dem Abmelden geht es im selben Browser.
    await admin.call('session:end')
    expect((await enter(admin, 'ein anderes Passwort')).status).toBe(303)
    expect(await admin.call('session:info')).toMatchObject({ guest: true })
  })

  it('meldet Besucher ab, wenn sich das Passwort ändert oder der Zugang endet', async () => {
    const { server, admin } = await start()
    await admin.call('guest:set-password', password)
    const guest = new Client(server.origin)
    await enter(guest, password)
    expect(await guest.call('people:list')).toEqual([])
    await admin.call('guest:set-password', 'ein anderes Passwort')
    expect((await guest.post('people:list', '[]')).status).toBe(401)
    // Zurück zur Seite mit dem Passwort, nicht zum Anmeldedienst.
    expect((await guest.get('/')).headers.get('location')).toBe(guestPath)
    expect((await enter(guest, password)).status).toBe(403)
    expect((await enter(guest, 'ein anderes Passwort')).status).toBe(303)
    expect(await admin.call('guest:remove')).toMatchObject({ enabled: false })
    expect((await guest.post('people:list', '[]')).status).toBe(401)
    expect(await admin.call('people:list')).toEqual([])
  })

  it('übersteht einen Neustart, speichert das Passwort nicht und endet mit dem Abmelden', async () => {
    const { server, issuer, dataDir, env, admin } = await start()
    await admin.call('guest:set-password', password)
    const guest = new Client(server.origin)
    await enter(guest, password)
    await server.close()
    const database = new Database(join(dataDir, 'konten.sqlite'), { readonly: true })
    expect(JSON.stringify(database.prepare('SELECT * FROM guest_access').all())).not.toContain('Zwerge')
    database.close()
    await startTestServer({ ...oidcEnv(issuer, dataDir), ...env, PORT: String(server.port), ORIGIN: server.origin })
    expect(await guest.call('people:list')).toEqual([])
    const before = guest.copy()
    await guest.call('session:end')
    expect((await before.post('people:list', '[]')).status).toBe(401)
    expect(await (await guest.get('/logged-out')).text()).toContain(`href="${guestPath}"`)
  })

  it('bremst Fehlversuche, auch gleichzeitige, und gibt danach wieder frei', async () => {
    let time = 1_000_000
    const database = new Database(':memory:')
    const access = new GuestAccess(database, () => time)
    await access.setPassword(password)
    const results = await Promise.allSettled(
      Array.from({ length: guestLimits.failures + 5 }, () => access.signIn('falsches Passwort')))
    expect(results.filter(({ status }) => status === 'rejected')).toHaveLength(5)
    await expect(access.signIn(password)).rejects.toThrow(TooManyAttempts)
    time += guestLimits.windowMs + 1
    const token = await access.signIn(password)
    expect(access.isSignedIn(token)).toBe(true)
    // Richtige Eingaben zählen nicht als Fehlversuch.
    for (let step = 0; step < guestLimits.failures + 2; step++) expect(await access.signIn(password)).toBeTruthy()
    time += 8 * 24 * 60 * 60 * 1000
    expect(access.isSignedIn(token)).toBe(false)
    database.close()
  }, 30_000)

  it('gilt nicht mehr, wenn sich das Passwort während der Prüfung ändert', async () => {
    const database = new Database(':memory:')
    const access = new GuestAccess(database)
    await access.setPassword(password)
    const pending = access.signIn(password)
    access.remove()
    expect(await pending).toBeUndefined()
    database.close()
  })
})

describe('Zweite Adresse nur für Besucher', () => {
  const guestOrigin = { GUEST_ORIGIN: 'http://localhost:{port}' }

  it('lässt nur das Ansehen mit Passwort zu', async () => {
    const { server, issuer, admin } = await start(guestOrigin)
    await fill(admin)
    const visitor = new Client(`http://localhost:${server.port}`)
    expect((await visitor.get('/login')).headers.get('location')).toBe(guestPath)
    expect((await visitor.get('/')).headers.get('location')).toBe(guestPath)
    expect(await (await visitor.get(guestPath)).text()).not.toContain('/login')
    expect(await admin.call('guest:set-password', password)).toMatchObject({ url: `${visitor.origin}${guestPath}` })
    const page = await visitor.get(guestPath)
    expect(page.headers.get('x-robots-tag')).toBe('noindex')
    expect(await page.text()).not.toContain('/login')
    expect((await visitor.get('/login/oidc/callback?code=1&state=1')).status).toBe(404)
    expect((await visitor.get('/abgleich/')).status).toBe(404)

    expect((await enter(visitor, password)).headers.get('location')).toBe('/')
    expect((await visitor.get('/')).status).toBe(200)
    expect(await visitor.call('people:list')).toHaveLength(2)
    for (const channel of ['people:create', 'gedcom:export', 'backup:create', 'guest:set-password', 'access:create']) {
      expect((await visitor.post(channel, '[]')).status, channel).toBe(403)
    }
    // Die gewohnte Adresse behält alles.
    expect(await (await signIn(server, issuer, 'verwalten')).call('session:info')).toMatchObject({ role: 'admin' })
  })

  it('erkennt dort keine Anmeldung mit Konto an und trennt die Adressen', async () => {
    const { server, admin } = await start(guestOrigin)
    await admin.call('guest:set-password', password)
    const host = `http://localhost:${server.port}`
    const carried = { method: 'POST', body: '[]', headers: { Cookie: admin.cookieHeader, Origin: host } }
    const response = await fetch(`${host}/api/people:list`, carried)
    // 403 statt 401, sonst sperren öffentliche Proxys die Adresse des Besuchers.
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ signedOut: true })
    expect((await fetch(`${host}/`, { redirect: 'manual', headers: { Cookie: admin.cookieHeader } })).status).toBe(303)
    const visitor = new Client(host)
    expect((await enter(visitor, password, server.origin)).status).toBe(403)
    expect((await enter(new Client(server.origin), password, host)).status).toBe(403)
    expect((await new Client(server.origin).post('people:list', '[]')).status).toBe(401)
  })

  it('lehnt eine unbrauchbare Einstellung ab', () => {
    const read = (value: string): string | undefined => readConfig({
      ORIGIN: 'https://a.example.org', OIDC_ISSUER: 'https://id.example.org', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b',
      GUEST_ORIGIN: value
    }).guestOrigin
    expect(read('')).toBeUndefined()
    expect(read('https://b.example.org/')).toBe('https://b.example.org')
    expect(() => read('http://b.example.org')).toThrow('https://')
    expect(() => read('https://a.example.org')).toThrow('andere Adresse')
    expect(() => read('https://b.example.org/ansehen')).toThrow('Pfad')
  })
})

it('führt die Seite nach dem Ende der Anmeldung zurück zum Anfang, aber nicht mit offenem Formular', async () => {
  const { server, admin } = await start()
  await admin.call('guest:set-password', password)
  const visitor = new Client(server.origin)
  await enter(visitor, password)
  const assigned: string[] = []
  let form: object | null = null
  const realFetch = fetch
  vi.stubGlobal('fetch', (url: string, init: { body: string; headers: Record<string, string> }) =>
    url.startsWith('/api/') ? visitor.post(url.slice(5), init.body, init.headers) : realFetch(url, init))
  vi.stubGlobal('window', { dispatchEvent: () => true, location: { assign: (path: string) => assigned.push(path) } })
  vi.stubGlobal('document', { querySelector: () => form })
  const api = createServerApi()
  await api.listPeople()
  expect(assigned).toEqual([])
  await admin.call('guest:remove')
  form = {}
  await expect(api.listPeople()).rejects.toThrow('abgelaufen')
  expect(assigned).toEqual([])
  form = null
  await expect(api.listPeople()).rejects.toThrow('abgelaufen')
  expect(assigned).toEqual(['/'])
})
