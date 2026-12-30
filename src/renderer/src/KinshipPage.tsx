import { useMemo, type ReactNode } from 'react'
import { describeChainStep, describeWay, type KinNames } from '../../shared/kin-terms'
import { findKinWays, originOf, type KinWay } from '../../shared/kin-ways'
import { formatLifeDates } from '../../shared/life-event'
import { displayName } from '../../shared/person-name'
import type { Person, Relationship } from '../../shared/types'
import { PersonPicker } from './PersonPicker'

const maxWays = 5

interface KinshipPageProps {
  people: Person[]
  relationships: Relationship[]
  /** Fehlt, solange niemand ausgewählt ist; die Person kann inzwischen auch gelöscht sein. */
  firstId?: string
  secondId?: string
  onSelect: (firstId: string | undefined, secondId: string | undefined) => void
  onOpen: (personId: string) => void
}

export function KinshipPage(props: KinshipPageProps) {
  const { people, relationships, onSelect } = props
  const [first, second] = [props.firstId, props.secondId].map((wanted) => people.find(({ id }) => id === wanted))

  const renderPicker = (label: string, person: Person | undefined, other: Person | undefined,
    onChange: (personId: string | undefined) => void): ReactNode => (
    <PersonPicker label={label} people={people.filter(({ id }) => id !== other?.id)} relationships={relationships}
      selected={person && [displayName(person), formatLifeDates(person)].filter(Boolean).join(' ')}
      onSelect={onChange} onClear={() => onChange(undefined)} />
  )

  return (
    <section className="kinship-page" aria-labelledby="kinship-title">
      <h2 id="kinship-title">Verwandtschaft berechnen</h2>
      <div className="card">
        <div className="form-grid">
          {renderPicker('Person', first, second, (id) => onSelect(id, second?.id))}
          {renderPicker('Verwandt mit', second, first, (id) => onSelect(first?.id, id))}
        </div>
        <button type="button" disabled={!first || !second} onClick={() => onSelect(second?.id, first?.id)}>
          Personen tauschen</button>
      </div>
      {first && second && <KinshipResult key={`${first.id} ${second.id}`} {...props} first={first} second={second} />}
    </section>
  )
}

function KinshipResult({ first, second, people, relationships, onOpen }: KinshipPageProps & { first: Person; second: Person }) {
  const byId = useMemo(() => new Map(people.map((person) => [person.id, person])), [people])
  const { ways, limited, chain } = useMemo(
    () => findKinWays(first.id, second.id, relationships), [first.id, second.id, relationships])
  const names: KinNames = {
    person: (id) => byId.get(id) ?? { id, firstName: '', lastName: '' },
    parentsByBirth: (id) => relationships
      .filter(({ type, toPersonId }) => type === 'parent_child' && toPersonId === id).map(({ fromPersonId }) => fromPersonId),
    originOf: (parentId, childId) => originOf(parentId, childId, relationships)
  }

  const personLink = (id: string): ReactNode => (
    <>
      <button type="button" className="name-button" onClick={() => onOpen(id)}>{displayName(names.person(id))}</button>
      {' '}<span className="hint">{formatLifeDates(names.person(id))}</span>
    </>
  )
  const renderList = (ids: string[]): ReactNode => <ol>{ids.map((id) => <li key={id}><div className="entry">{personLink(id)}</div></li>)}</ol>

  function renderWay(way: KinWay): ReactNode {
    const { partner, ancestors } = way
    // Die angeheiratete Person steht vor ihrem Partner, mit dem die Linie beginnt.
    const line = (side: 'first' | 'second'): string[] => partner?.side === side ? [partner.personId, ...way[side]] : way[side]
    const [up, down] = [line('first'), line('second')]
    const straight = way.first.length === 0 || way.second.length === 0
    // Bei Eltern, Kindern und Partnern sagt der Satz schon alles.
    if (straight && up.length + down.length < 2) return null
    if (straight) {
      return <div className="kin-lines">{renderList([...up, ...ancestors, ...[...down].reverse()])}</div>
    }
    return (
      <>
        <div className="kin-lines">{renderList(up)}{renderList(down)}</div>
        <p>{ancestors.length > 1 ? 'Gemeinsame Vorfahren' : 'Gemeinsamer Vorfahr'}:{' '}
          {ancestors.map((id, index) => <span key={id}>{index > 0 && ' und '}{personLink(id)}</span>)}</p>
      </>
    )
  }

  if (ways.length === 0) {
    return (
      <div className="card">
        <p role="status">{chain.length > 0
          ? `${displayName(first)} und ${displayName(second)} sind über diese Personen verbunden:`
          : 'In diesem Stammbaum ist keine Verbindung zwischen den beiden erfasst.'}</p>
        {chain.length > 0 && (
          <ol>
            {chain.map((step, index) => (
              <li key={step.personId}><div className="entry">{personLink(step.personId)}
                {index > 0 && <div className="hint">{describeChainStep(step, chain[index - 1].personId, names)}</div>}</div></li>
            ))}
          </ol>
        )}
      </div>
    )
  }

  const [nearest, ...others] = ways.map((way) => ({ way, ...describeWay(way, first.id, second.id, names) }))
  const more = others.slice(0, maxWays - 1)
  const left = others.length - more.length
  return (
    <>
      <div className="card">
        <p role="status"><strong>{nearest.sentence}</strong></p>
        {nearest.explanation && <p>{nearest.explanation}</p>}
        {renderWay(nearest.way)}
      </div>
      {more.length > 0 && (
        <h3>{others.length === 1 ? 'Außerdem auf einem weiteren Weg verbunden'
          : `Außerdem auf ${others.length} weiteren Wegen verbunden`}</h3>
      )}
      {more.map(({ way, title, sentence, explanation }, index) => (
        <details key={index} className="card" open={index === 0}>
          <summary>{title}</summary>
          <p>{explanation ?? sentence}</p>
          {renderWay(way)}
        </details>
      ))}
      {left > 0 && <p className="hint">{left === 1 ? 'Ein weiterer Weg ist' : `${left} weitere Wege sind`} hier nicht aufgeführt.</p>}
      {limited && <p className="hint">Es kann weitere Wege geben; die Suche wurde bei sehr vielen Verbindungen beendet.</p>}
    </>
  )
}
