import { afterEach, expect, it, vi } from 'vitest'
import { rebase } from '../renderer/src/server-drafts'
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
