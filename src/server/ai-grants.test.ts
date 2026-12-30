import Database from 'better-sqlite3'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../shared/roles'
import { Accounts } from './accounts'
import type { RoleGroups } from './config'
import { cleanUp, tempFolder } from './test-server'

const [minute, day] = [60_000, 24 * 60 * 60_000]
const groups: RoleGroups = [{ role: 'admin', group: 'a' }, { role: 'editor', group: 'b' }, { role: 'viewer', group: 'c' }]
let folder: string
let accounts: Accounts

const open = (roles: RoleGroups | undefined = groups): Accounts => new Accounts(join(folder, 'konten.sqlite'), roles)
const signIn = (role: Role, subject = 'frodo'): string => accounts.signIn('https://id', subject, 'Frodo', role).account.id
const pass = (ms: number): unknown => vi.setSystemTime(Date.now() + ms)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T12:00:00Z') })
  folder = tempFolder()
  accounts = open()
})
afterEach(async () => {
  accounts.close()
  vi.useRealTimers()
  await cleanUp()
})

describe('Rolle für KI-Programme', () => {
  it('folgt der letzten Anmeldung und ruht nach 30 Tagen', () => {
    const id = signIn('editor')
    expect(accounts.currentRole(id)).toBe('editor')
    signIn('viewer')
    expect(accounts.currentRole(id)).toBe('viewer')
    pass(30 * day - minute)
    expect(accounts.currentRole(id)).toBe('viewer')
    pass(2 * minute)
    expect(accounts.currentRole(id)).toBeUndefined()
    signIn('viewer')
    expect(accounts.currentRole(id)).toBe('viewer')
  })

  it('gilt nach geänderten Gruppen erst nach einer neuen Anmeldung', () => {
    const id = signIn('editor')
    accounts.close()
    accounts = open([{ role: 'admin', group: 'andere' }])
    expect(accounts.currentRole(id)).toBeUndefined()
    signIn('admin')
    expect(accounts.currentRole(id)).toBe('admin')
  })

  it('endet, wenn das Konto keine Rolle mehr hat oder unbekannt ist', () => {
    const id = signIn('editor')
    accounts.shutOut('https://id', 'frodo')
    expect(accounts.currentRole(id)).toBeUndefined()
    expect(accounts.currentRole('x')).toBeUndefined()
  })

  it('ist bei eingeladenen Konten fest', () => {
    accounts.acceptInvitation(accounts.createInvitation('Sam', 'viewer'))
    const [{ id }] = accounts.listInvited()
    pass(60 * day)
    expect(accounts.currentRole(id)).toBe('viewer')
    accounts.removeInvited(id)
    expect(accounts.currentRole(id)).toBeUndefined()
  })

  it('kommt nach einem Update aus der neuesten gültigen Anmeldung', () => {
    const [frodo, bilbo] = [signIn('admin'), signIn('admin', 'bilbo')]
    accounts.close()
    // So sieht die Datei aus, wenn ein älterer Server zuletzt mit ihr gearbeitet hat.
    const database = new Database(join(folder, 'konten.sqlite'))
    const rules = JSON.stringify(groups)
    database.exec('DELETE FROM sessions; UPDATE accounts SET last_role = NULL, last_rules = NULL, signed_in_at = NULL')
    const add = database.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, role, rules) VALUES (?, ?, ?, ?, ?)')
    add.run('1', frodo, Date.now() + 2 * day, 'admin', rules)
    add.run('2', frodo, Date.now() + 5 * day, 'viewer', rules)
    add.run('3', bilbo, Date.now() - minute, 'admin', rules)
    database.close()
    accounts = open()
    expect(accounts.currentRole(frodo)).toBe('viewer')
    expect(accounts.currentRole(bilbo)).toBeUndefined()
    // Angemeldet vor zwei Tagen: Es bleiben 28.
    pass(28 * day - minute)
    expect(accounts.currentRole(frodo)).toBe('viewer')
    pass(2 * minute)
    expect(accounts.currentRole(frodo)).toBeUndefined()
  })

  it('übernimmt nach einem Rückschritt auch eine jüngere Anmeldung des älteren Servers', () => {
    const id = signIn('admin')
    accounts.close()
    const database = new Database(join(folder, 'konten.sqlite'))
    pass(day)
    database.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, role, rules) VALUES (?, ?, ?, ?, ?)')
      .run('neu', id, Date.now() + 7 * day, 'viewer', JSON.stringify(groups))
    database.close()
    accounts = open()
    expect(accounts.currentRole(id)).toBe('viewer')
  })
})

describe('Verbindungen der KI-Programme', () => {
  const uris = ['https://claude.ai/api/mcp/auth_callback']
  const program = (name = 'Claude'): string => accounts.ai.register(name, uris).id
  const refresh = (id: string, token: string) => {
    const result = accounts.ai.refresh(id, token)
    if (typeof result === 'string') throw new Error(result)
    return result
  }

  it('sind ab Werk aus; der Schalter übersteht einen Neustart', () => {
    expect(accounts.ai.enabled).toBe(false)
    accounts.ai.setEnabled(true)
    accounts.close()
    accounts = open()
    expect(accounts.ai.enabled).toBe(true)
    accounts.ai.setEnabled(false)
    expect(accounts.ai.enabled).toBe(false)
  })

  it('gelten eine Stunde und merken sich Programm, Konto und Tag', () => {
    const [id, account] = [program(), signIn('editor')]
    expect(accounts.ai.findProgram(id)).toEqual({ id, name: 'Claude', redirectUris: uris })
    const { accessToken, expiresIn } = accounts.ai.connect(id, account)
    expect(expiresIn).toBe(3600)
    expect(accounts.ai.list()).toEqual([
      { id: expect.any(String), accountId: account, account: 'Frodo', program: 'Claude', createdAt: '2027-01-10T12:00:00.000Z' }
    ])
    pass(60 * minute - 1000)
    expect(accounts.ai.findByAccess(accessToken)?.accountId).toBe(account)
    expect(accounts.ai.list()[0].usedAt).toBe('2027-01-10')
    pass(2000)
    expect(accounts.ai.findByAccess(accessToken)).toBeUndefined()
  })

  // Die Nachbildung mit WebAssembly schreibt keine Datei.
  it.skipIf(process.env['SQLITE_WASM'])('stehen nur als Prüfsumme in der Datei', () => {
    const { accessToken, refreshToken } = accounts.ai.connect(program(), signIn('editor'))
    const files = readdirSync(folder)
    const content = files.map((name) => readFileSync(join(folder, name), 'latin1')).join()
    expect(content).toContain('Claude')
    for (const token of [accessToken, refreshToken]) expect(content).not.toContain(token)
  })

  it('erneuern sich, auch zweimal kurz hintereinander mit demselben Wert', () => {
    const id = program()
    const first = accounts.ai.connect(id, signIn('editor'))
    const [second, third] = [refresh(id, first.refreshToken), refresh(id, first.refreshToken)]
    for (const { accessToken } of [first, second, third]) expect(accounts.ai.findByAccess(accessToken)).toBeDefined()
    expect(refresh(id, second.refreshToken).accessToken).not.toBe(second.accessToken)
    expect(refresh(id, third.refreshToken).accessToken).not.toBe(third.accessToken)
    expect(accounts.ai.list()).toHaveLength(1)
  })

  it('enden, wenn ein alter Wert nach der Frist wiederkommt', () => {
    const id = program()
    const first = accounts.ai.connect(id, signIn('editor'))
    const second = refresh(id, first.refreshToken)
    pass(61_000)
    expect(accounts.ai.refresh(id, first.refreshToken)).toBe('reused')
    expect(accounts.ai.findByAccess(second.accessToken)).toBeUndefined()
    expect(accounts.ai.refresh(id, second.refreshToken)).toBe('unknown')
    expect(accounts.ai.list()).toEqual([])
    expect(accounts.ai.findProgram(id)).toBeUndefined()
  })

  it('nehmen keine Werte eines anderen Programms', () => {
    const [id, other] = [program(), program('Anderes')]
    const tokens = accounts.ai.connect(id, signIn('editor'))
    expect(accounts.ai.refresh(other, tokens.refreshToken)).toBe('unknown')
    expect(accounts.ai.refresh(id, tokens.accessToken)).toBe('unknown')
    expect(accounts.ai.findByAccess(tokens.refreshToken)).toBeUndefined()
    accounts.ai.revoke(other, tokens.refreshToken)
    expect(accounts.ai.list()).toHaveLength(1)
    refresh(id, tokens.refreshToken)
  })

  it('verfallen nach 90 Tagen ohne Benutzung', () => {
    const id = program()
    let tokens = accounts.ai.connect(id, signIn('editor'))
    for (let round = 0; round < 2; round++) {
      pass(89 * day)
      tokens = refresh(id, tokens.refreshToken)
    }
    pass(91 * day)
    expect(accounts.ai.refresh(id, tokens.refreshToken)).toBe('unknown')
    expect(accounts.ai.list()).toEqual([])
  })

  it('entstehen auch für ein Programm, das sich vor mehr als einem Tag angemeldet hat', () => {
    const [id, account] = [program(), signIn('editor')]
    pass(2 * day)
    accounts.ai.connect(id, account)
    pass(91 * day)
    const { accessToken } = accounts.ai.connect(id, account)
    expect(accounts.ai.findByAccess(accessToken)).toBeDefined()
    expect(accounts.ai.list()).toHaveLength(1)
  })

  it('ersetzen eine ältere desselben Kontos mit demselben Programm', () => {
    const [id, account] = [program(), signIn('editor')]
    const old = accounts.ai.connect(id, account)
    const next = accounts.ai.connect(id, account)
    expect(accounts.ai.list()).toHaveLength(1)
    expect(accounts.ai.findByAccess(old.accessToken)).toBeUndefined()
    expect(accounts.ai.findByAccess(next.accessToken)).toBeDefined()
  })

  it('trennt nur, wem sie gehören; das Programm verschwindet mit der letzten', () => {
    const [id, frodo, bilbo] = [program(), signIn('editor'), signIn('admin', 'bilbo')]
    accounts.ai.connect(id, frodo)
    accounts.ai.connect(id, bilbo)
    const [grant] = accounts.ai.list(frodo)
    expect(accounts.ai.list(frodo)).toHaveLength(1)
    expect(accounts.ai.remove(grant.id, bilbo)).toBe(false)
    expect(accounts.ai.list()).toHaveLength(2)
    expect(accounts.ai.remove(grant.id, frodo)).toBe(true)
    expect(accounts.ai.findProgram(id)).toBeDefined()
    expect(accounts.ai.remove(accounts.ai.list()[0].id)).toBe(true)
    expect(accounts.ai.findProgram(id)).toBeUndefined()
    expect(accounts.ai.remove('x')).toBe(false)
  })

  it('enden durch Widerruf mit jedem der beiden Werte', () => {
    for (const kind of ['accessToken', 'refreshToken'] as const) {
      const id = program()
      const tokens = accounts.ai.connect(id, signIn('editor'))
      accounts.ai.revoke(id, tokens[kind])
      expect(accounts.ai.findByAccess(tokens.accessToken), kind).toBeUndefined()
      expect(accounts.ai.list()).toEqual([])
    }
  })

  it('begrenzen nur Programme ohne Verbindung', () => {
    const connected = program('Verbunden')
    accounts.ai.connect(connected, signIn('editor'))
    const ids = Array.from({ length: 101 }, (_, index) => program(`P${index}`))
    expect(ids.map((id) => accounts.ai.findProgram(id) !== undefined).filter(Boolean)).toHaveLength(100)
    expect(accounts.ai.findProgram(ids[0])).toBeUndefined()
    expect(accounts.ai.findProgram(connected)).toBeDefined()
    pass(day + minute)
    const fresh = program('Neu')
    expect(accounts.ai.findProgram(ids[100])).toBeUndefined()
    expect(accounts.ai.findProgram(connected)).toBeDefined()
    expect(accounts.ai.findProgram(fresh)).toBeDefined()
  })

  it('enden mit dem Konto', () => {
    accounts.acceptInvitation(accounts.createInvitation('Sam', 'viewer'))
    const [{ id: sam }] = accounts.listInvited()
    const [first, second] = [program(), program('Anderes')]
    const [a, b] = [accounts.ai.connect(first, sam), accounts.ai.connect(second, signIn('editor'))]
    accounts.removeInvited(sam)
    expect(accounts.ai.findByAccess(a.accessToken)).toBeUndefined()
    expect(accounts.ai.findProgram(first)).toBeUndefined()
    expect(accounts.ai.findByAccess(b.accessToken)).toBeDefined()
    accounts.shutOut('https://id', 'frodo')
    expect(accounts.ai.findByAccess(b.accessToken)).toBeUndefined()
    expect(accounts.ai.list()).toEqual([])
  })
})
