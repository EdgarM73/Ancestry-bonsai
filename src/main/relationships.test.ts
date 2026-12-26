import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { prepareImport } from '../shared/gedcom-import'
import { parseSources } from '../shared/gedcom-sources'
import { openDatabase } from './database'
import { assertExportOptions, checkGedcomExport, exportGedcomFile } from './gedcom-export-service'
import {
  addRelationship, createPerson, importGedcomRecords, listDeletedPeople, listPeople, listRelationships, restorePerson,
  softDeletePerson, updateRelationship
} from './people-db'
import { saveCitation, saveSource } from './source-db'

function openFamily() {
  const database = openDatabase(':memory:')
  for (const id of ['a', 'b', 'c']) createPerson(database, { id, firstName: id, lastName: 'Test' })
  return database
}

const relation = { id: '', type: 'parent_child' as const, fromPersonId: 'a', toPersonId: 'b', status: 'active' as const }

describe('Beziehungen in der Datenbank', () => {
  it('ändert die Art und vertauscht Elternteil und Kind', () => {
    const database = openFamily()
    const { id } = addRelationship(database, relation)
    updateRelationship(database, { ...relation, id, type: 'adoptive_parent_child' })
    updateRelationship(database, { ...relation, id, type: 'foster_parent_child', fromPersonId: 'b', toPersonId: 'a' })
    expect(listRelationships(database)).toMatchObject([
      { id, type: 'foster_parent_child', fromPersonId: 'b', toPersonId: 'a' }
    ])
    addRelationship(database, { ...relation, toPersonId: 'c' })
    updateRelationship(database, { ...relation, id, type: 'partner', marriage: { date: '1900' } })
    expect(() => addRelationship(database, { ...relation, type: 'partner', fromPersonId: 'b', toPersonId: 'a' }))
      .toThrow('bereits vorhanden')
    expect(() => updateRelationship(database, { ...relation, id })).toThrow('noch Angaben')
    updateRelationship(database, { ...relation, id, type: 'partner' })
    const source = saveSource(database, { id: '', title: 'Buch' })
    saveCitation(database, { id: '', sourceId: source.id, relationshipId: id, fact: 'general' })
    expect(() => updateRelationship(database, { ...relation, id })).toThrow('noch Angaben')
    database.close()
  })

  it('legt eine neue Person nur zusammen mit ihrer Beziehung an', () => {
    const database = openFamily()
    const created = addRelationship(database, { ...relation, toPersonId: '' }, { id: 'egal', firstName: 'Neu', lastName: '' })
    expect(listPeople(database).find((person) => person.id === created.toPersonId)).toMatchObject({ firstName: 'Neu' })
    expect(() => addRelationship(database, { ...relation, fromPersonId: 'fehlt', toPersonId: '' },
      { id: '', firstName: 'Verwaist', lastName: '' })).toThrow('nicht gefunden')
    expect(() => addRelationship(database, relation, { id: '', firstName: 'Zuviel', lastName: '' })).toThrow('Genau eine')
    expect(listPeople(database)).toHaveLength(4)
    database.close()
  })

  it('listet entfernte Personen und holt sie samt Beziehung zurück', () => {
    const database = openFamily()
    addRelationship(database, relation)
    softDeletePerson(database, 'b')
    expect(listDeletedPeople(database)).toMatchObject([{ id: 'b', firstName: 'b', deletedAt: expect.any(String) }])
    expect(listRelationships(database)).toEqual([])
    restorePerson(database, 'b')
    expect(listDeletedPeople(database)).toEqual([])
    expect(listRelationships(database)).toHaveLength(1)
    database.close()
  })
})

describe('Export mit Verlusten', () => {
  it('verlangt eine Bestätigung und schreibt vorher nichts', async () => {
    const text = '0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I5@ INDI\n1 NAME Anna /Test/\n1 BIRT\n2 DATE 1900\n3 PHRASE Ostern\n0 TRLR'
    const database = openDatabase(':memory:')
    const { people, relationships, mapping } = prepareImport('t', text, false, {}, {
      people: [], relationships: [], findKnown: () => new Map()
    })
    importGedcomRecords(database, people, relationships, {
      fileName: 't', version: '7.0', bytes: Buffer.from(text), mapping, sources: parseSources(text)
    })
    const directory = mkdtempSync(join(tmpdir(), 'ancestry-export-test-'))
    try {
      const options = { version: '5.5.1' as const, privatePeople: 'include' as const }
      expect(checkGedcomExport(database, options).losses).toMatchObject([{ path: 'INDI.BIRT.DATE.PHRASE', count: 1 }])
      expect(checkGedcomExport(database, { ...options, version: '7.0' }).losses).toEqual([])
      const path = join(directory, 'x.ged')
      await expect(exportGedcomFile(database, path, options)).rejects.toThrow('ausdrücklich')
      expect(readdirSync(directory)).toEqual([])
      expect(await exportGedcomFile(database, path, options, true)).toMatchObject({ people: 1 })
      expect(() => checkGedcomExport(database, { ...options, branch: { personId: 'fehlt', direction: 'ancestors' } }))
        .toThrow('nicht gefunden')
      expect(() => assertExportOptions({ ...options, branch: { personId: 'x', direction: 'alle' as 'ancestors' } }))
        .toThrow('ungültig')
    } finally {
      rmSync(directory, { recursive: true, force: true })
      database.close()
    }
  })
})
