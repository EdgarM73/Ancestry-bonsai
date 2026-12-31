import type Database from 'better-sqlite3'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { syncTableNames, type SyncTableName } from '../shared/sync-fields'
import type { SyncPackage, SyncStand } from '../shared/sync-package'
import { openDatabase } from './database'
import { createPerson, listPeople, updatePerson } from './people-db'
import { migrations, readSchemaVersion } from './schema'
import { saveSource } from './source-db'
import { describeConflicts } from './sync-conflicts'
import {
  captureBackfill, createStand, exportPackages, listConflicts, mergePackages, readOwnPackage, replaceTree
} from './sync-db'
import { allPackages, exchange, expectValid, openDevices, openNewcomer, snapshot, type Device } from './sync-test-devices'

/** Prüfdateien, geschrieben mit dem Code von 2.9.0; siehe test/datenbank. */
const old = JSON.parse(readFileSync('test/datenbank/abgleich-2.9.0.json', 'utf8')) as { packages: SyncPackage[]; stand: SyncStand }
const upTo = (version: number) => migrations.filter((migration) => migration.version <= version)

const cleanUp: Array<() => void> = []
afterEach(() => { for (const close of cleanUp.splice(0).reverse()) close() })

function keep<T extends Database.Database>(database: T): T {
  cleanUp.push(() => database.close())
  return database
}

function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'ancestry-schema-12-'))
  cleanUp.push(() => rmSync(path, { recursive: true, force: true }))
  return path
}

function devices(count = 2, prepare?: (device: Device) => void): Device[] {
  const opened = openDevices(count, prepare ?? ((device) => {
    createPerson(device, { id: 'a', firstName: 'A', lastName: 'Test' })
    createPerson(device, { id: 'b', firstName: 'B', lastName: 'Test' })
  }))
  opened.forEach(keep)
  return opened
}

const time = '2026-01-01T00:00:00.000Z'
const insert = (device: Database.Database, table: string, row: Record<string, unknown>): void => {
  device.prepare(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`)
    .run(...Object.values(row))
}
const archive = (device: Device, name = 'Stadtarchiv'): void => captureBackfill(device, () => {
  if (device.prepare("SELECT 1 FROM repositories WHERE id = 'r'").get()) return
  insert(device, 'repositories', { id: 'r', import_key: 'stadtarchiv', name, updated_at: time })
})
const nameOf = (device: Device): unknown => device.prepare("SELECT name, deleted_at FROM repositories WHERE id = 'r'").get()
const same = (opened: Device[]): void => {
  for (const device of opened) {
    expect(snapshot(device)).toEqual(snapshot(opened[0]))
    expectValid(device)
  }
}

describe('Bestand aus 2.9.0', () => {
  it('übernimmt Pakete und Gesamtstand', () => {
    const [fromPackages, fromStand] = [keep(openDatabase(':memory:')), keep(openDatabase(':memory:'))]
    replaceTree(fromPackages, old.stand.tree, 'neu-1', structuredClone(old.packages))
    replaceTree(fromStand, old.stand.tree, 'neu-2', [], structuredClone(old.stand))
    for (const device of [fromPackages, fromStand]) {
      expect(listPeople(device)).toHaveLength(7)
      expect(listConflicts(device)).toEqual([])
      expect(device.prepare('SELECT count(*) FROM media_links WHERE deleted_at IS NULL').pluck().get()).toBe(2)
    }
    expect(snapshot(fromStand)).toEqual(snapshot(fromPackages))
  })

  it('behält beim Umbau jede Zeile, ihre Reihenfolge und alle Verweise', () => {
    const file = join(folder(), 'baum.sqlite')
    copyFileSync('test/datenbank/a-2.9.0.sqlite', file)
    const read = (database: Database.Database, table: string, columns: string): unknown[] =>
      database.prepare(`SELECT ${columns} FROM ${table} ORDER BY rowid`).raw().all()
    const before = openDatabase(file, upTo(11))
    const tables = (before.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'
      AND name NOT IN ('metadata', 'sync_state', 'sync_packages', 'sync_versions')`).pluck().all() as string[])
    const contents = tables.map((table) => {
      const columns = (before.prepare('SELECT name FROM pragma_table_info(?)').pluck().all(table) as string[]).join(', ')
      return { table, columns, rows: read(before, table, columns) }
    })
    before.close()
    const after = keep(openDatabase(file))
    expect(readSchemaVersion(after)).toBe(12)
    expect(contents.length).toBeGreaterThan(8)
    for (const { table, columns, rows } of contents) expect(read(after, table, columns), table).toEqual(rows)
    expect(after.pragma('foreign_key_check')).toEqual([])
    expect(after.pragma('integrity_check', { simple: true })).toBe('ok')
  })

  it('gelingt auch über mehrere Schemas hinweg', () => {
    const file = join(folder(), 'alt.sqlite')
    openDatabase(file, upTo(2)).close()
    const database = keep(openDatabase(file))
    expect(readSchemaVersion(database)).toBe(12)
    expect(database.prepare("SELECT 1 FROM sqlite_master WHERE name = 'participants'").get()).toBeDefined()
  })

  it('bleibt bei einem Fehler im Nachtrag unverändert', () => {
    const file = join(folder(), 'baum.sqlite')
    copyFileSync('test/datenbank/a-2.9.0.sqlite', file)
    const broken = migrations.map((migration) =>
      migration.version === 12 ? { ...migration, backfill: () => { throw new Error('Absicht') } } : migration)
    expect(() => openDatabase(file, broken)).toThrow('Absicht')
    const database = keep(openDatabase(file, upTo(11)))
    expect(readSchemaVersion(database)).toBe(11)
    expect(database.prepare("SELECT 1 FROM sqlite_master WHERE name = 'participants'").get()).toBeUndefined()
  })
})

describe('Bedingungen der Tabellen', () => {
  const participant = {
    id: 'p', person_id: 'a', relationship_id: null, fact: 'birth', detail_id: null, participant_id: 'b', name: null,
    role: 'witness', created_at: time, updated_at: time
  }
  const link = { id: 'l', media_id: 'm', person_id: 'a', source_id: null, created_at: time }
  const portrait = {
    id: 'q', person_id: 'a', media_id: 'm', region_x: 0, region_y: 0, region_size: 1, sha256: 'x', image: Buffer.from('x'), created_at: time
  }
  const place = { id: 'o', name: 'Ulm', updated_at: time }
  const wrong: Array<[string, Record<string, unknown>]> = [
    ['tasks', { id: 't', text: 'x', person_id: 'a', relationship_id: 'r', created_at: time, updated_at: time }],
    ['participants', { ...participant, person_id: null }],
    ['participants', { ...participant, participant_id: null }],
    ['participants', { ...participant, name: 'Berta' }],
    ['participants', { ...participant, fact: 'event' }],
    ['participants', { ...participant, detail_id: 'e' }],
    ['media_links', { ...link, person_id: null }],
    ['media_links', { ...link, source_id: 's' }],
    ['media_links', { ...link, region_x: 0.1 }],
    ['media_links', { ...link, region_x: 0.1, region_y: 0.1, region_width: 0, region_height: 0.2 }],
    ['media_links', { ...link, region_x: 1.1, region_y: 0.1, region_width: 0.1, region_height: 0.2 }],
    ['place_details', { ...place, latitude: 48 }],
    ['place_details', { ...place, latitude: 91, longitude: 0 }],
    ['portraits', { ...portrait, region_size: 0 }],
    ['portraits', { ...portrait, image: null }]
  ]
  const right: Array<[string, Record<string, unknown>]> = [
    ['tasks', { id: 't', text: 'x', created_at: time, updated_at: time }],
    ['participants', participant], ['media_links', link],
    ['media_links', { ...link, id: 'l2', person_id: null, source_id: 's' }],
    ['place_details', { ...place, latitude: 48.4, longitude: -9.9 }], ['portraits', portrait]
  ]
  const open = (): Device => {
    const device = keep(openDatabase(':memory:'))
    for (const id of ['a', 'b']) createPerson(device, { id, firstName: id, lastName: 'Test' })
    insert(device, 'media', { id: 'm', title: 'Bild', file: 'x.jpg', created_at: time, updated_at: time })
    insert(device, 'sources', { id: 's', title: 'Buch', created_at: time, updated_at: time })
    return device
  }

  it.each(wrong)('lehnen einen falschen Eintrag in %s ab: %j', (table, row) => {
    expect(() => insert(open(), table, row)).toThrow(/CHECK constraint|NOT NULL constraint/)
  })

  it('lassen richtige Einträge zu', () => {
    const device = open()
    for (const [table, row] of right) insert(device, table, row)
    expect(device.pragma('foreign_key_check')).toEqual([])
  })
})

describe('Nachtrag', () => {
  it('ergibt auf zwei Geräten eine Zeile ohne Widerspruch', () => {
    const opened = devices()
    opened.forEach((device) => archive(device))
    exchange(opened)
    same(opened)
    expect(listConflicts(opened[0])).toEqual([])
    expect(opened[0].prepare('SELECT count(*) FROM repositories').pluck().get()).toBe(1)
    expect(exportPackages(opened[0]).at(-1)).toMatchObject({ backfill: true })
  })

  it.each(['Bearbeitung', 'Löschung'])('weicht einer %s, gleich in welcher Reihenfolge', (kind) => {
    for (const late of [false, true]) {
      const opened = devices()
      const [first, second] = opened
      archive(first)
      if (!late) archive(second)
      first.prepare(kind === 'Löschung' ? 'UPDATE repositories SET deleted_at = ?, updated_at = ?'
        : "UPDATE repositories SET name = 'Neu', notes = ?, updated_at = ?").run('2026-02-01', '2026-02-01')
      exportPackages(first)
      if (late) archive(second)
      exchange(opened)
      same(opened)
      expect(listConflicts(second)).toEqual([])
      expect(nameOf(second)).toEqual(kind === 'Löschung' ? { name: 'Stadtarchiv', deleted_at: '2026-02-01' } : { name: 'Neu', deleted_at: null })
      // Auch ein weiterer Nachtrag ändert daran nichts und erzeugt kein Paket.
      const count = exportPackages(second).length
      archive(second)
      expect(exportPackages(second)).toHaveLength(count)
    }
  })

  it('stellt eine bewusst geleerte Angabe nicht wieder her', () => {
    const opened = devices()
    const source = saveSource(opened[0], { id: '', title: 'Buch' })
    const fill = (device: Device): void => captureBackfill(device, () => {
      insert(device, 'repositories', { id: 'r', import_key: 'k', name: 'Archiv', updated_at: time })
      device.prepare("UPDATE sources SET repository_id = 'r' WHERE id = ?").run(source.id)
    })
    exchange(opened)
    fill(opened[0])
    exchange(opened)
    opened[1].prepare('UPDATE sources SET repository_id = NULL').run()
    exchange(opened)
    captureBackfill(opened[0], () => { opened[0].prepare("UPDATE sources SET repository_id = 'r'").run() })
    exchange(opened)
    same(opened)
    expect(opened[0].prepare('SELECT repository_id FROM sources').pluck().get()).toBeNull()
  })

  it('hält eigene Änderungen vorher als gewöhnliches Paket fest', () => {
    const [device] = devices(1)
    updatePerson(device, { ...listPeople(device)[0], notes: 'Kurz vorher' })
    archive(device)
    const [edit, backfill] = exportPackages(device).slice(-2)
    expect(edit.backfill).toBeUndefined()
    expect(edit.records.map(({ table }) => table)).toEqual(['people'])
    expect(backfill.backfill).toBe(true)
    expect(backfill.records.map(({ table }) => table)).toEqual(['repositories'])
  })

  it('behält sein Kennzeichen im Gesamtstand', () => {
    const opened = devices()
    archive(opened[0])
    exportPackages(opened[0])
    const stand = JSON.parse(JSON.stringify(createStand(opened[0]))) as SyncStand
    expect(stand.packages.map(({ backfill }) => backfill)).toEqual([undefined, true])
    const joined = keep(openDatabase(':memory:'))
    replaceTree(joined, stand.tree, 'neu', [], stand)
    archive(opened[1])
    opened[1].prepare("UPDATE repositories SET name = 'Neu'").run()
    exchange([opened[0], opened[1], joined])
    same([opened[0], opened[1], joined])
    expect(nameOf(joined)).toEqual({ name: 'Neu', deleted_at: null })
  })

  it('läuft ohne eingerichteten Abgleich einfach durch', () => {
    const device = keep(openDatabase(':memory:'))
    archive(device)
    expect(nameOf(device)).toEqual({ name: 'Stadtarchiv', deleted_at: null })
    expect(device.prepare('SELECT count(*) FROM sync_packages').pluck().get()).toBe(0)
  })
})

describe('Porträts im Abgleich', () => {
  const add = async (device: Device, id: string, text: string, person = 'a'): Promise<void> => {
    const { createHash } = await import('node:crypto')
    const image = Buffer.from(text)
    insert(device, 'portraits', {
      id, person_id: person, media_id: 'm', region_x: 0.1, region_y: 0.2, region_size: 0.5,
      sha256: createHash('sha256').update(image).digest('hex'), image, created_at: time
    })
  }
  const shown = (device: Device): unknown[] =>
    device.prepare('SELECT image FROM portraits WHERE deleted_at IS NULL').all().map((row) => String((row as { image: Buffer }).image))
  const start = (): Device[] => devices(2, (device) => {
    for (const id of ['a', 'b']) createPerson(device, { id, firstName: id, lastName: 'Test' })
    insert(device, 'media', { id: 'm', title: 'Bild', file: 'x.jpg', created_at: time, updated_at: time })
  })

  it('übertragen ihr Bild einmal und überstehen Ersetzen, Löschen, Gesamtstand und Beitritt', async () => {
    const opened = start()
    const [first, second] = opened
    await add(first, 'p1', 'erstes')
    exchange(opened)
    expect(shown(second)).toEqual(['erstes'])
    expect(first.prepare('SELECT content FROM sync_packages ORDER BY seq DESC LIMIT 1').pluck().get()).not.toContain(
      Buffer.from('erstes').toString('base64'))

    first.prepare("UPDATE portraits SET deleted_at = '2026-02-01' WHERE id = 'p1'").run()
    await add(first, 'p2', 'zweites')
    exchange(opened)
    expect(shown(second)).toEqual(['zweites'])
    first.prepare("UPDATE portraits SET deleted_at = '2026-03-01' WHERE id = 'p2'").run()
    exchange(opened)
    same(opened)
    expect(shown(second)).toEqual([])

    const all = exportPackages(first)
    expect(all.map(({ seq }) => readOwnPackage(first, 'geraet-0', seq))).toEqual(all)
    const newcomer = keep(openNewcomer(first, 'neu'))
    mergePackages(newcomer, allPackages(opened))
    const joined = keep(openDatabase(':memory:'))
    const stand = JSON.parse(JSON.stringify(createStand(second))) as SyncStand
    replaceTree(joined, stand.tree, 'neu-2', [], stand)
    same([first, second, newcomer, joined])
  })

  it('lehnen ein verändertes Bild ab', async () => {
    const [first, second] = start()
    await add(first, 'p1', 'erstes')
    const packages = allPackages([first])
    packages.at(-1)!.records[0].content = Buffer.from('anderes').toString('base64')
    expect(() => mergePackages(second, packages)).toThrow('beschädigt')
  })

  it('gelten je Person nur einmal: das spätere, ohne Rückfrage', async () => {
    const opened = start()
    await add(opened[0], 'p1', 'erstes')
    exportPackages(opened[0])
    await add(opened[1], 'p2', 'zweites')
    updatePerson(opened[1], { ...listPeople(opened[1])[0], notes: 'x' })
    exchange(opened)
    same(opened)
    expect(listConflicts(opened[0])).toEqual([])
    expect(shown(opened[0])).toEqual(['zweites'])
    // Wer das sichtbare löscht, will nicht das abgelöste zurück.
    opened[0].prepare("UPDATE portraits SET deleted_at = '2026-03-01' WHERE deleted_at IS NULL").run()
    exchange(opened)
    same(opened)
    expect(shown(opened[1])).toEqual([])
  })
})

describe('Neue Tabellen im Abgleich', () => {
  const task = { id: 't', text: 'Suchen', person_id: 'a', created_at: time, updated_at: time }

  it('nehmen eine zweimal abgehakte Aufgabe ohne Rückfrage', () => {
    const opened = devices()
    insert(opened[0], 'tasks', task)
    exchange(opened)
    opened[0].prepare("UPDATE tasks SET done_at = '2026-02-01', updated_at = '2026-02-01'").run()
    opened[1].prepare("UPDATE tasks SET done_at = '2026-02-02', updated_at = '2026-02-02'").run()
    exchange(opened)
    same(opened)
    expect(listConflicts(opened[0])).toEqual([])
  })

  it('beschreiben neue Widersprüche auf Deutsch', () => {
    const opened = devices()
    const [first, second] = opened
    insert(first, 'tasks', task)
    insert(first, 'repositories', { id: 'r', name: 'Archiv', updated_at: time })
    insert(first, 'repositories', { id: 'r2', name: 'Zweites', updated_at: time })
    insert(first, 'sources', { id: 's', title: 'Buch', created_at: time, updated_at: time })
    insert(first, 'place_details', { id: 'o', name: 'Ulm', updated_at: time })
    insert(first, 'participants', {
      id: 'p', person_id: 'a', fact: 'birth', participant_id: 'b', role: 'witness', created_at: time, updated_at: time
    })
    insert(first, 'media', { id: 'm', title: 'Bild', file: 'x.jpg', created_at: time, updated_at: time })
    insert(first, 'media_links', { id: 'l', media_id: 'm', person_id: 'a', created_at: time })
    exchange(opened)
    const edit = (device: Device, odd: boolean): void => {
      const pick = <T>(left: T, right: T): T => odd ? left : right
      device.prepare('UPDATE tasks SET text = ?, person_id = ?').run(pick('Eins', 'Zwei'), pick('b', null))
      device.prepare("UPDATE repositories SET name = ?, address = ?, notes = ? WHERE id = 'r'")
        .run(pick('Eins', 'Zwei'), pick('Weg 1', 'Weg 2'), pick('x', 'y'))
      device.prepare('UPDATE sources SET repository_id = ?, call_number = ?').run(pick('r', 'r2'), pick('1', '2'))
      device.prepare('UPDATE place_details SET parent = ?, latitude = ?, longitude = 9.5, other_names = ?')
        .run(pick('Baden', 'Bayern'), pick(48, 49), JSON.stringify([{ name: pick('Olm', 'Ulmen'), period: 'bis 1800' }]))
      device.prepare('UPDATE participants SET role = ?, role_text = ?').run(pick('godparent', 'other'), pick(null, 'Hebamme'))
      device.prepare('UPDATE media_links SET fact = ?, region_x = ?, region_y = 0.1, region_width = 0.2, region_height = 0.2')
        .run(pick('birth', 'death'), pick(0.1, 0.2))
    }
    edit(first, true)
    edit(second, false)
    exchange(opened)
    same(opened)
    const open = describeConflicts(first, listConflicts(first), (device) => device)
    const texts = open.map(({ title, choices }) => ({ title, lines: choices.map(({ lines }) => lines) }))
    expect(texts).toMatchSnapshot()
    expect(JSON.stringify(texts)).not.toMatch(/_|"(?:other|godparent|witness)"/)
  })

  it('verbergen einen Widerspruch nicht, weil das Archiv gelöscht ist', () => {
    const opened = devices()
    insert(opened[0], 'repositories', { id: 'r', name: 'Archiv', updated_at: time })
    insert(opened[0], 'sources', { id: 's', title: 'Buch', repository_id: 'r', created_at: time, updated_at: time })
    exchange(opened)
    opened[0].prepare("UPDATE repositories SET deleted_at = '2026-02-01', updated_at = '2026-02-01'").run()
    exchange(opened)
    opened[0].prepare("UPDATE sources SET title = 'Eins'").run()
    opened[1].prepare("UPDATE sources SET title = 'Zwei'").run()
    exchange(opened)
    expect(listConflicts(opened[1])).toMatchObject([{ kind: 'value', table: 'sources', group: 'source' }])
  })

  it('bringen Beteiligte mit ihrem Ereignis zurück', () => {
    const opened = devices(2, (device) => {
      createPerson(device, { id: 'a', firstName: 'A', lastName: 'Test', events: [{ id: 'e', type: 'BAPM' }] })
      insert(device, 'participants', {
        id: 'p', person_id: 'a', fact: 'event', detail_id: 'e', name: 'Berta', role: 'godparent', created_at: time, updated_at: time
      })
    })
    for (const table of ['events', 'participants']) {
      opened[0].prepare(`UPDATE ${table} SET deleted_at = '2026-02-01', updated_at = '2026-02-01'`).run()
    }
    opened[1].prepare("UPDATE events SET place = 'Ulm', updated_at = '2026-02-02'").run()
    exchange(opened)
    same(opened)
    expect(listConflicts(opened[0])).toEqual([{ kind: 'deleted', table: 'events', id: 'e' }])
    expect(opened[0].prepare('SELECT deleted_at FROM participants').pluck().get()).toBeNull()
  })

  it.each<[string, SyncTableName, string, unknown[]]>([
    ['zwei Besitzer', 'tasks', 'owner', ['a', 'b']],
    ['Person und Name', 'participants', 'participant', ['birth', null, 'b', 'Berta', 'witness', null, null]],
    ['unbekannte Rolle', 'participants', 'participant', ['birth', null, 'b', null, 'boss', null, null]],
    ['ein halber Ausschnitt', 'media_links', 'region', [0.1, null, 0.2, 0.2]],
    ['ein Ausschnitt außerhalb', 'media_links', 'region', [0.1, 0.1, 1.2, 0.2]],
    ['zu genaue Koordinaten', 'place_details', 'coordinates', [48.12345678, 9]],
    ['Koordinaten als Text', 'place_details', 'coordinates', ['48', '9']],
    ['unbrauchbare frühere Namen', 'place_details', 'names', ['{"name":1}']]
  ])('lehnen im Paket ab: %s', (_name, table, group, value) => {
    const opened = devices()
    insert(opened[0], 'tasks', task)
    insert(opened[0], 'participants', {
      id: 'p', person_id: 'a', fact: 'birth', participant_id: 'b', role: 'witness', created_at: time, updated_at: time
    })
    insert(opened[0], 'media', { id: 'm', title: 'Bild', file: 'x.jpg', created_at: time, updated_at: time })
    insert(opened[0], 'media_links', { id: 'l', media_id: 'm', person_id: 'a', created_at: time })
    insert(opened[0], 'place_details', { id: 'o', name: 'Ulm', updated_at: time })
    const packages = allPackages([opened[0]])
    packages.at(-1)!.records.find((record) => record.table === table)!.changes[group] = { value: value as never, replaces: [] }
    expect(() => mergePackages(opened[1], packages)).toThrow('beschädigt oder hat einen unbekannten Aufbau')
  })

  it('stehen alle im Abgleich', () => {
    expect(syncTableNames).toEqual([
      'people', 'person_names', 'relationships', 'events', 'participants', 'repositories', 'sources', 'citations', 'media',
      'media_links', 'portraits', 'place_details', 'tasks', 'gedcom_import_sources'
    ])
  })
})
