import { describe, expect, it } from 'vitest'
import { emptyFilter } from './person-filter'
import { applyChanges, defaultSettings, normalizeSettings } from './settings'
import type { AppSettings, SavedFilter } from './types'

const withHints = (...checkedHints: string[]) => ({ ...defaultSettings, checkedHints })

describe('Einstellungen ändern', () => {
  it('lässt stehen, was inzwischen woanders gespeichert wurde', () => {
    const stored = { ...withHints('a', 'b'), hidePrivate: true }
    expect(applyChanges(stored, defaultSettings, { ...defaultSettings, pageSize: 50 })).toEqual({ ...stored, pageSize: 50 })
  })

  it('nimmt ausgeblendete Hinweise aus zwei Fenstern zusammen', () => {
    expect(applyChanges(withHints('a', 'b'), withHints('a'), withHints('a', 'c')).checkedHints).toEqual(['a', 'b', 'c'])
  })

  it('zeigt nur wieder, was hier ausgeblendet war', () => {
    expect(applyChanges(withHints('a', 'b'), withHints('a'), withHints()).checkedHints).toEqual(['b'])
  })
})

describe('Gespeicherte Filter', () => {
  const saved = (name: string, query = name) => ({ name, filter: { ...emptyFilter, query } })
  const having = (...savedFilters: SavedFilter[]) => ({ ...defaultSettings, savedFilters })
  const names = ({ savedFilters }: AppSettings) => savedFilters.map(({ name }) => name)

  it('übergeht Unbrauchbares und behält den Rest', () => {
    const { savedFilters } = normalizeSettings({ savedFilters: [
      null, 5, { filter: {} }, { name: ' ' }, { name: 'x'.repeat(61) }, { name: ' Ulm ', filter: { place: 'Ulm', sex: 'Q' } }, saved('Doppelt', '1'), saved('Doppelt', '2')
    ] })
    expect(savedFilters).toEqual([{ name: 'Ulm', filter: { ...emptyFilter, place: 'Ulm' } }, saved('Doppelt', '2')])
    expect(normalizeSettings({ savedFilters: 'x' }).savedFilters).toEqual([])
  })

  it('nimmt Filter aus zwei Fenstern zusammen', () => {
    const [a, b, c] = [saved('a'), saved('b'), saved('c')]
    expect(names(applyChanges(having(a, b), having(a), having(a, c)))).toEqual(['a', 'b', 'c'])
    expect(names(applyChanges(having(a, b), having(a), having()))).toEqual(['b'])
    expect(names(applyChanges(having(a, b), having(a), { ...having(a), pageSize: 50 }))).toEqual(['a', 'b'])
  })

  it('ersetzt und benennt um', () => {
    const a = saved('a')
    expect(applyChanges(having(a), having(a), having(saved('a', 'neu'))).savedFilters).toEqual([saved('a', 'neu')])
    expect(names(applyChanges(having(a), having(a), having({ ...a, name: 'z' })))).toEqual(['z'])
  })
})
