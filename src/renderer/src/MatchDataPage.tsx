import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { formatLifeDates } from '../../shared/life-event'
import { paginate } from '../../shared/paging'
import { describeFact, tokensPerEntry } from '../../shared/person-match'
import { displayName, listName } from '../../shared/person-name'
import type { MatchData, MatchDataEntry, Person } from '../../shared/types'
import { matchesQuery, Pager, SearchField } from './Paging'
import { formatTime } from './SyncPanel'

const unknownPerson = 'Eine Person, die hier nicht mehr angezeigt wird'
const format = (value: number): string => value.toLocaleString('de-DE')
const formatSize = (bytes: number): string => bytes < 1_000_000
  ? `${format(Math.ceil(bytes / 1000))} KB` : `${(bytes / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`

interface MatchEntryViewProps {
  person: Person | undefined
  entry: MatchDataEntry
  onOpenPerson: (personId: string) => void
}

export function MatchEntryView({ person, entry, onOpenPerson }: MatchEntryViewProps) {
  const { id, tokens, padding } = entry
  const random = tokensPerEntry - tokens.length
  const title = useRef<HTMLHeadingElement>(null)
  // Die Liste steht darunter; ohne den Sprung bliebe die Auswahl unbemerkt.
  useEffect(() => title.current?.focus(), [entry])
  return (
    <section className="card" aria-labelledby="match-entry-title">
      <h3 id="match-entry-title" ref={title} tabIndex={-1}>{person ? displayName(person) : unknownPerson}</h3>
      {person && <p>{formatLifeDates(person)} <button type="button" className="link-button"
        onClick={() => onOpenPerson(person.id)}>Person öffnen</button></p>}
      <p>Zufällige Kennung: {id ? <span className="path">{id}</span> : 'entsteht beim Hochladen'}</p>
      <table className="match-tokens">
        <thead><tr><th scope="col">Das wird gesendet</th><th scope="col">Daraus berechnet, bleibt auf diesem Computer</th></tr></thead>
        <tbody>
          {tokens.map(({ token, facts }, index) => (
            <tr key={index}>
              <td>{token ? <span className="path">{token}</span> : 'noch nicht berechnet'}</td>
              <td>{facts.map(describeFact).join(' + ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {random > 0 && (
        <details>
          <summary>Dazu {random} Zufallswerte ohne Bedeutung</summary>
          <p>Sie füllen jeden Eintrag auf {tokensPerEntry} Kennzeichen auf und verbergen, wie viel über die Person bekannt ist.
            {padding.length < random && ' Fehlende entstehen beim Hochladen.'}</p>
          {padding.length > 0 && <p className="path">{padding.join(' ')}</p>}
        </details>
      )}
    </section>
  )
}

/** Eigene Komponente, damit sie sich ohne Hauptprozess darstellen und prüfen lässt. */
export function MatchDataSummary({ data: { kind, sentAt, bytes, people } }: { data: MatchData }) {
  const isPlanned = kind === 'planned'
  return (
    <section className="card" aria-labelledby="match-data-title">
      <h3 id="match-data-title">{isPlanned ? 'Beim nächsten Hochladen' : 'Zuletzt gesendet'}</h3>
      <p>{isPlanned ? 'Diese Ansicht überträgt nichts.'
        : kind === 'sent' ? `Gesendet am ${formatTime(sentAt!)}.`
        : 'Dieser Stand wurde gesendet, aber nicht bestätigt. Vielleicht liegt beim Austauschserver noch der vorige.'}</p>
      <ul>
        <li><strong>Austauschserver:</strong> {format(people.length)} Einträge mit je einer zufälligen Kennung
          und {tokensPerEntry} Kennzeichen, zusammen {formatSize(bytes)}. Namen, Daten und Orte stehen nicht darin. Erlauben Sie bei
          einem Treffer den Kontakt, bekommt er auch die Kontaktangaben, die Sie dort eintragen.</li>
        <li><strong>Schlüsseldienst:</strong> für jedes neue Kennzeichen einen Wert, der mit einer Zufallszahl verdeckt ist. Er
          erfährt nur, wie viele es sind. Diese Werte bewahrt die App nicht auf, deshalb fehlen sie hier.</li>
        <li><strong>Beide</strong> bekommen Ihren Zugang und sehen, wie jeder Server im Internet, Ihre Internetadresse und die
          Uhrzeit. Auch die stündliche Frage nach Treffern enthält nicht mehr.</li>
      </ul>
      <p className="hint">Kennzeichen lassen sich nicht zurückrechnen. Wer beide Dienste betreibt, könnte häufige Namen und Daten
        aber durch Ausprobieren ermitteln.</p>
    </section>
  )
}

interface MatchDataPageProps {
  people: Person[]
  planned: boolean
  onOpenPerson: (personId: string) => void
}

export function MatchDataPage({ people, planned, onOpenPerson }: MatchDataPageProps) {
  const [data, setData] = useState<MatchData | null>(null)
  const [selected, setSelected] = useState<{ personId: string; entry: MatchDataEntry } | null>(null)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    window.api.getMatchData(planned).then(setData, (reason) => setError(errorMessage(reason)))
  }, [planned])

  async function show(personId: string) {
    setError(null)
    try {
      setSelected({ personId, entry: await window.api.getMatchDataEntry(personId) })
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  const byId = new Map(people.map((person) => [person.id, person]))
  const nameOf = (personId: string): string => {
    const person = byId.get(personId)
    return person ? listName(person) : unknownPerson
  }
  const found = (data?.people ?? []).map((entry) => ({ ...entry, name: nameOf(entry.personId) }))
    .filter(({ name }) => matchesQuery(query, [name])).sort((one, other) => one.name.localeCompare(other.name, 'de'))
  const shown = paginate(found, page, 25)
  return (
    <div className="conflicts-page">
      <h2>{planned ? 'Was gesendet würde' : 'Gesendete Daten'}</h2>
      {!data && !error && <p role="status">Bitte warten …</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
      {data && <MatchDataSummary data={data} />}
      {selected && <MatchEntryView person={byId.get(selected.personId)} entry={selected.entry} onOpenPerson={onOpenPerson} />}
      {data && data.people.length === 0 && <p>{planned ? 'Es gibt noch niemanden zu vergleichen.' : 'Es sind keine Personen hochgeladen.'}</p>}
      {data && data.people.length > 0 && (
        <section className="card" aria-labelledby="match-people-title">
          <h3 id="match-people-title">Personen ({format(data.people.length)})</h3>
          <p>Wählen Sie eine Person, um ihren Eintrag genau zu sehen. Wer hier fehlt, wird nicht übertragen.</p>
          <SearchField label="Suchen" placeholder="Name" value={query} onChange={(value) => { setQuery(value); setPage(1) }} />
          <ul>
            {shown.items.map(({ personId, name, meaningful }) => (
              <li key={personId}>
                <button type="button" className="link-button" aria-pressed={selected?.personId === personId}
                  onClick={() => show(personId)}>{name}</button> {byId.has(personId) && formatLifeDates(byId.get(personId)!)}
                <span className="hint"> · {meaningful} aus Angaben, {tokensPerEntry - meaningful} zufällig</span>
              </li>
            ))}
          </ul>
          {found.length === 0 && <p>Niemand gefunden.</p>}
          <Pager page={shown} label="Personen" onPage={setPage} />
        </section>
      )}
    </div>
  )
}
