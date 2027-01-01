import { cleanPhoto } from './clean-photo'
import { createApi, readOnlyChannels, type Api } from '../../shared/api'
import type { ListedAccount } from '../../shared/account'
import type { Invitation, InvitedRole } from '../../shared/invitation'
import type { Role } from '../../shared/roles'
import type {
  BackupReport, DeviceAccess, GedcomExportReport, GedcomImportPreview, GuestAccessStatus, Media, ReadAccess, ReadAccessInput, ServerAiStatus
} from '../../shared/types'
import { chooseFile } from './choose-file'
import { formSelector } from './form-selector'
import { save } from './save-file'
import { Drafts } from './server-drafts'

/** Meldet der App, dass jemand anderes den Stammbaum geändert hat. */
export const changedEvent = 'stammbaum-geaendert'
const checkMs = 60 * 1000

export interface Session {
  /** Fehlt in der Demo, die keine Anmeldung hat, und bei Besuchern mit dem gemeinsamen Passwort. */
  name?: string
  /** Fehlt ebenfalls in der Demo; dort darf jeder alles. */
  role?: Role
  /** Mit dem gemeinsamen Passwort angemeldet, also ohne Konto und eigene Einstellungen. */
  guest?: boolean
  /** Durch eine Einladung hier; wer sich abmeldet, braucht eine neue. */
  invited?: boolean
  demo: boolean
  /** Nur in einer Demo mit mehreren Stammbäumen. */
  demoTrees?: Array<{ id: string; name: string }>
  demoTree?: string
}

interface Answer {
  result?: unknown
  error?: string
  revision?: string
  /** Die Anmeldung gilt nicht mehr. */
  signedOut?: boolean
}

/** Der zuletzt geladene Stand. Der Server lehnt Änderungen ab, die auf einem älteren beruhen. */
let known: string | undefined
const drafts = new Drafts()

async function post(channel: string, body: BodyInit, headers: Record<string, string> = {}): Promise<Answer> {
  const sent = known
  let response: Response
  try {
    response = await fetch(`/api/${channel}`, {
      method: 'POST', body, headers: { ...headers, ...(sent ? { 'X-Revision': sent } : {}) }
    })
  } catch {
    throw new Error('Der Server ist nicht erreichbar.')
  }
  const answer = await response.json().catch(() => ({})) as Answer
  if (response.status === 409) {
    // „known“ bleibt alt, bis alles neu geladen ist; so lange lehnt der Server auch einen zweiten Versuch ab.
    drafts.rejected()
    window.dispatchEvent(new Event(changedEvent))
  }
  // Ohne offenes Formular geht nichts verloren. Sonst fragte die Seite immer weiter, und manche Proxys sperren dafür.
  if (answer.signedOut && !document.querySelector(formSelector)) window.location.assign('/')
  if (!response.ok) throw new Error(answer.error ?? `Der Server antwortet mit Fehler ${response.status}.`)
  // Der Abgleich hat gerade fremde Änderungen übernommen.
  if (channel.startsWith('sync:') && readOnlyChannels.has(channel) && answer.revision !== known
    && !document.querySelector(formSelector)) window.dispatchEvent(new Event(changedEvent))
  // Die App lädt immer alles zusammen; andere Abfragen sagen nicht, ob der ganze gezeigte Bestand aktuell ist.
  if (channel === 'people:list' || (!readOnlyChannels.has(channel) && known === sent)) known = answer.revision
  return answer
}

async function invoke(channel: string, ...args: unknown[]): Promise<any> {
  // JSON kennt kein „undefined“; fehlende letzte Angaben entfallen deshalb ganz.
  while (args.length > 0 && args[args.length - 1] === undefined) args.pop()
  const { result } = await post(
    channel, JSON.stringify(drafts.prepare(channel, args)), { 'Content-Type': 'application/json' })
  drafts.accepted(channel, args)
  drafts.remember(channel, result, document.querySelector(formSelector) !== null)
  return result
}

const upload = async (channel: string, file: File): Promise<any> => (await post(channel, file, {
  'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name)
})).result

const saveBase64 = (fileName: string, base64: string): void =>
  save(fileName, Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)))

export function createServerApi(): Api {
  return {
    ...createApi(invoke),
    async addPhoto(media, photo) {
      // Erst neu zeichnen: Was die Kamera dazugeschrieben hat, verlässt den Browser nicht.
      const clean = new Uint8Array(await cleanPhoto(photo))
      return (await post('media:add-photo', new Blob([`${JSON.stringify(media)}\n`, clean]),
        { 'Content-Type': 'application/octet-stream' })).result as Media
    },
    async selectGedcom(): Promise<GedcomImportPreview | null> {
      const file = await chooseFile()
      return file && upload('gedcom:select', file)
    },
    async exportGedcom(options, acceptLosses): Promise<GedcomExportReport> {
      const { report, content } = await invoke('gedcom:export', options, acceptLosses)
      saveBase64(report.filePath, content)
      return report
    },
    async createBackup(): Promise<BackupReport> {
      const { report, content } = await invoke('backup:create')
      saveBase64(report.fileName, content)
      return report
    },
    async restoreBackup() {
      const file = await chooseFile()
      if (!file || !window.confirm(`Den ganzen Stammbaum auf dem Server durch „${file.name}“ ersetzen? `
        + 'Das betrifft alle, die ihn benutzen.')) return null
      return upload('backup:restore', file)
    }
  }
}

export const getSession = (): Promise<Session> => invoke('session:info')

/** „changed“ heißt: nicht gewechselt, weil Änderungen verloren gingen; „discard“ verwirft sie. */
export const selectDemoTree = (id: string, discard: boolean): Promise<'selected' | 'changed'> =>
  invoke('demo:select', id, discard)

export const listAccess = (): Promise<DeviceAccess[]> => invoke('access:list')
/** Liefert den Verbindungscode; der Server kennt ihn danach nicht mehr. */
export const createAccess = (name: string): Promise<string> => invoke('access:create', name)
/** Liefert den Inhalt des QR-Codes für die Android-App. */
export const createPairing = (name: string): Promise<string> => invoke('access:pair', name)
export const removeAccess = (id: string): Promise<void> => invoke('access:remove', id)

export const getGuestAccess = (): Promise<GuestAccessStatus> => invoke('guest:status')
export const setGuestPassword = (password: string): Promise<GuestAccessStatus> => invoke('guest:set-password', password)
export const removeGuestAccess = (): Promise<GuestAccessStatus> => invoke('guest:remove')

/** „null“ unter der Adresse für Besucher; dort lassen sich keine KI-Programme verbinden. */
export const getServerAi = (): Promise<ServerAiStatus | null> => invoke('ai:status')
export const enableServerAi = (): Promise<ServerAiStatus> => invoke('ai:enable')
export const disableServerAi = (): Promise<ServerAiStatus> => invoke('ai:disable')
export const removeAiConnection = (id: string): Promise<ServerAiStatus> => invoke('ai:remove', id)

export const listReaders = (): Promise<ReadAccess[]> => invoke('reader:list')
/** Liefert Schlüssel oder Kalenderadresse; der Server kennt sie danach nicht mehr. */
export const createReader = (input: ReadAccessInput): Promise<{ id: string; url: string; key?: string }> => invoke('reader:create', input)
export const removeReader = (id: string): Promise<void> => invoke('reader:remove', id)

export const listAccounts = (): Promise<ListedAccount[]> => invoke('account:list')
export const signOutAccount = (id: string, devices: boolean): Promise<void> => invoke('account:sign-out', id, devices)
export const createInvitation = (name: string, role: InvitedRole): Promise<Invitation> => invoke('invite:create', name, role)
export const renewInvitation = (id: string): Promise<Invitation> => invoke('invite:renew', id)
export const removeInvited = (id: string): Promise<void> => invoke('invite:remove', id)

export async function signOut(): Promise<void> {
  await invoke('session:end')
  window.location.assign('/logged-out')
}

/** Lädt Änderungen anderer nach, aber nie, solange ein Formular mit dem bisherigen Stand offen ist. */
export function watchForChanges(): void {
  const check = async (): Promise<void> => {
    if (document.hidden || !known || document.querySelector(formSelector)) return
    const { revision } = await post('tree:revision', '[]')
    if (revision !== known && !document.querySelector(formSelector)) window.dispatchEvent(new Event(changedEvent))
  }
  const checkQuietly = (): void => void check().catch(() => {})
  setInterval(checkQuietly, checkMs)
  document.addEventListener('visibilitychange', checkQuietly)
}
