import type Database from 'better-sqlite3'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it } from 'vitest'
import { runCommand } from '../match-server/command'
import type { RunningService } from '../match-server/service'
import { cleanUp, tempFolder } from '../server/test-server'
import { decodeEntries } from '../shared/person-match-remote'
import type { Person } from '../shared/types'
import { openDatabase } from './database'
import { MatchService, type MatchServiceOptions } from './match-service'
import { protectInWorker, serveMatchWorker, type HostSide } from './match-worker-host'
import { createPerson, listPeople, softDeletePerson, updatePerson } from './people-db'

const closing: Array<() => unknown> = []
afterEach(async () => {
  for (const close of closing.splice(0).reverse()) await close()
  await cleanUp()
})

type Env = Record<string, string>

async function start(name: string, env: Env): Promise<{ service: RunningService; invite: (person: string) => Promise<string> }> {
  const service = (await runCommand([name], { PORT: '0', ...env }, () => {}))!
  closing.push(() => service.close())
  const invite = async (person: string): Promise<string> => {
    const lines: string[] = []
    await runCommand([name, 'einladen', person], { ...env, ORIGIN: `http://127.0.0.1:${service.port}` }, (line) => lines.push(line))
    return lines[0]
  }
  return { service, invite }
}

async function startServices(more: Env = {}) {
  const keyEnv: Env = { DATA_DIR: tempFolder(), ...more }
  const key = await start('schluessel', keyEnv)
  const lines: string[] = []
  await runCommand(['schluessel', 'oeffentlich'], keyEnv, (line) => lines.push(line))
  const exchange = await start('austausch', { DATA_DIR: tempFolder(), PUBLIC_KEY: lines[0] })
  return { key, exchange }
}

/** Derselbe Ablauf wie mit einem Thread, nur ohne eigene Datei dafür. */
const protect = protectInWorker(() => {
  const { port1, port2 } = new MessageChannel()
  serveMatchWorker(port2)
  return Object.assign(port1, { terminate: () => port1.close() }) as unknown as HostSide
})

const person = (firstName: string, more: Partial<Person> = {}): Person => ({
  id: '', firstName, lastName: 'Ahrens', birthDate: '3 MAR 1850', birthPlace: 'Ulm', private: false, death: { date: '4 APR 1910' }, ...more
})

function device(people: Person[], more: Partial<MatchServiceOptions> = {}) {
  const folder = tempFolder()
  let database = openDatabase(join(folder, 'baum.sqlite'))
  closing.push(() => database.close())
  for (const entry of people) createPerson(database, entry)
  const path = join(folder, 'personenabgleich.sqlite')
  const failures: string[] = []
  const create = (changes: Partial<MatchServiceOptions> = {}): MatchService => {
    const service = new MatchService({
      path: () => path, database: () => database, protect,
      keys: { protect: async (text) => Buffer.from(text).toString('base64'), reveal: async (text) => Buffer.from(text, 'base64').toString() },
      onFailure: (action) => failures.push(action), ...more, ...changes
    })
    closing.push(() => {
      service.close()
      ;(service as unknown as { store?: { close(): void } }).store?.close()
    })
    return service
  }
  return { path, failures, create, service: create(), get database() { return database }, set database(next: Database.Database) { database = next } }
}

async function waitFor(service: MatchService) {
  for (;;) {
    const status = await service.status()
    if (!status.progress) return status
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

async function upload(service: MatchService) {
  await service.startUpload()
  return waitFor(service)
}

describe('Personenabgleich in der App', () => {
  it('nimmt Einladungen an, meldet Treffer einmal und vermittelt den Kontakt', async () => {
    const { key, exchange } = await startServices()
    const a = device([person('Anna'), person('Bernd', { private: true }), person('Clara', { death: undefined, birthDate: '1990' })])
    const b = device([person('Anna'), person('Dora', { birthDate: '1 JAN 1801', birthPlace: 'Kiel' })])
    expect(await a.service.status()).toEqual({ state: 'off', matches: 0, news: 0 })
    expect(existsSync(a.path)).toBe(false)

    // Die Reihenfolge ist gleichgültig.
    expect(await a.service.accept(await exchange.invite('A'), await key.invite('A'))).toMatchObject({ state: 'ready', matches: 0, news: 0 })
    await b.service.accept(await key.invite('B'), await exchange.invite('B'))
    const preview = await a.service.preview()
    expect(preview).toMatchObject({ people: 3, participants: 1, free: 150_000 })
    expect(preview.missing).toBeGreaterThan(5)

    expect(await upload(a.service)).toMatchObject({ uploadedPeople: 1, withdrawn: 0, matches: 0, news: 0 })
    expect(await upload(b.service)).toMatchObject({ uploadedPeople: 2, matches: 1, news: 1 })
    expect(await a.service.preview()).toMatchObject({ missing: 0, free: 150_000 - preview.missing })

    const [found] = await b.service.list(false)
    const anna = listPeople(b.database).find(({ firstName }) => firstName === 'Anna')!
    expect(found).toMatchObject({ number: 1, allowed: false, matches: [{ personId: anna.id, level: 'likely' }] })
    expect(await b.service.status()).toMatchObject({ matches: 1, news: 0 })

    const [other] = await a.service.list(true)
    await b.service.setContact(found.code, ' b@example.org ')
    expect((await a.service.list(false))[0].contact).toBeUndefined()
    await a.service.setContact(other.code, 'a@example.org')
    expect((await a.service.list(false))[0]).toMatchObject({ allowed: true, contact: 'b@example.org' })
    // Bei B ist die Freigabe neu, sobald die App das nächste Mal nachfragt.
    const later = b.create({ now: () => new Date(Date.now() + 1000) })
    await later.status()
    await expect.poll(async () => (await later.status()).news).toBe(1)
    await a.service.setContact(other.code)
    expect((await b.service.list(false))[0].contact).toBeUndefined()
    await expect(a.service.setContact(other.code, ' ')).rejects.toThrow('Kontaktangaben')

    expect(await a.service.leave(false)).toEqual({ state: 'off', matches: 0, news: 0 })
    expect(existsSync(a.path)).toBe(false)
    expect(await b.service.list(true)).toEqual([])
    expect([...a.failures, ...b.failures]).toEqual([])
  })

  it('zeigt genau das, was über die Leitung geht', async () => {
    const { key, exchange } = await startServices()
    const sent: Array<{ url: string; body: Uint8Array | string }> = []
    const { service, database } = device([person('Anna'), person('Bernd', { private: true }), person('Clara', { death: undefined, birthDate: '1990' })], {
      fetch: (url, init) => {
        if (init.body) sent.push({ url, body: init.body as Uint8Array | string })
        return fetch(url, init)
      }
    })
    const anna = listPeople(database).find(({ firstName }) => firstName === 'Anna')!.id
    // Schon vor der Teilnahme, ohne etwas zu übertragen oder anzulegen.
    const planned = service.data(true)
    expect(planned).toMatchObject({ kind: 'planned', people: [{ personId: anna }] })
    const before = service.dataEntry(anna)
    expect(before).toMatchObject({ padding: [] })
    expect(before.id).toBeUndefined()
    expect(before.tokens.every(({ token }) => token === undefined)).toBe(true)
    expect(() => service.data(false)).toThrow('noch nichts hochgeladen')
    expect(sent).toEqual([])

    await service.accept(await key.invite('A'), await exchange.invite('A'))
    expect(() => service.dataEntry(anna)).toThrow('nicht mehr aktuell')
    await upload(service)
    const bodies = sent.filter(({ url }) => url.endsWith('/v1/eintraege')).map(({ body }) => body as Uint8Array)
    expect(bodies).toHaveLength(1)
    const [entry, ...others] = decodeEntries(bodies[0])
    expect(others).toEqual([])
    const shown = service.data(false)
    expect(shown).toMatchObject({ kind: 'sent', bytes: bodies[0].length, people: [{ personId: anna, meaningful: before.tokens.length }] })
    const after = service.dataEntry(anna)
    expect(after.id).toBe(entry.id)
    expect([...after.tokens.map(({ token }) => token!), ...after.padding].sort().join('')).toBe(Buffer.from(entry.tokens).toString('hex'))
    // Was der Schlüsseldienst bekam, enthält weder Klartext noch ein Kennzeichen.
    const asked = Buffer.concat(sent.filter(({ url }) => url.endsWith('/v1/auswerten')).map(({ body }) => Buffer.from(body as Uint8Array)))
    expect(asked.length).toBe(before.tokens.length * 32)
    for (const { token } of after.tokens) expect(asked.includes(Buffer.from(token!, 'hex'))).toBe(false)
    expect(asked.toString('latin1')).not.toMatch(/anna|ulm/i)

    // Ein erneutes Hochladen ohne Änderung ginge genauso hinaus.
    service.data(true)
    expect(new Set(service.dataEntry(anna).tokens.map(({ token }) => token))).toEqual(new Set(after.tokens.map(({ token }) => token)))
    expect(service.dataEntry(anna)).toMatchObject({ id: after.id, padding: after.padding })
    updatePerson(database, { ...listPeople(database).find(({ id }) => id === anna)!, private: true })
    expect(service.data(true).people).toEqual([])
    expect(service.data(false).people).toHaveLength(1)
  })

  it('weist auch bei wenigen gleichen Kennzeichen auf wahrscheinliche Treffer hin, auf mögliche nur auf Wunsch', async () => {
    const { key, exchange } = await startServices()
    // Anderer Nachname, also bleiben nur wenige gemeinsame Merkmale; Doras Orte sind außerdem unbekannt.
    const dora = { birthDate: '1 JAN 1801', birthPlace: undefined }
    const a = device([person('Anna'), person('Dora', dora)])
    const b = device([person('Anna', { lastName: 'Zoller' }), person('Dora', { ...dora, lastName: 'Zoller' })])
    for (const { service } of [a, b]) {
      await service.accept(await key.invite('X'), await exchange.invite('X'))
      await upload(service)
    }
    expect(await b.service.status()).toMatchObject({ matches: 1, news: 1 })
    const levels = async (weak: boolean) => (await b.service.list(weak)).flatMap(({ matches }) => matches.map(({ level }) => level))
    expect(await levels(false)).toEqual(['likely'])
    expect(await levels(true)).toEqual(['likely', 'possible'])
    expect(await b.service.status()).toMatchObject({ matches: 1, news: 0 })
  })

  it('weist auf inzwischen private und gelöschte Personen hin und nimmt sie beim Hochladen heraus', async () => {
    const { key, exchange } = await startServices()
    const a = device([person('Anna'), person('Bernd'), person('Dora')])
    await a.service.accept(await key.invite('A'), await exchange.invite('A'))
    await upload(a.service)
    const [anna, bernd] = listPeople(a.database)
    updatePerson(a.database, { ...anna, private: true })
    softDeletePerson(a.database, bernd.id)
    expect(await a.service.status()).toMatchObject({ uploadedPeople: 3, withdrawn: 2 })
    expect(await upload(a.service)).toMatchObject({ uploadedPeople: 1, withdrawn: 0 })
    // Auch der Klartext der beiden ist danach vergessen.
    expect((await a.service.preview()).missing).toBe(0)
    updatePerson(a.database, { ...anna, private: false })
    expect((await a.service.preview()).missing).toBeGreaterThan(0)
  })

  it('lädt niemanden hoch, der während des Rechnens privat wird', async () => {
    const { key, exchange } = await startServices()
    const a = device([person('Anna'), person('Bernd')], {
      protect: async (inputs, publicKey, ask, onBatch, signal) => {
        await protect(inputs, publicKey, ask, onBatch, signal)
        updatePerson(a.database, { ...listPeople(a.database)[0], private: true })
      }
    })
    await a.service.accept(await key.invite('A'), await exchange.invite('A'))
    expect(await upload(a.service)).toMatchObject({ uploadedPeople: 1, withdrawn: 0 })
  })

  it('entfernt eine privat gewordene Person auch, wenn die Antwort auf das Hochladen verloren ging', async () => {
    const { key, exchange } = await startServices()
    let isLost = true
    const sent: string[] = []
    const a = device([person('Anna')], {
      fetch: async (url, init) => {
        const response = await fetch(url, init)
        if (init?.method !== 'PUT') return response
        sent.push(await response.clone().text())
        if (isLost) throw new Error('Verbindung getrennt')
        return response
      }
    })
    await a.service.accept(await key.invite('A'), await exchange.invite('A'))
    expect(await upload(a.service)).toMatchObject({ unsent: true, withdrawn: 0 })
    updatePerson(a.database, { ...listPeople(a.database)[0], private: true })
    expect(await a.service.status()).toMatchObject({ unsent: true, withdrawn: 1 })
    isLost = false
    const status = await upload(a.service)
    expect(status).toMatchObject({ uploadedPeople: 0, withdrawn: 0 })
    expect([status.unsent, status.problem]).toEqual([undefined, undefined])
    expect(sent.map((text) => JSON.parse(text))).toEqual([{ entries: 1 }, { entries: 0 }])
  })

  it('bricht ab, wenn inzwischen ein anderer Stammbaum geöffnet wurde', async () => {
    const { key, exchange } = await startServices()
    const a = device([person('Anna')], {
      protect: async (...task) => {
        await protect(...task)
        a.database.close()
        a.database = openDatabase(join(tempFolder(), 'anderer.sqlite'))
      }
    })
    await a.service.accept(await key.invite('A'), await exchange.invite('A'))
    const status = await upload(a.service)
    expect(status.problem).toContain('anderer Stammbaum')
    expect(status.uploadedAt).toBeUndefined()
  })

  it('behält berechnete Kennzeichen beim Anhalten und nach einem Fehler', async () => {
    const { key, exchange } = await startServices()
    let steps = 0
    const a = device([person('Anna')], {
      protect: async (inputs, publicKey, ask, onBatch, signal) => {
        if (++steps > 1) return protect(inputs, publicKey, ask, onBatch, signal)
        await protect(inputs.slice(0, 4), publicKey, ask, onBatch, signal)
        await new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
      }
    })
    await a.service.accept(await key.invite('A'), await exchange.invite('A'))
    const { missing } = await a.service.preview()
    await a.service.startUpload()
    await expect.poll(async () => (await a.service.status()).progress?.done).toBe(4)
    await expect(a.service.accept('', '')).rejects.toThrow('gerade hochgeladen')
    const stopped = await a.service.cancelUpload()
    expect(stopped.problem).toContain('angehalten')
    expect(stopped.progress).toBeUndefined()
    expect(await a.service.preview()).toMatchObject({ missing: missing - 4, free: 150_000 - 4 })

    await exchange.service.close()
    closing.splice(1, 1)
    expect(await upload(a.service)).toMatchObject({ unsent: true, problem: expect.stringContaining('antwortet nicht') })
    expect(a.failures).toEqual(['upload'])
    expect((await a.service.preview()).missing).toBe(0)
    // Ohne Verbindung lässt sich beim Server nichts löschen; das darf nicht wie ein Erfolg aussehen.
    await expect(a.service.leave(false)).rejects.toThrow('antwortet nicht')
    expect((await a.service.status()).state).toBe('ready')
    expect((await a.service.leave(true)).state).toBe('off')
  })

  it('meldet ein erschöpftes Kontingent und einen leeren Bestand', async () => {
    const { key, exchange } = await startServices({ QUOTA: '3' })
    const a = device([person('Anna')])
    await a.service.accept(await key.invite('A'), await exchange.invite('A'))
    expect((await upload(a.service)).problem).toContain('Kontingent')
    const b = device([person('Bernd', { private: true })])
    await b.service.accept(await key.invite('B'), await exchange.invite('B'))
    expect((await upload(b.service)).problem).toContain('noch niemanden')
  })

  it('lehnt falsche Einladungen ab, ohne etwas zu speichern', async () => {
    const { key, exchange } = await startServices()
    const a = device([])
    const [first, second] = [await key.invite('A'), await exchange.invite('A')]
    await expect(a.service.accept(first, first)).rejects.toThrow('zwei Einladungen zum Schlüsseldienst')
    await expect(a.service.accept(second, second)).rejects.toThrow('zwei Einladungen zum Austauschserver')
    await expect(a.service.accept(first, 'x')).rejects.toThrow('keine vollständige Einladung')
    await expect(a.service.accept(first, second.replace(/#./, second.includes('#A') ? '#B' : '#A'))).rejects.toThrow('Zugang gilt nicht')
    const page = device([], { fetch: async () => new Response('<html>Welcome</html>') })
    await expect(page.service.accept(first, second)).rejects.toThrow('antwortet kein Personenabgleich')
    for (const { service, path } of [a, page]) {
      await expect(service.preview()).rejects.toThrow('zuerst die Einladungen')
      expect(existsSync(path)).toBe(false)
    }
  })

  it('behält den Stand nach einem Neustart und fragt ohne geschützten Speicher erneut nach den Einladungen', async () => {
    const { key, exchange } = await startServices()
    const a = device([person('Anna')])
    const codes = [await key.invite('A'), await exchange.invite('A')] as const
    await a.service.accept(...codes)
    const { uploadedAt } = await upload(a.service)
    expect(uploadedAt).toBeDefined()
    expect(await a.create().status()).toMatchObject({ state: 'ready', uploadedAt, uploadedPeople: 1 })
    const secret = codes[1].split('#')[1]
    expect(readFileSync(a.path).includes(secret)).toBe(false)

    const locked = a.create({ keys: { protect: async () => undefined, reveal: async () => undefined } })
    expect(await locked.status()).toMatchObject({ state: 'locked', uploadedAt })
    await expect(locked.leave(false)).rejects.toThrow('zuerst die Einladungen')
    expect(await locked.accept(...codes)).toMatchObject({ state: 'ready', uploadedAt })
    // Mit einem neuen Konto ist dort noch nichts hochgeladen, die Kennzeichen gelten aber weiter.
    const renewed = await locked.accept(codes[0], await exchange.invite('A neu'))
    expect(renewed.uploadedAt).toBeUndefined()
    expect((await locked.preview()).missing).toBe(0)
    // Ein anderer Schlüssel macht alle Kennzeichen wertlos.
    const other = await startServices()
    await locked.accept(await other.key.invite('A'), await other.exchange.invite('A'))
    expect((await locked.preview()).missing).toBeGreaterThan(0)
  })

  it('lässt sich mit unlesbarer Datei neu beginnen', async () => {
    const a = device([])
    writeFileSync(a.path, 'keine Datenbank, aber lang genug, um als Datei zu gelten')
    expect(await a.service.status()).toMatchObject({ state: 'broken', problem: expect.stringContaining('nicht lesbar') })
    expect(await a.service.leave(true)).toEqual({ state: 'off', matches: 0, news: 0 })
  })
})

describe('Thread für die Kennzeichen', () => {
  const never = new AbortController().signal
  const host = (events: Partial<Record<'message' | 'error' | 'exit', unknown>>): HostSide => ({
    postMessage: () => {}, terminate: () => {},
    on: (event: string, listener: (value: never) => void) => {
      if (event in events) queueMicrotask(() => listener(events[event as 'error'] as never))
    }
  }) as HostSide
  const run = (create: () => HostSide, onBatch = () => {}): Promise<void> =>
    protectInWorker(create)(['a'], 'A'.repeat(43), async () => { throw new Error('Netz weg') }, onBatch, never)

  it('gibt Fehler von Thread, Netz und Speicher weiter', async () => {
    await expect(run(() => host({ error: new Error('kaputt') }))).rejects.toThrow('kaputt')
    await expect(run(() => host({ exit: 1 }))).rejects.toThrow('unerwartet beendet')
    await expect(run(() => host({ message: { error: 'im Thread' } }))).rejects.toThrow('im Thread')
    await expect(run(() => host({ message: { blinded: [] } }))).rejects.toThrow('Netz weg')
    await expect(run(() => host({ message: { tokens: new Map() } }), () => { throw new Error('Platte voll') })).rejects.toThrow('Platte voll')
  })

  it('meldet einen unbrauchbaren Schlüssel', async () => {
    await expect(protect(['a'], 'kurz', async () => { throw new Error('nie') }, () => {}, never)).rejects.toThrow('unvollständig')
  })
})
