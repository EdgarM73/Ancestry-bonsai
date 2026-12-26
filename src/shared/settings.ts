import type { AppSettings } from './types'

export const pageSizes = [10, 25, 50, 100]

export const defaultSettings: AppSettings = {
  treeMode: 'all', pageSize: 25, hidePrivate: false, exportVersion: '7.0', exportPrivatePeople: 'exclude',
  logLevel: 'all'
}

/** Ersetzt fehlende und unbekannte Werte, etwa aus einer anderen Programmversion, durch die Vorgabe. */
export function normalizeSettings(input: unknown): AppSettings {
  const given = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const oneOf = <T,>(name: keyof AppSettings, allowed: readonly T[]): T =>
    allowed.includes(given[name] as T) ? given[name] as T : defaultSettings[name] as T
  return {
    treeMode: oneOf('treeMode', ['all', 'near', 'ancestors', 'descendants'] as const),
    pageSize: oneOf('pageSize', pageSizes),
    hidePrivate: oneOf('hidePrivate', [true, false]),
    exportVersion: oneOf('exportVersion', ['7.0', '5.5.1'] as const),
    exportPrivatePeople: oneOf('exportPrivatePeople', ['exclude', 'replace', 'include'] as const),
    logLevel: oneOf('logLevel', ['all', 'errors', 'off'] as const)
  }
}

export function parseSettings(text: string | null | undefined): AppSettings {
  try {
    return normalizeSettings(JSON.parse(text ?? 'null'))
  } catch {
    return defaultSettings
  }
}
