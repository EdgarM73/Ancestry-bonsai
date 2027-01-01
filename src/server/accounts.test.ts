import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Accounts } from './accounts'
import { cleanUp, tempFolder } from './test-server'

const roleGroups = [{ group: 'verwalten', role: 'admin' as const }]
const opened: Accounts[] = []

afterEach(async () => {
  for (const accounts of opened.splice(0)) accounts.close()
  await cleanUp()
})

function open(path = join(tempFolder(), 'konten.sqlite'), groups = roleGroups): Accounts {
  const accounts = new Accounts(path, groups)
  opened.push(accounts)
  return accounts
}

const signIn = (accounts: Accounts, subject = 'person-1', name = 'Frodo') =>
  accounts.signIn('https://id.example', subject, name, 'admin')
const reader = { name: 'Kalender', use: 'kalender', kinds: ['geburtstag'] }

/** Ein Konto mit allem, was daran hängen kann. */
function full(accounts: Accounts) {
  const { account, token } = signIn(accounts)
  const other = signIn(accounts).token
  accounts.createAccess(account.id, 'Handy')
  accounts.createAccess(account.id, 'Laptop')
  const program = accounts.ai.register('Testprogramm', ['http://localhost/cb'])
  const tokens = accounts.ai.connect(program.id, account.id)
  const { key } = accounts.readers.create(account.id, reader)
  const pairing = accounts.createPairing(account.id, 'Tablet')
  return { id: account.id, token, other, tokens, key, pairing }
}

describe('Kontenliste', () => {
  it('nennt beide Herkünfte mit allem, was am Konto hängt', () => {
    const accounts = open()
    const { id } = full(accounts)
    accounts.createInvitation('Rosie', 'viewer')
    const [frodo, rosie] = accounts.listAccounts(id)
    expect(frodo).toEqual({
      id, name: 'Frodo', origin: 'oidc', own: true, role: 'admin', signedInAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
      devices: ['Handy', 'Laptop'], aiConnections: 1, readers: 1
    })
    expect(rosie).toEqual({
      id: expect.any(String), name: 'Rosie', origin: 'invited', own: false, role: 'viewer', openUntil: expect.any(String),
      devices: [], aiConnections: 0, readers: 0
    })
  })

  it('nennt bei Eingeladenen den Tag der Benutzung', () => {
    const accounts = open()
    const session = accounts.acceptInvitation(accounts.createInvitation('Rosie', 'editor'))!
    accounts.find(session)
    const [rosie] = accounts.listAccounts('niemand')
    expect(rosie.usedAt).toMatch(/^\d{4}-\d\d-\d\d$/)
    expect(rosie).not.toHaveProperty('openUntil')
    expect(rosie).not.toHaveProperty('signedInAt')
  })

  it('verschweigt eine Rolle, die nicht mehr sicher ist', () => {
    const path = join(tempFolder(), 'konten.sqlite')
    const { account } = signIn(open(path))
    const changed = open(path, [{ group: 'andere', role: 'admin' }])
    expect(changed.listAccounts(account.id)[0]).not.toHaveProperty('role')
    changed.shutOut('https://id.example', 'person-1')
    expect(changed.listAccounts(account.id)[0]).not.toHaveProperty('signedInAt')
  })
})

describe('Überall abmelden', () => {
  it('beendet Anmeldungen, KI-Verbindungen und offene QR-Codes, nicht Geräte und Lesezugänge', () => {
    const accounts = open()
    const { id, token, other, tokens, key, pairing } = full(accounts)
    const bilbo = signIn(accounts, 'person-2', 'Bilbo').token
    accounts.signOutEverywhere(id, { devices: false })
    expect([accounts.find(token), accounts.find(other)]).toEqual([undefined, undefined])
    expect(accounts.find(bilbo)).toBeDefined()
    expect(accounts.ai.findByAccess(tokens.accessToken)).toBeUndefined()
    expect(accounts.redeemPairing(pairing)).toBeUndefined()
    expect(accounts.listAccounts(id)[0]).toMatchObject({ role: 'admin', devices: ['Handy', 'Laptop'], aiConnections: 0, readers: 1 })
    expect(accounts.readers.find(key, 'kalender')).toBeDefined()
    expect(accounts.lastRole(id)).toBe('admin')
  })

  it('behält die genannte Anmeldung und trennt auf Wunsch die Geräte', () => {
    const accounts = open()
    const { id, token, other } = full(accounts)
    accounts.signOutEverywhere(id, { keep: token, devices: true })
    expect(accounts.find(token)).toBeDefined()
    expect(accounts.find(other)).toBeUndefined()
    expect(accounts.listAccounts(id)[0].devices).toEqual([])
  })

  it('verwirft bei Eingeladenen auch die offene Einladung und lässt das Konto bestehen', () => {
    const accounts = open()
    const session = accounts.acceptInvitation(accounts.createInvitation('Rosie', 'viewer'))!
    const [{ id }] = accounts.listInvited()
    const { token } = accounts.renewInvitation(id)
    accounts.signOutEverywhere(id, { devices: false })
    expect(accounts.find(session)).toBeUndefined()
    expect(accounts.findInvitation(token)).toBeUndefined()
    expect(accounts.listAccounts('x').map(({ name }) => name)).toEqual(['Rosie'])
  })

  it('meldet ein unbekanntes Konto', () => {
    expect(() => open().signOutEverywhere('x', { devices: false })).toThrow('Dieses Konto gibt es nicht mehr.')
    expect(() => open().signOutEverywhere(undefined, { devices: false })).toThrow('Dieses Konto gibt es nicht mehr.')
  })
})
