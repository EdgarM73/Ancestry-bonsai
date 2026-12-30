import { protectInputs, type KeyAnswer } from '../shared/person-match-key'
import { parsePublicKey } from '../shared/person-match-remote'

/*
 * Die Schlüsselfunktion braucht je Merkmal mehrere Millisekunden, bei großen Beständen also Minuten. Sie läuft deshalb
 * in einem eigenen Thread, sonst stünde die ganze App still. Netzwerk und Datenbank bleiben im Hauptprozess.
 */

interface Task {
  inputs: string[]
  publicKey: string
}
type ToWorker = { task: Task } | { answer: KeyAnswer }
type FromWorker = { blinded: Uint8Array[] } | { tokens: Map<string, string> } | { done: true } | { error: string }

/** Ermittelt Kennzeichen und meldet sie stückweise über „onBatch“. */
export type ProtectInputs = (
  inputs: string[], publicKey: string, ask: (blinded: Uint8Array[]) => Promise<KeyAnswer>,
  onBatch: (tokens: Map<string, string>) => void, signal: AbortSignal
) => Promise<void>

interface WorkerSide {
  postMessage(message: FromWorker): void
  on(event: 'message', listener: (message: ToWorker) => void): unknown
}

export interface HostSide {
  postMessage(message: ToWorker): void
  on(event: 'message', listener: (message: FromWorker) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  on(event: 'exit', listener: () => void): unknown
  terminate(): unknown
}

/** Läuft im Thread. */
export function serveMatchWorker(port: WorkerSide): void {
  let answered: (answer: KeyAnswer) => void = () => {}
  port.on('message', (message) => {
    if ('answer' in message) {
      answered(message.answer)
      return
    }
    const { inputs, publicKey } = message.task
    Promise.resolve().then(() => protectInputs(inputs, parsePublicKey(publicKey), (blinded) => new Promise((resolve) => {
      answered = resolve
      port.postMessage({ blinded })
    }), (tokens) => port.postMessage({ tokens }))).then(
      () => port.postMessage({ done: true }),
      (error) => port.postMessage({ error: error instanceof Error ? error.message : String(error) }))
  })
}

/** Läuft im Hauptprozess; jeder Auftrag bekommt einen eigenen Thread. */
export const protectInWorker = (create: () => HostSide): ProtectInputs => (inputs, publicKey, ask, onBatch, signal) =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const worker = create()
    let isSettled = false
    const settle = (error?: unknown): void => {
      if (isSettled) return
      isSettled = true
      signal.removeEventListener('abort', abort)
      worker.terminate()
      if (error === undefined) resolve()
      else reject(error)
    }
    const abort = (): void => settle(signal.reason)
    signal.addEventListener('abort', abort)
    worker.on('message', (message) => {
      if (isSettled) return
      if ('blinded' in message) {
        ask(message.blinded).then((answer) => {
          if (!isSettled) worker.postMessage({ answer })
        }).catch(settle)
      } else if ('tokens' in message) {
        try {
          onBatch(message.tokens)
        } catch (error) {
          settle(error)
        }
      } else settle('error' in message ? new Error(message.error) : undefined)
    })
    worker.on('error', settle)
    worker.on('exit', () => settle(new Error('Die Berechnung der Kennzeichen wurde unerwartet beendet.')))
    worker.postMessage({ task: { inputs, publicKey } })
  })
