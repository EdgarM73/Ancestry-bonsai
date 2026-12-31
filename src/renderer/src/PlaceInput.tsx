import { createContext, useContext } from 'react'

const listId = 'known-places'

/** Alle eingetragenen Orte; „App“ füllt die Liste auf den Seiten mit Ortsfeldern. */
export const PlaceNamesContext = createContext<string[]>([])

/** Steht einmal je Seite, alle Ortsfelder verweisen darauf. */
export function PlaceSuggestions() {
  const names = useContext(PlaceNamesContext)
  return names.length > 0 && <datalist id={listId}>{names.map((name) => <option key={name} value={name} />)}</datalist>
}

interface PlaceInputProps {
  value: string | undefined
  onChange: (place: string) => void
}

/** Ortsfeld, das vorhandene Orte vorschlägt; andere Texte bleiben möglich. */
export function PlaceInput({ value, onChange }: PlaceInputProps) {
  return <input list={listId} value={value ?? ''} onChange={(event) => onChange(event.target.value)} />
}
