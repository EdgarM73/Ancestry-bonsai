import type Database from 'better-sqlite3'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  copyDatabase, countTransferablePeople, databaseFileName, inspectDatabase, isSameFolder, portableFolderName,
  prepareDataFolder, readDataFolder, resolveDatabasePath, saveDataFolder, switchDatabase
} from './data-location'
import { openDatabase } from './database'
import { createPerson, listPeople, softDeletePerson } from './people-db'

const directories: string[] = []

function setup(): { source: string; target: string } {
  const directory = mkdtempSync(join(tmpdir(), 'ancestry-location-test-'))
  directories.push(directory)
  const target = resolveDatabasePath(directory, join(directory, 'stick'))
  prepareDataFolder(target)
  return { source: resolveDatabasePath(directory, undefined), target }
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('Speicherort der Daten', () => {
  it('liegt nur bei der portablen Version neben der Programmdatei', () => {
    expect(resolveDatabasePath('profil', undefined)).toBe(join('profil', 'ancestry-bonsai.sqlite'))
    expect(resolveDatabasePath('profil', 'stick'))
      .toBe(join('stick', portableFolderName, 'ancestry-bonsai.sqlite'))
  })

  it('übernimmt einen geöffneten Bestand, ohne das Original zu verändern', () => {
    const { source, target } = setup()
    const original = openDatabase(source)
    for (const id of ['a', 'b', 'c']) createPerson(original, { id, firstName: id, lastName: 'Test' })
    softDeletePerson(original, 'c')
    // Noch nicht in die Hauptdatei übertragene Änderungen im WAL müssen mitkommen.
    expect(countTransferablePeople(source, target)).toBe(2)
    copyDatabase(source, target)
    expect(readdirSync(dirname(target))).toEqual(['ancestry-bonsai.sqlite'])
    const copy = openDatabase(target)
    createPerson(copy, { id: 'd', firstName: 'Nur', lastName: 'Kopie' })
    expect(listPeople(copy)).toHaveLength(3)
    expect(listPeople(original)).toHaveLength(2)
    copy.close()
    original.close()
  })

  it('bietet nichts an, wenn kein Bestand da ist oder schon portable Daten bestehen', () => {
    const { source, target } = setup()
    expect(countTransferablePeople(source, target)).toBe(0)
    const original = openDatabase(source)
    expect(countTransferablePeople(source, target)).toBe(0)
    createPerson(original, { id: 'a', firstName: 'A', lastName: 'Test' })
    original.close()
    openDatabase(target).close()
    expect(countTransferablePeople(source, target)).toBe(0)
  })

  it('meldet einen nicht beschreibbaren Ort verständlich', () => {
    const { source } = setup()
    writeFileSync(source, '')
    const blocked = resolveDatabasePath('', source)
    expect(() => prepareDataFolder(blocked)).toThrow('beschreibbaren Ordner')
    expect(existsSync(blocked)).toBe(false)
  })
})

describe('Wechsel des Datenordners', () => {
  /** Zwei Ordner, im ersten ein geöffneter Bestand mit einer Person. */
  function openTree() {
    const root = mkdtempSync(join(tmpdir(), 'ancestry-location-test-'))
    directories.push(root)
    const profile = join(root, 'profil')
    const other = join(root, 'anderer Ordner')
    for (const folder of [profile, other]) mkdirSync(folder)
    const state = { path: join(profile, databaseFileName), database: undefined as unknown as Database.Database }
    state.database = openDatabase(state.path)
    createPerson(state.database, { id: 'a', firstName: 'Anna', lastName: 'Test' })
    const change = (targetPath: string, useExisting = false, open = openDatabase) => switchDatabase({
      currentPath: state.path, targetPath, useExisting,
      close: () => state.database.close(),
      open: (path) => {
        state.database = open(path)
        state.path = path
      },
      remember: (path) => saveDataFolder(profile, dirname(path) === profile ? undefined : dirname(path))
    })
    return { profile, other, target: join(other, databaseFileName), state, change }
  }

  it('merkt sich den Ordner und meldet eine beschädigte Angabe', () => {
    const { profile, other, state } = openTree()
    state.database.close()
    expect(readDataFolder(profile)).toBeUndefined()
    saveDataFolder(profile, other)
    expect(readDataFolder(profile)).toBe(other)
    for (const content of ['{"folder":', '{"folder":"relativ"}', 'null']) {
      writeFileSync(join(profile, 'speicherort.json'), content)
      expect(() => readDataFolder(profile)).toThrow('beschädigt')
    }
    saveDataFolder(profile, undefined)
    expect(readDataFolder(profile)).toBeUndefined()
    expect(readdirSync(profile)).toEqual([databaseFileName])
  })

  it('verschiebt den Bestand hin und zurück und behält Kopien', () => {
    const { profile, other, target, state, change } = openTree()
    const kept = change(target)!
    expect(readDataFolder(profile)).toBe(other)
    // Auch keine Hilfsdateien, die SQLite auf einen späteren Bestand anwenden würde.
    expect(readdirSync(profile).sort()).toEqual([basename(kept), 'speicherort.json'])
    expect(inspectDatabase(kept)).toBe(1)
    createPerson(state.database, { id: 'b', firstName: 'Bert', lastName: 'Test' })
    expect(inspectDatabase(kept)).toBe(1)

    change(join(profile, databaseFileName))
    expect(readDataFolder(profile)).toBeUndefined()
    expect(listPeople(state.database)).toHaveLength(2)
    state.database.close()
  })

  it('überschreibt keinen vorhandenen Bestand, kann ihn aber öffnen', () => {
    const { profile, other, target, state, change } = openTree()
    const existing = openDatabase(target)
    for (const id of ['x', 'y', 'z']) createPerson(existing, { id, firstName: id, lastName: 'Anders' })
    existing.close()
    expect(() => change(target)).toThrow('bereits ein Stammbaum')
    expect(listPeople(state.database)).toHaveLength(1)

    expect(change(target, true)).toBeUndefined()
    expect(listPeople(state.database)).toHaveLength(3)
    expect(readDataFolder(profile)).toBe(other)
    expect(inspectDatabase(join(profile, databaseFileName))).toBe(1)
    state.database.close()
  })

  it('kehrt nach jedem Fehler zum bisherigen Bestand zurück', () => {
    const { profile, other, target, state, change } = openTree()
    const unchanged = (): void => {
      expect(state.path).toBe(join(profile, databaseFileName))
      expect(listPeople(state.database)).toHaveLength(1)
      expect(readDataFolder(profile)).toBeUndefined()
    }
    expect(() => change(join(other, 'fehlt', databaseFileName))).toThrow('nicht in diesen Ordner kopieren')
    unchanged()
    expect(() => change(target, false, (path) => {
      if (path === target) throw new Error('Öffnen gescheitert')
      return openDatabase(path)
    })).toThrow('Öffnen gescheitert')
    unchanged()
    expect(readdirSync(other)).toEqual([])
    // Lässt sich der neue Ort nicht merken, bleibt der bisherige Bestand trotzdem geöffnet.
    expect(() => switchDatabase({
      currentPath: state.path, targetPath: target, useExisting: false,
      close: () => state.database.close(),
      open: (path) => { state.database = openDatabase(path) },
      remember: () => { throw new Error('Merken gescheitert') }
    })).toThrow('Merken gescheitert')
    unchanged()
    expect(readdirSync(other)).toEqual([])
    writeFileSync(target, 'keine Datenbank')
    expect(() => change(target, true)).toThrow('beschädigt')
    unchanged()
    createPerson(state.database, { id: 'b', firstName: 'Bert', lastName: 'Test' })
    state.database.close()
  })

  // Die Nachbildung öffnet eine Datei nicht zweimal; den Datenordner gibt es ohnehin nur auf dem Desktop.
  it.skipIf(process.env['SQLITE_WASM'])('verschiebt nicht, solange ein anderes Fenster den Bestand geöffnet hat', () => {
    const { target, other, state, change } = openTree()
    const second = openDatabase(state.path)
    expect(() => change(target)).toThrow('anderen Programmfenster')
    expect(readdirSync(other)).toEqual([])
    expect(listPeople(state.database)).toHaveLength(1)
    second.close()
    writeFileSync(`${target}-wal`, 'Rest')
    expect(() => change(target)).toThrow('Reste')
    rmSync(`${target}-wal`)
    change(target)
    state.database.close()
    expect(readdirSync(other)).toEqual([databaseFileName])
  })

  it('erkennt denselben Ordner', () => {
    const { profile, other, state } = openTree()
    state.database.close()
    expect(isSameFolder(profile, join(other, '..', 'profil'))).toBe(true)
    expect(isSameFolder(profile, other)).toBe(false)
    expect(isSameFolder(profile, join(other, 'fehlt'))).toBe(false)
  })
})
