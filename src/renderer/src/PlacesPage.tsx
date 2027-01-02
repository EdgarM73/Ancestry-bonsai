import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { formatPlace, shortenDate } from '../../shared/life-event'
import { osmLink, osmSearchLink } from '../../shared/map'
import { paginate } from '../../shared/paging'
import { displayName } from '../../shared/person-name'
import { formatCoordinates, isInsideItself, parentChain, parentsOf } from '../../shared/place-details'
import { placeKey, similarPlaces, type KnownPlace, type PlaceChange, type PlaceEntry } from '../../shared/places'
import type { FormerPlaceName, PlaceDetails } from '../../shared/types'
import type { OnChanged } from './forms'
import { matchesQuery, Pager, SearchField } from './Paging'
import { useEditing } from './permissions'
import { countEvents, hiddenEntries, renameQuestion } from './place-texts'
import { PlaceMap } from './PlaceMap'
import { PlaceDetailsForm } from './PlaceDetailsForm'
import { PlaceInput } from './PlaceInput'
import { toggled } from './selection'

const perPage = 50

export interface PlaceListState {
  query: string
  similarOnly: boolean
  page: number
  view: 'list' | 'map'
}
export const initialPlaceList: PlaceListState = { query: '', similarOnly: false, page: 1, view: 'list' }

const formerName = ({ name, period }: FormerPlaceName): string => period ? `${name} (${period})` : name

interface PlacesPageProps {
  /** Auch übergeordnete Orte, an denen selbst nichts geschah. */
  places: KnownPlace[]
  details: PlaceDetails[]
  state: PlaceListState
  onState: (state: PlaceListState) => void
  onOpen: (name: string) => void
  onOpenPerson: (personId: string) => void
}

export function PlacesPage({ places, details, state, onState, onOpen, onOpenPerson }: PlacesPageProps) {
  const similar = useMemo(() => similarPlaces(places.map(({ name }) => name)), [places])
  const { query } = state
  const similarOnly = state.similarOnly && similar.size > 0
  const parents = useMemo(() => parentsOf(details), [details])
  const formerNames = useMemo(() => new Map(details.map(({ name, otherNames }) => [name, otherNames ?? []])), [details])
  const found = places.filter(({ name }) => (!similarOnly || similar.has(name)) && (!query.trim()
    || matchesQuery(query.trim(), [name, ...parentChain(name, parents), ...(formerNames.get(name) ?? []).map((former) => former.name)])))
  const page = paginate(found, state.page, perPage)
  return (
    <section className="places-page" aria-labelledby="places-title">
      <h2 id="places-title">Orte ({found.length < places.length ? `${found.length} von ${places.length}` : places.length})</h2>
      {places.length === 0 ? <p>Noch keine Orte eingetragen.</p> : (
        <>
          <div className="list-tools">
            <label>
              Ansicht
              <select value={state.view} onChange={(event) => onState({ ...state, view: event.target.value as PlaceListState['view'] })}>
                <option value="list">Liste</option>
                <option value="map">Karte</option>
              </select>
            </label>
            <SearchField label="Orte suchen" placeholder="Name, auch früherer" value={query}
              onChange={(query) => onState({ ...state, query, page: 1 })} />
            {similar.size > 0 && (
              <label className="checkbox-label">
                <input type="checkbox" checked={similarOnly}
                  onChange={(event) => onState({ ...state, similarOnly: event.target.checked, page: 1 })} />
                Nur mit ähnlicher Schreibweise ({similar.size})
              </label>
            )}
          </div>
          {found.length === 0 ? <p>Kein Ort passt zur Suche.</p> : state.view === 'map' ? (
            <PlaceMap places={found} details={details} onOpen={onOpen} onOpenPerson={onOpenPerson} />
          ) : (
            <ul>
              {page.items.map(({ name, entries }) => {
                const chain = parentChain(name, parents)
                const former = formerNames.get(name) ?? []
                return <li key={name}>
                  <div className="entry">
                    <button type="button" className="name-button" onClick={() => onOpen(name)}>{name}</button>{' '}
                    <span className="hint">{countEvents(entries.length)}</span>
                    {chain.length > 0 && <div className="hint">Liegt in: {chain.join(' › ')}</div>}
                    {former.length > 0 && <div className="hint">Frühere Namen: {former.map(formerName).join(', ')}</div>}
                    {similar.has(name) && <div className="hint">Ähnliche Schreibweise: {listShort(similar.get(name)!)}</div>}
                  </div>
                </li>
              })}
            </ul>
          )}
          {state.view === 'list' && <Pager page={page} label="Orte" onPage={(next) => onState({ ...state, page: next })} />}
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
  /** Auch übergeordnete Orte, an denen selbst nichts geschah. */
  places: KnownPlace[]
  details: PlaceDetails[]
  /** Einträge ausgeblendeter privater Personen an diesem Ort. */
  hiddenCount: number
  syncing: boolean
  onOpen: (name: string) => void
  onOpenPerson: (personId: string) => void
  /** Liefert, ob gespeichert wurde; meldet einen Fehler selbst. */
  onRename: (changes: PlaceChange[], to: string) => Promise<boolean>
  onChanged: OnChanged
  /** Für die Tests. */
  initialForm?: PlaceForm
}

type PlaceForm = 'details' | 'rename'

export function PlacePage(
  { name, places, details, hiddenCount, syncing, onOpen, onOpenPerson, onRename, onChanged, initialForm }: PlacePageProps
) {
  const editing = useEditing()
  const [form, setForm] = useState(initialForm)
  const similar = useMemo(() => similarPlaces(places.map((place) => place.name)).get(name) ?? [], [places, name])
  const [pageNumber, setPageNumber] = useState(1)
  const place = places.find((place) => place.name === name)
  const entries = place?.entries ?? []
  const parents = useMemo(() => parentsOf(details), [details])
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const buttons = { details: useRef<HTMLButtonElement>(null), rename: useRef<HTMLButtonElement>(null) }
  const closed = useRef<PlaceForm>(undefined)
  useEffect(() => {
    if (!form && closed.current) buttons[closed.current].current?.focus()
    closed.current = undefined
  }, [form])
  const close = (): void => {
    closed.current = form
    setForm(undefined)
  }
  if (!place) {
    return (
      <section aria-labelledby="place-title">
        <h2 id="place-title">{name}</h2>
        <p>{hiddenCount > 0 ? hiddenEntries(hiddenCount) : 'Dieser Ort ist nirgends mehr eingetragen.'}</p>
      </section>
    )
  }
  const page = paginate(entries, pageNumber, perPage)
  const own = details.find((entry) => entry.name === name)
  const chain = parentChain(name, parents)
  const inside = places.filter((other) => other.name !== name && parents.get(other.name) === name)
  const coordinates = own ? formatCoordinates(own) : ''
  const link = (other: string) => <button type="button" className="link-button in-text" onClick={() => onOpen(other)}>{other}</button>
  return (
    <section className="places-page" aria-labelledby="place-title">
      <div className="page-heading">
        <h2 id="place-title">{name}{entries.length > 0 && ` (${entries.length})`}</h2>
        {editing && !form && (
          <div className="person-actions">
            <button type="button" ref={buttons.details} onClick={() => setForm('details')}>Angaben bearbeiten</button>
            {entries.length > 0 && (
              <button type="button" ref={buttons.rename} onClick={() => setForm('rename')}>Schreibweise ändern</button>
            )}
          </div>
        )}
      </div>
      {form === 'details' ? <PlaceDetailsForm details={own ?? { name }} onChanged={onChanged} onClose={close} /> : (
        <>
          {chain.length > 0 && <p>Liegt in: {chain.map((other, index) => <Fragment key={other}>{index > 0 && ' › '}{link(other)}</Fragment>)}</p>}
          {editing && isInsideItself(name, parents) && (
            <p className="hint">Dieser Ort liegt über seinen übergeordneten Ort in sich selbst. Bitte einen anderen angeben.</p>
          )}
          {own?.otherNames && <p>Frühere Namen: {own.otherNames.map(formerName).join(', ')}</p>}
          {coordinates && <p>Koordinaten: {coordinates}</p>}
          {own?.latitude !== undefined && own.longitude !== undefined
            ? <OsmLink href={osmLink(own.latitude, own.longitude)} sends="die Koordinaten">In OpenStreetMap öffnen</OsmLink>
            : editing && <OsmLink href={osmSearchLink(name)} sends="den Ortsnamen">In OpenStreetMap suchen</OsmLink>}
          {own?.notes && <p className="multiline">{own.notes}</p>}
        </>
      )}
      {inside.length > 0 && (
        <p>Darin liegen: {inside.map((other, index) => <Fragment key={other.name}>{index > 0 && ', '}{link(other.name)}</Fragment>)}</p>
      )}
      {similar.length > 0 && (
        <p>Ähnliche Schreibweise:{' '}
          {similar.map((other) => (
            <Fragment key={other}><button type="button" className="link-button" onClick={() => onOpen(other)}>{other}</button>{' '}</Fragment>
          ))}
        </p>
      )}
      {hiddenCount > 0 && <p className="hint">{hiddenEntries(hiddenCount)}</p>}
      {form === 'rename' ? (
        <RenameForm key="form" name={name} entries={entries} places={places} syncing={syncing} onRename={onRename}
          onClose={close} />
      ) : entries.length === 0 ? hiddenCount === 0 && <p>An diesem Ort selbst ist kein Ereignis eingetragen.</p> : (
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

/** Öffnet im Browser; erst dieser Klick überträgt etwas, und das steht dabei. */
function OsmLink({ href, sends, children }: { href: string; sends: string; children: string }) {
  return (
    <p>
      <a className="link-button in-text" href={href} target="_blank" rel="noopener noreferrer">{children}</a>{' '}
      <span className="hint">Überträgt {sends} an openstreetmap.org.</span>
    </p>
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
