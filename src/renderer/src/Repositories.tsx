import { useEffect, useRef, useState } from 'react'
import { paginate } from '../../shared/paging'
import type { Citation, Repository, Source } from '../../shared/types'
import { webLink } from '../../shared/web-link'
import { FormActions, TextField, useSave, type OnChanged } from './forms'
import { NotesField } from './Notes'
import { matchesQuery, Pager, SearchField } from './Paging'
import { useEditing } from './permissions'

const countSources = (count: number): string => count === 1 ? '1 Quelle' : `${count} Quellen`

/** Gleichnamige unterscheidet die Anschrift, wie beim Import. */
export function repositoryLabel({ id, name, address }: Repository, all: Repository[]): string {
  const isAmbiguous = address && all.some((other) => other.id !== id && other.name === name)
  return isAmbiguous ? `${name}, ${address.split('\n')[0]}` : name
}

interface RepositoryFormProps {
  repository: Repository
  onChanged: OnChanged
  onClose: () => void
}

function RepositoryForm({ repository, onChanged, onClose }: RepositoryFormProps) {
  const [draft, setDraft] = useState(repository)
  const { error, saving, run } = useSave()
  const change = (changes: Partial<Repository>): void => setDraft({ ...draft, ...changes })

  const save = (): Promise<void> => run(async () => {
    await window.api.saveRepository(draft)
    await onChanged(repository.id ? 'Archiv geändert' : 'Archiv angelegt')
    onClose()
  })

  return (
    <div className="inline-form" role="group" aria-label={repository.id ? 'Archiv bearbeiten' : 'Archiv anlegen'}>
      <div className="form-grid">
        <TextField wide label="Name" value={draft.name} onChange={(name) => change({ name })} />
        <NotesField label="Anschrift" value={draft.address ?? ''} onChange={(address) => change({ address })} />
        <TextField wide label="Webadresse" value={draft.url} onChange={(url) => change({ url })} />
        <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
      </div>
      <p className="hint">Beginnt die Webadresse mit https:// oder http://, lässt sie sich später anklicken.</p>
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

interface RepositoriesPageProps {
  repositories: Repository[]
  sources: Source[]
  deletedCount: number
  onOpen: (repositoryId: string) => void
  onShowDeleted: () => void
  onChanged: OnChanged
}

export function RepositoriesPage({ repositories, sources, deletedCount, onOpen, onShowDeleted, onChanged }: RepositoriesPageProps) {
  const mayEdit = useEditing()
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const counts = new Map<string, number>()
  for (const { repositoryId } of sources) if (repositoryId) counts.set(repositoryId, (counts.get(repositoryId) ?? 0) + 1)
  const found = repositories.filter(({ name, address }) => matchesQuery(query, [name, address]))
  const page = paginate(found, pageNumber, 25)
  return (
    <section className="repositories-page" aria-labelledby="repositories-title">
      <h2 id="repositories-title">Archive ({found.length === repositories.length
        ? repositories.length : `${found.length} von ${repositories.length}`})</h2>
      {creating
        ? <RepositoryForm repository={{ id: '', name: '' }} onChanged={onChanged} onClose={() => setCreating(false)} />
        : mayEdit && <button type="button" className="link-button" onClick={() => setCreating(true)}>Archiv anlegen</button>}
      {deletedCount > 0 && (
        <button type="button" className="link-button" onClick={onShowDeleted}>Gelöschte Archive ({deletedCount})</button>
      )}
      {repositories.length === 0 ? <p>Noch keine Archive eingetragen.</p> : (
        <>
          <div className="list-tools">
            <SearchField label="Archive suchen" placeholder="Name oder Anschrift" value={query}
              onChange={(value) => {
                setQuery(value)
                setPageNumber(1)
              }} />
          </div>
          {found.length === 0 && <p>Kein Archiv passt zur Suche.</p>}
          <ul>
            {page.items.map((repository) => (
              <li key={repository.id}>
                <div className="entry">
                  <button type="button" className="name-button" onClick={() => onOpen(repository.id)}>{repository.name}</button>{' '}
                  <span className="hint">{countSources(counts.get(repository.id) ?? 0)}</span>
                  {repository.address && <div className="hint">{repository.address.split('\n').join(', ')}</div>}
                </div>
              </li>
            ))}
          </ul>
          <Pager page={page} label="Archive" onPage={setPageNumber} />
        </>
      )}
    </section>
  )
}

interface RepositoryPageProps {
  repository: Repository
  /** Alle gezeigten Quellen, auch die anderer Archive. */
  sources: Source[]
  /** Auch Belege ausgeblendeter Personen, wie in der Liste der Quellen. */
  citations: Citation[]
  onDelete: () => void
  onChanged: OnChanged
}

export function RepositoryPage({ repository, sources, citations, onDelete, onChanged }: RepositoryPageProps) {
  const mayEdit = useEditing()
  const [editing, setEditing] = useState(false)
  const [pageNumber, setPageNumber] = useState(1)
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const editButton = useRef<HTMLButtonElement>(null)
  const closed = useRef(false)
  useEffect(() => {
    if (!editing && closed.current) editButton.current?.focus()
    closed.current = false
  }, [editing])
  const { name, address, url, notes } = repository
  const link = webLink(url)
  const kept = sources.filter(({ repositoryId }) => repositoryId === repository.id)
  const page = paginate(kept, pageNumber, 25)
  return (
    <section className="repositories-page" aria-labelledby="repository-title">
      <div className="page-heading">
        <h2 id="repository-title">{name}</h2>
        {mayEdit && !editing && (
          <div className="person-actions">
            <button type="button" ref={editButton} onClick={() => setEditing(true)}>Bearbeiten</button>
            <button type="button" className="danger" onClick={onDelete}>Löschen</button>
          </div>
        )}
      </div>
      {editing ? (
        <RepositoryForm repository={repository} onChanged={onChanged} onClose={() => {
          closed.current = true
          setEditing(false)
        }} />
      ) : (
        <>
          {address && <p className="multiline">{address}</p>}
          {url && <p className="multiline">{link ? <a className="link-button in-text" href={link} target="_blank" rel="noopener noreferrer">{url}</a> : url}</p>}
          {notes && <p className="multiline">{notes}</p>}
        </>
      )}
      <h3>Quellen ({kept.length})</h3>
      {kept.length === 0 ? <p>Keine Quelle nennt dieses Archiv.</p> : (
        <>
          <ul>
            {page.items.map(({ id, title, author, callNumber }) => (
              <li key={id}>
                <div className="entry">
                  <strong>{title}</strong>
                  <div className="hint">
                    {[callNumber && `Signatur: ${callNumber}`, author, `Belege: ${citations.filter(({ sourceId }) => sourceId === id).length}`]
                      .filter(Boolean).join(' · ')}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pager page={page} label="Quellen" onPage={setPageNumber} />
        </>
      )}
    </section>
  )
}
