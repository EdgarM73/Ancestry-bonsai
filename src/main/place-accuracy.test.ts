import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { describeEvent } from '../shared/details'
import { inspectGedcom, parsePeople, parseRelationships } from '../shared/gedcom'
import { buildGedcom } from '../shared/gedcom-export'
import type { PreservedOriginals } from '../shared/gedcom-preserve'
import { formatEvent, normalizeEvent } from '../shared/life-event'
import type { GedcomExportVersion, Person, Relationship } from '../shared/types'
import { openDatabase } from './database'
import {
  createPerson, createRelationship, importGedcomRecords, listPeople, listRelationships, updatePerson, updateRelationship
} from './people-db'
import { currentSchemaVersion, migrations, readSchemaVersion } from './schema'

const versions: GedcomExportVersion[] = ['7.0', '5.5.1']
const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function databasePath(): string {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-place-test-'))
  directories.push(directory)
  return join(directory, 'test.sqlite')
}

const anna: Person = {
  id: 'a', firstName: 'Anna', lastName: 'Test', birthPlace: 'Ulm', birthPlaceAccuracy: 'uncertain',
  death: { place: 'Bonn', placeAccuracy: 'approximate' },
  events: [{ id: 'e', type: 'RESI', place: 'Köln', placeAccuracy: 'uncertain' }, { id: 'f', type: 'BURI', place: 'Trier' }]
}
const pair: Relationship = {
  id: 'p', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'unknown',
  marriage: { place: 'Mainz', placeAccuracy: 'uncertain' }, divorce: { place: 'Worms', placeAccuracy: 'approximate' },
  events: [{ id: 'v', type: 'ENGA', place: 'Speyer', placeAccuracy: 'approximate' }]
}

/** Alle Orte mit ihrer Genauigkeit, unabhängig davon, wo sie gespeichert sind. */
function places(people: Person[], relationships: Relationship[]): string[] {
  return [
    ...people.flatMap(({ birthPlace: place, birthPlaceAccuracy: placeAccuracy, death, events = [] }) =>
      [{ place, placeAccuracy }, death, ...events]),
    ...relationships.flatMap(({ marriage, divorce, events = [] }) => [marriage, divorce, ...events])
  ].flatMap((event) => event?.place ? [`${event.place}:${event.placeAccuracy ?? '-'}`] : []).sort()
}
const expected = [
  'Bonn:approximate', 'Köln:uncertain', 'Mainz:uncertain', 'Speyer:approximate', 'Trier:-', 'Ulm:uncertain',
  'Worms:approximate'
]

describe('Genauigkeit von Orten', () => {
  it('erscheint hinter dem Ort und gilt nur zusammen mit ihm', () => {
    expect(formatEvent({ date: '1900', place: 'Ulm', placeAccuracy: 'uncertain' })).toBe('1900, Ulm (unsicher)')
    expect(describeEvent(anna.events![0])).toBe('Wohnort: Köln (unsicher)')
    expect(normalizeEvent({ place: ' ', placeAccuracy: 'uncertain' })?.placeAccuracy).toBeUndefined()
    expect(normalizeEvent({ place: 'Ulm', placeAccuracy: 'falsch' as never })?.placeAccuracy).toBeUndefined()
  })

  it('wird bei allen Ereignissen gespeichert, geändert und entfernt', () => {
    const path = databasePath()
    let database = openDatabase(path)
    createPerson(database, anna)
    createPerson(database, { id: 'b', firstName: 'Bert', lastName: 'Test' })
    createRelationship(database, pair)
    database.close()
    database = openDatabase(path)
    expect(places(listPeople(database), listRelationships(database))).toEqual(expected)

    updatePerson(database, {
      ...anna, birthPlaceAccuracy: undefined, death: { place: 'Bonn', placeAccuracy: 'uncertain' },
      events: [{ ...anna.events![0], placeAccuracy: undefined }]
    })
    updateRelationship(database, { ...pair, marriage: { placeAccuracy: 'uncertain' }, divorce: undefined })
    expect(places(listPeople(database), listRelationships(database)))
      .toEqual(['Bonn:uncertain', 'Köln:-', 'Speyer:approximate', 'Ulm:-'])
    database.close()
  })

  it('ergänzt die Spalten in älteren Beständen mit Importen', () => {
    const text = [
      '0 HEAD', '1 GEDC', '2 VERS 7.0', '0 @I1@ INDI', '1 NAME Anna /Test/', '1 BURI', '2 PLAC Ulm', '1 DEAT', '2 PLAC Bonn',
      '0 TRLR'
    ].join('\n')
    const path = databasePath()
    const old = openDatabase(path, migrations.filter(({ version }) => version <= 6))
    const now = new Date().toISOString()
    old.prepare(`INSERT INTO people (id, first_name, last_name, deceased, death_place, created_at, updated_at)
      VALUES ('a', 'Anna', 'Test', 1, 'Bonn', ?, ?)`).run(now, now)
    old.prepare("INSERT INTO gedcom_import_sources VALUES ('i', 'x.ged', '7.0', ?, ?)").run(Buffer.from(text), now)
    old.prepare("INSERT INTO gedcom_person_mappings VALUES ('i', '@I1@', 'a')").run()
    old.close()
    const database = openDatabase(path)
    expect(readSchemaVersion(database)).toBe(currentSchemaVersion)
    expect(places(listPeople(database), [])).toEqual(['Bonn:-', 'Ulm:-'])
    database.close()
  })

  it.each(versions)('übersteht Export und erneuten Import ohne Doppelungen (%s)', (version) => {
    const people = [anna, { id: 'b', firstName: 'Bert', lastName: 'Test' }]
    const { text } = buildGedcom(people, [pair], { version, privatePeople: 'include' })
    expect(inspectGedcom(text).unsupportedTags).toEqual([])
    const [again, links] = [parsePeople(text), parseRelationships(text)]
    expect(places(again, links)).toEqual(expected)

    // Beim nächsten Export kommt die Angabe aus der App und nicht zusätzlich aus der importierten Datei.
    const database = openDatabase(databasePath())
    const mapping = again.map(({ id }) => ({ sourceId: id, personId: id }))
    importGedcomRecords(database, again, links, { fileName: 'x.ged', version, bytes: Buffer.from(text), mapping })
    const [stored] = listPeople(database)
    updatePerson(database, { ...stored, birthPlaceAccuracy: undefined })
    const originals: PreservedOriginals = { files: [{ text, mapping }], sourceIds: new Map(), mediaIds: new Map() }
    const second = buildGedcom(listPeople(database), listRelationships(database), { version, privatePeople: 'include' }, undefined, undefined, originals)
    expect(second.text.match(/_BONSAI_ACC/g)).toHaveLength(expected.length - 2)
    expect(places(parsePeople(second.text), parseRelationships(second.text)))
      .toEqual(expected.map((entry) => entry.replace('Ulm:uncertain', 'Ulm:-')))
    database.close()
  })

  it('lässt fremde Werte und Orte ohne Angabe unberührt', () => {
    const text = ['0 HEAD', '0 @I1@ INDI', '1 NAME A /B/', '1 BIRT', '2 PLAC Ulm', '3 _BONSAI_ACC anders', '0 TRLR'].join('\n')
    expect(parsePeople(text)[0]).not.toHaveProperty('birthPlaceAccuracy')
    const plain = buildGedcom([{ id: 'a', firstName: 'A', lastName: '', birthPlace: 'Ulm' }], [], { version: '7.0', privatePeople: 'include' })
    expect(plain.text).not.toContain('_BONSAI_ACC')
  })
})
