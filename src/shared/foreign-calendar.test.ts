import { describe, expect, it } from 'vitest'
import { dateProblem, lifeProblem, readExactDay, yearsBetween } from './date-check'
import { checkPeople, plainYear } from './people-check'
import { matchDate } from './person-match-names'
import { sortPeople, yearOf } from './person-search'
import type { Person } from './types'

const person = (id: string, birthDate: string, death?: string): Person =>
  ({ id, firstName: id, lastName: '', birthDate, ...(death ? { death: { date: death } } : {}) })

describe('Jahre fremder Kalender', () => {
  it.each(['@#DHEBREW@ 5 TSH 5600', 'HEBREW 5 TSH 5600', 'ABT HEBREW 5600', '5. Tischri 5600', '5600 (jüdisch)', '1322 (Rumi)',
    'Rumi 1322', '12.3.1322 Hidschri', '1322 AH', 'AH 1322', '1322 (osmanisch)', '1322 nach osmanischem Kalender', '_RUMI 1322'
  ])('liest aus „%s“ kein Jahr', (date) => {
    expect([yearOf(date), plainYear(date), matchDate(date), readExactDay(date)]).toEqual([undefined, undefined, undefined, undefined])
  })

  it.each([
    ['5. Tischri 5600 (1839)', 1839], ['1906 (Rumi 1322)', 1906], ['Rumi 1322 (1906)', 1906], ['5 Nisan 1950', 1950],
    ['13. Vendémiaire IV (5. Oktober 1795)', 1795], ['1322', 1322], ['5600', 5600], ['1453, osmanische Eroberung', 1453],
    ['JULIAN 5 MAR 1700', 1700]
  ])('liest aus „%s“ das Jahr %i', (date, year) => {
    expect(yearOf(date)).toBe(year)
  })

  it('vergleicht nur Jahre desselben Kalenders', () => {
    expect(yearsBetween('HEBREW 5600', '@#DHEBREW@ 5 TSH 5660')).toBe(60)
    expect(yearsBetween('1322 (Rumi)', 'Rumi 1390')).toBe(68)
    expect(yearsBetween('HEBREW 5600', '1900')).toBeUndefined()
    expect(yearsBetween('1322 (Rumi)', '1980')).toBeUndefined()
    expect(yearsBetween('1906 (Rumi 1322)', '1390 (Rumi)')).toBeUndefined()
    expect(lifeProblem(person('a', 'HEBREW 5600', '1900'))).toBeUndefined()
  })

  it('beanstandet keine Tage, die es nur hier nicht gibt', () => {
    expect(dateProblem('30.2.1322 (Hidschri)')).toBeUndefined()
    expect(dateProblem('30.2.1906 (Rumi 1322)')).toContain('30.2.1906')
  })

  it('hält das Geburtsjahr trotzdem für erfasst', () => {
    const hints = checkPeople([person('a', 'HEBREW 5 TSH 5600'), person('b', '@#DFRENCH R@ 13 VEND 4')], [], 2026)
    expect(hints.map(({ text }) => text).filter((text) => text.includes('Geburtsjahr'))).toEqual([])
  })

  it('sortiert solche Personen ans Ende statt nach falschen Jahren', () => {
    const people = [person('Rumi', '1322 (Rumi)'), person('Neu', '1950'), person('Alt', '1800')]
    expect(sortPeople(people, 'birthYear').map(({ id }) => id)).toEqual(['Alt', 'Neu', 'Rumi'])
  })
})
