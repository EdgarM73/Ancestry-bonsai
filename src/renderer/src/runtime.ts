/** Die Desktop-Anwendung läuft in Electron, auch wenn deren Schnittstelle nicht geladen wurde. */
export function isDesktopApp(userAgent: string): boolean {
  return /\bElectron\//.test(userAgent)
}

/** Wo die Oberfläche läuft: in der Desktop-App, auf dem Server mit Docker oder allein im Browser. */
export type Place = 'desktop' | 'server' | 'browser'

/** „marked“ steht in der Seite, die der Server ausliefert. */
export function findPlace(userAgent: string, marked: string | undefined): Place {
  if (marked === 'server') return 'server'
  return isDesktopApp(userAgent) ? 'desktop' : 'browser'
}

export const place = findPlace(
  navigator.userAgent, typeof document === 'undefined' ? undefined : document.documentElement.dataset['place'])
