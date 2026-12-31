import { useEffect, useRef, useState } from 'react'
import { formatCoordinates, parseCoordinates } from '../../shared/place-details'
import type { PlaceDetails } from '../../shared/types'
import { FormActions, TextField, useSave, type OnChanged } from './forms'
import { NotesField } from './Notes'
import { PlaceInput } from './PlaceInput'

interface PlaceDetailsFormProps {
  details: PlaceDetails
  onChanged: OnChanged
  onClose: () => void
}

export function PlaceDetailsForm({ details, onChanged, onClose }: PlaceDetailsFormProps) {
  const [draft, setDraft] = useState(details)
  const [coordinates, setCoordinates] = useState(formatCoordinates(details))
  const [names, setNames] = useState(() => (details.otherNames ?? []).map((entry) => ({ ...entry, id: crypto.randomUUID() })))
  const { error, saving, run } = useSave()
  const form = useRef<HTMLDivElement>(null)
  useEffect(() => form.current?.querySelector('input')?.focus(), [])
  const change = (changes: Partial<PlaceDetails>): void => setDraft({ ...draft, ...changes })
  const changeName = (id: string, changes: { name?: string; period?: string }): void =>
    setNames(names.map((entry) => entry.id === id ? { ...entry, ...changes } : entry))

  const save = (): Promise<void> => run(async () => {
    const { latitude, longitude } = parseCoordinates(coordinates) ?? {}
    if (names.some(({ name, period }) => !name.trim() && period?.trim())) throw new Error('Bitte zu jedem Zeitraum einen Namen angeben.')
    await window.api.savePlaceDetails({ ...draft, latitude, longitude, otherNames: names.map(({ name, period }) => ({ name, period })) })
    await onChanged('Angaben zum Ort gespeichert')
    onClose()
  })

  return (
    <div className="inline-form" role="group" aria-label="Angaben zum Ort bearbeiten" ref={form}>
      <div className="form-grid">
        <label>
          Übergeordneter Ort
          <PlaceInput value={draft.parent} onChange={(parent) => change({ parent })} />
        </label>
        <TextField label="Koordinaten (Breitengrad, Längengrad)" value={coordinates} onChange={setCoordinates} />
        <fieldset className="wide-label detail-list">
          <legend>Frühere Namen</legend>
          {names.map(({ id, name, period }) => (
            <div key={id} className="form-grid detail-item">
              <TextField label="Name" value={name} onChange={(value) => changeName(id, { name: value })} />
              <TextField label="Zeitraum" value={period} onChange={(value) => changeName(id, { period: value })} />
              <div className="wide-label">
                <button type="button" className="link-button"
                  onClick={() => setNames(names.filter((entry) => entry.id !== id))}>Namen entfernen</button>
              </div>
            </div>
          ))}
          <button type="button" className="link-button"
            onClick={() => setNames([...names, { id: crypto.randomUUID(), name: '' }])}>Namen hinzufügen</button>
        </fieldset>
        <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
      </div>
      <p className="hint">Die Angaben gelten für alle Ereignisse mit genau dieser Schreibweise. Koordinaten lassen sich als Paar einfügen, zum
        Beispiel 48.4011, 9.9876. Auch Namen in anderen Sprachen gehören zu den früheren Namen.</p>
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}
