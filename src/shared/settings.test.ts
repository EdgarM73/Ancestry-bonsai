import { describe, expect, it } from 'vitest'
import { applyChanges, defaultSettings } from './settings'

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
