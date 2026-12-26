import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { decodeGedcom, prepareImport } from '../shared/gedcom-import'
import { createBackup, validateAndRestore } from './backup-service'
import { openDatabase } from './database'
import { EventLog } from './event-log'
import { exportGedcomFile } from './gedcom-export-service'
import { createPerson } from './people-db'

let directory: string
let log: EventLog
const content = (): string => readFileSync(join(log.folder, 'ancestry-bonsai.log'), 'utf8')
const entries = (): Array<Record<string, unknown>> => content().trim().split('\n').map((line) => JSON.parse(line))

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'ancestry-geheimordner-'))
  log = new EventLog(join(directory, 'protokoll'))
})
afterEach(() => rmSync(directory, { recursive: true, force: true }))

describe('Protokoll', () => {
  it('hält Ergebnis, Dauer und Zeitpunkt fest, jeden Fehler nur einmal', async () => {
    expect(await log.run('backup', 'create', () => 3, (people) => ({ people }))).toBe(3)
    const error = new Error('Ungültige GEDCOM-Zeile 7.')
    await expect(log.run('gedcom', 'import', () => Promise.reject(error))).rejects.toBe(error)
    log.failure('gedcom', 'import', error)
    expect(entries()).toMatchObject([
      { module: 'backup', event: 'create', result: 'ok', people: 3, durationMs: expect.any(Number) },
      { module: 'gedcom', event: 'import', result: 'error', message: 'Ungültige GEDCOM-Zeile 7.' }
    ])
    expect(entries()[0].time).toMatch(/^\d{4}-.*Z$/)
    expect(entries()[1].stack).toMatch(/^event-log\.test\.ts:\d+:\d+/)
  })

  it('enthält bei echten Fehlern weder Namen noch Pfade noch Kennungen', async () => {
    const database = openDatabase(':memory:')
    createPerson(database, { id: 'a', firstName: 'Geheimanna', lastName: 'Geheimer' })
    const missing = join(directory, 'fehlt', 'Geheimer.ged')
    const broken = join(directory, 'Geheimer.abk')
    writeFileSync(broken, 'Geheimanna')
    const actions: Array<() => unknown> = [
      () => exportGedcomFile(database, missing, { version: '7.0', privatePeople: 'include' }),
      () => createBackup(database, missing),
      () => validateAndRestore(broken, missing, () => {}, () => database),
      () => prepareImport('Geheimer.ged', '0 HEAD\nGeheimanna', true, {}, { people: [], relationships: [], findKnown: () => new Map() }),
      () => decodeGedcom(Buffer.from('Geheimanna')) && JSON.parse('{"x": Geheimanna}'),
      () => { throw new Error(`Sicherung: ${missing}`) },
      () => { throw new Error('Pfad /home/geheimer/x fehlt') },
      () => { throw new Error('Die Personenkennung 0f8fad5b-d9cb-469f-a165-70867728950e ist vorhanden.') },
      () => { throw new Error('Quelle „Geheimer“ fehlt\nGeheimanna') }
    ]
    for (const action of actions) await expect(log.run('test', 'x', action)).rejects.toThrow()
    database.close()
    expect(entries()).toHaveLength(actions.length)
    expect(content()).not.toMatch(/geheim|0f8fad5b|fehlt[\\/]/i)
    expect(entries()[0]).toMatchObject({ code: 'ENOENT' })
  })

  it('beachtet den eingestellten Umfang und lässt sich leeren', () => {
    log.level = 'off'
    log.failure('app', 'x', new Error('x'))
    log.level = 'errors'
    log.success('app', 'start')
    expect(readdirSync(directory)).toEqual([])
    log.failure('app', 'x', new Error('x'))
    expect(entries()).toHaveLength(1)
    log.clear()
    expect(readdirSync(log.folder)).toEqual([])
  })

  it('beginnt bei 1 MB eine neue Datei', () => {
    log.success('app', 'start')
    writeFileSync(join(log.folder, 'ancestry-bonsai.log'), 'x'.repeat(1024 * 1024 + 1))
    log.success('app', 'start')
    expect(entries()).toHaveLength(1)
    expect(readdirSync(log.folder)).toHaveLength(2)
  })

  it('stört die Arbeit nicht, wenn sich nichts schreiben lässt', async () => {
    writeFileSync(join(directory, 'datei'), '')
    const blocked = new EventLog(join(directory, 'datei', 'protokoll'))
    expect(await blocked.run('app', 'x', () => 1)).toBe(1)
  })
})
