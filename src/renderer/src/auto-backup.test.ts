import { describe, expect, it } from 'vitest'
import { backupReason, createAutoBackup, createSyncBackups, expiredBackups, type BackupFolder } from './auto-backup'
import { decodeBase64, encodeBase64, phoneFiles, phoneHost } from './phone'

function setUp() {
  const files = new Map<string, { content: Uint8Array; savedAt: number }>()
  const memory = new Map<string, string>()
  const state = { people: 3, version: 1, now: new Date(2026, 11, 1, 9), fail: false }
  const folder: BackupFolder = {
    list: async () => [...files].map(([name, { content, savedAt }]) => ({ name, size: content.length, savedAt })),
    read: async (name) => files.get(name)!.content,
    write: async (name, content) => {
      if (state.fail) throw new Error('voll')
      files.set(name, { content, savedAt: state.now.getTime() })
    },
    remove: async (name) => void files.delete(name)
  }
  const backup = createAutoBackup(async () => ({
    report: { fileName: 'x.abk', people: state.people, createdAt: '', sha256: String(state.version) },
    content: Uint8Array.of(state.version)
  }), folder, { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) }, () => state.now)
  return { state, files, backup, folder }
}

describe('Sicherungen für den Geräteabgleich', () => {
  it('entstehen vor dem ersten Übernehmen eines Tages und verdrängen keine automatischen', async () => {
    const { state, files, backup, folder } = setUp()
    await backup.run()
    const sync = createSyncBackups(folder, () => state.now)
    for (let day = 1; day <= 9; day++) {
      state.now = new Date(2026, 11, day, 9)
      expect(await sync.hasDailyBackup()).toBe(false)
      await sync.keepBackup('vor-abgleich-', Uint8Array.of(day))
      expect(await sync.hasDailyBackup()).toBe(true)
    }
    await sync.keepBackup('vor-einrichten-', Uint8Array.of(0))
    expect([...files.keys()]).toEqual(['automatisch-2026-12-01.abk',
      ...[3, 4, 5, 6, 7, 8, 9].map((day) => `vor-abgleich-2026-12-0${day}.abk`), 'vor-einrichten-2026-12-09-09-00-00.abk'])
    expect([...files.keys()].map(backupReason).filter(Boolean)).toHaveLength(8)
  })

  it('melden, wenn das Ablegen scheitert', async () => {
    const { state, folder } = setUp()
    state.fail = true
    await expect(createSyncBackups(folder).keepBackup('vor-abgleich-', Uint8Array.of(1))).rejects.toThrow('voll')
  })
})

it('reicht Anfragen des Abgleichs unverändert an Android weiter', async () => {
  const calls: unknown[] = []
  const answers: Record<string, object> = { request: { status: 200, headers: { a: 'b' }, data: encodeBase64(Uint8Array.of(0, 255)) }, reveal: {} }
  const host = phoneHost({
    nativePromise: async (_plugin, method, options) => { calls.push([method, options]); return answers[method] },
    addListener: () => undefined
  }, setUp().folder)
  const request = { id: '1', url: 'https://baum.example/abgleich/', method: 'PUT', headers: {}, limit: 5 }
  expect(await host.request({ ...request, body: Uint8Array.of(1, 2) })).toEqual({ status: 200, headers: { a: 'b' }, body: Uint8Array.of(0, 255) })
  expect(calls[0]).toEqual(['request', { ...request, timeout: 20_000, data: 'AQI=' }])
  answers.request = { status: 200, headers: {}, tooLarge: true }
  expect(await host.request(request)).toEqual({ status: 200, headers: {} })
  answers.request = { blocked: true }
  expect(await host.request(request)).toEqual({ blocked: true })
  expect(await host.reveal('x')).toBeUndefined()
})

describe('Automatische Sicherung', () => {
  it('behält je Tag den letzten Stand und davon sieben', async () => {
    const { state, files, backup } = setUp()
    for (let day = 1; day <= 9; day++) {
      state.now = new Date(2026, 11, day, 9)
      state.version++
      await backup.run()
      state.now = new Date(2026, 11, day, 23, 59)
      state.version++
      await backup.run()
    }
    expect([...files.keys()]).toEqual([3, 4, 5, 6, 7, 8, 9].map((day) => `automatisch-2026-12-0${day}.abk`))
    expect(files.get('automatisch-2026-12-09.abk')!.content).toEqual(Uint8Array.of(19))
    expect((await backup.list())[0].name).toBe('automatisch-2026-12-09.abk')
  })

  it('schreibt nichts, wenn sich nichts geändert hat', async () => {
    const { state, files, backup } = setUp()
    await backup.run()
    state.now = new Date(2026, 11, 20)
    await backup.run()
    expect([...files.keys()]).toEqual(['automatisch-2026-12-01.abk'])
    files.clear()
    await backup.run()
    expect([...files.keys()]).toEqual(['automatisch-2026-12-20.abk'])
  })

  it('ersetzt gute Sicherungen nicht durch einen leeren Bestand', async () => {
    const { state, files, backup } = setUp()
    await backup.run()
    state.people = 0
    state.version++
    await backup.run()
    await backup.keepCurrent()
    expect([...files.values()].map(({ content }) => content[0])).toEqual([1])
  })

  it('hält den Stand vor einer Wiederherstellung getrennt fest', async () => {
    const { state, files, backup } = setUp()
    await backup.run()
    for (let second = 0; second < 5; second++) {
      state.now = new Date(2026, 11, 1, 10, 0, second)
      await backup.keepCurrent()
    }
    expect([...files.keys()]).toEqual(['automatisch-2026-12-01.abk',
      ...[2, 3, 4].map((second) => `vor-wiederherstellung-2026-12-01-10-00-0${second}.abk`)])
  })

  it('meldet einen Fehler und versucht es beim nächsten Mal erneut', async () => {
    const { state, files, backup } = setUp()
    state.fail = true
    await expect(backup.run()).rejects.toThrow('voll')
    state.fail = false
    await backup.run()
    expect(files.size).toBe(1)
  })

  it('rührt fremde Dateien nicht an', () => {
    expect(expiredBackups(Array.from({ length: 20 }, (_, index) => `anderes-${index}.abk`))).toEqual([])
  })
})

describe('Brücke zu Android', () => {
  it('überträgt Bytes unverändert', () => {
    const content = Uint8Array.from({ length: 100_000 }, (_, index) => (index * 7) % 256)
    expect(encodeBase64(content)).toBe(Buffer.from(content).toString('base64'))
    expect(decodeBase64(encodeBase64(content))).toEqual(content)
    expect(decodeBase64(encodeBase64(new Uint8Array()))).toEqual(new Uint8Array())
  })

  it('erkennt eine abgebrochene Auswahl', async () => {
    const calls: unknown[] = []
    const files = phoneFiles({ addListener: () => undefined, nativePromise: async (...call) => {
      calls.push(call)
      return { saved: false }
    } })
    expect(await files.save('a.abk', Uint8Array.of(1))).toBe(false)
    expect(calls).toEqual([['Bonsai', 'saveFile', { name: 'a.abk', data: 'AQ==' }]])
  })
})
