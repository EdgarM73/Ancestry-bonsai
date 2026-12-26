import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, truncateSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { importGedcomRecords } from './people-db'
import { syncFolderName } from './sync-folder'
import { snapshot } from './sync-test-devices'
import { Device, packageFiles, pair, password, shared, treeFolder } from './sync-test-computers'

describe('Einrichten', () => {
  it('macht das erste Gerät zur Grundlage und überträgt den Bestand vollständig', async () => {
    const [first, second] = await pair()
    expect(snapshot(second.database)).toEqual(snapshot(first.database))
    expect(await first.sync()).toMatchObject({ state: 'ready', incoming: 0, waiting: 0, open: 0, otherDevices: [{ name: 'Rechner' }] })
    expect(await second.sync()).toMatchObject({ state: 'ready', otherDevices: [{ name: 'Laptop' }] })
  })

  it('überträgt auch Originaldateien eines Imports', async () => {
    const first = new Device('Laptop')
    const bytes = Buffer.from('0 HEAD\r\n1 CHAR UTF-8\r\n0 TRLR\r\n')
    importGedcomRecords(first.database, [{ id: 'p', firstName: 'Anna', lastName: 'Muster' }], [], {
      fileName: 'a.ged', version: '7.0', bytes, mapping: [{ sourceId: '@I1@', personId: 'p' }]
    })
    await first.service.selectFolder(shared)
    await first.service.setUp(password)
    const second = new Device('Rechner')
    await second.join()
    expect(second.database.prepare('SELECT original_content FROM gedcom_import_sources').pluck().get()).toEqual(bytes)
  })

  it('legt nichts Lesbares in den Ordner', async () => {
    await pair()
    for (const name of readdirSync(shared, { recursive: true, encoding: 'utf8' })) {
      if (!name.includes('.')) continue
      const content = readFileSync(join(shared, name)).toString('latin1')
      for (const secret of ['Anna', 'Muster', 'Laptop', password]) expect(content).not.toContain(secret)
    }
  })

  it('sichert und ersetzt einen vorhandenen Stammbaum', async () => {
    const first = new Device('Laptop')
    first.person('Anna')
    await first.service.selectFolder(shared)
    const setup = await first.service.setUp(password)
    expect(setup).toMatchObject({ people: 1, adjusted: 0 })
    expect(existsSync(setup.backupPath!)).toBe(true)

    const second = new Device('Rechner')
    second.person('Bernd')
    await second.service.selectFolder(shared)
    const { people, backupPath } = await second.service.join(password)
    expect(people).toBe(1)
    expect(second.names()).toEqual(['Anna'])
    await second.restore(backupPath!)
    expect(second.names()).toEqual(['Bernd'])
  })

  it('lehnt falsches oder kurzes Kennwort, leeren Stammbaum und den Datenordner ab', async () => {
    const first = new Device('Laptop')
    await expect(first.service.setUp(password)).rejects.toThrow('zuerst einen Ordner')
    await expect(first.service.selectFolder(first.folder)).rejects.toThrow('Datenordner')
    expect(await first.service.selectFolder(shared)).toEqual({ folder: join(shared, syncFolderName), exists: false })
    await expect(first.service.setUp('kurz')).rejects.toThrow('mindestens 12')
    await expect(first.service.setUp(password)).rejects.toThrow('noch leer')
    first.person('Anna')
    await first.service.setUp(password)

    const second = new Device('Rechner')
    second.person('Bernd')
    expect(await second.service.selectFolder(shared)).toMatchObject({ exists: true })
    await expect(second.service.join('Falsches Kennwort')).rejects.toThrow('Das Kennwort stimmt nicht.')
    await expect(second.service.join()).rejects.toThrow('wird das Kennwort gebraucht')
    expect(second.names()).toEqual(['Bernd'])
    expect(await second.service.check()).toMatchObject({ state: 'off', wasSynced: false })
    await expect(second.service.setUp(password)).rejects.toThrow('inzwischen ein Abgleich')
  })

  it('verbindet nicht mit einem unvollständig übertragenen Ordner', async () => {
    const [first] = await pair()
    first.person('Clara')
    await first.sync()
    const folder = await treeFolder()
    const [initial] = packageFiles(folder)
    renameSync(join(folder, initial), join(folder, 'weg.txt'))
    const third = new Device('Tablet')
    third.person('Bernd')
    await expect(third.join()).rejects.toThrow('noch nicht vollständig übertragen')
    expect(third.names()).toEqual(['Bernd'])
    truncateSync(join(folder, 'weg.txt'), 50)
    renameSync(join(folder, 'weg.txt'), join(folder, initial))
    await expect(third.join()).rejects.toThrow('noch nicht vollständig übertragen')
    expect(third.names()).toEqual(['Bernd'])
  })

  it('nimmt eine misslungene Einrichtung zurück', async () => {
    const first = new Device('Laptop')
    first.person('Anna')
    await first.service.selectFolder(shared)
    // Wo der Ordner entstehen soll, liegt eine Datei.
    mkdirSync(join(first.folder, 'profil'))
    mkdirSync(first.config)
    await expect(first.service.setUp(password)).rejects.toThrow()
    rmSync(first.config, { recursive: true })
    expect(await first.service.check()).toMatchObject({ state: 'off', wasSynced: false })
    expect(first.names()).toEqual(['Anna'])
  })
})
