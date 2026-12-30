import { useMemo } from 'react'
import { formatPlace } from '../../shared/life-event'
import { displayName, listName } from '../../shared/person-name'
import { paginate } from '../../shared/paging'
import { applyFilter, countFilters, countLastNames, emptyFilter, sortPeople } from '../../shared/person-search'
import type { PersonFilter, PersonSort } from '../../shared/person-search'
import { pageSizes } from '../../shared/settings'
import type { Person, Relationship } from '../../shared/types'
import { Pager, SearchField } from './Paging'
import { useEditing } from './permissions'
import { useSimilar } from './useSimilar'

export interface PeopleListState {
  filter: PersonFilter
  sort: PersonSort
  size: number
  page: number
  showFilters: boolean
}

export const initialPeopleList: PeopleListState =
  { filter: emptyFilter, sort: 'lastName', size: 25, page: 1, showFilters: false }

interface PeoplePageProps {
  people: Person[]
  relationships: Relationship[]
  state: PeopleListState
  onState: (state: PeopleListState) => void
  onOpen: (personId: string) => void
  onCreate: () => void
  deletedCount: number
  onShowDeleted: () => void
  /** Öffnet die Prüfung des ganzen Bestands. */
  onCheck?: () => void
}

export function PeoplePage({ people, relationships, state, onState, onOpen, onCreate, ...props }: PeoplePageProps) {
  const editing = useEditing()
  const { filter, sort, size, showFilters } = state
  const lastNames = useMemo(() => countLastNames(people), [people])
  const places = useMemo(
    () => [...new Set(people.map((person) => person.birthPlace?.trim() ?? ''))].filter(Boolean).sort(), [people])
  const found = useMemo(
    () => sortPeople(applyFilter(people, relationships, filter), sort), [people, relationships, filter, sort])
  // Beim Tippen ändert sich nur der Suchtext; dann bleibt das Verzeichnis der Namen gültig.
  const filterKey = JSON.stringify({ ...filter, query: '' })
  const allowed = useMemo(
    () => applyFilter(people, relationships, { ...filter, query: '' }), [people, relationships, filterKey])
  const similar = useSimilar(allowed, filter.query)
  const page = paginate(found, state.page, size)
  const filterCount = countFilters(filter)
  const limited = filterCount > 0 || Boolean(filter.query.trim())
  const branchPerson = filter.branch && people.find((person) => person.id === filter.branch?.personId)

  const change = (changes: Partial<PersonFilter>): void =>
    onState({ ...state, filter: { ...filter, ...changes }, page: 1 })
  const reset = (): void => onState({ ...state, filter: emptyFilter, page: 1 })

  return (
    <section aria-label="Personen">
      <div className="page-heading">
        <h2>Personen ({limited ? `${found.length} von ${people.length}` : people.length})</h2>
        <div className="person-actions">
          {props.deletedCount > 0 && (
            <button type="button" onClick={props.onShowDeleted}>Entfernte Personen ({props.deletedCount})</button>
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
            <div id="person-filters" className="filter-panel">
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
                <datalist id="birth-places">{places.map((place) => <option key={place} value={place} />)}</datalist>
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
            </div>
          )}
          {filter.branch && (
            <p className="branch-filter">
              Nur {filter.branch.direction === 'ancestors' ? 'Vorfahren' : 'Nachkommen'} von{' '}
              {branchPerson ? displayName(branchPerson) : 'einer entfernten Person'}{' '}
              <button type="button" className="link-button" onClick={() => change({ branch: undefined })}>Aufheben</button>
            </p>
          )}
          {found.length === 0 ? (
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
