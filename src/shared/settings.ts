import type { AppSettings } from './types'

export const pageSizes = [10, 25, 50, 100]

export const defaultSettings: AppSettings = {
  treeMode: 'all', pageSize: 25, hidePrivate: false, exportVersion: '7.0', exportPrivatePeople: 'exclude',
  logLevel: 'all', checkedHints: []
}

const [maxCheckedHints, maxHintLength] = [2000, 200]

/** Bei zu vielen entfallen die ältesten. */
const readCheckedHints = (value: unknown): string[] => Array.isArray(value)
  ? [...new Set(value.filter((key): key is string => typeof key === 'string' && key.length <= maxHintLength))].slice(-maxCheckedHints)
  : []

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
    logLevel: oneOf('logLevel', ['all', 'errors', 'off'] as const),
    checkedHints: readCheckedHints(given['checkedHints'])
  }
}

/** Überträgt nur, was sich hier geändert hat; ein anderes Fenster kann inzwischen etwas anderes gespeichert haben. */
export function applyChanges(stored: AppSettings, before: AppSettings, after: AppSettings): AppSettings {
  const changed = Object.entries(after).filter(([name, value]) => value !== before[name as keyof AppSettings])
  const checkedHints = [
    ...stored.checkedHints.filter((key) => !before.checkedHints.includes(key) || after.checkedHints.includes(key)),
    ...after.checkedHints.filter((key) => !before.checkedHints.includes(key))
  ]
  return normalizeSettings({ ...stored, ...Object.fromEntries(changed), checkedHints })
}

export function parseSettings(text: string | null | undefined): AppSettings {
  try {
    return normalizeSettings(JSON.parse(text ?? 'null'))
  } catch {
    return defaultSettings
  }
}
