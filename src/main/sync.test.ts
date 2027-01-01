import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { columnsOf, contentColumns, syncTableNames } from '../shared/sync-fields'
import type { SyncConflict } from '../shared/sync-merge'
import type { SyncPackage } from '../shared/sync-package'
import { openDatabase } from './database'
import { restoreRecord } from './deleted-records'
import { linkMedia, listMedia, saveMedia } from './media-db'
import {
  addRelationship, createPerson, importGedcomRecords, listDeletedPeople, listPeople, listRelationships, removeRelationship,
  restorePerson, softDeletePerson, updatePerson, updateRelationship
} from './people-db'
import { currentSchemaVersion } from './schema'
import { deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'
import { exportPackages, listConflicts, mergePackages, resolveDeletion, resolveValue, startSync } from './sync-db'
import { describeConflicts } from './sync-conflicts'
import { allPackages, exchange, expectValid, openDevices, openNewcomer, snapshot, type Device } from './sync-test-devices'

let devices: Device[]
let first: Device
let second: Device

beforeEach(() => {
  let now = Date.UTC(2026, 0, 1)
  vi.spyOn(Date.prototype, 'toISOString').mockImplementation(() => {
    now += 1000
    return new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'UTC' })
      .format(now).replace(' ', 'T') + '.000Z'
  })
  devices = openDevices(2, (device) => {
    for (const id of ['a', 'b', 'c']) createPerson(device, { id, firstName: id.toUpperCase(), lastName: 'Test' })
  });
  [first, second] = devices
})

afterEach(() => {
  vi.restoreAllMocks()
  for (const device of devices) device.close()
})

const person = (device: Device, id: string) => listPeople(device).find((entry) => entry.id === id)!
const change = (device: Device, id: string, values: object) => updatePerson(device, { ...person(device, id), ...values })
const parent = (from: string, to: string) =>
  ({ id: '', type: 'parent_child' as const, fromPersonId: from, toPersonId: to, status: 'unknown' as const })
const couple = (from: string, to: string) => ({ ...parent(from, to), type: 'partner' as const })

function sync(): SyncConflict[] {
  exchange(devices)
  expect(snapshot(second)).toEqual(snapshot(first))
  expectValid(first)
  return listConflicts(first)
}

describe('Zusammenführen ohne Rückfrage', () => {
  it('übernimmt verschiedene Angaben derselben Person', () => {
    change(first, 'a', { birthPlace: 'Ulm' })
    change(second, 'a', { notes: 'Notiz', death: { place: 'Bonn' } })
    expect(sync()).toEqual([])
    expect(person(first, 'a')).toMatchObject({ birthPlace: 'Ulm', notes: 'Notiz', death: { place: 'Bonn' } })
  })

  it('nimmt dieselbe Änderung einmal und eine leere Speicherung gar nicht', () => {
    change(first, 'a', { birthPlace: 'Ulm' })
    change(second, 'a', { birthPlace: 'Ulm' })
    expect(sync()).toEqual([])
    const before = exportPackages(first).length
    change(first, 'a', {})
    expect(exportPackages(first)).toHaveLength(before)
  })

  it('lässt auf beiden Geräten Gelöschtes gelöscht und wiederherstellbar', () => {
    softDeletePerson(first, 'a')
    softDeletePerson(second, 'a')
    expect(sync()).toEqual([])
    expect(listDeletedPeople(second)).toHaveLength(1)
    restorePerson(second, 'a')
    expect(sync()).toEqual([])
    expect(person(first, 'a').firstName).toBe('A')
  })

  it('macht aus derselben Beziehung eine und behält Ereignisse, Belege und Bilder beider', () => {
    const source = saveSource(first, { id: '', title: 'Buch' })
    const media = saveMedia(first, { id: '', title: 'Bild', file: 'a.jpg' })
    sync()
    const left = addRelationship(first, { ...couple('a', 'b'), events: [{ id: 'e1', type: 'ENGA' }] })
    const right = addRelationship(second, {
      ...couple('b', 'a'), marriage: { place: 'Ulm' }, events: [{ id: 'e2', type: 'ENGA' }]
    })
    for (const [device, id] of [[first, left.id], [second, right.id]] as const) {
      saveCitation(device, { id: '', sourceId: source.id, relationshipId: id, fact: 'general' })
      linkMedia(device, { mediaId: media.id, relationshipId: id })
    }
    expect(sync()).toEqual([])
    const [relationship, ...others] = listRelationships(first)
    expect(others).toEqual([])
    expect(relationship).toMatchObject({ marriage: { place: 'Ulm' }, events: [{ id: 'e1' }, { id: 'e2' }] })
    expect(listSourceRecords(first).citations.map((entry) => entry.relationshipId)).toEqual([relationship.id, relationship.id])
    expect(listMedia(first).links).toHaveLength(1)

    // Ändern und Löschen wirkt auf beide zusammengeführten Zeilen.
    updateRelationship(second, { ...relationship, marriage: undefined })
    expect(sync()).toEqual([])
    expect(listRelationships(first)[0].marriage).toBeUndefined()
    removeRelationship(first, relationship.id)
    expect(sync()).toEqual([])
    expect(listRelationships(second)).toEqual([])
  })

  it('behält einen Hauptnamen, wenn beide Geräte einer Person ohne einen angelegt haben', () => {
    const own = openDevices(2, (device) => {
      createPerson(device, { id: 'alt', firstName: 'Alt', lastName: 'Test' })
      device.exec('DELETE FROM person_names')
    })
    change(own[0], 'alt', { firstName: 'Anna' })
    change(own[1], 'alt', { firstName: 'Anne' })
    exchange(own)
    expect(snapshot(own[1])).toEqual(snapshot(own[0]))
    expectValid(own[0])
    expect(listPeople(own[0])[0].names).toHaveLength(1)
    for (const device of own) device.close()
  })

  it('überträgt einen Import als Einheit mit Originaldatei', () => {
    const bytes = Buffer.from([0x30, 0xff, 0x00, 0xc3, 0xa4])
    importGedcomRecords(first, [{ id: 'x', firstName: 'X', lastName: 'Test' }], [],
      { fileName: 'x.ged', version: '7.0', bytes, mapping: [{ sourceId: '@I1@', personId: 'x' }] })
    expect(sync()).toEqual([])
    expect(second.prepare('SELECT original_content FROM gedcom_import_sources').pluck().get()).toEqual(bytes)
  })
})

describe('Widersprüche', () => {
  it('fragt bei verschiedenen Fassungen und lässt gewöhnliches Weiterarbeiten zu', () => {
    change(first, 'a', { birthPlace: 'Ulm' })
    change(second, 'a', { birthPlace: 'Bonn' })
    const [conflict, ...others] = sync()
    expect(others).toEqual([])
    expect(conflict).toMatchObject({ kind: 'value', table: 'people', id: 'a', group: 'birth' })

    change(first, 'a', { birthPlace: 'Kiel' })
    const [open] = sync()
    if (open.kind !== 'value') throw new Error('Widerspruch erwartet')
    expect(person(second, 'a').birthPlace).toBe('Kiel')
    expect(open.versions).toHaveLength(2)
    expect(() => resolveValue(first, 'people', 'a', 'birth', [null, 'Rom', null, null])).toThrow('nicht zur Auswahl')
    resolveValue(second, 'people', 'a', 'birth', open.versions[1].value)
    expect(sync()).toEqual([])
    expect(['Ulm', 'Bonn']).toContain(person(first, 'a').birthPlace)
    expect(() => resolveValue(first, 'people', 'a', 'birth', open.versions[1].value)).toThrow('nicht mehr')
  })

  it('meldet verschiedene Namen einmal und erlaubt zusammengesetzte Notizen', () => {
    change(first, 'a', { firstName: 'Anna', notes: 'Eins' })
    change(second, 'a', { firstName: 'Anne', notes: 'Zwei' })
    const conflicts = sync()
    expect(conflicts.map(({ table }) => table)).toEqual(['people', 'person_names'])
    resolveValue(first, 'people', 'a', 'notes', ['Eins\n\nZwei'])
    const names = conflicts[1]
    if (names.kind !== 'value') throw new Error('Widerspruch erwartet')
    resolveValue(first, names.table, names.id, names.group, names.versions[1].value)
    expect(sync()).toEqual([])
    expect(person(second, 'a')).toMatchObject({ firstName: names.versions[1].value[0], notes: 'Eins\n\nZwei' })
  })

  it('sind neu, wenn zwei Geräte verschieden entscheiden', () => {
    change(first, 'a', { birthPlace: 'Ulm' })
    change(second, 'a', { birthPlace: 'Bonn' })
    const [conflict] = sync()
    if (conflict.kind !== 'value') throw new Error('Widerspruch erwartet')
    resolveValue(first, 'people', 'a', 'birth', conflict.versions[0].value)
    resolveValue(second, 'people', 'a', 'birth', conflict.versions[1].value)
    expect(sync()).toHaveLength(1)
  })

  it('behält eine gelöschte Person, die woanders geändert wurde, auch bei weiterer Arbeit', () => {
    softDeletePerson(first, 'a')
    change(second, 'a', { birthPlace: 'Ulm' })
    const expected = [{ kind: 'deleted', table: 'people', id: 'a' }]
    expect(sync()).toEqual(expected)
    change(first, 'a', { birthPlace: 'Bonn' })
    expect(sync()).toEqual(expected)
    resolveDeletion(first, 'people', 'a', true)
    expect(sync()).toEqual([])
    expect(person(second, 'a')).toMatchObject({ firstName: 'A', birthPlace: 'Bonn' })
  })

  it('löscht sie nach Entscheidung und kann sie danach vollständig wiederherstellen', () => {
    softDeletePerson(first, 'a')
    addRelationship(second, parent('a', 'b'))
    expect(sync()).toEqual([{ kind: 'deleted', table: 'people', id: 'a' }])
    expect(listRelationships(first)).toHaveLength(1)
    resolveDeletion(second, 'people', 'a', false)
    expect(sync()).toEqual([])
    expect(listDeletedPeople(first)).toHaveLength(1)
    restorePerson(first, 'a')
    expect(sync()).toEqual([])
    expect(listRelationships(second)).toHaveLength(1)
  })

  it('behält eine gelöschte Quelle mit ihren Belegen, wenn woanders einer hinzukam', () => {
    const { id: sourceId } = saveSource(first, { id: '', title: 'Buch' })
    saveCitation(first, { id: '', sourceId, personId: 'a', fact: 'general' })
    sync()
    deleteSource(first, sourceId)
    saveCitation(second, { id: '', sourceId, personId: 'b', fact: 'general' })
    expect(sync()).toEqual([{ kind: 'deleted', table: 'sources', id: sourceId }])
    expect(listSourceRecords(first).citations).toHaveLength(2)
    resolveDeletion(first, 'sources', sourceId, false)
    expect(sync()).toEqual([])
    expect(listSourceRecords(second).sources).toEqual([])
    restoreRecord(second, 'source', sourceId)
    sync()
    expect(listSourceRecords(first).citations).toHaveLength(2)
  })

  it('stellt eine von zwei Beziehungen zurück, die zusammen einen Kreis ergeben', () => {
    addRelationship(first, parent('a', 'b'))
    addRelationship(second, parent('b', 'a'))
    const [conflict, ...others] = sync()
    expect(others).toEqual([])
    expect(conflict).toMatchObject({ kind: 'cycle' })
    const [kept] = listRelationships(first)
    // Wird die geltende entfernt, tritt die zurückgestellte an ihre Stelle.
    removeRelationship(first, kept.id)
    expect(sync()).toEqual([])
    expect(listRelationships(second).map(({ id }) => id)).toEqual([conflict.id])
  })

  it('verwirft die zurückgestellte Beziehung auf Wunsch', () => {
    addRelationship(first, parent('a', 'b'))
    addRelationship(second, parent('b', 'a'))
    const [conflict] = sync()
    expect(() => resolveDeletion(first, 'relationships', conflict.id, true)).toThrow('nicht mehr')
    resolveDeletion(first, 'relationships', conflict.id, false)
    expect(sync()).toEqual([])
    expect(listRelationships(second)).toHaveLength(1)
  })

  it('lässt eine Partnerschaft bestehen, wenn gleichzeitig ihre Art geändert und die Heirat ergänzt wurde', () => {
    const { id } = addRelationship(first, couple('a', 'b'))
    sync()
    updateRelationship(first, { ...listRelationships(first)[0], type: 'parent_child' })
    updateRelationship(second, { ...listRelationships(second)[0], marriage: { place: 'Ulm' } })
    expect(sync()).toEqual([{ kind: 'partner', table: 'relationships', id }])
    resolveValue(first, 'relationships', id, 'kind', ['partner', 'a', 'b'])
    expect(sync()).toEqual([])
    expect(listRelationships(second)[0]).toMatchObject({ type: 'partner', marriage: { place: 'Ulm' } })
  })
})

it('erlaubt jede Fassung der Art, auch wenn zugleich Partnerangaben hinzukamen', () => {
  const third = openNewcomer(first, 'geraet-2')
  devices.push(third)
  const { id } = addRelationship(first, couple('a', 'b'))
  sync()
  updateRelationship(first, { ...listRelationships(first)[0], type: 'parent_child' })
  updateRelationship(third, { ...listRelationships(third)[0], type: 'foster_parent_child' })
  updateRelationship(second, { ...listRelationships(second)[0], marriage: { place: 'Ulm' } })
  expect(sync().map(({ kind }) => kind)).toEqual(['partner', 'value'])
  resolveValue(first, 'relationships', id, 'kind', ['parent_child', 'a', 'b'])
  expect(sync()).toEqual([{ kind: 'partner', table: 'relationships', id }])
})

describe('Vollständigkeit', () => {
  const internal = ['metadata', 'sync_state', 'sync_packages', 'sync_versions']

  it('kennt jede Tabelle und jede Spalte der Datenbank', () => {
    const tables = (first.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck().all() as string[])
    expect(tables.sort()).toEqual([...syncTableNames, 'gedcom_person_mappings', ...internal].sort())
    for (const table of syncTableNames) {
      const columns = first.prepare('SELECT name FROM pragma_table_info(?)').pluck().all(table) as string[]
      const known = table === 'gedcom_import_sources'
        ? ['id', 'file_name', 'version', 'imported_at', 'original_content'] : ['id', ...columnsOf(table), contentColumns[table] ?? []].flat()
      expect(columns.sort(), table).toEqual(known.sort())
    }
  })

  it('bemerkt und überträgt eine Änderung in jeder Spalte', () => {
    const { id: sourceId } = saveSource(first, { id: '', title: 'Buch' })
    saveSource(first, { id: '', title: 'Heft' })
    addRelationship(first, { ...couple('a', 'b'), events: [{ id: 'e', type: 'ENGA' }] })
    saveCitation(first, { id: '', sourceId, personId: 'a', fact: 'general' })
    const media = saveMedia(first, { id: '', title: 'Bild', file: 'a.jpg' })
    linkMedia(first, { mediaId: media.id, personId: 'a' })
    change(first, 'a', { names: [{ id: 'n', firstName: 'Weitere', lastName: 'Test' }] })
    sync()
    const fixed = ['created_at', 'updated_at', 'person_id', 'relationship_id', 'media_id', 'is_primary']
    const time = '2026-01-01'
    first.exec(`
      INSERT INTO participants (id, person_id, fact, name, role, created_at, updated_at)
        VALUES ('p', 'a', 'birth', 'Berta', 'witness', '${time}', '${time}');
      INSERT INTO repositories (id, name, updated_at) VALUES ('r', 'Archiv', '${time}');
      INSERT INTO place_details (id, name, latitude, longitude, updated_at) VALUES ('o', 'Ulm', 1, 2, '${time}');
      INSERT INTO tasks (id, text, created_at, updated_at) VALUES ('t', 'Suchen', '${time}', '${time}');
      UPDATE media_links SET region_x = 0.1, region_y = 0.1, region_width = 0.1, region_height = 0.1;
    `)
    // Diese Spalten gelten nur gemeinsam; ihre Gruppen prüft schema-12.test.ts.
    const together = ['participants.detail_id', 'participants.participant_id', 'media_links.source_id', 'media_links.detail_id',
      'media_links.citation_id', 'tasks.person_id', 'tasks.relationship_id', 'repositories.import_key', 'place_details.name']
    const own: Record<string, unknown> = {
      'participants.fact': 'death', 'participants.role': 'godparent', 'media_links.fact': 'birth', 'sources.repository_id': 'r',
      'place_details.latitude': 48.5, 'place_details.longitude': 9.5, 'place_details.other_names': '[{"name":"Olm"}]'
    }
    const special: Record<string, unknown> = {
      region_x: 0.5, region_y: 0.5, region_width: 0.5, region_height: 0.5,
      private: 1, deceased: 1, married: 1, divorced: 1, quality: 2, status: 'ended', deleted_at: '2026-01-02',
      from_person_id: 'c', first_name: undefined, last_name: undefined
    }
    for (const table of syncTableNames.filter((name) => !contentColumns[name])) {
      for (const column of columnsOf(table).filter((name) => table === 'tasks' || !fixed.includes(name))) {
        const path = `${table}.${column}`
        if (together.includes(path) || column === 'created_at' || column === 'updated_at') continue
        const last = table === 'relationships' && column === 'relationship_type'
        const value = last ? 'partner' : column === 'to_person_id' ? 'b' : path === 'citations.source_id'
          ? listSourceRecords(first).sources.find(({ id }) => id !== sourceId)!.id
          : Object.hasOwn(own, path) ? own[path] : Object.hasOwn(special, column) ? special[column] : 'Neu'
        if (value === undefined) continue
        const id = first.prepare(`SELECT id FROM ${table} ORDER BY rowid DESC LIMIT 1`).pluck().get()
        const old = first.prepare(`SELECT ${column} FROM ${table} WHERE id = ?`).pluck().get(id)
        if (old === value) continue
        const before = exportPackages(first).length
        first.prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`).run(value, id)
        expect(exportPackages(first), `${table}.${column}`).toHaveLength(before + 1)
        exchange(devices)
        expect(second.prepare(`SELECT ${column} FROM ${table} WHERE id = ?`).pluck().get(id), `${table}.${column}`).toBe(value)
        if (column === 'deleted_at') {
          first.prepare(`UPDATE ${table} SET deleted_at = NULL WHERE id = ?`).run(id)
          exchange(devices)
        }
      }
    }
  })

  it('lehnt endgültig entfernte Zeilen und eine geänderte Zuordnung ab', () => {
    first.exec("UPDATE person_names SET person_id = 'b' WHERE person_id = 'a'")
    expect(() => exportPackages(first)).toThrow('Zuordnung')
    second.exec("DELETE FROM person_names WHERE person_id = 'a'")
    expect(() => exportPackages(second)).toThrow('fehlt')
  })

  it('macht beim Einrichten einen vorhandenen Bestand samt Gelöschtem zur Grundlage, ohne ihn zu ändern', () => {
    const device = openDatabase(':memory:')
    createPerson(device, { id: 'x', firstName: 'X', lastName: 'Test', events: [{ id: 'e', type: 'RESI' }] })
    createPerson(device, { id: 'y', firstName: 'Y', lastName: 'Test' })
    softDeletePerson(device, 'y')
    const read = () => ['people', 'person_names', 'events'].map((table) => device.prepare(`SELECT rowid, * FROM ${table}`).all())
    const before = read()
    startSync(device)
    expect(read()).toEqual(before)
    const newcomer = openNewcomer(device, 'neu')
    mergePackages(newcomer, allPackages([device]))
    expect(snapshot(newcomer)).toEqual(snapshot(device))
    device.close()
    newcomer.close()
  })
})

describe('Pakete', () => {
  const nextPackage = (): SyncPackage => {
    change(first, 'a', { birthPlace: 'Ulm' })
    return allPackages([first]).at(-1)!
  }

  it('warten, bis ihre Vorgänger da sind, und schaden doppelt nicht', () => {
    change(first, 'a', { birthPlace: 'Ulm' })
    exportPackages(first)
    change(first, 'a', { birthPlace: 'Bonn' })
    const [older, newer] = allPackages([first]).slice(-2)
    expect(mergePackages(second, [newer]).waiting).toBe(1)
    expect(person(second, 'a').birthPlace).toBeUndefined()
    expect(mergePackages(second, [newer, older, older]).waiting).toBe(0)
    expect(person(second, 'a').birthPlace).toBe('Bonn')
    expect(listConflicts(second)).toEqual([])
  })

  it.each<[string, string, (entry: SyncPackage) => void]>([
    ['neuere Programmversion', 'aktualisieren', (entry) => { entry.schema = currentSchemaVersion + 1 }],
    ['fremder Stammbaum', 'anderen Stammbaum', (entry) => { entry.tree = 'fremd' }],
    ['unbekanntes Format', 'beschädigt', (entry) => { (entry as { format: number }).format = 2 }],
    ['ungültige Gerätekennung', 'beschädigt', (entry) => { entry.device = '../x' }],
    ['unbekannte Tabelle', 'beschädigt', (entry) => { (entry.records[0] as { table: string }).table = 'metadata' }],
    ['unbekannte Angabe', 'beschädigt', (entry) => { entry.records[0].changes = { x: { value: [], replaces: [] } } }],
    ['falscher Wert', 'beschädigt', (entry) => { entry.records[0].changes.birth.value[0] = 5 }],
    ['fehlender Wert', 'beschädigt', (entry) => { entry.records[0].changes.birth.value.pop() }],
    ['falscher Verweis', 'beschädigt', (entry) => { entry.records[0].changes.birth.replaces = ['x'] }],
    ['doppelter Datensatz', 'beschädigt', (entry) => { entry.records.push(entry.records[0]) }],
    ['falsche Zählung', 'Zählung', (entry) => { entry.clock += 5 }],
    ['unbekannter Datensatz', 'passt nicht', (entry) => { entry.records[0].id = 'unbekannt' }],
    ['unvollständiger Datensatz', 'fehlt die Angabe', (entry) => {
      entry.records.push({ table: 'media', id: 'm', changedAt: '', changes: { origin: { value: ['x'], replaces: [] } } })
    }],
    ['unmöglicher Ersatz', 'nicht kennen', (entry) => { entry.records[0].changes.birth.replaces = ['geraet-1:9'] }]
  ])('werden abgelehnt: %s', (_name, message, damage) => {
    const entry = nextPackage()
    damage(entry)
    const before = snapshot(second)
    expect(() => mergePackages(second, [entry])).toThrow(message)
    expect(snapshot(second)).toEqual(before)
  })

  it('werden bei einem späteren Fehler vollständig zurückgenommen', () => {
    const good = nextPackage()
    createPerson(first, { id: 'neu', firstName: 'Neu', lastName: 'Test' })
    const bad = allPackages([first]).at(-1)!
    for (const { table, changes } of bad.records) if (table === 'person_names') changes.origin.value = ['fehlt']
    const before = snapshot(second)
    expect(() => mergePackages(second, [good, bad])).toThrow('FOREIGN KEY')
    expect(snapshot(second)).toEqual(before)
  })

  it('fallen auf, wenn die Originaldatei eines Imports verändert wurde', () => {
    importGedcomRecords(first, [], [], { fileName: 'x.ged', version: '7.0', bytes: Buffer.from('x'), mapping: [] })
    const entry = allPackages([first]).at(-1)!
    entry.records[0].content = Buffer.from('y').toString('base64')
    expect(() => mergePackages(second, [entry])).toThrow('Originaldatei')
  })

  it('verraten eine kopierte oder zurückgesetzte Datenbank', () => {
    const entry = nextPackage()
    mergePackages(second, [entry])
    entry.records[0].changes.birth.value[1] = 'Bonn'
    expect(() => mergePackages(second, [entry])).toThrow('dieselbe Kennung')
    expect(() => mergePackages(first, [{ ...entry, seq: entry.seq + 1, clock: entry.clock + 1 }])).toThrow('älter')
  })
})

describe('Einrichten', () => {
  it('geht nur einmal und bei weiteren Geräten nur ohne vorhandenen Stammbaum', () => {
    expect(() => startSync(first)).toThrow('bereits eingerichtet')
    const device = openDatabase(':memory:')
    expect(() => exportPackages(device)).toThrow('nicht eingerichtet')
    expect(() => startSync(device, undefined, 'a:b')).toThrow('Gerätekennung')
    createPerson(device, { id: 'x', firstName: 'X', lastName: 'Test' })
    expect(() => startSync(device, 'baum')).toThrow('bereits ein Stammbaum')
    device.close()
  })
})

describe('Ausschnitte auf Bildern', () => {
  const region = { x: 0.1, y: 0.1, width: 0.2, height: 0.2 }
  const marked = () => {
    const { id: mediaId } = saveMedia(first, { id: '', title: 'Bild', file: 'a.jpg' })
    linkMedia(first, { mediaId, personId: 'a' })
    sync()
    return mediaId
  }

  it('überträgt Setzen und Entfernen an einer schon abgeglichenen Zuordnung', () => {
    const mediaId = marked()
    linkMedia(first, { mediaId, personId: 'a', region })
    expect(sync()).toEqual([])
    expect(listMedia(second).links).toMatchObject([{ region }])
    linkMedia(second, { mediaId, personId: 'a', region: null })
    expect(sync()).toEqual([])
    expect(listMedia(first).links[0]).not.toHaveProperty('region')
  })

  it('fragt nach, wenn zwei Geräte verschieden markieren, und behält ein Rechteck', () => {
    const mediaId = marked()
    linkMedia(first, { mediaId, personId: 'a', region })
    linkMedia(second, { mediaId, personId: 'a', region: { ...region, x: 0.5 } })
    const conflicts = sync()
    expect(describeConflicts(first, conflicts, String)).toMatchObject([{ group: 'region', title: 'Bildausschnitt: Bild' }])
    expect(listMedia(first).links).toHaveLength(1)
    expect(listMedia(first).links[0].region).toBeDefined()
  })
})
