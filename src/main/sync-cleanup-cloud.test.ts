import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { listPeople, updatePerson } from './people-db'
import { base, Device, password, randomFrom, settle, shared } from './sync-test-computers'
import { expectValid, snapshot } from './sync-test-devices'

/** Ein Cloud-Dienst: Jedes Gerät hat seine eigene Kopie, Änderungen kommen verspätet und in beliebiger Reihenfolge an. */
class Cloud {
  private readonly copies: Array<{ folder: string; seen: Map<string, Buffer>; pending: Map<string, Buffer | undefined> }> = []
  private readonly files = new Map<string, Buffer>()

  connect(name: string): string {
    const folder = join(base, `kopie-${name}`)
    mkdirSync(folder)
    this.copies.push({ folder, seen: new Map(), pending: new Map(this.files) })
    return folder
  }

  /** Lädt alles Geänderte hoch und liefert einen zufälligen Teil des Ausstehenden aus. */
  transfer(isDelivered: () => boolean): void {
    for (const copy of this.copies) {
      const now = new Map(readdirSync(copy.folder, { recursive: true, encoding: 'utf8' })
        .filter((name) => statSync(join(copy.folder, name)).isFile()).map((name) => [name, readFileSync(join(copy.folder, name))]))
      for (const name of new Set([...now.keys(), ...copy.seen.keys()])) {
        const content = now.get(name)
        if (content && copy.seen.get(name)?.equals(content)) continue
        if (content) this.files.set(name, content)
        else this.files.delete(name)
        copy.pending.delete(name)
        for (const other of this.copies) if (other !== copy) other.pending.set(name, content)
      }
      copy.seen = now
    }
    for (const { folder, seen, pending } of this.copies) {
      for (const [name, content] of [...pending]) {
        if (!isDelivered()) continue
        pending.delete(name)
        if (content) {
          mkdirSync(dirname(join(folder, name)), { recursive: true })
          writeFileSync(join(folder, name), content)
          seen.set(name, content)
        } else {
          rmSync(join(folder, name), { force: true })
          seen.delete(name)
        }
      }
    }
  }
}

describe('Zufällige Abläufe über einen langsamen Cloud-Dienst', () => {
  it.each([1, 2, 3, 4])('verlieren nichts und enden gleich (Startwert %i)', async (seed) => {
    Device.cleanUpFrom = 2
    const random = randomFrom(seed)
    const cloud = new Cloud()
    const added = ['Anna']
    const connect = async (name: string): Promise<Device> => {
      const device = new Device(name)
      const folder = cloud.connect(name)
      cloud.transfer(() => true)
      await device.join(folder)
      return device
    }
    const first = new Device('Erster')
    first.person('Anna')
    await first.service.selectFolder(cloud.connect('Erster'))
    await first.service.setUp(password)
    const devices = [first, await connect('Zweiter'), await connect('Dritter')]
    const run = async (device: Device): Promise<void> => {
      const { state } = await device.sync()
      // Fehlt noch etwas, bleibt das Gerät angehalten und versucht es später erneut.
      if (state === 'outdated') await device.service.join().catch((error: Error) => expect(error.message).toContain('noch nicht vollständig'))
      else expect(state).toBe('ready')
    }
    for (let step = 0; step < 120; step++) {
      const device = devices[random(3)]
      const people = listPeople(device.database)
      const action = random(20)
      if (action < 5) {
        added.push(`P${step}`)
        device.person(`P${step}`)
      } else if (action < 7) {
        updatePerson(device.database, { ...people[random(people.length)], notes: `N${step}` })
      } else if (action === 7 && step % 3 === 0) {
        const { otherDevices, state } = await device.service.check()
        if (state === 'ready' && otherDevices.length > 0) await device.service.removeDevice(otherDevices[random(otherDevices.length)].id)
      } else if (action < 14) await run(device)
      else cloud.transfer(() => random(3) === 0)
    }
    for (let round = 0; round < 8; round++) {
      for (const device of devices) {
        await run(device)
        cloud.transfer(() => true)
      }
    }
    await settle(...devices)
    expectValid(first.database)
    expect(first.names()).toEqual(expect.arrayContaining(added))
    const last = await connect('Letzter')
    expect(snapshot(last.database)).toEqual(snapshot(first.database))
    expect(devices.flatMap(({ failures }) => failures)).toEqual([])
    expect(readdirSync(shared)).toEqual([])
  }, 60_000)
})
