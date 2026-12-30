import { describe, expect, it } from 'vitest'
import type { KeyedAnniversary } from '../shared/anniversaries'
import { toCalendar } from './calendar'

const now = new Date('2027-03-10T08:09:10.123Z')
const entry = (more: Partial<KeyedAnniversary> = {}): KeyedAnniversary => ({
  key: 'geburt:anna', art: 'geburtstag', datum: '2027-03-12', inTagen: 2, jahre: 40, rund: true,
  personen: [{ id: 'anna', name: 'Anna Probe' }], text: 'Anna Probe wird 40', ...more
})
/** Fügt umbrochene Zeilen wieder zusammen. */
const linesOf = (calendar: string): string[] => calendar.replace(/\r\n /g, '').split('\r\n')
const valueOf = (calendar: string, name: string): string | undefined =>
  linesOf(calendar).find((line) => line.startsWith(name))?.slice(name.length + 1)

describe('Kalender', () => {
  it('beschreibt ganztägige Termine', () => {
    const calendar = toCalendar([entry()], now)
    expect(linesOf(calendar)).toEqual([
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ancestry Bonsai//Jahrestage//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Jahrestage',
      'BEGIN:VEVENT', expect.stringMatching(/^UID:[\da-f]{32}-2027@ancestry-bonsai$/), 'DTSTAMP:20270310T080910Z',
      'DTSTART;VALUE=DATE:20270312', 'DTEND;VALUE=DATE:20270313', 'SUMMARY:Anna Probe wird 40', 'TRANSP:TRANSPARENT', 'END:VEVENT',
      'END:VCALENDAR', ''
    ])
    expect(calendar.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })

  it('endet am Folgetag, auch über das Jahresende', () => {
    expect(valueOf(toCalendar([entry({ datum: '2027-12-31' })], now), 'DTEND;VALUE=DATE')).toBe('20280101')
  })

  it('behält die Kennung, wenn sich Datum oder Name ändern', () => {
    const uid = (more: Partial<KeyedAnniversary>) => valueOf(toCalendar([entry(more)], now), 'UID')
    expect(uid({ datum: '2027-04-01', text: 'Anna Muster wird 40' })).toBe(uid({}))
    expect(uid({ datum: '2028-03-12' })).not.toBe(uid({}))
    expect(uid({ key: 'tod:anna' })).not.toBe(uid({}))
    expect(uid({})).not.toContain('anna')
  })

  it('maskiert Sonderzeichen', () => {
    expect(valueOf(toCalendar([entry({ text: 'A,B;C\\D\nE' })], now), 'SUMMARY')).toBe('A\\,B\\;C\\\\D\\nE')
    const attack = toCalendar([entry({ text: 'X\r\nBEGIN:VEVENT\rBEGIN:VEVENT\u0000' })], now)
    expect(linesOf(attack).filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1)
    expect(attack).not.toContain('\u0000')
  })

  it('bricht lange Zeilen nach Bytes um und lässt Zeichen ganz', () => {
    const text = `x${'äöü€😀'.repeat(40)} wird 40`
    const calendar = toCalendar([entry({ text })], now)
    for (const line of calendar.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75)
    expect(valueOf(calendar, 'SUMMARY')).toBe(text)
  })

  it('darf leer sein', () => {
    expect(linesOf(toCalendar([], now))).toHaveLength(7)
  })
})
