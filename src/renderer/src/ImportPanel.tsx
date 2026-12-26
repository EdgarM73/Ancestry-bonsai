import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { displayName } from '../../shared/person-name'
import type {
  AiProposalSummary, GedcomDuplicateCandidate, GedcomImportPreview, GedcomImportReport
} from '../../shared/types'
import { ProposalContent, ProposalList } from './AiAccess'
import type { Place } from './runtime'

interface ImportPanelProps {
  /** Im Browser fehlen Medien, und die Datei bleibt auf dem Gerät. */
  place: Place
  onStatus: (status: string) => void
  /** Lädt den Bestand nach einem Import neu. */
  onImported: () => Promise<void>
  /** Vorschläge einer KI, die auf die Prüfung warten; nur in der Desktop-App. */
  proposals?: AiProposalSummary[]
  onProposalsChanged?: () => Promise<void>
}

export function ImportPanel({
  place, onStatus, onImported, proposals = [], onProposalsChanged
}: ImportPanelProps) {
  const inBrowser = place === 'browser'
  const [preview, setPreview] = useState<GedcomImportPreview | null>(null)
  const [duplicateChoices, setDuplicateChoices] = useState<Record<string, string>>({})
  const [report, setReport] = useState<GedcomImportReport | null>(null)
  const [importing, setImporting] = useState(false)

  async function check(select: () => Promise<GedcomImportPreview | null>) {
    onStatus('Import wird geprüft...')
    setReport(null)
    setPreview(null)
    setDuplicateChoices({})
    try {
      const selected = await select()
      setPreview(selected)
      setDuplicateChoices(Object.fromEntries((selected?.duplicateCandidates ?? []).flatMap((item) =>
        item.suggestedPersonId ? [[item.sourceId, item.suggestedPersonId]] : [])))
      onStatus(selected ? 'Importprüfung abgeschlossen' : 'Keine Datei ausgewählt')
    } catch (error) {
      onStatus(`Prüfung fehlgeschlagen: ${errorMessage(error)}`)
    }
  }

  async function discardProposal({ id, title }: AiProposalSummary) {
    if (!window.confirm(`Den Vorschlag „${title}“ verwerfen?`)) return
    try {
      await window.api.discardAiProposal(id)
      if (preview?.filePath.endsWith(id)) setPreview(null)
      await onProposalsChanged?.()
      onStatus('Vorschlag verworfen')
    } catch (error) {
      onStatus(`Verwerfen fehlgeschlagen: ${errorMessage(error)}`)
    }
  }

  async function confirmImport() {
    if (!preview) return
    setImporting(true)
    onStatus('Import wird übernommen...')
    try {
      const result = await window.api.importGedcom(
        preview.filePath,
        preview.referenceIssues.length > 0,
        duplicateChoices
      )
      setReport(result)
      setPreview(null)
      await onImported()
      await onProposalsChanged?.()
      onStatus(`${result.importedPeople} Personen aus ${result.fileName} übernommen`)
    } catch (error) {
      onStatus(`Import fehlgeschlagen: ${errorMessage(error)}`)
    } finally {
      setImporting(false)
    }
  }

  const recognizedPeople = preview?.duplicateCandidates.filter((item) => item.suggestedPersonId) ?? []
  const possibleDuplicates = preview?.duplicateCandidates.filter((item) => !item.suggestedPersonId) ?? []

  function renderDuplicateChoice(duplicate: GedcomDuplicateCandidate) {
    return (
      <label key={duplicate.sourceId}>
        {duplicate.sourceName} ({duplicate.sourceId})
        <select
          value={duplicateChoices[duplicate.sourceId] ?? ''}
          onChange={(event) => setDuplicateChoices({
            ...duplicateChoices,
            [duplicate.sourceId]: event.target.value
          })}
        >
          <option value="">Bitte entscheiden</option>
          <option value="new">Als neue Person anlegen</option>
          {duplicate.candidates.map((person) => (
            <option key={person.id} value={person.id}>
              Vorhandene Person: {displayName(person)}
              {person.birthDate ? `, ${person.birthDate}` : ''}
              {person.birthPlace ? `, ${person.birthPlace}` : ''}
              {` (${person.id})`}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <>
      <section className="card" aria-labelledby="import-title">
        <h2 id="import-title">GEDCOM importieren</h2>
        <p>Übernimmt einen Stammbaum aus einem anderen Programm. Vor der Übernahme sehen Sie eine Prüfung der Datei.
          {inBrowser && ' Die Datei wird nur in diesem Browser verarbeitet und gespeichert, nicht hochgeladen.'}</p>
        <button type="button" className="primary" onClick={() => check(window.api.selectGedcom)} disabled={importing}>
          GEDCOM-Datei importieren</button>
      </section>
      {proposals.length > 0 && (
        <ProposalList proposals={proposals} disabled={importing}
          onCheck={({ id }) => check(() => window.api.checkAiProposal(id))} onDiscard={discardProposal} />
      )}
      {preview && (
        <section className="import-panel" aria-labelledby="preview-title">
          <h2 id="preview-title">Importprüfung</h2>
          {preview.proposal ? <ProposalContent proposal={preview.proposal} /> : <>
          <p>
            Achtung: Der Import übernimmt Namen, Geschlecht, Lebensereignisse, Merkmale und
            Familienbeziehungen mit Notizen und Quellen, {inBrowser
              ? 'aber keine Medien' : 'von Medien nur Titel, Notiz und Dateipfad'}. Archive,
            Zeugen, Namenszusätze und Notizen zu Orten zeigt die App nicht an. Sie bleiben in der gespeicherten
            Originaldatei erhalten{inBrowser ? '.' : ' und werden beim Export nach Möglichkeit weitergegeben.'}{' '}
            Bitte die Originaldatei zusätzlich aufbewahren.
            Gleiche Namen müssen vor dem Import geprüft werden.
          </p>
          <dl>
            <dt>Datei</dt><dd>{preview.fileName}</dd>
            <dt>GEDCOM-Version</dt><dd>{preview.summary.version}</dd>
            <dt>Personen</dt><dd>{preview.summary.people}</dd>
            <dt>Familien</dt><dd>{preview.summary.families}</dd>
            <dt>Quellen</dt><dd>{preview.summary.sources}</dd>
            <dt>Medien</dt><dd>{preview.summary.media}</dd>
            <dt>Dateigröße</dt><dd>{Math.ceil(preview.fileSize / 1024)} KB</dd>
            <dt>Zusätzlich erkannte Tags</dt>
            <dd>{preview.summary.unsupportedTags.length
              ? preview.summary.unsupportedTags.join(', ')
              : 'keine weiteren Tags erkannt; dies bestätigt keinen vollständigen Import'}</dd>
          </dl>
          </>}
          {preview.summary.looseNotes > 0 && (
            <p>
              {preview.summary.looseNotes === 1
                ? '1 Notiz ist in der Datei mit keiner Person, Familie oder anderen Angabe verknüpft. Die App zeigt sie nicht an.'
                : `${preview.summary.looseNotes} Notizen sind in der Datei mit keiner Person, Familie oder anderen Angabe verknüpft. Die App zeigt sie nicht an.`}
              {!inBrowser && ` Beim Export ${preview.summary.looseNotes === 1 ? 'wird' : 'werden'} sie weitergegeben, wenn keine Personen ausgelassen oder ersetzt werden.`}
            </p>
          )}
          {preview.duplicateCandidates.length > 0 && (
            <p>
              Vorhandene Angaben werden nicht überschrieben. Bereits vorhandene Beziehungen bleiben
              unverändert; abweichende Angaben werden nicht übernommen.
            </p>
          )}
          {recognizedPeople.length > 0 && (
            <details>
              <summary>
                {preview.proposal
                  ? `Von der KI genannte vorhandene Personen: ${recognizedPeople.length} (prüfen oder ändern)`
                  : `${recognizedPeople.length} Personen aus einem früheren Import wiedererkannt und mit den vorhandenen Personen verbunden (prüfen oder ändern)`}
              </summary>
              {recognizedPeople.map(renderDuplicateChoice)}
            </details>
          )}
          {possibleDuplicates.length > 0 && (
            <div>
              <h3>Mögliche Dubletten</h3>
              <p>Wählen Sie für jede Person, ob sie neu angelegt oder mit einer vorhandenen Person verbunden wird.</p>
              {possibleDuplicates.map(renderDuplicateChoice)}
            </div>
          )}
          {preview.referenceIssues.length > 0 && (
            <div role="alert">
              <p>
                {preview.referenceIssues.length} nicht auflösbare Referenzen.
                Bei einem Teilimport werden Beziehungen betroffener Familien ausgelassen.
              </p>
              <ul>
                {preview.referenceIssues.map((issue) => (
                  <li key={`${issue.lineNumber}-${issue.tag}`}>
                    Zeile {issue.lineNumber}: {issue.recordId}, {issue.tag} → {issue.targetId || '(leer)'}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="actions">
            <button type="button" onClick={() => setPreview(null)}>Abbrechen</button>
            <button type="button" className="primary" onClick={confirmImport}
              disabled={importing || preview.duplicateCandidates.some((item) => !duplicateChoices[item.sourceId])}>
              {importing ? 'Wird übernommen...' : preview.referenceIssues.length
                ? 'Teilimport mit ausgelassenen Beziehungen bestätigen'
                : 'Import bestätigen'}
            </button>
          </div>
        </section>
      )}
      {report && (
        <section className="import-report" aria-labelledby="report-title">
          <h2 id="report-title">Importbericht</h2>
          <p>
            {report.importedPeople} Personen neu angelegt; {report.linkedPeople} mit
            vorhandenen Personen verknüpft. Vorhandene Personen wurden nicht überschrieben.
          </p>
          {report.referenceIssues > 0 && (
            <p>
              {report.referenceIssues} Referenzen konnten nicht aufgelöst werden;
              Beziehungen von {report.skippedFamilies} betroffenen Familien wurden ausgelassen.
            </p>
          )}
          {report.skippedRelationships > 0 && (
            <p>{report.skippedRelationships} bereits vorhandene Beziehungen wurden unverändert beibehalten.</p>
          )}
          {report.unsupportedTags.length > 0 && (
            <p>Weitere erkannte Tags:
              {' '}{report.unsupportedTags.join(', ')}</p>
          )}
        </section>
      )}
    </>
  )
}
