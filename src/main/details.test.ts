import type Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { describeEvent, describeName, partnerEventLabels, personEventLabels } from '../shared/details'
import { inspectGedcom, inspectReferences, parsePeople, parseRelationships } from '../shared/gedcom'
import { buildGedcom } from '../shared/gedcom-export'
import { parseSources } from '../shared/gedcom-sources'
import { filterPeople } from '../shared/person-search'
import type { GedcomExportVersion, Person, Relationship } from '../shared/types'
import { openDatabase } from './database'
import { prepareImportPeople } from '../shared/gedcom-dedup'
import {
  createPerson, createRelationship, importGedcomRecords, listPeople, listRelationships, restorePerson,
  softDeletePerson, updatePerson, updateRelationship
} from './people-db'
import { migrations } from './schema'
import { listSourceRecords, saveCitation, saveSource } from './source-db'

const versions: GedcomExportVersion[] = ['7.0', '5.5.1']
const gedcom = [
  '0 HEAD', '1 GEDC', '2 VERS 7.0',
  '0 @I1@ INDI', '1 NAME Anna /Test/', '2 TYPE MARRIED', '2 GIVN Anna', '2 SURN Test', '2 NICK Anni',
  '1 NAME Anna /Alt/', '2 TYPE BIRTH', '2 SOUR @S1@', '3 PAGE 7',
  '1 NAME Annette', '2 TYPE OTHER', '3 PHRASE Taufname',
  '1 BIRT', '2 DATE 1900', '1 BIRT', '2 DATE 1901',
  '1 BURI', '2 TYPE Bestattung von Anna Test', '2 DATE 1970', '2 PLAC Ulm', '2 NOTE Grab 5', '3 CONT Reihe 2', '2 SOUR @S1@', '3 NOTE gut',
  '1 CREM Y', '1 OCCU Lehrerin', '2 DATE 1930', '1 EVEN erste Ehe', '2 TYPE Marriage', '1 RESI', '2 ADDR Gasse 1',
  '0 @I2@ INDI', '1 NAME Bert /Test/', '1 RESN CONFIDENTIAL', '1 OCCU GEHEIM', '1 NAME GEHEIM',
  '0 @I3@ INDI', '1 NAME Carl /Test/',
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 ENGA', '2 DATE 1919', '2 SOUR @S1@', '1 MARR',
  '0 @F2@ FAM', '1 HUSB @I3@', '1 MARR', '2 DATE 1950',
  '0 @S1@ SOUR', '1 TITL Buch', '0 TRLR'
].join('\n')

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function importText(database: Database.Database, text: string): void {
  const people = parsePeople(text)
  const choices = Object.fromEntries(people.map((person) => [person.id, 'new']))
  const prepared = prepareImportPeople(
    people, listPeople(database), parseRelationships(text), choices, listRelationships(database)
  )
  importGedcomRecords(database, prepared.people, prepared.relationships, {
    fileName: 'x.ged', version: '7.0', bytes: Buffer.from(text), mapping: prepared.mapping, sources: parseSources(text)
  })
}

const find = (database: Database.Database, name: string): Person =>
  listPeople(database).find((person) => person.firstName === name)!
const pairOf = (database: Database.Database): Relationship =>
  listRelationships(database).find((entry) => entry.type === 'partner')!

function summarize(database: Database.Database): unknown {
  const owners = [...listPeople(database), ...listRelationships(database)]
  const lines = new Map(owners.flatMap((owner) => [
    ...('names' in owner ? owner.names ?? [] : []).map((name) => [name.id, describeName(name)] as const),
    ...(owner.events ?? []).map((event) => [event.id, `${describeEvent(event)}|${event.notes ?? ''}`] as const)
  ]))
  return {
    details: [...lines.values()].sort(),
    primary: listPeople(database).map((person) => [person.firstName, person.nickname, person.nameType]),
    citations: listSourceRecords(database).citations
      .map(({ fact, detailId, page, notes }) => JSON.stringify([fact, detailId && lines.get(detailId), page, notes])).sort()
  }
}

const expected = {
  details: [
    'Beruf: GEHEIM|', 'Beruf: Lehrerin, 1930|', 'Bestattung: 1970, Ulm|Grab 5\nReihe 2', 'Einäscherung|',
    'Geburt (weitere Angabe): 1901|', 'Geburtsname: Anna Alt', 'Heirat: 1950|', 'Heirat: erste Ehe|',
    'Taufname: Annette', 'Verlobung: 1919|', 'Weiterer Name: GEHEIM', 'Wohnort|Adresse: Gasse 1'
  ].sort(),
  primary: [['Anna', 'Anni', 'married'], ['Bert', undefined, undefined], ['Carl', undefined, undefined]],
  citations: [
    JSON.stringify(['name', 'Geburtsname: Anna Alt', '7', undefined]),
    JSON.stringify(['event', 'Bestattung: 1970, Ulm|Grab 5\nReihe 2', undefined, 'gut']),
    JSON.stringify(['event', 'Verlobung: 1919|', undefined, undefined])
  ].sort()
}

describe('Weitere Namen und Ereignisse', () => {
  it('werden mit ihren Belegen importiert und sind auffindbar', () => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    expect(summarize(database)).toEqual(expected)
    expect(find(database, 'Anna').birthDate).toBe('1900')
    expect(filterPeople(listPeople(database), 'anna alt')).toHaveLength(1)
    expect(filterPeople(listPeople(database), 'anni')).toHaveLength(1)
    // Derselbe Dateiinhalt darf als zweiter Bestand daneben stehen.
    expect(() => importText(database, gedcom)).not.toThrow()
    database.close()
  })

  it.each(versions)('überstehen Export und Import (%s)', (version) => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const { text } = buildGedcom(
      listPeople(database), listRelationships(database), { version, privatePeople: 'include' }, listSourceRecords(database)
    )
    expect(inspectReferences(text)).toEqual([])
    expect(inspectGedcom(text).unsupportedTags).toEqual([])
    const copy = openDatabase(':memory:')
    importText(copy, text)
    expect(summarize(copy)).toEqual(expected)
    for (const privatePeople of ['exclude', 'replace'] as const) {
      const hidden = buildGedcom(listPeople(database), listRelationships(database), { version, privatePeople }).text
      expect(hidden).not.toContain('GEHEIM')
      expect(hidden).not.toContain('1919')
      expect(hidden).toContain('Lehrerin')
    }
    database.close()
    copy.close()
  })

  it.each([4, 5, 6])('werden aus Schema %i wie bei einem neuen Import nachgetragen', (version) => {
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-details-test-'))
    directories.push(directory)
    const path = join(directory, 'database.sqlite')
    const upTo = (limit: number) => migrations.filter((migration) => migration.version <= limit)
    const old = openDatabase(path, upTo(4))
    old.exec(`
      INSERT INTO people (id, first_name, last_name, birth_date, created_at, updated_at) VALUES
        ('a', 'Anna', 'Test', '1900', 'alt', 'alt'), ('b', 'Bert', 'Test', NULL, 'alt', 'alt'),
        ('c', 'Carl', 'Test', NULL, 'alt', 'alt');
      INSERT INTO person_names (id, person_id, given_name, surname, name_type, is_primary) VALUES
        ('na', 'a', 'Anna', 'Test', 'known_as', 1), ('nb', 'b', 'Bert', 'Test', 'known_as', 1);
      INSERT INTO relationships (id, relationship_type, from_person_id, to_person_id, status, created_at, updated_at)
        VALUES ('r', 'partner', 'a', 'b', 'active', 'alt', 'alt');
    `)
    for (const id of ['erster', 'zweiter']) {
      old.prepare("INSERT INTO gedcom_import_sources VALUES (?, 'x.ged', '7.0', ?, ?)").run(id, Buffer.from(gedcom), id)
      for (const [source, person] of [['@I1@', 'a'], ['@I2@', 'b'], ['@I3@', 'c']]) {
        old.prepare('INSERT INTO gedcom_person_mappings VALUES (?, ?, ?)').run(id, source, person)
      }
    }
    old.close()
    openDatabase(path, upTo(version)).close()
    const database = openDatabase(path)
    expect(summarize(database)).toEqual(expected)
    database.close()
  })

  it('lassen sich ändern und entfernen, ohne Belege zu verlieren', () => {
    const database = openDatabase(':memory:')
    const person = createPerson(database, {
      id: '', firstName: 'Eva', lastName: 'Neu', nickname: ' Evi ',
      names: [{ id: 'n1', firstName: '', lastName: ' Alt ', type: 'birth' }, { id: 'n2', firstName: ' ', lastName: '' }],
      events: [{ id: 'e1', type: 'BURI', place: ' Ulm ', value: 'x' }, { id: 'e2', type: 'EVEN' }]
    })
    const other = createPerson(database, { id: '', firstName: 'Udo', lastName: '' })
    expect(find(database, 'Eva')).toMatchObject({
      nickname: 'Evi', names: [{ id: 'n1', firstName: '', lastName: 'Alt', type: 'birth' }],
      events: [{ id: 'e1', type: 'BURI', place: 'Ulm' }]
    })
    const source = saveSource(database, { id: '', title: 'Buch' })
    const citation = { id: '', sourceId: source.id, personId: person.id, fact: 'event' as const, detailId: 'e1' }
    saveCitation(database, citation)
    expect(() => saveCitation(database, { ...citation, detailId: undefined })).toThrow('Angabe')
    expect(() => saveCitation(database, { ...citation, personId: other.id })).toThrow('nicht gefunden')
    expect(() => saveCitation(database, { ...citation, fact: 'name' })).toThrow('nicht gefunden')

    const { names: _names, events: _events, ...basic } = find(database, 'Eva')
    updatePerson(database, { ...basic, nickname: undefined })
    expect(find(database, 'Eva')).toMatchObject({ nickname: undefined, names: [{ id: 'n1' }], events: [{ id: 'e1' }] })
    softDeletePerson(database, person.id)
    restorePerson(database, person.id)
    expect(find(database, 'Eva').names).toHaveLength(1)

    expect(listSourceRecords(database).citations[0]).toMatchObject({ fact: 'event', detailId: 'e1' })
    updatePerson(database, { ...basic, names: [], events: [{ id: 'e3', type: 'OCCU', value: 'Ärztin' }] })
    expect(find(database, 'Eva')).toMatchObject({ names: undefined, events: [{ type: 'OCCU', value: 'Ärztin' }] })
    expect(listSourceRecords(database).citations[0].fact).toBe('general')
    expect(listSourceRecords(database).citations[0].detailId).toBeUndefined()
    expect(() => updatePerson(database, { ...basic, events: [{ id: '', type: 'ENGA' }] })).toThrow('Ereignisses')

    createRelationship(database, {
      id: '', type: 'partner', fromPersonId: person.id, toPersonId: other.id, status: 'active',
      events: [{ id: '', type: 'ENGA', date: '1950' }]
    })
    updateRelationship(database, { ...pairOf(database), events: undefined })
    expect(pairOf(database).events).toMatchObject([{ type: 'ENGA', date: '1950' }])
    updateRelationship(database, { ...pairOf(database), events: [] })
    expect(pairOf(database).events).toBeUndefined()
    database.close()
  })

  it.each(versions)('jede angebotene Art lässt sich exportieren und wieder einlesen (%s)', (version) => {
    const database = openDatabase(':memory:')
    const all = (labels: Record<string, string>) =>
      Object.keys(labels).map((type) => ({ id: '', type, description: 'Näheres', date: '1900' }))
    const partner = createPerson(database, { id: '', firstName: 'B', lastName: '', death: {}, birthDate: '1' })
    const person = createPerson(database, {
      id: '', firstName: 'A', lastName: '', birthDate: '1', death: {}, events: all(personEventLabels)
    })
    createRelationship(database, {
      id: '', type: 'partner', fromPersonId: person.id, toPersonId: partner.id, status: 'active',
      marriage: {}, divorce: {}, events: all(partnerEventLabels)
    })
    const { text } = buildGedcom(listPeople(database), listRelationships(database), { version, privatePeople: 'include' })
    const types = (events: Person['events']) => events?.map((event) => [event.type, event.description, event.date])
    expect(types(parsePeople(text)[0].events)).toEqual(types(find(database, 'A').events))
    expect(types(parseRelationships(text)[0].events)).toEqual(types(pairOf(database).events))
    database.close()
  })
})
