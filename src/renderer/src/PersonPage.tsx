import { useContext, useMemo } from 'react'
import type { ReactNode } from 'react'
import { citableDetails, sexLabels } from '../../shared/details'
import { familyOf } from '../../shared/kinship'
import type { Relative } from '../../shared/kinship'
import { formatEvent, formatLifeDates } from '../../shared/life-event'
import { eventKey } from '../../shared/participants'
import { displayName } from '../../shared/person-name'
import type { Person, Relationship } from '../../shared/types'
import { DetailLines } from './DetailFields'
import { EventLine, Involvements, ParticipantsContext, PartnershipParticipants } from './Participants'
import { describeEvents } from './RelationshipPanel'
import { relationshipLabels } from '../../shared/relationship'
import { useEditing } from './permissions'
import { inAndroidApp } from './runtime'
import { Timeline } from './Timeline'
import { useHasMedia } from './MediaAt'

import { MediaContext } from './media-context'
import { errorMessage } from '../../shared/error-message'
import { PersonPortrait } from './PortraitDialog'
import { usePortraits } from './usePortraits'

interface PersonPageProps {
  person: Person
  people: Person[]
  relationships: Relationship[]
  onOpen: (personId: string) => void
  onEdit: () => void
  onDelete: () => void
  /** Fehlt im Browser. */
  onMerge?: () => void
  onShowInTree: () => void
  onShowKinship: () => void
  onShowBranch: (direction: 'ancestors' | 'descendants') => void
  onShowList: () => void
  onAddRelationship: (initial: Partial<Relationship>) => void
  onEditRelationship: (relationshipId: string) => void
  /** Die Aufgaben der Person, über den Angaben. */
  tasks?: ReactNode
  /** Belege und Medien der Person. */
  children: (details: ReturnType<typeof citableDetails>) => ReactNode
}

export function PersonPage(props: PersonPageProps) {
  const editing = useEditing()
  const { person, people, relationships, onOpen, onAddRelationship, onEditRelationship } = props
  const participants = useContext(ParticipantsContext)
  const born = { personId: person.id, fact: 'birth' } as const
  const died = { personId: person.id, fact: 'death' } as const
  const hasMedia = useHasMedia()
  const family = useMemo(() => familyOf(person.id, people, relationships), [person.id, people, relationships])
  const birth = formatEvent({
    date: person.birthDate, place: person.birthPlace, placeAccuracy: person.birthPlaceAccuracy,
    description: person.birthDescription
  })

  const personLink = (relative: Person): ReactNode => (
    <>
      <button type="button" className="name-button" onClick={() => onOpen(relative.id)}>{displayName(relative)}</button>
      {' '}<span className="hint">{formatLifeDates(relative)}</span>
    </>
  )

  function renderGroup(title: string, relatives: Relative[], addLabel: string, initial: Partial<Relationship>) {
    return (
      <div className="family-group">
        <h4>{title}</h4>
        {relatives.length > 0 && (
          <ul>
            {relatives.map(({ person: relative, relationship }) => (
              <li key={relationship.id}>
                <div className="entry">
                  {personLink(relative)}
                  <div className="hint">
                    {relationship.type === 'partner' ? describeEvents(relationship)
                      : relationship.type === 'parent_child' ? '' : relationshipLabels[relationship.type]}
                  </div>
                  {relationship.type === 'partner' && <PartnershipParticipants relationship={relationship} />}
                </div>
                {editing && <button type="button" className="link-button" aria-label={`Beziehung zu ${displayName(relative)} bearbeiten`}
                  onClick={() => onEditRelationship(relationship.id)}>Beziehung bearbeiten</button>}
              </li>
            ))}
          </ul>
        )}
        {editing
          ? <button type="button" className="link-button" onClick={() => onAddRelationship(initial)}>{addLabel}</button>
          : relatives.length === 0 && <p className="hint">Keine Angabe</p>}
      </div>
    )
  }

  const media = useContext(MediaContext)
  const portrait = usePortraits([person.id], media?.records).portraits.get(person.id)
  async function removePortrait() {
    if (!media || !portrait || !window.confirm('Porträt entfernen? Das Bild selbst bleibt erhalten.')) return
    try {
      await window.api.deletePortrait(portrait.id)
      await media.onChanged('Porträt entfernt')
    } catch (error) {
      media.onError(`Das Porträt konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  return (
    <article className="person-page" aria-labelledby="person-title">
      <div className="page-heading">
        <div>
          <h2 id="person-title">{displayName(person)}{person.private && <span className="badge">privat</span>}</h2>
          <p className="hint">{formatLifeDates(person)}</p>
          {portrait && <PersonPortrait portrait={portrait} name={displayName(person)} onRemove={() => void removePortrait()} />}
        </div>
        <div className="person-actions">
          {editing && <button type="button" className="primary" onClick={props.onEdit}>Bearbeiten</button>}
          <button type="button" onClick={props.onShowInTree}>Im Stammbaum zeigen</button>
          <button type="button" onClick={props.onShowKinship}>Verwandtschaft berechnen</button>
          {editing && props.onMerge && <button type="button" onClick={props.onMerge}>Zusammenführen</button>}
          {editing && <button type="button" className="danger" onClick={props.onDelete}>Löschen</button>}
        </div>
      </div>
      {props.tasks}
      <div className="person-columns">
        <section className="card" aria-labelledby="facts-title">
          <h3 id="facts-title">Angaben</h3>
          {(birth || editing || participants?.byEvent.has(eventKey(born)) || hasMedia(born)) && (
            <EventLine event={born} label="Geburt" className="fact">{['Geburt', birth].filter(Boolean).join(': ')}</EventLine>
          )}
          {(person.death || hasMedia(died)) && (
            <EventLine event={died} label="Tod" className="fact">
              {['Tod', person.death && formatEvent(person.death)].filter(Boolean).join(': ')}
            </EventLine>
          )}
          {person.sex && <p>Geschlecht: {sexLabels[person.sex] ?? person.sex}</p>}
          <DetailLines owner={{ personId: person.id }} callName={person.callName} nickname={person.nickname} names={person.names} events={person.events} />
          <Involvements person={person} />
          <Timeline person={person} people={people} relationships={relationships} onOpen={onOpen} />
          {person.notes && <><h4>Notizen</h4><p className="multiline">{person.notes}</p></>}
          {props.children(citableDetails(person))}
        </section>
        <section className="card" aria-labelledby="family-title">
          <h3 id="family-title">Familie</h3>
          {renderGroup('Eltern', family.parents, 'Elternteil hinzufügen', { type: 'parent_child', toPersonId: person.id })}
          {renderGroup('Partner', family.partners, 'Partner hinzufügen', { type: 'partner', fromPersonId: person.id })}
          {renderGroup('Kinder', family.children, 'Kind hinzufügen', { type: 'parent_child', fromPersonId: person.id })}
          {family.siblings.length > 0 && (
            <div className="family-group">
              <h4>Geschwister</h4>
              <ul>{family.siblings.map((sibling) => <li key={sibling.id}><div>{personLink(sibling)}</div></li>)}</ul>
            </div>
          )}
          <button type="button" className="link-button" onClick={() => props.onShowBranch('ancestors')}>
            Vorfahren auflisten</button>
          <button type="button" className="link-button" onClick={() => props.onShowBranch('descendants')}>
            Nachkommen auflisten</button>
          <button type="button" className="link-button" onClick={props.onShowList}>
            {inAndroidApp ? 'Liste anzeigen' : 'Liste drucken'}</button>
        </section>
      </div>
    </article>
  )
}
