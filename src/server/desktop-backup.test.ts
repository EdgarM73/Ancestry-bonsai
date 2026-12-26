import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { createBackup } from '../main/backup-service'
import { listPeople } from '../main/people-db'
import { base, pair, settle } from '../main/sync-test-computers'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder } from './test-server'

afterEach(cleanUp)

it('übernimmt die Sicherung eines Computers mit Geräteabgleich und gibt sie geändert zurück', async () => {
  const [computer, second] = await pair()
  const frodo = computer.person('Frodo')
  await computer.service.check()
  const archive = join(base, 'umzug.abk')
  await createBackup(computer.database, archive)

  const client = new Client((await startTestServer(oidcEnv(await startIssuer(), tempFolder()))).origin)
  await client.open('/')
  await client.call('people:list')
  await client.upload('backup:restore', 'umzug.abk', new Uint8Array(readFileSync(archive)))
  const people = await client.call('people:list')
  expect(people).toEqual(listPeople(computer.database))
  await client.call('people:update', { ...people.find(({ id }: { id: string }) => id === frodo.id), notes: 'auf dem Server' })
  await client.call('people:create', { id: '', firstName: 'Sam', lastName: 'Gamdschie' })

  const { content } = await client.call('backup:create')
  const back = join(base, 'zurueck.abk')
  writeFileSync(back, Buffer.from(content, 'base64'))
  await computer.restore(back)
  expect(computer.find('Sam')).toBeDefined()
  expect(computer.find('Frodo').notes).toBe('auf dem Server')
  // Hat sich im gemeinsamen Ordner nichts getan, gelangt die Arbeit vom Server auch auf das andere Gerät.
  await settle(computer, second)
  expect(second.find('Sam')).toBeDefined()
  expect(second.find('Frodo').notes).toBe('auf dem Server')
})
