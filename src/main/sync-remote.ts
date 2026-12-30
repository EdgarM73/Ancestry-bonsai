import { maxFileBytes, photoPath, picturePath } from '../shared/sync-place'
import type { SyncFiles } from './sync-files'

/** Kennzeichnet Antworten des Servers. Ohne sie antwortet etwas anderes, etwa die Fehlerseite eines Proxys. */
export const exchangeHeader = 'x-ancestry-bonsai'

export type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** Der Server ist nicht erreichbar oder lehnt ab; die Meldung ist für den Nutzer bestimmt. */
export class SyncPlaceError extends Error {
  readonly code = 'EPLACE'

  /** „status“ fehlt, wenn der Server gar nicht geantwortet hat. */
  constructor(message: string, options?: ErrorOptions, readonly status?: number) {
    super(message, options)
  }
}

const [quickMs, transferMs] = [20_000, 5 * 60_000]

/** Dieselben Dateien wie in einem Ordner, aber über die Webadresse des eigenen Servers. */
export class RemoteFiles implements SyncFiles {
  constructor(private readonly root: string, private readonly access: string, private readonly fetch: Fetch) {}

  private async request(method: string, path: string, body?: Buffer): Promise<{ status: number; body: Buffer }> {
    const isTransfer = (path.endsWith('.bin') || [picturePath, photoPath].some((start) => path.startsWith(start))) && method !== 'DELETE'
    let response: Response
    let content: Buffer
    try {
      response = await this.fetch(`${this.root}${path}`, {
        method, headers: { Authorization: `Bearer ${this.access}` }, redirect: 'error', cache: 'no-store', credentials: 'omit',
        signal: AbortSignal.timeout(isTransfer ? transferMs : quickMs),
        ...(body ? { body: new Uint8Array(body) } : {})
      })
      const isTooLarge = Number(response.headers.get('content-length')) > maxFileBytes
      if (isTooLarge) await response.body?.cancel()
      content = isTooLarge ? Buffer.alloc(0) : Buffer.from(await response.arrayBuffer())
    } catch (cause) {
      if (cause instanceof SyncPlaceError) throw cause
      throw new SyncPlaceError('Der Server antwortet nicht.', { cause })
    }
    if (!response.headers.has(exchangeHeader)) {
      throw new SyncPlaceError(`Unter dieser Adresse antwortet kein Abgleich (Fehler ${response.status}).`)
    }
    if (response.status === 401) {
      throw new SyncPlaceError('Der Zugang dieses Geräts gilt nicht mehr. Sie brauchen einen neuen Verbindungscode.')
    }
    if (!response.ok && response.status !== 404) {
      let message: unknown
      try {
        message = (JSON.parse(content.toString('utf8')) as { error?: unknown }).error
      } catch {
        // Dann bleibt es bei der allgemeinen Meldung.
      }
      throw new SyncPlaceError(typeof message === 'string' ? message.slice(0, 300)
        : `Der Server antwortet mit Fehler ${response.status}.`, undefined, response.status)
    }
    return { status: response.status, body: content }
  }

  async check(): Promise<void> {
    await this.request('GET', '')
  }

  /** Den Ordner legt der Server selbst an. */
  prepare(): Promise<void> {
    return this.check()
  }

  async list(path: string): Promise<string[]> {
    const { body } = await this.request('GET', path && `${path}/`)
    let names: unknown
    try {
      names = JSON.parse(body.toString('utf8'))
    } catch {
      // Dieselbe Meldung wie bei einem unbrauchbaren Inhalt.
    }
    if (!Array.isArray(names) || !names.every((name) => typeof name === 'string')) {
      throw new SyncPlaceError('Die Antwort des Servers ist unlesbar.')
    }
    return names
  }

  async read(path: string, limit = maxFileBytes): Promise<Buffer | undefined> {
    const { status, body } = await this.request('GET', path)
    if (status === 404) return undefined
    return body.length > limit ? Buffer.alloc(0) : body
  }

  /** Falsch, wenn der Server den Pfad nicht kennt. */
  async put(path: string, content: Buffer): Promise<boolean> {
    return (await this.request('PUT', path, content)).status !== 404
  }

  async write(path: string, content: Buffer): Promise<void> {
    if (!await this.put(path, content)) throw new SyncPlaceError('Der Server hat die Datei nicht angenommen.')
  }

  async remove(path: string): Promise<void> {
    await this.request('DELETE', path)
  }

  async removeFolder(path: string): Promise<void> {
    await this.request('DELETE', `${path}/`)
  }
}
