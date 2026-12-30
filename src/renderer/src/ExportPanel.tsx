import { useMemo, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { formatLifeDates } from '../../shared/life-event'
import { listName } from '../../shared/person-name'
import { sortPeople } from '../../shared/person-search'
import { inAndroidApp, place } from './runtime'
import type { AppSettings, GedcomExportCheck, GedcomExportOptions, GedcomExportReport, Person } from '../../shared/types'

interface ExportPanelProps {
  people: Person[]
  /** Vorgaben aus den Einstellungen. */
  settings: AppSettings
  onStatus: (status: string) => void
}

export function ExportPanel({ people, settings, onStatus }: ExportPanelProps) {
  const [version, setVersion] = useState(settings.exportVersion)
  const [privatePeople, setPrivatePeople] = useState(settings.exportPrivatePeople)
  const [direction, setDirection] = useState<'all' | 'ancestors' | 'descendants'>('all')
  const [branchPersonId, setBranchPersonId] = useState('')
  /** Liegt vor, solange die Bestätigung noch aussteht. */
  const [check, setCheck] = useState<GedcomExportCheck | null>(null)
  const [exporting, setExporting] = useState(false)
  const [report, setReport] = useState<GedcomExportReport | null>(null)
  const privateCount = people.filter((person) => person.private).length

  const personOptions = useMemo(() => sortPeople(people, 'lastName').map((person) => (
    <option key={person.id} value={person.id}>{[listName(person), formatLifeDates(person)].filter(Boolean).join(' ')}</option>
  )), [people])

  /** Eine Prüfung gilt nur für die Einstellungen, mit denen sie entstand. */
  function reset<T>(set: (value: T) => void, value: T) {
    set(value)
    setCheck(null)
    setReport(null)
  }

  async function startExport(acceptLosses: boolean) {
    setExporting(true)
    setReport(null)
    try {
      const options: GedcomExportOptions = {
        version, privatePeople, ...(direction === 'all' ? {} : { branch: { personId: branchPersonId, direction } })
      }
      if (!acceptLosses) {
        const next = await window.api.checkGedcomExport(options)
        if (next.losses.length > 0) {
          setCheck(next)
          onStatus('Einige Angaben lassen sich nicht übertragen. Bitte bestätigen.')
          return
        }
      }
      const result = await window.api.exportGedcom(options, acceptLosses)
      if (result) setCheck(null)
      setReport(result)
      onStatus(result ? 'GEDCOM-Datei exportiert' : 'Export abgebrochen')
    } catch (error) {
      onStatus(`Export fehlgeschlagen: ${errorMessage(error)}`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="import-panel" aria-labelledby="export-title">
      <h2 id="export-title">GEDCOM exportieren</h2>
      <p>
        <strong>Achtung:</strong> Die Datei enthält personenbezogene Daten unverschlüsselt.
        Geben Sie sie nur an Personen weiter, denen Sie vertrauen.
      </p>
      <div className="form-grid">
        <label>
          Version
          <select value={version} onChange={(event) =>
            reset(setVersion, event.target.value as GedcomExportOptions['version'])}>
            <option value="7.0">GEDCOM 7.0 (aktuell)</option>
            <option value="5.5.1">GEDCOM 5.5.1 (für ältere Programme)</option>
          </select>
        </label>
        <label>
          Private Personen ({privateCount})
          <select value={privatePeople} onChange={(event) =>
            reset(setPrivatePeople, event.target.value as GedcomExportOptions['privatePeople'])}>
            <option value="exclude">Weglassen</option>
            <option value="replace">Durch „Privat“ ersetzen</option>
            <option value="include">Mit allen Angaben exportieren</option>
          </select>
        </label>
        <label>
          Umfang
          <select value={direction} onChange={(event) => reset(setDirection, event.target.value as typeof direction)}>
            <option value="all">Ganzer Stammbaum</option>
            <option value="ancestors">Eine Person und ihre Vorfahren</option>
            <option value="descendants">Eine Person, ihre Nachkommen und deren Partner</option>
          </select>
        </label>
        {direction !== 'all' && (
          <label>
            Ausgangsperson
            <select value={branchPersonId} onChange={(event) => reset(setBranchPersonId, event.target.value)}>
              <option value="">Person auswählen</option>
              {personOptions}
            </select>
          </label>
        )}
      </div>
      {privatePeople === 'include' && privateCount > 0 && (
        <p role="alert" className="field-error">
          {privateCount} als privat gekennzeichnete Personen werden mit allen Angaben exportiert.
        </p>
      )}
      <p>
        Exportiert werden Namen, Geschlecht, Lebensereignisse, Merkmale, Beziehungen, Notizen, Quellen und Medien.
        Notizen, Quellen und Medien können auch Angaben über andere, private Personen enthalten. Von Medien stehen nur
        Titel, Notiz und Dateipfad in der Datei; der Pfad kann Ihren Benutzernamen verraten. Angaben aus importierten
        Dateien, die diese App nicht anzeigt, etwa Zeugen oder Archive, gibt sie nach Möglichkeit unverändert weiter.
        Kopfdaten und Änderungszeitpunkte des anderen Programms fehlen, ebenso der Beziehungsstatus „Aktiv“. Als vollständige Sicherung dient die Seite „Sicherung“.
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={() => startExport(false)}
          disabled={exporting || check !== null || people.length === 0 || (direction !== 'all' && !branchPersonId)}>
          {exporting ? 'Wird exportiert...' : place !== 'desktop' && !inAndroidApp ? 'Exportieren und herunterladen' : 'Speicherort wählen und exportieren'}
        </button>
      </div>
      {check && (
        <div className="import-report" role="group" aria-labelledby="losses-title">
          <h3 id="losses-title">Diese Angaben fehlen in der neuen Datei</h3>
          <ul>
            {check.losses.map((loss) => (
              <li key={loss.path}>
                <div>{loss.label}: {loss.count} <span className="hint">({loss.path})</span></div>
              </li>
            ))}
          </ul>
          <p>
            In der App und in der gespeicherten Originaldatei bleiben sie erhalten.
            {version === '5.5.1' && ' GEDCOM 7.0 kann mehr davon übertragen.'}
          </p>
          <div className="actions">
            <button type="button" onClick={() => reset(setCheck, null)}>Abbrechen</button>
            <button type="button" className="primary" disabled={exporting} onClick={() => startExport(true)}>
              Trotzdem exportieren</button>
          </div>
        </div>
      )}
      {report && (
        <p role="status">
          Exportiert: {report.people} Personen und {report.families} Familien nach {report.filePath}.
          {report.protectedPeople > 0 && ` ${report.protectedPeople} private Personen wurden geschützt.`}
          {' '}Die Datei enthält personenbezogene Daten.
        </p>
      )}
    </section>
  )
}
