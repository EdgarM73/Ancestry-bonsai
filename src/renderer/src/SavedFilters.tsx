import { useState } from 'react'
import { sameFilter, type PersonFilter } from '../../shared/person-filter'
import { maxFilterName, maxSavedFilters } from '../../shared/settings'
import type { SavedFilter } from '../../shared/types'
import { FormActions, TextField } from './forms'

interface SavedFiltersProps {
  saved: SavedFilter[]
  filter: PersonFilter
  /** Ob etwas eingestellt ist, das sich zu speichern lohnt. */
  limited: boolean
  onChoose: (filter: PersonFilter) => void
  /** Liefert false, wenn das Speichern gescheitert ist. */
  onSave: (saved: SavedFilter[], message: string) => Promise<boolean>
}

export function SavedFilters({ saved, filter, limited, onChoose, onSave }: SavedFiltersProps) {
  /** Der offene Eintrag; beim Umbenennen mit dem bisherigen. */
  const [naming, setNaming] = useState<{ name: string; former?: SavedFilter; error: string | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const current = saved.find((entry) => sameFilter(entry.filter, filter))

  async function save() {
    if (!naming) return
    const [name, { former }] = [naming.name.trim(), naming]
    const fail = (error: string): void => setNaming({ ...naming, error })
    if (!name) return fail('Bitte einen Namen angeben.')
    if (name.length > maxFilterName) return fail(`Der Name darf höchstens ${maxFilterName} Zeichen lang sein.`)
    const others = saved.filter((entry) => entry !== former && entry.name !== name)
    if (others.length >= maxSavedFilters) return fail(`Es lassen sich höchstens ${maxSavedFilters} Filter speichern.`)
    if (saved.some((entry) => entry !== former && entry.name === name)
      && !window.confirm(`Den gespeicherten Filter „${name}“ ersetzen?`)) return
    setSaving(true)
    const done = await onSave([...others, { name, filter: former?.filter ?? filter }],
      former ? 'Filter umbenannt' : 'Filter gespeichert')
    setSaving(false)
    if (done) setNaming(null)
  }

  async function remove(entry: SavedFilter) {
    if (window.confirm(`Den gespeicherten Filter „${entry.name}“ löschen? Personen werden dabei nicht gelöscht.`)) {
      await onSave(saved.filter((other) => other !== entry), 'Filter gelöscht')
    }
  }

  if (naming) {
    // Eigene Schlüssel: Ein wiederverwendetes Element gälte in „App“ weiter als Formular mit offenen Eingaben.
    return (
      <div key="form" className="inline-form" role="group" aria-label={naming.former ? 'Filter umbenennen' : 'Filter speichern'}>
        <div className="form-grid">
          <TextField wide label="Name des Filters" value={naming.name} onChange={(name) => setNaming({ ...naming, name, error: null })} />
        </div>
        <FormActions error={naming.error} saving={saving} onSave={save} onClose={() => setNaming(null)} />
      </div>
    )
  }
  if (saved.length === 0 && !limited) return null
  return (
    <div key="choice" className="list-tools saved-filters">
      {saved.length > 0 && (
        <label>
          Gespeicherter Filter
          <select value={current?.name ?? ''} onChange={(event) => {
            const chosen = saved.find(({ name }) => name === event.target.value)
            if (chosen) onChoose(chosen.filter)
          }}>
            <option value="">Auswählen …</option>
            {[...saved].sort((left, right) => left.name.localeCompare(right.name, 'de', { numeric: true }))
              .map(({ name }) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      )}
      {current ? (
        <>
          <button type="button" onClick={() => setNaming({ name: current.name, former: current, error: null })}>Umbenennen</button>
          <button type="button" onClick={() => void remove(current)}>Löschen</button>
        </>
      ) : limited && <button type="button" onClick={() => setNaming({ name: '', error: null })}>Filter speichern</button>}
    </div>
  )
}
