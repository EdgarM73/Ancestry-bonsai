/** Ersetzt im Worker „node:crypto“, soweit „src/main“ es für Datenbank und Abgleich braucht. */
import { scrypt as deriveScrypt } from '@noble/hashes/scrypt.js'
import { sha256 } from '@noble/hashes/sha2.js'

export const randomUUID = (): string => crypto.randomUUID()

export function randomBytes(length: number): Buffer {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(length)))
}

/** Synchron wie in Node; die Funktion des Browsers ist es nicht. */
export function createHash(algorithm: string) {
  if (algorithm !== 'sha256') throw new Error(`Prüfsumme ${algorithm} fehlt.`)
  const hash = sha256.create()
  const result = {
    update(content: string | Uint8Array) {
      hash.update(typeof content === 'string' ? new TextEncoder().encode(content) : content)
      return result
    },
    digest: (encoding: 'hex' | 'base64'): string => Buffer.from(hash.digest()).toString(encoding)
  }
  return result
}

export function scrypt(
  password: string, salt: Uint8Array, length: number, options: { N: number; r: number; p: number; maxmem: number },
  done: (error: Error | null, key: Buffer) => void
): void {
  let key: Buffer
  try {
    key = Buffer.from(deriveScrypt(new TextEncoder().encode(password), new Uint8Array(salt), { ...options, dkLen: length }))
  } catch (error) {
    done(error as Error, Buffer.alloc(0))
    return
  }
  done(null, key)
}
