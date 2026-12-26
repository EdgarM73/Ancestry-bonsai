import type Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { citableDetails } from '../shared/details'
import { inspectReferences, parsePeople, parseRelationships } from '../shared/gedcom'
import { buildGedcom } from '../shared/gedcom-export'
import { parseSources } from '../shared/gedcom-sources'
import { formatCitation } from '../shared/source'
import type { GedcomExportVersion, SourceRecords } from '../shared/types'
import { openDatabase } from './database'
import { prepareImportPeople } from '../shared/gedcom-dedup'
import { importGedcomRecords, listPeople, listRelationships, softDeletePerson, updatePerson } from './people-db'
import { migrations } from './schema'
import { deleteCitation, deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'

const versions: GedcomExportVersion[] = ['7.0', '5.5.1']
const longPage = 'Seite '.repeat(60).trim()
const gedcom = [
  '0 HEAD', '1 GEDC', '2 VERS 7.0',
  '0 @I1@ INDI', '1 NAME Anna /Test/', '2 SOUR @S1@', '1 BIRT', '2 DATE 1900', '2 SOUR @S1@',
  `3 PAGE ${longPage}`, '3 DATA', '4 DATE 3 MAR 1950', '4 TEXT Zeile eins', '5 CONT Zeile zwei', '3 QUAY 2',
  '3 NOTE schwer lesbar', '1 BURI', '2 SOUR @S1@', '3 QUAY 0', '1 SOUR @S2@', '1 SOUR Mündlich',
  '0 @I2@ INDI', '1 NAME Bert /Test/', '1 RESN CONFIDENTIAL', '1 DEAT', '2 SOUR @S3@',
  '0 @I3@ INDI', '1 NAME Carl /Test/',
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 MARR', '2 SOUR @S2@', '1 SOUR @S2@', '2 PAGE Blatt 3',
  '0 @F2@ FAM', '1 HUSB @I3@', '1 MARR', '2 SOUR @S2@',
  '0 @S1@ SOUR', '1 TITL Kirchenbuch', '1 AUTH Pfarramt', '1 PUBL Ulm', '1 ABBR KB', '1 TEXT Erste', '2 CONT Zweite', '1 NOTE gut',
  '0 @S2@ SOUR', '1 TITL Standesamt', '0 @S3@ SOUR', '1 TITL GEHEIM', '0 @S4@ SOUR', '1 TITL Unbenutzt', '0 TRLR'
].join('\n')

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function importText(database: Database.Database, text: string, choices: Record<string, string> = {}): void {
  const people = parsePeople(text)
  const prepared = prepareImportPeople(
    people, listPeople(database), parseRelationships(text), choices, listRelationships(database)
  )
  importGedcomRecords(database, prepared.people, prepared.relationships, {
    fileName: 'x.ged', version: '7.0', bytes: Buffer.from(text), mapping: prepared.mapping, sources: parseSources(text)
  })
}

/** Belege unabhängig von Kennungen, damit sich Bestände vergleichen lassen. */
function summarize(database: Database.Database, { sources, citations }: SourceRecords = listSourceRecords(database)): string[] {
  const names = new Map(listPeople(database).map((person) => [person.id, person.firstName]))
  const titles = new Map(sources.map((source) => [source.id, source.title]))
  const details = new Map([...listPeople(database), ...listRelationships(database)]
    .flatMap((owner) => citableDetails(owner)).map((detail) => [detail.id, detail.label]))
  return citations.map(({ id: _id, sourceId, personId, relationshipId, detailId, ...citation }) => JSON.stringify([
    personId ? names.get(personId) : relationshipId && 'Paar', titles.get(sourceId),
    { ...citation, ...(detailId ? { detail: details.get(detailId) } : {}) }
  ])).sort()
}

describe('Quellen', () => {
  it('ordnet Belege Personen, Ereignissen und Paaren zu', () => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const records = listSourceRecords(database)
    expect(records.sources.map((source) => source.title))
      .toEqual(['GEHEIM', 'Kirchenbuch', 'Mündlich', 'Standesamt', 'Unbenutzt'])
    expect(records.sources[1]).toMatchObject({
      author: 'Pfarramt', publication: 'Ulm', abbreviation: 'KB', text: 'Erste\nZweite', notes: 'gut'
    })
    expect(summarize(database)).toEqual([
      ['Anna', 'Kirchenbuch', { fact: 'birth', page: longPage, date: '3 MAR 1950', text: 'Zeile eins\nZeile zwei', quality: 2, notes: 'schwer lesbar' }],
      ['Anna', 'Kirchenbuch', { fact: 'event', quality: 0, detail: 'Bestattung' }],
      ['Anna', 'Kirchenbuch', { fact: 'name' }],
      ['Anna', 'Mündlich', { fact: 'general' }],
      ['Anna', 'Standesamt', { fact: 'general' }],
      ['Bert', 'GEHEIM', { fact: 'death' }],
      ['Carl', 'Standesamt', { fact: 'event', detail: 'Heirat' }],
      ['Paar', 'Standesamt', { fact: 'general', page: 'Blatt 3' }],
      ['Paar', 'Standesamt', { fact: 'marriage' }]
    ].map((entry) => JSON.stringify(entry)).sort())
    expect(formatCitation({ id: '', sourceId: '', fact: 'birth', page: 'S. 1', date: '1900', quality: 3 }, records.sources[1]))
      .toBe('Geburt: Kirchenbuch, S. 1 (1900, unmittelbarer Beleg)')
    database.close()
  })

  it('überlebt Bearbeiten, erneuten Import und blendet Belege gelöschter Personen aus', () => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const before = summarize(database)
    const people = listPeople(database)
    const idOf = (name: string): string => people.find((person) => person.firstName === name)!.id
    updatePerson(database, { ...people.find((person) => person.firstName === 'Anna')!, notes: 'neu' })
    importText(database, gedcom, { '@I1@': idOf('Anna'), '@I2@': idOf('Bert'), '@I3@': idOf('Carl') })
    expect(summarize(database)).toEqual(before)
    expect(listSourceRecords(database).sources).toHaveLength(5)
    softDeletePerson(database, idOf('Bert'))
    const visible = listSourceRecords(database)
    expect(visible.sources.map((source) => source.title)).not.toContain('GEHEIM')
    expect(visible.citations.some((citation) => citation.relationshipId)).toBe(false)
    database.close()
  })

  it.each(versions)('stellt Quellen und Belege nach Export und Import wieder her (%s)', (version) => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const { text } = buildGedcom(
      listPeople(database), listRelationships(database), { version, privatePeople: 'include' }, listSourceRecords(database)
    )
    expect(inspectReferences(text)).toEqual([])
    if (version === '5.5.1') expect(Math.max(...text.split('\r\n').map((line) => line.length))).toBeLessThanOrEqual(255)
    const copy = openDatabase(':memory:')
    importText(copy, text)
    expect(summarize(copy)).toEqual(summarize(database))
    const plain = (target: Database.Database) => listSourceRecords(target).sources.map(({ id: _id, ...source }) => source)
    expect(plain(copy)).toEqual(plain(database))
    database.close()
    copy.close()
  })

  it.each(versions)('gibt Quellen privater Personen nicht preis (%s)', (version) => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    for (const privatePeople of ['exclude', 'replace'] as const) {
      const { text } = buildGedcom(
        listPeople(database), listRelationships(database), { version, privatePeople }, listSourceRecords(database)
      )
      for (const hidden of ['GEHEIM', 'Unbenutzt', 'Blatt 3']) expect(text).not.toContain(hidden)
      expect(text).toContain('Kirchenbuch')
    }
    database.close()
  })

  it('trägt frühere Importe wie ein neuer Import nach', () => {
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-sources-test-'))
    directories.push(directory)
    const path = join(directory, 'database.sqlite')
    const old = openDatabase(path, migrations.filter((migration) => migration.version <= 4))
    old.exec(`
      INSERT INTO people (id, first_name, last_name, birth_date, deceased, created_at, updated_at) VALUES
        ('a', 'Anna', 'Test', '1900', 0, 'alt', 'alt'), ('b', 'Bert', 'Test', NULL, 1, 'alt', 'alt'),
        ('c', 'Carl', 'Test', NULL, 0, 'alt', 'alt');
      INSERT INTO relationships (id, relationship_type, from_person_id, to_person_id, status, married, created_at, updated_at)
        VALUES ('r', 'partner', 'a', 'b', 'active', 1, 'alt', 'alt');
    `)
    for (const [index, id] of ['erster', 'zweiter'].entries()) {
      old.prepare("INSERT INTO gedcom_import_sources VALUES (?, 'x.ged', '7.0', ?, ?)")
        .run(id, Buffer.from(gedcom), `2026-01-0${index + 1}`)
      for (const [source, person] of [['@I1@', 'a'], ['@I2@', 'b'], ['@I3@', 'c']]) {
        old.prepare('INSERT INTO gedcom_person_mappings VALUES (?, ?, ?)').run(id, source, person)
      }
    }
    old.close()
    const migrated = openDatabase(path)
    const fresh = openDatabase(':memory:')
    importText(fresh, gedcom)
    expect(summarize(migrated)).toEqual(summarize(fresh))
    const renamed = listSourceRecords(migrated).sources.find((source) => source.title === 'Kirchenbuch')!
    saveSource(migrated, { ...renamed, title: 'Umbenannt' })
    importText(migrated, gedcom, { '@I1@': 'new', '@I2@': 'new', '@I3@': 'new' })
    expect(listSourceRecords(migrated).sources).toHaveLength(5)
    migrated.close()
    fresh.close()
  })
})

describe('Quellen bearbeiten', () => {
  const titles = (database: Database.Database): string[] =>
    listSourceRecords(database).sources.map((source) => source.title)

  it('legt Quellen und Belege an, ändert und entfernt sie', () => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const anna = listPeople(database).find((person) => person.firstName === 'Anna')!.id
    const pair = listRelationships(database).find((entry) => entry.type === 'partner')!.id
    const source = saveSource(database, { id: '', title: ' Brief ', author: ' ' })
    expect(source).toMatchObject({ title: 'Brief', author: undefined })
    const citation = saveCitation(database, { id: '', sourceId: source.id, personId: anna, fact: 'birth', quality: 0 })
    saveCitation(database, { id: '', sourceId: source.id, relationshipId: pair, fact: 'marriage' })
    saveCitation(database, { ...citation, fact: 'death', page: 'S. 3', quality: undefined })
    const find = () => listSourceRecords(database).citations.find((entry) => entry.id === citation.id)
    expect(find()).toEqual({ id: citation.id, sourceId: source.id, personId: anna, fact: 'death', page: 'S. 3' })

    expect(() => saveSource(database, { ...source, title: ' ' })).toThrow('Titel')
    expect(() => saveSource(database, { ...source, id: 'fehlt' })).toThrow('nicht gefunden')
    const invalid: Array<[object, string]> = [
      [{ fact: 'marriage' }, 'Angabe'], [{ quality: 4 }, 'Verlässlichkeit'], [{ sourceId: 'fehlt' }, 'Quelle'],
      [{ relationshipId: pair }, 'genau einer'], [{ id: '', personId: 'fehlt' }, 'nicht gefunden'],
      [{ personId: 'fehlt' }, 'Beleg wurde nicht gefunden']
    ]
    for (const [change, message] of invalid) {
      expect(() => saveCitation(database, { ...citation, ...change })).toThrow(message)
    }

    deleteCitation(database, citation.id)
    expect(find()).toBeUndefined()
    expect(titles(database)).toContain('Brief')
    deleteSource(database, source.id)
    expect(titles(database)).not.toContain('Brief')
    expect(listSourceRecords(database).citations.some((entry) => entry.sourceId === source.id)).toBe(false)
    expect(() => deleteSource(database, source.id)).toThrow('nicht gefunden')
    database.close()
  })

  it('erkennt geänderte Quellen wieder und holt gelöschte nur bei Bedarf zurück', () => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const byTitle = (title: string) => listSourceRecords(database).sources.find((source) => source.title === title)!
    saveSource(database, { ...byTitle('Kirchenbuch'), title: 'Kirchenbuch Ulm' })
    deleteSource(database, byTitle('Standesamt').id)
    deleteSource(database, byTitle('Unbenutzt').id)

    const known = new Map(listPeople(database).map((person) => [person.firstName, person.id]))
    importText(database, gedcom, { '@I1@': known.get('Anna')!, '@I2@': known.get('Bert')!, '@I3@': known.get('Carl')! })
    expect(titles(database)).toEqual(['GEHEIM', 'Kirchenbuch Ulm', 'Mündlich'])

    importText(database, gedcom, { '@I1@': 'new', '@I2@': 'new', '@I3@': 'new' })
    expect(titles(database)).toEqual(['GEHEIM', 'Kirchenbuch Ulm', 'Mündlich', 'Standesamt'])
    database.close()
  })
})
