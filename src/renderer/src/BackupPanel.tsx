import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { BackupReport } from '../../shared/types'
import { place } from './runtime'

interface BackupPanelProps {
  onStatus: (status: string) => void
  /** Lädt den Bestand nach einer Wiederherstellung neu. */
  onRestored: () => Promise<void>
}

export function BackupPanel({ onStatus, onRestored }: BackupPanelProps) {
  const [backupReport, setBackupReport] = useState<BackupReport | null>(null)

  async function createBackup() {
    try {
      const report = await window.api.createBackup()
      setBackupReport(report)
      onStatus(report ? `Sicherung erstellt: ${report.fileName}` : 'Sicherung abgebrochen')
    } catch (error) {
      onStatus(`Sicherung fehlgeschlagen: ${errorMessage(error)}`)
    }
  }

  async function restoreBackup() {
    // Auf dem Server fragt die App erst nach der Dateiauswahl; ein Browser öffnet diese nur direkt nach dem Klick.
    if (place !== 'server' && !window.confirm('Bestehenden Datenbestand durch diese Sicherung ersetzen?')) return
    try {
      const restored = await window.api.restoreBackup()
      if (!restored) {
        onStatus('Wiederherstellung abgebrochen')
        return
      }
      await onRestored()
      onStatus(`Sicherung wiederhergestellt: ${restored.people} Personen`)
    } catch (error) {
      onStatus(`Wiederherstellung fehlgeschlagen: ${errorMessage(error)}`)
    }
  }

  return (
    <section className="backup-panel" aria-labelledby="backup-title">
      <h2 id="backup-title">Sicherung und Wiederherstellung</h2>
      <p>Eine Sicherung enthält die {place === 'server' ? '' : 'lokale '}SQLite-Datenbank und eine geprüfte Prüfsumme.
        Bilddateien sind nicht enthalten, nur die Verweise darauf. {place === 'server'
          ? 'Sie lässt sich auch in der Desktop-App wiederherstellen und umgekehrt.'
          : 'Ist der Geräteabgleich eingerichtet, fragt die App nach dem Wiederherstellen, welcher Stand gelten soll.'}</p>
      <div className="actions">
        <button type="button" onClick={createBackup}>Sicherung erstellen</button>
        <button type="button" className="primary" onClick={restoreBackup}>Sicherung wiederherstellen</button>
      </div>
      {backupReport && (
        <p role="status">
          Gesichert: {backupReport.people} Personen, erstellt {backupReport.createdAt}
        </p>
      )}
    </section>
  )
}
