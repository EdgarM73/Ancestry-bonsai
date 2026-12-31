import { describe, expect, it } from 'vitest'
import { displayName } from './person-name'
import { buildTimeline, eraOf } from './timeline'
import type { Person, Relationship } from './types'

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: '', ...more })
const link = (fromPersonId: string, toPersonId: string, more: Partial<Relationship> = {}): Relationship =>
  ({ id: fromPersonId + toPersonId, type: 'parent_child', fromPersonId, toPersonId, status: 'unknown', ...more })
const lines = (people: Person[], relationships: Relationship[] = []): string[] =>
  buildTimeline(people[0], people, relationships).map(({ when, age, text, person: other, after }) =>
    `${when ?? '-'} | ${age ?? ''} | ${[text, other && displayName(other)].filter(Boolean).join(' ')}${after ? `, ${after}` : ''}`)

describe('Lebenslauf', () => {
  it('ordnet eigene Ereignisse und die der Angehörigen', () => {
    const people = [
      person('Otto', {
        birthDate: '3.5.1871', birthPlace: 'Beispielstadt', birthPlaceAccuracy: 'uncertain', death: { date: '1950' },
        events: [
          { id: 'w', type: 'RESI', place: 'Musterdorf' }, { id: 'b', type: 'OCCU', value: 'Tischler', date: '1902' },
          { id: 'g', type: 'BURI', date: '1950' }
        ]
      }),
      person('Anna', { sex: 'F', death: { date: '1940' } }), person('Karl', { sex: 'M', birthDate: '1897', death: { date: '1916' } }),
      person('Emma', { sex: 'F', birthDate: '1840', death: { date: '1910' } })
    ]
    expect(lines(people, [
      link('Otto', 'Anna', { type: 'partner', marriage: { date: '1895', place: 'Ulm' }, divorce: { date: '1920' }, events: [{ id: 'v', type: 'ENGA', date: '1894', place: 'Köln' }] }),
      link('Otto', 'Karl'), link('Emma', 'Otto')
    ])).toEqual([
      '1871 |  | Geburt in Beispielstadt (unsicher)', '1894 | 23 | Verlobung mit Anna, Köln', '1895 | 24 | Heirat mit Anna, Ulm',
      '1897 | 26 | Geburt des Sohnes Karl', '1902 | 31 | Beruf: Tischler', '1910 | 39 | Tod der Mutter Emma',
      '1916 | 45 | Tod des Sohnes Karl', '1920 | 49 | Scheidung von Anna', '1940 | 69 | Tod der Partnerin Anna',
      '1950 | 79 | Tod', '1950 |  | Bestattung', '- |  | Wohnort: Musterdorf'
    ])
  })

  it('stellt im selben Jahr die Geburt voran, Tod und Bestattung ans Ende und genaue Tage in ihre Folge', () => {
    const events = [
      { id: '1', type: 'BURI', date: '1900' }, { id: '2', type: 'CHR', date: '9.6.1900' }, { id: '3', type: 'BLES', date: '2.4.1900' }
    ]
    expect(lines([person('Kind', { birthDate: '1900', death: { date: '1900' }, events })]).map((line) => line.split(' | ')[2]))
      .toEqual(['Geburt', 'Segnung', 'Kindstaufe', 'Tod', 'Bestattung'])
  })

  it('richtet sich im selben Jahr nach genauen Tagen und endet mit dem eigenen Tod', () => {
    const at = (death: string, burial: string): string[] => lines([
      person('A', { birthDate: '1900', death: { date: death }, events: [{ id: 'b', type: 'BURI', date: burial }] }),
      person('Früh', { sex: 'F', death: { date: '2.2.1950' } }), person('Spät', { sex: 'F', death: { date: '20.11.1950' } }),
      person('Kind', { birthDate: '1.12.1950' })
    ], [link('A', 'Früh', { type: 'partner' }), link('A', 'Spät', { type: 'partner' }), link('A', 'Kind')])
      .slice(1).map((line) => line.split(' | ')[2])
    expect(at('3.5.1950', '7.5.1950')).toEqual(['Tod der Partnerin Früh', 'Tod', 'Bestattung', 'Geburt des Kindes Kind'])
    expect(at('1950', '7.5.1950')).toEqual(['Tod der Partnerin Früh', 'Tod der Partnerin Spät', 'Geburt des Kindes Kind', 'Tod', 'Bestattung'])
  })

  it('stellt Heirat, Scheidung und Geburt eines Kindes im selben Jahr in eine feste Folge', () => {
    const people = [person('A', { birthDate: '1900' }), person('B'), person('C', { birthDate: '1925' })]
    const partner = link('A', 'B', { type: 'partner', divorce: { date: '1925' }, marriage: { date: '1925' } })
    for (const relationships of [[partner, link('A', 'C')], [link('A', 'C'), partner]]) {
      expect(lines(people, relationships).map((line) => line.split(' | ')[2]))
        .toEqual(['Geburt', 'Heirat mit B', 'Scheidung von B', 'Geburt des Kindes C'])
    }
  })

  it('findet die Zeitrechnung auch bei einer Geburt ohne Jahr', () => {
    const events = [{ id: 'a', type: 'GRAD', date: '3000 D. Z.' }]
    expect(buildTimeline(person('A', { birthDate: 'im Mai', events }), [], []).map(({ text, dated }) => [text, dated]))
      .toEqual([['Abschluss', true], ['Geburt', false]])
  })

  it('zählt aus genauen Tagen vollendete Jahre und nennt bei Zeiträumen kein Alter', () => {
    const at = (date: string): string => lines([person('A', { birthDate: '1.12.1900', events: [{ id: 'e', type: 'GRAD', date }] })])[1]
    expect(at('30.11.1920')).toContain('| 19 |')
    expect(at('1.12.1920')).toContain('| 20 |')
    expect(at('um 1920')).toBe('um 1920 | 20 | Abschluss')
    expect(at('zwischen 1920 und 1925')).toBe('zwischen 1920 und 1925 |  | Abschluss')
    expect(at('1890')).toBe('1.12.1900 |  | Geburt'.replace('1.12.1900', '1900'))
  })

  it('reiht Jahre einer anderen Zeitrechnung und undatierte Ereignisse hinten ein', () => {
    const entries = buildTimeline(person('Sam', { birthDate: '2980 D. Z.', death: {}, events: [
      { id: 'a', type: 'EMIG', date: '61 V. Z.' }, { id: 'b', type: 'IMMI', date: '1200 V. Z.' }, { id: 'c', type: 'GRAD', date: '3000 D. Z.' }
    ] }), [], [])
    expect(entries.map(({ text, when, age, dated }) => [text, when, age, dated])).toEqual([
      ['Geburt', '2980 D. Z.', undefined, true], ['Abschluss', '3000 D. Z.', 20, true],
      ['Auswanderung', '61 V. Z.', undefined, false], ['Einwanderung', '1200 V. Z.', undefined, false], ['Tod', undefined, undefined, false]
    ])
  })

  it('zählt Jahre vor einem Ereignis rückwärts und trennt sie von denen danach', () => {
    const events = [{ id: 'a', type: 'GRAD', date: '120 n. A. E.' }, { id: 'b', type: 'EMIG', date: '150 v. A. E.' }]
    const entries = buildTimeline(person('A', { birthDate: '180 v. A. E.', death: { date: '110 v. A. E.' }, events }), [], [])
    expect(entries.map(({ text, dated }) => [text, dated])).toEqual([['Geburt', true], ['Auswanderung', true], ['Tod', true], ['Abschluss', false]])
    expect(eraOf('1900 n. Chr.')).toBe('')
    expect(eraOf('BET 1880 AND 1890')).toBe('')
    expect(eraOf('zwischen 2980 und 2990 D. Z.')).toBe('D.Z.')
  })

  it('lässt Angehörige ohne Jahr und außerhalb des Lebens weg, eigene Kinder aber nie', () => {
    const people = [
      person('A', { birthDate: '1900', death: { date: '1930' } }), person('Vater', { sex: 'M', death: { date: '1899' } }),
      person('Frau', { sex: 'F', death: { date: '1960' } }), person('Nachgeboren', { birthDate: '1931', death: { date: '1990' } }), person('Unbekannt')
    ]
    expect(lines(people, [link('Vater', 'A'), link('A', 'Frau', { type: 'partner' }), link('A', 'Nachgeboren'), link('A', 'Unbekannt')]))
      .toEqual(['1900 |  | Geburt', '1930 | 30 | Tod', '1931 |  | Geburt des Kindes Nachgeboren'])
  })

  it('benennt Adoption, Pflege und fehlendes Geschlecht', () => {
    const people = [person('A', { birthDate: '1900' }), person('B', { birthDate: '1920', sex: 'F' }), person('C', { birthDate: '1921' }),
      person('D', { death: { date: '1922' }, sex: 'M' }), person('E', { death: { date: '1923' } }), person('F', { death: { date: '1924' } })]
    expect(lines(people, [
      link('A', 'B', { type: 'adoptive_parent_child' }), link('A', 'C', { type: 'foster_parent_child' }),
      link('D', 'A', { type: 'adoptive_parent_child' }), link('E', 'A'), link('A', 'F', { type: 'partner' })
    ]).slice(1)).toEqual(['1920 | 20 | Geburt der Adoptivtochter B', '1921 | 21 | Geburt des Pflegekindes C', '1922 | 22 | Tod des Adoptivvaters D',
      '1923 | 23 | Tod des Elternteils E', '1924 | 24 | Tod von F'])
  })
})
