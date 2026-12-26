import { describe, expect, it } from 'vitest'
import { updatePerson, softDeletePerson, listPeople } from './people-db'
import { packageFiles, Device, newcomer, pair, randomFrom, settle, treeFolder } from './sync-test-computers'
import { expectValid, snapshot } from './sync-test-devices'

describe('Zufällige Abläufe mit Aufräumen, Entfernen und neuen Geräten', () => {
  it.each([1, 2, 3, 4])('enden auf allen Geräten gleich (Startwert %i)', async (seed) => {
    Device.cleanUpFrom = 2
    const random = randomFrom(seed)
    const devices: Device[] = [...await pair(), await newcomer('Dritter')]
    const added = new Set(['Anna'])
    for (let step = 0; step < 90; step++) {
      const device = devices[random(devices.length)]
      const people = listPeople(device.database)
      const action = random(24)
      if (action < 6) {
        added.add(`P${step}`)
        device.person(`P${step}`)
      } else if (action < 9 && people.length > 0) {
        updatePerson(device.database, { ...people[random(people.length)], notes: `N${step}` })
      } else if (action === 9 && people.length > 3) {
        const { id, firstName } = people[random(people.length)]
        added.delete(firstName)
        softDeletePerson(device.database, id)
      } else if (action === 10 && devices.length > 2) {
        const { otherDevices } = await device.service.check()
        if (otherDevices.length > 0) await device.service.removeDevice(otherDevices[random(otherDevices.length)].id)
      } else if (action === 11 && devices.length < 4) {
        const next = await newcomer(`Gerät ${step}`).catch((error: Error) => error)
        if (next instanceof Device) devices.push(next)
      } else if (action === 12) {
        device.start()
      } else if (action < 16) {
        // Gelesen, aber noch nicht übernommen.
        await device.service.check()
      } else {
        const status = await device.sync()
        if (status.state === 'outdated') await device.service.join()
        else expect(status.state).toBe('ready')
      }
    }
    for (let round = 0; round < 5; round++) {
      for (const device of devices) if ((await device.sync()).state === 'outdated') await device.service.join()
    }
    await settle(...devices)
    expectValid(devices[0].database)
    // Keine angelegte Person darf fehlen; eine gelöschte darf nach einer Änderung woanders noch da sein.
    expect(devices[0].names()).toEqual(expect.arrayContaining([...added]))
    const last = await newcomer('Letzter')
    expect(snapshot(last.database)).toEqual(snapshot(devices[0].database))
    expect(packageFiles(await treeFolder()).some((name) => name.includes('stand-'))).toBe(true)
    expect(devices.flatMap(({ failures }) => failures)).toEqual([])
  }, 60_000)
})
