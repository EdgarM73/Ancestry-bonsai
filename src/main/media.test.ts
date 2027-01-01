import type Database from 'better-sqlite3'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { inspectGedcom, inspectReferences, parsePeople, parseRelationships } from '../shared/gedcom'
import { buildGedcom } from '../shared/gedcom-export'
import { parseMedia } from '../shared/gedcom-media'
import { filterPeople } from '../shared/person-search'
import type { GedcomExportVersion } from '../shared/types'
import { openDatabase } from './database'
import { prepareImportPeople } from '../shared/gedcom-dedup'
import {
  deleteMedia, linkMedia, listMedia, readMediaFolder, saveMedia, saveMediaFolder, unlinkMedia
} from './media-db'
import { mediaCandidates, previewMedia } from './media-files'
import {
  createPerson, importGedcomRecords, listPeople, listRelationships, restorePerson, softDeletePerson, updatePerson
} from './people-db'
import { migrations } from './schema'

const versions: GedcomExportVersion[] = ['7.0', '5.5.1']
const windowsPath = 'C:\\Bilder\\Anna @ Hof.JPG'
const gedcom = [
  '0 HEAD', '1 GEDC', '2 VERS 5.5.1',
  '0 @I1@ INDI', '1 NAME Anna Maria /Test/', '2 GIVN Anna Maria', '2 _RUFNAME Maria',
  '1 NAME Anna /Alt/', '2 _RUFNAME Annerl', '1 OBJE @M1@', '1 BIRT', '2 OBJE @M1@', '2 DATE 1900',
  '1 OBJE', '2 FILE direkt.png', '3 FORM png', '2 TITL Direkt',
  '0 @I2@ INDI', '1 NAME Bert /Test/', '1 RESN CONFIDENTIAL', '1 OBJE @M2@',
  '0 @I3@ INDI', '1 NAME Carl /Test/', '1 OBJE @FEHLT@',
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 OBJE @M3@',
  '0 @F2@ FAM', '1 HUSB @I3@', '1 OBJE @M1@',
  '0 @M1@ OBJE', `1 FILE /app/media/${windowsPath.replace('@', '@@')}`, '2 FORM JPG', '2 TITL Hochzeit', '1 NOTE Zeile 1', '2 CONT Zeile 2',
  '0 @M2@ OBJE', '1 FILE geheim.jpg', '2 FORM jpg', '2 TITL GEHEIM',
  '0 @M3@ OBJE', '1 FILE paar.jpg', '2 FORM jpg', '2 TITL Paar',
  '0 @M4@ OBJE', '1 FILE lose.pdf', '2 FORM pdf', '2 TITL Lose', '0 @M5@ OBJE', '0 TRLR'
].join('\n')

const directories: string[] = []
const temporaryDirectory = (): string => {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-media-test-'))
  directories.push(directory)
  return directory
}
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function importText(database: Database.Database, text: string, linkTo?: Record<string, string>): void {
  const people = parsePeople(text)
  const choices = linkTo ?? Object.fromEntries(people.map((person) => [person.id, 'new']))
  const prepared = prepareImportPeople(
    people, listPeople(database), parseRelationships(text), choices, listRelationships(database)
  )
  importGedcomRecords(database, prepared.people, prepared.relationships, {
    fileName: 'x.ged', version: '5.5.1', bytes: Buffer.from(text), mapping: prepared.mapping, media: parseMedia(text)
  })
}

function summarize(database: Database.Database): unknown {
  const { media, links } = listMedia(database)
  const names = new Map(listPeople(database).map((person) => [person.id, person.firstName]))
  return {
    media: media.map(({ id: _id, ...entry }) => entry),
    links: links.map((link) => [
      link.personId ? names.get(link.personId) : 'Paar', media.find((entry) => entry.id === link.mediaId)?.title
    ].join(': ')).sort(),
    callNames: listPeople(database).flatMap((person) =>
      [person.callName, ...(person.names ?? []).map((name) => name.callName)])
  }
}

const expected = {
  media: [
    { title: 'Direkt', file: 'direkt.png', format: 'image/png' },
    { title: 'GEHEIM', file: 'geheim.jpg', format: 'image/jpeg' },
    { title: 'Hochzeit', file: `/app/media/${windowsPath}`, format: 'image/jpeg', notes: 'Zeile 1\nZeile 2' },
    { title: 'Lose', file: 'lose.pdf', format: 'application/pdf' },
    { title: 'Paar', file: 'paar.jpg', format: 'image/jpeg' }
  ],
  // Das Hochzeitsbild steht in der Datei bei Anna selbst und noch einmal an einer ihrer Angaben.
  links: ['Anna Maria: Direkt', 'Anna Maria: Hochzeit', 'Anna Maria: Hochzeit', 'Bert: GEHEIM', 'Carl: Hochzeit', 'Paar: Paar'],
  callNames: ['Maria', 'Annerl', undefined, undefined]
}

describe('Medien und Rufnamen', () => {
  it('werden importiert; ein zweiter Import verdoppelt nichts', () => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    expect(summarize(database)).toEqual(expected)
    expect(filterPeople(listPeople(database), 'annerl')).toHaveLength(1)
    const known = Object.fromEntries(parsePeople(gedcom).map((person) =>
      [person.id, listPeople(database).find((entry) => entry.firstName === person.firstName)!.id]))
    importText(database, gedcom.replaceAll('/app/media/', ''), known)
    expect(summarize(database)).toEqual(expected)
    database.close()
  })

  it.each(versions)('überstehen Export und Import und schützen private Personen (%s)', (version) => {
    const database = openDatabase(':memory:')
    importText(database, gedcom)
    const build = (privatePeople: 'include' | 'exclude' | 'replace'): string => buildGedcom(
      listPeople(database), listRelationships(database), { version, privatePeople }, undefined, listMedia(database)
    ).text
    const text = build('include')
    expect(inspectReferences(text)).toEqual([])
    expect(inspectGedcom(text)).toMatchObject({ media: 5, unsupportedTags: [] })
    expect(text).toContain(version === '7.0' ? '2 FORM image/jpeg' : '2 FORM jpg')
    const copy = openDatabase(':memory:')
    importText(copy, text)
    expect(summarize(copy)).toEqual(expected)
    for (const mode of ['exclude', 'replace'] as const) {
      const hidden = build(mode)
      expect(hidden).not.toMatch(/GEHEIM|geheim|Paar|Lose/)
      expect(hidden).toContain('Hochzeit')
    }
    database.close()
    copy.close()
  })

  it.each([4, 7])('werden aus Schema %i wie bei einem neuen Import nachgetragen', (version) => {
    const path = join(temporaryDirectory(), 'database.sqlite')
    const upTo = (limit: number) => migrations.filter((migration) => migration.version <= limit)
    const old = openDatabase(path, upTo(4))
    old.exec(`
      INSERT INTO people (id, first_name, last_name, birth_date, created_at, updated_at) VALUES
        ('a', 'Anna Maria', 'Test', '1900', 'alt', 'alt'), ('b', 'Bert', 'Test', NULL, 'alt', 'alt'),
        ('c', 'Carl', 'Test', NULL, 'alt', 'alt');
      INSERT INTO person_names (id, person_id, given_name, surname, name_type, is_primary) VALUES
        ('na', 'a', 'Anna Maria', 'Test', 'known_as', 1);
      INSERT INTO relationships (id, relationship_type, from_person_id, to_person_id, status, created_at, updated_at)
        VALUES ('r', 'partner', 'a', 'b', 'active', 'alt', 'alt');
    `)
    // Der ältere Import kennt wie GEDCOM 7.0 keine Rufnamen, der jüngere darf die Medien nicht verdoppeln.
    const texts = [gedcom.replace(/2 _RUFNAME .*\n/g, ''), gedcom.replaceAll('/app/media/', '')]
    texts.forEach((text, index) => {
      old.prepare("INSERT INTO gedcom_import_sources VALUES (?, 'x.ged', '7.0', ?, ?)")
        .run(`i${index}`, Buffer.from(text), String(index))
      for (const [source, person] of [['@I1@', 'a'], ['@I2@', 'b'], ['@I3@', 'c']]) {
        old.prepare('INSERT INTO gedcom_person_mappings VALUES (?, ?, ?)').run(`i${index}`, source, person)
      }
    })
    old.close()
    openDatabase(path, upTo(version)).close()
    const database = openDatabase(path)
    // Was früher importiert wurde, bleibt bei der Person; welche Angabe gemeint war, ist nicht nachgetragen.
    expect(summarize(database)).toEqual({ ...expected, links: [...new Set(expected.links)] })
    database.close()
  })

  it('lassen sich anlegen, zuordnen, ändern und löschen', () => {
    const database = openDatabase(':memory:')
    const person = createPerson(database, { id: '', firstName: 'Eva Maria', lastName: '', callName: ' Eva ' })
    expect(listPeople(database)[0].callName).toBe('Eva')
    updatePerson(database, { ...person, callName: undefined })
    expect(listPeople(database)[0].callName).toBeUndefined()

    expect(() => saveMedia(database, { id: '', title: 'x', file: ' ' })).toThrow('Datei')
    const media = saveMedia(database, { id: '', title: '', file: 'D:\\a\\bild.png' })
    expect(media).toMatchObject({ title: 'bild.png', format: 'image/png' })
    const link = linkMedia(database, { mediaId: media.id, personId: person.id })
    expect(() => linkMedia(database, { mediaId: media.id, personId: person.id })).toThrow('bereits')
    expect(() => linkMedia(database, { mediaId: media.id, personId: 'fehlt' })).toThrow('nicht gefunden')
    expect(() => linkMedia(database, { mediaId: 'fehlt', personId: person.id })).toThrow('nicht gefunden')
    expect(saveMedia(database, { ...media, title: 'Neu', file: 'b.jpg' })).toMatchObject({ format: 'image/jpeg' })

    softDeletePerson(database, person.id)
    expect(listMedia(database)).toEqual({ media: [], links: [] })
    restorePerson(database, person.id)
    expect(listMedia(database)).toMatchObject({ media: [{ title: 'Neu' }], links: [{ id: link.id }] })
    unlinkMedia(database, link.id)
    expect(() => unlinkMedia(database, link.id)).toThrow('nicht gefunden')
    expect(listMedia(database)).toMatchObject({ media: [{ title: 'Neu' }], links: [] })
    const region = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
    const again = linkMedia(database, { mediaId: media.id, personId: person.id, region })
    expect(listMedia(database).links).toEqual([{ id: again.id, mediaId: media.id, personId: person.id, region }])
    deleteMedia(database, media.id)
    expect(listMedia(database)).toEqual({ media: [], links: [] })

    saveMediaFolder(database, 'D:\\a')
    saveMediaFolder(database, 'D:\\b')
    expect(readMediaFolder(database)).toBe('D:\\b')
    expect(listMedia(database).folder).toBe('D:\\b')
    database.close()
  })

  it('findet Bilder am eigenen Ort oder im Medienordner', async () => {
    const folder = temporaryDirectory()
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    mkdirSync(join(folder, 'unter'))
    writeFileSync(join(folder, 'mein bild.png'), png)
    writeFileSync(join(folder, 'unter', 'tief.png'), png)
    writeFileSync(join(folder, 'text.png'), 'kein Bild')
    const found = { url: `data:image/png;base64,${png.toString('base64')}` }
    expect(await previewMedia({ id: 'm', file: join(folder, 'mein bild.png') }, {})).toEqual(found)
    for (const file of [
      'mein bild.png', 'mein%20bild.png', '/app/media/mein bild.png', 'X:\\fehlt\\mein bild.png', 'unter/tief.png'
    ]) expect(await previewMedia({ id: 'm', file }, { folder }), file).toEqual(found)
    expect(await previewMedia({ id: 'm', file: 'mein bild.png' }, {})).toEqual({ problem: 'Die Datei wurde nicht gefunden.' })
    expect(await previewMedia({ id: 'm', file: 'text.png' }, { folder })).toEqual({ problem: 'Für diese Datei gibt es keine Vorschau.' })
    expect(await previewMedia({ id: 'm', file: 'unter' }, { folder })).toEqual({ problem: 'Die Datei wurde nicht gefunden.' })
  })

  it('öffnet weder fremde Rechner noch Orte außerhalb des Medienordners', async () => {
    const folder = temporaryDirectory()
    for (const file of [
      '\\\\fremd\\freigabe\\a.jpg', '//fremd/a.jpg', '\\/fremd/a.jpg', '%5C%5Cfremd%5Ca.jpg', 'https://fremd.test/a.jpg',
      '\\\\?\\UNC\\fremd\\a.jpg', '/app/media/\\\\fremd\\a.jpg',
      ...(process.platform === 'win32' ? ['file://fremd/a.jpg'] : [])
    ]) {
      expect(mediaCandidates(file, folder).every((path) => path.startsWith(folder)), file).toBe(true)
      expect(await previewMedia({ id: 'm', file }, { folder }), file).toHaveProperty('problem', expect.stringMatching(/Netzwerk|Internet/))
    }
    expect(mediaCandidates('../geheim.jpg', folder)).toEqual([join(folder, 'geheim.jpg')])
    expect(mediaCandidates('..', folder)).toEqual([])
  })
})

describe('Ausschnitt einer Zuordnung', () => {
  it('lässt sich an der vorhandenen Zuordnung setzen, ändern und entfernen', () => {
    const database = openDatabase(':memory:')
    const { id: personId } = createPerson(database, { id: '', firstName: 'Eva', lastName: '' })
    const { id: mediaId } = saveMedia(database, { id: '', title: 'Foto', file: 'a.jpg' })
    const { id } = linkMedia(database, { mediaId, personId })
    const region = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }

    expect(linkMedia(database, { mediaId, personId, region })).toMatchObject({ id, region })
    expect(listMedia(database).links).toMatchObject([{ id, region }])
    linkMedia(database, { mediaId, personId, region: { ...region, x: 0.5 } })
    expect(listMedia(database).links).toMatchObject([{ id, region: { x: 0.5 } }])
    expect(() => linkMedia(database, { mediaId, personId, region: { ...region, width: 0 } })).toThrow('Ausschnitt')
    expect(() => linkMedia(database, { mediaId, personId })).toThrow('bereits')
    linkMedia(database, { mediaId, personId, region: null })
    expect(listMedia(database).links).toEqual([{ id, mediaId, personId }])
    database.close()
  })

  it('legt ohne vorhandene Zuordnung auch mit leerem Ausschnitt eine an', () => {
    const database = openDatabase(':memory:')
    const { id: personId } = createPerson(database, { id: '', firstName: 'Eva', lastName: '' })
    const { id: mediaId } = saveMedia(database, { id: '', title: 'Foto', file: 'a.jpg' })
    const link = linkMedia(database, { mediaId, personId, region: null })
    expect(link).not.toHaveProperty('region')
    expect(listMedia(database).links).toEqual([{ id: link.id, mediaId, personId }])
    database.close()
  })
})
