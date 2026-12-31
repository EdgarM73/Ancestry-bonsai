import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { BackupReport, RestoreReport } from '../../shared/types'
import { AutoBackups } from './AutoBackups'
import type { Place } from './runtime'

interface BackupPanelProps {
  place: Place
  /** Ohne Medien gibt es nichts mitzusichern. */
  mediaCount: number
  /** Nur in der Android-App: neue Fotos, die der Server noch nicht hat. */
  waitingPhotos?: number
  onStatus: (status: string) => void
  /** Lädt den Bestand nach einer Wiederherstellung neu. */
  onRestored: () => Promise<void>
}

const maxMissing = 20
const countPictures = (count: number): string => count === 1 ? '1 Bild' : `${count} Bilder`

export function BackupResult({ report: { people, createdAt, pictures } }: { report: BackupReport }) {
  return (<>
    <p role="status">
      Gesichert: {people} Personen, erstellt {createdAt}
      {pictures && <><br />{pictures.saved === 1
        ? '1 Bild oder Dokument gesichert.' : `${pictures.saved} Bilder und Dokumente gesichert.`}</>}
    </p>
    {pictures?.problem && <p role="alert" className="field-error">{pictures.problem}</p>}
    {pictures !== undefined && pictures.missing.length > 0 && (
      <p className="hint">
        {pictures.missing.length} nicht gefunden: {pictures.missing.slice(0, maxMissing).join(', ')}
        {pictures.missing.length > maxMissing && ` und ${pictures.missing.length - maxMissing} weitere`}
      </p>
    )}
    {pictures?.leftOut !== undefined && pictures.leftOut > 0 && (
      <p className="hint">{pictures.leftOut} außerhalb des Medienordners, auf Ihren Wunsch nicht mitgesichert.</p>
    )}
  </>)
}

export function describeRestored({ people, pictures }: RestoreReport): string {
  const start = `Sicherung wiederhergestellt: ${people} Personen`
  if (!pictures) return start
  if (pictures === 'skipped') return `${start}, ohne Bilder`
  if (pictures === 'failed') return `${start}, aber die Bilder konnten nicht zurückgeholt werden`
  return start + (pictures.restored ? `, ${countPictures(pictures.restored)} zurückgeholt` : '')
    + (pictures.missing ? `, ${countPictures(pictures.missing)} ${pictures.missing === 1 ? 'fehlt' : 'fehlen'}` : '')
}

export function BackupPanel({ place, mediaCount, waitingPhotos = 0, onStatus, onRestored }: BackupPanelProps) {
  const [backupReport, setBackupReport] = useState<BackupReport | null>(null)
  const [withPictures, setWithPictures] = useState(true)
  const [busy, setBusy] = useState(false)
  const offersPictures = place === 'desktop' && mediaCount > 0

  async function createBackup() {
    setBusy(true)
    onStatus('Sicherung läuft …')
    try {
      const report = await window.api.createBackup(offersPictures && withPictures)
      setBackupReport(report)
      onStatus(report ? `Sicherung erstellt: ${report.fileName}` : 'Sicherung abgebrochen')
    } catch (error) {
      onStatus(`Sicherung fehlgeschlagen: ${errorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  async function restoreBackup() {
    // Im Browser fragt die App erst nach der Dateiauswahl; er öffnet diese nur direkt nach dem Klick.
    if (place === 'desktop' && !window.confirm('Bestehenden Datenbestand durch diese Sicherung ersetzen?')) return
    setBusy(true)
    onStatus('Wiederherstellung läuft …')
    try {
      const restored = await window.api.restoreBackup()
      if (!restored) {
        onStatus('Wiederherstellung abgebrochen')
        return
      }
      await onRestored()
      onStatus(describeRestored(restored))
    } catch (error) {
      onStatus(`Wiederherstellung fehlgeschlagen: ${errorMessage(error)}`)
    } finally {
      setBusy(false)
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
      <p>Eine Sicherung enthält die {place === 'server' ? '' : 'lokale '}SQLite-Datenbank und eine geprüfte Prüfsumme.{' '}
        {place !== 'desktop'
          ? 'Bilddateien sind nicht enthalten, nur die Verweise darauf. Sie lässt sich auch in der Desktop-App wiederherstellen und umgekehrt.'
          : 'Ist der Geräteabgleich eingerichtet, fragt die App nach dem Wiederherstellen, welcher Stand gelten soll.'}</p>
      {waitingPhotos > 0 && <p className="hint">{waitingPhotos === 1
        ? '1 neues Foto hat Ihr Server noch nicht. Es steht in keiner Sicherung.'
        : `${waitingPhotos} neue Fotos hat Ihr Server noch nicht. Sie stehen in keiner Sicherung.`}</p>}
      {offersPictures && (<>
        <label className="checkbox-label">
          <input type="checkbox" checked={withPictures} disabled={busy}
            onChange={(event) => setWithPictures(event.target.checked)} /> Bilder und Dokumente mitsichern
        </label>
        <p className="hint">Die Bilder kommen in den Ordner „Ancestry Bonsai Bilder“ neben der Sicherung. Bewahren Sie beides
          zusammen auf.</p>
      </>)}
      <div className="actions">
        <button type="button" disabled={busy} onClick={createBackup}>Sicherung erstellen</button>
        {phone && <button type="button" onClick={shareBackup}>Sicherung teilen</button>}
        <button type="button" className="primary" disabled={busy} onClick={restoreBackup}>Sicherung wiederherstellen</button>
      </div>
      {backupReport && <BackupResult report={backupReport} />}
    </section>
    {phone && <AutoBackups phone={phone} onStatus={onStatus} onRestored={onRestored} />}
  </>)
}
