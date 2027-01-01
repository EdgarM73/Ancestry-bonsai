/** Nur für Tests: die Schnittstelle der Browser-Variante mit einer Datenbank im Arbeitsspeicher und ohne Worker. */
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import { vi } from 'vitest'
import { applyMigrations, pendingMigrations } from '../main/migrate'
import { connectWorker, createMobileApi, type Invoke } from '../renderer/src/mobile-api'
import { asMain } from './backup'
import { askHost, type Host, type HostAnswer } from './host'
import type { PictureStore } from '../main/picture-cache'
import { mobileRequests, type Store } from './requests'
import { serve, type WorkerRequest } from './serve'
import { copyDatabase, openBytes } from './sqlite'
import { openSyncConfig } from './storage'

const sqlite3 = await sqlite3InitModule()

function memoryFiles(): PictureStore {
  const files = new Map<string, Uint8Array>()
  return {
    names: async () => [...files.keys()], read: async (name) => files.get(name),
    write: async (name, content) => void files.set(name, content), remove: async (name) => void files.delete(name)
  }
}

export function memoryStore(): Store {
  const database = openBytes(sqlite3, undefined)
  applyMigrations(asMain(database), pendingMigrations(asMain(database)))
  return {
    sqlite3, database, replace: (staged) => copyDatabase(staged, database),
    syncConfig: openSyncConfig(() => openBytes(sqlite3, undefined)),
    pictures: memoryFiles(), photos: memoryFiles()
  }
}

/** Die nächste Datei, die ein Dateidialog liefert; null bricht ihn ab. */
export const files: { next: File | null; saved: File[] } = { next: null, saved: [] }

/** Oberfläche und Worker wie in der App verbunden. Kopiert wie ein echter Worker; was sich nicht übertragen lässt, fällt so auf. */
export function connectStore(store: Store, host?: Host): Invoke {
  let receive: (event: { data: unknown }) => void = () => undefined
  const answer = (message: unknown): void => receive({ data: structuredClone(message) })
  const asked = askHost(answer)
  const handle = serve(Promise.resolve(mobileRequests(store, asked.host)), answer)
  return connectWorker({
    postMessage: (message: WorkerRequest | HostAnswer) => {
      const copy = structuredClone(message)
      if ('call' in copy) asked.receive(copy)
      else handle(copy)
    },
    addEventListener: (name: string, listener: typeof receive) => { if (name === 'message') receive = listener }
  } as never, host)
}

export function installTestApi(store = memoryStore()): Store {
  files.next = null
  files.saved = []
  const settings = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => settings.get(key) ?? null,
    setItem: (key: string, value: string) => settings.set(key, value),
    removeItem: (key: string) => settings.delete(key)
  })
  const blobs = new Map<string, Blob>()
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = `blob:${blobs.size}`
    blobs.set(url, blob as Blob)
    return url
  })
  vi.stubGlobal('document', {
    body: { append: () => undefined },
    createElement: (tag: string) => {
      const listeners: Record<string, () => void> = {}
      const element = {
        href: '', download: '', files: files.next ? [files.next] : [], remove: () => undefined,
        addEventListener: (name: string, listener: () => void) => { listeners[name] = listener },
        click: () => {
          if (tag === 'a') files.saved.push(new File([blobs.get(element.href)!], element.download))
          else listeners[files.next ? 'change' : 'cancel']()
        }
      }
      return element
    }
  })
  vi.stubGlobal('window', { confirm: () => true, api: createMobileApi(connectStore(store)) })
  return store
}
