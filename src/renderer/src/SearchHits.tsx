import type { ReactNode } from 'react'
import { displayName } from '../../shared/person-name'
import type { Person } from '../../shared/types'

const maxHits = 8
/** So viele ähnliche bleiben auch neben vielen genauen Treffern sichtbar. */
const minSimilar = 3

interface SearchHitsProps {
  query: string
  hits: Person[]
  similar: Person[]
  /** Was Namensgleiche unterscheidet. */
  describe: (person: Person) => string
  onSelect: (personId: string) => void
  /** Verweist auf genaue Treffer, die hier keinen Platz haben; „hidden“ ist ihre Zahl. */
  more: (hidden: number) => ReactNode
}

/** Die aufklappende Trefferliste unter einem Suchfeld. */
export function SearchHits({ query, hits, similar, describe, onSelect, more }: SearchHitsProps) {
  const reserved = Math.min(minSimilar, similar.length)
  const exact = hits.slice(0, maxHits - reserved)
  const entries = (people: Person[]): ReactNode => people.map((person) => (
    <button key={person.id} type="button" onClick={() => onSelect(person.id)}>
      <strong>{displayName(person)}</strong> <span className="hint">{describe(person)}</span>
    </button>
  ))
  return (
    <div className="search-hits">
      {hits.length === 0 && <p>Keine {similar.length > 0 ? 'genauen ' : ''}Treffer für „{query}“.</p>}
      {entries(exact)}
      {hits.length > exact.length && more(hits.length - exact.length)}
      {similar.length > 0 && (<>
        <p className="hits-heading">Ähnlich geschrieben</p>
        {entries(similar.slice(0, maxHits - exact.length))}
      </>)}
    </div>
  )
}
