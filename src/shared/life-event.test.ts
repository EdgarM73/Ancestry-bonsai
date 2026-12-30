import { describe, expect, it } from 'vitest'
import { formatLifeDates, shortenDate } from './life-event'

describe('Lebensdaten anzeigen', () => {
  it.each([
    ['12 JAN 1900', '1900'], ['ABT MAR 1900', 'ABT 1900'], ['1815-12-10', '1815'], ['10.12.1815', '1815'],
    ['um 3.1920', 'um 1920'], ['BET 1 JAN 1900 AND 1910', 'BET 1900 AND 1910'], ['Sommer 1900', 'Sommer 1900'],
    ['22. September 1890', '1890'], ['um März 1900', 'um 1900'], ['Mai 1900', '1900'], ['Domai 1900', 'Domai 1900']
  ])('kürzt %s', (date, expected) => expect(shortenDate(date)).toBe(expected))

  it('zeigt auch einen Tod ohne Datum', () => {
    const person = { id: 'a', firstName: 'A', lastName: 'B', birthDate: '1900' }
    expect(formatLifeDates(person)).toBe('* 1900')
    expect(formatLifeDates({ ...person, death: { place: 'Ulm' } })).toBe('* 1900 †')
    expect(formatLifeDates({ ...person, death: { date: '1970' } })).toBe('* 1900 † 1970')
  })
})
