import { useMemo } from 'react'
import { collectKin } from '../../shared/kinship'
import type { KinDirection } from '../../shared/kinship'
import { formatLifeDates } from '../../shared/life-event'
import { displayName } from '../../shared/person-name'
import type { Person, Relationship } from '../../shared/types'
import { FamilyTree } from './FamilyTree'
import { collectHiddenBranch } from './tree-layout'
import { useEditing } from './permissions'

export interface TreeState {
  mode: 'all' | KinDirection
  /** 0 zeigt alle Generationen oder Schritte. */
  steps: number
  collapsedRootId: string | null
}

export const initialTree: TreeState = { mode: 'all', steps: 0, collapsedRootId: null }

interface TreePageProps {
  people: Person[]
  relationships: Relationship[]
  selectedPersonId: string | null
  state: TreeState
  onState: (state: TreeState) => void
  onSelect: (personId: string) => void
  onOpen: (personId: string) => void
  onCreate: () => void
  /** Fehlt, wenn die Rolle keinen Import erlaubt. */
  onImport?: () => void
}

export function TreePage(props: TreePageProps) {
  const editing = useEditing()
  const { people, relationships, selectedPersonId, state, onState, onSelect, onOpen } = props
  const { mode, steps, collapsedRootId } = state
  // In der Gesamtansicht ändert eine neue Auswahl den Ausschnitt nicht.
  const rootId = mode === 'all' ? null : selectedPersonId
  const visiblePeople = useMemo(() => {
    let hidden = new Set<string>()
    if (collapsedRootId) {
      const descendants = collectKin(collapsedRootId, relationships, 'descendants')
      descendants.delete(collapsedRootId)
      hidden = collectHiddenBranch(collapsedRootId, descendants, relationships)
    }
    const shown = mode !== 'all' && rootId ? collectKin(rootId, relationships, mode, steps || Infinity) : null
    return people.filter(({ id }) => !hidden.has(id) && (!shown || shown.has(id)))
  }, [people, relationships, mode, steps, rootId, collapsedRootId])
  const selected = people.find((person) => person.id === selectedPersonId)

  if (people.length === 0) {
    return (
      <section className="tree-view" aria-labelledby="tree-title">
        <h2 id="tree-title">Stammbaum</h2>
        <div className="empty-tree">
          <p>Noch kein Stammbaum vorhanden.{editing && <> Legen Sie eine Person an{props.onImport
            ? ' oder importieren Sie eine GEDCOM-Datei' : ''}.</>}</p>
          <div className="actions">
            {editing && <button type="button" className="primary" onClick={props.onCreate}>Person anlegen</button>}
            {props.onImport && <button type="button" onClick={props.onImport}>Zum Import</button>}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="tree-view" aria-labelledby="tree-title">
      <div className="tree-toolbar">
        <h2 id="tree-title">Stammbaum</h2>
        <div className="tree-actions">
          <label>
            <span>Ansicht</span>
            <select value={mode} onChange={(event) => {
              const next = event.target.value as TreeState['mode']
              onState({ ...state, mode: next, steps: next === 'near' ? 2 : 0 })
            }}>
              <option value="all">Gesamt</option>
              <option value="near">Nahe Familie</option>
              <option value="ancestors">Ahnen</option>
              <option value="descendants">Nachkommen</option>
            </select>
          </label>
          {mode !== 'all' && (
            <label>
              <span>{mode === 'near' ? 'Umkreis' : 'Generationen'}</span>
              <select value={steps} onChange={(event) => onState({ ...state, steps: Number(event.target.value) })}>
                {[1, 2, 3, 4, 5, 6].map((count) => (
                  <option key={count} value={count}>
                    {mode === 'near' ? `${count} ${count === 1 ? 'Schritt' : 'Schritte'}` : count}
                  </option>
                ))}
                <option value={0}>Alle</option>
              </select>
            </label>
          )}
          <button
            type="button"
            disabled={!selectedPersonId && !collapsedRootId}
            onClick={() => onState({ ...state, collapsedRootId: collapsedRootId ? null : selectedPersonId })}
          >
            {collapsedRootId ? 'Zweig einblenden' : 'Zweig ausblenden'}
          </button>
        </div>
      </div>
      <p className="tree-selection" role="status">
        {selected ? (
          <>
            <span>
              <span className="wide-only">Ausgewählt: </span>
              <strong>{displayName(selected)}</strong> {formatLifeDates(selected)}
            </span>{' '}
            <button type="button" className="link-button" onClick={() => onOpen(selected.id)}>Details öffnen</button>
          </>
        ) : mode === 'all'
          ? (
            <>
              <span className="wide-only">Klicken Sie eine Person an. Ein Doppelklick öffnet ihre Details.</span>
              <span className="narrow-only">Tippen Sie eine Person an. Zoomen geht mit zwei Fingern.</span>
            </>
          )
          : 'Bitte eine Person im Baum auswählen oder oben suchen, um den Ausschnitt einzugrenzen.'}
        {visiblePeople.length < people.length && (
          <span className="tree-count"> {visiblePeople.length} von {people.length} Personen im Ausschnitt.</span>
        )}
      </p>
      <FamilyTree people={visiblePeople} relationships={relationships} selectedPersonId={selectedPersonId}
        onSelect={onSelect} onOpen={onOpen} />
      {collapsedRootId && mode === 'all' && (
        <p role="status">
          Zweig ausgeblendet: {people.length - visiblePeople.length} Personen (Nachkommen und alle,
          die nur über sie verbunden sind).
        </p>
      )}
    </section>
  )
}
