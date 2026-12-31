import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { displayName } from '../../shared/person-name'
import { paginate } from '../../shared/paging'
import type { Person, Relationship } from '../../shared/types'
import { DetailLines } from './DetailFields'
import { Notes } from './Notes'
import { matchesQuery, Pager, SearchField } from './Paging'
import { PartnershipParticipants } from './Participants'
import { describeEvents } from './RelationshipPanel'
import { relationshipLabels } from '../../shared/relationship'
import { useEditing } from './permissions'

export interface RelationshipListState {
  query: string
  type: '' | Relationship['type']
  page: number
}

export const initialRelationshipList: RelationshipListState = { query: '', type: '', page: 1 }

interface RelationshipsPageProps {
  people: Person[]
  relationships: Relationship[]
  state: RelationshipListState
  onState: (state: RelationshipListState) => void
  onOpenPerson: (personId: string) => void
  onCreate: () => void
  onEdit: (relationshipId: string) => void
  onRemove: (relationshipId: string) => void
  /** Belege und Medien einer Partnerschaft. */
  renderDetails: (relationship: Relationship) => ReactNode
}

export function RelationshipsPage(props: RelationshipsPageProps) {
  const editing = useEditing()
  const { people, relationships, state, onState, onOpenPerson } = props
  const names = useMemo(() => new Map(people.map((person) => [person.id, displayName(person)])), [people])
  const nameOf = (id: string): string => names.get(id) ?? id
  const found = relationships.filter((relationship) =>
    (!state.type || relationship.type === state.type) && matchesQuery(state.query, [
      nameOf(relationship.fromPersonId), nameOf(relationship.toPersonId), describeEvents(relationship)
    ]))
  const page = paginate(found, state.page, 25)
  const personButton = (id: string): ReactNode => (
    <button type="button" className="name-button" onClick={() => onOpenPerson(id)}>{nameOf(id)}</button>
  )

  return (
    <section aria-labelledby="relationships-list-title">
      <div className="page-heading">
        <h2 id="relationships-list-title">Beziehungen ({found.length === relationships.length
          ? relationships.length : `${found.length} von ${relationships.length}`})</h2>
        {editing && <button type="button" className="primary" onClick={props.onCreate} disabled={people.length === 0}>
          Beziehung erfassen</button>}
      </div>
      {relationships.length === 0 ? <p>Noch keine Beziehungen vorhanden.</p> : (
        <>
          <div className="list-tools">
            <SearchField label="Beziehungen suchen" placeholder="Name, Heiratsort oder Datum" value={state.query}
              onChange={(query) => onState({ ...state, query, page: 1 })} />
            <label>
              Art
              <select value={state.type} onChange={(event) =>
                onState({ ...state, type: event.target.value as RelationshipListState['type'], page: 1 })}>
                <option value="">Alle</option>
                {Object.entries(relationshipLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
              </select>
            </label>
          </div>
          {found.length === 0 && <p>Keine Beziehung passt zur Suche.</p>}
          <ul>
            {page.items.map((relationship) => (
              <li key={relationship.id}>
                <div className="entry">
                  {personButton(relationship.fromPersonId)}
                  {' – '}{relationshipLabels[relationship.type]}{' – '}
                  {personButton(relationship.toPersonId)}
                  {describeEvents(relationship) && `, ${describeEvents(relationship)}`}
                  {relationship.type === 'partner' && <PartnershipParticipants relationship={relationship} />}
                  <DetailLines owner={{ relationshipId: relationship.id }} events={relationship.events} />
                  <Notes text={relationship.notes} />
                  {relationship.type === 'partner' && props.renderDetails(relationship)}
                </div>
                {editing && <div className="person-actions">
                  <button type="button" onClick={() => props.onEdit(relationship.id)}>Bearbeiten</button>
                  <button type="button" onClick={() => props.onRemove(relationship.id)}>Entfernen</button>
                </div>}
              </li>
            ))}
          </ul>
          <Pager page={page} label="Beziehungen" onPage={(next) => onState({ ...state, page: next })} />
        </>
      )}
    </section>
  )
}
