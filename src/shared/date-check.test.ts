import { describe, expect, it } from 'vitest'
import { ageProblem, dateProblem, lifeProblem, readExactDay } from './date-check'
import type { Person, Relationship } from './types'

const person = (birthDate?: string, deathDate?: string): Person =>
  ({ id: 'x', firstName: 'X', lastName: '', birthDate, death: deathDate === undefined ? undefined : { date: deathDate } })

describe('Unmögliche Daten', () => {
  it.each(['31.02.1950', '31. 4. 1900', '12.13.1900', '0.5.1900', '1950-02-30', '31. Februar 1950', '31 APR 1900',
    'um 30.2.1900', 'zwischen 1.1.1900 und 32.1.1900', '29.2.1951'])('meldet %s', (date) => {
    expect(dateProblem(date)).toContain('gibt es nicht')
  })

  it('nennt nur die falsche Angabe', () => {
    expect(dateProblem('zwischen 1.1.1900 und 32.1.1900')).toBe('Den 32.1.1900 gibt es nicht. Bitte prüfen.')
  })

  // Der 29.2.1900 kommt im julianischen Kalender vor, etwa in russischen Kirchenbüchern.
  it.each([undefined, '', '1900', 'um 1900', '12.3.1900', '3.1900', '29.2.1952', '29.2.1900', '31. Dezember 1899',
    '22. September 2890 D. Z.', '1950-02-28', '31.02.195', 'Ostern 1900', 'im Mai 1900', '12 MAR 1900', '1900/01'
  ])('lässt %s gelten', (date) => {
    expect(dateProblem(date)).toBeUndefined()
  })
})

describe('Tod vor der Geburt', () => {
  it('fällt bei vergleichbaren Jahren auf', () => {
    expect(lifeProblem(person('1950', '12.3.1900'))).toContain('vor der Geburt')
    expect(lifeProblem(person('1900', '1950'))).toBeUndefined()
    expect(lifeProblem(person('1900', '1900'))).toBeUndefined()
    expect(lifeProblem(person('1950'))).toBeUndefined()
  })

  it('vergleicht weder offene Angaben noch verschiedene Zeitrechnungen', () => {
    expect(lifeProblem(person('nach 1950', '1900'))).toBeUndefined()
    expect(lifeProblem(person('zwischen 1950 und 1960', '1940'))).toBeUndefined()
    expect(lifeProblem(person('2980 D. Z.', '1482 A. Z.'))).toBeUndefined()
    expect(lifeProblem(person('1950', '195'))).toBeUndefined()
  })
})

describe('Alter des Elternteils', () => {
  const check = (parent: string, child: string, type: Relationship['type'] = 'parent_child') =>
    ageProblem(type, person(parent), person(child))

  it('fällt auf, wenn es nicht stimmen kann', () => {
    expect(check('1950', '1900')).toContain('vor dem Elternteil')
    expect(check('12.3.1950', '1955-04-01')).toContain('etwa 5 Jahre')
    expect(check('1950', '1950')).toContain('im selben Jahr')
  })

  it('schweigt bei möglichen, unbekannten und anderen Beziehungen', () => {
    expect(check('1950', '1962')).toBeUndefined()
    expect(check('', '1900')).toBeUndefined()
    expect(check('1950', '1900', 'partner')).toBeUndefined()
    expect(check('1950', '1945', 'foster_parent_child')).toBeUndefined()
    expect(ageProblem('parent_child', undefined, person('1900'))).toBeUndefined()
  })
})

describe('Genauer Tag', () => {
  it.each(['12.3.1950', '12.03.1950', '1950-03-12', '12. März 1950', '12 MAR 1950', ' 12.3.1950 '])('erkennt %s', (date) => {
    expect(readExactDay(date)).toEqual({ day: 12, month: 3, year: 1950 })
  })

  it.each([undefined, '', 'um 12.3.1950', 'vor 12.3.1950', 'ABT 12 MAR 1950', 'BET 1 MAR 1950 AND 2 MAR 1950',
    '@#DJULIAN@ 12 MAR 1950', 'JULIAN 12 MAR 1950', '12.3.1950 v. Chr.', 'März 1950', '12. März', '1950', '31.2.1950',
    '29.2.1951'])('lässt %s weg', (date) => {
    expect(readExactDay(date)).toBeUndefined()
  })
})
