import { describe, expect, it } from 'vitest'
import { defaultSettings } from '../../shared/settings'
import type { AiAccessStatus, MatchStatus, ServerAiStatus, StorageInfo, SyncStatus } from '../../shared/types'
import type { Place } from './runtime'
import {
  describeSection, sectionGroups, sectionTitle, shownGroups,
  type SectionContext, type SectionSources, type SectionState, type SettingsSection
} from './settings-sections'

const own = 'Eigene Geräte', others = 'Personen und Programme', data = 'Daten'

describe('Bereiche der Einstellungen', () => {
  const base: SectionContext = { place: 'server', phone: false, isManager: true, hasAccount: true, demo: false }
  const sections = (context: SectionContext) => sectionGroups(context).map(({ title, sections }) => [title, ...sections])

  it.each<[string, Partial<SectionContext>, string[][]]>([
    ['Desktop', { place: 'desktop', hasAccount: false },
      [[own, 'sync'], [others, 'match', 'ai'], [data, 'export', 'storage', 'log']]],
    ['Server, Verwalten', {}, [[own, 'sync', 'access'], [others, 'invite', 'guest', 'ai', 'reader'], [data, 'export']]],
    ['Server, Bearbeiten und Ansehen', { isManager: false }, [[others, 'ai']]],
    ['Android-App', { place: 'browser', phone: true, hasAccount: false }, [[own, 'sync'], [data, 'export']]],
    ['Browser', { place: 'browser', hasAccount: false }, [[data, 'export']]],
    ['Demo', { hasAccount: false, demo: true }, [[data, 'export']]]
  ])('%s', (_name, more, expected) => expect(sections({ ...base, ...more })).toEqual(expected))

  it('zeigen den KI-Zugang des Servers erst, wenn es ihn sicher gibt', () => {
    const groups = [{ title: others, sections: ['ai' as const] }]
    expect(shownGroups(groups, 'server', { serverAi: null, hadServerAi: true })).toEqual([])
    expect(shownGroups(groups, 'server', { serverAi: undefined })).toEqual([])
    expect(shownGroups(groups, 'server', { serverAi: undefined, hadServerAi: true })).toEqual(groups)
    expect(shownGroups(groups, 'server', { serverAi: 'failed' })).toEqual(groups)
    expect(shownGroups(groups, 'server', { serverAi: { enabled: false, url: '', connections: [] } })).toEqual(groups)
    expect(shownGroups(groups, 'desktop', { serverAi: undefined })).toEqual(groups)
  })

  it('heißen wie in Hilfe und Anleitung', () => {
    expect(sectionTitle('ai', 'desktop')).toBe('KI-Zugang (MCP)')
    expect(sectionTitle('ai', 'server')).toBe('KI-Zugang')
    expect(sectionTitle('invite', 'server')).toBe('Verwandte und Bekannte einladen')
  })
})

describe('Zustand eines Bereichs', () => {
  const none: SectionSources = {
    settings: defaultSettings, sync: null, match: null, ai: null, storage: undefined, access: undefined, invited: undefined,
    guest: undefined, serverAi: undefined, readers: undefined
  }
  const sync = (more: Partial<SyncStatus>) =>
    ({ sync: { state: 'ready', incoming: 0, waiting: 0, open: 0, otherDevices: [], ...more } as SyncStatus })
  const match = (more: Partial<MatchStatus>) => ({ match: { state: 'ready', matches: 0, news: 0, ...more } as MatchStatus })
  const ai = (more: Partial<AiAccessStatus>) => ({ ai: { enabled: true, proposals: [], ...more } })
  const serverAi = (enabled: boolean, count = 0): Partial<SectionSources> => ({ serverAi: {
    enabled, url: '', connections: Array.from({ length: count }, () => ({}) as ServerAiStatus['connections'][number])
  } })
  const storage = (more: Partial<StorageInfo>) => ({ storage: { databasePath: '', portable: false, customFolder: false, ...more } })
  const three = [1, 2, 3].map(() => ({}) as never)
  const check: SectionState = { text: 'Bitte prüfen', urgent: true }
  const stopped: SectionState = { text: 'Angehalten', urgent: true }
  const uploaded = { uploadedAt: '2026-12-28T10:00:00.000Z' }

  it.each<[SettingsSection, Place, Partial<SectionSources>, SectionState | undefined]>([
    ['sync', 'desktop', {}, undefined],
    ['sync', 'desktop', sync({ state: 'off' }), { text: 'Nicht eingerichtet' }],
    ['sync', 'desktop', sync({ otherDevices: three }), { text: 'Aktiv, andere Geräte: 3' }],
    ['sync', 'desktop', sync({}), { text: 'Aktiv, andere Geräte: 0' }],
    ['sync', 'desktop', sync({ state: 'unreachable' }), { text: 'Nicht erreichbar' }],
    ['sync', 'desktop', sync({ state: 'locked' }), { text: 'Kennwort nötig', urgent: true }],
    ['sync', 'desktop', sync({ state: 'update' }), { text: 'Aktualisierung nötig', urgent: true }],
    ['sync', 'desktop', sync({ state: 'diverged' }), stopped],
    ['sync', 'desktop', sync({ state: 'replaced' }), stopped],
    ['sync', 'desktop', sync({ state: 'outdated' }), stopped],
    ['sync', 'desktop', sync({ state: 'error' }), stopped],
    ['access', 'server', { access: three }, { text: 'Zugänge: 3' }],
    ['access', 'server', { access: [] }, { text: 'Noch keine Zugänge' }],
    ['invite', 'server', { invited: three }, { text: 'Eingeladen: 3' }],
    ['invite', 'server', { invited: [] }, { text: 'Noch niemand eingeladen' }],
    ['guest', 'server', { guest: { enabled: true, url: '' } }, { text: 'Eingeschaltet' }],
    ['guest', 'server', { guest: { enabled: false, url: '' } }, { text: 'Ausgeschaltet' }],
    ['reader', 'server', { readers: three }, { text: 'Zugänge: 3' }],
    ['reader', 'server', { readers: [] }, { text: 'Noch keine Zugänge' }],
    ['match', 'desktop', {}, undefined],
    ['match', 'desktop', match({ unsent: true, progress: { done: 1, total: 2, sending: false } }), { text: 'Wird hochgeladen' }],
    ['match', 'desktop', match({ state: 'locked' }), check],
    ['match', 'desktop', match({ state: 'broken' }), check],
    // Etwa offline: Die App fragt von selbst wieder nach.
    ['match', 'desktop', match({ ...uploaded, matches: 2, problem: 'x' }), { text: 'Treffer: 2' }],
    ['match', 'desktop', match({ unsent: true }), check],
    ['match', 'desktop', match({ ...uploaded, withdrawn: 1 }), check],
    ['match', 'desktop', match({ state: 'off' }), { text: 'Keine Teilnahme' }],
    ['match', 'desktop', match({}), { text: 'Noch nichts hochgeladen' }],
    ['match', 'desktop', match({ ...uploaded, matches: 2 }), { text: 'Treffer: 2' }],
    ['ai', 'desktop', {}, undefined],
    ['ai', 'desktop', ai({ problem: 'x' }), check],
    ['ai', 'desktop', ai({}), { text: 'Eingeschaltet' }],
    ['ai', 'desktop', ai({ canWrite: true }), { text: 'Eingeschaltet, darf direkt ändern' }],
    ['ai', 'desktop', ai({ enabled: false }), { text: 'Ausgeschaltet' }],
    ['ai', 'server', serverAi(true, 2), { text: 'Eingeschaltet, Verbindungen: 2' }],
    ['ai', 'server', serverAi(false, 2), { text: 'Ausgeschaltet' }],
    ['export', 'desktop', {}, { text: 'GEDCOM 7.0, private Personen weglassen' }],
    ['export', 'desktop', { settings: { ...defaultSettings, exportVersion: '5.5.1', exportPrivatePeople: 'replace' } },
      { text: 'GEDCOM 5.5.1, private Personen durch „Privat“ ersetzen' }],
    ['export', 'desktop', { settings: { ...defaultSettings, exportPrivatePeople: 'include' } },
      { text: 'GEDCOM 7.0, private Personen mit allen Angaben' }],
    ['storage', 'desktop', storage({ portable: true }), { text: 'Portable Version' }],
    ['storage', 'desktop', storage({ customFolder: true }), { text: 'Eigener Ordner' }],
    ['storage', 'desktop', storage({}), { text: 'Standardordner' }],
    ['log', 'desktop', {}, { text: 'Ausführlich' }],
    ['log', 'desktop', { settings: { ...defaultSettings, logLevel: 'errors' } }, { text: 'Nur Fehler' }],
    ['log', 'desktop', { settings: { ...defaultSettings, logLevel: 'off' } }, { text: 'Aus' }]
  ])('%s, %s, %j', (section, place, sources, expected) => {
    expect(describeSection(section, place, { ...none, ...sources })).toEqual(expected)
  })

  it.each<[SettingsSection, keyof SectionSources, Place]>([
    ['access', 'access', 'server'], ['invite', 'invited', 'server'], ['guest', 'guest', 'server'],
    ['reader', 'readers', 'server'], ['storage', 'storage', 'desktop'], ['ai', 'serverAi', 'server']
  ])('%s ohne Antwort und nach einem Fehler', (section, source, place) => {
    expect(describeSection(section, place, none)).toBeUndefined()
    expect(describeSection(section, place, { ...none, [source]: 'failed' })).toEqual({ text: 'Zustand nicht verfügbar' })
  })
})
