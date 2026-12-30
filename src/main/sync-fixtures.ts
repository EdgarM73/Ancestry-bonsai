import type Database from 'better-sqlite3'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { SyncFiles } from './sync-files'
import { createPerson, listPeople, updatePerson } from './people-db'
import { incompleteFolderMessage } from './sync-db'
import { SyncService } from './sync-service'

/**
 * Nur für Tests: feste Dateien eines Abgleichs, geschrieben vom Desktop und vom Code der Handy-App. Beide müssen beide
 * lesen können, auch in künftigen Versionen. Neu anlegen nur für ein neues Dateiformat: Datei löschen und den Test mit
 * PRUEFDATEIEN=1 starten.
 */
const writers = ['vom-desktop', 'vom-handy'] as const
const password = 'Zwölf Äpfel im Garten 🌳'
const names = ['Mustermann, Jörg', 'Straße, Zoë 🌳', 'Çelik, Ayşe']

type Content = Record<string, string>
const pathOf = (writer: string): string => `test/abgleich/${writer}.json`
const read = (writer: string): Content => JSON.parse(readFileSync(pathOf(writer), 'utf8')) as Content

/** Ein Abgleich-Ort im Arbeitsspeicher. */
function memoryFiles(content: Content): SyncFiles {
  return {
    check: async () => undefined,
    prepare: async () => undefined,
    list: async (path) => [...new Set(Object.keys(content).filter((name) => !path || name.startsWith(`${path}/`))
      .map((name) => name.slice(path ? path.length + 1 : 0).split('/')[0]))],
    read: async (path) => path in content ? Buffer.from(content[path], 'base64') : undefined,
    write: async (path, bytes) => { content[path] = Buffer.from(bytes).toString('base64') },
    remove: async (path) => { delete content[path] },
    removeFolder: async () => undefined
  }
}

async function open(content: Content, database: Database.Database): Promise<SyncService> {
  let config: string | undefined
  const files = memoryFiles(content)
  const service = new SyncService({
    database: () => database, deviceName: 'Prüfgerät', cleanUpFrom: 2,
    keys: { protect: async (text) => text, reveal: async (text) => text },
    store: {
      readConfig: () => config, writeConfig: (text) => { config = text }, removeConfig: () => { config = undefined },
      backUpDaily: async () => () => undefined, backUpBefore: async () => 'Sicherung'
    },
    folders: { isFolder: () => true, open: () => files, locate: async (folder) => ({ folder }), holdsDatabase: () => false }
  })
  await service.selectFolder('ort')
  return service
}

const describePeople = (database: Database.Database): string[] =>
  listPeople(database).map(({ firstName, lastName }) => `${lastName}, ${firstName}`).sort()

async function write(writer: string, database: Database.Database): Promise<void> {
  const content: Content = {}
  const service = await open(content, database)
  createPerson(database, { id: '', firstName: 'Ayşe', lastName: 'Çelik', birthDate: '3 MAR 1901', birthPlace: 'İzmir' })
  const jörg = createPerson(database, { id: '', firstName: 'Jürgen', lastName: 'Mustermann', private: true, notes: 'Zeile 1\nZeile 2' })
  await service.setUp(password)
  updatePerson(database, { ...jörg, firstName: 'Jörg' })
  await service.check()
  createPerson(database, { id: '', firstName: 'Zoë 🌳', lastName: 'Straße' })
  await service.check()
  writeFileSync(pathOf(writer), `${JSON.stringify(content, null, 2)}\n`)
}

/** „openDatabase“ liefert eine leere Datenbank des Lesers. */
export function checkFixtures(reader: typeof writers[number], openDatabase: () => Database.Database): void {
  if (process.env['PRUEFDATEIEN'] && !existsSync(pathOf(reader))) it('schreibt die eigene Prüfdatei', () => write(reader, openDatabase()))

  describe.each(writers)('Prüfdatei %s', (writer) => {
    const join = async (change: (content: Content) => void = () => undefined, given = password) => {
      const content = read(writer)
      change(content)
      const database = openDatabase()
      const service = await open(content, database)
      return { database, result: await service.join(given) }
    }
    /** Alles, was den Stammbaum enthält. */
    const packages = (content: Content): string[] => Object.keys(content).filter((path) => /\d{6}\.bin$/.test(path))
    const alter = (action: (bytes: Buffer) => Buffer) => (content: Content): void => {
      for (const path of packages(content)) content[path] = action(Buffer.from(content[path], 'base64')).toString('base64')
    }

    it('lässt sich vollständig lesen', async () => {
      const { database, result } = await join()
      expect(result).toMatchObject({ people: 3, status: { state: 'ready' } })
      expect(describePeople(database)).toEqual(names)
      expect(listPeople(database).find(({ lastName }) => lastName === 'Çelik')).toMatchObject({ birthPlace: 'İzmir', birthDate: '3 MAR 1901' })
      expect(listPeople(database).find(({ lastName }) => lastName === 'Mustermann')).toMatchObject({ private: true, notes: 'Zeile 1\nZeile 2' })
    })

    it('öffnet sich nicht mit einem falschen Kennwort', async () => {
      await expect(join(undefined, `${password}!`)).rejects.toThrow('Das Kennwort stimmt nicht.')
    })

    it.each<[string, (bytes: Buffer) => Buffer]>([
      ['verändert', (bytes) => { bytes[bytes.length - 1] ^= 1; return bytes }],
      ['unvollständig', (bytes) => Buffer.from(bytes.subarray(0, bytes.length - 5))],
      ['leer', () => Buffer.alloc(0)]
    ])('wird abgelehnt, wenn sie %s ist', async (_name, action) => {
      await expect(join(alter(action))).rejects.toThrow(incompleteFolderMessage)
    })

    it('wird abgelehnt, wenn eine Datei am falschen Platz liegt', async () => {
      await expect(join((content) => {
        const [first] = packages(content)
        for (const path of packages(content)) content[path] = content[first]
        content[first.replace(/(\d{6})\.bin$/, '000009.bin')] = content[first]
        delete content[first]
      })).rejects.toThrow()
    })
  })
}
