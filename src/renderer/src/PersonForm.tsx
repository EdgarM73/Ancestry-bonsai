import { useState } from 'react'
import { personEventLabels, sexLabels } from '../../shared/details'
import { normalizeEvent, normalizePlaceAccuracy } from '../../shared/life-event'
import { lifeProblem } from '../../shared/date-check'
import { hasName, missingNameMessage } from '../../shared/person-name'
import type { Person } from '../../shared/types'
import { DateField } from './DateField'
import { EventsField, NamesField, NameTypeField } from './DetailFields'
import { FormHeading } from './forms'
import type { FormError } from './forms'
import { LifeEventFields, PlaceAccuracyField } from './LifeEventFields'
import { PlaceInput } from './PlaceInput'
import { NotesField } from './Notes'

interface PersonFormProps {
  /** Fehlt beim Anlegen. */
  person?: Person
  onSave: (person: Person) => Promise<void>
  onClose: () => void
}

export function PersonForm({ person, onSave, onClose }: PersonFormProps) {
  const [draft, setDraft] = useState<Person>(person ?? { id: '', firstName: '', lastName: '' })
  const [nameError, setNameError] = useState<FormError | null>(null)
  const [saving, setSaving] = useState(false)
  const change = (changes: Partial<Person>): void => setDraft({ ...draft, ...changes })
  const optional = (text: string | undefined): string | undefined => text?.trim() || undefined

  async function save() {
    if (!hasName(draft)) {
      setNameError({ message: missingNameMessage })
      return
    }
    setNameError(null)
    setSaving(true)
    try {
      await onSave({
        ...draft,
        birthDate: draft.birthDate || undefined,
        birthPlace: draft.birthPlace || undefined,
        birthPlaceAccuracy: normalizePlaceAccuracy(draft.birthPlaceAccuracy, draft.birthPlace),
        birthDescription: optional(draft.birthDescription),
        death: normalizeEvent(draft.death),
        notes: optional(draft.notes),
        nickname: optional(draft.nickname),
        callName: optional(draft.callName),
        names: draft.names ?? [],
        events: draft.events ?? [],
        private: Boolean(draft.private)
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="person-form" aria-labelledby="create-person-title">
      <FormHeading id="create-person-title" title={person ? 'Person bearbeiten' : 'Person anlegen'}
        error={nameError} errorId="name-error" saving={saving} onSave={save} onClose={onClose} />
      <div className="form-grid">
        <label>
          Vorname
          <input autoFocus value={draft.firstName} aria-invalid={nameError !== null}
            aria-describedby={nameError ? 'name-error' : undefined}
            onChange={(event) => change({ firstName: event.target.value })} />
        </label>
        <label>
          Nachname
          <input value={draft.lastName} aria-invalid={nameError !== null}
            aria-describedby={nameError ? 'name-error' : undefined}
            onChange={(event) => change({ lastName: event.target.value })} />
        </label>
        <DateField label="Geburtsdatum" value={draft.birthDate} onChange={(birthDate) => change({ birthDate })} />
        <label>
          Geburtsort
          <PlaceInput value={draft.birthPlace} onChange={(birthPlace) => change({ birthPlace })} />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" checked={Boolean(draft.private)}
            onChange={(event) => change({ private: event.target.checked })} />
          Person als privat kennzeichnen
        </label>
      </div>
      <details className="more-fields" open={person !== undefined}>
        <summary>Weitere Angaben</summary>
        <div className="form-grid">
          <label>
            Geschlecht
            <select value={draft.sex ?? ''} onChange={(event) => change({ sex: event.target.value || undefined })}>
              <option value="">Keine Angabe</option>
              {Object.entries(sexLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              {draft.sex && !Object.hasOwn(sexLabels, draft.sex) && <option value={draft.sex}>{draft.sex}</option>}
            </select>
          </label>
          <NameTypeField label="Namensart" value={draft.nameType} onChange={(nameType) => change({ nameType })} />
          <label>
            Rufname
            <input value={draft.callName ?? ''} onChange={(event) => change({ callName: event.target.value })} />
          </label>
          <label>
            Spitzname
            <input value={draft.nickname ?? ''} onChange={(event) => change({ nickname: event.target.value })} />
          </label>
          <NamesField items={draft.names ?? []} onChange={(names) => change({ names })} />
          <PlaceAccuracyField placeLabel="Geburtsort" place={draft.birthPlace} value={draft.birthPlaceAccuracy}
            onChange={(birthPlaceAccuracy) => change({ birthPlaceAccuracy })} />
          <label className="wide-label">
            Hinweis zur Geburt
            <input value={draft.birthDescription ?? ''}
              onChange={(event) => change({ birthDescription: event.target.value })} />
          </label>
          <LifeEventFields label="Verstorben" dateLabel="Sterbedatum" placeLabel="Sterbeort"
            descriptionLabel="Todesart oder Beschreibung" value={draft.death} dateProblem={lifeProblem(draft)}
            onChange={(death) => change({ death })} />
          <EventsField items={draft.events ?? []} labels={personEventLabels} onChange={(events) => change({ events })} />
          <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
        </div>
      </details>
      <div className="actions">
        <button type="button" onClick={onClose}>Abbrechen</button>
        <button type="button" className="primary" disabled={saving} onClick={save}>Speichern</button>
      </div>
    </section>
  )
}
