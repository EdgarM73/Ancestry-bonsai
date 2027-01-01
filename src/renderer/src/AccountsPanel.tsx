import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { ListedAccount } from '../../shared/account'
import { errorMessage } from '../../shared/error-message'
import { invitationDays, type Invitation, type InvitedRole } from '../../shared/invitation'
import { roleNames } from '../../shared/roles'
import { QrCode } from './QrCode'
import { createInvitation, listAccounts, removeInvited, renewInvitation, signOutAccount } from './server-api'
import type { SettingsSection } from './settings-sections'

const formatDay = (time: string): string =>
  new Date(time).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function describeAccount(account: ListedAccount): string {
  const { name, own, origin, role, signedInAt, usedAt, openUntil, devices, aiConnections, readers } = account
  const invited = origin === 'invited'
  return [
    own ? `${name} (Sie)` : name,
    invited ? 'Einladung' : 'Anmeldedienst',
    role ? roleNames[role] : 'Rolle erst nach der nächsten Anmeldung bekannt',
    signedInAt && `angemeldet am ${formatDay(signedInAt)}`,
    usedAt && `zuletzt benutzt am ${formatDay(`${usedAt}T12:00:00`)}`,
    openUntil ? `offene Einladung bis ${formatDay(openUntil)}` : invited && !usedAt && 'Einladung nicht angenommen',
    devices.length > 0 && `Geräte: ${devices.length}`,
    aiConnections > 0 && `KI-Verbindungen: ${aiConnections}`,
    readers > 0 && `Lesezugänge: ${readers}`
  ].filter(Boolean).join(', ')
}

/** Was Abmelden bedeutet, hängt davon ab, wie man wieder hineinkommt. */
export function signOutQuestion({ name, own, origin, readers }: ListedAccount): string {
  const effect = own
    ? 'Sich überall sonst abmelden? Dieser Browser bleibt angemeldet. Andere Anmeldungen und KI-Verbindungen enden, offene '
      + 'QR-Codes für Geräte gelten nicht mehr.'
    : origin === 'invited'
      ? `„${name}“ überall abmelden? Anmeldungen und KI-Verbindungen enden, auch eine offene Einladung gilt nicht mehr. Um wieder `
        + 'hineinzukommen, braucht es eine neue Einladung.'
      : `„${name}“ überall abmelden? Anmeldungen im Browser und KI-Verbindungen enden, offene QR-Codes für Geräte gelten nicht `
        + 'mehr. Wer beim Anmeldedienst noch berechtigt ist, kann sich sofort neu anmelden; gesperrt wird dort.'
  return readers > 0 ? `${effect} Lesezugänge für Programme bleiben bestehen.` : effect
}

export const devicesQuestion = (devices: string[]): string =>
  `Auch die Geräte trennen? ${devices.map((name) => `„${name}“`).join(', ')}. Sie erreichen den Abgleich auf diesem Server dann `
  + 'nicht mehr; der Stammbaum darauf bleibt dort. „Abbrechen“ lässt sie verbunden, abgemeldet wird trotzdem.'

interface AccountListProps {
  accounts: ListedAccount[]
  busy: boolean
  onSignOut: (account: ListedAccount) => void
  onRenew: (account: ListedAccount) => void
  onRemove: (account: ListedAccount) => void
}

/** Eigene Komponente, damit sich die Zeilen ohne Abfragen darstellen und prüfen lassen. */
export function AccountList({ accounts, busy, onSignOut, onRenew, onRemove }: AccountListProps) {
  return (
    <ul className="sync-devices" aria-labelledby="account-list">
      {accounts.map((account) => (
        <li key={account.id}>
          <span>{describeAccount(account)}</span>
          <span className="person-actions">
            <button type="button" disabled={busy} aria-label={`${account.name} überall abmelden`}
              onClick={() => onSignOut(account)}>Überall abmelden</button>
            {account.origin === 'invited' && (
              <>
                <button type="button" disabled={busy} aria-label={`Neue Einladung für ${account.name}`}
                  onClick={() => onRenew(account)}>Neue Einladung</button>
                <button type="button" disabled={busy} aria-label={`Zugang von ${account.name} entfernen`}
                  onClick={() => onRemove(account)}>Entfernen</button>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Alle Konten auf dem Server und die Einladungen für Verwandte ohne Konto; nur bei der Docker-Version. */
export function AccountsPanel({ onOpenSection }: { onOpenSection: (section: SettingsSection) => void }) {
  const [accounts, setAccounts] = useState<ListedAccount[]>([])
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
      setAccounts(await listAccounts())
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

  const signOut = (account: ListedAccount): Promise<void> => run(async () => {
    if (!window.confirm(signOutQuestion(account))) return
    const devices = account.devices.length > 0 && window.confirm(devicesQuestion(account.devices))
    await signOutAccount(account.id, devices)
    setCreated(null)
    setMessage(devices ? 'Überall abgemeldet, Geräte getrennt' : 'Überall abgemeldet')
  })

  const remove = (account: ListedAccount): Promise<void> => run(async () => {
    if (!window.confirm(`Den Zugang von „${account.name}“ entfernen? Die Person ist dann auf allen Geräten abgemeldet. `
      + 'Was sie geändert hat, bleibt.')) return
    await removeInvited(account.id)
    setCreated(null)
    setMessage('Zugang entfernt')
  })

  const link = (section: SettingsSection, text: string) =>
    <button type="button" className="link-button in-text" onClick={() => onOpenSection(section)}>{text}</button>

  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      <h3>Verwandte und Bekannte einladen</h3>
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
          <h3 id="account-list">Alle Konten</h3>
          <AccountList accounts={accounts} busy={busy} onSignOut={(account) => void signOut(account)}
            onRenew={(account) => void run(async () => setCreated(await renewInvitation(account.id)))}
            onRemove={(account) => void remove(account)} />
          <p className="hint">Für ein neues oder weiteres Gerät einer eingeladenen Person erstellen Sie eine neue Einladung; das
            Konto bleibt dasselbe. Ist ein Gerät verloren, melden Sie das Konto überall ab und laden neu ein.</p>
          <p className="hint">Lesezugänge bleiben beim Abmelden bestehen; entfernt werden sie unter{' '}
            {link('reader', 'Lesezugänge für Programme')}. Besucher mit dem gemeinsamen Passwort haben kein Konto, siehe{' '}
            {link('guest', 'Lesezugang mit Passwort')}.</p>
        </>
      )}
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
