import type { SafeStorage } from 'electron'
import { describe, expect, it } from 'vitest'
import { createKeyStore } from './key-store'

function storage(available: boolean, backend = 'gnome_libsecret'): SafeStorage {
  return {
    isAsyncEncryptionAvailable: async () => available,
    getSelectedStorageBackend: () => backend,
    encryptStringAsync: async (text: string) => Buffer.from(text).reverse(),
    decryptStringAsync: async (bytes: Buffer) => {
      if (bytes.length === 0) throw new Error('unlesbar')
      return { result: Buffer.from(bytes).reverse().toString(), shouldReEncrypt: false }
    }
  } as unknown as SafeStorage
}

describe('Schlüsselspeicher', () => {
  it('schützt und liefert den Schlüssel', async () => {
    for (const platform of ['win32', 'linux'] as const) {
      const keys = createKeyStore(storage(true), platform)
      const kept = await keys.protect('geheim')
      expect(kept).not.toContain('geheim')
      expect(await keys.reveal(kept!)).toBe('geheim')
      expect(await keys.reveal('')).toBeUndefined()
    }
  })

  it('verwendet keinen ungeschützten Ersatz', async () => {
    for (const keys of [
      createKeyStore(storage(false), 'win32'), createKeyStore(storage(true, 'basic_text'), 'linux')
    ]) {
      expect(await keys.protect('geheim')).toBeUndefined()
      expect(await keys.reveal('AAAA')).toBeUndefined()
    }
  })
})
