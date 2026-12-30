import type Database from 'better-sqlite3'
import { afterEach, expect, it, vi } from 'vitest'
import { build } from 'vite'
import { nodeShims, refuseNode } from '../../vite.mobile.mts'
import { createPerson, listPeople, updatePerson } from '../main/people-db'
import { LocalFiles } from '../main/sync-files'
import { SyncService } from '../main/sync-service'
import { locateFolder } from '../main/sync-desktop'
import { Device, noKeys, password, plainKeys, settle, shared } from '../main/sync-test-computers'
import { asMain } from './backup'
import { MobileBuffer } from './node/buffer'
import { memoryStore } from './test-api'

afterEach(() => void vi.unstubAllGlobals())

/** Ein Gerät mit SQLite als WebAssembly und ohne eigene Dateien; nur der gemeinsame Ordner ist echt. */
function mobileDevice(keys = plainKeys, folders = true) {
  const database: Database.Database = asMain(memoryStore().database)
  let config: string | undefined
  const backups: string[] = []
  const service = new SyncService({
    database: () => database, deviceName: 'Handy', keys,
    store: {
      readConfig: () => config,
      writeConfig: (text) => { config = text },
      removeConfig: () => { config = undefined },
      backUpDaily: async () => () => { backups.push('täglich') },
      backUpBefore: async () => `sicherung-${backups.push('vorher')}`
    },
    ...(folders ? { folders: {
      isFolder: () => true, open: (folder: string) => new LocalFiles(folder), locate: locateFolder, holdsDatabase: () => false
    } } : {})
  })
  return { database, service, backups, sync: async () => {
    const status = await service.check()
    return status.incoming > 0 ? service.apply() : status
  } }
}

it('gleicht einen Desktop mit einem Gerät ab, dessen SQLite im Browser läuft', async () => {
  const desktop = new Device('Laptop')
  const anna = desktop.person('Anna', { birthDate: '1900', events: [{ id: '', type: 'BURI', place: 'Ulm' }] })
  await desktop.service.selectFolder(shared)
  await desktop.service.setUp(password)

  const mobile = mobileDevice()
  await mobile.service.selectFolder(shared)
  await mobile.service.join(password)
  createPerson(mobile.database, { id: '', firstName: 'Vom Handy', lastName: 'Muster', private: true })
  updatePerson(mobile.database, { ...listPeople(mobile.database).find(({ id }) => id === anna.id)!, birthPlace: 'Köln' })
  desktop.person('Vom Laptop')
  // „settle“ vergleicht beide Datenbanken Feld für Feld.
  await settle(desktop, mobile as unknown as Device)
  expect(desktop.names()).toEqual(['Anna', 'Vom Handy', 'Vom Laptop'])
  expect(desktop.find('Anna').birthPlace).toBe('Köln')
  expect(mobile.backups).toContain('täglich')
})

it('lehnt Ordner ab, wo es keine gibt', async () => {
  await expect(mobileDevice(noKeys, false).service.selectFolder(shared)).rejects.toThrow('nur über einen Server')
})

it('kommt mit dem eigenen Buffer des Workers aus', async () => {
  vi.stubGlobal('Buffer', MobileBuffer)
  const [first, second] = [mobileDevice(), mobileDevice()]
  createPerson(first.database, { id: 'a', firstName: 'Zoë', lastName: 'Muster' })
  await first.service.selectFolder(shared)
  await first.service.setUp(password)
  await second.service.selectFolder(shared)
  await second.service.join(password)
  createPerson(second.database, { id: 'b', firstName: 'Jürgen', lastName: 'Muster' })
  await settle(...[first, second] as unknown as Device[])
  expect(listPeople(first.database).map(({ firstName }) => firstName)).toEqual(['Jürgen', 'Zoë'])
})

it('kommt auf der Seite der Oberfläche ohne Buffer aus', async () => {
  // Nur der Worker bringt einen Ersatz mit; hier startete die App sonst gar nicht.
  const output = await build({
    configFile: false, logLevel: 'silent', resolve: { alias: nodeShims }, plugins: [refuseNode],
    build: { write: false, minify: false, lib: { entry: 'src/renderer/src/mobile-api.ts', formats: ['es'] } }
  })
  expect(JSON.stringify(output)).not.toMatch(/\bBuffer\./)
})

it('lässt sich ohne Node für den Worker bündeln', async () => {
  const bundle = (entry: string) => build({
    configFile: false, logLevel: 'silent', resolve: { alias: nodeShims }, plugins: [refuseNode],
    build: { write: false, minify: false, lib: { entry, formats: ['es'], fileName: 'x' } }
  })
  await expect(bundle('src/main/sync-service.ts')).resolves.toBeDefined()
  await expect(bundle('src/main/sync-desktop.ts')).rejects.toThrow('nicht laden')
})
