import type { WebContents } from 'electron'

/** Beim Entwicklungsserver zählt die Herkunft, bei der gebauten Anwendung genau diese eine Datei. */
export function isAppUrl(target: string, appUrl: string): boolean {
  if (!URL.canParse(target)) return false
  const [candidate, own] = [new URL(target), new URL(appUrl)]
  if (candidate.protocol !== own.protocol || candidate.host !== own.host) return false
  return own.protocol !== 'file:' || candidate.pathname === own.pathname
}

/**
 * Das Fenster hat über die Preload-Schnittstelle Zugriff auf alle Daten. Es darf deshalb nur die
 * Anwendung selbst zeigen, auch wenn jemand eine Datei oder einen Link hineinzieht.
 */
export function protectWindow(contents: WebContents, appUrl: string): void {
  contents.on('will-navigate', (event) => {
    if (!isAppUrl(event.url, appUrl)) event.preventDefault()
  })
  contents.on('will-redirect', (event) => {
    if (!isAppUrl(event.url, appUrl)) event.preventDefault()
  })
  contents.on('will-attach-webview', (event) => event.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  contents.session.setPermissionCheckHandler(() => false)
}
