import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { MatchPreview, MatchStatus } from '../../shared/types'
import { formatTime } from './SyncPanel'

/** Gemessen je Merkmal, Gerät und Schlüsseldienst zusammen. */
const secondsPerFeature = 0.011

export function describeDuration(features: number): string {
  const minutes = Math.round(features * secondsPerFeature / 60)
  return minutes < 1 ? 'weniger als eine Minute' : minutes === 1 ? 'etwa eine Minute' : `etwa ${minutes} Minuten`
}

const format = (value: number): string => value.toLocaleString('de-DE')

interface MatchPanelProps {
  status: MatchStatus | null
  onStatusChange: (status: MatchStatus) => void
  onOpenMatches: () => void
  /** Mit „planned“, was beim nächsten Hochladen gesendet würde, sonst was zuletzt gesendet wurde. */
  onShowData: (planned: boolean) => void
}

/** Teilnahme am Vergleich mit fremden Stammbäumen; nur in der Desktop-App. */
export function MatchPanel({ status, onStatusChange, onOpenMatches, onShowData }: MatchPanelProps) {
  const [codes, setCodes] = useState(['', ''])
  const [preview, setPreview] = useState<MatchPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Beim Austauschserver ließ sich nichts löschen. */
  const [leaveFailed, setLeaveFailed] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const accept = (): Promise<void> => run(async () => {
    onStatusChange(await window.api.acceptMatchInvitations(codes[0], codes[1]))
    setCodes(['', ''])
  })

  const prepare = (): Promise<void> => run(async () => setPreview(await window.api.previewMatchUpload()))

  const upload = (): Promise<void> => run(async () => {
    onStatusChange(await window.api.startMatchUpload())
    setPreview(null)
  })

  const cancel = (): Promise<void> => run(async () => onStatusChange(await window.api.cancelMatchUpload()))

  const leave = (localOnly: boolean): Promise<void> => run(async () => {
    if (!window.confirm(localOnly
      ? 'Nur die Angaben auf diesem Computer löschen? Bereits hochgeladene Kennzeichen bleiben beim Austauschserver, bis '
        + 'dessen Betreiber Ihren Zugang entfernt.'
      : 'Die Teilnahme beenden? Ihre Kennzeichen, Treffer und Kontaktangaben werden beim Austauschserver gelöscht. Ihr '
        + 'Stammbaum bleibt unverändert.')) return
    setLeaveFailed(!localOnly)
    onStatusChange(await window.api.leaveMatching(localOnly))
    setLeaveFailed(false)
    setPreview(null)
  })

  const trustHint = (
    <p className="hint">Übertragen werden Kennzeichen, keine Namen oder Daten. <strong>Betreibt dieselbe Person beide Dienste,
      könnte sie häufige Namen und Daten trotzdem durch Ausprobieren ermitteln.</strong> Nehmen Sie nur teil, wenn Sie ihr
      vertrauen. Private Personen und alle, die noch leben könnten, werden nie hochgeladen.</p>
  )

  const plannedButton = (
    <button type="button" onClick={() => onShowData(true)}>Ansehen, was gesendet würde</button>
  )

  const renderInvitations = () => (
    <>
      <div className="form-grid">
        {['Einladung zum Schlüsseldienst', 'Einladung zum Austauschserver'].map((label, index) => (
          <label key={label}>
            {label}
            <input type="password" autoComplete="off" value={codes[index]}
              onChange={(event) => setCodes(codes.map((code, at) => at === index ? event.target.value : code))} />
          </label>
        ))}
      </div>
      <button type="button" disabled={busy || codes.some((code) => !code.trim())} onClick={accept}>Einladungen annehmen</button>
    </>
  )

  function renderPreview({ people, participants, missing, free }: MatchPreview) {
    return (
      <>
        <p>Verglichen werden {format(participants)} von {format(people)} Personen. Die übrigen sind privat, leben vielleicht noch
          oder haben zu wenige Angaben.</p>
        {missing > 0 && (
          <p>Neu zu berechnende Kennzeichen: {format(missing)}, das dauert {describeDuration(missing)}. Sie können dabei
            weiterarbeiten.</p>
        )}
        {missing > free ? (
          <p role="alert" className="field-error">Ihr Kontingent beim Schlüsseldienst reicht dafür nicht, frei sind
            noch {format(free)}. Bitte wenden Sie sich an den Betreiber.</p>
        ) : participants > 0 || status?.uploadedAt || status?.unsent ? (
          <>
            {trustHint}
            <div className="person-actions">
              <button type="button" className="primary" disabled={busy} onClick={upload}>Jetzt hochladen</button>
              {plannedButton}
              <button type="button" disabled={busy} onClick={() => setPreview(null)}>Abbrechen</button>
            </div>
          </>
        ) : <p>Es gibt noch niemanden zu vergleichen. Dafür braucht eine Person ein Sterbedatum oder ein Geburtsjahr vor
          mindestens 110 Jahren und dazu Angaben wie Geburtsort oder Eltern.</p>}
      </>
    )
  }

  function renderProgress({ done, total, sending }: NonNullable<MatchStatus['progress']>) {
    return (
      <>
        <p>{sending ? 'Die Kennzeichen werden gesendet …'
          : total === 0 ? 'Das Hochladen wird vorbereitet …' : `Kennzeichen berechnet: ${format(done)} von ${format(total)}.`}</p>
        {total > 0 && !sending && <progress max={total} value={done} aria-label="Fortschritt" />}
        {!sending && <button type="button" disabled={busy} onClick={cancel}>Anhalten</button>}
      </>
    )
  }

  function renderActive(current: MatchStatus) {
    const { keyHost, exchangeHost, uploadedAt, uploadedPeople = 0, withdrawn = 0, unsent, progress, matches } = current
    return (
      <>
        <p>Austauschserver: <span className="path">{exchangeHost}</span><br />
          Schlüsseldienst: <span className="path">{keyHost}</span></p>
        {uploadedAt ? <p>Zuletzt hochgeladen am {formatTime(uploadedAt)}, Personen: {format(uploadedPeople)}. Treffer: {format(matches)}.
          Nach neuen fragt die App jede Stunde.</p> : <p>Noch ist nichts hochgeladen.</p>}
        {unsent && <p role="alert" className="field-error">Das letzte Hochladen ist vielleicht nicht angekommen. Bitte laden Sie
          noch einmal hoch.</p>}
        {withdrawn > 0 && <p role="alert" className="field-error">Hochgeladene Personen, die Sie inzwischen gelöscht oder als
          privat gekennzeichnet haben oder die noch leben könnten: {format(withdrawn)}. Laden Sie erneut hoch, dann verschwinden
          deren Kennzeichen vom Server.</p>}
        {progress ? renderProgress(progress) : preview ? renderPreview(preview) : (
          <div className="person-actions">
            <button type="button" disabled={busy} onClick={prepare}>{uploadedAt ? 'Erneut hochladen' : 'Hochladen vorbereiten'}</button>
            {uploadedAt && <button type="button" onClick={onOpenMatches}>Treffer ansehen</button>}
            {uploadedAt || unsent
              ? <button type="button" onClick={() => onShowData(false)}>Gesendete Daten ansehen</button> : plannedButton}
            <button type="button" disabled={busy} onClick={() => leave(false)}>Teilnahme beenden</button>
          </div>
        )}
      </>
    )
  }

  const canRemoveLocally = leaveFailed || status?.state === 'locked' || status?.state === 'broken'
  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      <p>Finden Sie heraus, ob in den Stammbäumen anderer Teilnehmer wahrscheinlich dieselben Personen stehen. Teilnehmen können Sie
        mit zwei Einladungen des Betreibers.</p>
      {!status && <p>Der Zustand wird geprüft …</p>}
      {status?.state === 'off' && (
        <>
          {trustHint}
          <div className="person-actions">{plannedButton}</div>
          <p className="hint">Nehmen Sie nur mit einem Ihrer Geräte teil, sonst findet der Abgleich Ihren eigenen Stammbaum.</p>
          {renderInvitations()}
        </>
      )}
      {status?.state === 'locked' && (
        <>
          <p>Die Einladungen ließen sich nicht aus dem geschützten Speicher des Betriebssystems lesen. Bitte fügen Sie sie noch
            einmal ein. Haben Sie sie nicht mehr, bitten Sie den Betreiber um neue und darum, den alten Zugang zu entfernen.</p>
          {renderInvitations()}
        </>
      )}
      {status?.state === 'ready' && renderActive(status)}
      {status?.problem && <p role="alert" className="field-error">{status.problem}</p>}
      {busy && <p role="status">Bitte warten …</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
      {canRemoveLocally && (
        <button type="button" disabled={busy} onClick={() => leave(true)}>Nur auf diesem Computer löschen</button>
      )}
    </section>
  )
}

interface MatchNoticeProps {
  news: number
  onOpen: () => void
  onPostpone: () => void
}

export function MatchNotice({ news, onOpen, onPostpone }: MatchNoticeProps) {
  return (
    <aside className="undo-notice" role="status" aria-label="Neues vom Personenabgleich">
      {news === 1 ? 'Eine Neuigkeit' : `${news} Neuigkeiten`} vom Personenabgleich: möglicherweise gemeinsame Personen oder
      freigegebene Kontaktangaben.
      <div className="person-actions">
        <button type="button" className="primary" onClick={onOpen}>Ansehen</button>
        <button type="button" onClick={onPostpone}>Später</button>
      </div>
    </aside>
  )
}
