import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { BackupReport } from '../../shared/types'
import { AutoBackups } from './AutoBackups'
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
    // Im Browser fragt die App erst nach der Dateiauswahl; er öffnet diese nur direkt nach dem Klick.
    if (place === 'desktop' && !window.confirm('Bestehenden Datenbestand durch diese Sicherung ersetzen?')) return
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

  async function shareBackup() {
    try {
      await window.phone!.shareBackup()
    } catch (error) {
      onStatus(`Sicherung fehlgeschlagen: ${errorMessage(error)}`)
    }
  }

  const phone = typeof window === 'undefined' ? undefined : window.phone
  return (<>
    <section className="backup-panel" aria-labelledby="backup-title">
      <h2 id="backup-title">Sicherung und Wiederherstellung</h2>
      <p>Eine Sicherung enthält die {place === 'server' ? '' : 'lokale '}SQLite-Datenbank und eine geprüfte Prüfsumme.
        Bilddateien sind nicht enthalten, nur die Verweise darauf. {place !== 'desktop'
          ? 'Sie lässt sich auch in der Desktop-App wiederherstellen und umgekehrt.'
          : 'Ist der Geräteabgleich eingerichtet, fragt die App nach dem Wiederherstellen, welcher Stand gelten soll.'}</p>
      <div className="actions">
        <button type="button" onClick={createBackup}>Sicherung erstellen</button>
        {phone && <button type="button" onClick={shareBackup}>Sicherung teilen</button>}
        <button type="button" className="primary" onClick={restoreBackup}>Sicherung wiederherstellen</button>
      </div>
      {backupReport && (
        <p role="status">
          Gesichert: {backupReport.people} Personen, erstellt {backupReport.createdAt}
        </p>
      )}
    </section>
    {phone && <AutoBackups phone={phone} onStatus={onStatus} onRestored={onRestored} />}
  </>)
}
