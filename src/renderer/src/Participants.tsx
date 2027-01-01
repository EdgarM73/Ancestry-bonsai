import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { errorMessage } from '../../shared/error-message'
import { formatLifeDates } from '../../shared/life-event'
import {
  eventKey, involvementsOf, roleName, suggestedRole, takesParticipants, type EventRef
} from '../../shared/participants'
import { displayName } from '../../shared/person-name'
import { roleLabels } from '../../shared/research'
import type { Participant, ParticipantRole, Person, Relationship } from '../../shared/types'
import { FormActions, TextField, useSave, type OnChanged } from './forms'
import { NotesField } from './Notes'
import { useEditing } from './permissions'
import { useHasMedia, useMediaAt } from './MediaAt'
import type { LinkTarget } from '../../shared/media-links'
import { PersonPicker } from './PersonPicker'

export interface ParticipantsData {
  participants: Participant[]
  byEvent: Map<string, Participant[]>
  /** Nur Personen, die gezeigt werden dürfen. */
  people: Person[]
  relationships: Relationship[]
  onOpen: (personId: string) => void
  onChanged: OnChanged
  onError: (message: string) => void
}

export function groupByEvent(participants: Participant[]): Map<string, Participant[]> {
  const events = new Map<string, Participant[]>()
  for (const entry of participants) {
    const key = eventKey(entry)
    events.set(key, [...events.get(key) ?? [], entry])
  }
  return events
}

/** „App“ füllt ihn; ohne ihn zeigen die Seiten Ereignisse ohne Beteiligte. */
export const ParticipantsContext = createContext<ParticipantsData | null>(null)

interface ParticipantFormProps {
  participant: Participant
  /** Zum Beispiel „Taufe“. */
  label: string
  data: ParticipantsData
  onClose: () => void
}

export function ParticipantForm({ participant, label, data, onClose }: ParticipantFormProps) {
  const { people, relationships, onChanged } = data
  const [draft, setDraft] = useState(participant)
  const { error, saving, run } = useSave()
  const change = (changes: Partial<Participant>): void => setDraft({ ...draft, ...changes })
  const selected = people.find(({ id }) => id === draft.participantId)
  // Wem das Ereignis gehört, ist ohnehin dabei.
  const relationship = relationships.find(({ id }) => id === draft.relationshipId)
  const owners = [draft.personId, relationship?.fromPersonId, relationship?.toPersonId]

  const save = (): Promise<void> => run(async () => {
    await window.api.saveParticipant(draft)
    await onChanged(participant.id ? 'Beteiligte Person geändert' : 'Beteiligte Person hinzugefügt')
    onClose()
  })

  return (
    <div className="inline-form" role="group" aria-label={`${label}: ${participant.id ? 'Beteiligte bearbeiten' : 'Beteiligte hinzufügen'}`}>
      <div className="form-grid">
        <PersonPicker label="Beteiligte Person" people={people.filter(({ id }) => !owners.includes(id))} relationships={relationships}
          selected={selected && [displayName(selected), formatLifeDates(selected)].filter(Boolean).join(' ')}
          onSelect={(participantId) => change({ participantId, name: undefined })}
          onClear={() => change({ participantId: undefined })} />
        {!selected && <TextField label="Oder nur ein Name" value={draft.name} onChange={(name) => change({ name })} />}
        <label>
          Rolle
          <select value={draft.role}
            onChange={(event) => change({ role: event.target.value as ParticipantRole, roleText: undefined })}>
            {Object.entries(roleLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        {(draft.role === 'other' || draft.roleText !== undefined) && (
          <TextField label="Bezeichnung der Rolle" value={draft.roleText} onChange={(roleText) => change({ roleText })} />
        )}
        <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
      </div>
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

interface EventLineProps {
  event: EventRef
  /** Art eines weiteren Ereignisses. */
  type?: string
  /** Unterscheidet gleich beschriftete Knöpfe, zum Beispiel „Taufe“. */
  label: string
  className?: string
  children: ReactNode
}

/** Ein Ereignis mit allen, die daran beteiligt waren. */
export function EventLine({ event, type, label, className, children }: EventLineProps) {
  const data = useContext(ParticipantsContext)
  const mayEdit = useEditing()
  const [editing, setEditing] = useState<Participant | null>(null)
  /** Der benutzte Knopf kann verschwinden; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const line = useRef<HTMLDivElement>(null)
  const closed = useRef<string>(undefined)
  useEffect(() => {
    if (!editing && closed.current !== undefined) {
      const buttons = [...line.current?.querySelectorAll<HTMLButtonElement>('button[data-participant]') ?? []]
      buttons.find(({ dataset }) => dataset.participant === closed.current)?.focus()
    }
    closed.current = undefined
  }, [editing])
  const entries = data?.byEvent.get(eventKey(event)) ?? []
  const mayAdd = data && mayEdit && !editing && (!type || takesParticipants(type))
  const media = useMediaAt(event as LinkTarget, label)

  async function remove(entry: Participant, name: string) {
    if (!window.confirm(`${name} hier nicht mehr als beteiligt führen?${
      entry.participantId ? ' Die Person selbst bleibt erhalten.' : ''}`)) return
    try {
      await window.api.deleteParticipant(entry.id)
      await data?.onChanged('Beteiligte Person entfernt', { kind: 'participant', id: entry.id })
    } catch (error) {
      data?.onError(`Beteiligte Person konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  return (
    <div className="event-line" ref={line}>
      <div className={className}>
        {children}
        {mayAdd && <>{' '}<button type="button" className="link-button" aria-label={`${label}: Beteiligte hinzufügen`} data-participant=""
          onClick={() => setEditing({ id: '', role: suggestedRole(event.fact, type), ...event })}>Beteiligte hinzufügen</button></>}
        {media.button && <>{' '}{media.button}</>}
      </div>
      {data && entries.length > 0 && (
        <ul className="participants" aria-label={`Beteiligte: ${label}`}>
          {entries.map((entry) => {
            const person = data.people.find(({ id }) => id === entry.participantId)
            const name = person ? displayName(person) : entry.name ?? ''
            return (
              <li key={entry.id}>
                {roleName(entry, person?.sex)}:{' '}
                {person ? <>
                  <button type="button" className="name-button" onClick={() => data.onOpen(person.id)}>{name}</button>
                  {' '}<span className="hint">{formatLifeDates(person)}</span>
                </> : name}{' '}
                {mayEdit && <span className="participant-actions">
                  <button type="button" className="link-button" aria-label={`${label}, ${name}: Bearbeiten`} data-participant={entry.id}
                    onClick={() => setEditing(entry)}>Bearbeiten</button>{' '}
                  <button type="button" className="link-button" aria-label={`${label}, ${name}: Entfernen`}
                    onClick={() => remove(entry, name)}>Entfernen</button>
                </span>}
                {entry.notes && <div className="hint multiline">{entry.notes}</div>}
              </li>
            )
          })}
        </ul>
      )}
      {data && editing && (
        <ParticipantForm key={editing.id} participant={editing} label={label} data={data} onClose={() => {
          closed.current = editing.id
          setEditing(null)
        }} />
      )}
      {media.content}
    </div>
  )
}

/** Beteiligte an Heirat und Scheidung; die Angaben selbst nennt „describeEvents“. */
export function PartnershipParticipants({ relationship }: { relationship: Relationship }) {
  const data = useContext(ParticipantsContext)
  const mayEdit = useEditing()
  const hasMedia = useHasMedia()
  const labels = { marriage: 'Heirat', divorce: 'Scheidung' }
  return (['marriage', 'divorce'] as const).map((fact) => {
    const event = { relationshipId: relationship.id, fact }
    if (!data || (!relationship[fact] || (!mayEdit && !data.byEvent.has(eventKey(event)))) && !hasMedia(event)) return null
    return <EventLine key={fact} event={event} label={labels[fact]} className="hint">{labels[fact]}</EventLine>
  })
}

/** Woran die Person bei anderen beteiligt war. */
export function Involvements({ person }: { person: Person }) {
  const data = useContext(ParticipantsContext)
  const entries = data ? involvementsOf(person.id, data.participants, data.people, data.relationships) : []
  if (!data || entries.length === 0) return null
  return (
    <>
      <h4 id="involvements-title">Beteiligt an Ereignissen</h4>
      <ul className="participants" aria-labelledby="involvements-title">
        {entries.map(({ id, when, text, owners, notes }) => (
          <li key={id}>
            {when && `${when} `}{text}{' '}
            {owners.map((owner, index) => (
              <span key={owner.id}>
                {index > 0 && ' und '}
                <button type="button" className="name-button" onClick={() => data.onOpen(owner.id)}>{displayName(owner)}</button>
              </span>
            ))}
            {notes && <div className="hint multiline">{notes}</div>}
          </li>
        ))}
      </ul>
    </>
  )
}
