import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage } from '../../shared/error-message'
import { invitationDays, type Invitation, type InvitedAccount, type InvitedRole } from '../../shared/invitation'
import { roleNames } from '../../shared/roles'
import { QrCode } from './QrCode'
import { createInvitation, listInvited, removeInvited, renewInvitation } from './server-api'

const formatDay = (time: string): string => new Date(time).toLocaleDateString('de-DE', { dateStyle: 'medium' })

function describe({ name, role, usedAt, openUntil }: InvitedAccount): string {
  return [
    `${name}, ${roleNames[role]}`, usedAt && `zuletzt benutzt am ${formatDay(`${usedAt}T12:00:00`)}`,
    openUntil ? `offene Einladung bis ${formatDay(openUntil)}` : !usedAt && 'Einladung nicht angenommen'
  ].filter(Boolean).join(', ')
}

/** Konten für Verwandte und Bekannte per QR-Code; nur bei der Docker-Version. */
export function InvitationPanel() {
  const [accounts, setAccounts] = useState<InvitedAccount[]>([])
  const [name, setName] = useState('')
  const [role, setRole] = useState<InvitedRole>('viewer')
  const [created, setCreated] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setAccounts(await listInvited())
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(async () => {}), [])

  const invite = (event: FormEvent): void => {
    event.preventDefault()
    void run(async () => {
      setCreated(await createInvitation(name, role))
      setName('')
    })
  }

  const copy = (url: string): Promise<void> => run(async () => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      throw new Error('Kopieren ist hier nicht möglich. Bitte den Link markieren und von Hand kopieren.')
    }
    setMessage('Link kopiert')
  })

  const remove = (account: InvitedAccount): Promise<void> => run(async () => {
    if (!window.confirm(`Den Zugang von „${account.name}“ entfernen? Die Person ist dann auf allen Geräten abgemeldet. `
      + 'Was sie geändert hat, bleibt.')) return
    await removeInvited(account.id)
    setCreated(null)
    setMessage('Zugang entfernt')
  })

  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      <p>Wer den QR-Code mit der Kamera des Handys scannt oder den Link öffnet, bekommt ein eigenes Konto und sieht den
        Stammbaum im Browser. Eine App oder ein Passwort braucht es dafür nicht.</p>
      <form className="form-grid" onSubmit={invite}>
        <label>
          Name der Person
          <input value={name} maxLength={60} placeholder="z. B. Tante Rosie" onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Darf
          <select value={role} onChange={(event) => setRole(event.target.value as InvitedRole)}>
            <option value="viewer">Ansehen, ohne private Personen</option>
            <option value="editor">Bearbeiten, mit privaten Personen</option>
          </select>
        </label>
        <div className="person-actions">
          <button type="submit" disabled={busy || !name.trim()}>Einladung erstellen</button>
        </div>
      </form>
      {created && (
        <>
          <h3>Einladung für {created.name}</h3>
          <QrCode text={created.url} label={`QR-Code der Einladung für ${created.name}`} />
          <div className="form-grid">
            <label>
              Link zum Verschicken
              <input readOnly value={created.url} onFocus={(event) => event.target.select()} />
            </label>
          </div>
          <p className="hint">Nur jetzt zu sehen, {invitationDays} Tage gültig und nur einmal zu benutzen. Wer den Link zuerst
            öffnet und annimmt, hat den Zugang.</p>
          <div className="person-actions">
            <button type="button" disabled={busy} onClick={() => copy(created.url)}>Link kopieren</button>
            <button type="button" onClick={() => setCreated(null)}>Fertig</button>
          </div>
        </>
      )}
      {accounts.length > 0 && (
        <>
          <h3 id="invited-list">Eingeladene Personen</h3>
          <ul className="sync-devices" aria-labelledby="invited-list">
            {accounts.map((account) => (
              <li key={account.id}>
                <span>{describe(account)}</span>
                <span className="person-actions">
                  <button type="button" disabled={busy} aria-label={`Neue Einladung für ${account.name}`}
                    onClick={() => run(async () => setCreated(await renewInvitation(account.id)))}>Neue Einladung</button>
                  <button type="button" disabled={busy} aria-label={`Zugang von ${account.name} entfernen`}
                    onClick={() => remove(account)}>Entfernen</button>
                </span>
              </li>
            ))}
          </ul>
          <p className="hint">Für ein neues oder weiteres Gerät erstellen Sie eine neue Einladung; das Konto bleibt dasselbe.
            Ist ein Gerät verloren, entfernen Sie den Zugang und laden neu ein.</p>
        </>
      )}
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
