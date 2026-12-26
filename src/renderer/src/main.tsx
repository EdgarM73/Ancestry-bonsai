import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import './styles.css'
import { registerSW } from 'virtual:pwa-register'
import { installMobileStore } from './mobile-store'
import { isDesktopApp } from './runtime'

const desktop = isDesktopApp(navigator.userAgent)
if (!desktop) {
  installMobileStore()
  registerSW({
    immediate: true
  })
}

// Ohne Schnittstelle zur Datenbank nichts annehmen, was dann an anderer Stelle gespeichert würde.
const databaseMissing = desktop && typeof window.api === 'undefined'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {databaseMissing ? (
      <main>
        <h1>Ancestry Bonsai</h1>
        <p role="alert" className="field-error">
          Die Verbindung zur Datenbank konnte nicht hergestellt werden. Ihre Daten wurden nicht verändert.
          Bitte starten Sie die Anwendung neu. Bleibt der Fehler bestehen, installieren Sie sie erneut.
        </p>
      </main>
    ) : <App />}
  </React.StrictMode>
)
