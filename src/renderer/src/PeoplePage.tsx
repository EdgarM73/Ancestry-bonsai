import { useMemo } from 'react'
import { formatPlace } from '../../shared/life-event'
import { displayName, listName } from '../../shared/person-name'
import { paginate } from '../../shared/paging'
import { countFilters, emptyFilter, filterEvents, findPeople } from '../../shared/person-filter'
import type { FilterRecords, PersonFilter } from '../../shared/person-filter'
import { countLastNames, sortPeople } from '../../shared/person-search'
import type { PersonSort } from '../../shared/person-search'
import { pageSizes } from '../../shared/settings'
import type { Person, Relationship, SavedFilter } from '../../shared/types'
import { Pager, SearchField } from './Paging'
import { useEditing } from './permissions'
import { SavedFilters } from './SavedFilters'
import { useSimilar } from './useSimilar'

export interface PeopleListState {
  filter: PersonFilter
  sort: PersonSort
  size: number
  page: number
  showFilters: boolean
  /** Zeigt statt der sicheren Treffer die Personen, bei denen offen ist, ob sie im gesuchten Zeitraum lebten. */
  showPerhaps: boolean
}

export const initialPeopleList: PeopleListState =
  { filter: emptyFilter, sort: 'lastName', size: 25, page: 1, showFilters: false, showPerhaps: false }

interface PeoplePageProps {
  people: Person[]
  relationships: Relationship[]
  /** Für Filter nach Belegen, Bildern und fehlenden Eltern. */
  records?: Partial<FilterRecords>
  state: PeopleListState
  onState: (state: PeopleListState) => void
  onOpen: (personId: string) => void
  onCreate: () => void
  deletedCount: number
  onShowDeleted: () => void
  /** Gelöschte Ereignisse und Beteiligte. */
  deletedEventCount?: number
  onShowDeletedEvents?: () => void
  /** Öffnet die Prüfung des ganzen Bestands. */
  onCheck?: () => void
  onStatistics: () => void
  onPlaces: () => void
  /** Offene Aufgaben; der Knopf fehlt beim Ansehen. */
  openTaskCount?: number
  onTasks?: () => void
  savedFilters?: SavedFilter[]
  /** Fehlt, wenn es niemanden gibt, für den sich Filter speichern lassen. */
  onSaveFilters?: (saved: SavedFilter[], message: string) => Promise<boolean>
}

export function PeoplePage({ people, relationships, records, state, onState, onOpen, onCreate, ...props }: PeoplePageProps) {
  const editing = useEditing()
  const { filter, sort, size, showFilters } = state
  const lastNames = useMemo(() => countLastNames(people), [people])
  const [birthPlaces, allPlaces] = useMemo(() => {
    const listed = (places: Array<string | undefined>): string[] =>
      [...new Set(places.map((place) => place?.trim() ?? ''))].filter(Boolean).sort()
    const births = people.map(({ birthPlace }) => birthPlace)
    const events = [...people, ...relationships].flatMap(({ events }) => events ?? [])
    return [listed(births), listed([
      ...births, ...people.map(({ death }) => death?.place), ...events.map(({ place }) => place),
      ...relationships.flatMap(({ marriage, divorce }) => [marriage?.place, divorce?.place])
    ])]
  }, [people, relationships])
  const { found, perhaps } = useMemo(() => {
    const result = findPeople(people, relationships, filter, records)
    return { found: sortPeople(result.found, sort), perhaps: sortPeople(result.perhaps, sort) }
  }, [people, relationships, records, filter, sort])
  // Beim Tippen ändert sich nur der Suchtext; dann bleibt das Verzeichnis der Namen gültig.
  const filterKey = JSON.stringify({ ...filter, query: '' })
  const allowed = useMemo(
    () => findPeople(people, relationships, { ...filter, query: '' }, records).found, [people, relationships, records, filterKey])
  const similar = useSimilar(allowed, filter.query)
  const showPerhaps = state.showPerhaps && perhaps.length > 0
  const page = paginate(showPerhaps ? perhaps : found, state.page, size)
  const filterCount = countFilters(filter)
  const limited = filterCount > 0 || Boolean(filter.query.trim())
  const branchPerson = filter.branch && people.find((person) => person.id === filter.branch?.personId)

  const choose = (next: PersonFilter): void => onState({ ...state, filter: next, page: 1, showPerhaps: false })
  const change = (changes: Partial<PersonFilter>): void =>
    choose({ ...filter, ...changes })
  const reset = (): void => choose(emptyFilter)

  return (
    <section aria-label="Personen">
      <div className="page-heading">
        <h2>Personen ({limited ? `${showPerhaps ? `vielleicht ${perhaps.length}` : found.length} von ${people.length}` : people.length})</h2>
        <div className="person-actions">
          {props.deletedCount > 0 && (
            <button type="button" onClick={props.onShowDeleted}>Entfernte Personen ({props.deletedCount})</button>
          )}
          {Boolean(props.deletedEventCount) && (
            <button type="button" onClick={props.onShowDeletedEvents}>Gelöschte Ereignisse ({props.deletedEventCount})</button>
          )}
          {people.length > 0 && <button type="button" onClick={props.onPlaces}>Orte</button>}
          {people.length > 0 && <button type="button" onClick={props.onStatistics}>Statistik</button>}
          {editing && props.onTasks && (
            <button type="button" onClick={props.onTasks}>Aufgaben ({props.openTaskCount ?? 0})</button>
          )}
          {editing && props.onCheck && people.length > 0 && (
            <button type="button" onClick={props.onCheck}>Bestand prüfen</button>
          )}
          {editing && <button type="button" className="primary" onClick={onCreate}>Person anlegen</button>}
        </div>
      </div>
      {people.length === 0 ? <p>Noch keine Personen vorhanden.</p> : (
        <>
          <div className={`list-tools people-tools ${showFilters ? 'open' : ''}`}>
            <SearchField label="Personen suchen" placeholder="Name, Geburtsort oder Datum" value={filter.query}
              onChange={(query) => change({ query })} />
            <label>
              Nachname
              <select value={filter.lastName} onChange={(event) => change({ lastName: event.target.value })}>
                <option value="">Alle</option>
                {lastNames.map(([name, count]) => <option key={name} value={name}>{name} ({count})</option>)}
              </select>
            </label>
            <label>
              Sortieren nach
              <select value={sort}
                onChange={(event) => onState({ ...state, sort: event.target.value as PersonSort, page: 1 })}>
                <option value="lastName">Nachname</option>
                <option value="firstName">Vorname</option>
                <option value="birthYear">Geburtsjahr</option>
              </select>
            </label>
            <label>
              Je Seite
              <select value={size}
                onChange={(event) => onState({ ...state, size: Number(event.target.value), page: 1 })}>
                {pageSizes.map((count) => <option key={count}>{count}</option>)}
              </select>
            </label>
            <button type="button" aria-expanded={showFilters} aria-controls="person-filters"
              onClick={() => onState({ ...state, showFilters: !showFilters })}>
              <span className="wide-only">Weitere Filter</span><span className="narrow-only">Filter</span>
              {filterCount > 0 && ` (${filterCount} aktiv)`}
            </button>
            {limited && <button type="button" onClick={reset}>Filter zurücksetzen</button>}
          </div>
          {showFilters && (
            <div id="person-filters" className="filter-panel people-filters">
            <fieldset>
              <legend>Person</legend>
              <label>
                Geboren ab Jahr
                <input inputMode="numeric" value={filter.bornFrom}
                  onChange={(event) => change({ bornFrom: event.target.value })} />
              </label>
              <label>
                Geboren bis Jahr
                <input inputMode="numeric" value={filter.bornTo}
                  onChange={(event) => change({ bornTo: event.target.value })} />
              </label>
              <label>
                Geburtsort
                <input list="birth-places" value={filter.birthPlace}
                  onChange={(event) => change({ birthPlace: event.target.value })} />
                <datalist id="birth-places">{birthPlaces.map((place) => <option key={place} value={place} />)}</datalist>
              </label>
              <label>
                Lebte im Jahr
                <input inputMode="numeric" value={filter.livedFrom}
                  onChange={(event) => change({ livedFrom: event.target.value })} />
              </label>
              <label>
                Lebte bis Jahr
                <input inputMode="numeric" placeholder="nur für einen Zeitraum" value={filter.livedTo}
                  onChange={(event) => change({ livedTo: event.target.value })} />
              </label>
              <label>
                Geschlecht
                <select value={filter.sex} onChange={(event) => change({ sex: event.target.value as PersonFilter['sex'] })}>
                  <option value="">Alle</option>
                  <option value="F">Weiblich</option>
                  <option value="M">Männlich</option>
                  <option value="unknown">Divers oder unbekannt</option>
                </select>
              </label>
              <label>
                Leben
                <select value={filter.life}
                  onChange={(event) => change({ life: event.target.value as PersonFilter['life'] })}>
                  <option value="">Alle</option>
                  <option value="deceased">Verstorben</option>
                  <option value="living">Kein Tod erfasst</option>
                </select>
              </label>
              <label>
                Beziehungen
                <select value={filter.relations}
                  onChange={(event) => change({ relations: event.target.value as PersonFilter['relations'] })}>
                  <option value="">Alle</option>
                  <option value="any">Mit Beziehungen</option>
                  <option value="none">Ohne Beziehungen</option>
                </select>
              </label>
              {editing && <label>
                Privat
                <select value={filter.privacy}
                  onChange={(event) => change({ privacy: event.target.value as PersonFilter['privacy'] })}>
                  <option value="">Alle</option>
                  <option value="private">Nur private</option>
                  <option value="public">Nur nicht private</option>
                </select>
              </label>}
            </fieldset>
            <fieldset>
              <legend>Orte und Ereignisse</legend>
              <label>
                Ort eines Ereignisses
                <input list="all-places" value={filter.place} onChange={(event) => change({ place: event.target.value })} />
                <datalist id="all-places">{allPlaces.map((place) => <option key={place} value={place} />)}</datalist>
              </label>
              <label>
                Ereignis oder Merkmal
                <select value={filter.eventType} onChange={(event) => change({ eventType: event.target.value })}>
                  <option value="">Beliebig</option>
                  {filterEvents.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                </select>
              </label>
              <label>
                Ereignis ist
                <select value={filter.eventState}
                  onChange={(event) => change({ eventState: event.target.value as PersonFilter['eventState'] })}>
                  <option value="">Vorhanden</option>
                  <option value="missing">Nicht vorhanden</option>
                </select>
              </label>
              <label>
                Text im Ereignis
                <input placeholder="zum Beispiel Schmied" value={filter.eventText}
                  onChange={(event) => change({ eventText: event.target.value })} />
              </label>
            </fieldset>
            <fieldset>
              <legend>Lücken und Belege</legend>
              <label>
                Angabe fehlt
                <select value={filter.missing}
                  onChange={(event) => change({ missing: event.target.value as PersonFilter['missing'] })}>
                  <option value="">Alle</option>
                  <option value="birthDate">Ohne Geburtsdatum</option>
                  <option value="birthPlace">Ohne Geburtsort</option>
                  <option value="deathDate">Verstorben ohne Sterbedatum</option>
                  <option value="parents">Ohne Eltern</option>
                </select>
              </label>
              <label>
                Belege
                <select value={filter.citation}
                  onChange={(event) => change({ citation: event.target.value as PersonFilter['citation'] })}>
                  <option value="">Alle</option>
                  <option value="none">Ohne Beleg</option>
                  <option value="birth">Geburt nicht belegt</option>
                  <option value="weak">Nur unzuverlässig oder zweifelhaft belegt</option>
                </select>
              </label>
              <label>
                Bilder
                <select value={filter.pictures}
                  onChange={(event) => change({ pictures: event.target.value as PersonFilter['pictures'] })}>
                  <option value="">Alle</option>
                  <option value="any">Mit Bild</option>
                  <option value="none">Ohne Bild</option>
                </select>
              </label>
            </fieldset>
            </div>
          )}
          {props.onSaveFilters && (
            <SavedFilters saved={props.savedFilters ?? []} filter={filter} limited={limited} onChoose={choose}
              onSave={props.onSaveFilters} />
          )}
          {filter.branch && (
            <p className="branch-filter">
              Nur {filter.branch.direction === 'ancestors' ? 'Vorfahren' : 'Nachkommen'} von{' '}
              {branchPerson ? displayName(branchPerson) : 'einer Person, die es hier nicht mehr gibt oder die ausgeblendet ist'}{' '}
              <button type="button" className="link-button" onClick={() => change({ branch: undefined })}>Aufheben</button>
            </p>
          )}
          {perhaps.length > 0 && (
            <p className="branch-filter">
              {showPerhaps ? 'Gezeigt werden Personen, die in dieser Zeit vielleicht lebten.'
                : `${perhaps.length === 1 ? 'Eine weitere Person lebte' : `${perhaps.length} weitere Personen lebten`} in dieser Zeit vielleicht, Angaben fehlen oder sind ungenau.`}{' '}
              <button type="button" className="link-button" onClick={() => onState({ ...state, showPerhaps: !showPerhaps, page: 1 })}>
                {showPerhaps ? 'Sichere Treffer zeigen' : 'Vielleicht zeigen'}</button>
            </p>
          )}
          {page.items.length === 0 ? (
            <p>Keine Person passt {similar.length > 0 ? 'genau ' : ''}zu Suche und Filtern.</p>
          ) : (
            <PeopleTable people={page.items} onOpen={onOpen} />
          )}
          <Pager page={page} label="Personen" onPage={(next) => onState({ ...state, page: next })} />
          {similar.length > 0 && (<>
            <h3>Ähnlich geschrieben</h3>
            <PeopleTable people={similar} onOpen={onOpen} />
          </>)}
        </>
      )}
    </section>
  )
}

function PeopleTable({ people, onOpen }: { people: Person[]; onOpen: (personId: string) => void }) {
  return (
    <table className="people-table people-list">
      <thead>
        <tr><th>Name</th><th>Geboren</th><th>Gestorben</th><th className="wide-only">Geburtsort</th></tr>
      </thead>
      <tbody>
        {people.map((person) => (
          <tr key={person.id} onClick={() => onOpen(person.id)}>
            <td>
              <button type="button" className="name-button" onClick={(event) => {
                event.stopPropagation()
                onOpen(person.id)
              }}>{listName(person)}</button>
              {person.private && <span className="badge">privat</span>}
            </td>
            <td>{person.birthDate}</td>
            <td>{person.death && (person.death.date ?? '†')}</td>
            <td className="wide-only">{formatPlace(person.birthPlace, person.birthPlaceAccuracy)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
