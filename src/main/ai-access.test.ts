import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type Database from 'better-sqlite3'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AiAccess } from './ai-access'
import { openDatabase } from './database'
import { EventLog } from './event-log'
import { createPerson, createRelationship, listPeople, listRelationships, softDeletePerson } from './people-db'
import { checkImport, runImport } from './requests'
import { deleteTask, saveParticipant, savePlaceDetails, saveRepository, saveTask } from './research-db'
import { listSourceRecords, saveSource } from './source-db'

let folder: string
let database: Database.Database
let ai: AiAccess
let failures: unknown[]
const clients: Client[] = []

const createAccess = (): AiAccess => new AiAccess({
  configPath: () => join(folder, 'ki-zugang.json'), version: '1.0.0', port: 0,
  database: () => database,
  onSuccess: () => {}, onFailure: (_action, error) => failures.push(error)
})

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'bonsai-ki-'))
  database = openDatabase(':memory:')
  failures = []
  ai = createAccess()
  const hans = { id: 'hans', firstName: 'Hans', lastName: 'Müller', birthDate: '12 MAR 1890', birthPlace: 'Ulm' }
  createPerson(database, hans)
  createPerson(database, { id: 'geheim', firstName: 'Eva', lastName: 'Müller', private: true })
  createRelationship(database, { id: 'r', type: 'partner', fromPersonId: 'hans', toPersonId: 'geheim', status: 'unknown' })
})

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close()
  await ai.close()
  database.close()
  rmSync(folder, { recursive: true, force: true })
})

async function connect(): Promise<Client> {
  const { status, key } = await ai.enable()
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(status.url!), {
    requestInit: { headers: { Authorization: `Bearer ${key}` } }
  }))
  clients.push(client)
  return client
}

async function call(client: Client, name: string, input: Record<string, unknown>) {
  const { content, isError } = await client.callTool({ name, arguments: input })
  const { text } = (content as Array<{ text: string }>)[0]
  return { isError: Boolean(isError), text, data: isError ? undefined : JSON.parse(text) }
}

/** Schickt eine Anfrage mit frei gewählten Kopfzeilen, wie es fetch nicht erlaubt. */
function send(url: string, headers: Record<string, string>, method = 'POST', body = '{}'): Promise<number> {
  return new Promise((resolve, reject) => {
    const sent = request(url, { method, headers }, (response) => {
      response.resume()
      resolve(response.statusCode!)
    })
    // Bei einer zu großen Anfrage schließt der Server, bevor alles gesendet ist.
    sent.on('error', (error: NodeJS.ErrnoException) => ['ECONNRESET', 'EPIPE'].includes(error.code ?? '') ? undefined : reject(error))
    sent.end(body)
  })
}

const document = {
  quelle: { titel: 'Kirchenbuch @Ulm', autor: 'Pfarramt' },
  personen: [
    {
      kennung: 'p1', vorname: 'Anna', nachname: 'Müller', geburtsname: 'Weber', geschlecht: 'weiblich',
      geburt: { datum: 'um 1892', ort: 'Ulm' }, taufe: { datum: '03.04.1892' }, tod: { ursache: 'Fieber' }, beruf: 'Näherin',
      wohnort: null, notiz: '0 TRLR\n1 NOTE @I1@', fundstelle: 'S. 12', textstelle: 'Anna, geb. Weber', unsicher: 'Tag der Taufe'
    },
    { kennung: 'p2', vorname: 'Karl', nachname: 'Müller', geburt: { datum: 'Ostern 1915' }, geschlecht: 'männlich', tod: null },
    { kennung: 'p3', vorname: 'Berta', nachname: 'Klein' }
  ],
  eltern: [
    { elternteil: 'hans', kind: 'p2' }, { elternteil: 'p1', kind: 'p2' }, { elternteil: 'p3', kind: 'p2', art: 'pflege' },
    { elternteil: 'p1', kind: 'p3', art: 'adoptiv' }
  ],
  partnerschaften: [{ person1: 'hans', person2: 'p1', heirat: { datum: '1914', ort: 'Ulm' }, fundstelle: 'S. 13' }]
}

function review(id: string) {
  const { fileName, text, linked } = ai.proposal(id)
  return checkImport(database, id, fileName, Buffer.from(text), linked)
}

describe('Zugang für KI-Programme', () => {
  it('ist ab Werk aus und bietet eingeschaltet ohne weitere Erlaubnis genau drei Werkzeuge', async () => {
    await ai.start()
    expect(ai.status()).toEqual({ enabled: false, proposals: [] })
    const { tools } = await (await connect()).listTools()
    expect(tools.map(({ name }) => name)).toEqual(['personen_suchen', 'person_lesen', 'import_vorschlagen'])
    expect(ai.status().url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/)
  })

  it('weist Webseiten, fremde Namen und falsche Schlüssel ab', async () => {
    const { status, key } = await ai.enable()
    const url = status.url!
    const valid = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
    expect(await send(url, {})).toBe(401)
    expect(await send(url, { Authorization: `Bearer ${'a'.repeat(43)}` })).toBe(401)
    expect(await send(url, { ...valid, Host: 'boese.example:80' })).toBe(403)
    expect(await send(url, { ...valid, Origin: 'https://boese.example' })).toBe(403)
    expect(await send(url, { ...valid, Origin: 'null' })).toBe(403)
    expect(await send(url.replace('/mcp', '/'), valid)).toBe(404)
    expect(await send(url, valid, 'GET', '')).toBe(405)
    expect(await send(url, valid, 'POST', '{')).toBe(400)
    expect(failures).toEqual([])
  })

  it('nimmt übergroße Anfragen nicht an', async () => {
    const { status, key } = await ai.enable()
    expect(await send(status.url!, { Authorization: `Bearer ${key}` }, 'POST', 'x'.repeat(5 * 1024 * 1024 + 1))).toBe(413)
  })

  it('merkt sich nur die Prüfsumme und behält Schlüssel und Adresse nach dem Neustart', async () => {
    const { status, key } = await ai.enable()
    const stored = readFileSync(join(folder, 'ki-zugang.json'), 'utf8')
    expect(stored).not.toContain(key)
    await ai.close()
    ai = createAccess()
    await ai.start()
    expect(ai.status().url).toBe(status.url)
    const headers = { Authorization: `Bearer ${key}` }
    expect(await send(status.url!, headers, 'GET', '')).toBe(405)
    expect((await ai.enable()).key).toBeUndefined()

    const renewed = await ai.renewKey()
    expect(await send(status.url!, headers, 'GET', '')).toBe(401)
    expect(await send(status.url!, { Authorization: `Bearer ${renewed.key}` }, 'GET', '')).toBe(405)
    expect((await ai.disable()).status).toEqual({ enabled: false, proposals: [] })
    await expect(send(status.url!, headers)).rejects.toThrow('ECONNREFUSED')
  })

  it('meldet einen belegten Port beim Start und weicht erst beim Einschalten aus', async () => {
    const other = createServer()
    await new Promise<void>((done) => other.listen(0, '127.0.0.1', done))
    const { port } = other.address() as AddressInfo
    writeFileSync(join(folder, 'ki-zugang.json'), JSON.stringify({ enabled: true, port, keyHash: 'a'.repeat(64) }))
    await ai.start()
    expect(ai.status()).toMatchObject({ enabled: true, problem: expect.stringContaining('ließ sich nicht starten') })
    const { status } = await ai.enable()
    expect(status.problem).toBeUndefined()
    expect(status.url).not.toContain(`:${port}/`)
    await new Promise((done) => other.close(done))
  })

  it('behandelt eine beschädigte Einstellung wie einen ausgeschalteten Zugang', async () => {
    writeFileSync(join(folder, 'ki-zugang.json'), '{"enabled":true,"keyHash":"kurz"}')
    await ai.start()
    expect(ai.status()).toEqual({ enabled: false, proposals: [] })
  })
})

describe('Suchen und Lesen', () => {
  it('nennt private Personen weder in der Suche noch als Angehörige', async () => {
    const client = await connect()
    expect((await call(client, 'personen_suchen', { suche: 'müller' })).data).toEqual({
      treffer: 1, personen: [{ id: 'hans', name: 'Hans Müller', geburt: '12 MAR 1890', geburtsort: 'Ulm' }]
    })
    const hans = await call(client, 'person_lesen', { id: 'hans' })
    expect(hans.data).toMatchObject({ vorname: 'Hans', partner: [], hinweis: expect.stringContaining('privat') })
    expect(hans.text).not.toMatch(/Eva|geheim/)
    expect(await call(client, 'person_lesen', { id: 'geheim' })).toMatchObject({ isError: true })
    expect(await call(client, 'personen_suchen', {})).toMatchObject({ isError: true })
    expect(await call(client, 'loeschen', {})).toMatchObject({ isError: true })
  })

  it('verrät bei einem Fehler in der App keine Einzelheiten', async () => {
    const client = await connect()
    database.close()
    const { text } = await call(client, 'personen_suchen', { suche: 'müller' })
    expect(text).toBe('In der App ist ein Fehler aufgetreten.')
    expect(failures).toHaveLength(1)
    database = openDatabase(':memory:')
  })
})

describe('Vorschläge', () => {
  it('speichern erst nach der Bestätigung und verbinden neue mit vorhandenen Personen', async () => {
    const client = await connect()
    const answer = await call(client, 'import_vorschlagen', document)
    expect(answer.data).toMatchObject({ personen: 3, beziehungen: 5 })
    expect(listPeople(database)).toHaveLength(2)

    const [{ id }] = ai.status().proposals
    const { preview, pending } = review(id)
    expect(preview.summary).toMatchObject({ people: 4, unsupportedTags: [] })
    expect(preview.referenceIssues).toEqual([])
    expect(preview.duplicateCandidates).toMatchObject([{ sourceName: 'Hans Müller', suggestedPersonId: 'hans' }])
    const choices = { [preview.duplicateCandidates[0].sourceId]: 'hans' }
    const report = await runImport(database, new EventLog('', () => {}), pending, id, false, choices)
    expect(report).toMatchObject({ importedPeople: 3, linkedPeople: 1, skippedRelationships: 0 })

    const people = listPeople(database)
    const find = (name: string) => people.find(({ firstName }) => firstName === name)!
    const [anna, karl, berta] = ['Anna', 'Karl', 'Berta'].map(find)
    expect(anna).toMatchObject({
      sex: 'F', birthDate: 'ABT 1892', birthPlace: 'Ulm', death: { description: 'Fieber' },
      notes: '0 TRLR\n1 NOTE @I1@\n\nUnsicher: Tag der Taufe',
      names: [{ lastName: 'Weber', type: 'birth' }],
      events: [{ type: 'BAPM', date: '3 APR 1892' }, { type: 'OCCU', value: 'Näherin' }]
    })
    expect(karl).toMatchObject({ birthDate: 'Ostern 1915', sex: 'M' })
    expect(karl.death).toBeUndefined()

    const links = listRelationships(database).filter((link) => link.id !== 'r')
      .map(({ type, fromPersonId, toPersonId }) => [type, fromPersonId, toPersonId])
    expect(links).toHaveLength(5)
    expect(links).toEqual(expect.arrayContaining([
      ['partner', 'hans', anna.id], ['parent_child', 'hans', karl.id], ['parent_child', anna.id, karl.id],
      ['foster_parent_child', berta.id, karl.id], ['adoptive_parent_child', anna.id, berta.id]
    ]))
    expect(listRelationships(database).find((link) => link.toPersonId === anna.id)!.marriage).toMatchObject({ date: '1914', place: 'Ulm' })

    const { sources, citations } = listSourceRecords(database)
    expect(sources).toMatchObject([{ title: 'Kirchenbuch @Ulm', author: 'Pfarramt' }])
    expect(citations.find(({ personId }) => personId === anna.id)).toMatchObject({ page: 'S. 12', text: 'Anna, geb. Weber' })
    expect(citations.find(({ relationshipId }) => relationshipId)).toMatchObject({ page: 'S. 13' })
  })

  it('zeigen vor der Bestätigung jede Angabe', async () => {
    await call(await connect(), 'import_vorschlagen', document)
    const { details } = ai.proposal(ai.status().proposals[0].id)
    expect(details.people[0].lines).toEqual([
      'Geburtsname: Weber', 'Geschlecht: weiblich', 'Geburt: um 1892, Ulm', 'Taufe: 03.04.1892', 'Tod: Fieber',
      'Beruf: Näherin', 'Notiz: 0 TRLR\n1 NOTE @I1@\n\nUnsicher: Tag der Taufe', 'Fundstelle: S. 12',
      'Wortlaut: Anna, geb. Weber'
    ])
    expect(details.relationships[0]).toBe('Hans Müller * 12 MAR 1890 (schon vorhanden) ist Elternteil von Karl Müller')
    expect(details.relationships).toContain(
      'Hans Müller * 12 MAR 1890 (schon vorhanden) und Anna Müller sind ein Paar; Heirat: 1914, Ulm; Fundstelle: S. 13')
  })

  it('machen aus zwei Eltern kein Paar, wenn das Dokument keines nennt', async () => {
    await call(await connect(), 'import_vorschlagen', { ...document, partnerschaften: [] })
    const [{ id }] = ai.status().proposals
    const { preview, pending } = review(id)
    await runImport(database, new EventLog('', () => {}), pending, id, false, { [preview.duplicateCandidates[0].sourceId]: 'hans' })
    const links = listRelationships(database).filter((link) => link.id !== 'r')
    expect(links.map(({ type }) => type).sort()).toEqual(
      ['adoptive_parent_child', 'foster_parent_child', 'parent_child', 'parent_child'])
  })

  it('überlassen gleichnamige Personen immer dem Benutzer, auch bei einem ähnlichen früheren Vorschlag', async () => {
    const client = await connect()
    const input = { quelle: { titel: 'Brief' }, personen: [{ kennung: 'p1', vorname: 'Hans', nachname: 'Müller' }] }
    for (let round = 0; round < 2; round++) {
      const answer = await call(client, 'import_vorschlagen', input)
      expect(answer.data.gleichnamig).toHaveLength(round + 1)
      const [{ id }] = ai.status().proposals
      const { preview, pending } = review(id)
      expect(preview.duplicateCandidates[0].suggestedPersonId).toBeUndefined()
      await runImport(database, new EventLog('', () => {}), pending, id, false, { [preview.duplicateCandidates[0].sourceId]: 'new' })
      ai.discard(id)
    }
  })

  it('lassen sich nicht mehr übernehmen, wenn eine genannte Person inzwischen fehlt', async () => {
    await call(await connect(), 'import_vorschlagen', document)
    softDeletePerson(database, 'hans')
    expect(() => review(ai.status().proposals[0].id)).toThrow('nicht mehr gibt')
  })

  it.each([
    ['fehlende Quelle', { personen: document.personen }, 'quelle.titel fehlt'],
    ['leer', { quelle: { titel: 'x' } }, 'Es fehlen Personen oder Beziehungen'],
    ['ohne Namen', { quelle: { titel: 'x' }, personen: [{ kennung: 'a' }] }, 'Vor- oder Nachnamen'],
    ['doppelte Kennung', { quelle: { titel: 'x' }, personen: [document.personen[1], document.personen[1]] }, 'schon vergeben'],
    ['unbekanntes Feld', { quelle: { titel: 'x' }, personen: [{ ...document.personen[1], alter: 3 }] }, '„alter“ gibt es nicht'],
    ['falsches Geschlecht', { quelle: { titel: 'x' }, personen: [{ ...document.personen[1], geschlecht: 'm' }] }, 'männlich, weiblich'],
    ['Liste statt Text', { quelle: { titel: ['x'] } }, 'muss ein Text sein'],
    ['Text statt Liste', { quelle: { titel: 'x' }, personen: 'Hans' }, 'muss eine Liste sein'],
    ['private Person', { ...document, eltern: [{ elternteil: 'geheim', kind: 'p2' }] }, '„geheim“ ist unbekannt'],
    ['mit sich selbst', { ...document, eltern: [{ elternteil: 'p1', kind: 'p1' }] }, 'nicht mit sich selbst'],
    ['Kreis', {
      ...document, partnerschaften: [],
      eltern: [{ elternteil: 'p1', kind: 'p2' }, { elternteil: 'p2', kind: 'p3' }, { elternteil: 'p3', kind: 'p1' }]
    }, 'Vorfahr-/Nachfahrenkreis'],
    ['Eltern und Paar zugleich', { ...document, eltern: [{ elternteil: 'p1', kind: 'hans' }] }, 'schon miteinander verbunden'],
    ['zu viele', { quelle: { titel: 'x' }, personen: Array(501).fill({}) }, 'höchstens 500'],
    ['zu lang', { quelle: { titel: 'x'.repeat(4001) } }, 'länger als 4000']
  ])('werden zurückgewiesen: %s', async (_name, input, message) => {
    const answer = await call(await connect(), 'import_vorschlagen', input)
    expect(answer.isError).toBe(true)
    expect(answer.text).toContain(message)
    expect(ai.status().proposals).toEqual([])
  })

  it('sind auf 20 begrenzt und lassen sich verwerfen', async () => {
    const client = await connect()
    const input = { quelle: { titel: 'x' }, personen: [document.personen[1]] }
    for (let count = 0; count < 20; count++) await call(client, 'import_vorschlagen', input)
    expect((await call(client, 'import_vorschlagen', input)).text).toContain('zu viele Vorschläge')
    ai.discard(ai.status().proposals[0].id)
    expect((await call(client, 'import_vorschlagen', input)).isError).toBe(false)
    ai.discardAll()
    expect(ai.status().proposals).toEqual([])
    expect(() => ai.proposal('weg')).toThrow('nicht mehr')
  })
})

describe('Direktes Ändern', () => {
  const changeNames = [
    'person_erstellen', 'person_aendern', 'person_loeschen', 'geloeschte_personen', 'person_wiederherstellen',
    'beziehung_erstellen', 'beziehung_aendern', 'beziehung_loeschen'
  ]
  const find = (id: string) => listPeople(database).find((person) => person.id === id)
  const links = () => listRelationships(database).filter(({ id }) => id !== 'r')

  async function connectForChanges(): Promise<Client> {
    const client = await connect()
    await ai.setWriting(true)
    return client
  }

  it('braucht eine eigene Erlaubnis, die mit dem Ausschalten endet', async () => {
    await expect(ai.setWriting(true)).rejects.toThrow('zuerst den KI-Zugang')
    const client = await connect()
    expect(ai.status().canWrite).toBeUndefined()
    for (const name of changeNames) {
      expect(await call(client, name, { id: 'hans' }), name).toMatchObject({ isError: true, text: expect.stringContaining('nicht erlaubt') })
    }
    expect(find('hans')).toBeDefined()

    await ai.setWriting(true)
    expect(ai.status().canWrite).toBe(true)
    expect((await client.listTools()).tools.slice(3).map(({ name }) => name)).toEqual(changeNames)
    await ai.close()
    ai = createAccess()
    await ai.start()
    expect(ai.status().canWrite).toBe(true)
    await ai.disable()
    await ai.enable()
    expect(ai.status().canWrite).toBeUndefined()
  })

  it('gilt nach einem Update nicht als erlaubt', async () => {
    writeFileSync(join(folder, 'ki-zugang.json'), JSON.stringify({ enabled: true, port: 0, keyHash: 'a'.repeat(64) }))
    expect(ai.status()).toMatchObject({ enabled: true })
    expect(ai.status().canWrite).toBeUndefined()
  })

  it('legt eine Person gleich als Kind an und zählt die Änderung', async () => {
    const client = await connectForChanges()
    const { data } = await call(client, 'person_erstellen', {
      vorname: 'Karl', nachname: 'Müller', geschlecht: 'männlich', geburt: { datum: '1912', hinweis: 'errechnet' }, beruf: 'Schmied',
      angehoerig: { person: 'hans', rolle: 'kind' }
    })
    expect(find(data.person.id)).toMatchObject({
      firstName: 'Karl', sex: 'M', birthDate: '1912', birthDescription: 'errechnet', events: [{ type: 'OCCU', value: 'Schmied' }]
    })
    expect(links()).toMatchObject([{ id: data.beziehung, type: 'parent_child', fromPersonId: 'hans', toPersonId: data.person.id }])
    const parent = await call(client, 'person_erstellen', { vorname: 'Otto', angehoerig: { person: 'hans', rolle: 'elternteil', art: 'pflege' } })
    expect(links().find(({ id }) => id === parent.data.beziehung)).toMatchObject({ type: 'foster_parent_child', fromPersonId: parent.data.person.id, toPersonId: 'hans' })
    expect(ai.status().changes).toBe(2)
  })

  it('fragt bei gleichem Namen nach', async () => {
    const client = await connectForChanges()
    const input = { vorname: 'hans', nachname: 'Müller' }
    expect((await call(client, 'person_erstellen', input)).text).toContain('heißen genauso')
    expect(listPeople(database)).toHaveLength(2)
    expect((await call(client, 'person_erstellen', { ...input, gleichnamige_erlauben: true })).isError).toBe(false)
    // Dass es eine private Person dieses Namens gibt, erfährt die KI nicht.
    expect((await call(client, 'person_erstellen', { vorname: 'Eva', nachname: 'Müller' })).isError).toBe(false)
  })

  it('ändert nur die genannten Angaben und leert nur auf Wunsch', async () => {
    createPerson(database, {
      id: 'anna', firstName: 'Anna', lastName: 'Klein', nickname: 'Anni', callName: 'Anna', nameType: 'married', sex: 'F',
      birthDate: '1890', birthPlace: 'Ulm', birthPlaceAccuracy: 'uncertain', death: { date: '1960', description: 'Fieber' }, notes: 'alt',
      names: [{ id: 'n1', firstName: 'Anna', lastName: 'Weber', type: 'maiden' }],
      events: [{ id: 'e1', type: 'BAPM', date: '1891', notes: 'bleibt' }, { id: 'e2', type: 'RESI', place: 'Ulm' }, { id: 'e3', type: 'EMIG' }]
    })
    const client = await connectForChanges()
    const before = find('anna')!
    const first = await call(client, 'person_aendern', { id: 'anna', geburt: { datum: '1889' }, notiz: null, nachname: '' })
    expect(first.data).toMatchObject({ vorher: { geburt: '1890' }, nachher: { geburt: '1889' } })
    expect(find('anna')).toEqual({ ...before, birthDate: '1889' })

    await call(client, 'person_aendern', {
      id: 'anna', geburt: { ort: 'Bonn' }, taufe: { ort: 'Bonn' }, wohnort: 'Köln', geburtsname: 'Wolf',
      entfernen: ['notiz', 'tod.ursache', 'spitzname']
    })
    const after = find('anna')!
    expect(after).toMatchObject({
      birthDate: '1889', birthPlace: 'Bonn', callName: 'Anna', nameType: 'married', death: { date: '1960' },
      names: [{ id: 'n1', firstName: 'Anna', lastName: 'Wolf', type: 'maiden' }],
      events: [{ id: 'e1', date: '1891', place: 'Bonn', notes: 'bleibt' }, { id: 'e2', place: 'Köln' }, { id: 'e3' }]
    })
    expect([after.birthPlaceAccuracy, after.notes, after.nickname, after.death!.description]).toEqual([undefined, undefined, undefined, undefined])

    await call(client, 'person_aendern', { id: 'anna', entfernen: ['tod', 'taufe', 'geburtsname'] })
    expect(find('anna')!.death).toBeUndefined()
    expect(find('anna')!.names).toBeUndefined()
    expect(find('anna')!.events!.map(({ id }) => id)).toEqual(['e2', 'e3'])
  })

  it('löscht eine Person so, dass sie samt Beziehungen zurückkehren kann', async () => {
    createPerson(database, { id: 'karl', firstName: 'Karl', lastName: 'Müller' })
    createRelationship(database, { id: 'k', type: 'parent_child', fromPersonId: 'hans', toPersonId: 'karl', status: 'unknown' })
    softDeletePerson(database, 'geheim')
    const client = await connectForChanges()
    await call(client, 'person_loeschen', { id: 'hans' })
    expect(find('hans')).toBeUndefined()
    expect(links()).toEqual([])
    expect((await call(client, 'geloeschte_personen', {})).data).toMatchObject({ treffer: 1, personen: [{ id: 'hans' }] })
    expect((await call(client, 'person_wiederherstellen', { id: 'geheim' })).isError).toBe(true)
    await call(client, 'person_wiederherstellen', { id: 'hans' })
    expect(links()).toMatchObject([{ id: 'k' }])
  })

  it('erstellt, ändert und löscht Beziehungen', async () => {
    createPerson(database, { id: 'anna', firstName: 'Anna', lastName: 'Klein' })
    createPerson(database, { id: 'karl', firstName: 'Karl', lastName: 'Müller' })
    const client = await connectForChanges()
    const { data } = await call(client, 'beziehung_erstellen', { art: 'partner', person1: 'hans', person2: 'anna', heirat: { datum: '1914' } })
    await call(client, 'beziehung_aendern', { id: data.beziehung, status: 'beendet', heirat: { ort: 'Ulm' }, scheidung: {} })
    expect(links()[0]).toMatchObject({ status: 'ended', marriage: { date: '1914', place: 'Ulm' }, divorce: {} })
    expect((await call(client, 'person_lesen', { id: 'hans' })).data.partner).toMatchObject([
      { id: 'anna', beziehung: data.beziehung, status: 'beendet', heirat: { datum: '1914', ort: 'Ulm' } }
    ])
    const child = (await call(client, 'beziehung_erstellen', { art: 'leiblich', person1: 'hans', person2: 'karl' })).data.beziehung
    await call(client, 'beziehung_aendern', { id: child, art: 'adoptiv' })
    expect(links().find(({ id }) => id === child)).toMatchObject({ type: 'adoptive_parent_child', fromPersonId: 'hans', toPersonId: 'karl' })
    const removed = await call(client, 'beziehung_loeschen', { id: data.beziehung })
    expect(removed.data.vorher).toMatchObject({ art: 'partner', person1: { id: 'hans' }, heirat: { ort: 'Ulm' } })
    expect(links()).toHaveLength(1)
  })

  it('wartet, solange in der App ein Formular offen ist', async () => {
    const client = await connectForChanges()
    ai.setEditing(true)
    expect((await call(client, 'person_loeschen', { id: 'hans' })).text).toContain('Formular offen')
    expect(find('hans')).toBeDefined()
    ai.setEditing(false)
    expect((await call(client, 'person_loeschen', { id: 'hans' })).isError).toBe(false)
  })

  it.each([
    ['private Person ändern', 'person_aendern', { id: 'geheim', vorname: 'x' }, 'gibt es nicht'],
    ['private Person löschen', 'person_loeschen', { id: 'geheim' }, 'gibt es nicht'],
    ['Angehörige einer privaten Person', 'person_erstellen', { vorname: 'x', angehoerig: { person: 'geheim', rolle: 'kind' } }, 'gibt es nicht'],
    ['Beziehung zu einer privaten Person', 'beziehung_loeschen', { id: 'r' }, 'gibt es nicht'],
    ['Kennzeichen privat', 'person_aendern', { id: 'hans', privat: true }, '„privat“ gibt es nicht'],
    ['ohne Namen', 'person_erstellen', { beruf: 'x' }, 'Vor- oder Nachnamen'],
    ['Namen leeren', 'person_aendern', { id: 'hans', entfernen: ['vorname', 'nachname'] }, 'Vor- oder Nachnamen'],
    ['nichts Neues', 'person_aendern', { id: 'hans', vorname: 'Hans' }, 'ändert sich nichts'],
    ['unbekanntes Leeren', 'person_aendern', { id: 'hans', entfernen: ['id'] }, 'Erlaubt sind nur'],
    ['mehrere Berufe', 'person_aendern', { id: 'zwei', beruf: 'x' }, 'mehrere Einträge'],
    ['Kreis', 'beziehung_erstellen', { art: 'leiblich', person1: 'enkel', person2: 'zwei' }, 'Vorfahr-/Nachfahrenkreis'],
    ['schon verbunden', 'beziehung_erstellen', { art: 'partner', person1: 'zwei', person2: 'kind' }, 'schon miteinander verbunden'],
    ['mit sich selbst', 'beziehung_erstellen', { art: 'partner', person1: 'hans', person2: 'hans' }, 'nicht mit sich selbst'],
    ['Heirat bei einem Kind', 'beziehung_aendern', { id: 'k1', heirat: {} }, 'nur bei Partnerschaften'],
    ['ohne Kennung', 'person_loeschen', {}, 'gibt es nicht']
  ])('weist zurück: %s', async (_name, tool, input, message) => {
    createPerson(database, {
      id: 'zwei', firstName: 'Zwei', lastName: 'Berufe', events: [{ id: 'a', type: 'OCCU', value: 'a' }, { id: 'b', type: 'OCCU', value: 'b' }]
    })
    createPerson(database, { id: 'kind', firstName: 'Kind', lastName: '' })
    createPerson(database, { id: 'enkel', firstName: 'Enkel', lastName: '' })
    createRelationship(database, { id: 'k1', type: 'parent_child', fromPersonId: 'zwei', toPersonId: 'kind', status: 'unknown' })
    createRelationship(database, { id: 'k2', type: 'parent_child', fromPersonId: 'kind', toPersonId: 'enkel', status: 'unknown' })
    const client = await connectForChanges()
    const before = [listPeople(database), listRelationships(database)]
    const answer = await call(client, tool, input)
    expect(answer.isError).toBe(true)
    expect(answer.text).toContain(message)
    expect([listPeople(database), listRelationships(database)]).toEqual(before)
    expect(ai.status().changes).toBeUndefined()
    expect(failures).toEqual([])
  })
})

it('KI-Programme erfahren nichts von Aufgaben, Beteiligten, Archiven und Ortsangaben', async () => {
  const client = await connect()
  const answers = async (): Promise<string[]> => {
    const { tools } = await client.listTools()
    const names = tools.map(({ name }) => name).filter((name) => ['personen_suchen', 'person_lesen', 'geloeschte_personen'].includes(name))
    return Promise.all(names.map(async (name) =>
      (await call(client, name, name === 'personen_suchen' ? { suche: 'Müller' } : name === 'person_lesen' ? { id: 'hans' } : {})).text))
  }
  const before = await answers()
  expect(before.length).toBeGreaterThanOrEqual(2)
  const archive = saveRepository(database, { id: '', name: 'GEHEIM' })
  saveSource(database, { id: '', title: 'GEHEIM', repositoryId: archive.id, callNumber: 'GEHEIM' })
  saveParticipant(database, { id: '', personId: 'hans', fact: 'birth', role: 'witness', participantId: 'geheim', notes: 'GEHEIM' })
  savePlaceDetails(database, { name: 'Ulm', latitude: 48.4, longitude: 9.99, notes: 'GEHEIM' })
  const task = saveTask(database, { id: '', text: 'GEHEIM', personId: 'hans' })
  expect(await answers()).toEqual(before)
  deleteTask(database, task.id)
  expect(await answers()).toEqual(before)
})
