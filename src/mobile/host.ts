import type { KeyStore } from '../main/sync-service'
import { SyncPlaceError, type Fetch } from '../main/sync-remote'

/** Was der Worker nicht selbst kann: Die Brücke zu Android gibt es nur auf der Seite der Oberfläche. */
export interface Host extends KeyStore {
  deviceName(): Promise<string>
  /** Eine Anfrage an den Server des Abgleichs; Umleitungen folgt sie nicht. */
  request(request: HostRequest): Promise<HostResponse | HostBlocked>
  /** Ohne Erlaubnis fürs Heimnetz lässt Android eine Verbindung warten, statt sie abzulehnen; erst hier zeigt sich dann der Grund. */
  cancelRequest(id: string): Promise<HostBlocked | undefined>
  /** Ob es heute schon eine Sicherung vor dem Übernehmen gibt. */
  hasDailyBackup(): Promise<boolean>
  keepBackup(kind: SyncBackup, content: Uint8Array): Promise<void>
}

export type SyncBackup = 'vor-abgleich-' | 'vor-einrichten-'

export interface HostRequest {
  id: string
  url: string
  method: string
  headers: Record<string, string>
  body?: Uint8Array
  /** Mehr Bytes nimmt die Antwort nicht an. */
  limit: number
}

/** Android lässt die App nicht ins Heimnetz, und der Server antwortet nicht. */
export interface HostBlocked {
  blocked: true
}

export interface HostResponse {
  status: number
  headers: Record<string, string>
  /** Fehlt, wenn der Inhalt zu groß ist. */
  body?: Uint8Array
}

export interface HostCall {
  call: number
  method: keyof Host
  args: unknown[]
}
export type HostAnswer = { call: number } & ({ result: unknown } | { error: string })

const methods = ['deviceName', 'protect', 'reveal', 'request', 'cancelRequest', 'hasDailyBackup', 'keepBackup'] as const satisfies
  Array<keyof Host>

/** Die Seite des Workers: fragt die Oberfläche und wartet auf ihre Antwort. */
export function askHost(post: (message: HostCall) => void): { host: Host; receive(answer: HostAnswer): void } {
  const waiting = new Map<number, [resolve: (result: any) => void, reject: (error: Error) => void]>()
  let last = 0
  const ask = (method: keyof Host) => (...args: unknown[]) => new Promise((resolve, reject) => {
    waiting.set(++last, [resolve, reject])
    post({ call: last, method, args })
  })
  return {
    host: Object.fromEntries(methods.map((method) => [method, ask(method)])) as unknown as Host,
    receive(answer) {
      const [resolve, reject] = waiting.get(answer.call)!
      waiting.delete(answer.call)
      if ('error' in answer) reject(new Error(answer.error))
      else resolve(answer.result)
    }
  }
}

/** Die Seite der Oberfläche; im Browser gibt es keinen Host. */
export async function answerWorker(host: Host | undefined, { call, method, args }: HostCall): Promise<HostAnswer> {
  try {
    if (!host || !methods.includes(method)) throw new Error('Das gibt es auf diesem Gerät nicht.')
    return { call, result: await (host[method] as (...args: unknown[]) => Promise<unknown>)(...args) }
  } catch (error) {
    return { call, error: (error as Error)?.message ?? String(error) }
  }
}

/** Die Brücke hält jede Datei mehrfach im Speicher; mehr verträgt ein Handy nicht sicher. Verpackt sind das sehr viele Personen. */
export const maxTransferBytes = 32 * 1024 * 1024
const blocked = 'Der Server antwortet nicht. Android erlaubt der App keine Verbindung ins Heimnetz. Erlauben Sie ihr in den '
  + 'Einstellungen des Handys unter „Berechtigungen“ den Zugriff auf Geräte in der Nähe.'
const tooLarge = 'Eine Datei des Abgleichs ist für dieses Handy zu groß.'

/** „fetch“ über Android, soweit der Abgleich es benutzt. */
export const hostFetch = (host: Host): Fetch => async (url, { method = 'GET', headers, body, signal }) => {
  const id = crypto.randomUUID()
  const content = body as Uint8Array | undefined
  if (content && content.length > maxTransferBytes) throw new SyncPlaceError(tooLarge)
  let stop = (): void => undefined
  const aborted = new Promise<never>((_resolve, reject) => {
    stop = () => {
      const late = new Error('Der Server hat nicht rechtzeitig geantwortet.')
      host.cancelRequest(id).then((answer) => reject(answer?.blocked ? new SyncPlaceError(blocked) : late), () => reject(late))
    }
  })
  signal?.addEventListener('abort', stop)
  try {
    const answer = await Promise.race([aborted, host.request({
      id, url, method, headers: headers as Record<string, string>, ...(content ? { body: content } : {}), limit: maxTransferBytes
    })])
    if ('blocked' in answer) throw new SyncPlaceError(blocked)
    if (!answer.body) throw new SyncPlaceError(tooLarge)
    // Wie „redirect: 'error'“: Eine Umleitung führt nicht zum eigenen Server.
    if (answer.status >= 300 && answer.status < 400) throw new Error('Der Server leitet auf eine andere Adresse um.')
    return new Response(answer.status === 204 ? null : new Uint8Array(answer.body), { status: answer.status, headers: answer.headers })
  } finally {
    signal?.removeEventListener('abort', stop)
  }
}
