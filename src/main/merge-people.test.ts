import type Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { decodeGedcom, prepareImport } from '../shared/gedcom-import'
import { parseMedia } from '../shared/gedcom-media'
import { parseSources } from '../shared/gedcom-sources'
import { newState, project } from '../shared/sync-merge'
import type { Version } from '../shared/sync-merge'
import type { MergeChoices, Person, Relationship } from '../shared/types'
import { openDatabase } from './database'
import { findKnownPeople } from './gedcom-dedup'
import { checkGedcomExport, exportGedcomFile } from './gedcom-export-service'
import { linkMedia, listMedia, saveMedia } from './media-db'
import { findMergeProblem, mergePeople, undoMerge } from './merge-people'
import {
  addRelationship, createPerson, importGedcomRecords, listDeletedPeople, listPeople, listRelationships, removeRelationship,
  softDeletePerson, updatePerson, updateRelationship
} from './people-db'
import { listSourceRecords, saveCitation, saveSource } from './source-db'
import { describeConflicts } from './sync-conflicts'
import { exportPackages, listConflicts, resolveDeletion } from './sync-db'
import { exchange, expectValid, openDevices, snapshot } from './sync-test-devices'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

type Data = Database.Database

const add = (database: Data, id: string, more: Partial<Person> = {}): string =>
  createPerson(database, { id, firstName: id, lastName: 'Muster', ...more }).id
const link = (
  database: Data, type: Relationship['type'], fromPersonId: string, toPersonId: string, more: Partial<Relationship> = {}
): Relationship => addRelationship(database, { id: '', type, fromPersonId, toPersonId, status: 'unknown', ...more })
const find = (database: Data, id: string): Person => listPeople(database).find((person) => person.id === id)!

/** Alles Sichtbare; Zeitpunkte und entfernte Zeilen zählen nicht. */
const visible = (database: Data): unknown => ({
  people: listPeople(database), relationships: listRelationships(database), sources: listSourceRecords(database),
  media: listMedia(database), deleted: listDeletedPeople(database).map(({ id }) => id)
})

/** „a“ und „b“ sind dieselbe Person mit teils verschiedenen, teils sich ergänzenden Angaben. */
function family(database: Data): void {
  for (const id of ['vater', 'mutter', 'frau', 'kind', 'kind2']) add(database, id)
  add(database, 'a', {
    firstName: 'Anna', birthDate: '1900', notes: 'Notiz A', sex: 'U', callName: 'Anna',
    names: [{ id: 'na', firstName: 'Anna', lastName: 'Ehe', type: 'married' }],
    events: [{ id: 'ea', type: 'OCCU', value: 'Bäcker' }]
  })
  add(database, 'b', {
    firstName: 'Anne', birthDate: '1901', birthPlace: 'Ulm', birthPlaceAccuracy: 'uncertain', notes: 'Notiz B', sex: 'F',
    death: { date: '1970' }, nickname: 'Anni', private: true,
    names: [{ id: 'nb', firstName: 'Anna', lastName: 'Ehe', type: 'married' }],
    events: [{ id: 'eb', type: 'OCCU', value: 'Bäcker' }, { id: 'eb2', type: 'RESI', value: 'Bonn' }]
  })
  link(database, 'parent_child', 'vater', 'a')
  link(database, 'parent_child', 'vater', 'b')
  link(database, 'parent_child', 'mutter', 'b')
  link(database, 'parent_child', 'a', 'kind')
  link(database, 'adoptive_parent_child', 'b', 'kind2')
  link(database, 'partner', 'a', 'frau', { marriage: { date: '1920' }, notes: 'Ehe A' })
  const partner = link(database, 'partner', 'frau', 'b', {
    status: 'ended', marriage: { place: 'Kiel' }, divorce: { date: '1930' }, notes: 'Ehe B',
    events: [{ id: 'ep', type: 'ENGA', date: '1919' }]
  })
  const source = saveSource(database, { id: '', title: 'Kirchenbuch' })
  const medium = saveMedia(database, { id: '', title: 'Bild', file: 'bild.jpg' })
  const cite = (more: object): unknown => saveCitation(database, { id: '', sourceId: source.id, fact: 'general', ...more })
  cite({ personId: 'a', fact: 'birth', page: '1' })
  cite({ personId: 'b', fact: 'birth', page: '1' })
  cite({ personId: 'b', fact: 'name', page: '2' })
  cite({ personId: 'b', fact: 'event', detailId: 'eb2' })
  cite({ personId: 'b', fact: 'event', detailId: 'eb', page: '3' })
  cite({ relationshipId: partner.id, fact: 'marriage' })
  linkMedia(database, { mediaId: medium.id, personId: 'a' })
  linkMedia(database, { mediaId: medium.id, personId: 'b' })
  linkMedia(database, { mediaId: medium.id, relationshipId: partner.id })
}

const choices: MergeChoices = { name: 'first', birthDate: 'second' }

describe('Personen zusammenführen', () => {
  it('vereint alle Angaben, ohne etwas zu verdoppeln oder zu verlieren', () => {
    const database = openDatabase(':memory:')
    family(database)
    expect(mergePeople(database, 'a', 'b', choices)).toEqual({ personId: 'a', removedId: 'b' })
    const person = find(database, 'a')
    expect(person).toMatchObject({
      firstName: 'Anna', birthDate: '1901', birthPlace: 'Ulm', birthPlaceAccuracy: 'uncertain', sex: 'F', callName: 'Anna',
      nickname: 'Anni', death: { date: '1970' }, notes: 'Notiz A\n\nNotiz B', private: true
    })
    expect(person.names!.map((name) => `${name.firstName} ${name.lastName}`)).toEqual(['Anna Ehe', 'Anne Muster'])
    expect(person.events!.map((event) => event.value)).toEqual(['Bäcker', 'Bonn'])

    const relationships = listRelationships(database)
    expect(relationships.map((entry) => `${entry.type} ${entry.fromPersonId}-${entry.toPersonId}`).sort()).toEqual([
      'adoptive_parent_child a-kind2', 'parent_child a-kind', 'parent_child mutter-a', 'parent_child vater-a',
      'partner a-frau'
    ])
    const partner = relationships.find(({ type }) => type === 'partner')!
    expect(partner).toMatchObject({
      status: 'ended', marriage: { date: '1920', place: 'Kiel' }, divorce: { date: '1930' }, notes: 'Ehe A\n\nEhe B'
    })
    expect(partner.events).toMatchObject([{ type: 'ENGA', date: '1919' }])

    const { citations } = listSourceRecords(database)
    const otherName = person.names!.find((name) => name.firstName === 'Anne')!
    expect(citations.filter(({ personId }) => personId === 'a').map(({ fact, page, detailId }) => [fact, page, detailId]))
      .toEqual([
        ['birth', '1', undefined], ['name', '2', otherName.id], ['event', undefined, person.events![1].id],
        ['event', '3', 'ea']
      ])
    expect(citations.filter(({ relationshipId }) => relationshipId === partner.id)).toHaveLength(1)
    expect(listMedia(database).links.map((entry) => entry.personId ?? entry.relationshipId)).toEqual(['a', partner.id])
    expect(listDeletedPeople(database)).toMatchObject([{ id: 'b', mergedInto: 'a' }])
    expectValid(database)
  })

  it('stellt beim Rückgängigmachen genau den früheren Stand her', () => {
    const database = openDatabase(':memory:')
    family(database)
    const before = visible(database)
    for (const choice of ['first', 'second'] as const) {
      mergePeople(database, 'b', 'a', { name: choice, birthDate: choice })
      expect(undoMerge(database, 'b')).toBe(true)
      expect(visible(database)).toEqual(before)
      expectValid(database)
    }
  })

  it('behält beim Rückgängigmachen, was seither geändert wurde', () => {
    const database = openDatabase(':memory:')
    family(database)
    mergePeople(database, 'a', 'b', choices)
    const person = find(database, 'a')
    updatePerson(database, {
      ...person, birthDate: '1902',
      events: person.events!.map((event) => event.value === 'Bonn' ? { ...event, value: 'Köln' } : event)
    })
    const adoption = listRelationships(database).find(({ type }) => type === 'partner')!
    updateRelationship(database, { ...adoption, notes: 'Neu' })
    undoMerge(database, 'b')
    expect(find(database, 'a')).toMatchObject({ birthDate: '1902', firstName: 'Anna', notes: 'Notiz A' })
    expect(find(database, 'a').birthPlace).toBe('Ulm')
    expect(find(database, 'a').events!.map(({ value }) => value)).toEqual(['Bäcker', 'Köln'])
    expect(find(database, 'b').events!.map(({ value }) => value)).toEqual(['Bäcker', 'Bonn'])
    expect(listRelationships(database).find(({ id }) => id === adoption.id)!.notes).toBe('Neu')
    expectValid(database)
  })

  it('verlangt bei jedem Widerspruch eine Entscheidung und ändert sonst nichts', () => {
    const database = openDatabase(':memory:')
    family(database)
    const before = visible(database)
    expect(() => mergePeople(database, 'a', 'b', { name: 'first' })).toThrow('Geburtsdatum')
    expect(() => mergePeople(database, 'a', 'b', { name: 'x' as 'first', birthDate: 'first' })).toThrow('Name')
    expect(visible(database)).toEqual(before)
  })

  it('lehnt unmögliche Paare ab', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b', 'c', 'd']) add(database, id)
    link(database, 'parent_child', 'a', 'b')
    link(database, 'parent_child', 'b', 'c')
    expect(findMergeProblem(database, 'a', 'a')).toContain('verschiedene')
    expect(findMergeProblem(database, 'a', 'x')).toContain('nicht mehr vorhanden')
    expect(findMergeProblem(database, 'b', 'a')).toContain('Beziehung eingetragen')
    expect(findMergeProblem(database, 'c', 'a')).toContain('Vorfahr')
    expect(findMergeProblem(database, 'a', 'd')).toBeNull()
    expect(() => mergePeople(database, 'a', 'c', { name: 'first' })).toThrow('Vorfahr')
  })

  it('bewahrt widersprüchliche Heiraten nebeneinander', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b', 'c']) add(database, id, { firstName: 'Gleich' })
    link(database, 'partner', 'a', 'c', { marriage: { date: '1920' } })
    link(database, 'partner', 'b', 'c', { marriage: { date: '1921', place: 'Ulm' } })
    const before = visible(database)
    mergePeople(database, 'a', 'b', {})
    const [partner, ...others] = listRelationships(database)
    expect(others).toEqual([])
    expect(partner.marriage).toMatchObject({ date: '1920' })
    expect(partner.events).toMatchObject([{ type: 'MARR', date: '1921', place: 'Ulm' }])
    undoMerge(database, 'b')
    expect(visible(database)).toEqual(before)
  })

  it('behindert spätere Beziehungen nicht durch den entfernten Eintrag', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b', 'c']) add(database, id, { firstName: 'Gleich' })
    link(database, 'parent_child', 'c', 'b')
    mergePeople(database, 'a', 'b', {})
    const [moved] = listRelationships(database)
    updateRelationship(database, { ...moved, fromPersonId: 'a', toPersonId: 'c' })
    undoMerge(database, 'b')
    expect(listRelationships(database).map((entry) => `${entry.fromPersonId}-${entry.toPersonId}`).sort()).toEqual(['a-c', 'c-b'])
  })

  it('nimmt nichts zurück, wenn dadurch jemand sein eigener Vorfahr würde', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b', 'c', 'd']) add(database, id, { firstName: 'Gleich' })
    link(database, 'parent_child', 'c', 'b')
    link(database, 'parent_child', 'b', 'd')
    mergePeople(database, 'a', 'b', {})
    removeRelationship(database, listRelationships(database).find(({ fromPersonId }) => fromPersonId === 'c')!.id)
    link(database, 'parent_child', 'd', 'c')
    const before = visible(database)
    expect(() => undoMerge(database, 'b')).toThrow('eigener Vorfahr')
    expect(visible(database)).toEqual(before)
  })

  it('führt mehrere Einträge nacheinander zusammen und nimmt sie nur in umgekehrter Folge zurück', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b', 'c', 'kind']) add(database, id, { firstName: 'Gleich' })
    link(database, 'parent_child', 'c', 'kind')
    const before = visible(database)
    mergePeople(database, 'b', 'c', {})
    mergePeople(database, 'a', 'b', {})
    expect(listRelationships(database)).toMatchObject([{ fromPersonId: 'a', toPersonId: 'kind' }])
    expect(() => undoMerge(database, 'c')).toThrow('inzwischen selbst zusammengeführt')
    undoMerge(database, 'b')
    undoMerge(database, 'c')
    expect(visible(database)).toEqual(before)
  })

  it('unterscheidet gewöhnlich entfernte Personen', () => {
    const database = openDatabase(':memory:')
    for (const id of ['a', 'b']) add(database, id, { firstName: 'Gleich' })
    softDeletePerson(database, 'a')
    expect(undoMerge(database, 'a')).toBe(false)
    expect(listDeletedPeople(database)[0].mergedInto).toBeUndefined()
  })
})

const file = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Anna /Muster/
1 REFN 111
1 OCCU Bäcker
2 AGNC Rathaus
0 @I2@ INDI
1 NAME Anna /Muster/
2 NPFX Dr.
1 REFN 222
1 FAMS @F1@
1 RESI Bonn
2 AGNC Meldeamt
2 SOUR @S1@
3 EVEN CENS
0 @I3@ INDI
1 NAME Karl /Muster/
1 FAMS @F1@
0 @F1@ FAM
1 HUSB @I3@
1 WIFE @I2@
1 NCHI 3
1 MARR
2 DATE 1920
2 AGNC Standesamt
1 ENGA
2 DATE 1919
2 AGNC Pfarramt
0 @S1@ SOUR
1 TITL Buch
0 TRLR
`

describe('Zusammengeführte Personen aus GEDCOM-Dateien', () => {
  function importFile(database: Data): Map<string, string> {
    const bytes = Buffer.from(file)
    const text = decodeGedcom(bytes)
    const prepared = prepareImport('x.ged', text, true, {}, { people: [], relationships: [], findKnown: () => new Map() })
    importGedcomRecords(database, prepared.people, prepared.relationships, {
      fileName: 'x.ged', version: '7.0', bytes, mapping: prepared.mapping, sources: parseSources(text), media: parseMedia(text)
    })
    return new Map(prepared.mapping.map(({ sourceId, personId }) => [sourceId, personId]))
  }

  it('gibt beim Export auch weiter, was nur in der Datei der entfernten Person stand', async () => {
    const database = openDatabase(':memory:')
    const ids = importFile(database)
    mergePeople(database, ids.get('@I1@')!, ids.get('@I2@')!, {})
    const folder = mkdtempSync(join(tmpdir(), 'bonsai-'))
    try {
      const path = join(folder, 'x.ged')
      const options = { version: '7.0', privatePeople: 'include' } as const
      const { losses } = checkGedcomExport(database, options)
      await exportGedcomFile(database, path, options, true)
      const text = readFileSync(path, 'utf8')
      for (const part of ['REFN 111', 'REFN 222', 'AGNC Rathaus', 'AGNC Meldeamt', 'EVEN CENS', 'NCHI 3', 'AGNC Standesamt',
        'AGNC Pfarramt']) expect(text.split(part), part).toHaveLength(2)
      // Der Namenszusatz stand beim nicht maßgeblichen Eintrag; er wird mitgegeben oder als Verlust genannt.
      expect(text.includes('Dr.') || losses.some(({ path }) => path === 'INDI.NAME.NPFX')).toBe(true)
    } finally {
      rmSync(folder, { recursive: true })
    }
  })

  it('erkennt beide Einträge bei einem erneuten Import wieder', () => {
    const database = openDatabase(':memory:')
    const ids = importFile(database)
    const { personId } = mergePeople(database, ids.get('@I1@')!, ids.get('@I2@')!, {})
    const incoming = ['@I1@', '@I2@', '@I3@'].map((id) =>
      ({ id, firstName: id === '@I3@' ? 'Karl' : 'Anna', lastName: 'Muster' }))
    const known = findKnownPeople(database, incoming)
    expect([known.get('@I1@')?.personId, known.get('@I2@')?.personId]).toEqual([personId, personId])
  })
})

describe('Zusammenführen mit Geräteabgleich', () => {
  it('kommt auf dem anderen Gerät gleich an und lässt sich dort zurücknehmen', () => {
    const devices = openDevices(2, family)
    const before = visible(devices[1])
    mergePeople(devices[0], 'a', 'b', choices)
    exchange(devices)
    expect(snapshot(devices[1])).toEqual(snapshot(devices[0]))
    expect(listConflicts(devices[1])).toEqual([])
    undoMerge(devices[1], 'b')
    exchange(devices)
    expect(snapshot(devices[1])).toEqual(snapshot(devices[0]))
    expect(visible(devices[0])).toEqual(before)
    devices.forEach(expectValid)
  })

  it('verdoppelt nichts, wenn beide Geräte dieselben Personen zusammenführen', () => {
    const devices = openDevices(2, family)
    mergePeople(devices[0], 'a', 'b', choices)
    const once = visible(devices[0])
    mergePeople(devices[1], 'b', 'a', { name: 'second', birthDate: 'first' })
    exchange(devices)
    expect(snapshot(devices[1])).toEqual(snapshot(devices[0]))
    expect(listConflicts(devices[0])).toEqual([])
    expect(visible(devices[1])).toEqual(once)
  })

  it('verliert keine gleichzeitige Änderung am entfernten Eintrag', () => {
    const devices = openDevices(2, family)
    mergePeople(devices[0], 'a', 'b', choices)
    updatePerson(devices[1], { ...find(devices[1], 'b'), events: [...find(devices[1], 'b').events!, { id: 'neu', type: 'RELI', value: 'ev.' }] })
    exchange(devices)
    expect(listConflicts(devices[0])).toEqual([{ kind: 'deleted', table: 'people', id: 'b' }])
    // Erneutes Zusammenführen übernimmt den Nachtrag und erledigt die Frage.
    mergePeople(devices[0], 'a', 'b', { name: 'first' , birthDate: 'first' })
    exchange(devices)
    for (const device of devices) {
      expect(listConflicts(device)).toEqual([])
      expect(find(device, 'a').events!.map(({ value }) => value)).toEqual(['Bäcker', 'Bonn', 'ev.'])
      expectValid(device)
    }
    undoMerge(devices[1], 'b')
    exchange(devices)
    expect(find(devices[0], 'a')).toMatchObject({ birthDate: '1900', notes: 'Notiz A' })
    expect(find(devices[0], 'a').events!.map(({ value }) => value)).toEqual(['Bäcker'])
  })

  it('behandelt die Frage als privat, wenn die verbleibende Person privat ist', () => {
    const devices = openDevices(2, (database) => {
      add(database, 'a', { firstName: 'Gleich', private: true })
      add(database, 'b', { firstName: 'Gleich' })
    })
    mergePeople(devices[0], 'a', 'b', {})
    updatePerson(devices[1], { ...find(devices[1], 'b'), notes: 'Nachtrag' })
    exchange(devices)
    expect(describeConflicts(devices[1], listConflicts(devices[1]), String))
      .toMatchObject([{ kind: 'deleted', mergedInto: 'Gleich Muster', private: true }])
  })

  it('übernimmt beim erneuten Zusammenführen auch geänderte Einträge', () => {
    const devices = openDevices(2, family)
    mergePeople(devices[0], 'a', 'b', choices)
    const person = find(devices[1], 'b')
    updatePerson(devices[1], {
      ...person, events: person.events!.map((event) => event.value === 'Bonn' ? { ...event, value: 'Köln' } : event)
    })
    exchange(devices)
    mergePeople(devices[1], 'a', 'b', { name: 'first' })
    exchange(devices)
    expect(find(devices[0], 'a').events!.map(({ value }) => value)).toEqual(['Bäcker', 'Köln'])
    expect(snapshot(devices[1])).toEqual(snapshot(devices[0]))
  })

  it('verträgt, dass die Angaben einer Partnerschaft je Gerät zu einer anderen Beziehung kommen', () => {
    const devices = openDevices(2, (database) => {
      for (const id of ['a', 'b', 'c']) add(database, id, { firstName: 'Gleich' })
      const partner = link(database, 'partner', 'b', 'c')
      const medium = saveMedia(database, { id: '', title: 'Bild', file: 'bild.jpg' })
      linkMedia(database, { mediaId: medium.id, relationshipId: partner.id })
      const source = saveSource(database, { id: '', title: 'Kirchenbuch' })
      saveCitation(database, { id: '', sourceId: source.id, relationshipId: partner.id, fact: 'general', page: '1' })
      updateRelationship(database, { ...partner, events: [{ id: 'e', type: 'ENGA', date: '1919' }] })
    })
    link(devices[1], 'partner', 'c', 'a')
    for (const device of devices) mergePeople(device, 'a', 'b', {})
    exchange(devices)
    expect(snapshot(devices[1])).toEqual(snapshot(devices[0]))
    expect(listRelationships(devices[0])).toHaveLength(1)
    expect(listMedia(devices[0]).links).toHaveLength(1)
    // Bekannte Grenze: Ereignis und Beleg stehen hier doppelt. Gleiches auszublenden brächte die alte Fassung
    // zurück, sobald jemand die sichtbare bearbeitet.
    expect(listRelationships(devices[0])[0].events).toHaveLength(2)
    expect(listSourceRecords(devices[0]).citations).toHaveLength(2)
    devices.forEach(expectValid)
  })

  it('ordnet doppelt angelegte Kopien auf beiden Geräten gleich ein', () => {
    const devices = openDevices(2, family)
    mergePeople(devices[0], 'a', 'b', choices)
    const person = find(devices[1], 'a')
    updatePerson(devices[1], { ...person, events: [...person.events!, { id: 'neu', type: 'RELI', value: 'ev.' }] })
    exportPackages(devices[1])
    mergePeople(devices[1], 'a', 'b', choices)
    exchange(devices)
    expect(snapshot(devices[1])).toEqual(snapshot(devices[0]))
    expect(find(devices[0], 'a').events).toHaveLength(3)
  })

  it('ordnet doppelt angelegte Datensätze unabhängig davon, welches Paket zuerst eintraf', () => {
    const created = (device: string, clock: number): Version =>
      ({ info: { device, seq: 1, clock, known: {} }, position: 0, value: '["2026-12-26"]', changedAt: null })
    for (const twice of [[created('x', 1), created('y', 5)], [created('y', 5), created('x', 1)]]) {
      const state = newState()
      const person = (origin: Version[]): Map<string, Version[]> => new Map([
        ['origin', origin], ['name', [{ ...origin[0], value: '["Anna","Muster"]' }]],
        ['sex', [{ ...origin[0], value: '["U"]' }]], ['private', [{ ...origin[0], value: '[0]' }]]
      ])
      state.people.set('einmal', person([created('z', 3)]))
      state.people.set('doppelt', person(twice))
      expect([...project(state).rows.people.keys()]).toEqual(['doppelt', 'einmal'])
    }
  })

  it('stellt keine Beziehung wegen des entfernten Eintrags zurück', () => {
    const devices = openDevices(2, (database) => {
      for (const id of ['a', 'b', 'c', 'd']) add(database, id, { firstName: 'Gleich' })
      link(database, 'parent_child', 'c', 'b')
      link(database, 'parent_child', 'b', 'd')
    })
    mergePeople(devices[0], 'a', 'b', {})
    removeRelationship(devices[0], listRelationships(devices[0]).find(({ fromPersonId }) => fromPersonId === 'c')!.id)
    link(devices[0], 'parent_child', 'd', 'c')
    exchange(devices)
    for (const device of devices) {
      expect(listConflicts(device)).toEqual([])
      expect(listRelationships(device).map((entry) => `${entry.fromPersonId}-${entry.toPersonId}`).sort()).toEqual(['a-d', 'd-c'])
    }
  })

  it('behält die Person, wenn das andere Gerät gleichzeitig den verbleibenden Eintrag entfernt', () => {
    const devices = openDevices(2, (database) => ['a', 'b'].forEach((id) => add(database, id, { firstName: 'Gleich' })))
    mergePeople(devices[0], 'a', 'b', {})
    softDeletePerson(devices[1], 'a')
    exchange(devices)
    for (const device of devices) {
      expect(listPeople(device).map(({ id }) => id)).toEqual(['a'])
      expect(listConflicts(device)).toEqual([{ kind: 'deleted', table: 'people', id: 'a' }])
    }
    resolveDeletion(devices[1], 'people', 'a', true)
    exchange(devices)
    expect(listConflicts(devices[0])).toEqual([])
    devices.forEach(expectValid)
  })
})
