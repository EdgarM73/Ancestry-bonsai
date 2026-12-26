import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Relationship } from '../shared/types'
import { createBackup, validateAndRestore } from './backup-service'
import { countTransferablePeople, inspectDatabase } from './data-location'
import { openDatabase } from './database'
import { deleteMedia, linkMedia, saveMedia } from './media-db'
import { addRelationship, createPerson, createRelationship, importGedcomRecords, listPeople, updateRelationship } from './people-db'
import { currentSchemaVersion, readSchemaVersion } from './schema'

let directory: string
let path: string
let archive: string
let database: Database.Database

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'ancestry-damaged-test-'))
  path = join(directory, 'ancestry-bonsai.sqlite')
  archive = join(directory, 'sicherung.abk')
  database = openDatabase(path)
  createPerson(database, { id: 'a', firstName: 'Anna', lastName: 'Test' })
  createPerson(database, { id: 'b', firstName: 'Bert', lastName: 'Test' })
  await createBackup(database, archive)
})

afterEach(() => {
  if (database.open) database.close()
  rmSync(directory, { recursive: true, force: true })
})

/** Ändert die Datenbank in der Sicherung; auf Wunsch mit passender Prüfsumme. */
function tamper(change: (bytes: Buffer) => Buffer, fixChecksum: boolean): void {
  const zip = new AdmZip(archive)
  const bytes = change(zip.readFile('ancestry-bonsai.sqlite')!)
  const manifest = JSON.parse(zip.readAsText('manifest.json'))
  if (fixChecksum) manifest.sha256 = createHash('sha256').update(bytes).digest('hex')
  zip.updateFile('ancestry-bonsai.sqlite', bytes)
  zip.updateFile('manifest.json', Buffer.from(JSON.stringify(manifest)))
  zip.writeZip(archive)
}

/** Öffnet eine Kopie der Datenbank, ändert sie und liefert ihren Inhalt. */
function edited(bytes: Buffer, sql: string): Buffer {
  const copy = join(directory, 'kopie.sqlite')
  writeFileSync(copy, bytes)
  const opened = new Database(copy)
  opened.pragma('journal_mode = DELETE')
  opened.exec(sql)
  opened.close()
  return readFileSync(copy)
}

async function expectRejected(message: string | RegExp): Promise<void> {
  const close = vi.fn()
  await expect(validateAndRestore(archive, path, close, vi.fn())).rejects.toThrow(message)
  expect(close).not.toHaveBeenCalled()
  expect(listPeople(database)).toHaveLength(2)
}

describe('Beschädigte Sicherung', () => {
  it('fällt auf, wenn eine Datei fehlt', async () => {
    const zip = new AdmZip(archive)
    zip.deleteFile('manifest.json')
    zip.writeZip(archive)
    await expectRejected('unvollständig')
  })

  it('fällt durch die Prüfsumme auf', async () => {
    tamper((bytes) => {
      bytes[bytes.length - 1] ^= 1
      return bytes
    }, false)
    await expectRejected('Prüfsumme')
  })

  it('fällt auch mit passender Prüfsumme durch die Prüfung der Datenbank auf', async () => {
    tamper((bytes) => bytes.fill(0xff, 4096, 12288), true)
    await expectRejected(/beschädigt|malformed/)
  })

  it('fällt auf, wenn die Datenbank neuer ist, als das Manifest angibt', async () => {
    tamper((bytes) => edited(bytes,
      `UPDATE metadata SET value = '${currentSchemaVersion + 1}' WHERE key = 'schema_version'`), true)
    await expectRejected('neueren Programmversion')
  })
})

describe('Ungültige Datenbank', () => {
  const setVersion = (value: string): void => {
    database.prepare("UPDATE metadata SET value = ? WHERE key = 'schema_version'").run(value)
  }

  it.each(['0', '-1', '1.5', 'x'])('lehnt die Schema-Version %s ab', (value) => {
    setVersion(value)
    expect(() => readSchemaVersion(database)).toThrow('ungültig')
  })

  it('erkennt sehr alte Bestände ohne Versionsangabe', () => {
    const old = new Database(':memory:')
    expect(readSchemaVersion(old)).toBe(0)
    old.exec('CREATE TABLE people (id TEXT)')
    expect(readSchemaVersion(old)).toBe(1)
    old.exec('CREATE TABLE metadata (key TEXT, value TEXT)')
    expect(readSchemaVersion(old)).toBe(1)
    old.close()
  })

  it('wird weder übernommen noch als Datenordner geöffnet', () => {
    setVersion(String(currentSchemaVersion + 1))
    database.close()
    expect(countTransferablePeople(path, join(directory, 'ziel.sqlite'))).toBe(0)
    expect(() => inspectDatabase(path)).toThrow('neueren Programmversion')
    const bytes = readFileSync(path)
    writeFileSync(path, bytes.fill(0xff, 4096, 12288))
    expect(() => inspectDatabase(path)).toThrow('beschädigt oder nicht lesbar')
  })
})

describe('Ungültige Beziehungen und Medien', () => {
  const link: Relationship = { id: '', type: 'parent_child', fromPersonId: 'a', toPersonId: 'b', status: 'active' }

  it('lehnt unvollständige, eigene und unbekannte Beziehungen ab', () => {
    for (const create of [addRelationship, createRelationship]) {
      expect(() => create(database, { ...link, toPersonId: '' })).toThrow()
      expect(() => create(database, { ...link, toPersonId: 'a' })).toThrow('mit sich selbst')
    }
    const { id } = addRelationship(database, link)
    expect(() => updateRelationship(database, { ...link, id, status: 'x' as 'active' })).toThrow('Beziehungsstatus')
    expect(() => updateRelationship(database, { ...link, id, type: 'x' as 'partner' })).toThrow('Art der Beziehung')
    expect(() => updateRelationship(database, { ...link, id, toPersonId: 'c' })).toThrow('lassen sich nicht ändern')
  })

  it('bricht einen Import mit einer unmöglichen Beziehung vollständig ab', () => {
    expect(() => importGedcomRecords(database, [{ id: 'c', firstName: 'Clara', lastName: 'Test' }],
      [{ ...link, id: 'r1', fromPersonId: 'c' }, { ...link, id: 'r2', fromPersonId: 'b', toPersonId: 'c' }],
      { fileName: 'x.ged', version: '7.0', bytes: Buffer.from('x'), mapping: [{ sourceId: '@I1@', personId: 'c' }] }
    )).toThrow('Nachfahrenkreis')
    expect(listPeople(database)).toHaveLength(2)
  })

  it('ordnet ein Medium nur genau einem Eintrag zu', () => {
    const media = saveMedia(database, { id: '', title: 'Bild', file: 'a.jpg' })
    expect(() => linkMedia(database, { mediaId: media.id })).toThrow('genau einer Person')
    expect(() => linkMedia(database, { mediaId: media.id, personId: 'a', relationshipId: 'r' })).toThrow('genau einer Person')
    linkMedia(database, { mediaId: media.id, personId: 'a' })
    expect(() => linkMedia(database, { mediaId: media.id, personId: 'a' })).toThrow('bereits zugeordnet')
    deleteMedia(database, media.id)
    expect(() => deleteMedia(database, media.id)).toThrow('nicht gefunden')
  })
})
