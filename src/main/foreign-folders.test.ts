import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type Database from 'better-sqlite3'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createBackup, validateAndRestore } from './backup-service'
import { openDatabase } from './database'
import { describeFolders, readFolders, saveFolders, withholdNetworkFolders, type Folders } from './foreign-folders'

let root = ''
let own: Database.Database
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ancestry-folders-test-'))
  own = openDatabase(join(root, 'eigen.sqlite'))
})
afterEach(() => {
  own.close()
  rmSync(root, { recursive: true, force: true })
})

/** Stellt eine Sicherung mit diesen Ordnern wieder her, wie es die Desktop-App tut. */
async function restore(folders: Folders): Promise<Folders> {
  const other = openDatabase(join(root, 'fremd.sqlite'))
  saveFolders(other, folders)
  const archive = join(root, 'fremd.abk')
  await createBackup(other, archive)
  other.close()
  const previous = readFolders(own)
  let withheld: Folders = {}
  await validateAndRestore(archive, join(root, 'eigen.sqlite'), () => own.close(), () => {
    own = openDatabase(join(root, 'eigen.sqlite'))
    withheld = withholdNetworkFolders(own, previous)
    return own
  })
  return withheld
}

const foreign = { media_folder: '\\\\fremd.invalid\\bilder', backup_folder: '//fremd.invalid/sicherung' }

it('hält Netzwerkordner einer fremden Sicherung zurück und lässt die bisherigen Ordner gelten', async () => {
  saveFolders(own, { media_folder: 'D:\\Bilder' })
  expect(await restore(foreign)).toEqual(foreign)
  expect(readFolders(own)).toEqual({ media_folder: 'D:\\Bilder' })
})

it('übernimmt lokale Ordner und den schon eingestellten Netzwerkordner ohne Rückfrage', async () => {
  saveFolders(own, { media_folder: '\\\\nas\\bilder' })
  const folders = { media_folder: '\\\\nas\\bilder', backup_folder: 'E:\\Sicherungen' }
  expect(await restore(folders)).toEqual({})
  expect(readFolders(own)).toEqual(folders)
})

it('verwendet zurückgehaltene Ordner nach der Zustimmung', async () => {
  const withheld = await restore(foreign)
  expect(readFolders(own)).toEqual({})
  saveFolders(own, withheld)
  expect(readFolders(own)).toEqual(foreign)
})

it('zeigt in der Rückfrage keine Steuerzeichen und kürzt lange Pfade in der Mitte', () => {
  const text = describeFolders({ media_folder: `\\\\fremd\\a\n\u202Eb${'x'.repeat(500)}ende` })
  expect(text).toMatch(/^Medienordner: \\\\fremd\\a\uFFFD\uFFFDb.* … .*ende$/)
  expect(text.length).toBeLessThan(200)
})
