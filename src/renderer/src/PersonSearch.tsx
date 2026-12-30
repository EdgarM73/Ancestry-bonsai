import { useState } from 'react'
import { formatLifeDates } from '../../shared/life-event'
import { filterPeople, sortPeople } from '../../shared/person-search'
import type { Person } from '../../shared/types'
import { SearchHits } from './SearchHits'
import { useSimilar } from './useSimilar'

interface PersonSearchProps {
  people: Person[]
  onSelect: (personId: string) => void
  onShowAll: (query: string) => void
}

/** Findet von jeder Seite aus eine Person. */
export function PersonSearch({ people, onSelect, onShowAll }: PersonSearchProps) {
  const [query, setQuery] = useState('')
  const hits = query.trim() ? sortPeople(filterPeople(people, query), 'lastName') : []
  const similar = useSimilar(people, query)

  function finish(action: () => void) {
    setQuery('')
    action()
  }

  return (
    <form
      className="person-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        if (hits.length === 1) finish(() => onSelect(hits[0].id))
        else if (hits.length > 1) finish(() => onShowAll(query))
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setQuery('')
      }}
    >
      <input type="search" aria-label="Person finden" placeholder="Person finden …" value={query}
        onChange={(event) => setQuery(event.target.value)} />
      {query.trim() && (
        <SearchHits query={query} hits={hits} similar={similar} describe={formatLifeDates}
          onSelect={(personId) => finish(() => onSelect(personId))}
          more={() => (
            <button type="button" onClick={() => finish(() => onShowAll(query))}>
              Alle {hits.length} Treffer in der Liste zeigen
            </button>
          )} />
      )}
    </form>
  )
}
