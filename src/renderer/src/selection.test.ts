import { describe, expect, it } from 'vitest'
import type { Hint } from '../../shared/people-check'
import { confirmText, markedMessage, stillListed, toggled } from './selection'

const hint = (personId: string): Hint => ({ key: `living:${personId}`, group: 'living', personId, text: '' })

describe('Auswahl in „Bestand prüfen“', () => {
  it('nimmt auf und heraus, ohne die alte Auswahl zu ändern', () => {
    const before = new Set(['a'])
    expect([...toggled(before, 'b')]).toEqual(['a', 'b'])
    expect([...toggled(before, 'a')]).toEqual([])
    expect([...before]).toEqual(['a'])
  })

  it('behält nur, wer noch in der Gruppe steht, in deren Reihenfolge', () => {
    expect(stillListed(new Set(['c', 'weg', 'a']), [hint('a'), hint('b'), hint('c')])).toEqual(['a', 'c'])
  })

  it('fragt mit Zahl und Folgen', () => {
    expect(confirmText(1)).toMatch(/^1 Person als privat kennzeichnen\?\n\nWer nur ansehen darf, sieht sie danach nicht mehr/)
    expect(confirmText(100)).toMatch(/^100 Personen als privat kennzeichnen\?/)
    expect(confirmText(100)).toContain('Auch die KI bekommt sie nicht.')
  })

  it('meldet das Ergebnis', () => {
    expect(markedMessage(0, false)).toBe('Diese Personen waren schon als privat gekennzeichnet')
    expect(markedMessage(1, false)).toBe('1 Person als privat gekennzeichnet')
    expect(markedMessage(100, false)).toBe('100 Personen als privat gekennzeichnet')
    expect(markedMessage(1, true)).toBe('1 Person als privat gekennzeichnet. Sie ist jetzt ausgeblendet.')
    expect(markedMessage(100, true)).toBe('100 Personen als privat gekennzeichnet. Sie sind jetzt ausgeblendet.')
  })
})
