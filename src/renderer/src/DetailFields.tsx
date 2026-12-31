import { describeEvent, describeName, eventLabel, hasValue, nameTypeLabels } from '../../shared/details'
import type { FurtherEvent, Person, PersonName } from '../../shared/types'
import { DateField } from './DateField'
import { PlaceAccuracyField } from './LifeEventFields'
import { NotesField } from './Notes'
import { EventLine } from './Participants'
import { PlaceInput } from './PlaceInput'

interface NameTypeFieldProps {
  label: string
  value: string | undefined
  onChange: (type: string | undefined) => void
}

export function NameTypeField({ label, value, onChange }: NameTypeFieldProps) {
  return (
    <label>
      {label}
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value || undefined)}>
        <option value="">Keine Angabe</option>
        {Object.entries(nameTypeLabels).map(([type, text]) => <option key={type} value={type}>{text}</option>)}
        {value && !Object.hasOwn(nameTypeLabels, value) && <option value={value}>{value}</option>}
      </select>
    </label>
  )
}

interface ListFieldProps<T> {
  items: T[]
  onChange: (items: T[]) => void
}

function changeItem<T extends { id: string }>(items: T[], id: string, changes: Partial<T>): T[] {
  return items.map((item) => item.id === id ? { ...item, ...changes } : item)
}

export function NamesField({ items, onChange }: ListFieldProps<PersonName>) {
  return (
    <fieldset className="wide-label detail-list">
      <legend>Weitere Namen</legend>
      {items.map((name) => {
        const change = (changes: Partial<PersonName>): void => onChange(changeItem(items, name.id, changes))
        return (
          <div key={name.id} className="form-grid detail-item">
            <label>
              Vorname
              <input value={name.firstName} onChange={(event) => change({ firstName: event.target.value })} />
            </label>
            <label>
              Nachname
              <input value={name.lastName} onChange={(event) => change({ lastName: event.target.value })} />
            </label>
            <NameTypeField label="Art des Namens" value={name.type} onChange={(type) => change({ type })} />
            <label>
              Spitzname
              <input value={name.nickname ?? ''} onChange={(event) => change({ nickname: event.target.value })} />
            </label>
            <label>
              Rufname
              <input value={name.callName ?? ''} onChange={(event) => change({ callName: event.target.value })} />
            </label>
            <div className="wide-label">
              <button type="button" className="link-button"
                onClick={() => onChange(items.filter((item) => item.id !== name.id))}>Namen entfernen</button>
            </div>
          </div>
        )
      })}
      <button type="button" className="link-button"
        onClick={() => onChange([...items, { id: crypto.randomUUID(), firstName: '', lastName: '' }])}>
        Namen hinzufügen
      </button>
    </fieldset>
  )
}

interface EventsFieldProps extends ListFieldProps<FurtherEvent> {
  labels: Record<string, string>
}

export function EventsField({ items, labels, onChange }: EventsFieldProps) {
  return (
    <fieldset className="wide-label detail-list">
      <legend>Weitere Ereignisse und Merkmale</legend>
      {items.map((event) => {
        const change = (changes: Partial<FurtherEvent>): void => onChange(changeItem(items, event.id, changes))
        return (
          <div key={event.id} className="form-grid detail-item">
            <label>
              Art
              <select value={event.type} onChange={(input) => change({ type: input.target.value })}>
                {Object.entries(labels).map(([type, text]) => <option key={type} value={type}>{text}</option>)}
              </select>
            </label>
            <label>
              Bezeichnung
              <input value={event.description ?? ''}
                onChange={(input) => change({ description: input.target.value })} />
            </label>
            {hasValue(event.type) && (
              <label className="wide-label">
                Inhalt
                <input value={event.value ?? ''} onChange={(input) => change({ value: input.target.value })} />
              </label>
            )}
            <DateField label="Datum" value={event.date} onChange={(date) => change({ date })} />
            <label>
              Ort
              <PlaceInput value={event.place} onChange={(place) => change({ place })} />
            </label>
            <PlaceAccuracyField placeLabel="Ort" place={event.place} value={event.placeAccuracy}
              onChange={(placeAccuracy) => change({ placeAccuracy })} />
            <NotesField value={event.notes ?? ''} onChange={(notes) => change({ notes })} />
            <div className="wide-label">
              <button type="button" className="link-button"
                onClick={() => onChange(items.filter((item) => item.id !== event.id))}>Ereignis entfernen</button>
            </div>
          </div>
        )
      })}
      <button type="button" className="link-button"
        onClick={() => onChange([...items, { id: crypto.randomUUID(), type: Object.keys(labels)[0] }])}>
        Ereignis hinzufügen
      </button>
    </fieldset>
  )
}

/** Weitere Namen und Ereignisse in der Personen- und Beziehungsliste. */
export function DetailLines(
  { owner, callName, nickname, names = [], events = [] }:
    Pick<Person, 'callName' | 'nickname' | 'names' | 'events'> & { owner: { personId: string } | { relationshipId: string } }
) {
  return (
    <>
      {callName && <div className="hint">Rufname: {callName}</div>}
      {nickname && <div className="hint">Spitzname: {nickname}</div>}
      {names.map((name) => <div key={name.id} className="hint">{describeName(name)}</div>)}
      {events.map((event) => (
        <EventLine key={event.id} event={{ ...owner, fact: 'event', detailId: event.id }} type={event.type}
          label={eventLabel(event)} className="hint multiline">
          {[describeEvent(event), event.notes].filter(Boolean).join('\n')}
        </EventLine>
      ))}
    </>
  )
}
