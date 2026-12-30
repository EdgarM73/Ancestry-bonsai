import { useEffect, useMemo, useRef, useState } from 'react'
import { formatLifeDates } from '../../shared/life-event'
import { paginate } from '../../shared/paging'
import { checkPeople, type Hint, type HintGroup } from '../../shared/people-check'
import { displayName } from '../../shared/person-name'
import type { Person, Relationship } from '../../shared/types'
import { Pager } from './Paging'

interface CheckPageProps {
  people: Person[]
  relationships: Relationship[]
  /** Auch die zu ausgeblendeten Personen. */
  allRelationships: Relationship[]
  /** Kennungen der Hinweise, die jemand für richtig befunden hat. */
  checked: string[]
  /** Speichert die neue Liste; meldet einen Fehler selbst und lässt dann alles, wie es ist. */
  onChecked: (keys: string[]) => Promise<void>
  onOpen: (personId: string) => void
}

const groups: Array<{ group: HintGroup; title: string; hint?: string }> = [
  { group: 'impossible', title: 'Unmögliche Angaben' },
  { group: 'unlikely', title: 'Unwahrscheinliche Angaben' },
  {
    group: 'living', title: 'Vielleicht noch lebend und nicht privat',
    hint: 'Kennzeichnen Sie lebende Personen als privat, bevor Sie den Stammbaum freigeben.'
  },
  { group: 'gaps', title: 'Lücken' }
]

/** Bleibt bestehen, damit „Zurück“ von einer Person wieder an dieselbe Stelle führt. */
const shown = new Map<HintGroup, { open: boolean; page: number }>()
const shownOf = (group: HintGroup) => shown.get(group) ?? { open: group !== 'gaps', page: 1 }

export function CheckPage({ people, relationships, allRelationships, checked, onChecked, onOpen }: CheckPageProps) {
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const saved = useRef(false)
  useEffect(() => {
    if (busy || !saved.current) return
    saved.current = false
    // Mit dem letzten Hinweis einer Gruppe verschwindet auch deren Liste.
    if (document.activeElement === document.body) heading.current?.focus()
  }, [busy])
  const hints = useMemo(
    () => checkPeople(people, relationships, new Date().getFullYear(), allRelationships), [people, relationships, allRelationships])
  const names = useMemo(() => new Map(people.map((person) => [person.id, person])), [people])
  const accepted = useMemo(() => new Set(checked), [checked])
  const visible = hints.filter(({ key }) => !accepted.has(key))
  const hidden = hints.length - visible.length
  const count = visible.filter(({ group }) => group !== 'gaps').length

  /** Solange gespeichert wird, sind die Knöpfe gesperrt; sonst überschriebe ein zweiter Klick den ersten. */
  async function save(keys: string[]) {
    setBusy(true)
    try {
      await onChecked(keys)
    } finally {
      saved.current = true
      setBusy(false)
    }
  }

  return (
    <section className="check-page" aria-labelledby="check-title">
      <h2 id="check-title" ref={heading} tabIndex={-1}>Bestand prüfen ({count})</h2>
      <p className="hint">Die App sucht im ganzen Stammbaum nach Angaben, die nicht stimmen können oder fehlen. Sie ändert dabei
        nichts. Was stimmt, blenden Sie mit „Ist in Ordnung“ aus; ändern sich die Angaben, erscheint der Hinweis wieder.</p>
      {count === 0 && <p>Keine Auffälligkeiten gefunden.</p>}
      {groups.map(({ group, title, hint }) => {
        const entries = visible.filter((entry) => entry.group === group)
        return entries.length > 0 && (
          <HintList key={group} group={group} title={title} hint={hint} hints={entries} people={names} busy={busy}
            onAccept={(key) => save([...checked, key])} onOpen={onOpen} />
        )
      })}
      {hidden > 0 && (
        <p>{hidden === 1 ? '1 Hinweis' : `${hidden} Hinweise`} ausgeblendet.{' '}
          <button type="button" className="link-button" disabled={busy} onClick={() => void save([])}>Wieder zeigen</button></p>
      )}
    </section>
  )
}

interface HintListProps {
  group: HintGroup
  title: string
  hint?: string
  hints: Hint[]
  people: Map<string, Person>
  busy: boolean
  onAccept: (key: string) => Promise<void>
  onOpen: (personId: string) => void
}

function HintList({ group, title, hint, hints, people, busy, onAccept, onOpen }: HintListProps) {
  const [pageNumber, setPageNumber] = useState(shownOf(group).page)
  const list = useRef<HTMLUListElement>(null)
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const nextFocus = useRef<number>(undefined)
  const page = paginate(hints, pageNumber, 25)
  useEffect(() => {
    if (busy || nextFocus.current === undefined) return
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>('.accept-hint')
    buttons?.[Math.min(nextFocus.current, buttons.length - 1)]?.focus()
    nextFocus.current = undefined
  }, [busy, hints])

  return (
    <details className="card" open={shownOf(group).open}
      onToggle={({ currentTarget }) => shown.set(group, { ...shownOf(group), open: currentTarget.open })}>
      <summary>{title} ({hints.length})</summary>
      {hint && <p className="hint">{hint}</p>}
      <ul ref={list}>
        {page.items.map(({ key, personId, text }, index) => {
          const person = people.get(personId)
          return person && (
            <li key={key}>
              <div className="entry">
                <button type="button" className="name-button" onClick={() => onOpen(personId)}>{displayName(person)}</button>{' '}
                <span className="hint">{formatLifeDates(person)}</span>
                <div>{text}</div>
              </div>
              <button type="button" className="accept-hint" disabled={busy} aria-label={`${displayName(person)}: Ist in Ordnung`}
                onClick={() => {
                  nextFocus.current = index
                  void onAccept(key)
                }}>Ist in Ordnung</button>
            </li>
          )
        })}
      </ul>
      <Pager page={page} label={title} onPage={(next) => {
        shown.set(group, { ...shownOf(group), page: next })
        setPageNumber(next)
      }} />
    </details>
  )
}
