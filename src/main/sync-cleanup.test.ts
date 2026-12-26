import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createBackup } from './backup-service'
import { planCleanUp, readInfo } from './sync-cleanup'
import { LocalFiles } from './sync-files'
import { deriveKey, readHeader, SyncFolder, syncFolderName } from './sync-folder'
import {
  base, Device, newcomer, packageFiles, pair, password, settle, shared, treeFolder, work
} from './sync-test-computers'

// Ein Gerät räumt dann ab einem, das andere ab zwei erledigten Paketen auf; welches, entscheidet die Kennung.
beforeEach(() => { Device.cleanUpFrom = 1 })

const files = async (): Promise<string[]> => packageFiles(await treeFolder()).filter((name) => !name.includes('stand-'))
const stands = async (): Promise<string[]> => packageFiles(await treeFolder()).filter((name) => name.includes('stand-'))

describe('Aufräumen', () => {
  it('ersetzt übernommene Pakete durch einen Gesamtstand, aus dem ein neues Gerät beginnt', async () => {
    const [first, second] = await pair()
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    expect((await files()).length).toBeLessThan(2)
    expect(await stands()).toHaveLength(1)
    const third = await newcomer()
    expect(third.names()).toEqual(['Anna', 'Bert', 'Clara', 'Dora'])
    third.person('Emil')
    first.person('Fritz')
    await settle(first, second, third)
    expect([first, second, third].flatMap(({ failures }) => failures)).toEqual([])
  })

  it('löscht den alten Gesamtstand erst, wenn ein neuer ihn ersetzt', async () => {
    const [first, second] = await pair()
    await work(first, second, ['Bert', 'Clara'])
    const old = await stands()
    await work(first, second, ['Dora', 'Emil', 'Fritz', 'Gerda'])
    expect(await stands()).toHaveLength(1)
    expect(await stands()).not.toEqual(old)
    expect((await newcomer()).names()).toHaveLength(7)
  })

  it('wartet auf jedes Gerät, bis es entfernt ist', async () => {
    const [first, second] = await pair()
    const third = await newcomer('Alt')
    await work(first, second, ['Bert', 'Clara', 'Dora', 'Emil'])
    // Das erste Paket kennt es schon; alle späteren müssen liegen bleiben.
    expect((await files()).length).toBeGreaterThanOrEqual(4)
    const status = await first.service.check()
    const { id } = status.otherDevices.find(({ name }) => name === 'Alt')!
    // Diese Änderung kennt noch niemand; sie darf durch das Entfernen nicht verloren gehen.
    third.person('Von Alt')
    expect((await first.service.removeDevice(id)).otherDevices).toMatchObject([{ name: 'Rechner' }])
    await work(first, second, ['Fritz'])
    expect((await files()).length).toBeLessThan(2)
    expect((await second.service.check()).otherDevices).toMatchObject([{ name: 'Laptop' }])

    expect(await third.sync()).toMatchObject({ state: 'outdated', incoming: 0 })
    third.person('Danach')
    await third.service.join()
    expect(third.names()).toEqual(['Anna', 'Bert', 'Clara', 'Danach', 'Dora', 'Emil', 'Fritz', 'Von Alt'])
    await settle(first, second, third)
    expect((await first.service.check()).otherDevices).toHaveLength(2)
    await expect(first.service.removeDevice('fremd')).rejects.toThrow('nicht mehr in der Liste')
  })

  it('löscht nichts, solange ein Gerät nicht mitteilt, was es übernommen hat', async () => {
    const [first, second] = await pair()
    const { device, tree } = JSON.parse(readFileSync(second.config, 'utf8')) as { device: string; tree: string }
    const header = (await readHeader(new LocalFiles(join(shared, syncFolderName))))!
    const folder = new SyncFolder(new LocalFiles(join(shared, syncFolderName)), tree, await deriveKey(password, header.salt))
    // So schreibt die Testversion 2.0.0-beta.1 ihre Angaben.
    await folder.writeInfo(device, { name: 'Rechner' } as never)
    for (const name of ['Bert', 'Clara', 'Dora', 'Emil']) {
      first.person(name)
      await first.sync()
    }
    for (let round = 0; round < 3; round++) await first.sync()
    expect(await files()).toHaveLength(5)
    expect(await stands()).toEqual([])
  })

  it('wartet beim Verbinden, solange der Gesamtstand fehlt oder unvollständig ist', async () => {
    const [first, second] = await pair()
    second.person('Zoe')
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    const path = join(await treeFolder(), (await stands())[0])
    const whole = readFileSync(path)
    const third = new Device('Neu')
    third.person('Eigene')
    for (const damage of [() => writeFileSync(path, whole.subarray(0, 200)), () => rmSync(path)]) {
      damage()
      await expect(third.join()).rejects.toThrow('noch nicht vollständig')
      expect(third.names()).toEqual(['Eigene'])
    }
    // Geht er ganz verloren, stellt ihn ein anderes Gerät aus seinem Bestand wieder her.
    for (let round = 0; round < 3; round++) for (const device of [first, second]) await device.sync()
    await third.join()
    expect(third.names()).toEqual(['Anna', 'Bert', 'Clara', 'Dora', 'Zoe'])
    await settle(first, second, third)
  })

  it('lädt aufgeräumte Pakete nicht erneut hoch, wenn der Gesamtstand verspätet eintrifft', async () => {
    const [first, second] = await pair()
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    const before = await files()
    for (const name of await stands()) rmSync(join(await treeFolder(), name))
    for (const device of [first, second]) await device.service.check()
    expect(await files()).toEqual(before)
  })

  it('ersetzt einen verlorenen Gesamtstand auch für die Änderungen eines entfernten Geräts', async () => {
    const [first, second] = await pair()
    const third = await newcomer()
    third.person('Von Neu')
    await third.service.leave()
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    for (const name of await stands()) rmSync(join(await treeFolder(), name))
    Device.cleanUpFrom = 1000
    for (const device of [first, second]) device.start()
    for (let round = 0; round < 2; round++) for (const device of [first, second]) await device.sync()
    expect((await newcomer('Letztes')).names()).toEqual(['Anna', 'Bert', 'Clara', 'Dora', 'Von Neu'])
  })

  it('holt nach dem Wiederherstellen einer alten Sicherung den neuesten Stand und meldet die alte Kennung ab', async () => {
    const [first, second] = await pair()
    const archive = join(base, 'alt.abk')
    await createBackup(second.database, archive)
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    await second.restore(archive)
    expect(await second.sync()).toMatchObject({ state: 'diverged' })
    await second.service.join()
    expect(second.names()).toEqual(['Anna', 'Bert', 'Clara', 'Dora'])
    await settle(first, second)
    expect((await first.service.check()).otherDevices).toHaveLength(1)
    await work(first, second, ['Emil', 'Fritz', 'Gerda'])
    expect((await files()).length).toBeLessThan(2)
    expect(readdirSync(await treeFolder())).toHaveLength(2)
  })

  it('meldet ein Gerät ab, das den Abgleich beendet', async () => {
    const [first, second] = await pair()
    second.person('Zuletzt')
    await second.service.leave()
    await first.sync()
    expect(first.names()).toEqual(['Anna', 'Zuletzt'])
    expect((await first.service.check()).otherDevices).toEqual([])
  })

  it('erkennt ein Gerät, das beim Aufräumen übersehen wurde', async () => {
    const [first, second] = await pair()
    const third = await newcomer()
    const { device } = JSON.parse(readFileSync(third.config, 'utf8')) as { device: string }
    // Der Cloud-Dienst hat sein Verzeichnis noch nicht übertragen.
    const folder = join(await treeFolder(), device)
    rmSync(folder, { recursive: true })
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    third.person('Emil')
    expect(await third.sync()).toMatchObject({ state: 'outdated' })
    await third.service.join()
    await settle(first, second, third)
    expect(first.names()).toEqual(['Anna', 'Bert', 'Clara', 'Dora', 'Emil'])
  })

  it.each([[undefined, 0], [{ eigen: 1 }, 2]])('löscht Dateien eines entfernten Geräts nur, wenn es davon wissen kann', (known, count) => {
    const best = { device: 'eigen', number: 1, known: { alt: 2, eigen: 1 } }
    const content = {
      infos: new Map([['alt', readInfo({ name: 'Alt', known })], ['eigen', readInfo({ known: { alt: 2 }, stand: best })]]),
      packages: new Map([['alt', [1, 2]]]), stands: new Map([['eigen', [1]]])
    }
    expect(planCleanUp({ device: 'eigen', known: best.known, removed: ['alt'] }, content, best, 50).packages).toHaveLength(count)
  })

  it('lässt fremde Dateien und Verzeichnisse stehen', async () => {
    const [first, second] = await pair()
    const folder = await treeFolder()
    mkdirSync(join(folder, 'Meine Fotos'))
    writeFileSync(join(folder, 'Meine Fotos', '000001.bin'), 'x')
    writeFileSync(join(folder, 'notiz.txt'), 'x')
    await work(first, second, ['Bert', 'Clara', 'Dora'])
    expect(readFileSync(join(folder, 'Meine Fotos', '000001.bin'), 'utf8')).toBe('x')
    expect(readFileSync(join(folder, 'notiz.txt'), 'utf8')).toBe('x')
  })
})
