import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { errorMessage } from '../../shared/error-message'
import { familyOf } from '../../shared/kinship'
import { formatLifeDates } from '../../shared/life-event'
import { compareForMerge } from '../../shared/merge-people'
import { displayName, listName } from '../../shared/person-name'
import { filterPeople, sortPeople } from '../../shared/person-search'
import type { MergeChoices, Person, Relationship } from '../../shared/types'
import { SearchField } from './Paging'
import { useSimilar } from './useSimilar'

const maxHits = 20

interface MergePageProps {
  person: Person
  /** Fehlt, solange die zweite Person noch nicht ausgewählt ist. */
  other?: Person
  people: Person[]
  relationships: Relationship[]
  onSelect: (personId: string) => void
  onMerge: (choices: MergeChoices) => Promise<void>
  onClose: () => void
}

export function MergePage(props: MergePageProps) {
  return (
    <section className="merge-page" aria-labelledby="merge-title">
      <h2 id="merge-title">Doppelte Person zusammenführen</h2>
      {props.other
        ? <MergeComparison key={props.other.id} {...props} other={props.other} />
        : <MergeSelection {...props} />}
    </section>
  )
}

function MergeSelection({ person, people, onSelect, onClose }: MergePageProps) {
  const [query, setQuery] = useState('')
  const others = useMemo(() => people.filter(({ id }) => id !== person.id), [people, person.id])
  const similar = useSimilar(others, query)
  const nameOf = (entry: Person): string => displayName(entry).toLocaleLowerCase('de')
  const found = sortPeople(query.trim()
    ? filterPeople(others, query) : others.filter((entry) => nameOf(entry) === nameOf(person)), 'lastName')
  return (
    <div className="card">
      <p>Wer ist dieselbe Person wie <strong>{displayName(person)}</strong> {formatLifeDates(person)}?</p>
      <SearchField label="Zweiten Eintrag suchen" placeholder="Name" value={query} onChange={setQuery} />
      {!query.trim() && (
        <p className="hint">{found.length > 0 ? 'Einträge mit demselben Namen:'
          : 'Kein anderer Eintrag trägt denselben Namen. Suchen Sie nach einer anderen Schreibweise.'}</p>
      )}
      <MergeHits query={query} found={found} similar={similar} onSelect={onSelect} />
      <button type="button" onClick={onClose}>Abbrechen</button>
    </div>
  )
}

export function MergeHits({ query, found, similar, onSelect }: {
  query: string; found: Person[]; similar: Person[]; onSelect: (personId: string) => void
}) {
  const list = (entries: Person[]): ReactNode => (
    <ul>
      {entries.map((entry) => (
        <li key={entry.id}>
          <div className="entry"><strong>{listName(entry)}</strong>{' '}
            <span className="hint">{[formatLifeDates(entry), entry.birthPlace].filter(Boolean).join(' ')}</span></div>
          <button type="button" aria-label={`Mit ${displayName(entry)} vergleichen`}
            onClick={() => onSelect(entry.id)}>Vergleichen</button>
        </li>
      ))}
    </ul>
  )
  return (<>
    {query.trim() && found.length === 0 && (
      <p>{similar.length > 0 ? 'Kein Eintrag passt genau.' : 'Nichts passt zur Suche.'}</p>
    )}
    {list(found.slice(0, maxHits))}
    {found.length > maxHits && <p className="hint">{found.length - maxHits} weitere Treffer; bitte genauer suchen.</p>}
    {similar.length > 0 && (<>
      <h3>Ähnlich geschrieben</h3>
      {list(similar)}
    </>)}
  </>)
}

function MergeComparison({ person, other, people, relationships, onMerge, onClose }: MergePageProps & { other: Person }) {
  const [choices, setChoices] = useState<MergeChoices>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null | undefined>(undefined)
  const pair = [person, other] as const
  const lines = compareForMerge(person, other)
  const open = lines.filter(({ field, needsChoice }) => needsChoice && !choices[field])
  const families = useMemo(() => pair.map(({ id }) => familyOf(id, people, relationships)), [person, other, people, relationships])

  useEffect(() => {
    let current = true
    window.api.findMergeProblem(person.id, other.id).catch(errorMessage)
      .then((found) => { if (current) setProblem(found) })
    return () => { current = false }
  }, [person, other, relationships])

  const info = [
    { label: 'Eltern', texts: families.map(({ parents }) => parents.map((entry) => displayName(entry.person))) },
    { label: 'Partner', texts: families.map(({ partners }) => partners.map((entry) => displayName(entry.person))) },
    { label: 'Kinder', texts: families.map(({ children }) => children.map((entry) => displayName(entry.person))) },
    { label: 'Weitere Namen', texts: pair.map(({ names }) => (names ?? []).map(displayName)) },
    { label: 'Weitere Ereignisse', texts: pair.map(({ events }) => events?.length ? [String(events.length)] : []) }
  ].filter(({ texts }) => texts.some((entries) => entries.length > 0))

  return (
    <form className="merge-form" onSubmit={(event) => {
      event.preventDefault()
      if (busy || open.length > 0 || problem !== null) return
      setBusy(true)
      void onMerge(choices).finally(() => setBusy(false))
    }}>
      <p>Aus beiden Einträgen wird einer. Wo sie sich widersprechen, wählen Sie die richtige Angabe; alles Übrige wird
        ergänzt. Notizen stehen danach untereinander, und ein nicht gewählter Name bleibt als weiterer Name erhalten.</p>
      {problem && <p className="field-error" role="alert">{problem}</p>}
      <table className="merge-table">
        <thead>
          <tr>
            <td></td>
            {pair.map((entry, index) => (
              <th key={index} scope="col">{displayName(entry)}{entry.private && <span className="badge">privat</span>}
                <div className="hint">{index === 0 ? 'Erster' : 'Zweiter'} Eintrag</div></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map(({ field, label, texts, needsChoice }) => (
            <tr key={field} className={needsChoice ? 'differs' : undefined}>
              <th scope="row">{label}</th>
              {texts.map((text, index) => {
                const value = index === 0 ? 'first' as const : 'second' as const
                return (
                  <td key={value}>{needsChoice ? (
                    <label className="merge-choice">
                      <input type="radio" name={field} value={value} required checked={choices[field] === value}
                        aria-label={`${label}: ${text}`}
                        onChange={() => setChoices({ ...choices, [field]: value })} />
                      <span>{text}</span>
                    </label>
                  ) : text ?? '–'}</td>
                )
              })}
            </tr>
          ))}
          {pair.some(({ notes }) => notes) && (
            <tr><th scope="row">Notizen</th>{pair.map(({ notes }, index) =>
              <td key={index} className="multiline">{notes ?? '–'}</td>)}</tr>
          )}
          {info.map(({ label, texts }) => (
            <tr key={label}><th scope="row">{label}</th>{texts.map((entries, index) =>
              <td key={index}>{entries.join(', ') || '–'}</td>)}</tr>
          ))}
        </tbody>
      </table>
      <p className="hint">Beziehungen, Ereignisse, Belege und Medien beider Einträge bleiben erhalten; Gleiches erscheint
        nur einmal. War ein Eintrag privat, ist es auch der gemeinsame. Sind auch die Eltern doppelt eingetragen, führen Sie
        diese danach ebenso zusammen.</p>
      <p role="status">{open.length > 0 && `Noch zu wählen: ${open.map(({ label }) => label).join(', ')}`}</p>
      <div className="person-actions">
        <button type="submit" className="primary" disabled={busy || open.length > 0 || problem !== null}>Zusammenführen</button>
        <button type="button" onClick={onClose}>Abbrechen</button>
      </div>
    </form>
  )
}
