import { createHash } from 'node:crypto'
import { connect, createServer } from 'node:net'

/** first: darf starten; shown: ein laufendes Fenster wurde gezeigt; busy: läuft schon, antwortet aber nicht. */
export type Claim = 'first' | 'shown' | 'busy'

const answer = 'ok'

/** Windows-Kanal für einen Datenort. Portable Versionen in verschiedenen Ordnern stören sich dadurch nicht. */
export function instanceChannel(folder: string): string {
  const key = createHash('sha256').update(folder.replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase())
  return `\\\\.\\pipe\\ancestry-bonsai-${key.digest('hex').slice(0, 32)}`
}

/** Liefert false, wenn der Kanal schon jemandem gehört. */
function listen(channel: string, onSecondStart: () => boolean): Promise<boolean> {
  return new Promise((done, fail) => {
    const server = createServer((socket) => {
      socket.on('error', () => socket.destroy())
      if (onSecondStart()) socket.end(answer)
      else socket.destroy()
    })
    server.once('error', (error: NodeJS.ErrnoException) => error.code === 'EADDRINUSE' ? done(false) : fail(error))
    server.listen(channel, () => {
      server.on('error', () => undefined)
      server.unref()
      done(true)
    })
  })
}

function askToShow(channel: string, timeout: number): Promise<boolean> {
  return new Promise((done) => {
    let received = ''
    const socket = connect(channel)
    const timer = setTimeout(() => socket.destroy(), timeout)
    socket.on('data', (data) => { received += data.toString() })
    socket.on('error', () => socket.destroy())
    socket.on('close', () => {
      clearTimeout(timer)
      done(received === answer)
    })
  })
}

/**
 * Sorgt dafür, dass ein Stammbaum nur einmal geöffnet ist. onSecondStart zeigt das offene Fenster und
 * liefert false, solange die App gerade beendet wird; der zweite Start wartet dann, bis der Kanal frei ist.
 */
export async function claimInstance(channel: string, onSecondStart: () => boolean, patience = 15_000): Promise<Claim> {
  const end = Date.now() + patience
  do {
    if (await listen(channel, onSecondStart)) return 'first'
    if (await askToShow(channel, 1_000)) return 'shown'
    await new Promise((next) => setTimeout(next, 200))
  } while (Date.now() < end)
  return 'busy'
}
