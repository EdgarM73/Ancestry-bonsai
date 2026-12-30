import type { InvitedAccount } from '../../shared/invitation'
import type {
  AiAccessStatus, AppSettings, DeviceAccess, GuestAccessStatus, MatchStatus, ReadAccess, ServerAiStatus, StorageInfo, SyncStatus
} from '../../shared/types'
import type { Place } from './runtime'

export type SettingsSection = 'sync' | 'access' | 'invite' | 'guest' | 'match' | 'ai' | 'reader' | 'export' | 'storage' | 'log'

export interface SectionContext {
  place: Place
  /** Die Android-App; „place“ ist dort „browser“. */
  phone: boolean
  isManager: boolean
  /** Mit eigenem Konto auf dem Server angemeldet. */
  hasAccount: boolean
  demo: boolean
}

export interface SectionGroup {
  title: string
  sections: SettingsSection[]
}

/** undefined: noch unterwegs. */
export type Loaded<T> = T | 'failed' | undefined

export interface SectionSources {
  settings: AppSettings
  sync: SyncStatus | null
  match: MatchStatus | null
  ai: AiAccessStatus | null
  storage: Loaded<StorageInfo>
  access: Loaded<DeviceAccess[]>
  invited: Loaded<InvitedAccount[]>
  guest: Loaded<GuestAccessStatus>
  readers: Loaded<ReadAccess[]>
  /** null: Unter dieser Adresse gibt es den Bereich nicht. */
  serverAi: Loaded<ServerAiStatus | null>
  /** Beim vorigen Besuch gab es ihn; dann steht die Zeile schon vor der Antwort da. */
  hadServerAi?: boolean
}

export interface SectionState {
  text: string
  /** Hier muss jemand eingreifen. */
  urgent?: boolean
}

/** Hilfe, Anleitungen und ältere Apps nennen diese Namen als „Einstellungen → …“. */
const titles: Record<SettingsSection, string> = {
  sync: 'Geräteabgleich', access: 'Geräte verbinden', invite: 'Verwandte und Bekannte einladen',
  guest: 'Lesezugang mit Passwort', match: 'Personenabgleich', ai: 'KI-Zugang', reader: 'Lesezugänge für Programme', export: 'Vorgaben für den Export',
  storage: 'Speicherorte', log: 'Protokoll'
}

export const sectionTitle = (section: SettingsSection, place: Place): string =>
  section === 'ai' && place === 'desktop' ? 'KI-Zugang (MCP)' : titles[section]

const withoutEmpty = (groups: SectionGroup[]): SectionGroup[] => groups.filter(({ sections }) => sections.length > 0)

/** Welche Bereiche es hier gibt; abgelehnt wird auf dem Server. */
export function sectionGroups({ place, phone, isManager, hasAccount, demo }: SectionContext): SectionGroup[] {
  const desktop = place === 'desktop'
  const managesServer = place === 'server' && isManager && !demo
  const shown: Record<SettingsSection, boolean> = {
    sync: desktop || phone || managesServer, access: managesServer, invite: managesServer, guest: managesServer,
    match: desktop, ai: desktop || (place === 'server' && hasAccount), reader: managesServer, export: isManager, storage: desktop, log: desktop
  }
  const group = (title: string, sections: SettingsSection[]): SectionGroup =>
    ({ title, sections: sections.filter((section) => shown[section]) })
  return withoutEmpty([
    group('Eigene Geräte', ['sync', 'access']),
    group('Personen und Programme', ['invite', 'guest', 'match', 'ai', 'reader']),
    group('Daten', ['export', 'storage', 'log'])
  ])
}

/** Lässt den KI-Zugang des Servers weg, bis feststeht, dass es ihn unter dieser Adresse gibt. */
export function shownGroups(
  groups: SectionGroup[], place: Place, { serverAi, hadServerAi }: Pick<SectionSources, 'serverAi' | 'hadServerAi'>
): SectionGroup[] {
  if (place !== 'server' || serverAi || (serverAi === undefined && hadServerAi)) return groups
  return withoutEmpty(groups.map(({ title, sections }) =>
    ({ title, sections: sections.filter((section) => section !== 'ai') })))
}

const onOff = (enabled: boolean): string => enabled ? 'Eingeschaltet' : 'Ausgeschaltet'

function describeSync({ state, otherDevices }: SyncStatus): SectionState {
  switch (state) {
    case 'off': return { text: 'Nicht eingerichtet' }
    case 'ready': return { text: `Aktiv, andere Geräte: ${otherDevices.length}` }
    // Läuft von selbst weiter, sobald der Ort wieder da ist.
    case 'unreachable': return { text: 'Nicht erreichbar' }
    case 'locked': return { text: 'Kennwort nötig', urgent: true }
    case 'update': return { text: 'Aktualisierung nötig', urgent: true }
    default: return { text: 'Angehalten', urgent: true }
  }
}

function describeMatch({ state, progress, unsent, withdrawn, uploadedAt, matches }: MatchStatus): SectionState {
  if (progress) return { text: 'Wird hochgeladen' }
  // „problem“ allein zählt nicht: Nach einer gescheiterten Abfrage versucht es die App von selbst wieder.
  if (state === 'locked' || state === 'broken' || unsent || withdrawn) return { text: 'Bitte prüfen', urgent: true }
  if (state === 'off') return { text: 'Keine Teilnahme' }
  return { text: uploadedAt ? `Treffer: ${matches}` : 'Noch nichts hochgeladen' }
}

function describeAi({ enabled, canWrite, problem }: AiAccessStatus): SectionState {
  if (problem) return { text: 'Bitte prüfen', urgent: true }
  return { text: enabled && canWrite ? 'Eingeschaltet, darf direkt ändern' : onOff(enabled) }
}

const privatePeople: Record<AppSettings['exportPrivatePeople'], string> = {
  exclude: 'weglassen', replace: 'durch „Privat“ ersetzen', include: 'mit allen Angaben'
}
const logLevels: Record<AppSettings['logLevel'], string> = { all: 'Ausführlich', errors: 'Nur Fehler', off: 'Aus' }

function describeLoaded<T>(value: Loaded<T>, describe: (value: T) => string): SectionState | undefined {
  if (value === undefined) return undefined
  return { text: value === 'failed' ? 'Zustand nicht verfügbar' : describe(value as T) }
}

/** Der Zustand in der Übersicht; fehlt, solange er unbekannt ist. */
export function describeSection(section: SettingsSection, place: Place, sources: SectionSources): SectionState | undefined {
  const { settings, sync, match, ai } = sources
  switch (section) {
    case 'sync': return sync ? describeSync(sync) : undefined
    case 'match': return match ? describeMatch(match) : undefined
    case 'ai':
      if (place === 'desktop') return ai ? describeAi(ai) : undefined
      return describeLoaded(sources.serverAi, (status) =>
        status?.enabled ? `Eingeschaltet, Verbindungen: ${status.connections.length}` : onOff(false))
    case 'access': return describeLoaded(sources.access, ({ length }) => length ? `Zugänge: ${length}` : 'Noch keine Zugänge')
    case 'reader': return describeLoaded(sources.readers, ({ length }) => length ? `Zugänge: ${length}` : 'Noch keine Zugänge')
    case 'invite':
      return describeLoaded(sources.invited, ({ length }) => length ? `Eingeladen: ${length}` : 'Noch niemand eingeladen')
    case 'guest': return describeLoaded(sources.guest, ({ enabled }) => onOff(enabled))
    case 'export':
      return { text: `GEDCOM ${settings.exportVersion}, private Personen ${privatePeople[settings.exportPrivatePeople]}` }
    case 'storage':
      return describeLoaded(sources.storage, ({ portable, customFolder }) =>
        portable ? 'Portable Version' : customFolder ? 'Eigener Ordner' : 'Standardordner')
    case 'log': return { text: logLevels[settings.logLevel] }
  }
}
