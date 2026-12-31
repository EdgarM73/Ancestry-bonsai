import type Database from 'better-sqlite3'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parsePeople, parseRelationships } from '../shared/gedcom'
import { prepareImport } from '../shared/gedcom-import'
import { parseMedia } from '../shared/gedcom-media'
import { parseSources } from '../shared/gedcom-sources'
import type { GedcomExportOptions } from '../shared/types'
import { openDatabase } from './database'
import { findKnownPeople } from './gedcom-dedup'
import { assertExportOptions, checkGedcomExport, exportGedcomFile } from './gedcom-export-service'
import { listMedia, saveMedia } from './media-db'
import { importGedcomRecords, listPeople, listRelationships, updatePerson } from './people-db'
import { listSourceRecords, saveCitation } from './source-db'

const databases: Database.Database[] = []
let directory: string
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'ancestry-roundtrip-test-'))
})
afterEach(() => {
  for (const database of databases.splice(0)) database.close()
  rmSync(directory, { recursive: true, force: true })
})

/** Importiert wie der Hauptprozess, samt Quellen, Medien und gespeicherter Originaldatei. */
function load(text: string, version = '7.0'): Database.Database {
  const database = openDatabase(':memory:')
  databases.push(database)
  const { people, relationships, mapping } = prepareImport('test.ged', text, false, {}, {
    people: [], relationships: [], findKnown: (incoming) => findKnownPeople(database, incoming)
  })
  importGedcomRecords(database, people, relationships, {
    fileName: 'test.ged', version, bytes: Buffer.from(text), mapping, sources: parseSources(text), media: parseMedia(text)
  })
  return database
}

async function exported(database: Database.Database, options: Partial<GedcomExportOptions> = {}) {
  const filePath = join(directory, 'export.ged')
  const { losses } = await exportGedcomFile(
    database, filePath, { version: '7.0', privatePeople: 'include', ...options }, true)
  return { text: readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n'), losses: losses.map(({ path }) => path).sort() }
}

const file = (body: string, version = '7.0'): string => `0 HEAD\n1 GEDC\n2 VERS ${version}\n${body}\n0 TRLR\n`

const rich = file(`0 @I1@ INDI
1 NAME Anna /Test/
1 RESN LOCKED
1 _LINK @F1@
1 _LINK @VOID@
1 _LINK @FEHLT@
1 _QUELLE @S1@
1 _BILD @M1@
1 _TEXT @N1@
1 BIRT
2 DATE 1900
2 _QUAL gut
1 DEAT Y
2 _QUAL geschätzt
1 SOUR @S1@
2 PAGE 7
2 _FILM 12
1 OBJE @M1@
1 FAMS @F1@
0 @I2@ INDI
1 NAME Bert /Test/
1 FAMS @F1@
1 BIRT
2 _QUAL fehlt
0 @I3@ INDI
1 NAME Clara /Test/
1 FAMC @F1@
2 PEDI ADOPTED
2 _VERMERK Akte
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I3@
0 @S1@ SOUR
1 TITL Kirchenbuch
1 REPO @R1@
0 @S2@ SOUR
1 TITL Chronik
1 REPO @R1@
0 @R1@ REPO
1 NAME Archiv
0 @M1@ OBJE
1 RESN PRIVACY
1 FILE anna.jpg
2 FORM image/jpeg
3 MEDI PHOTO
2 TITL Porträt
2 _GROESSE 12
0 @N1@ SNOTE Gemeinsame Notiz
1 LANG de`)

describe('Rundlauf über die Datenbank', () => {
  it('löst Verweise in unbekannten Angaben auf und meldet unlösbare', async () => {
    const { text, losses } = await exported(load(rich))
    const ref = (content: string): string =>
      text.split(/\n(?=0 )/).find((record) => record.includes(content))!.match(/^0 (@[^@]+@)/)![1]
    expect(text).toContain(`1 _LINK ${ref('1 HUSB')}`)
    expect(text).toContain('1 _LINK @VOID@')
    expect(text).toContain(`1 _QUELLE ${ref('1 TITL Kirchenbuch')}`)
    expect(text).toContain(`1 _BILD ${ref('1 FILE anna.jpg')}`)
    expect(text).toContain('1 NOTE Gemeinsame Notiz')
    expect(text).toContain('2 _QUAL gut')
    expect(text).toContain('2 PEDI ADOPTED\n2 _VERMERK Akte')
    expect(text).toContain('2 PAGE 7\n2 _FILM 12')
    // Beide Quellen nennen dasselbe Archiv; es steht nur einmal in der Datei.
    expect(text.match(/^0 .* REPO$/gm)).toHaveLength(1)
    expect(text.match(new RegExp(`^1 REPO ${ref('1 NAME Archiv')}$`, 'gm'))).toHaveLength(2)
    expect(losses).toEqual(['INDI.BIRT._QUAL', 'INDI._LINK', 'SNOTE.LANG'])
  })

  it('behält Zusätze eines Mediums auch nach dessen Umbenennung', async () => {
    const database = load(rich)
    const [media] = listMedia(database).media
    saveMedia(database, { ...media, title: 'Neuer Titel' })
    const { text } = await exported(database)
    expect(text).toContain('1 FILE anna.jpg\n2 FORM image/jpeg\n3 MEDI PHOTO\n2 TITL Neuer Titel\n2 _GROESSE 12')
    expect(text).toContain('1 RESN PRIVACY')
  })

  it('behält Zusätze eines Belegs auch nach dessen Änderung', async () => {
    const database = load(rich)
    const [citation] = listSourceRecords(database).citations
    saveCitation(database, { ...citation, page: '8' })
    expect((await exported(database)).text).toContain('2 PAGE 8\n2 _FILM 12')
  })

  it('schreibt Sperrvermerke in 5.5.1 klein und lässt dort leere Verweise weg', async () => {
    const { text, losses } = await exported(load(rich), { version: '5.5.1' })
    expect(text).toContain('1 RESN locked')
    expect(text).not.toContain('@VOID@')
    expect(losses).toContain('INDI._LINK')
  })

  it('nennt keine Familie einer weggelassenen Person', async () => {
    const database = load(rich)
    const bert = listPeople(database).find(({ firstName }) => firstName === 'Bert')!
    updatePerson(database, { ...bert, private: true })
    for (const privatePeople of ['exclude', 'replace'] as const) {
      const { text } = await exported(database, { privatePeople })
      expect(text).not.toContain('Bert')
      expect(text).toContain('2 GIVN Anna')
    }
  })

  it('übersetzt 5.5.1 nach 7.0 und meldet Kalender, die dort anders heißen', async () => {
    const { text, losses } = await exported(load(file(`0 @I1@ INDI
1 NAME Anna /Test/
1 RESN locked
1 ASSO @I2@
2 RELA Patin
2 NOTE Mündlich
1 _TAUFE
2 DATE @#DJULIAN@ 1 MAR 1700
0 @I2@ INDI
1 NAME Berta /Test/`, '5.5.1'), '5.5.1'))
    expect(text).toContain('1 RESN LOCKED')
    expect(text).toContain('2 ROLE OTHER\n3 PHRASE Patin')
    expect(losses).toEqual(['INDI.ASSO.NOTE', 'INDI._TAUFE.DATE'])
  })

  it('gibt jüdische und republikanische Daten in der Schreibweise beider Versionen weiter', async () => {
    const person = (hebrew: string, french: string): string =>
      `0 @I1@ INDI\n1 NAME Anna /Test/\n1 BIRT\n2 DATE ${hebrew} 5 TSH 5600\n1 DEAT\n2 DATE ${french} 13 VEND 4`
    const old = person('@#DHEBREW@', '@#DFRENCH R@')
    const current = person('HEBREW', 'FRENCH_R')
    for (const [content, version] of [[old, '5.5.1'], [current, '7.0']] as const) {
      const to7 = await exported(load(file(content, version)))
      expect(to7.text).toContain('2 DATE HEBREW 5 TSH 5600')
      expect(to7.text).toContain('2 DATE FRENCH_R 13 VEND 4')
      const to5 = await exported(load(file(content, version)), { version: '5.5.1' })
      expect(to5.text).toContain('2 DATE @#DHEBREW@ 5 TSH 5600')
      expect(to5.text).toContain('2 DATE @#DFRENCH R@ 13 VEND 4')
    }
  })

  it('lehnt ungültige Einstellungen und einen leeren Export ab', async () => {
    const database = load(rich)
    const options: GedcomExportOptions = { version: '7.0', privatePeople: 'include' }
    expect(() => assertExportOptions({ ...options, version: '4.0' as '7.0' })).toThrow('ungültig')
    expect(() => assertExportOptions({ ...options, privatePeople: 'x' as 'include' })).toThrow('ungültig')
    expect(() => assertExportOptions({ ...options, branch: { personId: 'a', direction: 'x' as 'ancestors' } })).toThrow('ungültig')
    expect(() => assertExportOptions(options)).not.toThrow()
    expect(() => checkGedcomExport(database, { ...options, branch: { personId: 'x', direction: 'ancestors' } }))
      .toThrow('nicht gefunden')
    for (const person of listPeople(database)) updatePerson(database, { ...person, private: true })
    expect(() => checkGedcomExport(database, { ...options, privatePeople: 'exclude' })).toThrow('keine Person')
    await expect(exportGedcomFile(database, join(directory, 'x.ged'), { ...options, version: '5.5.1' }))
      .rejects.toThrow('ausdrücklich bestätigen')
  })

  it('führt mehrere Familien desselben Paars mit allen Ereignissen zusammen', () => {
    const family = (id: string, more: string): string => `0 @${id}@ FAM\n1 HUSB @I2@\n1 WIFE @I1@\n${more}`
    const text = file(`0 @I1@ INDI
1 NAME Anna /Test/
0 @I2@ INDI
1 NAME Bert /Test/
${family('F1', '1 MARR\n2 DATE 1920\n1 ENGA\n2 DATE 1919')}
${family('F2', '1 DIV\n2 DATE 1930\n1 NOTE Zweiter Eintrag\n1 ENGA\n2 DATE 1935')}`)
    expect(parseRelationships(text)).toHaveLength(2)
    const relationships = listRelationships(load(text))
    expect(relationships).toMatchObject([{ marriage: { date: '1920' }, divorce: { date: '1930' }, notes: 'Zweiter Eintrag' }])
    expect(relationships[0].events?.map(({ date }) => date).sort()).toEqual(['1919', '1935'])
  })

  it('verlangt gültige Entscheidungen zu Dubletten', () => {
    const text = file('0 @I1@ INDI\n1 NAME Anna /Test/')
    const existing = { people: [], relationships: [], findKnown: () => new Map() }
    for (const choices of [null, [], 'x']) {
      expect(() => prepareImport('x.ged', text, false, choices as unknown as Record<string, string>, existing))
        .toThrow('Dublettenentscheidungen')
    }
    const [anna] = parsePeople(text)
    const known = { ...existing, people: [{ ...anna, id: 'vorhanden' }] }
    expect(() => prepareImport('x.ged', text, false, {}, known)).toThrow('Entscheidung treffen')
    expect(() => prepareImport('x.ged', text, false, { '@I1@': 'fremd' }, known)).toThrow('ungültig oder veraltet')
  })
})
