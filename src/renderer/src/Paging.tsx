import type { PageOf } from '../../shared/paging'

interface PagerProps {
  page: PageOf<unknown>
  /** Was aufgelistet wird, zum Beispiel „Personen“. */
  label: string
  onPage: (page: number) => void
}

export function Pager({ page: { page, pages, from, to, total }, label, onPage }: PagerProps) {
  if (pages === 1) return null
  return (
    <div className="pager" role="group" aria-label={`${label} blättern`}>
      <button type="button" disabled={page === 1} onClick={() => onPage(1)}>Erste</button>
      <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Zurück</button>
      <span>{from}–{to} von {total} · Seite {page} von {pages}</span>
      <button type="button" disabled={page === pages} onClick={() => onPage(page + 1)}>Weiter</button>
      <button type="button" disabled={page === pages} onClick={() => onPage(pages)}>Letzte</button>
    </div>
  )
}

interface SearchFieldProps {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}

export function SearchField({ label, placeholder, value, onChange }: SearchFieldProps) {
  return (
    <label className="search-label">
      <span>{label}</span>
      <input type="search" value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

/** Jedes Suchwort muss in einem der Texte vorkommen. */
export function matchesQuery(query: string, texts: Array<string | undefined>): boolean {
  const text = texts.filter(Boolean).join(' ').toLocaleLowerCase('de')
  return query.toLocaleLowerCase('de').split(/\s+/).every((word) => text.includes(word))
}
