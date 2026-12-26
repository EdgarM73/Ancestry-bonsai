import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { AiAccessChange, AiAccessStatus, AiProposalDetails, AiProposalSummary } from '../../shared/types'

const countText = ({ people, relationships }: AiProposalSummary): string =>
  `neue Personen: ${people}, Beziehungen: ${relationships}`

export type AiProgram = 'general' | 'claude-code'

/** Der Eintrag zum Einfügen. Claude Code überspringt ihn ohne „type“, andere Programme erwarten die Angabe nicht. */
export function setupEntry(program: AiProgram, url: string, key: string): string {
  return JSON.stringify({
    mcpServers: {
      'ancestry-bonsai': {
        ...(program === 'claude-code' ? { type: 'http' } : {}), url, headers: { Authorization: `Bearer ${key}` }
      }
    }
  }, null, 2)
}

interface AiAccessPanelProps {
  status: AiAccessStatus | null
  onStatusChange: (status: AiAccessStatus) => void
}

/** Der Zugang für KI-Programme auf diesem Computer; nur in der Desktop-App. */
export function AiAccessPanel({ status, onStatusChange }: AiAccessPanelProps) {
  const [key, setKey] = useState<string | null>(null)
  const [program, setProgram] = useState<AiProgram>('general')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const setup = key && status?.url && setupEntry(program, status.url, key)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await action()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const change = (action: () => Promise<AiAccessChange>): Promise<void> => run(async () => {
    const result = await action()
    setKey(result.key ?? null)
    onStatusChange(result.status)
  })

  const renew = (): Promise<void> => run(async () => {
    if (!window.confirm('Einen neuen Schlüssel anlegen? Der bisherige gilt dann sofort nicht mehr.')) return
    const result = await window.api.renewAiKey()
    setKey(result.key ?? null)
    onStatusChange(result.status)
  })

  const setWriting = (write: boolean): Promise<void> => run(async () => {
    if (write && !window.confirm('KI-Programmen erlauben, Personen und Beziehungen ohne Ihre Prüfung anzulegen, zu ändern und '
      + 'zu löschen? Legen Sie vorher am besten eine Sicherung an.')) return
    onStatusChange((await window.api.setAiWriting(write)).status)
  })

  const copy = (text: string): Promise<void> => run(async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      throw new Error('Kopieren ist hier nicht möglich. Bitte den Text markieren und von Hand kopieren.')
    }
    setMessage('Kopiert')
  })

  return (
    <section className="card sync-panel" aria-labelledby="ai-title">
      <h3 id="ai-title">KI-Zugang (MCP)</h3>
      <p>Ein KI-Programm auf diesem Computer, zum Beispiel LM Studio oder Claude Code, kann damit Personen suchen und lesen und neue
        Personen aus einem Dokument vorschlagen. Gespeichert wird ein solcher Vorschlag erst, wenn Sie ihn unter{' '}
        <strong>Import und Export</strong> geprüft und bestätigt haben.</p>
      <p className="hint">Private Personen bekommt die KI nicht zu sehen. Alle anderen Angaben kann sie lesen. Nutzt das
        Programm ein Modell im Internet, gehen sie an dessen Anbieter.</p>
      {status?.url && <p>Eingeschaltet, solange die App läuft. Adresse: <span className="path">{status.url}</span></p>}
      {status?.enabled && (
        <>
          <label className="checkbox-label">
            <input type="checkbox" checked={Boolean(status.canWrite)} disabled={busy}
              onChange={(event) => setWriting(event.target.checked)} />
            Direktes Ändern erlauben
          </label>
          <p className="hint">Die KI kann dann Personen und Beziehungen sofort anlegen, ändern und löschen, ohne dass Sie
            zustimmen. Gelöschte Personen lassen sich wiederherstellen, gelöschte Beziehungen und überschriebene Angaben
            nicht. Beim Ausschalten des Zugangs endet auch diese Erlaubnis.</p>
        </>
      )}
      {status?.problem && <p role="alert" className="field-error">{status.problem}</p>}
      {setup && (
        <>
          <div className="form-grid">
            <label>
              KI-Programm
              <select value={program} onChange={(event) => {
                setProgram(event.target.value as AiProgram)
                setMessage(null)
              }}>
                <option value="general">LM Studio und andere</option>
                <option value="claude-code">Claude Code, auch in Claude Desktop</option>
              </select>
            </label>
          </div>
          {program === 'claude-code' && (
            <p className="hint">Speichern Sie den Eintrag als Datei <strong>.mcp.json</strong> in einem eigenen Ordner, öffnen
              Sie diesen Ordner in Claude Code und erlauben Sie dort den Zugang. Was Claude liest, geht an den Anbieter
              Anthropic.</p>
          )}
          <label>
            {program === 'claude-code' ? 'Eintrag für die Datei .mcp.json' : 'Eintrag für das KI-Programm (bei LM Studio in der Datei mcp.json)'}
            <textarea className="path ai-setup" readOnly rows={12} value={setup} onFocus={(event) => event.target.select()} />
          </label>
          <p className="hint">Der Schlüssel darin ist nur jetzt zu sehen. Behandeln Sie ihn wie ein Kennwort.</p>
          <div className="person-actions">
            <button type="button" disabled={busy} onClick={() => copy(setup)}>Kopieren</button>
            <button type="button" onClick={() => setKey(null)}>Fertig</button>
          </div>
        </>
      )}
      <div className="person-actions">
        {status?.enabled
          ? <button type="button" disabled={busy} onClick={() => change(window.api.disableAiAccess)}>Ausschalten</button>
          : <button type="button" disabled={busy || !status} onClick={() => change(window.api.enableAiAccess)}>Einschalten</button>}
        {status?.url && !setup && (
          <button type="button" disabled={busy} onClick={renew}>Neuen Schlüssel anlegen</button>
        )}
      </div>
      {error && <p role="alert" className="field-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}

interface ProposalNoticeProps {
  proposal: AiProposalSummary
  onOpen: () => void
  onPostpone: () => void
}

export function ProposalNotice({ proposal, onOpen, onPostpone }: ProposalNoticeProps) {
  return (
    <aside className="undo-notice" role="status" aria-label="Vorschlag einer KI">
      Neuer Vorschlag einer KI: „{proposal.title}“ ({countText(proposal)}).
      <div className="person-actions">
        <button type="button" className="primary" onClick={onOpen}>Ansehen</button>
        <button type="button" onClick={onPostpone}>Später</button>
      </div>
    </aside>
  )
}

interface ProposalListProps {
  proposals: AiProposalSummary[]
  disabled: boolean
  onCheck: (proposal: AiProposalSummary) => void
  onDiscard: (proposal: AiProposalSummary) => void
}

export function ProposalList({ proposals, disabled, onCheck, onDiscard }: ProposalListProps) {
  return (
    <section className="card" aria-labelledby="proposals-title">
      <h2 id="proposals-title">Vorschläge einer KI</h2>
      <p>Noch ist nichts davon gespeichert. Nicht übernommene Vorschläge verschwinden beim Schließen der App.</p>
      <ul className="sync-devices">
        {proposals.map((proposal) => (
          <li key={proposal.id}>
            <span>„{proposal.title}“, {new Date(proposal.receivedAt).toLocaleTimeString('de-DE', { timeStyle: 'short' })} Uhr,{' '}
              {countText(proposal)}</span>
            <span className="person-actions">
              <button type="button" className="primary" disabled={disabled} aria-label={`Vorschlag ${proposal.title} prüfen`}
                onClick={() => onCheck(proposal)}>Prüfen</button>
              <button type="button" disabled={disabled} aria-label={`Vorschlag ${proposal.title} verwerfen`}
                onClick={() => onDiscard(proposal)}>Verwerfen</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Alles, was ein Vorschlag anlegen würde. */
export function ProposalContent({ proposal }: { proposal: AiProposalDetails }) {
  return (
    <>
      <p>Eine KI hat diese Angaben ausgelesen und kann sich dabei irren. Vergleichen Sie bitte alles mit dem Dokument.
        Einzelne Fehler lassen sich nach dem Import bei der Person berichtigen.</p>
      <p>Quelle: {proposal.source}</p>
      {proposal.people.length > 0 && (
        <>
          <h3>Neue Personen</h3>
          <ul className="proposal-people">
            {proposal.people.map(({ id, name, lines }) => (
              <li key={id}>
                <strong>{name}</strong>
                {lines.map((line, index) => <div key={index}>{line}</div>)}
              </li>
            ))}
          </ul>
        </>
      )}
      {proposal.relationships.length > 0 && (
        <>
          <h3>Beziehungen</h3>
          <ul>{proposal.relationships.map((text, index) => <li key={index}>{text}</li>)}</ul>
        </>
      )}
    </>
  )
}
