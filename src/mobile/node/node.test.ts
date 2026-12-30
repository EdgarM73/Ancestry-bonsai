import * as nodeCrypto from 'node:crypto'
import { promisify } from 'node:util'
import * as nodeZlib from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MobileBuffer } from './buffer'
import * as crypto from './crypto'
import * as util from './util'
import * as zlib from './zlib'

const text = 'Zoë 🌳 \0 Ende'
const bytes = Uint8Array.from({ length: 70_000 }, (_, index) => (index * 31) % 256)

afterEach(() => vi.unstubAllGlobals())

describe('Ersatz für Node im Worker', () => {
  it('verhält sich bei Buffer wie das Vorbild', () => {
    for (const make of [(type: typeof Buffer) => type.from(text), (type: typeof Buffer) => type.from(bytes),
      (type: typeof Buffer) => type.concat([type.from('a'), type.alloc(3), type.from(bytes)])]) {
      const [own, real] = [make(MobileBuffer as never), make(Buffer)]
      expect([...own]).toEqual([...real])
      for (const encoding of ['utf8', 'base64', 'hex'] as const) expect(own.toString(encoding)).toBe(real.toString(encoding))
    }
    for (const encoded of ['', 'YQ==', 'YQ', 'YWI=', ' YW Jj\n', 'YWJj_-8', 'YWJjZ', 'a*b=c']) {
      expect([...MobileBuffer.from(encoded, 'base64')]).toEqual([...Buffer.from(encoded, 'base64')])
    }
    const own = MobileBuffer.from(text)
    expect(own.subarray(1, 4)).toBeInstanceOf(MobileBuffer)
    expect((own.subarray(1, 4) as MobileBuffer).toString('hex')).toBe(Buffer.from(text).subarray(1, 4).toString('hex'))
    expect([own.equals(Buffer.from(text)), own.equals(Buffer.from('anders'))]).toEqual([true, false])
    expect(MobileBuffer.from(new Uint8Array([1, 2]).buffer)).toHaveLength(2)
    expect(() => own.toString('latin1' as never)).toThrow('Kodierung')
    expect(() => MobileBuffer.from('a', 'hex')).toThrow('Kodierung')
  })

  it('liefert dieselben Prüfsummen und Schlüssel', async () => {
    for (const encoding of ['hex', 'base64'] as const) {
      expect(crypto.createHash('sha256').update(text).update(bytes).digest(encoding))
        .toBe(nodeCrypto.createHash('sha256').update(text).update(bytes).digest(encoding))
    }
    expect(() => crypto.createHash('md5')).toThrow('fehlt')
    const options = { N: 1024, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
    const [own, real] = [crypto.scrypt, nodeCrypto.scrypt].map((scrypt) => promisify(scrypt as typeof crypto.scrypt)(text, bytes.slice(0, 16), 32, options))
    expect((await own).toString('hex')).toBe((await real).toString('hex'))
    await expect(util.promisify(crypto.scrypt)(text, bytes, 32, { ...options, N: 3 })).rejects.toThrow()
    expect(crypto.randomBytes(12)).toHaveLength(12)
    expect(crypto.randomUUID()).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('packt und entpackt mit Obergrenze', async () => {
    const [gzip, gunzip] = [util.promisify(zlib.gzip), util.promisify(zlib.gunzip)]
    const limit = { maxOutputLength: bytes.length }
    expect(nodeZlib.gunzipSync(await gzip(text)).toString()).toBe(text)
    expect([...await gunzip(nodeZlib.gzipSync(bytes), limit)]).toEqual([...bytes])
    await expect(gunzip(nodeZlib.gzipSync(bytes), { maxOutputLength: bytes.length - 1 })).rejects.toThrow('zu groß')
    await expect(gunzip(nodeZlib.gzipSync(bytes).subarray(0, 60), limit)).rejects.toThrow()
  })

  it('verschlüsselt mit dem eigenen Buffer so, dass Node es liest, und umgekehrt', async () => {
    const { seal, unseal } = await import('../../main/sync-folder')
    const key = Buffer.alloc(32, 7)
    const fromNode = await seal(key, 'platz', Buffer.from(text))
    vi.stubGlobal('Buffer', MobileBuffer)
    const fromWorker = await seal(MobileBuffer.from(key) as never, 'platz', MobileBuffer.from(text) as never)
    const read = await unseal(MobileBuffer.from(key) as never, 'platz', MobileBuffer.from(fromNode) as never)
    vi.unstubAllGlobals()
    expect(read!.toString()).toBe(text)
    expect((await unseal(key, 'platz', Buffer.from(fromWorker)))!.toString()).toBe(text)
    expect(await unseal(key, 'anderer Platz', fromNode)).toBeUndefined()
  })

  it('liest und schreibt das Dateiformat der bisherigen Fassung', async () => {
    const { seal, unseal } = await import('../../main/sync-folder')
    const [key, nonce] = [Buffer.alloc(32, 9), Buffer.alloc(12, 3)]
    const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key, nonce)
    cipher.setAAD(Buffer.from('platz'))
    const content = Buffer.concat([cipher.update(text), cipher.final()])
    const former = Buffer.concat([Buffer.from('ABG1'), nonce, cipher.getAuthTag(), content])
    expect((await unseal(key, 'platz', former))!.toString()).toBe(text)
    const sealed = await seal(key, 'platz', Buffer.from(text))
    const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', key, sealed.subarray(4, 16))
    decipher.setAAD(Buffer.from('platz'))
    decipher.setAuthTag(sealed.subarray(16, 32))
    expect(Buffer.concat([decipher.update(sealed.subarray(32)), decipher.final()]).toString()).toBe(text)
  })
})
