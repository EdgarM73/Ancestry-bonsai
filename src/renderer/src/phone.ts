import type { Host } from '../../mobile/host'
import { createSyncBackups, type AutoBackup, type BackupFolder, type StoredBackup } from './auto-backup'

/** Der Teil von Capacitor, den die App benutzt; die Android-Hülle stellt ihn vor dem Laden der Seite bereit. */
export interface Bridge {
  nativePromise(plugin: string, method: string, options: object): Promise<any>
  addListener(plugin: string, event: string, listener: () => void): unknown
}

/** Was es nur in der Android-App gibt. */
export interface Phone {
  autoBackup: AutoBackup
  /** Ersetzt den Stammbaum durch eine der eigenen Sicherungen. */
  restore(backup: StoredBackup): Promise<{ people: number; createdAt: string }>
  /** Gibt eine neue Sicherung an eine andere App weiter, etwa an einen Cloud-Speicher. */
  shareBackup(): Promise<void>
  /** Null, wenn die Auswahl abgebrochen wurde oder die Kamera nicht erlaubt ist. */
  choosePhoto(from: 'camera' | 'gallery'): Promise<Uint8Array | null>
  onBack(listener: () => void): void
  /** Legt die App in den Hintergrund. */
  leave(): Promise<void>
}

declare global {
  interface Window {
    phone?: Phone
    Capacitor?: Bridge
  }
}

/** Die Brücke überträgt nur Text. */
export function encodeBase64(content: Uint8Array): string {
  const parts: string[] = []
  // In Stücken, weil eine Funktion nur begrenzt viele Angaben annimmt.
  for (let start = 0; start < content.length; start += 0x8000) {
    parts.push(String.fromCharCode(...content.subarray(start, start + 0x8000)))
  }
  return btoa(parts.join(''))
}

export function decodeBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0))
}

const quickMs = 20_000

/** Was der Geräteabgleich im Worker von Android braucht. */
export function phoneHost(bridge: Bridge, backups: BackupFolder): Host {
  const call = (method: string, options: object = {}): Promise<any> => bridge.nativePromise('Bonsai', method, options)
  return {
    ...createSyncBackups(backups),
    deviceName: async () => (await call('deviceName')).name,
    protect: async (text) => (await call('protect', { text })).text,
    reveal: async (text) => (await call('reveal', { text })).text,
    // Hier zählt nur Stille; wie lange eine Anfrage insgesamt dauern darf, bestimmt der Abgleich.
    async request({ body, ...request }) {
      const { status, headers, data, tooLarge, blocked } = await call('request', {
        ...request, timeout: quickMs, ...(body ? { data: encodeBase64(body) } : {})
      })
      if (blocked) return { blocked }
      return { status, headers, ...(tooLarge ? {} : { body: decodeBase64(data) }) }
    },
    cancelRequest: (id) => call('cancelRequest', { id })
  }
}

export interface PhoneFiles {
  /** Falsch, wenn die Auswahl des Speicherorts abgebrochen wurde. */
  save(name: string, content: Uint8Array): Promise<boolean>
  share(name: string, content: Uint8Array): Promise<void>
  backups: BackupFolder
  /** Fragt ab Android 17 nach der Erlaubnis, Geräte im Heimnetz zu erreichen. */
  allowHomeNetwork(): Promise<void>
  /** Löscht die Zwischendatei der Kamera; sie enthält noch den Standort. */
  clearCaptured(): Promise<void>
  onBack(listener: () => void): void
  leave(): Promise<void>
}

export function phoneFiles(bridge: Bridge): PhoneFiles {
  const call = (method: string, options: object = {}): Promise<any> => bridge.nativePromise('Bonsai', method, options)
  return {
    save: async (name, content) => (await call('saveFile', { name, data: encodeBase64(content) })).saved,
    share: (name, content) => call('shareFile', { name, data: encodeBase64(content) }),
    backups: {
      list: async () => (await call('listBackups')).backups,
      read: async (name) => decodeBase64((await call('readBackup', { name })).data),
      write: (name, content) => call('writeBackup', { name, data: encodeBase64(content) }),
      remove: (name) => call('deleteBackup', { name })
    },
    allowHomeNetwork: () => call('allowHomeNetwork'),
    clearCaptured: () => call('clearCaptured'),
    onBack: (listener) => void bridge.addListener('Bonsai', 'back', listener),
    leave: () => call('leave')
  }
}
