import { useState } from 'react'
import { ageProblem } from '../../shared/date-check'
import { formatEvent, formatLifeDates, normalizeEvent } from '../../shared/life-event'
import { displayName, hasName, missingNameMessage } from '../../shared/person-name'
import { relationshipLabels } from '../../shared/relationship'
import type { LifeEvent, Person, Relationship } from '../../shared/types'
import { FormHeading } from './forms'
import type { FormError } from './forms'
import { DateField } from './DateField'
import { LifeEventFields } from './LifeEventFields'
import { PlaceInput } from './PlaceInput'
import { PersonPicker } from './PersonPicker'
import { partnerEventLabels, sexLabels } from '../../shared/details'
import { EventsField } from './DetailFields'
import { NotesField } from './Notes'

/** Zum Beispiel „verheiratet (1900, Ulm), geschieden“. */
export function describeEvents({ marriage, divorce }: Relationship): string {
  const describe = (label: string, event: LifeEvent | undefined): string | undefined => {
    if (!event) return undefined
    const details = formatEvent(event)
    return details ? `${label} (${details})` : label
  }
  return [describe('verheiratet', marriage), describe('geschieden', divorce)].filter(Boolean).join(', ')
}

/** Auswahl im Formular, wenn die Person mit der Beziehung zusammen entsteht. */
const newPersonOption = 'new'

interface RelationshipPanelProps {
  people: Person[]
  relationships: Relationship[]
  /** Fehlt beim Anlegen einer neuen Beziehung. */
  relationship?: Relationship
  /** Vorbelegung beim Anlegen, zum Beispiel von der Seite einer Person aus. */
  initial?: Partial<Relationship>
  /** Mit einer neuen Person bleibt ihr Platz in der Beziehung leer. */
  onSave: (relationship: Relationship, newPerson?: Person) => void
  onClose: () => void
}

export function RelationshipPanel({
  people, relationships, relationship, initial, onSave, onClose
}: RelationshipPanelProps) {
  // Von der Seite der einzigen Person aus kann das Gegenüber nur neu sein.
  const preset = initial && people.length === 1 ? newPersonOption : ''
  const [newPerson, setNewPerson] = useState<Person>({ id: '', firstName: '', lastName: '' })
  const [type, setType] = useState<Relationship['type']>(relationship?.type ?? initial?.type ?? 'parent_child')
  const [status, setStatus] = useState<Relationship['status']>(relationship?.status ?? 'active')
  const [fromPersonId, setFromPersonId] = useState(relationship?.fromPersonId ?? initial?.fromPersonId ?? preset)
  const [toPersonId, setToPersonId] = useState(relationship?.toPersonId ?? initial?.toPersonId ?? preset)
  const [marriage, setMarriage] = useState(relationship?.marriage)
  const [divorce, setDivorce] = useState(relationship?.divorce)
  const [notes, setNotes] = useState(relationship?.notes ?? '')
  const [events, setEvents] = useState(relationship?.events ?? [])
  const [error, setError] = useState<FormError | null>(null)

  const editing = relationship !== undefined
  const isPartner = type === 'partner'
  const adding = fromPersonId === newPersonOption || toPersonId === newPersonOption
  const find = (id: string): Person | undefined =>
    id === newPersonOption ? newPerson : people.find((person) => person.id === id)
  const fromPerson = find(fromPersonId)
  const toPerson = find(toPersonId)

  function changeDivorce(value: LifeEvent | undefined) {
    setDivorce(value)
    if (value && !divorce) setStatus('ended')
  }

  function save() {
    if (!fromPerson || !toPerson) {
      setError({ message: 'Bitte beide Personen auswählen.' })
      return
    }
    if (adding && !hasName(newPerson)) {
      setError({ message: missingNameMessage })
      return
    }
    setError(null)
    onSave({
      id: relationship?.id ?? '',
      type,
      fromPersonId: fromPersonId === newPersonOption ? '' : fromPersonId,
      toPersonId: toPersonId === newPersonOption ? '' : toPersonId,
      status,
      marriage: isPartner ? normalizeEvent(marriage) : undefined,
      divorce: isPartner ? normalizeEvent(divorce) : undefined,
      notes: (isPartner && notes.trim()) || undefined,
      events: isPartner ? events : undefined
    }, adding ? newPerson : undefined)
  }

  const warning = ageProblem(type, fromPerson, toPerson)

  function renderPicker(label: string, personId: string, otherId: string, onChange: (personId: string) => void) {
    const person = find(personId)
    return (
      <PersonPicker label={label} people={people.filter(({ id }) => id !== otherId)} relationships={relationships}
        selected={personId === newPersonOption ? 'Neue Person'
          : person && [displayName(person), formatLifeDates(person)].filter(Boolean).join(' ')}
        onSelect={editing ? undefined : onChange} onClear={() => onChange('')}
        onCreate={otherId === newPersonOption ? undefined : () => onChange(newPersonOption)} />
    )
  }

  return (
    <section className="relationship-panel" aria-labelledby="relationship-title">
      <FormHeading id="relationship-title" title={editing ? 'Beziehung bearbeiten' : 'Beziehung erfassen'}
        error={error} onSave={save} onClose={onClose} />
      <div className="form-grid">
        <label>
          Beziehungstyp
          <select value={type}
            onChange={(event) => setType(event.target.value as Relationship['type'])}>
            {Object.entries(relationshipLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select value={status}
            onChange={(event) => setStatus(event.target.value as Relationship['status'])}>
            <option value="active">Aktiv</option>
            <option value="ended">Beendet</option>
            <option value="unknown">Unbekannt</option>
          </select>
        </label>
        {renderPicker(isPartner ? 'Erste Person' : 'Elternteil', fromPersonId, toPersonId, setFromPersonId)}
        {renderPicker(isPartner ? 'Zweite Person' : 'Kind', toPersonId, fromPersonId, setToPersonId)}
        {editing && !isPartner && (
          <div>
            <button type="button" className="link-button" onClick={() => {
              setFromPersonId(toPersonId)
              setToPersonId(fromPersonId)
            }}>Elternteil und Kind tauschen</button>
          </div>
        )}
        {adding && (
          <fieldset className="detail-list">
            <legend>Neue Person</legend>
            <div className="form-grid">
              <label>
                Vorname
                <input autoFocus value={newPerson.firstName}
                  onChange={(event) => setNewPerson({ ...newPerson, firstName: event.target.value })} />
              </label>
              <label>
                Nachname
                <input value={newPerson.lastName}
                  onChange={(event) => setNewPerson({ ...newPerson, lastName: event.target.value })} />
              </label>
              <DateField label="Geburtsdatum" value={newPerson.birthDate} problem={warning}
                onChange={(birthDate) => setNewPerson({ ...newPerson, birthDate: birthDate || undefined })} />
              <label>
                Geburtsort
                <PlaceInput value={newPerson.birthPlace}
                  onChange={(birthPlace) => setNewPerson({ ...newPerson, birthPlace: birthPlace || undefined })} />
              </label>
              <label>
                Geschlecht
                <select value={newPerson.sex ?? ''}
                  onChange={(event) => setNewPerson({ ...newPerson, sex: event.target.value || undefined })}>
                  <option value="">Keine Angabe</option>
                  {Object.entries(sexLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="checkbox-label">
                <input type="checkbox" checked={Boolean(newPerson.private)}
                  onChange={(event) => setNewPerson({ ...newPerson, private: event.target.checked })} />
                Person als privat kennzeichnen
              </label>
            </div>
          </fieldset>
        )}
        {isPartner && (
          <>
            <LifeEventFields label="Verheiratet" dateLabel="Heiratsdatum" placeLabel="Heiratsort"
              descriptionLabel="Beschreibung der Heirat"
              value={marriage} onChange={setMarriage} />
            <LifeEventFields label="Geschieden" dateLabel="Scheidungsdatum" placeLabel="Scheidungsort"
              descriptionLabel="Beschreibung der Scheidung"
              value={divorce} onChange={changeDivorce} />
            <EventsField items={events} labels={partnerEventLabels} onChange={setEvents} />
            <NotesField value={notes} onChange={setNotes} />
          </>
        )}
      </div>
      {(!editing || type !== relationship.type || fromPersonId !== relationship.fromPersonId) && (
        <p className="relationship-preview" role="status">
          Vorschau: {fromPerson ? displayName(fromPerson) : 'Person 1'}
          {' '}– {relationshipLabels[type]} –{' '}
          {toPerson ? displayName(toPerson) : 'Person 2'}
        </p>
      )}
      {warning && !adding && <p role="status" className="field-warning">{warning}</p>}
      <div className="actions">
        <button type="button" onClick={onClose}>Abbrechen</button>
        <button type="button" className="primary" onClick={save}>Speichern</button>
      </div>
    </section>
  )
}
