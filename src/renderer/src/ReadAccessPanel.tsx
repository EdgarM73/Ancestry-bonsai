import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { anniversaryKinds, defaultKinds, type AnniversaryKind } from '../../shared/anniversaries'
import { errorMessage } from '../../shared/error-message'
import type { ReadAccess, ReadAccessInput, ReadAccessUse } from '../../shared/types'
import { createReader, listReaders, removeReader } from './server-api'

const formatDay = (time: string): string => new Date(time).toLocaleDateString('de-DE', { dateStyle: 'medium' })

const kindLabels: Record<AnniversaryKind, string> = {
  geburtstag: 'Geburtstage lebender Personen', todestag: 'Todestage', hochzeitstag: 'Hochzeitstage',
  gedenktag: 'Gedenktage: Geburts- und Hochzeitstage Verstorbener', weitere: 'Weitere Tage, etwa Taufe, Konfirmation und Verlobung'
}

export const newReader: ReadAccessInput = { name: '', use: 'programm', kinds: defaultKinds, includePrivate: false, hideAge: false }

interface CreatedReader {
  id: string
  name: string
  use: ReadAccessUse
  url: string
  /** Fehlt beim Kalender; dort steckt er in der Adresse. */
  key?: string
}

function describe({ name, use, account, createdAt, usedAt, dormant }: ReadAccess): string {
  return `${name} (${use === 'kalender' ? 'Kalender' : 'Programm'}), angelegt von ${account} am ${formatDay(createdAt)}, `
    + (usedAt ? `zuletzt benutzt am ${formatDay(`${usedAt}T12:00:00`)}` : 'noch nicht benutzt')
    + (dormant ? '; ruht, bis sich dieses Konto mit der Rolle „Verwalten“ neu anmeldet' : '')
}

interface ReadAccessViewProps {
  entries: ReadAccess[]
  form: ReadAccessInput
  created: CreatedReader | null
  busy: boolean
  onForm: (form: ReadAccessInput) => void
  onCreate: () => void
  onCopy: (text: string, done: string) => void
  onDone: () => void
  onRemove: (entry: ReadAccess) => void
}

/** Eigene Komponente, damit sich die Seite ohne Abfragen darstellen und prüfen lässt. */
export function ReadAccessView({ entries, form, created, busy, onForm, onCreate, onCopy, onDone, onRemove }: ReadAccessViewProps) {
  const change = (changes: Partial<ReadAccessInput>): void => onForm({ ...form, ...changes })
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onCreate()
  }

  return (
    <>
      <p>Programme wie Home Assistant oder der Kalender im Handy können damit die nächsten Geburtstage, Todestage und
        Hochzeitstage lesen. Ändern können sie nichts.</p>
      <p className="hint">Es zählen nur Angaben mit genauem Tag. Fehlt bei einer verstorbenen Person der Tod, gilt sie bis 110 Jahre
        nach der Geburt als lebend.</p>
      <form className="form-grid" onSubmit={submit}>
        <label>
          Name des Zugangs
          <input value={form.name} maxLength={60} placeholder="z. B. Home Assistant" onChange={(event) => change({ name: event.target.value })} />
        </label>
        <label>
          Verwendung
          <select value={form.use} onChange={(event) => change({ use: event.target.value as ReadAccessUse })}>
            <option value="programm">Programm (JSON)</option>
            <option value="kalender">Kalender zum Abonnieren</option>
          </select>
        </label>
        <fieldset className="wide-label detail-list">
          <legend>Jahrestage</legend>
          {anniversaryKinds.map((kind) => (
            <label key={kind} className="checkbox-label">
              <input type="checkbox" checked={form.kinds.includes(kind)} onChange={(event) => change({
                kinds: event.target.checked ? [...form.kinds, kind] : form.kinds.filter((entry) => entry !== kind)
              })} /> {kindLabels[kind]}
            </label>
          ))}
        </fieldset>
        <label className="checkbox-label">
          <input type="checkbox" checked={form.includePrivate} aria-describedby="reader-private-hint"
            onChange={(event) => change({ includePrivate: event.target.checked })} /> Auch private Personen
        </label>
        <p id="reader-private-hint" className="hint wide-label">Das Programm bekommt dann Namen und Jahrestage privater Personen, aber
          keine Orte, Notizen oder Bilder. Ohne dieses Kästchen fehlen lebende Personen, die Sie als privat gekennzeichnet haben.</p>
        <label className="checkbox-label">
          <input type="checkbox" checked={form.hideAge} onChange={(event) => change({ hideAge: event.target.checked })} /> Ohne Alter und Jahr
        </label>
        {form.use === 'kalender' && <p className="hint wide-label">Wer die Adresse kennt, sieht die Termine. Geben Sie sie nur
          Personen und Programmen, die das dürfen.</p>}
        <div className="person-actions">
          <button type="submit" disabled={busy || created !== null || !form.name.trim() || form.kinds.length === 0}>Zugang anlegen</button>
        </div>
      </form>
      {created && (
        <>
          <h3>Zugang für {created.name}</h3>
          <div className="form-grid">
            <label>
              {created.use === 'kalender' ? 'Adresse des Kalenders' : 'Adresse'}
              <input readOnly value={created.url} onFocus={(event) => event.target.select()} />
            </label>
            {created.key !== undefined && (
              <label>
                Schlüssel
                <input readOnly value={created.key} onFocus={(event) => event.target.select()} />
              </label>
            )}
          </div>
          <p className="hint">Nur jetzt zu sehen. {created.use === 'kalender'
            ? 'Abonnieren Sie diese Adresse im Kalenderprogramm. Behandeln Sie sie wie ein Kennwort.'
            : 'Das Programm sendet den Schlüssel im Kopf „Authorization“ hinter dem Wort „Bearer“. Behandeln Sie ihn wie ein Kennwort.'} Nach „Fertig“ können Sie
            einen weiteren Zugang anlegen.</p>
          <div className="person-actions">
            {created.key !== undefined && (
              <button type="button" disabled={busy} onClick={() => onCopy(created.key!, 'Schlüssel kopiert')}>Schlüssel kopieren</button>
            )}
            <button type="button" disabled={busy} onClick={() => onCopy(created.url, 'Adresse kopiert')}>Adresse kopieren</button>
            <button type="button" onClick={onDone}>Fertig</button>
          </div>
        </>
      )}
      {entries.length > 0 && (
        <>
          <h3 id="reader-list">Zugänge</h3>
          <ul className="sync-devices" aria-labelledby="reader-list">
            {entries.map((entry) => (
              <li key={entry.id}>
                <span>{describe(entry)}{entry.hidden ? `. In den nächsten zwölf Monaten ${entry.hidden === 1
                  ? 'fehlt 1 Jahrestag' : `fehlen ${entry.hidden} Jahrestage`} privater Personen.` : ''}</span>
                <button type="button" disabled={busy} aria-label={`Zugang ${entry.name} entfernen`}
                  onClick={() => onRemove(entry)}>Entfernen</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/** Zugänge für Programme, die Jahrestage lesen; nur bei der Docker-Version und nur für „Verwalten“. */
export function ReadAccessPanel() {
  const [entries, setEntries] = useState<ReadAccess[]>([])
  const [form, setForm] = useState(newReader)
  const [created, setCreated] = useState<CreatedReader | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
      setEntries(await listReaders())
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(async () => {}), [])

  const create = (): Promise<void> => run(async () => {
    setCreated({ name: form.name.trim(), use: form.use, ...await createReader(form) })
    setForm(newReader)
    setMessage(`Zugang angelegt. ${form.use === 'kalender' ? 'Die Adresse' : 'Der Schlüssel'} ist nur jetzt zu sehen.`)
  })

  const copy = (text: string, done: string): Promise<void> => run(async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      throw new Error('Kopieren ist hier nicht möglich. Bitte den Text markieren und von Hand kopieren.')
    }
    setMessage(done)
  })

  const remove = (entry: ReadAccess): Promise<void> => run(async () => {
    if (!window.confirm(`Den Zugang „${entry.name}“ entfernen? Das Programm bekommt sofort keine Jahrestage mehr. `
      + 'Was es schon gelesen hat, bleibt dort.')) return
    await removeReader(entry.id)
    // Beim Ersetzen eines alten Zugangs bleibt der neue Schlüssel stehen.
    setCreated((shown) => shown?.id === entry.id ? null : shown)
    setMessage('Zugang entfernt')
  })

  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      <ReadAccessView entries={entries} form={form} created={created} busy={busy} onForm={setForm} onCreate={create} onCopy={copy}
        onDone={() => setCreated(null)} onRemove={remove} />
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
