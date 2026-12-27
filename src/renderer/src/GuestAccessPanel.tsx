import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage } from '../../shared/error-message'
import { minPasswordLength } from '../../shared/guest-access'
import type { GuestAccessStatus } from '../../shared/types'
import { getGuestAccess, removeGuestAccess, setGuestPassword } from './server-api'

interface GuestAccessPanelProps {
  /** Nicht private Personen ohne erfassten Tod: Von ihnen könnte jemand noch leben. */
  livingCount: number
  onShowLiving: () => void
}

/** Lesezugang mit gemeinsamem Passwort; nur bei der Docker-Version. */
export function GuestAccessPanel({ livingCount, onShowLiving }: GuestAccessPanelProps) {
  const [status, setStatus] = useState<GuestAccessStatus | null>(null)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<GuestAccessStatus>, done?: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      setStatus(await action())
      if (done) setMessage(done)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(getGuestAccess), [])

  const save = (event: FormEvent): void => {
    event.preventDefault()
    void run(async () => {
      const next = await setGuestPassword(password)
      setPassword('')
      return next
    }, 'Passwort gespeichert. Alle bisherigen Besucher sind abgemeldet.')
  }

  const remove = (): void => {
    if (!window.confirm('Den Lesezugang ausschalten? Alle Besucher sind dann sofort abgemeldet.')) return
    void run(removeGuestAccess, 'Lesezugang ausgeschaltet')
  }

  return (
    <section className="card" aria-labelledby="guest-title">
      <h3 id="guest-title">Lesezugang mit Passwort</h3>
      <p>Wer das Passwort kennt, kann den Stammbaum ohne eigenes Konto ansehen, aber nichts ändern oder herunterladen.
        Private Personen und alles, was zu ihnen gehört, sind nicht enthalten.</p>
      <p className="hint">Verborgen ist nur, wer als privat gekennzeichnet ist. Namen in Notizen anderer Personen und auf
        Bildern erkennt die App nicht.</p>
      {livingCount > 0 && (
        <p>Sichtbar und ohne erfassten Tod: {livingCount} Personen. Wer davon noch lebt, sollte als privat
          gekennzeichnet sein.{' '}
          <button type="button" className="link-button" onClick={onShowLiving}>Diese Personen anzeigen</button></p>
      )}
      {status?.enabled && (
        <p>Eingeschaltet, Passwort vom {new Date(status.changedAt!).toLocaleDateString('de-DE', { dateStyle: 'medium' })}.
          Adresse: <span className="path">{status.url}</span>. Zum Ausprobieren öffnen Sie sie in einem
          privaten Fenster.</p>
      )}
      {status && (
        <form className="form-grid" onSubmit={save}>
          <label>
            {status.enabled ? 'Neues Passwort' : 'Passwort festlegen'}
            <input type="text" value={password} autoComplete="off" spellCheck={false} maxLength={200}
              onChange={(event) => setPassword(event.target.value)} />
          </label>
          <div className="person-actions">
            <button type="submit" disabled={busy || password.trim().length < minPasswordLength}>
              {status.enabled ? 'Passwort ändern' : 'Einschalten'}</button>
            {status.enabled && <button type="button" disabled={busy} onClick={remove}>Ausschalten</button>}
          </div>
        </form>
      )}
      <p className="hint">Mindestens {minPasswordLength} Zeichen, am besten mehrere Wörter. Notieren Sie es: Die App zeigt es
        später nicht mehr an.</p>
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
