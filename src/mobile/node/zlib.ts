/** Ersetzt im Worker „node:zlib“ durch die Ströme des Browsers. */
import { pipe } from '../streams'

type Done = (error: Error | null, result?: Buffer) => void
const finish = (work: Promise<Uint8Array>, done: Done): void =>
  void work.then((bytes) => done(null, Buffer.from(bytes)), (error: Error) => done(error))

export function gzip(content: string | Uint8Array, done: Done): void {
  finish(pipe(typeof content === 'string' ? new TextEncoder().encode(content) : content, new CompressionStream('gzip')), done)
}

export function gunzip(content: Uint8Array, { maxOutputLength }: { maxOutputLength: number }, done: Done): void {
  finish(pipe(content, new DecompressionStream('gzip'), maxOutputLength), done)
}
