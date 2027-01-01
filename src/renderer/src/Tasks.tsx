import { useEffect, useRef, useState, type ReactNode } from 'react'
import { errorMessage } from '../../shared/error-message'
import { paginate } from '../../shared/paging'
import { displayName } from '../../shared/person-name'
import { splitTasks } from '../../shared/tasks'
import type { Person, Relationship, Task } from '../../shared/types'
import { FormActions, TextField, useSave, type OnChanged } from './forms'
import { NotesField } from './Notes'
import { matchesQuery, Pager, SearchField } from './Paging'
import { useEditing } from './permissions'
import { PersonPicker } from './PersonPicker'

const newTask = { id: '', text: '', createdAt: '' }

/** Beim Auswählen der Person auf der Seite „Aufgaben“. */
interface PickPerson {
  people: Person[]
  relationships: Relationship[]
}

interface TaskFormProps {
  task: Task
  pickPerson?: PickPerson
  onChanged: OnChanged
  onClose: () => void
}

function TaskForm({ task, pickPerson, onChanged, onClose }: TaskFormProps) {
  const [draft, setDraft] = useState(task)
  const { error, saving, run } = useSave()
  const change = (changes: Partial<Task>): void => setDraft({ ...draft, ...changes })
  const chosen = pickPerson?.people.find(({ id }) => id === draft.personId)

  const save = (): Promise<void> => run(async () => {
    await window.api.saveTask(draft)
    await onChanged(task.id ? 'Aufgabe geändert' : 'Aufgabe angelegt')
    onClose()
  })

  return (
    <div className="inline-form" role="group" aria-label={task.id ? 'Aufgabe bearbeiten' : 'Aufgabe anlegen'}>
      <div className="form-grid">
        <TextField wide label="Aufgabe" value={draft.text} onChange={(text) => change({ text })} />
        <NotesField label="Beschreibung" value={draft.description ?? ''} onChange={(description) => change({ description })} />
      </div>
      {/* Aufgaben einer Partnerschaft behalten ihren Besitzer. */}
      {pickPerson && !task.relationshipId && (
        <PersonPicker label="Person" people={pickPerson.people} relationships={pickPerson.relationships}
          selected={chosen && displayName(chosen)} onSelect={(personId) => change({ personId })}
          onClear={() => change({ personId: undefined })} />
      )}
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

interface TaskListProps {
  tasks: Task[]
  /** Wem die Aufgabe gehört; fehlt, wo die Seite das schon sagt. */
  ownerOf?: (task: Task) => ReactNode
  pickPerson?: PickPerson
  onChanged: OnChanged
  onError: (message: string) => void
}

/** Ohne Besitzer bleibt auch keine leere Zeile. */
const TaskOwner = ({ children }: { children: ReactNode }): ReactNode => children && <div className="hint">{children}</div>

/** Liste mit Kästchen, Bearbeiten und Löschen; Erledigte stehen zugeklappt darunter. */
export function TaskList({ tasks, ownerOf, pickPerson, onChanged, onError }: TaskListProps) {
  const { open, done } = splitTasks(tasks)
  const [openPage, setOpenPage] = useState(1)
  const [donePage, setDonePage] = useState(1)
  const [editing, setEditing] = useState<string>()
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const nextFocus = useRef<string>(undefined)
  useEffect(() => {
    if (busy || editing !== undefined || nextFocus.current === undefined) return
    const targets = root.current?.querySelectorAll<HTMLElement>(nextFocus.current)
    targets?.[0]?.focus()
    nextFocus.current = undefined
  }, [busy, editing, tasks])

  async function whileBusy(action: () => Promise<void>, failed: string) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      onError(`${failed}: ${errorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  /** Danach steht die Tastatur auf dem Kästchen, das an diese Stelle rückt, sonst bei „Erledigt“. */
  const focusAt = (task: Task, index: number, list: Task[]): void => {
    const next = list[index + 1] ?? list[index - 1]
    // Wird die letzte erledigte wieder geöffnet, folgt die Tastatur ihr nach oben.
    nextFocus.current = next ? `[data-task="${next.id}"] input` : task.doneAt ? `[data-task="${task.id}"] input` : 'summary'
  }

  const toggle = (task: Task, index: number, list: Task[]): Promise<void> => {
    focusAt(task, index, list)
    return whileBusy(async () => {
      await window.api.saveTask({ ...task, doneAt: task.doneAt ? undefined : new Date().toISOString() })
      await onChanged(task.doneAt ? 'Aufgabe ist wieder offen' : 'Aufgabe erledigt')
    }, 'Aufgabe konnte nicht gespeichert werden')
  }

  const remove = (task: Task): Promise<void> | void => {
    if (!window.confirm(`Aufgabe „${task.text}“ wirklich löschen?`)) return
    return whileBusy(async () => {
      await window.api.deleteTask(task.id)
      await onChanged('Aufgabe gelöscht', { kind: 'task', id: task.id })
    }, 'Aufgabe konnte nicht gelöscht werden')
  }

  const items = (list: Task[], shown: Task[], from: number): ReactNode => (
    <ul className="task-list">
      {shown.map((task, offset) => (
        <li key={task.id} data-task={task.id}>
          {editing === task.id ? (
            <TaskForm task={task} pickPerson={pickPerson} onChanged={onChanged} onClose={() => {
              nextFocus.current = `[data-task="${task.id}"] .task-edit`
              setEditing(undefined)
            }} />
          ) : (<>
            <label className="select-box">
              <input type="checkbox" checked={Boolean(task.doneAt)} disabled={busy} aria-label={`Erledigt: ${task.text}`}
                onChange={() => void toggle(task, from - 1 + offset, list)} />
            </label>
            <div className="entry">
              <span className="task-text">{task.text}</span>
              {task.description && <div className="hint multiline">{task.description}</div>}
              <TaskOwner>{ownerOf?.(task)}</TaskOwner>
            </div>
            <div className="person-actions">
              <button type="button" className="task-edit" disabled={busy} aria-label={`${task.text}: Bearbeiten`}
                onClick={() => setEditing(task.id)}>Bearbeiten</button>
              <button type="button" disabled={busy} aria-label={`${task.text}: Löschen`}
                onClick={() => void remove(task)}>Löschen</button>
            </div>
          </>)}
        </li>
      ))}
    </ul>
  )

  const openShown = paginate(open, openPage, 25)
  const doneShown = paginate(done, donePage, 25)
  return (
    <div ref={root}>
      {open.length > 0 && items(open, openShown.items, openShown.from)}
      <Pager page={openShown} label="Offene Aufgaben" onPage={setOpenPage} />
      {done.length > 0 && (
        <details>
          <summary>Erledigt ({done.length})</summary>
          {items(done, doneShown.items, doneShown.from)}
          <Pager page={doneShown} label="Erledigte Aufgaben" onPage={setDonePage} />
        </details>
      )}
    </div>
  )
}

/** Der Partner, wenn die Aufgabe zu einer Partnerschaft dieser Person gehört. */
export function partnerOf(task: Task, personId: string, people: Person[], relationships: Relationship[]): ReactNode {
  const partnership = relationships.find(({ id }) => id === task.relationshipId)
  if (!partnership) return undefined
  const otherId = partnership.fromPersonId === personId ? partnership.toPersonId : partnership.fromPersonId
  const other = people.find(({ id }) => id === otherId)
  return other && `mit ${displayName(other)}`
}

interface OwnerTasksProps {
  tasks: Task[]
  /** Bekommt neue Aufgaben. */
  owner: { personId: string } | { relationshipId: string }
  ownerOf?: (task: Task) => ReactNode
  className?: string
  onChanged: OnChanged
  onError: (message: string) => void
}

export function OwnerTasks({ tasks, owner, ownerOf, className, onChanged, onError }: OwnerTasksProps) {
  const mayEdit = useEditing()
  const [creating, setCreating] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  const closed = useRef(false)
  useEffect(() => {
    if (!creating && closed.current) addButton.current?.focus()
    closed.current = false
  }, [creating])
  if (!mayEdit) return null
  return (
    <section className={className} aria-label="Aufgaben">
      {tasks.length > 0 && <h3>Aufgaben</h3>}
      <TaskList tasks={tasks} ownerOf={ownerOf} onChanged={onChanged} onError={onError} />
      {creating
        ? <TaskForm task={{ ...newTask, ...owner }} onChanged={onChanged} onClose={() => {
            closed.current = true
            setCreating(false)
          }} />
        : <button type="button" ref={addButton} className="link-button" onClick={() => setCreating(true)}>Aufgabe hinzufügen</button>}
    </section>
  )
}

export function matchTasks(tasks: Task[], query: string, nameOf: (task: Task) => string): Task[] {
  return tasks.filter((task) => matchesQuery(query, [task.text, task.description, nameOf(task)]))
}

interface TasksPageProps {
  tasks: Task[]
  people: Person[]
  relationships: Relationship[]
  deletedCount: number
  onOpenPerson: (personId: string) => void
  onShowDeleted: () => void
  onChanged: OnChanged
  onError: (message: string) => void
}

export function TasksPage({ tasks, people, relationships, deletedCount, onOpenPerson, onShowDeleted, onChanged, onError }: TasksPageProps) {
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const ownersOf = ({ personId, relationshipId }: Task): Person[] => {
    const partnership = relationships.find(({ id }) => id === relationshipId)
    const ids = partnership ? [partnership.fromPersonId, partnership.toPersonId] : [personId]
    return ids.flatMap((id) => people.find((person) => person.id === id) ?? [])
  }
  const found = matchTasks(tasks, query, (task) => ownersOf(task).map(displayName).join(' und '))
  const total = splitTasks(tasks).open.length
  const shown = splitTasks(found).open.length
  const ownerLinks = (task: Task): ReactNode => {
    const owners = ownersOf(task)
    return owners.length > 0 && owners.map((person, index) => (
      <span key={person.id}>
        {index > 0 && ' und '}
        <button type="button" className="name-button" onClick={() => onOpenPerson(person.id)}>{displayName(person)}</button>
      </span>
    ))
  }
  return (
    <section className="tasks-page" aria-labelledby="tasks-title">
      <h2 id="tasks-title">Aufgaben ({query ? `${shown} von ${total}` : total})</h2>
      {creating
        ? <TaskForm task={newTask} pickPerson={{ people, relationships }} onChanged={onChanged} onClose={() => setCreating(false)} />
        : <button type="button" className="link-button" onClick={() => setCreating(true)}>Aufgabe anlegen</button>}
      {deletedCount > 0 && (
        <button type="button" className="link-button" onClick={onShowDeleted}>Gelöschte Aufgaben ({deletedCount})</button>
      )}
      {tasks.length === 0 ? <p>Noch keine Aufgaben.</p> : (
        <>
          <div className="list-tools">
            <SearchField label="Aufgaben suchen" placeholder="Text oder Name" value={query} onChange={setQuery} />
          </div>
          {found.length === 0 && <p>Keine Aufgabe passt zur Suche.</p>}
          <TaskList tasks={found} ownerOf={ownerLinks} pickPerson={{ people, relationships }} onChanged={onChanged} onError={onError} />
        </>
      )}
    </section>
  )
}
