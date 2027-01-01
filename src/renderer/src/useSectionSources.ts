import { useEffect, useState } from 'react'
import type { Place } from './runtime'
import { getGuestAccess, getServerAi, listAccess, listAccounts, listReaders } from './server-api'
import type { SectionSources, SettingsSection } from './settings-sections'

export type FetchedSources = Pick<SectionSources, 'storage' | 'access' | 'accounts' | 'guest' | 'serverAi' | 'readers'>

const nothing: FetchedSources = {
  storage: undefined, access: undefined, accounts: undefined, guest: undefined, serverAi: undefined, readers: undefined
}

const requests: { [K in keyof FetchedSources]: () => Promise<FetchedSources[K]> } = {
  storage: () => window.api.getStorageInfo(), access: listAccess, accounts: listAccounts, guest: getGuestAccess, serverAi: getServerAi,
  readers: listReaders
}

/** Jeder Zustand kommt oder scheitert für sich; den Fehler selbst zeigt die Unterseite. */
export async function loadSources(
  sections: SettingsSection[], place: Place,
  report: <K extends keyof FetchedSources>(name: K, value: FetchedSources[K] | 'failed') => void, ask = requests
): Promise<void> {
  const load = async <K extends keyof FetchedSources>(section: SettingsSection, name: K): Promise<void> => {
    if (sections.includes(section)) report(name, await ask[name]().catch(() => 'failed' as const))
  }
  await Promise.all([
    load('storage', 'storage'), load('access', 'access'), load('accounts', 'accounts'), load('guest', 'guest'), load('reader', 'readers'),
    place === 'server' && load('ai', 'serverAi')
  ])
}

/**
 * Ob es den KI-Zugang des Servers unter dieser Adresse gibt. Nur das wird gemerkt, nie ein Zustand:
 * So ist die Übersicht nach „Zurück“ gleich hoch und zeigt trotzdem nichts Veraltetes.
 */
let hadServerAi = false

/** Fragt beim Öffnen der Übersicht die Zustände ab, die die App nicht ohnehin kennt. */
export function useSectionSources(sections: SettingsSection[], place: Place): FetchedSources & { hadServerAi: boolean } {
  const [sources, setSources] = useState(nothing)
  useEffect(() => {
    let left = false
    void loadSources(sections, place, (name, value) => {
      if (left) return
      if (name === 'serverAi') hadServerAi = !!value
      setSources((current) => ({ ...current, [name]: value }))
    })
    return () => {
      left = true
    }
  }, [])
  return { ...sources, hadServerAi }
}
