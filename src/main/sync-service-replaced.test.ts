import { copyFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createBackup } from './backup-service'
import { captureBackfill } from './sync-db'
import { base, Device, pair, password, settle, shared } from './sync-test-computers'

describe('Ausgetauschter Bestand', () => {
  async function restored(): Promise<[Device, Device]> {
    const [first, second] = await pair()
    const archive = join(base, 'alt.abk')
    await createBackup(first.database, archive)
    first.person('Clara')
    second.person('Dora')
    await settle(first, second)
    await first.restore(archive)
    expect(await first.service.check()).toMatchObject({ state: 'diverged', incoming: 0 })
    expect(first.names()).toEqual(['Anna'])
    await expect(first.service.listOpen()).rejects.toThrow('nicht bereit')
    return [first, second]
  }

  it('hält nach dem Wiederherstellen an und holt auf Wunsch den neuesten Stand', async () => {
    const [first, second] = await restored()
    expect(await second.sync()).toMatchObject({ state: 'ready', incoming: 0 })
    expect((await first.service.join()).people).toBe(3)
    await settle(first, second)
    expect(first.names()).toEqual(['Anna', 'Clara', 'Dora'])
  })

  it('legt auf Wunsch den alten Stand für alle fest', async () => {
    const [first, second] = await restored()
    await first.service.publishForAll()
    expect(await second.sync()).toMatchObject({ state: 'replaced' })
    second.person('Emil')
    await second.sync()
    expect(second.names()).toEqual(['Anna', 'Clara', 'Dora', 'Emil'])
    const { backupPath } = await second.service.join()
    expect(existsSync(backupPath!)).toBe(true)
    await settle(first, second)
    expect(second.names()).toEqual(['Anna'])
  })

  it('beendet den Abgleich, ohne Daten zu verändern', async () => {
    const [first] = await restored()
    expect(await first.service.leave()).toMatchObject({ state: 'off', wasSynced: false })
    expect(first.names()).toEqual(['Anna'])
    expect(existsSync(first.config)).toBe(false)
  })

  it('erkennt auch eine Sicherung, seit der nur andere Geräte etwas geändert haben', async () => {
    const [first, second] = await pair()
    const archive = join(base, 'alt.abk')
    await createBackup(first.database, archive)
    second.person('Dora')
    await settle(first, second)
    await first.restore(archive)
    expect(await first.service.check()).toMatchObject({ state: 'diverged' })
  })

  it.each([1, 2, 3])('erkennt eine alte Sicherung auch, wenn der Nachtrag beim Öffnen Nummern vergibt (%i)', async (count) => {
    const [first, second] = await pair()
    const archive = join(base, 'alt.abk')
    await createBackup(first.database, archive)
    first.person('Clara')
    await first.sync()
    first.person('Dora')
    await settle(first, second)
    await first.restore(archive)
    for (let index = 0; index < count; index++) {
      captureBackfill(first.database, () => first.database.prepare(
        "INSERT INTO repositories (id, name, import_key, updated_at) VALUES (?, 'Archiv', ?, '2026-01-01')").run(`r${index}`, `r${index}`))
    }
    // Die Nachträge haben wirklich Nummern belegt, die im Ordner schon vergeben sind.
    const own = first.database.prepare(`
      SELECT backfill FROM sync_packages WHERE device_id = (SELECT device_id FROM sync_state) ORDER BY seq
    `).pluck().all()
    expect(own.slice(-count)).toEqual(Array(count).fill(1))
    expect(await first.service.check()).toMatchObject({ state: 'diverged' })
    expect(await second.sync()).toMatchObject({ state: 'ready', incoming: 0 })
  })

  it('erkennt eine kopierte Datenbank, die dieselben Nummern vergibt', async () => {
    const [first] = await pair()
    const archive = join(base, 'kopie.abk')
    await createBackup(first.database, archive)
    const copy = new Device('Kopie')
    await copy.restore(archive)
    expect(await copy.service.check()).toMatchObject({ state: 'off', wasSynced: true })
    mkdirSync(join(copy.folder, 'profil'))
    copyFileSync(first.config, copy.config)
    copy.person('Bernd')
    renameSync(shared, `${shared}-getrennt`)
    await copy.service.check()
    renameSync(`${shared}-getrennt`, shared)
    first.person('Clara')
    await first.sync()
    expect(await copy.service.check()).toMatchObject({ state: 'diverged' })
    expect(copy.names()).toEqual(['Anna', 'Bernd'])
  })

  it('beginnt nach einer beschädigten Einstellungsdatei neu', async () => {
    const [first] = await pair()
    for (const content of ['{', '{"folder":"relativ"}']) {
      writeFileSync(first.config, content)
      expect(await first.start().check()).toMatchObject({ state: 'off', wasSynced: true })
    }
    await expect(first.service.unlock(password)).rejects.toThrow('nicht eingerichtet')
    await expect(first.service.publishForAll()).rejects.toThrow('nicht eingerichtet')
    await first.join()
    expect(first.names()).toEqual(['Anna'])
  })
})
