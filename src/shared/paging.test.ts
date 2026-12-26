import { describe, expect, it } from 'vitest'
import { paginate } from './paging'

const items = Array.from({ length: 53 }, (_, index) => index + 1)

describe('Seitenweise Anzeige', () => {
  it('teilt eine Liste vollständig und ohne Überschneidung auf', () => {
    const pages = [1, 2, 3].map((page) => paginate(items, page, 25))
    expect(pages.flatMap((page) => page.items)).toEqual(items)
    expect(pages[2]).toMatchObject({ page: 3, pages: 3, from: 51, to: 53, total: 53 })
  })

  it('bleibt bei einer kürzer gewordenen Liste auf der letzten Seite', () => {
    expect(paginate(items.slice(0, 30), 3, 25)).toMatchObject({ page: 2, from: 26, to: 30 })
    expect(paginate(items, 0, 25).page).toBe(1)
  })

  it('kommt mit einer leeren Liste zurecht', () => {
    expect(paginate([], 4, 25)).toEqual({ items: [], page: 1, pages: 1, from: 0, to: 0, total: 0 })
  })
})
