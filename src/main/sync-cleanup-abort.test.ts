import { describe, expect, it, vi } from 'vitest'
import { SyncFolder } from './sync-folder'
import { snapshot } from './sync-test-devices'
import { Device, newcomer, pair, settle, work } from './sync-test-computers'

describe('Aufräumen', () => {
  it('übersteht einen Abbruch an jeder Stelle', async () => {
    const methods = ['writeStand', 'writeInfo', 'deletePackage', 'deleteStand', 'deleteDevice', 'writePackage'] as const
    const [first, second] = await pair()
    for (let stop = 0, reached = true; reached && stop < 40; stop++) {
      Device.cleanUpFrom = 1000
      first.start()
      second.start()
      await work(first, second, [`A${stop}`, `B${stop}`])
      Device.cleanUpFrom = 1
      first.start()
      second.start()
      let calls = 0
      const spies = methods.map((name) => {
        const original = SyncFolder.prototype[name] as (...args: never[]) => Promise<void>
        return vi.spyOn(SyncFolder.prototype, name).mockImplementation(async function (this: SyncFolder, ...args: unknown[]) {
          if (calls++ >= stop) throw new Error('Abbruch')
          return original.apply(this, args as never[])
        })
      })
      for (let round = 0; round < 3; round++) for (const device of [first, second]) await device.service.check()
      for (const spy of spies) spy.mockRestore()
      reached = calls > stop
      const probe = await newcomer(`Neu ${stop}`)
      expect(snapshot(probe.database)).toEqual(snapshot(first.database))
      await probe.service.leave()
      first.start()
      second.start()
      await settle(first, second)
    }
    expect(first.names().length).toBeGreaterThan(10)
  }, 60_000)
})
