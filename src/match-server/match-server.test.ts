import { createHash } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { tempFolder, cleanUp } from '../server/test-server'
import { parsePeople, parseRelationships } from '../shared/gedcom'
import { prepareUpload, rateReports, treeFeatures, type PreparedUpload, type UploadEntry } from '../shared/person-match'
import {
  deleteEntries, encodeEntries, fetchContacts, fetchMatches, fetchQuota, fetchTokens, formatInvitation, matchPaths,
  parseInvitation, setContact, uploadEntries, type Invitation, type RemoteMatch
} from '../shared/person-match-remote'
import { runCommand } from './command'
import type { RunningService } from './service'

const running: RunningService[] = []
afterEach(async () => {
  for (const service of running.splice(0)) await service.close()
  await cleanUp()
})

type Env = Record<string, string>
const today = new Date('2026-12-28')

async function run(name: string, env: Env, ...command: string[]): Promise<string[]> {
  const lines: string[] = []
  await runCommand([name, ...command], env, (line) => lines.push(line))
  return lines
}

async function start(name: string, env: Env, log: string[] = []): Promise<{ origin: string; service: RunningService }> {
  const service = (await runCommand([name], { PORT: '0', ...env }, (line) => log.push(line)))!
  running.push(service)
  return { origin: `http://127.0.0.1:${service.port}`, service }
}

async function stop(service: RunningService): Promise<void> {
  running.splice(running.indexOf(service), 1)
  await service.close()
}

async function invite(name: string, env: Env, origin: string, person: string): Promise<Invitation> {
  return parseInvitation((await run(name, { ...env, ORIGIN: origin }, 'einladen', person))[0])
}

/** Ein Schlüssel für Tests, bei denen es nur um den Austauschserver geht. */
const publicKey = 'A'.repeat(43)
const token = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 32)
/** Ein Eintrag mit den genannten Merkmalen; der Rest ist nur bei ihm zu finden. */
const entry = (number: number, ...shared: string[]): UploadEntry => ({
  id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
  tokens: Array.from({ length: 64 }, (_, index) => token(shared[index] ?? `${number}-${index}`)).sort()
})
const many = (prefix: string, count: number): string[] => Array.from({ length: count }, (_, index) => `${prefix}${index}`)

async function startExchange(more: Env = {}, log: string[] = []) {
  const env: Env = { DATA_DIR: tempFolder(), PUBLIC_KEY: publicKey, ...more }
  const { origin, service } = await start('austausch', env, log)
  const [anna, ben, cora] = [
    await invite('austausch', env, origin, 'Anna'), await invite('austausch', env, origin, 'Ben'),
    await invite('austausch', env, origin, 'Cora')
  ]
  return { env, origin, service, anna, ben, cora }
}

const sample = (name: string) => {
  const text = readFileSync(join(process.cwd(), 'test', 'beispiele', name), 'utf8')
  return treeFeatures({ people: parsePeople(text), relationships: parseRelationships(text) }, today)
}

describe('Gesamter Ablauf', () => {
  it('findet gemeinsame Personen, ohne Klartext zu übertragen, und vermittelt den Kontakt', { timeout: 60_000 }, async () => {
    const log: string[] = []
    const keyEnv: Env = { DATA_DIR: tempFolder() }
    const key = await start('schluessel', keyEnv, log)
    const exchangeEnv: Env = { DATA_DIR: tempFolder(), PUBLIC_KEY: (await run('schluessel', keyEnv, 'oeffentlich'))[0] }
    const exchange = await start('austausch', exchangeEnv, log)

    const left = sample('mittelerde-mit-westeros.ged')
    const leftInputs = new Set(left.flatMap(({ features }) => features.map(({ input }) => input)))
    const isShared = ({ features }: typeof left[number]): boolean => features.some(({ input }) => leftInputs.has(input))
    const all = sample('westeros-mit-mittelerde.ged')
    // Alle übrigen Personen würden nur Rechenzeit kosten.
    const right = [...all.filter(isShared), ...all.filter((person) => !isShared(person)).slice(0, 5)]

    const join = async (person: string, people: typeof left): Promise<PreparedUpload & { invitation: Invitation }> => {
      const keyInvitation = await invite('schluessel', keyEnv, key.origin, person)
      const invitation = await invite('austausch', exchangeEnv, exchange.origin, person)
      const inputs = people.flatMap(({ features }) => features.map(({ input }) => input))
      const upload = prepareUpload(people, await fetchTokens(keyInvitation, inputs))
      await uploadEntries(invitation, upload.entries, keyInvitation.publicKey!)
      expect(await fetchQuota(keyInvitation)).toEqual({ limit: 150_000, free: 150_000 - new Set(inputs).size })
      return { ...upload, invitation }
    }
    const anna = await join('Anna Geheim', left)
    const ben = await join('Ben Geheim', right)

    const rate = (matches: RemoteMatch[], { local }: PreparedUpload) => rateReports(matches.map((match) =>
      ({ entry: match.entry, otherAccount: match.partner, otherEntry: match.id, tokens: match.tokens })), local)
    const weak = await fetchMatches(anna.invitation, true)
    const rated = rate(weak, anna)
    expect(rated.filter(({ level }) => level === 'likely')).toHaveLength(7)
    expect(rated.filter(({ level }) => level === 'possible')).toHaveLength(7)
    const notified = await fetchMatches(anna.invitation)
    expect(rate(notified, anna)).toHaveLength(12)
    // Beide Seiten sehen dieselben Treffer mit derselben Bewertung, aber verschiedene Codes.
    const others = await fetchMatches(ben.invitation)
    expect(rate(others, ben).map(({ score }) => score)).toEqual(rate(notified, anna).map(({ score }) => score))
    expect(others[0].partner).not.toBe(notified[0].partner)

    await setContact(anna.invitation, notified[0].partner, 'anna@example.org')
    expect(await fetchContacts(ben.invitation)).toEqual([{ partner: others[0].partner, allowed: false }])
    await setContact(ben.invitation, others[0].partner, 'ben@example.org')
    expect(await fetchContacts(anna.invitation)).toEqual([{ partner: notified[0].partner, allowed: true, contact: 'ben@example.org' }])
    expect(await fetchContacts(ben.invitation)).toEqual([{ partner: others[0].partner, allowed: true, contact: 'anna@example.org' }])
    expect(log.join('\n')).not.toMatch(/Geheim|example\.org|Stark|Beutlin/)
  })
})

describe('Schlüsseldienst', () => {
  it('begrenzt die Zahl der Werte je Zugang, auch nach einem Neustart', async () => {
    const env: Env = { DATA_DIR: tempFolder(), QUOTA: '3' }
    const { origin, service } = await start('schluessel', env)
    const anna = await invite('schluessel', env, origin, 'Anna')
    const first = await fetchTokens(anna, ['a', 'b'])
    await expect(fetchTokens(anna, ['c', 'd'])).rejects.toThrow('Kontingent')
    await stop(service)
    const next = { ...anna, origin: (await start('schluessel', env)).origin }
    expect(await fetchQuota(next)).toEqual({ limit: 3, free: 1 })
    // Derselbe Schlüssel gilt weiter.
    expect((await fetchTokens(next, ['a'])).get('a')).toBe(first.get('a'))
    await expect(fetchTokens(next, ['a'])).rejects.toThrow('Kontingent')
    const ben = await invite('schluessel', env, next.origin, 'Ben')
    expect((await fetchTokens(ben, ['a'])).get('a')).toBe(first.get('a'))
  })

  it('zählt auch ungültige Werte und lehnt sie ab', async () => {
    const env: Env = { DATA_DIR: tempFolder(), QUOTA: '10' }
    const { origin } = await start('schluessel', env)
    const anna = await invite('schluessel', env, origin, 'Anna')
    const ask = (bytes: number): Promise<Response> => fetch(origin + matchPaths.evaluate, {
      method: 'POST', headers: { Authorization: `Bearer ${anna.access}` }, body: new Uint8Array(bytes).fill(255)
    })
    expect((await ask(64)).status).toBe(400)
    expect((await ask(33)).status).toBe(400)
    expect((await ask(0)).status).toBe(400)
    expect((await ask(257 * 32)).status).toBe(413)
    expect((await fetchQuota(anna)).free).toBe(8)
  })

  it('startet nicht mit fehlendem oder fremdem Schlüssel', async () => {
    const env: Env = { DATA_DIR: tempFolder() }
    const [before] = await run('schluessel', env, 'oeffentlich')
    expect(await run('schluessel', env, 'oeffentlich')).toEqual([before])
    const file = join(env['DATA_DIR'], 'schluessel.json')
    const other: Env = { DATA_DIR: tempFolder() }
    await run('schluessel', other, 'oeffentlich')
    writeFileSync(file, readFileSync(join(other['DATA_DIR'], 'schluessel.json')))
    await expect(run('schluessel', env)).rejects.toThrow('anderen Schlüssel')
    writeFileSync(file, '{')
    await expect(run('schluessel', env)).rejects.toThrow('unlesbar')
    rmSync(file)
    await expect(run('schluessel', env)).rejects.toThrow('fehlt')
  })
})

describe('Austauschserver', () => {
  it('meldet erst ab sechs gleichen Kennzeichen von sich aus und nennt keine Konten', async () => {
    const { anna, ben, cora } = await startExchange()
    await uploadEntries(anna, [entry(1, ...many('x', 6)), entry(2, ...many('y', 5))], publicKey)
    await uploadEntries(ben, [entry(3, ...many('x', 6)), entry(4, ...many('y', 5))], publicKey)
    await uploadEntries(cora, [entry(5, ...many('x', 6))], publicKey)
    const matches = await fetchMatches(anna)
    expect(matches.map(({ entry: id, tokens }) => [id, tokens.length])).toEqual([[entry(1).id, 6], [entry(1).id, 6]])
    expect(new Set(matches.map(({ partner }) => partner)).size).toBe(2)
    expect(await fetchMatches(anna, true)).toHaveLength(3)
    expect(Object.keys(matches[0]).sort()).toEqual(['entry', 'foundAt', 'id', 'partner', 'tokens'])
    expect(JSON.stringify(matches)).not.toContain(entry(3).id)
    expect(matches[0].foundAt).toMatch(/^\d{4}-\d\d-\d\d$/)
    // Ben und Cora sehen Anna unter verschiedenen Codes.
    const seenByBen = (await fetchMatches(ben)).map(({ partner }) => partner)
    expect((await fetchMatches(cora)).some(({ partner }) => seenByBen.includes(partner))).toBe(false)
  })

  it('lässt Unverändertes beim erneuten Hochladen stehen und entfernt Fehlendes', async () => {
    const { anna, ben } = await startExchange()
    await uploadEntries(anna, [entry(1, ...many('x', 8)), entry(2, ...many('y', 8))], publicKey)
    await uploadEntries(ben, [entry(3, ...many('x', 8)), entry(4, ...many('y', 8))], publicKey)
    const before = await fetchMatches(ben)
    expect(before).toHaveLength(2)
    await uploadEntries(anna, [entry(1, ...many('x', 8)), entry(2, ...many('y', 7))], publicKey)
    const after = await fetchMatches(ben)
    expect(after.map(({ id, foundAt }) => [id, foundAt]).sort()).toEqual(before.map(({ id, foundAt }) => [id, foundAt]).sort())
    expect(after.map(({ tokens }) => tokens.length).sort()).toEqual([7, 8])
    await uploadEntries(anna, [entry(2, ...many('y', 7))], publicKey)
    expect((await fetchMatches(ben)).map(({ entry: id }) => id)).toEqual([entry(4).id])
  })

  it('gibt Kontaktangaben nur heraus, solange beide zustimmen', async () => {
    const { anna, ben, cora } = await startExchange()
    for (const [number, account] of [anna, ben].entries()) await uploadEntries(account, [entry(number, ...many('x', 8))], publicKey)
    const [{ partner: benCode }] = await fetchMatches(anna)
    const [{ partner: annaCode }] = await fetchMatches(ben)
    await expect(setContact(cora, benCode, 'cora')).rejects.toThrow('keinen Treffer')
    await expect(setContact(ben, benCode, 'ben')).rejects.toThrow('keinen Treffer')
    await expect(setContact(anna, benCode, ' ')).rejects.toThrow('Kontaktangaben')
    await setContact(anna, benCode, 'anna')
    await setContact(ben, annaCode, 'ben')
    expect((await fetchContacts(anna))[0].contact).toBe('ben')
    await setContact(anna, benCode)
    expect(await fetchContacts(anna)).toEqual([{ partner: benCode, allowed: false }])
    expect(await fetchContacts(ben)).toEqual([{ partner: annaCode, allowed: true }])
  })

  it('löscht auf Wunsch alles, auch beim Entfernen des Zugangs', async () => {
    const { env, anna, ben } = await startExchange()
    for (const [number, account] of [anna, ben].entries()) await uploadEntries(account, [entry(number, ...many('x', 8))], publicKey)
    await setContact(ben, (await fetchMatches(ben))[0].partner, 'ben')
    await deleteEntries(anna)
    expect(await fetchMatches(ben, true)).toEqual([])
    expect(await fetchContacts(ben)).toEqual([])
    await uploadEntries(anna, [entry(0, ...many('x', 8))], publicKey)
    expect(await fetchMatches(ben)).toHaveLength(1)
    const [line] = (await run('austausch', env, 'liste')).filter((text) => text.includes('Anna'))
    await run('austausch', env, 'entfernen', line.split('\t')[0])
    expect(await fetchMatches(ben, true)).toEqual([])
    await expect(fetchMatches(anna)).rejects.toThrow('Zugang gilt nicht')
  })

  it('lehnt fremde Zugänge, andere Schlüssel und fehlerhafte Einträge ab', async () => {
    const { origin, anna } = await startExchange({ UPLOADS_PER_DAY: '1', MAX_ENTRIES: '2' })
    await expect(fetchMatches({ origin, access: 'B'.repeat(43) })).rejects.toThrow('Zugang gilt nicht')
    expect((await fetch(origin + matchPaths.matches)).status).toBe(403)
    expect((await fetch(`${origin}/health`)).status).toBe(200)
    await expect(uploadEntries(anna, [entry(1)], 'B'.repeat(43))).rejects.toThrow('anderen Schlüssel')
    await expect(uploadEntries(anna, [entry(1), entry(1)], publicKey)).rejects.toThrow('doppelt')
    await expect(uploadEntries(anna, [{ ...entry(1), tokens: Array(64).fill(token('a')) }], publicKey)).rejects.toThrow('doppelt')
    const cut = await fetch(origin + matchPaths.entries, {
      method: 'PUT', body: encodeEntries([entry(1)]).slice(1),
      headers: { Authorization: `Bearer ${anna.access}`, 'x-abgleich-fassung': `1.${publicKey}` }
    })
    expect(cut.status).toBe(400)
    await expect(uploadEntries(anna, [entry(1), entry(2), entry(3)], publicKey)).rejects.toThrow()
    await uploadEntries(anna, [entry(1)], publicKey)
    await expect(uploadEntries(anna, [entry(1)], publicKey)).rejects.toThrow('zu oft')
  })

  it('verlangt nach einem neuen Schlüssel das Leeren', async () => {
    const { env, service, anna } = await startExchange()
    await uploadEntries(anna, [entry(1)], publicKey)
    await stop(service)
    const changed = { ...env, PUBLIC_KEY: 'B'.repeat(43) }
    await expect(run('austausch', changed)).rejects.toThrow('leeren')
    await run('austausch', changed, 'leeren')
    const next = await start('austausch', changed)
    await uploadEntries({ ...anna, origin: next.origin }, [entry(1)], changed.PUBLIC_KEY)
  })
})

describe('Befehle und Einladungen', () => {
  it('erklärt falsche Aufrufe und Einstellungen', async () => {
    const env: Env = { DATA_DIR: tempFolder() }
    for (const command of [['anderes'], ['schluessel', 'leeren'], ['schluessel', 'einladen'], ['schluessel', 'liste', 'x']]) {
      await expect(runCommand(command, env, () => {})).rejects.toThrow('Aufruf:')
    }
    await expect(run('schluessel', {})).rejects.toThrow('DATA_DIR')
    await expect(run('austausch', env)).rejects.toThrow('PUBLIC_KEY fehlt')
    await expect(run('schluessel', env, 'einladen', 'Anna')).rejects.toThrow('ORIGIN')
    await expect(run('schluessel', { ...env, QUOTA: 'viel' })).rejects.toThrow('QUOTA')
    await expect(run('schluessel', env, 'entfernen', '7')).rejects.toThrow('gibt es nicht')
  })

  it('nimmt nur vollständige Einladungen über https an', () => {
    const invitation = { origin: 'https://abgleich.example.org', access: 'a'.repeat(43), publicKey }
    expect(parseInvitation(` ${formatInvitation(invitation)} `)).toEqual(invitation)
    expect(() => parseInvitation(formatInvitation(invitation).slice(0, -1))).toThrow('vollständige')
    expect(() => parseInvitation(formatInvitation({ ...invitation, origin: 'http://example.org' }))).toThrow('https://')
  })
})
