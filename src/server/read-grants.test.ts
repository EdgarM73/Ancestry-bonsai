import Database from 'better-sqlite3'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../shared/roles'
import type { ReadAccessInput } from '../shared/types'
import { Accounts } from './accounts'
import type { RoleGroups } from './config'
import { cleanUp, tempFolder } from './test-server'

const day = 24 * 60 * 60_000
const groups: RoleGroups = [{ role: 'admin', group: 'a' }, { role: 'editor', group: 'b' }]
const input: ReadAccessInput = { name: 'Home Assistant', use: 'programm', kinds: ['geburtstag', 'todestag'], includePrivate: true, hideAge: false }
let folder: string
let accounts: Accounts
let owner: string

const open = (roles: RoleGroups | undefined = groups): Accounts => new Accounts(join(folder, 'konten.sqlite'), roles)
const signIn = (role: Role = 'admin'): string => accounts.signIn('https://id', 'frodo', 'Frodo', role).account.id
const pass = (ms: number): unknown => vi.setSystemTime(Date.now() + ms)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T12:00:00Z') })
  folder = tempFolder()
  accounts = open()
  owner = signIn()
})
afterEach(async () => {
  accounts.close()
  vi.useRealTimers()
  await cleanUp()
})

describe('Lesezugänge', () => {
  it('merken sich nur die Prüfsumme des Schlüssels', () => {
    const { key } = accounts.readers.create(owner, input)
    expect(key).toMatch(/^[\w-]{43}$/)
    expect(accounts.readers.find(key, 'programm')).toMatchObject({ ...input, accountId: owner })
    for (const file of readdirSync(folder)) expect(readFileSync(join(folder, file)).includes(key)).toBe(false)
  })

  it('gelten nur für ihre Verwendung und bis zum Entfernen', () => {
    const [{ key }, { key: calendar }] = [accounts.readers.create(owner, input), accounts.readers.create(owner, { ...input, use: 'kalender' })]
    expect(accounts.readers.find(key, 'kalender')).toBeUndefined()
    expect(accounts.readers.find(calendar, 'programm')).toBeUndefined()
    expect(accounts.readers.find('x'.repeat(43), 'programm')).toBeUndefined()
    accounts.readers.remove(accounts.readers.list()[0].id)
    expect(accounts.readers.find(key, 'programm')).toBeUndefined()
    expect(accounts.readers.find(calendar, 'kalender')).toBeDefined()
  })

  it.each<[string, unknown, string]>([
    ['ohne Angaben', undefined, 'Namen'], ['ohne Namen', { ...input, name: ' ' }, 'Bitte einen Namen für den Zugang eingeben.'],
    ['ohne Art', { ...input, kinds: [] }, 'mindestens eine Art'], ['mit unbekannter Art', { ...input, kinds: ['geburtstag', 'x'] }, 'Art'],
    ['mit unbekannter Verwendung', { ...input, use: 'x' }, 'Verwendung']
  ])('entstehen nicht %s', (_name, given, message) => {
    expect(() => accounts.readers.create(owner, given)).toThrow(message)
    expect(accounts.readers.list()).toEqual([])
  })

  it('zeigen Privates nur, wenn es ausdrücklich erlaubt ist', () => {
    const create = (more: object) => accounts.readers.find(accounts.readers.create(owner, { ...input, ...more }).key, 'programm')!
    expect(create({ includePrivate: 'ja' }).includePrivate).toBe(false)
    expect(create({ includePrivate: undefined }).includePrivate).toBe(false)
    expect(create({ hideAge: true }).hideAge).toBe(true)
  })

  it('sind begrenzt und haben kurze Namen ohne doppelte Arten', () => {
    accounts.readers.create(owner, { ...input, name: 'x'.repeat(100), kinds: ['todestag', 'geburtstag', 'todestag'] })
    expect(accounts.readers.list()[0]).toMatchObject({ name: 'x'.repeat(60), kinds: ['geburtstag', 'todestag'] })
    for (let count = 1; count < 50; count++) accounts.readers.create(owner, input)
    expect(() => accounts.readers.create(owner, input)).toThrow('50')
  })

  it('nennen Konto und Tag der letzten Benutzung', () => {
    const { key } = accounts.readers.create(owner, input)
    expect(accounts.readers.list()).toEqual([{
      ...input, id: expect.any(String), account: 'Frodo', accountId: owner, createdAt: '2027-01-10T12:00:00.000Z'
    }])
    accounts.readers.find(key, 'programm')
    pass(day)
    expect(accounts.readers.list()[0].usedAt).toBe('2027-01-10')
    accounts.readers.find(key, 'programm')
    expect(accounts.readers.list()[0].usedAt).toBe('2027-01-11')
  })

  it('verschwinden mit ihrem Konto', () => {
    accounts.readers.create(owner, input)
    accounts.close()
    const database = new Database(join(folder, 'konten.sqlite'))
    database.pragma('foreign_keys = ON')
    database.prepare('DELETE FROM accounts').run()
    database.close()
    accounts = open()
    expect(accounts.readers.list()).toEqual([])
  })
})

describe('Zuletzt bekannte Rolle', () => {
  it('gilt ohne zeitliche Grenze', () => {
    pass(31 * day)
    expect(accounts.currentRole(owner)).toBeUndefined()
    expect(accounts.lastRole(owner)).toBe('admin')
  })

  it('endet mit entzogener oder geänderter Gruppe', () => {
    signIn('editor')
    expect(accounts.lastRole(owner)).toBe('editor')
    accounts.shutOut('https://id', 'frodo')
    expect(accounts.lastRole(owner)).toBeUndefined()
    signIn()
    expect(accounts.lastRole(owner)).toBe('admin')
    accounts.close()
    accounts = open([{ role: 'admin', group: 'neu' }])
    expect(accounts.lastRole(owner)).toBeUndefined()
    expect(accounts.lastRole('unbekannt')).toBeUndefined()
  })
})
