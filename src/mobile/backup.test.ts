import AdmZip from 'adm-zip'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, validateAndRestore } from '../main/backup-service'
import { openDatabase } from '../main/database'
import { createPerson, listPeople } from '../main/people-db'
import { asMain, packBackup, unpackBackup } from './backup'
import { files, installTestApi, memoryStore } from './test-api'
import { readZip, writeZip } from './zip'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'ancestry-mobile-')) })
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const anna = { id: 'a', firstName: 'Änna', lastName: 'Muster' }

describe('Sicherung ohne Node', () => {
  it('lässt sich auf dem Desktop wiederherstellen', async () => {
    const store = memoryStore()
    createPerson(asMain(store.database), anna)
    const { archive } = await packBackup(store.sqlite3, store.database)
    const [path, backup] = [join(folder, 'baum.sqlite'), join(folder, 'handy.abk')]
    writeFileSync(backup, archive)
    let desktop = openDatabase(path)
    await validateAndRestore(backup, path, () => desktop.close(), () => desktop = openDatabase(path))
    expect(listPeople(desktop)).toMatchObject([anna])
    desktop.close()
  })

  it('liest eine Sicherung vom Desktop, auch über die Oberfläche', async () => {
    const desktop = openDatabase(join(folder, 'baum.sqlite'))
    createPerson(desktop, anna)
    await createBackup(desktop, join(folder, 'desktop.abk'))
    desktop.close()
    installTestApi()
    await window.api.createPerson({ id: 'b', firstName: 'Bert', lastName: 'Weg' })
    files.next = new File([readFileSync(join(folder, 'desktop.abk'))], 'desktop.abk')
    expect(await window.api.restoreBackup()).toMatchObject({ people: 1 })
    expect(await window.api.listPeople()).toMatchObject([anna])
    await window.api.createBackup()
    await window.api.deletePerson('a')
    files.next = files.saved[0]
    expect(files.next.name).toMatch(/\.abk$/)
    await window.api.restoreBackup()
    expect(await window.api.listPeople()).toMatchObject([anna])
  })

  it('lehnt beschädigte und fremde Dateien ab, ohne den Bestand zu ändern', async () => {
    const store = installTestApi()
    await window.api.createPerson(anna)
    const { archive } = await packBackup(store.sqlite3, store.database)
    const restore = (content: Uint8Array) => {
      files.next = new File([content as BlobPart], 'x.abk')
      return window.api.restoreBackup()
    }
    await expect(restore(new TextEncoder().encode('kein Archiv, aber lang genug für einen Versuch'))).rejects.toThrow('kein lesbares')
    await expect(restore(archive.subarray(0, archive.length / 2))).rejects.toThrow('kein lesbares')
    const changed = archive.slice()
    changed[200] ^= 0xff
    await expect(restore(changed)).rejects.toThrow('kein lesbares')
    await expect(restore(await writeZip({ 'anders.txt': new Uint8Array(3) }))).rejects.toThrow('unvollständig')
    const entries = readZip(archive, 1e9)
    const parts = Object.fromEntries(await Promise.all([...entries].map(async ([name, read]) => [name, await read()] as const)))
    const manifest = JSON.parse(new TextDecoder().decode(parts['manifest.json']))
    parts['manifest.json'] = new TextEncoder().encode(JSON.stringify({ ...manifest, sha256: '0'.repeat(64) }))
    await expect(unpackBackup(store.sqlite3, await writeZip(parts))).rejects.toThrow()
    expect(await window.api.listPeople()).toMatchObject([anna])
  })

  it('schreibt ZIP-Dateien, die andere lesen, und umgekehrt', async () => {
    const content = { 'a.txt': new TextEncoder().encode('Grüße '.repeat(500)), 'leer.bin': new Uint8Array(0) }
    const zip = new AdmZip(Buffer.from(await writeZip(content)))
    expect(zip.getEntries().map((entry) => [entry.entryName, entry.getData().length])).toEqual([['a.txt', 4000], ['leer.bin', 0]])
    expect(zip.test()).toBe(true)
    const other = new AdmZip()
    other.addFile('b.txt', Buffer.from('Hallo'), 'Kommentar')
    const read = readZip(other.toBuffer(), 100)
    expect(new TextDecoder().decode(await read.get('b.txt')!())).toBe('Hallo')
    await expect(readZip(other.toBuffer(), 3).get('b.txt')!()).rejects.toThrow('kein lesbares')
  })

  it('exportiert GEDCOM und lehnt fremde Kanäle ab', async () => {
    installTestApi()
    await window.api.createPerson(anna)
    const report = await window.api.exportGedcom({ version: '7.0', scope: { kind: 'all' }, privatePeople: 'include' } as never, true)
    expect(report?.filePath).toMatch(/\.ged$/)
    expect(await files.saved[0].text()).toContain('Änna /Muster/')
    await expect(window.api.getStorageInfo()).rejects.toThrow('nicht')
  })
})
