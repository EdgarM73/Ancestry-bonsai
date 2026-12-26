import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LocalFiles } from './sync-files'
import { deriveKey, SyncFolder, syncFolderName, readHeader } from './sync-folder'
import { snapshot } from './sync-test-devices'
import { Device, noKeys, packageFiles, pair, password, settle, shared, treeFolder } from './sync-test-computers'

describe('Austausch', () => {
  it('führt Änderungen zusammen, die ohne Verbindung entstanden sind', async () => {
    const [first, second] = await pair()
    first.person('Clara')
    renameSync(shared, `${shared}-getrennt`)
    second.person('Dora')
    expect(await second.sync()).toMatchObject({ state: 'unreachable', incoming: 0 })
    expect(second.names()).toEqual(['Anna', 'Dora'])
    await second.service.check()
    expect(second.failures).toHaveLength(1)
    renameSync(`${shared}-getrennt`, shared)
    await settle(first, second)
    expect(first.names()).toEqual(['Anna', 'Clara', 'Dora'])
  })

  it('übernimmt erst auf Anforderung und sichert einmal am Tag', async () => {
    const [first, second] = await pair()
    first.person('Clara')
    await first.sync()
    expect(await second.service.check()).toMatchObject({ state: 'ready', incoming: 1 })
    expect(await second.service.check()).toMatchObject({ incoming: 1 })
    expect(second.names()).toEqual(['Anna'])
    expect(await second.service.apply()).toMatchObject({ state: 'ready', incoming: 0 })
    expect(second.names()).toEqual(['Anna', 'Clara'])
    first.person('Dora')
    await first.sync()
    await second.sync()
    expect(readdirSync(join(second.folder, 'sicherungen-abgleich')).filter((name) => name.startsWith('taeglich'))).toHaveLength(1)
  })

  it('behält nur die letzten täglichen Sicherungen und keine fremden Dateien', async () => {
    const [first, second] = await pair()
    const folder = join(second.folder, 'sicherungen-abgleich')
    mkdirSync(folder, { recursive: true })
    for (let day = 10; day < 20; day++) writeFileSync(join(folder, `taeglich-2020-01-${day}.abk`), '')
    writeFileSync(join(folder, 'eigene.abk'), '')
    first.person('Clara')
    await first.sync()
    await second.sync()
    const files = readdirSync(folder)
    expect(files.filter((name) => name.startsWith('taeglich'))).toHaveLength(7)
    expect(files).toContain('eigene.abk')
    expect(files).not.toContain('taeglich-2020-01-10.abk')
  })

  it('übernimmt nichts, wenn sich vorher keine Sicherung anlegen lässt', async () => {
    const [first, second] = await pair()
    first.person('Clara')
    await first.sync()
    rmSync(join(second.folder, 'sicherungen-abgleich'), { recursive: true, force: true })
    writeFileSync(join(second.folder, 'sicherungen-abgleich'), '')
    expect(await second.sync()).toMatchObject({ state: 'error', message: expect.stringContaining('keine Sicherung') })
    expect(second.names()).toEqual(['Anna'])
    rmSync(join(second.folder, 'sicherungen-abgleich'))
    await second.sync()
    expect(second.names()).toEqual(['Anna', 'Clara'])
  })

  it('wartet auf fehlende und unvollständige Dateien', async () => {
    const [first, second] = await pair()
    first.person('Clara')
    await first.sync()
    first.person('Dora')
    await first.sync()
    const folder = await treeFolder()
    const [clara, dora] = packageFiles(folder).slice(-2)
    const whole = readFileSync(join(folder, clara))
    rmSync(join(folder, clara))
    expect(await second.sync()).toMatchObject({ state: 'ready', incoming: 0, waiting: 1 })
    writeFileSync(join(folder, clara), whole.subarray(0, whole.length / 2))
    expect(await second.sync()).toMatchObject({ state: 'ready', incoming: 0, waiting: 2 })
    expect(second.names()).toEqual(['Anna'])
    writeFileSync(join(folder, clara), whole)
    // Konfliktkopien und Zwischendateien stören nicht.
    copyFileSync(join(folder, dora), join(folder, dora.replace('.bin', ' (1).bin')))
    copyFileSync(join(folder, dora), join(folder, dora.replace(/\d{6}(?=\.bin$)/, '0000009')))
    expect(await second.sync()).toMatchObject({ waiting: 0 })
    expect(second.names()).toEqual(['Anna', 'Clara', 'Dora'])
  })

  it('nimmt keine Datei an einem fremden Platz an', async () => {
    const [first, second] = await pair()
    first.person('Clara')
    await first.sync()
    const folder = await treeFolder()
    const clara = packageFiles(folder).at(-1)!
    copyFileSync(join(folder, clara), join(folder, clara.replace('000002', '000003')))
    expect(await second.sync()).toMatchObject({ state: 'ready', waiting: 1 })
    expect(second.names()).toEqual(['Anna', 'Clara'])
  })

  it('legt verlorene eigene Dateien wieder ab', async () => {
    const [first] = await pair()
    const folder = await treeFolder()
    const before = packageFiles(folder)
    rmSync(folder, { recursive: true })
    await first.start().check()
    expect(packageFiles(folder)).toEqual(before)
  })

  it('übernimmt nichts aus einem unzulässigen Paket', async () => {
    const [first, second] = await pair()
    const header = (await readHeader(new LocalFiles(join(shared, syncFolderName))))!
    const files = new SyncFolder(new LocalFiles(join(shared, syncFolderName)), header.tree, await deriveKey(password, header.salt))
    await files.writePackage('fremd', 1, { format: 1, schema: 1, device: 'fremd', seq: 1 })
    expect(await second.sync()).toMatchObject({ state: 'error', message: expect.stringContaining('beschädigt') })
    expect(second.names()).toEqual(['Anna'])
    await files.writePackage('fremd', 1, {
      format: 1, schema: 1, tree: header.tree, device: 'fremd', seq: 1, clock: 9, known: {}, records: [
        { table: 'people', id: 'x', changedAt: 'x', changes: { sex: { value: ['F'], replaces: [] } } }
      ]
    })
    const before = snapshot(second.database)
    second.failures = []
    expect(await second.sync()).toMatchObject({ state: 'error' })
    expect(snapshot(second.database)).toEqual(before)
    // Derselbe Fehler wird gemeldet, aber weder erneut versucht noch erneut protokolliert.
    expect(await second.service.check()).toMatchObject({ state: 'error', incoming: 0, message: expect.stringContaining('Zählung') })
    expect(second.failures).toHaveLength(1)
    // Pakete einer neueren Version warten, die übrigen kommen weiter an.
    await files.writePackage('fremd', 1, { format: 2, schema: 9999 })
    first.person('Clara')
    await first.sync()
    expect(await second.start().check()).toMatchObject({ state: 'update', incoming: 1 })
    await second.service.apply()
    expect(second.names()).toEqual(['Anna', 'Clara'])
  })

  it('legt beim Beenden eigene Änderungen ab', async () => {
    const [first, second] = await pair()
    first.person('Clara')
    await first.service.finish()
    await second.sync()
    expect(second.names()).toEqual(['Anna', 'Clara'])
    const other = new Device('Tablet')
    await other.service.finish()
  })

  it('fragt ohne geschützten Speicher nach jedem Start nach dem Kennwort', async () => {
    await pair()
    const third = new Device('Linux', noKeys)
    await third.join()
    expect(readFileSync(third.config, 'utf8')).not.toContain('"key"')
    third.person('Clara')
    expect(await third.start().check()).toMatchObject({ state: 'locked' })
    await expect(third.service.unlock('Falsches Kennwort')).rejects.toThrow('stimmt nicht')
    expect(await third.service.unlock(password)).toMatchObject({ state: 'ready' })
  })

  it('meldet einen beschädigten oder neueren Kopf', async () => {
    const [first] = await pair()
    const path = join(shared, syncFolderName, 'abgleich.json')
    const whole = readFileSync(path)
    for (const [content, state] of [['{', 'error'], ['{"format":2}', 'update'], ['{"format":1}', 'error']] as const) {
      writeFileSync(path, content)
      expect(await first.service.check()).toMatchObject({ state })
    }
    rmSync(path)
    expect(await first.service.check()).toMatchObject({ state: 'unreachable' })
    writeFileSync(path, whole)
    expect(await first.service.check()).toMatchObject({ state: 'ready' })
  })
})
