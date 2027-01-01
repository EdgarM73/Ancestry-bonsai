import { afterEach, describe, expect, it, vi } from 'vitest'
import { Drafts, rebase } from '../renderer/src/server-drafts'
import { createServerApi } from '../renderer/src/server-api'
import { Device, password, shared } from '../main/sync-test-computers'
import { updatePerson } from '../main/people-db'
import type { Person } from '../shared/types'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder } from './test-server'

afterEach(async () => {
  vi.unstubAllGlobals()
  await cleanUp()
})

it('nimmt aus einem Formular nur, was dort geändert wurde', () => {
  const base = { id: '1', notes: 'alt', place: 'Bonn', names: undefined as unknown, death: { date: '1900', place: 'Ulm' } }
  const current = { ...base, place: 'Köln', names: [{ id: 'n' }], death: { date: '1901', place: 'Ulm' } }
  expect(rebase(base, { ...base, notes: 'neu', names: [], death: { place: 'Ulm', date: '1900' } }, current))
    .toEqual({ ...current, notes: 'neu' })
  // Auch Geleertes ist geändert, und bei derselben Angabe gilt das Formular.
  expect(rebase(base, { ...base, notes: '', place: 'Trier' }, current)).toMatchObject({ notes: '', place: 'Trier' })
})

it('erhält eine Änderung vom Laptop, wenn im Browser dieselbe Person offen ist', async () => {
  const server = await startTestServer({ ...oidcEnv(await startIssuer(), tempFolder()), SYNC_DIR: shared })
  const client = new Client(server.origin)
  await client.open('/login')
  // Die echte Schnittstelle der Oberfläche, nur ohne Browser.
  const realFetch = fetch
  vi.stubGlobal('fetch', (url: string, init: { body: string; headers: Record<string, string> }) =>
    url.startsWith('/api/') ? client.post(url.slice(5), init.body, { 'X-Revision': '', ...init.headers }) : realFetch(url, init))
  const events: string[] = []
  vi.stubGlobal('window', { dispatchEvent: ({ type }: Event) => events.push(type) })
  vi.stubGlobal('document', { querySelector: () => ({}) })
  const api = createServerApi()

  await api.listPeople()
  await api.createPerson({ id: '', firstName: 'Anna', lastName: 'Muster', birthPlace: 'Bonn', notes: 'alt' })
  await api.selectSyncFolder()
  await api.setUpSync(password)
  const laptop = new Device('Laptop')
  await laptop.join()

  const [form] = await api.listPeople()
  updatePerson(laptop.database, { ...laptop.find('Anna'), birthPlace: 'Köln' })
  await laptop.sync()
  await api.checkSync()

  const edited: Person = { ...form, notes: 'aus dem Browser', names: [], events: [] }
  await expect(api.updatePerson(edited)).rejects.toThrow('inzwischen an anderer Stelle geändert')
  expect(events).toHaveLength(1)
  // Vor dem Neuladen kann auch ein sofortiger zweiter Versuch nichts überschreiben.
  await expect(api.updatePerson(edited)).rejects.toThrow('inzwischen an anderer Stelle geändert')
  await api.listPeople()
  await api.updatePerson(edited)
  await api.checkSync()
  await laptop.sync()
  expect(laptop.find('Anna')).toMatchObject({ birthPlace: 'Köln', notes: 'aus dem Browser' })
  expect((await api.listPeople())[0]).toMatchObject({ birthPlace: 'Köln', notes: 'aus dem Browser' })

  // Auch dann, wenn eine andere Aktion abgelehnt wurde und die App deshalb neu geladen hat.
  const [second] = await api.listPeople()
  updatePerson(laptop.database, { ...laptop.find('Anna'), nickname: 'Änne' })
  await laptop.sync()
  await api.checkSync()
  await expect(api.createPerson({ id: '', firstName: 'Berta', lastName: 'Muster' })).rejects.toThrow('inzwischen')
  await api.listPeople()
  await api.updatePerson({ ...second, notes: 'noch einmal' })
  expect((await api.listPeople())[0]).toMatchObject({ nickname: 'Änne', notes: 'noch einmal' })
})

describe('Ortsangaben haben nur ihren Namen als Kennung', () => {
  const form = { name: 'Ulm', parent: 'Württemberg', latitude: 48, longitude: 9, notes: 'alt' }
  const retry = (before: object[], now: object[], draft: object): unknown => {
    const drafts = new Drafts()
    drafts.remember('places:list-details', before, false)
    drafts.prepare('places:save-details', [draft])
    drafts.rejected()
    drafts.remember('places:list-details', now, true)
    return drafts.prepare('places:save-details', [draft])[0]
  }

  it('ein zweiter Versuch behält fremde Änderungen', () => {
    expect(retry([form], [{ ...form, parent: 'Bayern' }], { ...form, notes: 'neu' })).toEqual({ ...form, parent: 'Bayern', notes: 'neu' })
  })

  it('auch wenn es vorher noch keine Angaben gab', () => {
    expect(retry([], [form], { name: 'Ulm', notes: 'neu' })).toEqual({ ...form, notes: 'neu' })
    expect(retry([], [], { name: 'Ulm', notes: 'neu' })).toEqual({ name: 'Ulm', notes: 'neu' })
  })

  it('Breite und Länge bleiben ein Paar', () => {
    expect(retry([form], [{ ...form, latitude: 50, longitude: 7 }], { ...form, longitude: 10 })).toEqual({ ...form, longitude: 10 })
    expect(retry([form], [{ ...form, latitude: 50, longitude: 7 }], { ...form, notes: 'neu' })).toEqual({ ...form, latitude: 50, longitude: 7, notes: 'neu' })
  })

  it('eine andere abgelehnte Änderung hält entfernte Angaben nicht fest', () => {
    const drafts = new Drafts()
    drafts.remember('places:list-details', [], false)
    drafts.prepare('people:update', [{ id: 'a' }])
    drafts.rejected()
    drafts.remember('places:list-details', [form], true)
    expect(drafts.prepare('places:save-details', [{ ...form, parent: undefined }])).toEqual([{ ...form, parent: undefined }])
  })

  it('ohne Ablehnung und nach dem Speichern gilt das Formular', () => {
    const drafts = new Drafts()
    drafts.remember('places:list-details', [], false)
    expect(drafts.prepare('places:save-details', [form])).toEqual([form])
    drafts.rejected()
    drafts.accepted('places:save-details', [form])
    drafts.remember('places:list-details', [form], true)
    expect(drafts.prepare('places:save-details', [{ name: 'Ulm' }])).toEqual([{ name: 'Ulm' }])
  })
})

it.each([
  ['repositories', { name: 'Stadtarchiv', address: 'Ulm', notes: 'alt' }, { address: 'Bonn' }],
  ['participants', { personId: 'a', fact: 'birth', name: 'Eva', role: 'witness', notes: 'alt' }, { role: 'godparent' }],
  ['tasks', { personId: 'a', text: 'Taufbuch suchen', notes: 'alt' }, { text: 'Taufbuch bestellen', doneAt: '2026-05-01T00:00:00.000Z' }]
])('%s: ein zweiter Versuch behält, was inzwischen jemand anders geändert hat', (table, entry, changed) => {
  const drafts = new Drafts()
  const form = { id: '1', ...entry }
  drafts.remember(`${table}:list`, [form], false)
  drafts.rejected()
  drafts.remember(`${table}:list`, [{ ...form, ...changed }], true)
  expect(drafts.prepare(`${table}:save`, [{ ...form, notes: 'neu' }])).toEqual([{ ...form, ...changed, notes: 'neu' }])
})

it('ein veraltetes Abhaken überschreibt den neuen Text eines anderen nicht', async () => {
  const server = await startTestServer(oidcEnv(await startIssuer(), tempFolder()))
  const [client, other] = [new Client(server.origin), new Client(server.origin)]
  await client.open('/login')
  await other.open('/login')
  const realFetch = fetch
  vi.stubGlobal('fetch', (url: string, init: { body: string; headers: Record<string, string> }) =>
    url.startsWith('/api/') ? client.post(url.slice(5), init.body, { 'X-Revision': '', ...init.headers }) : realFetch(url, init))
  vi.stubGlobal('window', { dispatchEvent: () => true })
  // Abhaken geschieht ohne offenes Formular.
  vi.stubGlobal('document', { querySelector: () => null })
  const api = createServerApi()

  // Wie die App: erst mit den Personen kennt die Oberfläche den Stand des Servers.
  await api.listPeople()
  await api.saveTask({ id: '', text: 'Taufbuch suchen' })
  await api.listPeople()
  const [shown] = await api.listTasks()
  await other.call('tasks:list')
  await other.call('tasks:save', { ...shown, text: 'Taufbuch bestellen' })

  const ticked = { ...shown, doneAt: '2027-01-01T10:00:00.000Z' }
  await expect(api.saveTask(ticked)).rejects.toThrow('inzwischen an anderer Stelle geändert')
  // Die App lädt danach alles zusammen; erst die Personen sagen, dass der gezeigte Stand aktuell ist.
  await api.listPeople()
  const [fresh] = await api.listTasks()
  expect(fresh).toMatchObject({ text: 'Taufbuch bestellen' })
  expect(fresh.doneAt).toBeUndefined()
  // Nach dem Neuladen hakt derselbe Knopf den neuen Stand ab.
  await api.saveTask({ ...fresh, doneAt: ticked.doneAt })
  expect((await api.listTasks())[0]).toMatchObject({ text: 'Taufbuch bestellen', doneAt: ticked.doneAt })
})
