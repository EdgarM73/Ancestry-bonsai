import { useMemo, useState } from 'react'
import { citableDetails } from '../../shared/details'
import { formatLifeDates } from '../../shared/life-event'
import { familyUnits, listAncestors, listDescendants, parentIdsOf, partnersOf, type FamilyUnit } from '../../shared/person-list'
import { eventKey, roleName } from '../../shared/participants'
import { displayName } from '../../shared/person-name'
import { px } from '../../shared/print-layout'
import { protectPeople, type PrivatePeople } from '../../shared/private-people'
import { formatCitation } from '../../shared/source'
import type { AppSettings, Participant, Person, Relationship, SourceRecords } from '../../shared/types'
import { ListPaper, type ListContent, type ListData } from './ListPaper'
import { PersonPicker } from './PersonPicker'
import { PrivatePeopleField, PrivatePeopleWarnings, usePrinting, type DesktopPrinter } from './printing'
import { usePageSize } from './usePageSize'

export type ListForm = ListContent['form']

interface ListChoices {
  form: ListForm
  /** 0 steht für alle. */
  generations: number
  /** Stelle in den Familien der Person. */
  family: number
  events: boolean
  notes: boolean
  citations: boolean
  participants: boolean
}

interface ListPageProps {
  people: Person[]
  relationships: Relationship[]
  records: SourceRecords
  participants: Participant[]
  personId: string | undefined
  onSelect: (personId: string | undefined) => void
  settings: AppSettings
  /** Trifft in der Android-App nicht zu; dort dient die Liste nur zum Lesen. */
  canPrint: boolean
  desktop?: DesktopPrinter
  onStatus: (status: string) => void
  initial?: Partial<ListChoices>
}

const formNames: Record<ListForm, string> = {
  ancestors: 'Ahnenliste', descendants: 'Nachkommenliste', family: 'Familienblatt'
}
const generationChoices = [2, 3, 4, 5, 6, 8, 10]
const page = { width: px(210), height: px(297) }
const nobody = new Set<string>()

function idsIn(content: ListContent): Set<string> {
  if (content.form !== 'family') {
    return new Set(content.list.entries.flatMap(({ personId, partners, otherParentIds, coParentIds }) =>
      [personId, ...partners.map((partner) => partner.personId), ...otherParentIds, ...coParentIds]))
  }
  const { personId, unit, parentsOf, partnersOf: partners } = content
  const adults = [personId, ...unit.partnerId ? [unit.partnerId] : []]
  return new Set([...adults, ...adults.flatMap(parentsOf),
    ...unit.children.flatMap((child) => [child.personId, ...partners(child.personId).map((partner) => partner.personId)])])
}

export function ListPage(props: ListPageProps) {
  const { people, relationships, records, settings, canPrint, desktop, onStatus, onSelect } = props
  const [choices, setChoices] = useState<ListChoices>(
    { form: 'ancestors', generations: 5, family: 0, events: true, notes: false, citations: false, participants: false, ...props.initial })
  const [ownTitle, setOwnTitle] = useState<string | null>(null)
  const [privatePeople, setPrivatePeople] = useState<PrivatePeople>(settings.exportPrivatePeople)
  const { busy, print, savePdf } = usePrinting(desktop, onStatus)
  const { form, generations, events, notes, citations } = choices
  // Beteiligte an einem weiteren Ereignis stehen nur mit diesem auf dem Papier.
  const participants = useMemo(() => !choices.participants ? []
    : props.participants.filter(({ fact }) => fact !== 'event' || events), [props.participants, choices.participants, events])
  const root = people.find(({ id }) => id === props.personId)

  const { content, units, privateIds, hasPlainNames } = useMemo(() => {
    const build = (hidden: Set<string>): { content?: ListContent; units: FamilyUnit[] } => {
      if (!root || hidden.has(root.id)) return { units: [] }
      if (form !== 'family') {
        const list = (form === 'ancestors' ? listAncestors : listDescendants)(
          root.id, people, relationships, generations || Infinity, hidden)
        return { content: { form, list }, units: [] }
      }
      const units = familyUnits(root.id, people, relationships, hidden)
      return {
        units,
        content: {
          form, personId: root.id, unit: units[choices.family] ?? units[0],
          parentsOf: (id) => parentIdsOf(id, people, relationships, hidden),
          partnersOf: (id) => partnersOf(id, people, relationships, hidden)
        }
      }
    }
    const allPrivate = new Set(people.filter((person) => person.private).map(({ id }) => id))
    const everyone = build(nobody)
    // Beim Familienblatt zählen alle Familien, sonst wäre eine mit privatem Partner nicht zu erreichen.
    const { content } = everyone
    const ids = !content ? nobody : content.form !== 'family' ? idsIn(content)
      : new Set(everyone.units.flatMap((unit) => [...idsIn({ ...content, unit })]))
    const pairs = new Map(relationships.map(({ id, fromPersonId, toPersonId }) => [id, [fromPersonId, toPersonId]]))
    const guests = participants.filter(({ personId, relationshipId }) =>
      (personId ? [personId] : pairs.get(relationshipId ?? '') ?? ['']).every((id) => ids.has(id)))
    return {
      ...(privatePeople === 'exclude' && allPrivate.size > 0 ? build(allPrivate) : everyone),
      privateIds: new Set([...ids, ...guests.flatMap(({ participantId }) => participantId ?? [])].filter((id) => allPrivate.has(id))),
      hasPlainNames: guests.some(({ participantId }) => !participantId)
    }
  }, [people, relationships, participants, root, form, generations, choices.family, privatePeople])

  const data = useMemo((): ListData => {
    const shown = new Map(protectPeople(people, privatePeople).map((person) => [person.id, person]))
    const isShielded = (id: string): boolean => {
      const person = shown.get(id)
      return privatePeople !== 'include' && (!person || Boolean(person.private))
    }
    const sources = new Map(records.sources.map((source) => [source.id, source]))
    const owners = new Map<string, Pick<Person, 'names' | 'events'>>([...people, ...relationships].map((owner) => [owner.id, owner]))
    const lines = new Map<string, string[]>()
    for (const citation of citations ? records.citations : []) {
      const owner = citation.personId ?? citation.relationshipId
      if (!owner || (citation.personId && isShielded(citation.personId))) continue
      const label = citation.detailId
        && citableDetails(owners.get(owner) ?? {}).find(({ id }) => id === citation.detailId)?.label
      lines.set(owner, [...lines.get(owner) ?? [], formatCitation(citation, sources.get(citation.sourceId), label || undefined)])
    }
    const guests = new Map<string, string[]>()
    for (const entry of participants) {
      // Wie im Export: Private fehlen auch beim Ersetzen, und mit ihnen, wer an ihren Ereignissen beteiligt war.
      if ([entry.personId, entry.participantId].some((id) => id && isShielded(id))) continue
      const person = entry.participantId ? shown.get(entry.participantId) : undefined
      const name = `${person ? displayName(person) : entry.name} (${roleName(entry, person?.sex)})`
      const key = eventKey(entry)
      guests.set(key, [...guests.get(key) ?? [], [name, notes && entry.notes].filter(Boolean).join(', ')])
    }
    return {
      participants: (event) => guests.get(eventKey(event)) ?? [],
      person: (id) => shown.get(id) ?? { id, firstName: '', lastName: '' },
      isOpen: ({ fromPersonId, toPersonId }) => !isShielded(fromPersonId) && !isShielded(toPersonId),
      citations: (owner) => lines.get(owner) ?? [],
      events, notes
    }
  }, [people, relationships, records, participants, privatePeople, events, notes, citations])

  const nameOf = (id: string | undefined): string | undefined => {
    const person = people.find((entry) => entry.id === id)
    return person && (!person.private || privatePeople === 'include') ? displayName(person) : undefined
  }
  const partnerName = content?.form === 'family' ? nameOf(content.unit.partnerId) : undefined
  const names = [nameOf(root?.id), partnerName].filter(Boolean).join(' und ')
  // Der Name stünde sonst trotz Weglassen auf dem Papier und in den Eigenschaften des PDFs.
  const title = ownTitle ?? (names ? `${formNames[form]} von ${names}` : formNames[form])
  usePageSize(page, title.trim() || formNames[form], true)
  const namesPrivate = privatePeople !== 'include' && people.some((person) =>
    person.private && privateIds.has(person.id) && title.toLowerCase().includes(displayName(person).toLowerCase()))

  function choose(changes: Partial<ListChoices>) {
    // Ein geänderter Titel nennt sonst weiter die vorige Form oder Familie.
    if (changes.form !== undefined || changes.family !== undefined) setOwnTitle(null)
    setChoices({ ...choices, ...changes })
  }
  function choosePerson(id: string | undefined) {
    setOwnTitle(null)
    setChoices({ ...choices, family: 0 })
    onSelect(id)
  }
  function choosePrivatePeople(next: PrivatePeople) {
    // Die Familien zählen ohne Weggelassene anders; der Titel kann noch einen Namen aus der Vorgabe enthalten.
    setChoices({ ...choices, family: 0 })
    if (privatePeople === 'include' && next !== 'include') setOwnTitle(null)
    setPrivatePeople(next)
  }

  const list = content && content.form !== 'family' ? content.list : undefined
  // In der Nachkommenliste stehen auch die Partner ausführlich.
  const count = new Set(list?.entries.flatMap(({ personId, partners }) =>
    [personId, ...form === 'descendants' ? partners.map((partner) => partner.personId) : []])).size
  const checkbox = (key: 'events' | 'notes' | 'citations' | 'participants', label: string) => (
    <label className="checkbox-label">
      <input type="checkbox" checked={choices[key]} onChange={(event) => choose({ [key]: event.target.checked })} /> {label}
    </label>
  )

  return (
    <div className="print-page">
      <section className="import-panel" aria-labelledby="list-title">
        <h2 id="list-title">{canPrint ? 'Liste drucken' : 'Liste anzeigen'}</h2>
        <PersonPicker label="Ausgangsperson" people={people} relationships={relationships}
          selected={root && [displayName(root), formatLifeDates(root)].filter(Boolean).join(' ')}
          onSelect={choosePerson} onClear={() => choosePerson(undefined)} />
        <div className="form-grid">
          <label>
            Form
            <select value={form} onChange={(event) => choose({ form: event.target.value as ListForm, family: 0 })}>
              {Object.entries(formNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {form !== 'family' && (
            <label>
              Generationen
              <select value={generations} onChange={(event) => choose({ generations: Number(event.target.value) })}>
                {generationChoices.map((value) => <option key={value} value={value}>{value}</option>)}
                <option value={0}>Alle</option>
              </select>
            </label>
          )}
          {units.length > 1 && (
            <label>
              Familie
              <select value={choices.family} onChange={(event) => choose({ family: Number(event.target.value) })}>
                {units.map(({ partnerId }, index) => (
                  <option key={partnerId ?? ''} value={index}>
                    {partnerId ? `mit ${displayName(data.person(partnerId))}` : 'ohne zweiten Elternteil'}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Titel
            <input value={title} maxLength={200} onChange={(event) => setOwnTitle(event.target.value)} />
          </label>
          {privateIds.size > 0 && (
            <PrivatePeopleField count={privateIds.size} value={privatePeople} onChange={choosePrivatePeople} />
          )}
        </div>
        <div className="list-choices" role="group" aria-label="Zusätzliche Angaben">
          {checkbox('events', 'Weitere Ereignisse')}
          {checkbox('notes', 'Notizen')}
          {checkbox('citations', 'Belege')}
          {checkbox('participants', 'Beteiligte')}
        </div>
        <PrivatePeopleWarnings count={privateIds.size} value={privatePeople} namesPrivate={namesPrivate} />
        {(notes || citations) && (
          <p className="field-warning">Notizen und Belege können private Personen im Text nennen. Bitte vor dem Weitergeben durchlesen.</p>
        )}
        {hasPlainNames && (
          <p className="field-warning">Bei Beteiligten ohne eigenen Eintrag lässt sich nicht erkennen, ob sie privat sind. Bitte vor dem Weitergeben prüfen.</p>
        )}
        {list?.cut && (
          <p className="field-warning">
            An weggelassenen privaten Personen endet die Linie. Mit „Durch ‚Privat‘ ersetzen“ bleibt sie vollständig.
          </p>
        )}
        {content?.form === 'family' && privatePeople === 'exclude' && privateIds.size > 0 && (
          <p className="field-warning">Private Personen fehlen auf dem Familienblatt.</p>
        )}
        <p role="status">
          {!root ? 'Bitte eine Ausgangsperson auswählen.'
            : !content ? 'Die Ausgangsperson ist privat und wird weggelassen.'
            : list && <strong>{count} {count === 1 ? 'Person' : 'Personen'}{list.limited && ', weitere Generationen sind erfasst'}</strong>}
        </p>
        {canPrint && (
          <>
            <div className="actions">
              <button type="button" className="primary" disabled={busy || !content} onClick={() => print('A4', false)}>Drucken</button>
              {desktop && <button type="button" disabled={busy || !content} onClick={() => savePdf('list')}>Als PDF speichern</button>}
            </div>
            <p className="hint">
              {!desktop && 'Im Druckdialog können Sie auch als PDF speichern. '}Das PDF ist nicht verschlüsselt.
            </p>
          </>
        )}
      </section>
      {content && <ListPaper title={title} date={new Date().toLocaleDateString('de-DE')} content={content} data={data} />}
    </div>
  )
}
