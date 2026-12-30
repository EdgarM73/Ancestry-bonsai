import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { isPairingLink, isRemotePlace, parsePairingLink } from '../../shared/sync-place'
import type { SyncDevice, SyncSelection, SyncSetupResult, SyncStatus } from '../../shared/types'
import { QrScanner } from './QrScanner'

export interface SyncPanelProps {
  /** Auf dem Server nimmt nicht dieses Gerät teil, sondern der Server selbst, und sein Ordner steht fest. */
  place: 'desktop' | 'server' | 'phone'
  status: SyncStatus | null
  /** Personen auf diesem Gerät. */
  peopleCount: number
  onRun: () => Promise<void>
  onStatusChange: (status: SyncStatus) => void
  onStatus: (status: string) => void
  /** Sperrt die Oberfläche, solange der Bestand ausgetauscht wird, und lädt ihn danach neu. */
  onReplace: (action: () => Promise<SyncSetupResult>) => Promise<SyncSetupResult>
  /** Nur auf dem Server: zu den Zugängen der Geräte. */
  onOpenAccess?: () => void
}

const minPasswordLength = 12

export function formatTime(time: string): string {
  return new Date(time).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
}

export function describeState({ state, folder, checkedAt, message, waiting, incoming }: SyncStatus): string {
  switch (state) {
    case 'off': return 'Der Abgleich ist nicht eingerichtet.'
    case 'locked': return 'Bitte das Kennwort eingeben, damit der Abgleich weiterläuft.'
    case 'unreachable':
      return `${isRemotePlace(folder ?? '') ? 'Der Abgleich über den Server ruht.' : 'Der gemeinsame Ordner ist nicht erreichbar.'} ${message ? `${message} ` : ''}Sie können weiterarbeiten, der Abgleich folgt später.`
    case 'update': return `${message} Ihre eigenen Änderungen gehen nicht verloren.`
    case 'diverged': return 'Der Abgleich ist angehalten: Der geöffnete Stammbaum ist nicht der zuletzt abgeglichene.'
    case 'replaced': return 'Der Abgleich ist angehalten: Ein anderes Gerät hat seinen Stand für alle festgelegt.'
    case 'outdated': return `Der Abgleich ist angehalten: ${message}`
    case 'error': return `Der Abgleich ist angehalten. ${message}`
    case 'ready': return [
      checkedAt && `Änderungen gelesen und abgelegt: ${formatTime(checkedAt)}.`,
      incoming > 0 && 'Änderungen anderer Geräte sind noch nicht übernommen.',
      waiting > 0 && `Noch nicht vollständig übertragene Dateien: ${waiting}.`
    ].filter(Boolean).join(' ')
  }
}

function describeResult({ people, adjusted, backupPath }: SyncSetupResult): string {
  return [
    `Der Abgleich ist eingerichtet. Personen: ${people}.`,
    adjusted > 0 && `Dabei bereinigte Einträge, etwa doppelte Zuordnungen: ${adjusted}.`,
    backupPath && `Der Stand davor ist gesichert: ${backupPath}`
  ].filter(Boolean).join(' ')
}

const formatDay = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString('de-DE', { dateStyle: 'medium' })

export interface SyncQuestionProps {
  offer: NonNullable<SyncStatus['offer']>
  onApply: () => void
  onPostpone: () => void
}

/** Fragt nach, ohne die Arbeit zu unterbrechen; ein Dialog fiele mitten in eine Eingabe. */
export function SyncQuestion({ offer, onApply, onPostpone }: SyncQuestionProps) {
  return (
    <aside className="undo-notice" role="status" aria-label="Änderungen anderer Geräte">
      Neue Änderungen von {offer.devices.join(', ')} (geänderte Einträge: {offer.records}). Jetzt übernehmen?
      <div className="person-actions">
        <button type="button" className="primary" onClick={onApply}>Übernehmen</button>
        <button type="button" onClick={onPostpone}>Später</button>
      </div>
    </aside>
  )
}

/** „Dieses Gerät“ wäre im Browser das falsche: Dort geht es immer um den Bestand des Servers. */
const wording = {
  desktop: { here: 'auf diesem Gerät', of: 'dieses Geräts', it: 'Dieses Gerät', on: 'hier' },
  server: { here: 'auf dem Server', of: 'des Servers', it: 'Der Server', on: 'auf dem Server' },
  phone: { here: 'auf diesem Handy', of: 'dieses Handys', it: 'Dieses Handy', on: 'hier' }
}

export function SyncPanel({ place, status, peopleCount, onRun, onStatusChange, onStatus, onReplace, onOpenAccess }: SyncPanelProps) {
  const words = wording[place]
  /** Wo die Dateien des Abgleichs liegen. */
  const [inPlace, thePlace] = place === 'phone' ? ['auf dem Server', 'der Abgleich auf dem Server'] : ['im gemeinsamen Ordner', 'der gemeinsame Ordner']
  const [code, setCode] = useState('')
  const [selection, setSelection] = useState<SyncSelection | null>(null)
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  /** Wofür die Kamera gerade offen ist. */
  const [scanning, setScanning] = useState<'set-up' | 'renew' | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  const replace = (question: string, action: () => Promise<SyncSetupResult>): Promise<void> => run(async () => {
    if (question && !window.confirm(question)) return
    const done = await onReplace(action)
    setSelection(null)
    setPassword('')
    setRepeated('')
    setCode('')
    setResult(describeResult(done))
    onStatus('Geräteabgleich eingerichtet')
  })

  const replaceQuestion = peopleCount === 0 ? ''
    : `Der Stammbaum ${words.here} (Personen: ${peopleCount}) wird durch den aus dem Abgleich ersetzt. `
      + 'Zusammengeführt werden die beiden nicht. Vorher entsteht eine Sicherung. Fortfahren?'

  const join = (): Promise<void> => replace(replaceQuestion, () => window.api.joinSync(password || undefined))
  const publish = (): Promise<void> => replace(
    `Der Stand ${words.of} wird für alle Geräte festgelegt. Neuere Änderungen der anderen gelten dann nicht mehr; `
    + 'jedes Gerät fragt vor dem Übernehmen nach und sichert seinen Stand. Fortfahren?',
    () => window.api.publishSync(password || undefined))

  function setUp() {
    if (password !== repeated) {
      setError('Die beiden Kennwörter stimmen nicht überein.')
      return
    }
    void replace('', () => window.api.setUpSync(password))
  }

  const selectFolder = (): Promise<void> => run(async () => {
    setResult(null)
    const selected = await window.api.selectSyncFolder()
    if (selected) setSelection(selected)
  })

  /** Ein Schritt statt Code, Kennwort und Einstellungen. Gefragt wird vorher, denn einlösen lässt sich der QR-Code nur einmal. */
  async function pair(link: string): Promise<void> {
    let server = ''
    await run(async () => {
      setResult(null)
      server = new URL(parsePairingLink(link).folder).host
    })
    if (!server) return
    await replace(`Dieses Handy mit dem Server ${server} verbinden? ${replaceQuestion
      || 'Stammbaum und Einstellungen kommen dann von dort.'}`, () => window.api.pairSync(link))
  }

  function scanned(text: string) {
    const purpose = scanning
    setScanning(null)
    if (purpose === 'renew') void renewAccess(text)
    else void pair(text)
  }

  const selectServer = (): Promise<void> => place === 'phone' && isPairingLink(code) ? pair(code) : run(async () => {
    setResult(null)
    setSelection(await window.api.selectSyncServer(code))
  })

  const renewAccess = (given = code): Promise<void> => run(async () => {
    onStatusChange(await window.api.renewSyncAccess(given))
    setCode('')
    onStatus('Verbindung erneuert')
  })

  const unlock = (): Promise<void> => run(async () => {
    onStatusChange(await window.api.unlockSync(password))
    setPassword('')
  })

  const leave = (): Promise<void> => run(async () => {
    if (!window.confirm(`Den Abgleich ${words.here} beenden? Der Stammbaum bleibt ${words.on} vollständig erhalten, `
      + `${thePlace} bleibt unverändert.`)) return
    onStatusChange(await window.api.leaveSync())
    setResult(null)
    onStatus('Geräteabgleich beendet')
  })

  const remove = ({ id, name }: SyncDevice): Promise<void> => run(async () => {
    if (!window.confirm(`„${name}“ aus dem Abgleich entfernen? Seine bisherigen Änderungen bleiben erhalten. Wird es wieder `
      + 'benutzt, muss es den Stand aus dem Abgleich neu holen. Das Kennwort bleibt gültig: Ist das Gerät in fremden Händen, '
      + `schützt das Entfernen die Dateien ${inPlace} nicht.`)) return
    onStatusChange(await window.api.removeSyncDevice(id))
    onStatus('Gerät entfernt')
  })

  const passwordField = (label: string, value: string, onChange: (value: string) => void, isNew: boolean) => (
    <label>
      {label}
      <input type="password" value={value} autoComplete={isNew ? 'new-password' : 'current-password'}
        onChange={(event) => onChange(event.target.value)} />
    </label>
  )

  const codeField = (
    <label>
      Verbindungscode
      <input type="password" value={code} autoComplete="off" onChange={(event) => setCode(event.target.value)} />
    </label>
  )

  const scanButton = (purpose: 'set-up' | 'renew') => place === 'phone' && (scanning === purpose
    ? <QrScanner onRead={scanned} onCancel={() => setScanning(null)} />
    : <button type="button" className="primary" disabled={busy} onClick={() => setScanning(purpose)}>QR-Code scannen</button>)

  const renderIntroduction = () => place === 'phone' ? (
    <>
      <p>Halten Sie denselben Stammbaum auf dem Handy, dem Computer und Ihrem eigenen Server aktuell. Bearbeiten können Sie ihn
        überall; abgeglichen wird, sobald das Handy den Server erreicht.</p>
      <p className="hint">Die Änderungen verlassen das Handy verschlüsselt. Bilddateien und Einstellungen werden nicht
        abgeglichen. Der Abgleich ersetzt keine Sicherung, denn auch ein Löschen wird übertragen.</p>
    </>
  ) : place === 'server' ? (
    <>
      <p>Der Server kann denselben Stammbaum mit Desktop-Apps und Handys abgleichen. Die verschlüsselten Änderungen liegen dafür in
        einem Ordner, den die Einstellungen des Servers festlegen. Fremde Änderungen übernimmt der Server von selbst.</p>
      <p className="hint">Wer den Abgleich benutzt, sieht und ändert denselben Stammbaum wie alle auf dem Server. Bilddateien
        und Einstellungen werden nicht abgeglichen. Der Abgleich ersetzt keine Sicherung, denn auch ein Löschen wird
        übertragen.</p>
    </>
  ) : (
    <>
        <p>Halten Sie denselben Stammbaum auf mehreren eigenen Computern aktuell. Die App legt Ihre Änderungen
          verschlüsselt in einem gemeinsamen Ordner ab, zum Beispiel in Google Drive, OneDrive oder auf einem
          Netzlaufwerk.</p>
        <p className="hint">Gehört der Ordner zu einem Cloud-Dienst, verlassen die verschlüsselten Daten diesen Computer.
          Der Anbieter sieht Größe und Zeitpunkt der Dateien, aber keine Inhalte. Bilddateien und Einstellungen werden
          nicht abgeglichen. Der Abgleich ersetzt keine Sicherung, denn auch ein Löschen wird übertragen.</p>
    </>
  )

  function renderSetup() {
    return (
      <>
        {renderIntroduction()}
        {status?.wasSynced && <p className="hint">Dieser Stammbaum stammt aus einem früheren Abgleich, {words.here}
          ist aber keiner eingerichtet.</p>}
        {place !== 'phone' && (
          <button type="button" disabled={busy} onClick={selectFolder}>{place === 'server' ? 'Abgleich einrichten'
            : 'Gemeinsamen Ordner auswählen'}</button>
        )}
        {place !== 'server' && (
          <>
            {place === 'phone' ? (
              <>
                <p>Öffnen Sie am Computer die Seite Ihres Servers und legen Sie dort unter <strong>Einstellungen → Geräte
                  verbinden</strong> einen QR-Code an. Die App übernimmt damit Stammbaum, Abgleich und Einstellungen.</p>
                {scanButton('set-up')}
                <p>Ohne Kamera fügen Sie stattdessen einen Verbindungscode ein:</p>
              </>
            ) : (
              <p>Oder über einen eigenen Server mit der Docker-Version: Öffnen Sie im Browser die Seite Ihres Servers, legen Sie
                dort unter <strong>Einstellungen → Geräte verbinden</strong> einen Verbindungscode an und fügen Sie ihn hier ein.</p>
            )}
            <div className="form-grid">{codeField}</div>
            <button type="button" disabled={busy || !code.trim()} onClick={selectServer}>Mit Server verbinden</button>
          </>
        )}
        {selection && <p>{isRemotePlace(selection.folder) ? 'Server' : 'Ordner'}: <span className="path">{selection.folder}</span></p>}
        {selection && !selection.exists && (
          <>
            <p>Dort gibt es noch keinen Abgleich. <strong>Der Stammbaum {words.of} (Personen:{' '}
              {peopleCount}) wird zur Grundlage für alle Geräte.</strong></p>
            <div className="form-grid">
              {passwordField('Kennwort festlegen', password, setPassword, true)}
              {passwordField('Kennwort wiederholen', repeated, setRepeated, true)}
            </div>
            <p className="hint">Mindestens {minPasswordLength} Zeichen, am besten mehrere Wörter. Sie brauchen es auf jedem
              weiteren Gerät. Die App kann es nicht wiederherstellen; vergessen Sie es, richten Sie den Abgleich neu ein.</p>
            <button type="button" className="primary" disabled={busy || password.length < minPasswordLength}
              onClick={setUp}>Einrichten</button>
          </>
        )}
        {selection?.exists && (
          <>
            <p>Dort liegt bereits ein Abgleich. {peopleCount > 0 ? (
              <strong>Der Stammbaum {words.of} (Personen: {peopleCount}) wird durch den aus dem Abgleich ersetzt.
                Vorher entsteht eine Sicherung.</strong>
            ) : `${words.it} übernimmt den Stammbaum daraus.`}</p>
            <div className="form-grid">{passwordField('Kennwort des Abgleichs', password, setPassword, false)}</div>
            <button type="button" className="primary" disabled={busy || !password} onClick={join}>
              {place === 'server' ? 'Server verbinden' : 'Gerät verbinden'}</button>
          </>
        )}
      </>
    )
  }

  function renderStopped(state: SyncStatus['state']) {
    const isRestored = state === 'diverged'
    return (
      <>
        <p>{state === 'outdated'
          ? `Die Änderungen von hier liegen bereits ${inPlace}. Holen Sie den neuesten Stand, dann sind sie `
            + 'dabei und der Abgleich läuft weiter. Vorher entsteht eine Sicherung.'
          : isRestored
          ? `Das geschieht zum Beispiel nach dem Wiederherstellen einer Sicherung${
            place === 'phone' ? '' : ' oder in einem anderen Datenordner'}. `
            + 'Bitte entscheiden Sie, wie es weitergeht:'
          : `Bitte entscheiden Sie, ob dieser Stand ${words.here} gelten soll. Änderungen, die nur hier vorliegen, stehen danach `
            + 'in der Sicherung.'}</p>
        <div className="form-grid">
          {passwordField('Kennwort (nur nötig, wenn es geändert wurde)', password, setPassword, false)}
        </div>
        <div className="person-actions">
          <button type="button" className="primary" disabled={busy} onClick={join}>
            {state === 'replaced' ? 'Festgelegten Stand übernehmen' : 'Neuesten Stand aus dem Abgleich holen'}</button>
          {isRestored && (
            <button type="button" disabled={busy} onClick={publish}>Diesen Stand für alle Geräte festlegen</button>
          )}
        </div>
      </>
    )
  }

  function renderActive(current: SyncStatus) {
    const isStopped = ['diverged', 'replaced', 'outdated'].includes(current.state)
    return (
      <>
        <p>{describeState(current)}</p>
        <p>{isRemotePlace(current.folder ?? '') ? 'Server' : 'Ordner'}: <span className="path">{current.folder}</span></p>
        {current.state === 'unreachable' && isRemotePlace(current.folder ?? '') && (
          <>
            <p className="hint">Wurde der Zugang widerrufen oder hat der Server eine neue Adresse, fügen Sie einen neuen
              Verbindungscode ein{place === 'phone' && ' oder scannen Sie einen neuen QR-Code'}. Ihr Stammbaum bleibt dabei, wie er ist.</p>
            {scanButton('renew')}
            <div className="form-grid">{codeField}</div>
            <button type="button" disabled={busy || !code.trim()} onClick={() => renewAccess()}>Verbindung erneuern</button>
          </>
        )}
        {!isStopped && current.checkedAt && current.otherDevices.length === 0 && <p>Andere Geräte: noch keines</p>}
        {!isStopped && current.otherDevices.length > 0 && (
          <>
            <h3 id="sync-devices">Andere Geräte</h3>
            <ul className="sync-devices" aria-labelledby="sync-devices">
              {current.otherDevices.map((device) => (
                <li key={device.id}>
                  <span>{device.name}, {device.seenAt ? `zuletzt abgeglichen am ${formatDay(device.seenAt)}`
                    : 'Zeitpunkt unbekannt, bitte die App dort aktualisieren'}</span>
                  <button type="button" disabled={busy || !current.checkedAt} aria-label={`${device.name} entfernen`}
                    onClick={() => remove(device)}>Entfernen</button>
                </li>
              ))}
            </ul>
            <p className="hint">Alte Dateien {inPlace} löscht die App erst, wenn jedes Gerät dieser Liste sie
              übernommen hat. Entfernen Sie deshalb Geräte, die Sie nicht mehr benutzen.</p>
            {onOpenAccess && (
              <p>Entfernen sperrt den Zugang nicht. Ist ein Gerät verloren, widerrufen Sie ihn unter{' '}
                <button type="button" className="link-button in-text" onClick={onOpenAccess}>Geräte verbinden</button>.</p>
            )}
          </>
        )}
        {current.state === 'locked' && (
          <>
            <div className="form-grid">{passwordField('Kennwort des Abgleichs', password, setPassword, false)}</div>
            <p className="hint">Der Schlüssel ließ sich nicht aus dem geschützten Speicher des Betriebssystems lesen. Das
              kommt nach einem Absturz oder auf einem anderen Gerät vor; ohne solchen Speicher fragt die App nach jedem
              Start.</p>
            <button type="button" className="primary" disabled={busy || !password} onClick={unlock}>Entsperren</button>
          </>
        )}
        {isStopped && renderStopped(current.state)}
        <div className="person-actions">
          {!isStopped && current.state !== 'locked' && (
            <button type="button" disabled={busy} onClick={() => run(onRun)}>Jetzt abgleichen</button>
          )}
          <button type="button" disabled={busy} onClick={leave}>Abgleich {words.here} beenden</button>
        </div>
      </>
    )
  }

  return (
    <section className="card sync-panel" aria-labelledby="settings-section-title">
      {!status ? <p>Der Zustand wird geprüft …</p> : status.state === 'off' ? renderSetup() : renderActive(status)}
      {busy && <p role="status">Bitte warten …</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
      {result && <p role="status">{result}</p>}
    </section>
  )
}
