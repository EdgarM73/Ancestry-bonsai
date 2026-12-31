import { describe, expect, it } from 'vitest'
import { emptyFilter, findPeople } from './person-filter'
import { buildStatistics } from './statistics'
import type { Person, Relationship } from './types'

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: '', ...more })
const link = (fromPersonId: string, toPersonId: string, more: Partial<Relationship> = {}): Relationship =>
  ({ id: fromPersonId + toPersonId, type: 'parent_child', fromPersonId, toPersonId, status: 'unknown', ...more })
const nothing = { sources: [], citations: [] }
const repeat = (count: number, more: Partial<Person>): Person[] => Array.from({ length: count }, (_, index) => person(`p${index}`, more))

describe('Statistik', () => {
  it('zählt den Bestand', () => {
    const people = ['a', 'b', 'c', 'd'].map((id) => person(id))
    const result = buildStatistics(people, [link('a', 'b'), link('b', 'c'), link('a', 'c'), link('a', 'd', { type: 'partner' })], {
      sources: [{ id: 's', title: 'S' }],
      citations: [{ id: '1', sourceId: 's', personId: 'a', fact: 'birth' }, { id: '2', sourceId: 's', personId: 'a', fact: 'death' }]
    })
    expect(result).toMatchObject({ people: 4, partnerships: 1, generations: 3, sources: 1, uncited: 3 })
  })

  it('kommt mit einem leeren Bestand und einem Kreis zurecht', () => {
    expect(buildStatistics([], [], nothing)).toMatchObject({ people: 0, generations: 0, births: [], deathAge: { count: 0 } })
    expect(buildStatistics([person('a'), person('b'), person('c')], [link('a', 'b'), link('b', 'a')], nothing).generations).toBe(1)
  })

  it('zeigt leere Jahrzehnte, solange die Liste überschaubar bleibt', () => {
    const births = (...dates: string[]) => buildStatistics(dates.map((birthDate, index) => person(`${index}`, { birthDate })), [], nothing).births
    expect(births('1909', 'zwischen 1880 und 1890', '1889', '5. Tischri 5600')).toEqual([
      { label: '1880–1889', count: 2, filter: { bornFrom: '1880', bornTo: '1889' } }, { label: '1890–1899', count: 0 },
      { label: '1900–1909', count: 1, filter: { bornFrom: '1900', bornTo: '1909' } }
    ])
    expect(births('1000', '1900')).toHaveLength(2)
  })

  it('bildet Mittelwerte erst ab zehn Angaben und ohne Zeiträume und unmögliche Alter', () => {
    const nine = repeat(9, { birthDate: '1850', death: { date: '1910' } })
    const others = [
      person('x', { birthDate: 'zwischen 1850 und 1860', death: { date: '1910' } }), person('y', { birthDate: '1850', death: { date: '1840' } }),
      person('z', { birthDate: '1700', death: { date: '1900' } })
    ]
    expect(buildStatistics([...nine, ...others], [], nothing)).toMatchObject({ deathAge: { count: 9 }, deathsKnown: 12, deceased: 12 })
    expect(buildStatistics([...nine, ...others], [], nothing).deathAge.mean).toBeUndefined()
    const ten = [...nine, ...others, person('neu', { birthDate: '1901', death: { date: '1971' } })]
    expect(buildStatistics(ten, [], nothing)).toMatchObject({
      deathAge: { mean: 61, count: 10 }, deathAges: [{ label: '19. Jahrhundert', count: 9 }, { label: '20. Jahrhundert', count: 1 }]
    })
  })

  it('zählt das Heiratsalter je Heirat und Person', () => {
    const people = [person('a', { birthDate: '1900' }), person('b', { birthDate: '1902' }), person('c')]
    const result = buildStatistics(people, [link('a', 'b', { type: 'partner', marriage: { date: '1925' } }),
      link('a', 'c', { type: 'partner', marriage: { date: '1935' } }), link('b', 'c', { type: 'partner' })], nothing)
    expect(result).toMatchObject({ spouses: 4, marriageAge: { count: 3 } })
  })

  it('trennt Jahrhunderte verschiedener Zeitrechnungen und meldet die Mischung', () => {
    const result = buildStatistics([person('a', { birthDate: '2980 D. Z.', death: { date: '3010 D. Z.' } }),
      person('b', { birthDate: '2901', death: { date: '2950' } })], [], nothing)
    expect(result.deathAges.map(({ label }) => label)).toEqual(['30. Jahrhundert', '30. Jahrhundert D.Z.'])
    expect(result.mixedEras).toBe(true)
  })

  it('zählt Alter aus fremden Kalendern mit, aber in keinem Jahrhundert', () => {
    const people = [...repeat(10, { birthDate: '1290 (Rumi)', death: { date: '1340 (Rumi)' } }),
      person('v', { birthDate: '1200 v. Chr.', death: { date: '1150 v. Chr.' } }), person('n', { birthDate: '1850', death: { date: '1900' } })]
    const { deathAge, deathAges } = buildStatistics(people, [], nothing)
    expect(deathAge).toEqual({ mean: 50, count: 12 })
    expect(deathAges).toEqual([{ label: '19. Jahrhundert', count: 1 }])
  })

  it('nennt die häufigsten Namen und Orte', () => {
    const people = [person('1', { firstName: 'Anna Maria', lastName: 'Zorn', birthPlace: 'Ulm' }), person('2', { firstName: 'Anna', lastName: 'Zorn' }),
      person('3', { firstName: 'Karl Otto', callName: 'Otto', lastName: 'Adler', birthPlace: 'Ulm ' }), person('4', { firstName: '' })]
    const { lastNames, firstNames, birthPlaces } = buildStatistics(people, [], nothing)
    expect(lastNames).toEqual({ known: 3, different: 2, top: [
      { label: 'Zorn', count: 2, filter: { lastName: 'Zorn' } }, { label: 'Adler', count: 1, filter: { lastName: 'Adler' } }] })
    expect(firstNames).toEqual({ known: 3, different: 2, top: [{ label: 'Anna', count: 2 }, { label: 'Otto', count: 1 }] })
    expect(birthPlaces.top).toEqual([{ label: 'Ulm', count: 2, filter: { birthPlace: 'Ulm' } }])
  })

  it('verspricht nie mehr Personen, als die Liste zeigt', () => {
    const people = ['1880', 'um 1885', '1322 (Rumi)', '1900 D. Z.', ''].map((birthDate, index) =>
      person(`${index}`, { birthDate, lastName: index % 2 ? 'Zorn' : 'Adler', birthPlace: index % 2 ? 'Ulm' : 'Neu-Ulm' }))
    const { births, lastNames, birthPlaces } = buildStatistics(people, [], nothing)
    const listed = (filter: object | undefined): number => findPeople(people, [], { ...emptyFilter, ...filter }).found.length
    for (const { count, filter } of [...births.filter((entry) => entry.count > 0), ...lastNames.top]) expect(listed(filter)).toBe(count)
    for (const { count, filter } of birthPlaces.top) expect(listed(filter)).toBeGreaterThanOrEqual(count)
  })
})
