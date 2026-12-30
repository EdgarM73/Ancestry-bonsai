import { matchVersion, tokensPerEntry, type UploadEntry } from './person-match'
import { protectInputs, type KeyAnswer } from './person-match-key'

/*
 * Was Geräte und die beiden Dienste des Personenabgleichs miteinander austauschen, samt der Seite des Geräts.
 * Kennzeichen und verblindete Werte gehen als Bytes über die Leitung; als Text wären sie doppelt so groß.
 */

export const pointBytes = 32
const proofBytes = 64
export const entryBytes = 16 + tokensPerEntry * 16

export const matchPaths = {
  evaluate: '/v1/auswerten', quota: '/v1/kontingent',
  entries: '/v1/eintraege', matches: '/v1/treffer', contacts: '/v1/kontakte'
}
/** Nennt beim Hochladen Regeln und Schlüssel, damit nie Unvergleichbares nebeneinanderliegt. */
export const editionHeader = 'x-abgleich-fassung'

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const fromBase64Url = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
const toHex = (bytes: Uint8Array): string => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')

export const formatPublicKey = toBase64Url

export function parsePublicKey(text: string): Uint8Array {
  if (!/^[\w-]{43}$/.test(text.trim())) throw new Error('Der öffentliche Schlüssel ist unvollständig.')
  return fromBase64Url(text.trim())
}

/** Regeln und Schlüssel, zu denen Kennzeichen gehören. */
export const matchEdition = (publicKey: string): string => `${matchVersion}.${publicKey}`

export interface Invitation {
  origin: string
  access: string
  /** Nur bei der Einladung zum Schlüsseldienst. Sie kommt vom Betreiber selbst, deshalb gilt der Schlüssel als geprüft. */
  publicKey?: string
}

/** Eine Einladung und wie sie benutzt wird. */
export interface MatchAccess extends Invitation {
  /** In der App mit den Zertifikaten und dem Proxy des Betriebssystems. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>
  signal?: AbortSignal
}

/** Der Teil nach „#“ geht nie als Adresse auf die Reise. */
export const formatInvitation = ({ origin, access, publicKey }: Invitation): string =>
  `${origin}/#${access}${publicKey ? `.${publicKey}` : ''}`

export function parseInvitation(code: string): Invitation {
  const text = code.trim()
  const url = URL.canParse(text) ? new URL(text) : undefined
  const match = url?.hash.match(/^#([\w-]{43})(?:\.([\w-]{43}))?$/)
  if (!url || !match) throw new Error('Das ist keine vollständige Einladung. Bitte kopieren Sie sie ganz.')
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal)) {
    throw new Error('Die Adresse der Einladung muss mit https:// beginnen, sonst ginge der Zugang unverschlüsselt durchs Netz.')
  }
  return { origin: url.origin, access: match[1], ...(match[2] ? { publicKey: match[2] } : {}) }
}

export function joinPoints(points: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(points.length * pointBytes)
  points.forEach((point, index) => bytes.set(point, index * pointBytes))
  return bytes
}

export function splitPoints(bytes: Uint8Array): Uint8Array[] {
  if (bytes.length === 0 || bytes.length % pointBytes !== 0) throw new Error('Die Anfrage hat eine ungültige Größe.')
  return Array.from({ length: bytes.length / pointBytes }, (_, index) =>
    bytes.slice(index * pointBytes, (index + 1) * pointBytes))
}

export function encodeKeyAnswer({ evaluated, proof }: KeyAnswer): Uint8Array<ArrayBuffer> {
  const points = joinPoints(evaluated)
  const bytes = new Uint8Array(points.length + proofBytes)
  bytes.set(proof)
  bytes.set(points, proofBytes)
  return bytes
}

export const decodeKeyAnswer = (bytes: Uint8Array): KeyAnswer =>
  ({ proof: bytes.slice(0, proofBytes), evaluated: splitPoints(bytes.subarray(proofBytes)) })

export function encodeEntries(entries: UploadEntry[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(entries.length * entryBytes)
  entries.forEach(({ id, tokens }, index) => {
    const hex = id.replaceAll('-', '') + tokens.join('')
    if (hex.length !== entryBytes * 2) throw new Error('Ein Eintrag ist unvollständig.')
    for (let at = 0; at < entryBytes; at++) bytes[index * entryBytes + at] = parseInt(hex.slice(at * 2, at * 2 + 2), 16)
  })
  return bytes
}

export interface StoredEntry {
  id: string
  /** Alle Kennzeichen hintereinander, je 16 Bytes. */
  tokens: Uint8Array
}

export function decodeEntries(bytes: Uint8Array): StoredEntry[] {
  if (bytes.length % entryBytes !== 0) throw new Error('Die Einträge sind unvollständig.')
  return Array.from({ length: bytes.length / entryBytes }, (_, index) => {
    const entry = bytes.subarray(index * entryBytes, (index + 1) * entryBytes)
    const id = toHex(entry.subarray(0, 16))
    return { id: id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'), tokens: entry.slice(16) }
  })
}

export interface RemoteMatch {
  /** Bleibt gleich, solange beide Einträge bestehen. */
  id: string
  /** Der eigene Eintrag. */
  entry: string
  /** Steht für das andere Konto, aber nur gegenüber diesem Empfänger. */
  partner: string
  tokens: string[]
  /** Nur der Tag. */
  foundAt: string
}

export interface RemoteContact {
  partner: string
  /** Ob dieses Konto zugestimmt hat. */
  allowed: boolean
  /** Angaben des anderen; erst wenn beide zugestimmt haben. */
  contact?: string
}

/** Ein erstes Hochladen großer Bestände dauert auf dem Server länger als alles andere. */
const [quickMs, uploadMs] = [60_000, 5 * 60_000]

async function call(
  { origin, access, fetch: load = fetch, signal }: MatchAccess, method: string, path: string, body?: BodyInit,
  headers: Record<string, string> = {}
): Promise<ArrayBuffer> {
  const timeout = AbortSignal.timeout(path === matchPaths.entries ? uploadMs : quickMs)
  let response: Response
  let content: ArrayBuffer
  try {
    response = await load(origin + path, {
      method, redirect: 'error', cache: 'no-store', credentials: 'omit',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Authorization: `Bearer ${access}`, ...headers }, ...(body === undefined ? {} : { body })
    })
    content = await response.arrayBuffer()
  } catch (cause) {
    throw new Error(`${new URL(origin).host} antwortet nicht.`, { cause })
  }
  if (response.ok) return content
  let message: unknown
  try {
    message = (JSON.parse(new TextDecoder().decode(content)) as { error?: unknown }).error
  } catch {
    // Dann bleibt es bei der allgemeinen Meldung.
  }
  throw new Error(typeof message === 'string' ? message.slice(0, 300) : `Der Dienst antwortet mit Fehler ${response.status}.`)
}

/** Unter der Adresse kann auch etwas anderes antworten, etwa die Startseite eines Proxys. */
function readAnswer<T>(content: ArrayBuffer, isValid: (value: any) => boolean): T {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(content))
    if (isValid(value)) return value as T
  } catch {
    // Dieselbe Meldung wie bei einem unbrauchbaren Inhalt.
  }
  throw new Error('Unter dieser Adresse antwortet kein Personenabgleich.')
}

const isText = (value: unknown): boolean => typeof value === 'string' && value.length <= 300
const isNothing = (value: unknown): boolean => value === null
const isMatch = (value: Partial<RemoteMatch> | null): boolean => isText(value?.id) && isText(value?.entry)
  && isText(value?.partner) && isText(value?.foundAt) && Array.isArray(value?.tokens) && value.tokens.every(isText)
const isContact = (value: Partial<RemoteContact> | null): boolean => isText(value?.partner)
  && typeof value?.allowed === 'boolean' && (value.contact === undefined || isText(value.contact))

/** Holt zu jedem Klartext das Kennzeichen vom Schlüsseldienst. */
export async function fetchTokens(invitation: MatchAccess, inputs: Iterable<string>): Promise<Map<string, string>> {
  if (!invitation.publicKey) throw new Error('Das ist keine Einladung zum Schlüsseldienst.')
  return protectInputs(inputs, parsePublicKey(invitation.publicKey), (blinded) => askKeyService(invitation, blinded))
}

export async function askKeyService(invitation: MatchAccess, blinded: Uint8Array[]): Promise<KeyAnswer> {
  return decodeKeyAnswer(new Uint8Array(await call(invitation, 'POST', matchPaths.evaluate, joinPoints(blinded))))
}

export async function fetchQuota(invitation: MatchAccess): Promise<{ limit: number; free: number }> {
  return readAnswer(await call(invitation, 'GET', matchPaths.quota),
    (value) => Number.isFinite(value?.limit) && Number.isFinite(value?.free))
}

/** Ersetzt alle eigenen Einträge. */
export async function uploadEntries(invitation: MatchAccess, entries: UploadEntry[], publicKey: string): Promise<void> {
  const answer = await call(
    invitation, 'PUT', matchPaths.entries, encodeEntries(entries), { [editionHeader]: matchEdition(publicKey) })
  readAnswer(answer, (value) => value?.entries === entries.length)
}

/** Löscht Einträge, Treffer, Zustimmungen und Kontaktangaben dieses Kontos. */
export async function deleteEntries(invitation: MatchAccess): Promise<void> {
  readAnswer(await call(invitation, 'DELETE', matchPaths.entries), isNothing)
}

/** Der Server zählt nur gleiche Kennzeichen; mit „weak“ liefert er auch Paare mit wenigen, die erst das Gerät bewerten kann. */
export async function fetchMatches(invitation: MatchAccess, weak = false): Promise<RemoteMatch[]> {
  return readAnswer(await call(invitation, 'GET', matchPaths.matches + (weak ? '?alle=1' : '')),
    (value) => Array.isArray(value) && value.every(isMatch))
}

export async function fetchContacts(invitation: MatchAccess): Promise<RemoteContact[]> {
  return readAnswer(await call(invitation, 'GET', matchPaths.contacts),
    (value) => Array.isArray(value) && value.every(isContact))
}

/** Erlaubt den Kontakt und hinterlegt die eigenen Angaben; ohne „contact“ wird die Zustimmung zurückgezogen. */
export async function setContact(invitation: MatchAccess, partner: string, contact?: string): Promise<void> {
  readAnswer(await call(invitation, 'POST', matchPaths.contacts, JSON.stringify({ partner, contact: contact ?? null })), isNothing)
}
