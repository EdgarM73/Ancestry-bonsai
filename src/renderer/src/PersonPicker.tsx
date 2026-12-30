import { useEffect, useId, useRef, useState } from 'react'
import { describeFamily, familyOf } from '../../shared/kinship'
import { formatLifeDates } from '../../shared/life-event'
import { filterPeople, sortPeople } from '../../shared/person-search'
import type { Person, Relationship } from '../../shared/types'
import { SearchHits } from './SearchHits'
import { useSimilar } from './useSimilar'

interface PersonPickerProps {
  label: string
  people: Person[]
  /** Unterscheiden Namensgleiche ohne Daten. */
  relationships: Relationship[]
  /** Was gewählt ist, zum Beispiel ein Name oder „Neue Person“. */
  selected: string | undefined
  /** Fehlt, wenn sich die Auswahl nicht ändern lässt. */
  onSelect?: (personId: string) => void
  onClear: () => void
  /** Fehlt, wenn hier keine neue Person entstehen kann. Den Fokus übernimmt das Formular dafür. */
  onCreate?: () => void
}

/** Sucht eine Person für ein Formular aus oder legt sie neu an. */
export function PersonPicker({
  label, people, relationships, selected, onSelect, onClear, onCreate
}: PersonPickerProps) {
  const id = useId()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const change = useRef<HTMLButtonElement>(null)
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const moveFocus = useRef(false)
  useEffect(() => {
    if (moveFocus.current) (input.current ?? change.current)?.focus()
    moveFocus.current = false
  }, [selected])

  const hits = query.trim() ? sortPeople(filterPeople(people, query), 'lastName') : []
  const similar = useSimilar(people, query)
  function finish(action: () => void) {
    moveFocus.current = true
    setQuery('')
    action()
  }

  return (
    <div className="person-picker" role="group" aria-labelledby={id}>
      <span id={id} className="field-label">{label}</span>
      {selected !== undefined ? (
        <div className="picked-person">
          <strong>{selected}</strong>
          {onSelect && <button ref={change} type="button" aria-label={`${label} ändern`}
            onClick={() => finish(onClear)}>Ändern</button>}
        </div>
      ) : (
        <div className="picker-search">
          <input ref={input} type="search" aria-label={`${label} suchen`} placeholder="Vorhandene Person suchen …"
            value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('')
              if (event.key !== 'Enter') return
              // Sonst löste derselbe Tastendruck gleich den Knopf „Ändern“ aus, der danach den Fokus hat.
              event.preventDefault()
              if (hits.length === 1) finish(() => onSelect?.(hits[0].id))
            }} />
          {onCreate && <button type="button" onClick={() => {
            setQuery('')
            onCreate()
          }}>Neue Person</button>}
          {query.trim() && (
            <SearchHits query={query} hits={hits} similar={similar}
              describe={(person) => [formatLifeDates(person), describeFamily(familyOf(person.id, people, relationships))]
                .filter(Boolean).join(' · ')}
              onSelect={(personId) => finish(() => onSelect?.(personId))}
              more={(hidden) => <p>{hidden} weitere Treffer. Bitte genauer suchen.</p>} />
          )}
        </div>
      )}
    </div>
  )
}
