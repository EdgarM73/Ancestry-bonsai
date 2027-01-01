import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { factLabels, formatCitation, missingTitleMessage, partnerFacts, personFacts, qualityLabels } from '../../shared/source'
import type { CitableDetail } from '../../shared/details'
import type { Citation, CitedFact, Repository, Source, SourceRecords } from '../../shared/types'
import { paginate } from '../../shared/paging'
import { FormActions, TextField, useSave } from './forms'
import type { OnChanged } from './forms'
import { NotesField } from './Notes'
import { matchesQuery, Pager, SearchField } from './Paging'
import { MediaAt } from './MediaAt'
import { useEditing } from './permissions'
import { repositoryLabel } from './Repositories'

interface CitationFormProps {
  citation: Citation
  sources: Source[]
  facts: CitedFact[]
  details: CitableDetail[]
  onChanged: OnChanged
  onClose: () => void
}

const newSource = 'new'

function CitationForm({ citation, sources, facts, details, onChanged, onClose }: CitationFormProps) {
  const [draft, setDraft] = useState(citation)
  const [sourceId, setSourceId] = useState(citation.sourceId || (sources.length === 0 ? newSource : ''))
  const [title, setTitle] = useState('')
  const { error, saving, run } = useSave()
  const change = (changes: Partial<Citation>): void => setDraft({ ...draft, ...changes })

  const save = (): Promise<void> => run(async () => {
    if (!sourceId) throw new Error('Bitte eine Quelle auswählen.')
    let id = sourceId
    if (sourceId === newSource) {
      if (!title.trim()) throw new Error(missingTitleMessage)
      id = (await window.api.saveSource({ id: '', title })).id
      // Schlägt der Beleg danach fehl, legt ein zweiter Versuch die Quelle nicht noch einmal an.
      await onChanged('Quelle angelegt')
      setSourceId(id)
    }
    await window.api.saveCitation({ ...draft, sourceId: id })
    await onChanged(citation.id ? 'Beleg geändert' : 'Beleg hinzugefügt')
    onClose()
  })

  return (
    <div className="inline-form" role="group" aria-label={citation.id ? 'Beleg bearbeiten' : 'Beleg hinzufügen'}>
      <div className="form-grid">
        <label className="wide-label">
          Quelle
          <select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
            <option value="">Quelle auswählen</option>
            <option value={newSource}>Neue Quelle anlegen …</option>
            {sources.map((source) => <option key={source.id} value={source.id}>{source.title}</option>)}
          </select>
        </label>
        {sourceId === newSource && <TextField wide label="Titel der neuen Quelle" value={title} onChange={setTitle} />}
        <label>
          Belegte Angabe
          <select value={draft.detailId ?? draft.fact} onChange={(event) => {
            const detail = details.find((entry) => entry.id === event.target.value)
            change({ fact: detail?.fact ?? event.target.value as CitedFact, detailId: detail?.id })
          }}>
            {facts.map((fact) => <option key={fact} value={fact}>{factLabels[fact]}</option>)}
            {details.map((detail) => <option key={detail.id} value={detail.id}>{detail.label}</option>)}
          </select>
        </label>
        <label>
          Verlässlichkeit
          <select value={draft.quality ?? ''}
            onChange={(event) => change({ quality: event.target.value ? Number(event.target.value) : undefined })}>
            <option value="">Keine Angabe</option>
            {qualityLabels.map((label, quality) => <option key={label} value={quality}>{label}</option>)}
          </select>
        </label>
        <TextField label="Fundstelle" value={draft.page} onChange={(page) => change({ page })} />
        <TextField label="Datum des Eintrags" value={draft.date} onChange={(date) => change({ date })} />
        <NotesField label="Wortlaut" value={draft.text ?? ''} onChange={(text) => change({ text })} />
        <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
      </div>
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

interface CitationsProps {
  owner: { personId: string } | { relationshipId: string }
  citations: Citation[] | undefined
  sources: Source[]
  details: CitableDetail[]
  onChanged: OnChanged
  onError: (message: string) => void
}

/** Belege einer Person oder Partnerschaft; bearbeitet wird direkt an Ort und Stelle. */
export function Citations({ owner, citations = [], sources, details, onChanged, onError }: CitationsProps) {
  const [editing, setEditing] = useState<Citation | null>(null)
  const mayEdit = useEditing()

  async function remove(citation: Citation) {
    if (!window.confirm('Diesen Beleg wirklich entfernen? Die Quelle bleibt erhalten.')) return
    try {
      await window.api.deleteCitation(citation.id)
      await onChanged('Beleg entfernt', { kind: 'citation', id: citation.id })
    } catch (error) {
      onError(`Beleg konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  return (
    <>
      {citations.length > 0 && (
        <details className="notes">
          <summary>Belege ({citations.length})</summary>
          {citations.map((citation) => (
            <div key={citation.id}>
              <p>
                {[
                  formatCitation(
                    citation, sources.find((source) => source.id === citation.sourceId),
                    details.find((detail) => detail.id === citation.detailId)?.label
                  ),
                  citation.text, citation.notes
                ].filter(Boolean).join('\n')}
              </p>
              <MediaAt target={{ ...owner, citationId: citation.id }}
                label={sources.find((source) => source.id === citation.sourceId)?.title ?? 'Beleg'} />
              {mayEdit && <>
                <button type="button" className="link-button" onClick={() => setEditing(citation)}>Beleg bearbeiten</button>
                <button type="button" className="link-button" onClick={() => remove(citation)}>Beleg entfernen</button>
              </>}
            </div>
          ))}
        </details>
      )}
      {editing ? (
        <CitationForm key={editing.id} citation={editing} sources={sources}
          facts={'personId' in owner ? personFacts : partnerFacts} details={details}
          onChanged={onChanged} onClose={() => setEditing(null)} />
      ) : mayEdit && (
        <div>
          <button type="button" className="link-button"
            onClick={() => setEditing({ id: '', sourceId: '', fact: 'general', ...owner })}>
            Beleg hinzufügen
          </button>
        </div>
      )}
    </>
  )
}

interface SourceFormProps {
  source: Source
  repositories: Repository[]
  onChanged: OnChanged
  onClose: () => void
}

const newRepository = 'new'

function SourceForm({ source, repositories, onChanged, onClose }: SourceFormProps) {
  const [draft, setDraft] = useState(source)
  const [repositoryName, setRepositoryName] = useState('')
  const { error, saving, run } = useSave()
  const change = (changes: Partial<Source>): void => setDraft({ ...draft, ...changes })

  const save = (): Promise<void> => run(async () => {
    // Unberührt bleibt „repositoryId“ undefined, wenn das Archiv gelöscht ist; dann behält die Quelle den Verweis.
    let { repositoryId } = draft
    if (repositoryId === newRepository) {
      if (!draft.title.trim()) throw new Error(missingTitleMessage)
      repositoryId = (await window.api.saveRepository({ id: '', name: repositoryName })).id
      // Schlägt die Quelle danach fehl, legt ein zweiter Versuch das Archiv nicht noch einmal an.
      await onChanged('Archiv angelegt')
      change({ repositoryId })
    }
    await window.api.saveSource({ ...draft, repositoryId })
    await onChanged(source.id ? 'Quelle geändert' : 'Quelle angelegt')
    onClose()
  })

  return (
    <div className="inline-form" role="group" aria-label={source.id ? 'Quelle bearbeiten' : 'Quelle anlegen'}>
      <div className="form-grid">
        <TextField wide label="Titel" value={draft.title} onChange={(title) => change({ title })} />
        <TextField label="Autor" value={draft.author} onChange={(author) => change({ author })} />
        <TextField label="Kurztitel" value={draft.abbreviation} onChange={(abbreviation) => change({ abbreviation })} />
        <TextField wide label="Veröffentlichung" value={draft.publication}
          onChange={(publication) => change({ publication })} />
        <label>
          Archiv
          <select value={draft.repositoryId ?? ''} onChange={(event) => change({ repositoryId: event.target.value })}>
            <option value="">Kein Archiv</option>
            <option value={newRepository}>Neues Archiv anlegen …</option>
            {repositories.map((entry) => <option key={entry.id} value={entry.id}>{repositoryLabel(entry, repositories)}</option>)}
          </select>
        </label>
        <TextField label="Signatur" value={draft.callNumber} onChange={(callNumber) => change({ callNumber })} />
        {draft.repositoryId === newRepository && (
          <TextField wide label="Name des neuen Archivs" value={repositoryName} onChange={setRepositoryName} />
        )}
        <NotesField label="Text" value={draft.text ?? ''} onChange={(text) => change({ text })} />
        <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
      </div>
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

interface SourceListProps extends SourceRecords {
  repositories: Repository[]
  onOpenRepository: (repositoryId: string) => void
  onShowRepositories: () => void
  deletedCount: number
  onShowDeleted: () => void
  onChanged: OnChanged
  onError: (message: string) => void
}

export function SourceList(
  {
    sources, citations, repositories, onOpenRepository, onShowRepositories, deletedCount, onShowDeleted, onChanged, onError
  }: SourceListProps
) {
  const mayEdit = useEditing()
  /** Leere Kennung beim Anlegen. */
  const [editingId, setEditingId] = useState<string | null>(null)
  const counts = new Map<string, number>()
  for (const { sourceId } of citations) counts.set(sourceId, (counts.get(sourceId) ?? 0) + 1)
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const repositoryOf = new Map(repositories.map((entry) => [entry.id, entry]))
  const found = sources.filter(({ title, author, abbreviation, publication, repositoryId, callNumber }) =>
    matchesQuery(query, [title, author, abbreviation, publication, repositoryOf.get(repositoryId ?? '')?.name, callNumber]))
  const page = paginate(found, pageNumber, 25)
  const close = (): void => setEditingId(null)

  async function remove(source: Source) {
    const count = counts.get(source.id) ?? 0
    const consequence = count === 0 ? ''
      : count === 1 ? ' Ihr Beleg wird ebenfalls entfernt.' : ` Ihre ${count} Belege werden ebenfalls entfernt.`
    if (!window.confirm(`Quelle „${source.title}“ wirklich löschen?${consequence}`)) return
    try {
      await window.api.deleteSource(source.id)
      await onChanged('Quelle gelöscht', { kind: 'source', id: source.id })
    } catch (error) {
      onError(`Quelle konnte nicht gelöscht werden: ${errorMessage(error)}`)
    }
  }

  return (
    <section className="sources-page" aria-labelledby="sources-title">
      <h2 id="sources-title">Quellen ({found.length === sources.length ? sources.length : `${found.length} von ${sources.length}`})</h2>
      {editingId === ''
        ? <SourceForm source={{ id: '', title: '' }} repositories={repositories} onChanged={onChanged} onClose={close} />
        : mayEdit && <button type="button" className="link-button" onClick={() => setEditingId('')}>Quelle anlegen</button>}
      {(mayEdit || repositories.length > 0) && (
        <button type="button" className="link-button" onClick={onShowRepositories}>Archive ({repositories.length})</button>
      )}
      {deletedCount > 0 && (
        <button type="button" className="link-button" onClick={onShowDeleted}>
          Gelöschte Quellen und Belege ({deletedCount})</button>
      )}
      {sources.length > 0 && (
        <>
          <div className="list-tools">
            <SearchField label="Quellen suchen" placeholder="Titel, Autor, Archiv oder Signatur" value={query}
              onChange={(value) => {
                setQuery(value)
                setPageNumber(1)
              }} />
          </div>
          {found.length === 0 && <p>Keine Quelle passt zur Suche.</p>}
          <ul>
            {page.items.map((source) => {
              const repository = repositoryOf.get(source.repositoryId ?? '')
              return <li key={source.id}>
                {editingId === source.id ? (
                  <SourceForm source={source} repositories={repositories} onChanged={onChanged} onClose={close} />
                ) : (
                  <>
                    <div className="entry">
                      <strong>{source.title}</strong>
                      <div className="hint">
                        {[source.author, source.publication, `Belege: ${counts.get(source.id) ?? 0}`]
                          .filter(Boolean).join(' · ')}
                      </div>
                      {(repository || source.callNumber) && (
                        <div className="hint">
                          {repository && <>Archiv:{' '}
                            <button type="button" className="name-button" onClick={() => onOpenRepository(repository.id)}>{repository.name}</button></>}
                          {repository && source.callNumber && ' · '}
                          {source.callNumber && `Signatur: ${source.callNumber}`}
                        </div>
                      )}
                      {(source.text || source.notes) && (
                        <details className="notes">
                          <summary>Text und Notizen</summary>
                          <p>{[source.text, source.notes].filter(Boolean).join('\n\n')}</p>
                        </details>
                      )}
                      <MediaAt target={{ sourceId: source.id }} label={source.title} />
                    </div>
                    {mayEdit && <div className="person-actions">
                      <button type="button" onClick={() => setEditingId(source.id)}>Bearbeiten</button>
                      <button type="button" className="danger" onClick={() => remove(source)}>Löschen</button>
                    </div>}
                  </>
                )}
              </li>
            })}
          </ul>
          <Pager page={page} label="Quellen" onPage={setPageNumber} />
        </>
      )}
    </section>
  )
}
