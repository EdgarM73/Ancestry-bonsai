import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { describeEvent, describeName } from '../../shared/details'
import { formatEvent, formatLifeDates } from '../../shared/life-event'
import { occasionOf, type EventRef } from '../../shared/participants'
import type { FamilyUnit, ListEntry, ListPartner, PersonList } from '../../shared/person-list'
import { displayName } from '../../shared/person-name'
import type { FurtherEvent, Person, Relationship } from '../../shared/types'
import { describeEvents } from './RelationshipPanel'

/** Was gedruckt werden darf. Geschützte Personen kommen hier schon ohne ihre Angaben an. */
export interface ListData {
  person: (id: string) => Person
  /** Trifft nicht zu, wenn die Beziehung etwas über eine geschützte Person verriete. */
  isOpen: (relationship: Relationship) => boolean
  /** Fertige Zeilen je Person oder Beziehung; ohne Belege leer. */
  citations: (ownerId: string) => string[]
  /** Namen mit Rolle; ohne Beteiligte leer. */
  participants: (event: EventRef) => string[]
  events: boolean
  notes: boolean
}

export type ListContent =
  | { form: 'ancestors' | 'descendants'; list: PersonList }
  | { form: 'family'; personId: string; unit: FamilyUnit; parentsOf: (personId: string) => string[]; partnersOf: (personId: string) => ListPartner[] }

const originNames = { adoptive: 'Adoption', foster: 'Pflegefamilie' }
const maxIndent = 6

/** Zum Beispiel „Generation 3 – Urgroßeltern“. */
function generationTitle(generation: number): string {
  const names = ['Ausgangsperson', 'Eltern', 'Großeltern', 'Urgroßeltern', 'Ururgroßeltern']
  return generation === 0 ? names[0] : `Generation ${generation} – ${names[generation] ?? `${generation - 2}-fache Urgroßeltern`}`
}

/** „occasion“ fehlt, wenn das Ereignis unmittelbar darüber steht. */
function Guests({ event, occasion, data }: { event: EventRef; occasion?: string; data: ListData }) {
  const names = data.participants(event)
  return names.length > 0 && <div className="list-text">Beteiligte{occasion && ` ${occasion}`}: {names.join('; ')}</div>
}

const PartnershipGuests = ({ relationship, data }: { relationship: Relationship; data: ListData }): ReactNode =>
  (['marriage', 'divorce'] as const).map((fact) => relationship[fact] && (
    <Guests key={fact} event={{ relationshipId: relationship.id, fact }} occasion={occasionOf(fact)} data={data} />
  ))

type Owner = { personId: string } | { relationshipId: string }

function Extras({ events, notes, owner, data }: { events?: FurtherEvent[]; notes?: string; owner: Owner; data: ListData }) {
  const citations = data.citations('personId' in owner ? owner.personId : owner.relationshipId)
  return (
    <>
      {data.events && events?.map((event) => (
        <Fragment key={event.id}>
          <div className="list-text">
            {[describeEvent(event), data.notes && event.notes].filter(Boolean).join('\n')}
          </div>
          <Guests event={{ ...owner, fact: 'event', detailId: event.id }} data={data} />
        </Fragment>
      ))}
      {data.notes && notes && <div className="list-text">Notizen: {notes}</div>}
      {citations.length > 0 && <div className="list-text">Belege: {citations.join('; ')}</div>}
    </>
  )
}

function Facts({ person, data }: { person: Person; data: ListData }) {
  const birth = formatEvent({
    date: person.birthDate, place: person.birthPlace, placeAccuracy: person.birthPlaceAccuracy, description: person.birthDescription
  })
  const born = { personId: person.id, fact: 'birth' } as const
  const died = { personId: person.id, fact: 'death' } as const
  return (
    <>
      {(birth || data.participants(born).length > 0) && <div>* {birth}</div>}
      <Guests event={born} occasion={occasionOf('birth')} data={data} />
      {person.death && <div>{['†', formatEvent(person.death)].filter(Boolean).join(' ')}</div>}
      <Guests event={died} occasion={occasionOf('death')} data={data} />
      {person.callName && <div>Rufname: {person.callName}</div>}
      {person.nickname && <div>Spitzname: {person.nickname}</div>}
      {person.names?.map((name) => <div key={name.id}>{describeName(name)}</div>)}
      <Extras events={person.events} notes={person.notes} owner={{ personId: person.id }} data={data} />
    </>
  )
}

/** Name und Lebensdaten in einer Zeile. */
const brief = (person: Person): string => [displayName(person), formatLifeDates(person)].filter(Boolean).join(' ')

const Origin = ({ origin }: { origin: ListEntry['origin'] }): ReactNode => origin && ` (${originNames[origin]})`

/** „full“ nennt auch die Angaben des Partners, der sonst nirgends ausführlich steht. */
function Partner({ partner: { personId, relationship, see }, full, data }: { partner: ListPartner; full: boolean; data: ListData }) {
  const person = data.person(personId)
  const open = data.isOpen(relationship)
  const events = open && describeEvents(relationship)
  return (
    <div className="list-partner">
      <div>oo <strong>{displayName(person)}</strong>{!full && formatLifeDates(person) && ` ${formatLifeDates(person)}`}
        {events && `, ${events}`}{see && `, siehe ${see}`}</div>
      {open && <PartnershipGuests relationship={relationship} data={data} />}
      {open && <Extras events={relationship.events} notes={relationship.notes} owner={{ relationshipId: relationship.id }} data={data} />}
      {full && !see && <Facts person={person} data={data} />}
    </div>
  )
}

function Entry({ entry, full, data }: { entry: ListEntry; full: boolean; data: ListData }) {
  const person = data.person(entry.personId)
  const names = (ids: string[]): string => ids.map((id) => displayName(data.person(id))).join(' und ')
  return (
    <li className="list-entry" style={full ? { marginLeft: Math.min(entry.generation, maxIndent) * 18 } : undefined}>
      <span className="list-number">{entry.number}</span>
      <div className="list-body">
        <div><strong>{displayName(person)}</strong><Origin origin={entry.origin} />{entry.see && `, siehe ${entry.see}`}</div>
        {!entry.see && (
          <>
            {entry.coParentIds.length > 0 && <div>Kind mit {names(entry.coParentIds)}</div>}
            <Facts person={person} data={data} />
            {entry.partners.map((partner) => <Partner key={partner.relationship.id} partner={partner} full={full} data={data} />)}
            {entry.otherParentIds.length > 0 && <div>Weitere Eltern: {names(entry.otherParentIds)}</div>}
          </>
        )}
      </div>
    </li>
  )
}

function Ancestors({ list, data }: { list: PersonList; data: ListData }) {
  const generations = new Map<number, ListEntry[]>()
  for (const entry of list.entries) {
    const known = generations.get(entry.generation)
    if (known) known.push(entry)
    else generations.set(entry.generation, [entry])
  }
  return [...generations].map(([generation, entries]) => (
    <section key={generation}>
      <h4>{generationTitle(generation)}</h4>
      <ul>{entries.map((entry) => <Entry key={entry.number} entry={entry} full={false} data={data} />)}</ul>
    </section>
  ))
}

function Family({ content, data }: { content: Extract<ListContent, { form: 'family' }>; data: ListData }) {
  const { personId, unit: { partnerId, relationship, children }, parentsOf, partnersOf } = content
  const renderAdult = (id: string): ReactNode => {
    const parents = parentsOf(id)
    return (
      <li key={id} className="list-entry"><div className="list-body">
        <div><strong>{displayName(data.person(id))}</strong></div>
        <Facts person={data.person(id)} data={data} />
        {parents.length > 0 && <div>Eltern: {parents.map((parent) => brief(data.person(parent))).join(' und ')}</div>}
      </div></li>
    )
  }
  const open = relationship && data.isOpen(relationship)
  const events = open && describeEvents(relationship)
  return (
    <>
      <section>
        <h4>{partnerId ? 'Eltern' : 'Elternteil'}</h4>
        <ul>{[personId, partnerId].filter((id) => id !== undefined).map(renderAdult)}</ul>
        {events && <p>oo {events}</p>}
        {open && <PartnershipGuests relationship={relationship} data={data} />}
        {open && <Extras events={relationship.events} notes={relationship.notes} owner={{ relationshipId: relationship.id }} data={data} />}
      </section>
      <section>
        <h4>Kinder</h4>
        {children.length === 0 && <p>Keine Angabe</p>}
        <ul>
          {children.map(({ personId: childId, origin }, index) => (
            <li key={childId} className="list-entry">
              <span className="list-number">{index + 1}</span>
              <div className="list-body">
                <div><strong>{displayName(data.person(childId))}</strong><Origin origin={origin} /></div>
                <Facts person={data.person(childId)} data={data} />
                {partnersOf(childId).map((partner) => (
                  <Partner key={partner.relationship.id} partner={partner} full={false} data={data} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

/** Fließender Text; der Browser teilt ihn beim Drucken in Blätter. */
export function ListPaper({ title, date, content, data }: { title: string; date: string; content: ListContent; data: ListData }) {
  return (
    <article className="list-paper" aria-label="Vorschau">
      {title.trim() && <h3>{title}</h3>}
      <p className="list-legend">Stand {date} · * geboren · † gestorben · oo Ehe oder Partnerschaft</p>
      {content.form === 'ancestors' && <Ancestors list={content.list} data={data} />}
      {content.form === 'descendants' && (
        <ul>{content.list.entries.map((entry) => <Entry key={entry.number} entry={entry} full data={data} />)}</ul>
      )}
      {content.form === 'family' && <Family content={content} data={data} />}
    </article>
  )
}
