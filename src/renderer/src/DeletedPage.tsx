import { useState } from 'react'
import { paginate } from '../../shared/paging'
import { matchesQuery, Pager, SearchField } from './Paging'

export interface DeletedItem {
  id: string
  name: string
  detail?: string
  deletedAt: string
  /** Statt „Wiederherstellen“. */
  action?: string
  onRestore: () => void
}

interface DeletedPageProps {
  title: string
  hint: string
  items: DeletedItem[]
}

export function DeletedPage({ title, hint, items }: DeletedPageProps) {
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const found = items.filter((item) => matchesQuery(query, [item.name, item.detail]))
  const page = paginate(found, pageNumber, 25)
  return (
    <section aria-labelledby="deleted-title">
      <h2 id="deleted-title">{title} ({found.length === items.length
        ? items.length : `${found.length} von ${items.length}`})</h2>
      <p className="hint">{hint} Bis dahin bleiben die Angaben gespeichert.</p>
      {items.length === 0 ? <p>Hier ist nichts mehr zum Wiederherstellen.</p> : (
        <>
          <div className="list-tools">
            <SearchField label={`${title} suchen`} placeholder="Suchbegriff" value={query}
              onChange={(value) => {
                setQuery(value)
                setPageNumber(1)
              }} />
          </div>
          {found.length === 0 && <p>Nichts passt zur Suche.</p>}
          <ul>
            {page.items.map((item) => (
              <li key={item.id}>
                <div className="entry">
                  <strong>{item.name}</strong> <span className="hint">{item.detail}</span>
                  <div className="hint">Entfernt am {new Date(item.deletedAt).toLocaleString('de-DE', {
                    dateStyle: 'medium', timeStyle: 'short'
                  })}</div>
                </div>
                <button type="button" aria-label={`${item.name}: ${item.action ?? 'Wiederherstellen'}`}
                  onClick={item.onRestore}>{item.action ?? 'Wiederherstellen'}</button>
              </li>
            ))}
          </ul>
          <Pager page={page} label={title} onPage={setPageNumber} />
        </>
      )}
    </section>
  )
}
