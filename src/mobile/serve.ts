import type { Requests } from '../main/requests'

export interface WorkerRequest {
  id: number
  channel: string
  args: unknown[]
}
export type WorkerAnswer = { id: number } & ({ result: unknown } | { error: string })

function describe(error: unknown): string {
  const { code, message } = error as { code?: unknown; message?: string }
  if (typeof code === 'string' && /^SQLITE_(FULL|IOERR)/.test(code)) {
    return 'Das Speichern ist fehlgeschlagen. Ist auf dem Gerät noch genug Platz frei?'
  }
  return message ?? String(error)
}

/**
 * Der Abgleich ordnet seine Schritte selbst und wartet dabei auf das Netz, ebenso die Bilder; eine Wiederherstellung wartet
 * auf den Abgleich. Das alles darf die übrige App nicht aufhalten.
 */
const runsBeside = (channel: string): boolean => channel.startsWith('sync:')
  || ['backup:restore', 'media:preview', 'media:keep', 'media:offline', 'media:clear-offline', 'media:add-photo'].includes(channel)

/** Beantwortet alle übrigen Anfragen nacheinander. */
export function serve(ready: Promise<Requests>, answer: (message: WorkerAnswer) => void): (request: WorkerRequest) => void {
  // Den Fehler meldet jede Anfrage selbst.
  ready.catch(() => undefined)
  let queue: Promise<void> = Promise.resolve()
  async function run({ id, channel, args }: WorkerRequest): Promise<void> {
    try {
      const requests = await ready
      if (!Object.hasOwn(requests, channel)) throw new Error('Das gibt es auf diesem Gerät nicht.')
      answer({ id, result: await requests[channel](...args) })
    } catch (error) {
      answer({ id, error: describe(error) })
    }
  }
  return (request) => {
    // Auch diese beginnen erst, wenn alles vorher Gewünschte erledigt ist.
    if (runsBeside(request.channel)) void queue.then(() => run(request))
    else queue = queue.then(() => run(request))
  }
}
