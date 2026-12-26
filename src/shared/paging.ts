export interface PageOf<T> {
  items: T[]
  /** Ab 1 gezählt und auf vorhandene Seiten begrenzt. */
  page: number
  pages: number
  /** Nummer des ersten und letzten gezeigten Eintrags; 0, wenn es keine gibt. */
  from: number
  to: number
  total: number
}

export function paginate<T>(items: T[], page: number, size: number): PageOf<T> {
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(pages, Math.max(1, page))
  const start = (current - 1) * size
  const shown = items.slice(start, start + size)
  return {
    items: shown, page: current, pages, from: shown.length ? start + 1 : 0, to: start + shown.length, total: items.length
  }
}
