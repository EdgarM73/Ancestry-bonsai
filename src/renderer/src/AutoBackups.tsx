import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { backupReason, type StoredBackup } from './auto-backup'
import type { Phone } from './phone'

interface AutoBackupsProps {
  phone: Phone
  onStatus: (status: string) => void
  onRestored: () => Promise<void>
}

const formatTime = (time: number): string =>
  new Date(time).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })

/** Die Sicherungen, die die Android-App selbst anlegt. */
export function AutoBackups({ phone, onStatus, onRestored }: AutoBackupsProps) {
  const [backups, setBackups] = useState<StoredBackup[] | null>(null)

  const load = (): Promise<void> => phone.autoBackup.list().then(setBackups).catch((error) => onStatus(errorMessage(error)))
  useEffect(() => void load(), [])

  async function restore(backup: StoredBackup) {
    if (!window.confirm(`Den ganzen Stammbaum durch die Sicherung vom ${formatTime(backup.savedAt)} ersetzen?`)) return
    try {
      const { people } = await phone.restore(backup)
      await onRestored()
      onStatus(`Sicherung wiederhergestellt: ${people} Personen`)
    } catch (error) {
      onStatus(`Wiederherstellung fehlgeschlagen: ${errorMessage(error)}`)
    }
    await load()
  }

  return (
    <section className="backup-panel" aria-labelledby="auto-backup-title">
      <h2 id="auto-backup-title">Automatische Sicherungen</h2>
      <p>Die App sichert geänderte Angaben beim Öffnen und beim Verlassen selbst und behält die letzten sieben Tage, an denen
        sich etwas geändert hat. Vor dem Wiederherstellen und im Geräteabgleich hält sie auch den bisherigen Stand fest.{' '}
        <strong>Diese Sicherungen liegen in der App und verschwinden mit ihr.</strong> Erstellen Sie deshalb zusätzlich oben
        eine Sicherung an einem anderen Ort.</p>
      {backups?.length === 0 && <p>Noch keine vorhanden.</p>}
      {backups && backups.length > 0 && (
        <ul className="auto-backups">
          {backups.map((backup) => (
            <li key={backup.name}>
              <span>{[formatTime(backup.savedAt), backupReason(backup.name)].filter(Boolean).join(', ')}</span>
              <button type="button" onClick={() => restore(backup)}>Wiederherstellen</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
