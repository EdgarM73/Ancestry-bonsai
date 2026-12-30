import type { IncomingMessage, ServerResponse } from 'node:http'
import type { EventLog } from '../main/event-log'
import {
  anniversaryKinds, defaultKinds, findAnniversaries, type AnniversaryKind, type AnniversaryOptions, type KeyedAnniversary
} from '../shared/anniversaries'
import type { ReadAccess } from '../shared/types'
import type { Accounts } from './accounts'
import { toCalendar } from './calendar'
import { HttpError, send, sendJson } from './http'
import type { ReadGrant } from './read-grants'
import type { Tree } from './tree'

/** Getrennt von „/api/“, das nur der eigenen Oberfläche dient und sich jederzeit ändern darf. */
export const readPath = '/lesen/v1/'
const listPath = `${readPath}jahrestage`
const calendarPath = `${readPath}kalender/`
const yearDays = 365

interface Context {
  accounts: Accounts
  tree: Tree
  /** Adresse des Servers im Browser. */
  origin: string
  timeZone: string
  log: EventLog
}

/** Container laufen meist in Weltzeit; die Liste soll trotzdem um Mitternacht Ortszeit wechseln. */
export const todayIn = (timeZone: string, now = new Date()): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

function readNumber(value: string | null, name: string, [least, most, otherwise]: [number, number, number]): number {
  if (value === null) return otherwise
  const number = /^\d{1,3}$/.test(value) ? Number(value) : NaN
  if (!(number >= least && number <= most)) throw new HttpError(400, `„${name}“ muss eine ganze Zahl von ${least} bis ${most} sein.`)
  return number
}

function readKinds(value: string | null, allowed: AnniversaryKind[]): AnniversaryKind[] {
  if (value === null) {
    const usual = allowed.filter((kind) => defaultKinds.includes(kind))
    return usual.length > 0 ? usual : allowed
  }
  const kinds = value.split(',')
  if (!kinds.every((kind) => (anniversaryKinds as readonly string[]).includes(kind))) {
    throw new HttpError(400, `„arten“ kennt nur: ${anniversaryKinds.join(', ')}.`)
  }
  if (!kinds.every((kind) => (allowed as string[]).includes(kind))) throw new HttpError(403, 'Diese Art ist für den Zugang nicht freigegeben.')
  return kinds as AnniversaryKind[]
}

function assertKnown(query: URLSearchParams, names: string[]): void {
  const given = [...query.keys()]
  if (!given.every((name) => names.includes(name))) {
    throw new HttpError(400, names.length > 0 ? `Möglich sind nur die Angaben ${names.join(', ')}.` : 'Der Kalender kennt keine weiteren Angaben.')
  }
  if (new Set(given).size < given.length) throw new HttpError(400, 'Jede Angabe darf nur einmal vorkommen.')
}

function readQuery(query: URLSearchParams, { kinds, hideAge }: ReadGrant): Pick<AnniversaryOptions, 'kinds' | 'days' | 'roundOnly'> & { count: number } {
  assertKnown(query, ['arten', 'tage', 'anzahl', 'rund'])
  const round = query.get('rund')
  if (round !== null && round !== '1') throw new HttpError(400, '„rund“ kennt nur den Wert 1.')
  if (round && hideAge) throw new HttpError(400, '„rund“ geht bei diesem Zugang nicht, denn er nennt kein Alter.')
  return {
    kinds: readKinds(query.get('arten'), kinds), days: readNumber(query.get('tage'), 'tage', [0, 366, 30]),
    count: readNumber(query.get('anzahl'), 'anzahl', [1, 500, 100]), roundOnly: round !== null
  }
}

/** Antwortet Programmen mit eigenem Schlüssel. Es zählt allein dieser, nie ein Cookie des Browsers. */
export async function answerReader(
  request: IncomingMessage, response: ServerResponse, url: URL, { accounts, tree, origin, timeZone, log }: Context
): Promise<void> {
  const calendarKey = url.pathname.startsWith(calendarPath)
    ? url.pathname.slice(calendarPath.length).match(/^([\w-]{43})\.ics$/)?.[1] : undefined
  if (url.pathname !== listPath && !calendarKey) throw new HttpError(404, 'Diese Seite gibt es nicht.')
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD')
    throw new HttpError(405, 'Nur GET ist erlaubt.')
  }
  if (request.headers.origin && request.headers.origin !== origin) throw new HttpError(403, 'Diese Herkunft ist nicht erlaubt.')

  const key = calendarKey ?? request.headers.authorization?.match(/^Bearer ([\w-]{43})$/i)?.[1]
  const grant = key ? accounts.readers.find(key, calendarKey ? 'kalender' : 'programm') : undefined
  if (!grant) {
    if (calendarKey) throw new HttpError(404, 'Diesen Kalender gibt es nicht.')
    response.setHeader('WWW-Authenticate', 'Bearer')
    throw new HttpError(401, 'Dieser Zugang gilt nicht.')
  }
  // Ein Fehler statt einer leeren Antwort: Kalenderprogramme löschten sonst alle Termine.
  if (accounts.lastRole(grant.accountId) !== 'admin') {
    throw new HttpError(403, 'Dieser Zugang ruht, bis sich sein Konto mit der Rolle „Verwalten“ neu anmeldet.')
  }

  const today = todayIn(timeZone)
  const read = async (options: Pick<AnniversaryOptions, 'kinds' | 'days' | 'roundOnly'>): Promise<KeyedAnniversary[]> => {
    const { people, relationships } = await tree.readAnniversaryRecords(grant.includePrivate)
    return findAnniversaries(people, relationships, { ...options, today, hideAge: grant.hideAge })
  }
  if (calendarKey) {
    assertKnown(url.searchParams, [])
    const entries = await read({ kinds: grant.kinds, days: yearDays })
    send(response, 200, 'text/calendar; charset=utf-8', toCalendar(entries, new Date()))
    log.success('read', 'calendar', { access: grant.id, count: entries.length })
    return
  }
  const { count, ...options } = readQuery(url.searchParams, grant)
  const entries = (await read(options)).slice(0, count)
  sendJson(response, 200, { stand: today, jahrestage: entries.map(({ key: _key, ...entry }) => entry) })
  log.success('read', 'list', { access: grant.id, count: entries.length })
}

/** Die Zugänge aller Konten für die Einstellungen. */
export async function listReaders({ accounts, tree, timeZone }: Pick<Context, 'accounts' | 'tree' | 'timeZone'>): Promise<ReadAccess[]> {
  const grants = accounts.readers.list()
  if (grants.length === 0) return []
  const [all, open] = [await tree.readAnniversaryRecords(true), await tree.readAnniversaryRecords(false)]
  const today = todayIn(timeZone)
  const count = ({ people, relationships }: typeof all, kinds: AnniversaryKind[]): number =>
    findAnniversaries(people, relationships, { today, kinds, days: yearDays }).length
  return grants.map(({ accountId, ...grant }) => ({
    ...grant, ...(accounts.lastRole(accountId) === 'admin' ? {} : { dormant: true }),
    ...(grant.includePrivate ? {} : { hidden: count(all, grant.kinds) - count(open, grant.kinds) })
  }))
}

/** Was die Einstellungen nach dem Anlegen einmal zeigen; danach kennt der Server den Schlüssel nicht mehr. */
export function createReader(accounts: Accounts, accountId: string, origin: string, input: unknown): { id: string; url: string; key?: string } {
  const { id, key } = accounts.readers.create(accountId, input)
  return (input as { use: string }).use === 'kalender' ? { id, url: `${origin}${calendarPath}${key}.ics` } : { id, url: origin + listPath, key }
}
