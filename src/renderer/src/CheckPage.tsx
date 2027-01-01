import { useEffect, useMemo, useRef, useState } from 'react'
import { formatLifeDates } from '../../shared/life-event'
import { paginate } from '../../shared/paging'
import { checkPeople, type Hint, type HintGroup } from '../../shared/people-check'
import { displayName } from '../../shared/person-name'
import { hasOpenTask } from '../../shared/tasks'
import type { Person, Relationship, Task } from '../../shared/types'
import { Pager } from './Paging'
import { useEditing } from './permissions'
import { confirmText, stillListed, toggled, type Selection } from './selection'

interface CheckPageProps {
  tasks: Task[]
  onRemember: (personId: string, text: string) => Promise<boolean>
  people: Person[]
  relationships: Relationship[]
  /** Auch die zu ausgeblendeten Personen. */
  allRelationships: Relationship[]
  /** Kennungen der Hinweise, die jemand für richtig befunden hat. */
  checked: string[]
  /** Speichert die neue Liste; meldet einen Fehler selbst und lässt dann alles, wie es ist. */
  onChecked: (keys: string[]) => Promise<void>
  /** Liefert, ob gespeichert wurde; meldet einen Fehler selbst. */
  onMarkPrivate: (personIds: string[]) => Promise<boolean>
  onOpen: (personId: string) => void
  /** Für die Tests; ohne Angabe gilt die gemerkte Auswahl. */
  initialSelection?: Selection
}

const groups: Array<{ group: HintGroup; title: string; hint?: string }> = [
  { group: 'impossible', title: 'Unmögliche Angaben' },
  { group: 'unlikely', title: 'Unwahrscheinliche Angaben' },
  {
    group: 'living', title: 'Vielleicht noch lebend und nicht privat',
    hint: 'Kennzeichnen Sie lebende Personen als privat, bevor Sie den Stammbaum freigeben.'
  },
  {
    group: 'unclear', title: 'Unklar, ob noch lebend',
    hint: 'Darunter sind oft Vorfahren, die sichtbar bleiben können. Kennzeichnen Sie nur, wer noch leben könnte.'
  },
  { group: 'gaps', title: 'Lücken' }
]

/** Zugeklappt und nicht in der Überschrift gezählt: In jedem älteren Stammbaum gibt es viele davon. */
const minor: HintGroup[] = ['unclear', 'gaps']
const markable: HintGroup[] = ['living', 'unclear']

/** Bleibt bestehen, damit „Zurück“ von einer Person wieder an dieselbe Stelle führt. */
const shown = new Map<HintGroup, { open: boolean; page: number }>()
const shownOf = (group: HintGroup) => shown.get(group) ?? { open: !minor.includes(group), page: 1 }
/** Übersteht ebenso „Zurück“ und das Neuladen, wenn jemand anderes den Stammbaum geändert hat. */
let remembered: Selection | undefined

export function CheckPage({ people, relationships, allRelationships, checked, onChecked, onMarkPrivate, onOpen, initialSelection, ...props }: CheckPageProps) {
  const editing = useEditing()
  const [busy, setBusy] = useState(false)
  const [selection, setSelection] = useState(initialSelection ?? remembered)
  const heading = useRef<HTMLHeadingElement>(null)
  const saved = useRef(false)
  const marked = useRef(false)
  useEffect(() => {
    if (busy || !saved.current) return
    saved.current = false
    // Mit dem letzten Hinweis einer Gruppe verschwindet auch deren Liste.
    if (document.activeElement === document.body) heading.current?.focus()
    // Der Hinweis mit „Rückgängig“ steht ganz oben, der benutzte Knopf weit unten.
    if (marked.current) window.scrollTo(0, 0)
    marked.current = false
  }, [busy])
  const hints = useMemo(
    () => checkPeople(people, relationships, new Date().getFullYear(), allRelationships), [people, relationships, allRelationships])
  const names = useMemo(() => new Map(people.map((person) => [person.id, person])), [people])
  const accepted = useMemo(() => new Set(checked), [checked])
  const visible = hints.filter(({ key }) => !accepted.has(key))
  const hidden = hints.length - visible.length
  const count = visible.filter(({ group }) => !minor.includes(group)).length

  function select(next: Selection | undefined) {
    remembered = next
    setSelection(next)
  }

  /** Solange gespeichert wird, sind die Knöpfe gesperrt; sonst überschriebe ein zweiter Klick den ersten. */
  async function whileBusy(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } finally {
      saved.current = true
      setBusy(false)
    }
  }

  const save = (keys: string[]): Promise<void> => whileBusy(() => onChecked(keys))

  async function mark(personIds: string[]) {
    if (!window.confirm(confirmText(personIds.length))) return
    await whileBusy(async () => {
      if (!await onMarkPrivate(personIds)) return
      select(undefined)
      marked.current = true
    })
  }

  return (
    <section className="check-page" aria-labelledby="check-title">
      <h2 id="check-title" ref={heading} tabIndex={-1}>Bestand prüfen ({count})</h2>
      <p className="hint">Die App sucht im ganzen Stammbaum nach Angaben, die nicht stimmen können oder fehlen. Das Prüfen selbst
        ändert nichts. Was stimmt, blenden Sie mit „Ist in Ordnung“ aus; ändern sich die Angaben, erscheint der Hinweis wieder.</p>
      {count === 0 && <p>Keine Auffälligkeiten gefunden.</p>}
      {groups.map(({ group, title, hint }) => {
        const entries = visible.filter((entry) => entry.group === group)
        return entries.length > 0 && (
          <HintList key={group} group={group} title={title} hint={hint} hints={entries} people={names} busy={busy}
            onAccept={(key) => save([...checked, key])} onOpen={onOpen}
            selected={selection?.group === group ? selection.ids : undefined}
            onSelect={markable.includes(group) ? (ids) => select(ids && { group, ids }) : undefined} onMark={mark}
            isRemembered={(personId, text) => hasOpenTask(props.tasks, personId, text)}
            onRemember={editing ? (personId, text) => whileBusy(async () => void await props.onRemember(personId, text)) : undefined} />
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
  /** Fehlt, solange in dieser Gruppe niemand ausgewählt wird. */
  selected?: ReadonlySet<string>
  /** Beginnt, ändert oder beendet die Auswahl; fehlt bei Gruppen ohne Auswahl. */
  onSelect?: (ids: ReadonlySet<string> | undefined) => void
  onMark: (personIds: string[]) => Promise<void>
  isRemembered: (personId: string, text: string) => boolean
  /** Fehlt beim Ansehen. */
  onRemember?: (personId: string, text: string) => Promise<void>
}

function HintList({
  group, title, hint, hints, people, busy, onAccept, onOpen, selected, onSelect, onMark, isRemembered, onRemember
}: HintListProps) {
  const [pageNumber, setPageNumber] = useState(shownOf(group).page)
  const list = useRef<HTMLUListElement>(null)
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const nextFocus = useRef<number>(undefined)
  const page = paginate(hints, pageNumber, 25)
  /** Die Zeile, deren Hinweis gerade gemerkt wurde; ihr Knopf weicht einem Text. */
  const remembering = useRef<number>(undefined)
  useEffect(() => {
    if (busy || remembering.current === undefined) return
    const rows = [...list.current?.children ?? []]
    const from = remembering.current
    const next = rows.slice(from + 1).map((row) => row.querySelector<HTMLButtonElement>('.remember-hint')).find(Boolean)
    ;(next ?? rows[from]?.querySelector<HTMLButtonElement>('.accept-hint'))?.focus()
    remembering.current = undefined
  }, [busy])
  const chosen = selected && stillListed(selected, hints)
  const isSelecting = selected !== undefined
  /** Nur nach Beginnen und Abbrechen; nach dem Speichern kommt die Tastatur auf die Überschrift. */
  const switched = useRef(false)
  const startButton = useRef<HTMLButtonElement>(null)
  const allButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!switched.current) return
    switched.current = false;
    (isSelecting ? allButton : startButton).current?.focus()
  }, [isSelecting])
  function switchTo(ids: ReadonlySet<string> | undefined) {
    switched.current = true
    onSelect?.(ids)
  }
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
      {onSelect && (
        <div className="person-actions">
          {isSelecting ? (<>
            <button type="button" ref={allButton} disabled={busy}
              onClick={() => onSelect(new Set(hints.map(({ personId }) => personId)))}>Alle {hints.length} auswählen</button>
            <button type="button" disabled={busy || chosen?.length === 0} onClick={() => onSelect(new Set())}>Auswahl aufheben</button>
            <button type="button" disabled={busy} onClick={() => switchTo(undefined)}>Abbrechen</button>
          </>) : (
            <button type="button" ref={startButton} disabled={busy} onClick={() => switchTo(new Set())}>Mehrere als privat kennzeichnen</button>
          )}
        </div>
      )}
      <ul ref={list} className={isSelecting ? 'selecting' : undefined}>
        {page.items.map(({ key, personId, text }, index) => {
          const person = people.get(personId)
          return person && (
            <li key={key}>
              {selected && onSelect && (
                <label className="select-box">
                  <input type="checkbox" checked={selected.has(personId)} disabled={busy} aria-label={`${displayName(person)} auswählen`}
                    onChange={() => onSelect(toggled(selected, personId))} />
                </label>
              )}
              <div className="entry">
                <button type="button" className="name-button" onClick={() => onOpen(personId)}>{displayName(person)}</button>{' '}
                <span className="hint">{formatLifeDates(person)}</span>
                <div>{text}</div>
              </div>
              {!isSelecting && onRemember && (isRemembered(personId, text)
                ? <span className="hint remembered-hint">Als Aufgabe gemerkt</span>
                : <button type="button" className="remember-hint" disabled={busy} aria-label={`${displayName(person)}: Als Aufgabe merken`}
                    onClick={() => {
                      remembering.current = index
                      void onRemember(personId, text)
                    }}>Als Aufgabe merken</button>)}
              {!isSelecting && <button type="button" className="accept-hint" disabled={busy} aria-label={`${displayName(person)}: Ist in Ordnung`}
                onClick={() => {
                  nextFocus.current = index
                  void onAccept(key)
                }}>Ist in Ordnung</button>}
            </li>
          )
        })}
      </ul>
      <Pager page={page} label={title} onPage={(next) => {
        shown.set(group, { ...shownOf(group), page: next })
        setPageNumber(next)
      }} />
      {chosen && (
        <div className="selection-bar">
          <span role="status">{chosen.length} ausgewählt</span>
          <button type="button" className="primary" disabled={busy || chosen.length === 0}
            onClick={() => void onMark(chosen)}>Als privat kennzeichnen …</button>
        </div>
      )}
    </details>
  )
}
