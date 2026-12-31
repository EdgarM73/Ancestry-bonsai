import type Database from 'better-sqlite3'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { children, fullText, parseGedcom, type GedcomRecord } from '../shared/gedcom'
import { prepareImport } from '../shared/gedcom-import'
import { parseMedia } from '../shared/gedcom-media'
import { parseSources } from '../shared/gedcom-sources'
import type { ExportLoss, GedcomExportOptions, GedcomExportVersion, Participant } from '../shared/types'
import { openDatabase } from './database'
import { findKnownPeople } from './gedcom-dedup'
import { createGedcomExport } from './gedcom-export'
import { linkMedia, listMedia, saveMedia } from './media-db'
import { mergePeople, undoMerge } from './merge-people'
import { createPerson, importGedcomRecords, listPeople, listRelationships, markPrivate, updatePerson } from './people-db'
import { savePortrait } from './portraits-db'
import {
  deleteParticipant, deleteRepository, listParticipants, listPlaceDetails, listRepositories, saveParticipant, savePlaceDetails, saveRepository, saveTask
} from './research-db'
import { listSourceRecords, saveCitation, saveSource } from './source-db'

const cleanUp: Array<() => void> = []
afterEach(() => { for (const close of cleanUp.splice(0).reverse()) close() })

function open(path = ':memory:'): Database.Database {
  const database = openDatabase(path)
  cleanUp.push(() => database.close())
  return database
}

function load(database: Database.Database, text: string): Database.Database {
  const { people, relationships, mapping } = prepareImport('test.ged', text, false, {}, {
    people: listPeople(database), relationships: listRelationships(database),
    findKnown: (incoming) => findKnownPeople(database, incoming)
  })
  importGedcomRecords(database, people, relationships, {
    fileName: 'test.ged', version: '7.0', bytes: Buffer.from(text), mapping, sources: parseSources(text, true), media: parseMedia(text)
  })
  return database
}

const read = (name: string): string => readFileSync(`test/datenbank/${name}.ged`, 'utf8')
const ged = (body: string): string => `0 HEAD\n1 GEDC\n2 VERS 7.0\n${body}\n0 TRLR\n`
const write = (database: Database.Database, options: Partial<GedcomExportOptions> = {}): { text: string; losses: ExportLoss[] } =>
  createGedcomExport(database, { version: '7.0', privatePeople: 'include', ...options }, true)
const lossPaths = (losses: ExportLoss[]): Record<string, number> => Object.fromEntries(losses.map(({ path, count }) => [path, count]))
const count = (text: string, line: string): number => text.split(/\r?\n/).filter((entry) => entry === line).length

/** Der Inhalt einer Datei ohne Reihenfolge und Satzkennungen; jede Zeile steht mit ihrem Weg vom Datensatz aus. */
function contentOf(text: string): string[] {
  const roots = parseGedcom(text.replace(/^\uFEFF/, ''))
  const plain = (value: string): string => value.replace(/\s+/g, ' ').trim().toLowerCase()
  const nameOf = (record: GedcomRecord): string => {
    const [main] = record.tag === 'FAM' ? [undefined] : ['NAME', 'TITL', 'FILE'].flatMap((tag) => children(record, tag))
    const born = record.tag === 'INDI' ? children(children(record, 'BIRT')[0] ?? record, 'DATE')[0]?.value ?? '' : ''
    return `${record.tag} ${plain(main ? fullText(main) : '')}${born && ` ${born}`}`
  }
  const names = new Map(roots.flatMap((record) => record.xref ? [[record.xref, nameOf(record)] as const] : []))
  const show = (record: GedcomRecord): string => {
    const value = names.get(record.value) ?? (record.tag === 'NAME' ? plain(fullText(record)) : fullText(record))
    const parts = record.children.filter(({ tag }) => !['CONT', 'CONC'].includes(tag)).map(show).sort()
    return `${record.tag}${value && ` ${value}`}${parts.length > 0 ? ` {${parts.join('; ')}}` : ''}`
  }
  return roots.flatMap((record) => record.children.map((child) => `${names.get(record.xref ?? '') ?? record.tag} > ${show(child)}`)).sort()
}

/** Was nur in einer der beiden Listen steht. */
function difference(before: string[], after: string[]): { missing: string[]; added: string[] } {
  const without = (from: string[], other: string[]): string[] => {
    const rest = [...other]
    return from.filter((entry) => {
      const index = rest.indexOf(entry)
      if (index >= 0) rest.splice(index, 1)
      return index < 0
    })
  }
  return { missing: without(before, after), added: without(after, before) }
}

interface Reference { text: string; losses: ExportLoss[] }
const reference = JSON.parse(readFileSync('test/datenbank/export-2.9.0.json', 'utf8')) as Record<'imported' | 'merged', Record<'v7' | 'v5', Reference>>

function migrated(): Database.Database {
  const folder = mkdtempSync(join(tmpdir(), 'ancestry-export-'))
  cleanUp.push(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'baum.sqlite')
  copyFileSync('test/datenbank/a-2.9.0.sqlite', path)
  return open(path)
}

const sameArchive = ['REPO stadtarchiv ulm > ADDR Weinhof 12\n89073 Ulm', 'REPO stadtarchiv ulm > NAME stadtarchiv ulm']

describe('Export früherer Importe', () => {
  const imported = (): Database.Database => load(load(open(), read('taufbuch')), read('chronik'))
  const changes = (database: Database.Database, state: 'imported' | 'merged', version: GedcomExportVersion) => {
    const before = reference[state][version === '7.0' ? 'v7' : 'v5']
    const { text, losses } = write(database, { version })
    return { ...difference(contentOf(before.text), contentOf(text)), losses: lossPaths(losses), before: lossPaths(before.losses) }
  }

  it('enthält in 7.0 dasselbe wie mit 2.9.0; das Archiv beider Dateien steht nur einmal darin', () => {
    expect(changes(imported(), 'imported', '7.0')).toEqual({ missing: sameArchive, added: [], losses: {}, before: {} })
  })

  it('bringt nach dem Umstellen mit, was bei zusammengeführten Personen bisher verloren ging', () => {
    const karl = 'INDI karl /beispiel/ 2 MAR 1901 >'
    expect(changes(migrated(), 'merged', '7.0')).toEqual({
      missing: [
        `${karl} BIRT {DATE 2 MAR 1901; PLAC Neustadt}`, `${karl} CONF {ASSO INDI anna /muster/ {ROLE WITN}; DATE 1915; PLAC Bonn}`,
        `${karl} DEAT {DATE 1970}`, ...sameArchive
      ],
      added: [
        `${karl} BIRT {ASSO INDI frieda /nachbar/ {ROLE OTHER {PHRASE Hebamme}}; DATE 2 MAR 1901; PLAC Neustadt {MAP {LATI N54.1072; LONG E10.8158}}}`,
        // In der Datei hieß der Ort „Bonn am Rhein“.
        `${karl} CONF {ASSO INDI anna /muster/ {ROLE WITN}; DATE 1915; PLAC Bonn {MAP {LATI N50.7374; LONG E7.0982}}}`,
        `${karl} DEAT {ASSO INDI emil /geheim/ {ROLE OTHER {PHRASE Anzeigender}}; DATE 1970}`
      ],
      losses: {}, before: { 'INDI.BIRT.ASSO': 1, 'INDI.BIRT.PLAC.MAP': 1, 'INDI.DEAT.ASSO': 1 }
    })
  })

  it('verliert nach dem Umstellen auch in 5.5.1 nichts', () => {
    const { missing, added, losses } = changes(migrated(), 'merged', '5.5.1')
    const karl = 'INDI karl /beispiel/ 2 MAR 1901 >'
    expect(losses).toEqual({ 'FAM.MARR.ASSO': 2, 'INDI.BAPM.ASSO': 1, 'SOUR.REPO.CALN.MEDI': 1 })
    // Was fehlt, steht mit Zusätzen wieder unter „added“.
    expect(missing.map((line) => line.split(' {')[0])).toEqual([
      'FAM  > MARR', `${karl} BAPM`, `${karl} BIRT`, `${karl} CONF`, ...sameArchive
    ])
    expect(added).toHaveLength(8)
    expect(added).toEqual(expect.arrayContaining([
      expect.stringMatching(/^FAM {2}> MARR \{DATE 5 MAY 1925; NOTE Trauzeuge/), expect.stringContaining(`${karl} BAPM {DATE 10 MAR 1901; NOTE Pate`),
      `${karl} BIRT {DATE 2 MAR 1901; PLAC Neustadt {MAP {LATI N54.1072; LONG E10.8158}}}`,
      `${karl} CONF {DATE 1915; PLAC Bonn {MAP {LATI N50.7374; LONG E7.0982}}}`,
      `${karl} ASSO INDI anna /muster/ {RELA Zeugin bei der Konfirmation}`,
      `${karl} ASSO INDI emil /geheim/ {RELA Anzeigender beim Tod}`, `${karl} ASSO INDI frieda /nachbar/ {RELA Hebamme bei der Geburt}`,
      `${karl} ASSO INDI otto /pate/ {RELA Pate oder Patin bei der Taufe}`
    ]))
  })

  it('nennt Beteiligte in 5.5.1 bei der Person oder als Notiz', () => {
    const { missing, added, losses } = changes(imported(), 'imported', '5.5.1')
    expect(losses).toEqual({ 'FAM.MARR.ASSO': 2, 'INDI.BAPM.ASSO': 1, 'SOUR.REPO.CALN.MEDI': 1 })
    expect(missing).toHaveLength(4)
    expect(missing).toEqual(expect.arrayContaining(sameArchive))
    expect(added).toHaveLength(6)
    expect(added).toEqual(expect.arrayContaining([
      'INDI karl /beispiel/ 2 MAR 1901 > ASSO INDI otto /pate/ {RELA Pate oder Patin bei der Taufe}',
      'INDI karl /beispiel/ 1901 > ASSO INDI anna /muster/ {RELA Zeugin bei der Konfirmation}',
      expect.stringContaining('NOTE Trauzeuge oder Trauzeugin: Otto Pate; NOTE Zeuge oder Zeugin: Frieda Nachbar'),
      expect.stringContaining('NOTE Pate oder Patin: Berta Ohneeintrag\nAus Ulm')
    ]))
  })

  it.each(['7.0', '5.5.1'] as const)('ergibt nach erneutem Import und Export dasselbe (%s)', (version) => {
    const once = write(imported(), { version }).text
    // Notizen einer Heirat stehen nach dem Import beim Paar; in 5.5.1 zählt deshalb erst der zweite Durchgang.
    const first = version === '7.0' ? once : write(load(open(), once), { version }).text
    const second = write(load(open(), first), { version }).text
    expect(difference(contentOf(first), contentOf(second))).toEqual({ missing: [], added: [] })
  })
})

const family = ged(`0 @I1@ INDI
1 NAME Karl /Beispiel/
1 BIRT
2 PLAC Neustadt
3 MAP
4 LATI N1
4 LONG E1
1 BAPM
2 DATE 1901
2 PLAC Neustadt
3 MAP
4 LATI S2.5
4 LONG W2
2 ASSO @I2@
3 ROLE GODP
3 SOUR @S1@
2 ASSO @I3@
3 ROLE GODP
4 PHRASE Patin
3 _EIGEN Zusatz
2 ASSO @VOID@
3 PHRASE Eva Fremd
3 ROLE WITN
2 ASSO @I2@
3 ROLE CLERGY
2 ASSO @I3@
3 ROLE FATH
1 RESI
2 PLAC Neustadt
0 @I2@ INDI
1 NAME Otto /Pate/
1 SEX M
0 @I3@ INDI
1 NAME Frieda /Patin/
0 @S1@ SOUR
1 TITL Kirchenbuch
1 REPO @R1@
2 CALN KB 1
3 MEDI BOOK
2 NOTE Saal 2
1 REPO @R2@
0 @R1@ REPO
1 NAME Kreisarchiv
1 ADDR
2 ADR1 Hauptstraße 1
2 CITY Ulm
1 PHON 123
0 @R2@ REPO
1 NAME Landesarchiv`)

describe('Was in der Datenbank steht, kommt genau einmal in die Datei', () => {
  const all = (database: Database.Database): Participant[] => listParticipants(database)

  it('fünf Beteiligte, zwei Archive und Koordinaten kommen unverändert zurück', () => {
    const database = load(open(), family)
    expect(all(database)).toHaveLength(5)
    expect(listRepositories(database)).toMatchObject([{ name: 'Kreisarchiv', address: 'Hauptstraße 1\nUlm' }])
    const { text, losses } = write(database)
    expect(losses).toEqual([])
    const own = contentOf(text).filter((line) => !/^(HEAD|INDI .* > (FAM|NAME))/.test(line))
    expect(own).toEqual(contentOf(family).filter((line) => !/^(HEAD|INDI .* > (FAM|NAME))/.test(line)))
  })

  it('Gelöschtes erscheint nicht wieder, Geändertes behält seine Zusätze', () => {
    const database = load(open(), family)
    const [otto, frieda, eva] = all(database)
    deleteParticipant(database, otto.id)
    saveParticipant(database, { ...frieda, role: 'witness', roleText: undefined, notes: 'neu' })
    saveParticipant(database, { ...eva, name: 'Eva Bekannt' })
    const { text } = write(database)
    expect(text).not.toContain('Eva Fremd')
    expect(count(text, '2 ASSO @I2@')).toBe(1)
    expect(text.replace(/\r/g, '')).toContain('2 ASSO @I3@\n3 ROLE WITN\n3 NOTE neu\n3 _EIGEN Zusatz')
    expect(text.replace(/\r/g, '')).toContain('2 ASSO @VOID@\n3 PHRASE Eva Bekannt\n3 ROLE WITN')
    const [archive] = listRepositories(database)
    saveRepository(database, { ...archive, name: 'Stadtarchiv', address: 'Weinhof' })
    const changed = write(database).text.replace(/\r/g, '')
    expect(changed).toContain('1 NAME Stadtarchiv\n1 ADDR Weinhof\n1 PHON 123')
    expect(changed).toContain('2 CALN KB 1\n3 MEDI BOOK\n2 NOTE Saal 2')
    deleteRepository(database, archive.id)
    const without = write(database).text
    for (const gone of ['Stadtarchiv', 'Kreisarchiv', '1 PHON 123']) expect(without).not.toContain(gone)
    expect(without).toContain('Landesarchiv')
  })

  it.each<GedcomExportVersion>(['7.0', '5.5.1'])('eigene, umbenannte und abgewählte Archive kommen in %s richtig zurück', (version) => {
    const database = load(open(), family)
    const [imported] = listRepositories(database)
    saveRepository(database, { ...imported, name: 'Archiv des Kreises', url: 'https://archiv.example.org', notes: 'Nur nach Anmeldung' })
    const own = saveRepository(database, { id: '', name: 'Pfarrarchiv', address: 'Kirchplatz 1\nUlm' })
    const [source] = listSourceRecords(database).sources
    const second = saveSource(database, { id: '', title: 'Chronik', repositoryId: own.id, callNumber: 'C 5' })
    const roundTrip = (): { archives: unknown[]; sources: unknown[]; text: string } => {
      const { text } = write(database, { version })
      const copy = load(open(), text)
      const names = new Map(listRepositories(copy).map(({ id, name }) => [id, name]))
      return {
        text, archives: listRepositories(copy).map(({ id: _, ...entry }) => entry),
        sources: listSourceRecords(copy).sources.map(({ title, repositoryId, callNumber }) => [title, names.get(repositoryId ?? ''), callNumber])
      }
    }
    const first = roundTrip()
    expect(first.archives).toEqual([
      { name: 'Archiv des Kreises', address: 'Hauptstraße 1\nUlm', url: 'https://archiv.example.org', notes: 'Nur nach Anmeldung' },
      { name: 'Pfarrarchiv', address: 'Kirchplatz 1\nUlm' }
    ])
    expect(first.sources).toEqual([['Chronik', 'Pfarrarchiv', 'C 5'], [source.title, 'Archiv des Kreises', 'KB 1']])
    for (const line of ['1 NAME Archiv des Kreises', '1 NAME Pfarrarchiv']) expect(count(first.text, line), line).toBe(1)

    saveSource(database, { ...source, repositoryId: '', callNumber: '' })
    saveSource(database, { ...second, repositoryId: '', callNumber: 'C 6' })
    const unlinked = roundTrip()
    expect(count(unlinked.text, '1 NAME Archiv des Kreises')).toBe(1)
    expect(unlinked.text).not.toMatch(/KB 1\b/)
    expect(unlinked.sources).toEqual([['Chronik', undefined, 'C 6'],
      // Das zweite Archiv aus der Datei führt die App nicht, es bleibt aber erhalten.
      [source.title, 'Landesarchiv', undefined]])
    deleteRepository(database, imported.id)
    const then = roundTrip()
    expect(then.text).not.toMatch(/Archiv des Kreises|Kreisarchiv|KB 1\b|C 5/)
    expect(count(then.text, '2 CALN C 6')).toBe(1)
  })

  it('ein abgewähltes Archiv kommt mit einer weiteren Datei zur selben Quelle nicht zurück', () => {
    const database = load(open(), family)
    const [source] = listSourceRecords(database).sources
    saveSource(database, { ...source, repositoryId: '', callNumber: '' })
    const again = '0 @S1@ SOUR\n1 TITL Kirchenbuch\n1 REPO @R1@\n2 CALN KB 1\n0 @R1@ REPO\n1 NAME Kreisarchiv\n1 ADDR Hauptstraße 1\n2 CONT Ulm'
    load(database, ged(`0 @I1@ INDI\n1 NAME Rosa /Neu/\n1 BIRT\n2 SOUR @S1@\n${again}`))
    expect(listPeople(database).map(({ firstName }) => firstName)).toContain('Rosa')
    expect(listSourceRecords(database).sources).toEqual([{ id: source.id, title: source.title }])
    expect(listRepositories(database)).toHaveLength(1)
  })

  it('entfernte Koordinaten kommen mit einer weiteren Datei zum selben Ort nicht zurück', () => {
    const place = '1 BIRT\n2 PLAC Hausen\n3 MAP\n4 LATI N1\n4 LONG E1'
    const database = load(open(), ged(`0 @I1@ INDI\n1 NAME Karl /Beispiel/\n${place}`))
    expect(listPlaceDetails(database)).toEqual([{ name: 'Hausen', latitude: 1, longitude: 1 }])
    savePlaceDetails(database, { name: 'Hausen' })
    load(database, ged(`0 @I1@ INDI\n1 NAME Rosa /Neu/\n${place}`))
    expect(listPlaceDetails(database)).toEqual([{ name: 'Hausen' }])
  })

  it('eine Signatur ohne Archiv behält ihre Zusätze', () => {
    const file = ged('0 @I1@ INDI\n1 NAME Karl\n0 @S1@ SOUR\n1 TITL Chronik\n1 REPO @VOID@\n2 CALN C 6\n3 MEDI BOOK')
    const database = load(open(), file)
    expect(listRepositories(database)).toEqual([])
    expect(listSourceRecords(database).sources).toMatchObject([{ title: 'Chronik', callNumber: 'C 6' }])
    expect(contentOf(write(database).text)).toContain('SOUR chronik > REPO @VOID@ {CALN C 6 {MEDI BOOK}}')
    saveSource(database, { ...listSourceRecords(database).sources[0], callNumber: '' })
    expect(write(database).text).not.toContain('REPO')
  })

  it('zwei gleichnamige Orte behalten ihre Koordinaten; eigene gelten überall, wo keine eigenen Angaben stehen', () => {
    const database = load(open(), family)
    const mapsOf = (): string[] => contentOf(write(database).text).flatMap((line) => line.match(/> (?:BIRT|BAPM|RESI).*?LATI [NS][\d.]+/) ?? [])
      .map((line) => line.replace(/> (\w+).*LATI /, '$1 '))
    // Beim Wohnort steht nichts, denn welcher der beiden Orte gemeint ist, sagt die Datei nicht.
    expect(mapsOf()).toEqual(['BAPM S2.5', 'BIRT N1'])
    savePlaceDetails(database, { name: 'Neustadt', latitude: 50, longitude: 8 })
    expect(mapsOf()).toEqual(['BAPM S2.5', 'BIRT N50', 'RESI N50'])
    savePlaceDetails(database, { name: 'Neustadt' })
    expect(mapsOf()).toEqual(['BAPM S2.5'])
  })

  it('auch nach einem geänderten Ort steht dort höchstens eine Angabe', () => {
    const database = load(open(), family)
    const karl = listPeople(database).find(({ firstName }) => firstName === 'Karl')!
    savePlaceDetails(database, { name: 'Bonn', latitude: 50.7, longitude: 7.1 })
    updatePerson(database, { ...karl, birthPlace: 'Bonn' })
    const { text } = write(database)
    expect(contentOf(text)).toContain('INDI karl /beispiel/ > BIRT {PLAC Bonn {MAP {LATI N50.7; LONG E7.1}}}')
    expect(text).not.toContain('N1\r')
  })

  it('Beteiligte zusammengeführter Personen stehen einmal da, auch nach dem Trennen', () => {
    const database = load(open(), family)
    const [karl, otto, frieda] = listPeople(database)
    mergePeople(database, frieda.id, otto.id, { name: 'first' })
    expect(write(database).text.match(/^2 ASSO /gm)).toHaveLength(5)
    undoMerge(database, otto.id)
    const twin = createPerson(database, { id: '', firstName: 'Karl', lastName: 'Beispiel' })
    mergePeople(database, twin.id, karl.id, {})
    const { text, losses } = write(database)
    expect(text.match(/^2 ASSO /gm)).toHaveLength(5)
    expect(text).toContain('3 _EIGEN Zusatz')
    expect(lossPaths(losses)).toEqual({})
  })
})

describe('Neu Eingetragenes', () => {
  function prepare(): { database: Database.Database; ids: Record<'kind' | 'patin' | 'geheim', string> } {
    const database = open()
    const add = (firstName: string, more: object = {}): string => createPerson(database, { id: '', firstName, lastName: 'Muster', ...more }).id
    const ids = {
      kind: add('Kind', { birthDate: '1900', birthPlace: 'Ulm', events: [{ id: 'taufe', type: 'BAPM', date: '1900' }] }),
      patin: add('Patin', { sex: 'F' }), geheim: add('GEHEIM', { private: true })
    }
    const take = (more: Partial<Participant>): unknown => saveParticipant(database, { id: '', fact: 'event', role: 'godparent', ...more })
    take({ personId: ids.kind, detailId: 'taufe', participantId: ids.patin, notes: 'Tante' })
    take({ personId: ids.kind, detailId: 'taufe', participantId: ids.geheim })
    take({ personId: ids.geheim, fact: 'birth', participantId: ids.patin, notes: 'GEHEIM' })
    return { database, ids }
  }

  it('Pate, Archiv, Koordinaten und Bilder stehen an ihrer Stelle', () => {
    const { database, ids } = prepare()
    const archive = saveRepository(database, { id: '', name: 'Kreisarchiv', url: 'https://archiv.example' })
    const source = saveSource(database, { id: '', title: 'Kirchenbuch', repositoryId: archive.id, callNumber: 'KB 1' })
    const citation = saveCitation(database, { id: '', sourceId: source.id, personId: ids.kind, fact: 'birth', page: '7' })
    const medium = saveMedia(database, { id: '', title: 'Bild', file: 'bild.jpg' })
    for (const target of [
      { personId: ids.kind }, { personId: ids.kind, fact: 'event' as const, detailId: 'taufe' },
      { personId: ids.kind, citationId: citation.id }, { sourceId: source.id }
    ]) linkMedia(database, { mediaId: medium.id, ...target })
    savePlaceDetails(database, { name: 'Ulm', latitude: 48.4, longitude: 9.99 })
    const { text, losses } = write(database)
    expect(losses).toEqual([])
    const lines = contentOf(text)
    const kind = 'INDI kind /muster/ 1900 >'
    expect(lines).toEqual(expect.arrayContaining([
      `${kind} BIRT {DATE 1900; PLAC Ulm {MAP {LATI N48.4; LONG E9.99}}; SOUR SOUR kirchenbuch {OBJE OBJE bild.jpg; PAGE 7}}`,
      `${kind} BAPM {ASSO INDI geheim /muster/ {ROLE GODP}; ASSO INDI patin /muster/ {NOTE Tante; ROLE GODP}; DATE 1900; OBJE OBJE bild.jpg}`,
      `${kind} OBJE OBJE bild.jpg`, 'SOUR kirchenbuch > OBJE OBJE bild.jpg', 'SOUR kirchenbuch > REPO REPO kreisarchiv {CALN KB 1}',
      'REPO kreisarchiv > WWW https://archiv.example'
    ]))
    const copy = load(open(), text)
    expect(listParticipants(copy)).toHaveLength(3)
    expect(listMedia(copy).links).toHaveLength(4)
    expect(listSourceRecords(copy).sources).toMatchObject([{ callNumber: 'KB 1', repositoryId: listRepositories(copy)[0].id }])
    expect(difference(contentOf(write(copy).text), lines)).toEqual({ missing: [], added: [] })
    expect(contentOf(write(database, { version: '5.5.1' }).text)).toContain(`${kind} ASSO INDI patin /muster/ {NOTE Tante; RELA Patin bei der Taufe}`)
  })

  it.each(['7.0', '5.5.1'] as const)('private Personen fehlen auch als Beteiligte, in Notizen und im Bericht (%s)', (version) => {
    const { database, ids } = prepare()
    const pair = load(database, ged(`0 @I1@ INDI\n1 NAME A /Paar/\n0 @I2@ INDI\n1 NAME B /Paar/\n0 @I3@ INDI\n1 NAME GEHEIM /Zeuge/
0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 MARR\n2 DATE 1920\n2 ASSO @I3@\n3 ROLE WITN\n4 PHRASE GEHEIM Trauzeuge\n3 NOTE GEHEIM`))
    markPrivate(pair, listPeople(pair).filter(({ lastName }) => lastName === 'Zeuge').map(({ id }) => id), true)
    const medium = saveMedia(database, { id: '', title: 'GEHEIM', file: 'geheim.jpg' })
    linkMedia(database, { mediaId: medium.id, personId: ids.geheim, region: { x: 0, y: 0, width: 1, height: 1 } })
    savePortrait(database, {
      personId: ids.geheim, mediaId: medium.id, x: 0, y: 0, size: 1,
      url: `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 1, 0xff, 0xd9]).toString('base64')}`
    })
    saveTask(database, { id: '', text: 'GEHEIM', personId: ids.geheim })
    saveTask(database, { id: '', text: 'offen', personId: ids.kind })
    saveTask(database, { id: '', text: 'GEHEIM allgemein' })
    savePlaceDetails(database, { name: 'GEHEIM Ort', notes: 'GEHEIM' })
    savePlaceDetails(database, { name: 'Ulm', notes: 'Donau' })
    for (const privatePeople of ['exclude', 'replace'] as const) {
      const { text, losses } = write(database, { version, privatePeople })
      expect(text, privatePeople).not.toContain('GEHEIM')
      expect(lossPaths(losses), privatePeople).toEqual({ _TASK: 1, _PLACE: 1 })
      expect(text.match(/^[12] ASSO /gm), privatePeople).toHaveLength(1)
    }
    const { text, losses } = write(database, { version })
    expect(text).toContain('GEHEIM')
    expect(lossPaths(losses)).toEqual({
      _TASK: 3, _PLACE: 2, _REGION: 1, _PORTRAIT: 1, ...version === '5.5.1' ? { 'FAM.MARR.ASSO': 1 } : {}
    })
  })

  it('ein Zweig nennt niemanden, der nicht dazugehört', () => {
    const { database, ids } = prepare()
    const { text, losses } = write(database, { branch: { personId: ids.kind, direction: 'ancestors' } })
    expect(text).not.toContain('ASSO')
    expect(losses).toEqual([])
  })
})
