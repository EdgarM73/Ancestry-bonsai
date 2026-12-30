import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { AiConnection, ServerAiStatus } from '../../shared/types'
import { disableServerAi, enableServerAi, getServerAi, removeAiConnection } from './server-api'

const formatDay = (time: string): string => new Date(time).toLocaleDateString('de-DE', { dateStyle: 'medium' })

interface ServerAiViewProps {
  status: ServerAiStatus
  isManager: boolean
  busy: boolean
  onEnable: () => void
  onDisable: () => void
  onRemove: (connection: AiConnection) => void
  onCopy: () => void
}

export function ServerAiView({ status, isManager, busy, onEnable, onDisable, onRemove, onCopy }: ServerAiViewProps) {
  const { enabled, url, connections } = status
  return (
    <>
      <p>KI-Programme wie Claude im Web, auf dem Handy oder Claude Code können damit in diesem Stammbaum Personen suchen und
        lesen. Ändern können sie nichts.</p>
      <p className="hint">Private Personen bekommt die KI nicht zu sehen. Alle anderen Angaben kann sie lesen. Nutzt das
        Programm ein Modell im Internet, gehen sie an dessen Anbieter. Namen in Notizen anderer Personen erkennt die App
        nicht.</p>
      {enabled ? (
        <>
          <div className="form-grid">
            <label>
              Adresse für das KI-Programm
              <input readOnly value={url} onFocus={(event) => event.target.select()} />
            </label>
          </div>
          <div className="person-actions"><button type="button" disabled={busy} onClick={onCopy}>Kopieren</button></div>
          <p>Tragen Sie diese Adresse im KI-Programm ein, bei Claude als eigenen Connector. Danach öffnet sich eine Seite, auf
            der Sie den Zugang erlauben.</p>
          <p className="hint">Erlauben geht nur dort, wo Sie auch diese Einstellungen öffnen können. Ist das nur im Heimnetz
            möglich, müssen Sie zum Verbinden zu Hause sein. Danach geht es auch unterwegs. Wer sich 30 Tage lang nicht im
            Stammbaum angemeldet hat, muss das einmal nachholen, bevor die KI weiterlesen darf.</p>
        </>
      ) : (
        <p>Der KI-Zugang ist ausgeschaltet.{isManager ? '' : ' Einschalten kann ihn, wer den Server verwaltet.'}
          {connections.length > 0 ? ' Die Verbindungen unten ruhen so lange.' : ''}</p>
      )}
      {connections.length > 0 && (
        <>
          <h3 id="server-ai-list">Verbindungen</h3>
          <ul className="sync-devices" aria-labelledby="server-ai-list">
            {connections.map((entry) => (
              <li key={entry.id}>
                <span>{entry.program}{entry.account ? ` von ${entry.account}` : ''}, verbunden am {formatDay(entry.createdAt)},{' '}
                  {entry.usedAt ? `zuletzt benutzt am ${formatDay(`${entry.usedAt}T12:00:00`)}` : 'noch nicht benutzt'}
                  {entry.dormant ? ', wartet auf eine neue Anmeldung im Stammbaum' : ''}</span>
                <button type="button" disabled={busy} aria-label={`Verbindung mit ${entry.program}${entry.account ? ` von ${entry.account}` : ''} trennen`}
                  onClick={() => onRemove(entry)}>Trennen</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {isManager && (
        <div className="person-actions">
          {enabled ? <button type="button" disabled={busy} onClick={onDisable}>Ausschalten</button>
            : <button type="button" disabled={busy} onClick={onEnable}>Einschalten</button>}
        </div>
      )}
    </>
  )
}

/** Verbindungen von KI-Programmen mit dem Server; nur bei der Docker-Version, für jedes Konto. */
export function ServerAiPanel({ isManager }: { isManager: boolean }) {
  /** „null“: Unter der Adresse für Besucher gibt es den Bereich nicht. */
  const [status, setStatus] = useState<ServerAiStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<ServerAiStatus | null | undefined>, done?: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const next = await action()
      if (next !== undefined) setStatus(next)
      if (done) setMessage(done)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => void run(getServerAi), [])

  const disable = (): void => {
    if (!window.confirm('Den KI-Zugang ausschalten? Alle KI-Programme verlieren sofort den Zugriff. Die Verbindungen bleiben '
      + 'bestehen und gelten wieder, sobald Sie ihn einschalten.')) return
    void run(disableServerAi, 'KI-Zugang ausgeschaltet')
  }

  const remove = ({ id, program }: AiConnection): void => {
    if (!window.confirm(`Die Verbindung mit „${program}“ trennen? Das Programm verliert sofort den Zugriff.`)) return
    void run(() => removeAiConnection(id), 'Verbindung getrennt')
  }

  const copy = (): Promise<void> => run(async () => {
    try {
      await navigator.clipboard.writeText(status!.url)
    } catch {
      throw new Error('Kopieren ist hier nicht möglich. Bitte die Adresse markieren und von Hand kopieren.')
    }
    return undefined
  }, 'Adresse kopiert')

  if (!status && !error) return null
  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      {status && <ServerAiView status={status} isManager={isManager} busy={busy} onRemove={remove} onCopy={copy} onDisable={disable}
        onEnable={() => run(enableServerAi, 'KI-Zugang eingeschaltet')} />}
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
