import type Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { localGedcomFiles, readLocalGedcom } from '../local-gedcom'
import { openDatabase } from './database'
import { importGedcomRecords, listPeople, listRelationships, softDeletePerson, updatePerson } from './people-db'
import type { Person, Relationship } from '../shared/types'
import { inspectGedcom, inspectReferences, parsePeople, selectImportRelationships } from '../shared/gedcom'
import { findKnownPeople } from './gedcom-dedup'
import { findDuplicateCandidates, prepareImportPeople } from '../shared/gedcom-dedup'

const databases: Database.Database[] = []

function setup(): Database.Database {
  const database = openDatabase(':memory:')
  databases.push(database)
  database.exec(`
    INSERT INTO people (id, first_name, last_name, created_at, updated_at)
    VALUES ('existing', 'Vorhanden', 'Person', 'old', 'old');
  `)
  return database
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close()
})

const person: Person = { id: 'new', firstName: 'Neue', lastName: 'Person' }
const source = {
  fileName: 'synthetic.ged', version: '7.0', bytes: Buffer.from('synthetic'),
  mapping: [{ sourceId: '@I1@', personId: 'new' }]
}

// Import wie im Hauptprozess; nicht vorausgewählte Personen gelten als neu.
function importText(database: Database.Database, text: string) {
  const people = parsePeople(text)
  const known = findKnownPeople(database, people)
  const candidates = findDuplicateCandidates(people, listPeople(database), known)
  const choices = Object.fromEntries(
    candidates.map((item) => [item.sourceId, item.suggestedPersonId ?? 'new'])
  )
  const selection = selectImportRelationships(text, true)
  const prepared = prepareImportPeople(
    people, listPeople(database), selection.relationships, choices, listRelationships(database), known
  )
  importGedcomRecords(database, prepared.people, prepared.relationships, {
    fileName: 'test.ged', version: '7.0', bytes: Buffer.from(text), mapping: prepared.mapping
  })
  return { candidates, prepared }
}

function gedcom(...names: string[]): string {
  return [
    '0 HEAD', '1 GEDC', '2 VERS 7.0',
    ...names.flatMap((name, index) => [`0 @I${index + 1}@ INDI`, `1 NAME ${name}`]),
    '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@',
    '0 TRLR'
  ].join('\n')
}

describe('Erneuter GEDCOM-Import', () => {
  const text = gedcom('Anna /Eins/', 'Bert /Zwei/', '', '/Drei/')

  it('erkennt alle Personen wieder, auch ohne vollständigen Namen', () => {
    const database = setup()
    importText(database, text)
    const { candidates, prepared } = importText(database, text)
    expect(candidates).toHaveLength(4)
    expect(candidates.every((item) => item.suggestedPersonId)).toBe(true)
    expect(prepared.people).toEqual([])
    expect(listPeople(database)).toHaveLength(5)
    expect(listRelationships(database)).toHaveLength(1)
  })

  it('erkennt Personen nach einer Umbenennung in der App und bewahrt die Änderung', () => {
    const database = setup()
    importText(database, text)
    const anna = listPeople(database).find((item) => item.firstName === 'Anna')!
    updatePerson(database, { ...anna, firstName: 'Annette' })
    importText(database, text)
    expect(listPeople(database)).toHaveLength(5)
    expect(listPeople(database).find((item) => item.id === anna.id)?.firstName).toBe('Annette')
  })

  it('schlägt bei geändertem Namen in der Datei die Person nur ohne Vorauswahl vor', () => {
    const database = setup()
    importText(database, text)
    const people = parsePeople(gedcom('Anna /Eins/', 'Bert /Zwei/', '', '/Vier/'))
    const candidates = findDuplicateCandidates(
      people, listPeople(database), findKnownPeople(database, people)
    )
    const changed = candidates.find((item) => item.sourceId === '@I4@')
    expect(changed?.candidates).toHaveLength(1)
    expect(changed?.suggestedPersonId).toBeUndefined()
  })

  it('verwechselt gleiche Kennungen aus einer fremden Datei nicht', () => {
    const database = setup()
    importText(database, text)
    const { candidates } = importText(database, gedcom('Carl /Fremd/', 'Dora /Fremd/', '', '/Fremd/'))
    expect(candidates).toEqual([])
    expect(listPeople(database)).toHaveLength(9)
  })

  it('schlägt gelöschte Personen nicht vor', () => {
    const database = setup()
    importText(database, text)
    softDeletePerson(database, listPeople(database).find((item) => item.firstName === 'Anna')!.id)
    const people = parsePeople(text)
    expect(findKnownPeople(database, people).has('@I1@')).toBe(false)
  })
})

describe('GEDCOM-Importtransaktion', () => {
  it('überschreibt bestehende Personen bei Kennungskollision nicht', () => {
    const database = setup()
    expect(() => importGedcomRecords(database, [
      person,
      { id: 'existing', firstName: 'Andere', lastName: 'Person' }
    ], [], source)).toThrow('bereits vorhanden')
    expect(database.prepare('SELECT id, first_name FROM people').all())
      .toEqual([{ id: 'existing', first_name: 'Vorhanden' }])
  })

  it('rollt auch neue Personen zurück, wenn eine Beziehung nicht auflösbar ist', () => {
    const database = setup()
    const relationship: Relationship = {
      id: 'rel', type: 'parent_child', fromPersonId: 'new',
      toPersonId: 'missing', status: 'unknown'
    }
    expect(() => importGedcomRecords(database, [person], [relationship], source))
      .toThrow('nicht gefunden')
    expect(database.prepare('SELECT id FROM people').all()).toEqual([{ id: 'existing' }])
    expect(database.prepare('SELECT id FROM relationships').all()).toEqual([])
    expect(database.prepare('SELECT id FROM gedcom_import_sources').all()).toEqual([])
  })

  it('rollt bei einem Vorfahrenkreis Personen und Beziehungen vollständig zurück', () => {
    const database = setup()
    const second: Person = { id: 'second', firstName: 'Zweite', lastName: 'Person' }
    const relation: Relationship = {
      id: 'forward', type: 'parent_child', fromPersonId: person.id,
      toPersonId: second.id, status: 'unknown'
    }
    const reverse = { ...relation, id: 'reverse', fromPersonId: second.id, toPersonId: person.id }
    expect(() => importGedcomRecords(database, [person, second], [relation, reverse], source))
      .toThrow('Vorfahr-/Nachfahrenkreis')
    expect(database.prepare('SELECT id FROM people').all()).toEqual([{ id: 'existing' }])
    expect(database.prepare('SELECT id FROM relationships').all()).toEqual([])
    expect(database.prepare('SELECT id FROM gedcom_import_sources').all()).toEqual([])
  })

  it('bewahrt den vollständigen Originalinhalt bei erfolgreichem Import auf', () => {
    const database = setup()
    importGedcomRecords(database, [person], [], source)
    expect(database.prepare(
      'SELECT file_name, version, original_content FROM gedcom_import_sources'
    ).get()).toEqual({
      file_name: source.fileName, version: source.version, original_content: source.bytes
    })

    expect(database.prepare('SELECT source_id, person_id FROM gedcom_person_mappings').all())
      .toEqual([{ source_id: '@I1@', person_id: 'new' }])
  })

  it('verknüpft bestätigte Dubletten ohne vorhandene Daten zu überschreiben', () => {
    const database = setup()
    const incoming = [
      { id: '@I1@', firstName: 'Vorhanden', lastName: 'Person' },
      { id: '@I2@', firstName: 'Neue', lastName: 'Person' }
    ]
    const existing = [{ id: 'existing', firstName: 'Vorhanden', lastName: 'Person' }]
    const prepared = prepareImportPeople(incoming, existing, [{
      id: '@F1@', type: 'parent_child', fromPersonId: '@I1@', toPersonId: '@I2@', status: 'unknown'
    }], { '@I1@': 'existing' })
    importGedcomRecords(database, prepared.people, prepared.relationships, {
      ...source, mapping: prepared.mapping
    })
    expect(database.prepare('SELECT first_name FROM people WHERE id = ?').get('existing'))
      .toEqual({ first_name: 'Vorhanden' })
    expect(database.prepare('SELECT source_id, person_id FROM gedcom_person_mappings ORDER BY source_id').all())
      .toEqual([
        { source_id: '@I1@', person_id: 'existing' },
        { source_id: '@I2@', person_id: prepared.people[0].id }
      ])
    expect(database.prepare('SELECT from_person_id, to_person_id FROM relationships').get())
      .toEqual({ from_person_id: 'existing', to_person_id: prepared.people[0].id })
  })

  for (const fileName of localGedcomFiles) {
    it(`übernimmt ${fileName} atomar`, () => {
      const bytes = readLocalGedcom(fileName)
      const text = bytes.toString('utf8')
      const summary = inspectGedcom(text)
      expect(summary).toMatchObject({ people: 233, families: 79 })
      const database = setup()
      const issues = inspectReferences(text)
      const selection = selectImportRelationships(text, issues.length > 0)
      const prepared = prepareImportPeople(parsePeople(text), [], selection.relationships, {})
      const result = importGedcomRecords(database, prepared.people, prepared.relationships, {
        fileName, version: summary.version, bytes, mapping: prepared.mapping
      })
      expect(result.importedPeople).toBe(233)
      expect(database.prepare('SELECT COUNT(*) AS count FROM relationships').get())
        .toEqual({ count: prepared.relationships.length })
      expect(database.prepare('SELECT COUNT(*) AS count FROM gedcom_person_mappings').get())
        .toEqual({ count: 233 })
      expect(database.prepare('SELECT original_content FROM gedcom_import_sources').get())
        .toEqual({ original_content: bytes })

      const imported = listRelationships(database)
      expect(listPeople(database).filter((item) => item.death)).toHaveLength(85)
      expect(imported.filter((item) => item.marriage)).toHaveLength(17)
      expect(imported.filter((item) => item.divorce && item.status === 'ended')).toHaveLength(5)

      const repeated = importText(database, text)
      expect(repeated.prepared.linkedPeople).toBe(233)
      expect(listPeople(database)).toHaveLength(234)
      expect(listRelationships(database)).toHaveLength(prepared.relationships.length)
    })
  }
})
