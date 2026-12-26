import { describe, expect, it } from 'vitest'
import { prepareImport } from '../shared/gedcom-import'
import { parseMedia } from '../shared/gedcom-media'
import { parseSources } from '../shared/gedcom-sources'
import { openDatabase } from './database'
import { listDeletedRecords, restoreRecord } from './deleted-records'
import { deleteMedia, linkMedia, listMedia, saveMedia, unlinkMedia } from './media-db'
import { checkGedcomExport } from './gedcom-export-service'
import {
  createPerson, importGedcomRecords, listPeople, listRelationships, softDeletePerson, updateRelationship, addRelationship
} from './people-db'
import { deleteCitation, deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'

function open() {
  const database = openDatabase(':memory:')
  for (const id of ['a', 'b']) createPerson(database, { id, firstName: id, lastName: 'Test' })
  const relationship = addRelationship(database,
    { id: '', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active' })
  const source = saveSource(database, { id: '', title: 'Kirchenbuch', author: 'Pfarrer' })
  return { database, relationship, source }
}

/** Zwei Löschungen in derselben Millisekunde ließen sich nicht auseinanderhalten. */
const nextMoment = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5))

describe('Gelöschte Einträge', () => {
  it('holt eine Quelle mit genau den Belegen zurück, die mit ihr gelöscht wurden', async () => {
    const { database, relationship, source } = open()
    const cite = (page: string, owner: object) =>
      saveCitation(database, { id: '', sourceId: source.id, fact: 'general', page, ...owner })
    const earlier = cite('1', { personId: 'a' })
    cite('2', { personId: 'a' })
    cite('3', { relationshipId: relationship.id })
    deleteCitation(database, earlier.id)
    await nextMoment()
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'citation', id: earlier.id, owners: ['a'] }])
    deleteSource(database, source.id)
    expect(listDeletedRecords(database)).toMatchObject([
      { kind: 'source', title: 'Kirchenbuch', detail: 'Pfarrer · Belege: 2', owners: ['a', relationship.id] }
    ])
    expect(() => restoreRecord(database, 'citation', earlier.id)).toThrow('nicht wiederhergestellt')
    restoreRecord(database, 'source', source.id)
    expect(listSourceRecords(database).citations.map(({ page }) => page)).toEqual(['2', '3'])
    restoreRecord(database, 'citation', earlier.id)
    expect(listSourceRecords(database).citations).toHaveLength(3)
    expect(listDeletedRecords(database)).toEqual([])
    expect(() => restoreRecord(database, 'source', source.id)).toThrow('nicht wiederhergestellt')
    database.close()
  })

  it('holt ein Medium ohne früher gelöste Zuordnungen zurück', async () => {
    const { database } = open()
    const media = saveMedia(database, { id: '', title: 'Foto', file: 'foto.jpg' })
    const link = linkMedia(database, { mediaId: media.id, personId: 'a' })
    linkMedia(database, { mediaId: media.id, personId: 'b' })
    unlinkMedia(database, link.id)
    await nextMoment()
    deleteMedia(database, media.id)
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'media', title: 'Foto', owners: ['b'] }])
    restoreRecord(database, 'media', media.id)
    expect(listMedia(database)).toMatchObject({ media: [{ id: media.id }], links: [{ personId: 'b' }] })
    database.close()
  })

  it('hängt nichts an eine Beziehung, die keine Partnerschaft mehr ist', () => {
    const { database, relationship, source } = open()
    const citation = saveCitation(database,
      { id: '', sourceId: source.id, fact: 'general', relationshipId: relationship.id })
    deleteCitation(database, citation.id)
    const media = saveMedia(database, { id: '', title: 'Foto', file: 'foto.jpg' })
    linkMedia(database, { mediaId: media.id, relationshipId: relationship.id })
    linkMedia(database, { mediaId: media.id, personId: 'a' })
    deleteMedia(database, media.id)
    updateRelationship(database, { ...relationship, type: 'parent_child' })
    expect(listDeletedRecords(database)).toMatchObject([{ kind: 'media', owners: ['a'] }])
    expect(() => restoreRecord(database, 'citation', citation.id)).toThrow('nicht wiederhergestellt')
    restoreRecord(database, 'media', media.id)
    expect(listMedia(database).links).toMatchObject([{ personId: 'a' }])
    database.close()
  })

  it('verbirgt Einträge, die nur zu entfernten Personen gehören', () => {
    const { database, source } = open()
    saveCitation(database, { id: '', sourceId: source.id, fact: 'general', personId: 'b' })
    deleteSource(database, source.id)
    softDeletePerson(database, 'b')
    expect(listDeletedRecords(database)).toEqual([])
    database.close()
  })

  it('verträgt sich mit einem erneuten Import derselben Datei', () => {
    const text = '0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I1@ INDI\n1 NAME Anna /Test/\n1 SOUR @S1@\n2 PAGE 5\n0 @S1@ SOUR\n1 TITL Buch\n0 TRLR'
    const database = openDatabase(':memory:')
    const load = (choices: Record<string, string>): void => {
      const { people, relationships, mapping } = prepareImport('t', text, false, choices, {
        people: listPeople(database), relationships: listRelationships(database), findKnown: () => new Map()
      })
      importGedcomRecords(database, people, relationships, {
        fileName: 't', version: '7.0', bytes: Buffer.from(text), mapping, sources: parseSources(text), media: parseMedia(text)
      })
    }
    load({})
    const [{ id }] = listSourceRecords(database).sources
    deleteSource(database, id)
    load({ '@I1@': 'new' })
    restoreRecord(database, 'source', id)
    const { sources, citations } = listSourceRecords(database)
    expect(citations).toHaveLength(2)
    expect(sources.map(({ title }) => title)).toEqual(['Buch', 'Buch'])
    expect(checkGedcomExport(database, { version: '7.0', privatePeople: 'include' }).people).toBe(2)
    load({ '@I1@': 'new' })
    expect(listSourceRecords(database).sources).toHaveLength(2)
    expect(citations.every(({ sourceId }) => sources.some((source) => source.id === sourceId))).toBe(true)
    database.close()
  })
})
