import type { SafeStorage } from 'electron'
import type { KeyStore } from './sync-service'

/** Nutzt den Schlüsselspeicher des Betriebssystems und nichts Schwächeres. */
export function createKeyStore(storage: SafeStorage, platform: NodeJS.Platform = process.platform): KeyStore {
  const isSafe = async (): Promise<boolean> => await storage.isAsyncEncryptionAvailable()
    // Ohne Schlüsselbund verschlüsselt Linux nur mit einem allgemein bekannten Kennwort.
    && (platform !== 'linux' || !['basic_text', 'unknown'].includes(storage.getSelectedStorageBackend()))
  return {
    async protect(text) {
      try {
        return await isSafe() ? (await storage.encryptStringAsync(text)).toString('base64') : undefined
      } catch {
        return undefined
      }
    },
    async reveal(text) {
      try {
        return await isSafe() ? (await storage.decryptStringAsync(Buffer.from(text, 'base64'))).result : undefined
      } catch {
        // Zum Beispiel auf einem anderen Computer oder unter einem anderen Benutzerkonto.
        return undefined
      }
    }
  }
}
