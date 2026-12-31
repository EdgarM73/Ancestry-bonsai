import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { formatPlace, shortenDate } from '../../shared/life-event'
import { paginate } from '../../shared/paging'
import { displayName } from '../../shared/person-name'
import { placeKey, similarPlaces, type KnownPlace, type PlaceChange, type PlaceEntry } from '../../shared/places'
import { matchesQuery, Pager, SearchField } from './Paging'
import { useEditing } from './permissions'
import { hiddenEntries, renameQuestion } from './place-texts'
import { PlaceInput } from './PlaceInput'
import { toggled } from './selection'

const perPage = 50

export interface PlaceListState {
  query: string
  similarOnly: boolean
  page: number
}
export const initialPlaceList: PlaceListState = { query: '', similarOnly: false, page: 1 }

interface PlacesPageProps {
  places: KnownPlace[]
  state: PlaceListState
  onState: (state: PlaceListState) => void
  onOpen: (name: string) => void
}

export function PlacesPage({ places, state, onState, onOpen }: PlacesPageProps) {
  const similar = useMemo(() => similarPlaces(places.map(({ name }) => name)), [places])
  const { query } = state
  const similarOnly = state.similarOnly && similar.size > 0
  const found = places.filter(({ name }) => (!similarOnly || similar.has(name))
    && (!query.trim() || matchesQuery(query.trim(), [name])))
  const page = paginate(found, state.page, perPage)
  return (
    <section className="places-page" aria-labelledby="places-title">
      <h2 id="places-title">Orte ({found.length < places.length ? `${found.length} von ${places.length}` : places.length})</h2>
      {places.length === 0 ? <p>Noch keine Orte eingetragen.</p> : (
        <>
          <div className="list-tools">
            <SearchField label="Orte suchen" placeholder="Name des Ortes" value={query}
              onChange={(query) => onState({ ...state, query, page: 1 })} />
            {similar.size > 0 && (
              <label className="checkbox-label">
                <input type="checkbox" checked={similarOnly}
                  onChange={(event) => onState({ ...state, similarOnly: event.target.checked, page: 1 })} />
                Nur mit ähnlicher Schreibweise ({similar.size})
              </label>
            )}
          </div>
          {found.length === 0 ? <p>Kein Ort passt zur Suche.</p> : (
            <ul>
              {page.items.map(({ name, entries }) => (
                <li key={name}>
                  <div className="entry">
                    <button type="button" className="name-button" onClick={() => onOpen(name)}>{name}</button>{' '}
                    <span className="hint">{entries.length === 1 ? '1 Ereignis' : `${entries.length} Ereignisse`}</span>
                    {similar.has(name) && <div className="hint">Ähnliche Schreibweise: {listShort(similar.get(name)!)}</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Pager page={page} label="Orte" onPage={(next) => onState({ ...state, page: next })} />
        </>
      )}
    </section>
  )
}

const shownSimilar = 5
const listShort = (names: string[]): string => names.slice(0, shownSimilar).map((name) => `„${name}“`).join(', ')
  + (names.length > shownSimilar ? ` und ${names.length - shownSimilar} weitere` : '')

interface PlacePageProps {
  name: string
  places: KnownPlace[]
  /** Einträge ausgeblendeter privater Personen an diesem Ort. */
  hiddenCount: number
  syncing: boolean
  onOpen: (name: string) => void
  onOpenPerson: (personId: string) => void
  /** Liefert, ob gespeichert wurde; meldet einen Fehler selbst. */
  onRename: (changes: PlaceChange[], to: string) => Promise<boolean>
  /** Für die Tests. */
  initiallyRenaming?: boolean
}

export function PlacePage({ name, places, hiddenCount, syncing, onOpen, onOpenPerson, onRename, initiallyRenaming = false }: PlacePageProps) {
  const editing = useEditing()
  const [renaming, setRenaming] = useState(initiallyRenaming)
  const similar = useMemo(() => similarPlaces(places.map((place) => place.name)).get(name) ?? [], [places, name])
  const [pageNumber, setPageNumber] = useState(1)
  const entries = places.find((place) => place.name === name)?.entries ?? []
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const startButton = useRef<HTMLButtonElement>(null)
  const cancelled = useRef(false)
  useEffect(() => {
    if (!renaming && cancelled.current) startButton.current?.focus()
    cancelled.current = false
  }, [renaming])
  if (entries.length === 0) {
    return (
      <section aria-labelledby="place-title">
        <h2 id="place-title">{name}</h2>
        <p>{hiddenCount > 0 ? hiddenEntries(hiddenCount) : 'Dieser Ort ist nirgends mehr eingetragen.'}</p>
      </section>
    )
  }
  const page = paginate(entries, pageNumber, perPage)
  return (
    <section className="places-page" aria-labelledby="place-title">
      <div className="page-heading">
        <h2 id="place-title">{name} ({entries.length})</h2>
        {editing && !renaming && (
          <div className="person-actions">
            <button type="button" ref={startButton} onClick={() => setRenaming(true)}>Schreibweise ändern</button>
          </div>
        )}
      </div>
      {similar.length > 0 && (
        <p>Ähnliche Schreibweise:{' '}
          {similar.map((other) => (
            <Fragment key={other}><button type="button" className="link-button" onClick={() => onOpen(other)}>{other}</button>{' '}</Fragment>
          ))}
        </p>
      )}
      {hiddenCount > 0 && <p className="hint">{hiddenEntries(hiddenCount)}</p>}
      {renaming ? (
        <RenameForm key="form" name={name} entries={entries} places={places} syncing={syncing} onRename={onRename}
          onClose={() => {
            cancelled.current = true
            setRenaming(false)
          }} />
      ) : (
        <Fragment key="list">
          <ul>
            {page.items.map((entry) => (
              <li key={placeKey(entry)}><EntryText entry={entry} name={name} onOpenPerson={onOpenPerson} /></li>
            ))}
          </ul>
          <Pager page={page} label="Ereignisse" onPage={setPageNumber} />
        </Fragment>
      )}
    </section>
  )
}

/** Ohne „onOpenPerson“ stehen die Namen als Text da, damit im Formular nichts wegführt. */
function EntryText({ entry, name, onOpenPerson }: { entry: PlaceEntry; name: string; onOpenPerson?: (personId: string) => void }) {
  return (
    <div className="entry">
      {entry.date ? shortenDate(entry.date) : 'Ohne Datum'} · {entry.label}{' '}
      {entry.people.map((person, index) => (
        <Fragment key={person.id}>{index > 0 && ' und '}
          {onOpenPerson
            ? <button type="button" className="name-button" onClick={() => onOpenPerson(person.id)}>{displayName(person)}</button>
            : <strong>{displayName(person)}</strong>}</Fragment>
      ))}
      {entry.accuracy && <span className="hint"> {formatPlace(name, entry.accuracy)}</span>}
    </div>
  )
}

interface RenameFormProps extends Pick<PlacePageProps, 'name' | 'places' | 'syncing' | 'onRename'> {
  entries: PlaceEntry[]
  onClose: () => void
}

function RenameForm({ name, entries, places, syncing, onRename, onClose }: RenameFormProps) {
  const [draft, setDraft] = useState(name)
  /** Abgewählte statt ausgewählte: Alle Einträge sind anfangs dabei. */
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const input = useRef<HTMLDivElement>(null)
  useEffect(() => input.current?.querySelector('input')?.focus(), [])
  const chosen = entries.filter((entry) => !excluded.has(placeKey(entry)))
  const page = paginate(entries, pageNumber, perPage)

  async function save() {
    const to = draft.trim()
    if (!to || to === name) {
      setProblem(to ? 'Bitte eine andere Schreibweise angeben.' : 'Bitte eine Schreibweise angeben.')
      input.current?.querySelector('input')?.focus()
      return
    }
    setProblem('')
    const existing = places.find((place) => place.name === to)?.entries.length ?? 0
    if (!window.confirm(renameQuestion({ from: name, to, count: chosen.length, existing, syncing }))) return
    setBusy(true)
    const saved = await onRename(chosen.map(({ kind, id, place }) => ({ kind, id, from: place, to })), to)
    if (!saved) setBusy(false)
  }

  return (
    <div className="inline-form" role="group" aria-label="Schreibweise ändern">
      <div ref={input} className="form-grid">
        <label>
          Neue Schreibweise
          <PlaceInput value={draft} onChange={(place) => {
            setDraft(place)
            setProblem('')
          }} />
        </label>
      </div>
      {problem && <p role="alert" className="field-error">{problem}</p>}
      <p className="hint">Geändert wird nur der Ort der ausgewählten Einträge. Datum, Genauigkeit und Notizen bleiben.</p>
      <div className="person-actions">
        <button type="button" disabled={busy || excluded.size === 0} onClick={() => setExcluded(new Set())}>Alle {entries.length} auswählen</button>
        <button type="button" disabled={busy || chosen.length === 0} onClick={() => setExcluded(new Set(entries.map(placeKey)))}>Auswahl aufheben</button>
        <button type="button" disabled={busy} onClick={onClose}>Abbrechen</button>
      </div>
      <ul className="selecting">
        {page.items.map((entry) => {
          const key = placeKey(entry)
          return (
            <li key={key}>
              <label className="select-box">
                <input type="checkbox" checked={!excluded.has(key)} disabled={busy}
                  aria-label={`${entry.label}, ${entry.people.map(displayName).join(' und ')} auswählen`}
                  onChange={() => setExcluded(toggled(excluded, key))} />
              </label>
              <EntryText entry={entry} name={name} />
            </li>
          )
        })}
      </ul>
      <Pager page={page} label="Ereignisse" onPage={setPageNumber} />
      <div className="selection-bar">
        <span role="status">{chosen.length} von {entries.length} ausgewählt</span>
        <button type="button" className="primary" disabled={busy || chosen.length === 0} onClick={() => void save()}>Schreibweise ändern …</button>
      </div>
    </div>
  )
}
