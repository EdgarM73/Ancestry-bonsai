import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { ConflictChoice, ConflictDecision, OpenConflict, OpenConflicts } from '../../shared/types'
import { formatTime } from './SyncPanel'

interface ConflictListProps extends OpenConflicts {
  hidePrivate: boolean
  busy: boolean
  onDecide: (decision: ConflictDecision) => void
  onOpenPerson: (personId: string) => void
  onMerge: (personId: string, otherId: string) => void
}

const explanations: Record<OpenConflict['kind'], string> = {
  value: 'Diese Angabe wurde auf zwei Geräten verschieden geändert. Welche Fassung stimmt?',
  deleted: 'Auf einem Gerät gelöscht, auf einem anderen zugleich geändert oder zugeordnet. Der Eintrag ist vorläufig erhalten.',
  cycle: 'Diese Beziehung ist zurückgestellt: Zusammen mit den anderen wäre jemand sein eigener Vorfahr. Stimmt '
    + 'sie, entfernen Sie bitte die falsche andere Beziehung auf der Seite der Person; danach erscheint diese wieder.',
  partner: 'Auf einem Gerät wurde die Art geändert, auf einem anderen kamen zugleich Angaben hinzu, die nur eine '
    + 'Partnerschaft haben kann. Sie gilt deshalb vorläufig als Partnerschaft. Soll sie doch eine andere Art haben, '
    + 'entfernen Sie zuerst diese Angaben und ändern dann die Art.'
}

/** Eigene Komponente, damit sich die Seite ohne Datenbank darstellen und prüfen lässt. */
export function ConflictList({ conflicts, duplicates, hidePrivate, busy, onDecide, onOpenPerson, onMerge }: ConflictListProps) {
  const shownConflicts = conflicts.filter((conflict) => !hidePrivate || !conflict.private)
  const shownDuplicates = duplicates.filter((duplicate) => !hidePrivate || !duplicate.private)
  const hidden = conflicts.length + duplicates.length - shownConflicts.length - shownDuplicates.length

  function renderChoice(conflict: OpenConflict, choice: ConflictChoice, index: number) {
    const { table, id, group } = conflict
    const others = conflict.choices.filter((other) => other !== choice)
    const differs = (label: string, text: string): boolean =>
      others.some(({ lines }) => lines.find((line) => line.label === label)?.text !== text)
    return (
      <li key={index}>
        <div className="entry">
          {conflict.kind === 'value' && (
            <strong>{choice.device}{choice.changedAt ? `, ${formatTime(choice.changedAt)}` : ''}
              {index === 0 ? ' (gilt vorläufig)' : ''}</strong>
          )}
          <dl>
            {choice.lines.map(({ label, text }, line) => (
              <div key={line} className={differs(label, text) ? 'differs' : undefined}>
                <dt>{label}{differs(label, text) ? ' (verschieden)' : ''}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <button type="button" disabled={busy} onClick={() => onDecide({ kind: 'value', table, id, group: group!, value: choice.value })}>
          {conflict.kind === 'partner' ? 'Als Partnerschaft behalten' : 'Diese Fassung verwenden'}</button>
      </li>
    )
  }

  function renderConflict(conflict: OpenConflict) {
    const { kind, table, id, group, title, people, choices, isText, mergedInto } = conflict
    const key = `${kind}/${table}/${id}/${group ?? ''}`
    const texts = choices.map(({ value }) => value[0]).filter((text) => typeof text === 'string' && text !== '')
    return (
      <section key={key} className="card conflict" aria-label={[title, ...people.map(({ name }) => name)].join(', ')}>
        <h3>{title}</h3>
        {people.length > 0 && (
          <p>{people.map((person, index) => (
            <span key={person.id}>{index > 0 && ' und '}
              <button type="button" className="link-button" onClick={() => onOpenPerson(person.id)}>{person.name}</button>
            </span>
          ))}</p>
        )}
        <p className="hint">{mergedInto
          ? `Auf einem Gerät mit ${mergedInto} zusammengeführt, auf einem anderen zugleich geändert. Damit die Änderung nicht `
            + 'verloren geht, öffnen Sie die Person und führen beide noch einmal zusammen. Mit „Löschen“ bleibt es beim '
            + 'bisherigen Ergebnis.'
          : explanations[kind]}</p>
        {choices.length > 0 && <ul>{choices.map((choice, index) => renderChoice(conflict, choice, index))}</ul>}
        <div className="person-actions">
          {isText && texts.length > 1 && (
            <button type="button" disabled={busy} onClick={() =>
              onDecide({ kind: 'value', table, id, group: group!, value: [texts.join('\n\n')] })}>
              Alle Texte untereinander übernehmen</button>
          )}
          {kind === 'deleted' && (
            <button type="button" disabled={busy}
              onClick={() => onDecide({ kind: 'deletion', table, id, keep: true })}>Behalten</button>
          )}
          {(kind === 'deleted' || kind === 'cycle') && (
            <button type="button" disabled={busy}
              onClick={() => onDecide({ kind: 'deletion', table, id, keep: false })}>
              {kind === 'cycle' ? 'Zurückgestellte Beziehung löschen' : 'Löschen'}</button>
          )}
        </div>
      </section>
    )
  }

  return (
    <div className="conflicts-page">
      <h2>Angaben prüfen ({shownConflicts.length + shownDuplicates.length})</h2>
      <p className="hint">Ihre Entscheidung gilt für alle Geräte. Bis dahin können Sie normal weiterarbeiten.</p>
      {hidden > 0 && <p className="hint">Ausgeblendet, weil sie private Personen betreffen: {hidden}.</p>}
      {shownConflicts.length + shownDuplicates.length === 0 && <p>Hier ist nichts zu entscheiden.</p>}
      {shownConflicts.map(renderConflict)}
      {shownDuplicates.map(({ key, people }) => (
        <section key={key} className="card conflict" aria-label={`Möglicherweise doppelt: ${people[0].name}`}>
          <h3>Möglicherweise doppelt: {people[0].name}</h3>
          <p className="hint">Diese Person wurde auf zwei Geräten angelegt. Ist es dieselbe, führen Sie beide Einträge
            zusammen.</p>
          <ul>
            {people.map((person) => (
              <li key={person.id}>
                <div className="entry"><strong>{person.name}</strong> <span className="hint">{person.detail}</span></div>
                <button type="button" onClick={() => onOpenPerson(person.id)}>Öffnen</button>
              </li>
            ))}
          </ul>
          <div className="person-actions">
            <button type="button" className="primary" disabled={busy}
              onClick={() => onMerge(people[0].id, people[1].id)}>Vergleichen und zusammenführen</button>
            <button type="button" disabled={busy} onClick={() => onDecide({ kind: 'not-duplicate', key })}>
              Nicht doppelt</button>
          </div>
        </section>
      ))}
    </div>
  )
}

interface ConflictsPageProps {
  hidePrivate: boolean
  /** Lädt nach einer Entscheidung alle Angaben neu. */
  onDecided: () => Promise<void>
  onOpenPerson: (personId: string) => void
  onMerge: (personId: string, otherId: string) => void
  onStatus: (status: string) => void
}

export function ConflictsPage({ hidePrivate, onDecided, onOpenPerson, onMerge, onStatus }: ConflictsPageProps) {
  const [open, setOpen] = useState<OpenConflicts | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async (): Promise<void> => setOpen(await window.api.listOpenConflicts())
  useEffect(() => {
    load().catch((error) => onStatus(errorMessage(error)))
  }, [])

  async function decide(decision: ConflictDecision) {
    setBusy(true)
    try {
      await window.api.decideConflict(decision)
      await Promise.all([load(), onDecided()])
      onStatus('Entscheidung gespeichert')
    } catch (error) {
      onStatus(`Entscheidung nicht gespeichert: ${errorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  if (!open) return <p>Offene Angaben werden geladen …</p>
  return <ConflictList {...open} hidePrivate={hidePrivate} busy={busy} onDecide={decide} onOpenPerson={onOpenPerson}
    onMerge={onMerge} />
}
