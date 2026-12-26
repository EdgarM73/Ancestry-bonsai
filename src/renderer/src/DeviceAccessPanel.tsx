import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { DeviceAccess } from '../../shared/types'
import { createAccess, listAccess, removeAccess } from './server-api'

const formatDay = (time: string): string => new Date(time).toLocaleDateString('de-DE', { dateStyle: 'medium' })

/** Zugänge der Desktop-Apps zum Abgleich-Ordner des Servers; nur bei der Docker-Version. */
export function DeviceAccessPanel() {
  const [entries, setEntries] = useState<DeviceAccess[]>([])
  const [name, setName] = useState('')
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null)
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

  const create = (event: FormEvent): void => {
    event.preventDefault()
    void run(async () => {
      setCreated({ name: name.trim(), code: await createAccess(name) })
      setName('')
    })
  }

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
    <section className="card sync-panel" aria-labelledby="access-title">
      <h3 id="access-title">Desktop-Apps verbinden</h3>
      <p>Eine Desktop-App ab Version 2.1 gleicht über die Adresse dieses Servers ab, ohne gemeinsamen Ordner. Legen Sie
        dafür je Gerät einen Verbindungscode an und fügen Sie ihn dort unter <strong>Einstellungen →
        Geräteabgleich</strong> ein.</p>
      <form className="form-grid" onSubmit={create}>
        <label>
          Name des Geräts
          <input value={name} maxLength={60} placeholder="z. B. Laptop" onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="person-actions">
          <button type="submit" disabled={busy || !name.trim()}>Verbindungscode anlegen</button>
        </div>
      </form>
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
          <h4 id="access-list">Zugänge</h4>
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
