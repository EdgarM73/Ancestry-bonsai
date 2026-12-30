import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage } from '../../shared/error-message'
import { pairingMinutes } from '../../shared/sync-place'
import type { DeviceAccess } from '../../shared/types'
import { QrCode } from './QrCode'
import { createAccess, createPairing, listAccess, removeAccess } from './server-api'

const formatDay = (time: string): string => new Date(time).toLocaleDateString('de-DE', { dateStyle: 'medium' })

/** Zugänge anderer Geräte zum Abgleich-Ordner des Servers; nur bei der Docker-Version. */
export function DeviceAccessPanel({ onOpenInvitations }: { onOpenInvitations: () => void }) {
  const [entries, setEntries] = useState<DeviceAccess[]>([])
  const [name, setName] = useState('')
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null)
  const [pairing, setPairing] = useState<{ name: string; link: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setEntries(await listAccess())
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(async () => {}), [])

  const createQr = (event: FormEvent): void => {
    event.preventDefault()
    void run(async () => {
      setCreated(null)
      setPairing({ name: name.trim(), link: await createPairing(name) })
      setName('')
    })
  }

  const createCode = (): Promise<void> => run(async () => {
    setPairing(null)
    setCreated({ name: name.trim(), code: await createAccess(name) })
    setName('')
  })

  /** Der Zugang erscheint in der Liste, sobald das Handy den Code eingelöst hat. */
  const finish = (): Promise<void> => run(async () => setPairing(null))

  const copy = (code: string): Promise<void> => run(async () => {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      throw new Error('Kopieren ist hier nicht möglich. Bitte den Code markieren und von Hand kopieren.')
    }
    setMessage('Verbindungscode kopiert')
  })

  const remove = (entry: DeviceAccess): Promise<void> => run(async () => {
    if (!window.confirm(`Den Zugang „${entry.name}“ widerrufen? Das Gerät erreicht den Abgleich auf diesem Server dann nicht `
      + 'mehr. Der Stammbaum, der schon auf dem Gerät liegt, bleibt dort.')) return
    await removeAccess(entry.id)
    setCreated(null)
    setMessage('Zugang widerrufen')
  })

  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      <p>Ihre eigenen Geräte gleichen über die Adresse dieses Servers ab, ohne gemeinsamen Ordner. Die Android-App liest dafür
        einen QR-Code. In eine Desktop-App ab Version 2.1 fügen Sie einen Verbindungscode unter <strong>Einstellungen →
        Geräteabgleich</strong> ein.</p>
      <p className="hint">Ein verbundenes Gerät hat den ganzen Stammbaum mit allen privaten Personen und darf alles ändern.
        Verwandte und Bekannte laden Sie unter{' '}
        <button type="button" className="link-button in-text" onClick={onOpenInvitations}>Verwandte und Bekannte einladen</button> ein.</p>
      <form className="form-grid" onSubmit={createQr}>
        <label>
          Name des Geräts
          <input value={name} maxLength={60} placeholder="z. B. Laptop oder Handy" onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="person-actions">
          <button type="submit" disabled={busy || !name.trim()}>QR-Code anlegen</button>
          <button type="button" disabled={busy || !name.trim()} onClick={createCode}>Verbindungscode anlegen</button>
        </div>
      </form>
      {pairing && (
        <>
          <h3>QR-Code für {pairing.name}</h3>
          <QrCode text={pairing.link} label={`QR-Code zum Verbinden von ${pairing.name}`} />
          <p>Öffnen Sie in der Android-App <strong>Menü → Einstellungen → Geräteabgleich</strong> und tippen Sie auf{' '}
            <strong>QR-Code scannen</strong>. Die App übernimmt den Stammbaum und Ihre Einstellungen von hier.</p>
          <p className="hint">Der Code gilt {pairingMinutes} Minuten und nur einmal. Er ersetzt auch das Kennwort des Abgleichs:
            Zeigen Sie ihn niemandem und verschicken Sie ihn nicht.</p>
          <div className="person-actions"><button type="button" disabled={busy} onClick={finish}>Fertig</button></div>
        </>
      )}
      {created && (
        <>
          <div className="form-grid">
            <label>
              Verbindungscode für {created.name}
              <input readOnly value={created.code} onFocus={(event) => event.target.select()} />
            </label>
          </div>
          <p className="hint">Er ist nur jetzt zu sehen. Behandeln Sie ihn wie ein Kennwort: Er öffnet den Abgleich-Ordner,
            dessen Dateien zusätzlich mit dem Kennwort des Abgleichs verschlüsselt sind.</p>
          <div className="person-actions">
            <button type="button" disabled={busy} onClick={() => copy(created.code)}>Kopieren</button>
            <button type="button" onClick={() => setCreated(null)}>Fertig</button>
          </div>
        </>
      )}
      {entries.length > 0 && (
        <>
          <h3 id="access-list">Zugänge</h3>
          <ul className="sync-devices" aria-labelledby="access-list">
            {entries.map((entry) => (
              <li key={entry.id}>
                <span>{entry.name}, angelegt von {entry.account} am {formatDay(entry.createdAt)}, {entry.usedAt
                  ? `zuletzt benutzt am ${formatDay(`${entry.usedAt}T12:00:00`)}` : 'noch nicht benutzt'}</span>
                <button type="button" disabled={busy} aria-label={`Zugang ${entry.name} widerrufen`}
                  onClick={() => remove(entry)}>Widerrufen</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
