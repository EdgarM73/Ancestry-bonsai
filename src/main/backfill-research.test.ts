import type Database from 'better-sqlite3'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { prepareImport } from '../shared/gedcom-import'
import { parseMedia } from '../shared/gedcom-media'
import { parseSources } from '../shared/gedcom-sources'
import type { SyncPackage, SyncStand } from '../shared/sync-package'
import { backfillResearch } from './backfill-research'
import { openDatabase } from './database'
import { findKnownPeople } from './gedcom-dedup'
import { mergePeople, undoMerge } from './merge-people'
import { importGedcomRecords, listPeople, listRelationships } from './people-db'
import { savePlaceDetails } from './research-db'
import { migrations } from './schema'
import { createStand, exportPackages, listConflicts, mergePackages, readOwnPackage, replaceTree, startSync } from './sync-db'
import { allPackages, exchange, expectValid, snapshot } from './sync-test-devices'

const cleanUp: Array<() => void> = []
afterEach(() => { for (const close of cleanUp.splice(0).reverse()) close() })

function open(path = ':memory:', schema = 12): Database.Database {
  const database = openDatabase(path, migrations.filter(({ version }) => version <= schema))
  cleanUp.push(() => database.close())
  return database
}

/** Kopie einer Prüfdatei von 2.9.0. */
function copyOf(name: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'ancestry-nachtrag-'))
  cleanUp.push(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'baum.sqlite')
  copyFileSync(`test/datenbank/${name}-2.9.0.sqlite`, path)
  return path
}

function load(database: Database.Database, text: string, choices: Record<string, string> = {}): void {
  const { people, relationships, mapping } = prepareImport('test.ged', text, false, choices, {
    people: listPeople(database), relationships: listRelationships(database),
    findKnown: (incoming) => findKnownPeople(database, incoming)
  })
  importGedcomRecords(database, people, relationships, {
    fileName: 'test.ged', version: '7.0', bytes: Buffer.from(text), mapping,
    sources: parseSources(text, true), media: parseMedia(text)
  })
}

const read = (name: string): string => readFileSync(`test/datenbank/${name}.ged`, 'utf8')
const ged = (body: string): string => `0 HEAD\n1 GEDC\n2 VERS 7.0\n${body}\n0 TRLR\n`

/** Alle neuen Angaben mit Namen statt Kennungen, damit sich zwei Datenbanken vergleichen lassen. */
function research(database: Database.Database): Record<string, unknown[]> {
  const rows = (sql: string): unknown[] => database.prepare(sql).raw().all().map((row) => (row as unknown[]).join(' | ')).sort()
  return {
    participants: rows(`
      SELECT coalesce(owner.first_name, first.first_name || '+' || second.first_name), entry.fact, event.type,
        coalesce(person.first_name, entry.name), entry.role, entry.role_text, entry.notes
      FROM participants AS entry LEFT JOIN people AS owner ON owner.id = entry.person_id
      LEFT JOIN relationships AS pair ON pair.id = entry.relationship_id
      LEFT JOIN people AS first ON first.id = pair.from_person_id LEFT JOIN people AS second ON second.id = pair.to_person_id
      LEFT JOIN events AS event ON event.id = entry.detail_id LEFT JOIN people AS person ON person.id = entry.participant_id
      WHERE entry.deleted_at IS NULL AND coalesce(owner.deleted_at, pair.deleted_at, first.deleted_at, second.deleted_at) IS NULL
    `),
    archives: rows(`
      SELECT source.title, place.name, place.address, place.url, place.notes, source.call_number
      FROM sources AS source LEFT JOIN repositories AS place ON place.id = source.repository_id
    `),
    places: rows('SELECT name, latitude, longitude FROM place_details'),
    repositories: rows('SELECT name FROM repositories')
  }
}

const expected = {
  archives: [
    'Adressbuch | Landesarchiv |  |  |  | ',
    'Chronik | Stadtarchiv Ulm | Weinhof 12\n89073 Ulm | https://archiv.example.org | Nur nach Anmeldung | C 5',
    'Taufbuch Ulm | Stadtarchiv Ulm | Weinhof 12\n89073 Ulm | https://archiv.example.org | Nur nach Anmeldung | KB 12'
  ],
  places: ['Bonn am Rhein | 50.7374 | 7.0982', 'Neustadt | 54.1072 | 10.8158', 'Ulm | 48.4011 | 9.9876'],
  repositories: ['Landesarchiv', 'Stadtarchiv Ulm']
}
/** In den Prüfdateien heißt „Bonn am Rhein“ inzwischen „Bonn“. */
const renamed = { ...expected, places: ['Bonn am Rhein | 50.7374 | 7.0982', 'Bonn | 50.7374 | 7.0982', ...expected.places.slice(1)] }
const participants = [
  'Karl | birth |  | Frieda | other | Hebamme | ',
  'Karl | death |  | Emil | other | Anzeigender | ',
  'Karl | event | BAPM | Berta Ohneeintrag | godparent |  | Aus Ulm',
  'Karl | event | BAPM | Otto | godparent |  | ',
  'Karl | event | CONF | Anna | witness |  | ',
  'Karl+Anna | marriage |  | Frieda | witness |  | ',
  'Karl+Anna | marriage |  | Otto | best_man |  | '
]

describe('Nachtrag aus früheren Importen', () => {
  it('ergibt in einem alten Bestand dasselbe wie ein frischer Import', () => {
    const fresh = open()
    load(fresh, read('taufbuch'))
    load(fresh, read('chronik'))
    expect(research(fresh)).toEqual({ participants, ...expected })

    // Hier sind die beiden Einträge für Karl schon zusammengeführt und Bonn ist umbenannt.
    const migrated = open(copyOf('a'))
    expect(research(migrated)).toEqual({ participants, ...renamed })
    expect(migrated.pragma('foreign_key_check')).toEqual([])
    expectValid(migrated)

    fresh.exec('DELETE FROM participants; UPDATE sources SET repository_id = NULL, call_number = NULL; DELETE FROM repositories; DELETE FROM place_details')
    const before = research(fresh)
    backfillResearch(fresh)
    expect(before.participants).toEqual([])
    expect(research(fresh)).toEqual({ participants, ...expected })
  })

  it('ändert beim zweiten Mal nichts, auch nichts Gelöschtes oder Geändertes', () => {
    const database = open(copyOf('a'))
    database.exec(`UPDATE participants SET deleted_at = '2026-01-01' WHERE role = 'godparent';
      UPDATE participants SET notes = 'geändert' WHERE role = 'best_man'; UPDATE repositories SET deleted_at = '2026-01-01', name = 'Anders'`)
    const all = (): unknown => ['participants', 'repositories', 'sources', 'place_details', 'media_links']
      .map((table) => database.prepare(`SELECT * FROM ${table}`).all())
    const before = all()
    backfillResearch(database)
    expect(all()).toEqual(before)
  })

  it('nimmt beim Trennen nur die Kopie zurück', () => {
    const database = open(copyOf('a'))
    const removed = database.prepare('SELECT id FROM people WHERE merged_into IS NOT NULL').pluck().get() as string
    const godparents = (): unknown => database.prepare(`
      SELECT person_id FROM participants WHERE name = 'Berta Ohneeintrag' AND deleted_at IS NULL ORDER BY rowid
    `).pluck().all()
    expect(godparents()).toHaveLength(2)
    undoMerge(database, removed)
    expect(godparents()).toEqual([removed])
    expect(research(database)).toEqual({ participants, ...renamed })
  })

  it('gibt Koordinaten nur an eine ähnliche Schreibweise weiter', () => {
    const database = open()
    const map = (value: number): string => `3 MAP\n4 LATI N${value}\n4 LONG E${value}`
    load(database, ged(`0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 PLAC Ulm a. d. Donau\n${map(1)}\n1 DEAT\n2 PLAC Berlin\n${map(2)}
1 BAPM\n2 PLAC Neustadt, Nord\n${map(3)}\n1 CONF\n2 PLAC Neustadt, Süd\n${map(4)}\n1 RESI\n2 PLAC Bonn am Rhein\n${map(5)}
0 @I2@ INDI\n1 NAME C /D/\n1 BIRT\n2 PLAC Bremen\n0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 MARR\n2 PLAC Köln am Rhein\n${map(6)}`))
    // Wie vor der Umstellung: „Berlin“ war falsch, die beiden „Neustadt“ sind nicht mehr zu unterscheiden, bei „Bonn“ steht schon etwas.
    database.exec(`DELETE FROM place_details; UPDATE people SET birth_place = 'Ulm', death_place = 'Potsdam' WHERE first_name = 'A';
      UPDATE events SET place = 'Neustadt' WHERE place LIKE 'Neustadt%'; UPDATE events SET place = 'Bonn' WHERE place = 'Bonn am Rhein';
      UPDATE relationships SET marriage_place = 'Köln'`)
    savePlaceDetails(database, { name: 'Bonn' })
    backfillResearch(database)
    const places = database.prepare('SELECT name, latitude FROM place_details').raw().all() as Array<[string, number | null]>
    expect(Object.fromEntries(places)).toEqual({
      'Ulm a. d. Donau': 1, Ulm: 1, Berlin: 2, 'Neustadt, Nord': 3, 'Neustadt, Süd': 4, 'Bonn am Rhein': 5, Bonn: null, 'Köln am Rhein': 6, Köln: 6
    })
  })

  it('lässt eigene Koordinaten gelten', () => {
    const database = open()
    load(database, ged('0 @I1@ INDI\n1 NAME A /B/\n1 BIRT\n2 PLAC Ulm\n3 MAP\n4 LATI N1\n4 LONG E1'))
    database.exec('UPDATE place_details SET latitude = 2')
    load(database, ged('0 @I1@ INDI\n1 NAME C /D/\n1 BIRT\n2 PLAC Ulm\n3 MAP\n4 LATI N1\n4 LONG E1'))
    expect(research(database).places).toEqual(['Ulm | 2 | 1'])
  })

  it('verbindet Medien mit Quelle, Beleg und Ereignis', () => {
    const database = open()
    load(database, ged(`0 @I1@ INDI
1 NAME A /B/
1 BIRT Y
2 OBJE @O1@
1 BAPM Y
2 OBJE @O1@
2 SOUR @S1@
3 OBJE @O1@
1 OBJE @O1@
0 @S1@ SOUR
1 TITL Buch
1 OBJE @O1@
0 @O1@ OBJE
1 FILE a.jpg
2 FORM image/jpeg`))
    expect(database.prepare(`
      SELECT person_id IS NOT NULL, source_id IS NOT NULL, fact, detail_id IS NOT NULL, citation_id IS NOT NULL FROM media_links ORDER BY rowid
    `).raw().all()).toEqual([
      [1, 0, 'birth', 0, 0], [1, 0, 'event', 1, 0], [1, 0, null, 0, 1], [1, 0, null, 0, 0], [0, 1, null, 0, 0]
    ])
    expectValid(database)
  })
})

describe('Nachtrag mit mehreren Geräten', () => {
  const same = (...devices: Database.Database[]): void => {
    for (const device of devices) {
      expect(snapshot(device)).toEqual(snapshot(devices[0]))
      expect(listConflicts(device)).toEqual([])
      expectValid(device)
    }
  }

  it.each([['a zuerst', false], ['b zuerst', true]])('gleicht getrennt aktualisierte Geräte ab, %s', (_name, isReversed) => {
    const [a, b] = [open(copyOf('a')), open(copyOf('b'))]
    const [first, second] = isReversed ? [b, a] : [a, b]
    mergePackages(second, allPackages([first]))
    mergePackages(first, allPackages([second]))
    exchange([a, b])
    same(a, b)
    expect(research(a)).toEqual({ participants, ...renamed })
    // Vor der Aktualisierung bearbeitet, aber noch nicht festgehalten.
    expect(listPeople(a).find(({ firstName }) => firstName === 'Anna')?.birthPlace).toBe('Kiel')
  })

  it('behält, was ein Gerät vor der Aktualisierung des anderen geändert hat', () => {
    const a = open(copyOf('a'))
    a.exec(`UPDATE repositories SET name = 'Haus der Stadtgeschichte', updated_at = '2026-12-31T10:00:00.000Z' WHERE name = 'Stadtarchiv Ulm';
      UPDATE participants SET deleted_at = '2026-12-31T10:00:00.000Z', updated_at = '2026-12-31T10:00:00.000Z' WHERE name = 'Berta Ohneeintrag'`)
    exportPackages(a)
    const later = open(copyOf('b'))
    exchange([a, later])
    exchange([a, later])
    same(a, later)
    expect(research(later).repositories).toEqual(['Haus der Stadtgeschichte', 'Landesarchiv'])
    expect(research(later).participants).toHaveLength(participants.length - 1)
  })

  it('trägt Importe eines noch alten Geräts nach, aus Paketen und aus einem Gesamtstand', () => {
    const old = JSON.parse(readFileSync('test/datenbank/abgleich-2.9.0.json', 'utf8')) as { packages: SyncPackage[]; stand: SyncStand }
    const [fromPackages, fromStand] = [open(), open()]
    replaceTree(fromPackages, old.stand.tree, 'neu-1', structuredClone(old.packages))
    replaceTree(fromStand, old.stand.tree, 'neu-2', [], structuredClone(old.stand))
    for (const device of [fromPackages, fromStand]) expect(research(device)).toMatchObject(renamed)
    exchange([fromPackages, fromStand])
    exchange([fromPackages, fromStand])
    same(fromPackages, fromStand)
  })

  it('überträgt Zusammenführungen eines alten Geräts auf nachgetragene Beteiligte', () => {
    const body = `0 @I1@ INDI\n1 NAME Karl /Alt/\n1 BIRT\n2 DATE 1900\n0 @I2@ INDI\n1 NAME Karl /Alt/\n1 BIRT\n2 DATE 1900\n2 ASSO @I3@\n3 ROLE WITN
1 BAPM\n2 DATE 1901\n2 ASSO @I3@\n3 ROLE GODP\n0 @I3@ INDI\n1 NAME Otto /Pate/`
    const database = open()
    load(database, ged(body))
    const [one, two] = listPeople(database).filter(({ firstName }) => firstName === 'Karl')
    // Wie auf einem Gerät mit Schema 11: Beim Zusammenführen gab es noch keine Beteiligten.
    database.exec('DELETE FROM participants')
    const { removedId } = mergePeople(database, one.id, two.id, {})
    backfillResearch(database)
    expect(research(database).participants).toEqual(['Karl | birth |  | Otto | witness |  | ', 'Karl | event | BAPM | Otto | godparent |  | '])
    undoMerge(database, removedId)
    expect(database.prepare('SELECT count(*) FROM participants WHERE deleted_at IS NULL').pluck().get()).toBe(2)
  })

  it('kennzeichnet nur das eigene Paket des Nachtrags', () => {
    const a = open(copyOf('a'))
    const own = exportPackages(a)
    expect(own.map(({ backfill }) => backfill ?? false).filter(Boolean)).toEqual([true])
    expect(own.at(-1)!.backfill).toBe(true)
    expect(readOwnPackage(a, 'geraet-a', own.length)).toEqual(own.at(-1))
    const other = open()
    startSync(other, createStand(a).tree, 'neu')
    exchange([a, other])
    expect(exportPackages(other)).toEqual([])
  })
})
