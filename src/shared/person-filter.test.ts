import { describe, expect, it } from 'vitest'
import { countFilters, emptyFilter, filterEvents, findPeople, livedBetween, normalizeFilter, type FilterRecords, type PersonFilter } from './person-filter'
import type { Citation, Person, Relationship } from './types'

const family: Person[] = [
  { id: 'a', firstName: 'Anna', lastName: 'Muster', birthDate: '1850', birthPlace: 'Köln', death: { date: '1920', place: 'Bonn' } },
  { id: 'b', firstName: 'Bert', lastName: 'Muster', birthDate: '1880', death: {},
    events: [{ id: 'e', type: 'OCCU', value: 'Hufschmied', place: 'Neu-Ulm', date: '1905' }] },
  { id: 'c', firstName: 'Clara', lastName: 'Beispiel', events: [{ id: 'f', type: 'BAPM', notes: 'Eintrag beim Schmied' }] },
  { id: 'd', firstName: 'Dora', lastName: 'Probe', birthDate: '1990', birthPlace: 'Trier' }
]
const relationships: Relationship[] = [
  { id: 'r', type: 'parent_child', fromPersonId: 'a', toPersonId: 'b', status: 'unknown' },
  { id: 'p', type: 'partner', fromPersonId: 'b', toPersonId: 'c', status: 'unknown', marriage: { date: '1910', place: 'Ulm' } }
]
const cite = (id: string, personId: string, fact: Citation['fact'], quality?: number): Citation => ({ id, sourceId: 's', personId, fact, quality })
const records: Partial<FilterRecords> = {
  citations: [cite('1', 'a', 'birth', 3), cite('2', 'b', 'death', 0), cite('3', 'b', 'general', 1), cite('4', 'c', 'general')],
  media: [{ id: 'm', title: '', file: 'x.jpg' }, { id: 'n', title: '', file: 'x.pdf' }],
  links: [{ id: 'l', mediaId: 'm', personId: 'a' }, { id: 'k', mediaId: 'n', personId: 'b' }]
}
const result = (changes: Partial<PersonFilter>, more = records) => {
  const { found, perhaps } = findPeople(family, relationships, { ...emptyFilter, ...changes }, more)
  return [found, perhaps].map((people) => people.map(({ id }) => id).join(''))
}
const found = (changes: Partial<PersonFilter>, more = records) => result(changes, more)[0]

describe('Bedingungen der Personenliste', () => {
  it('findet Orte aller Ereignisse, auch der Partnerschaft', () => {
    expect(found({ place: ' ulm' })).toBe('bc')
    expect(found({ place: 'bonn' })).toBe('a')
    expect(found({ place: 'KÖLN' })).toBe('a')
  })

  it('findet Ereignisse nach Art und Text und deren Fehlen', () => {
    expect(found({ eventType: 'OCCU' })).toBe('b')
    expect(found({ eventType: 'OCCU', eventState: 'missing' })).toBe('acd')
    expect(found({ eventType: 'OCCU', eventText: 'SCHMIED' })).toBe('b')
    expect(found({ eventType: 'OCCU', eventText: 'Bäcker' })).toBe('')
    expect(found({ eventText: 'schmied' })).toBe('bc')
    expect(found({ eventType: 'MARR' })).toBe('bc')
    expect(found({ eventState: 'missing' })).toBe('ad')
  })

  it('findet fehlende Angaben', () => {
    expect(found({ missing: 'birthDate' })).toBe('c')
    expect(found({ missing: 'birthPlace' })).toBe('bc')
    expect(found({ missing: 'deathDate' })).toBe('b')
    expect(found({ missing: 'parents' })).toBe('acd')
    const hidden: Relationship = { id: 'h', type: 'foster_parent_child', fromPersonId: 'x', toPersonId: 'd', status: 'unknown' }
    expect(found({ missing: 'parents' }, { allRelationships: [...relationships, hidden] })).toBe('ac')
  })

  it('findet fehlende und schwache Belege', () => {
    expect(found({ citation: 'none' })).toBe('d')
    expect(found({ citation: 'birth' })).toBe('bd')
    expect(found({ citation: 'weak' })).toBe('b')
  })

  it('zählt nur Bilder, keine anderen Medien', () => {
    expect(found({ pictures: 'any' })).toBe('a')
    expect(found({ pictures: 'none' })).toBe('bcd')
  })

  it('verbindet Bedingungen', () => {
    expect(found({ place: 'ulm', missing: 'birthDate' })).toBe('c')
    expect(result({ livedFrom: '1908', lastName: 'Muster', citation: 'weak' })).toEqual(['b', ''])
    expect(result({ livedFrom: '1905', eventText: 'schmied', pictures: 'none' })).toEqual(['b', 'c'])
  })

  it('trennt sicher von vielleicht und nimmt ein Jahr allein als Zeitraum', () => {
    expect(result({ livedFrom: '1900' })).toEqual(['ab', 'c'])
    expect(result({ livedFrom: '1915' })).toEqual(['a', 'bc'])
    expect(result({ livedFrom: '1995', livedTo: '1950' })).toEqual(['d', 'bc'])
    expect(result({ livedTo: '1860' })).toEqual(['a', 'c'])
  })

  it('zählt die Felder zum Ereignis als eine Bedingung', () => {
    expect(countFilters({ ...emptyFilter, eventType: 'OCCU', eventText: 'x', eventState: 'missing', place: 'Ulm' })).toBe(2)
    expect(countFilters({ ...emptyFilter, eventText: ' ' })).toBe(0)
  })

  it('bietet jede Art einmal an', () => {
    const labels = filterEvents.map(([, label]) => label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels).toContain('Heirat')
    expect(labels.join()).not.toContain('weitere Angabe')
  })

  it('übergeht unbekannte Werte', () => {
    expect(normalizeFilter({ query: 'x', sex: 'Q', missing: 7, neu: 'y', lastName: 'x'.repeat(201), branch: { personId: 'a', direction: 'up' } }))
      .toEqual({ ...emptyFilter, query: 'x' })
    expect(normalizeFilter(null)).toEqual(emptyFilter)
    const branch = { personId: 'a', direction: 'ancestors' }
    expect(normalizeFilter({ branch })).toEqual({ ...emptyFilter, branch })
  })

  it('filtert 5.000 Personen ohne spürbare Verzögerung', () => {
    const many = Array.from({ length: 5000 }, (_, index): Person => ({
      ...family[index % 4], id: String(index), birthDate: String(1700 + index % 300)
    }))
    const pairs = many.slice(1).map(({ id }, index): Relationship => ({ ...relationships[1], id: `p${id}`, fromPersonId: String(index), toPersonId: id }))
    const started = performance.now()
    findPeople(many, pairs, { ...emptyFilter, livedFrom: '1890', place: 'ulm', eventText: 'schmied', citation: 'none', missing: 'parents' }, records)
    expect(performance.now() - started).toBeLessThan(500)
  })
})

describe('Lebte im Zeitraum', () => {
  const lived = (birthDate: string | undefined, died: string | undefined, year: number, more: Partial<Person> = {}) =>
    livedBetween({ id: 'x', firstName: '', lastName: '', birthDate, death: died === undefined ? undefined : { date: died }, ...more }, [], year, year)

  it('nimmt Geburts- und Todesjahr dazu', () => {
    expect([1849, 1850, 1920, 1921].map((year) => lived('1850', '1920', year))).toEqual(['no', 'yes', 'yes', 'no'])
  })

  it('schließt mit höchstens 110 Jahren aus', () => {
    expect([1960, 1961].map((year) => lived('1850', undefined, year))).toEqual(['perhaps', 'no'])
    expect([1809, 1810].map((year) => lived(undefined, '1920', year))).toEqual(['no', 'perhaps'])
    expect(lived('1800', '1912', 1911)).toBe('yes')
    expect(lived(undefined, undefined, 1900)).toBe('perhaps')
  })

  it('rechnet mit ungenauen Angaben vorsichtig', () => {
    expect([1889, 1890].map((year) => lived('vor 1890', '1920', year))).toEqual(['perhaps', 'yes'])
    expect([1879, 1885, 1890].map((year) => lived('zwischen 1880 und 1890', '1920', year))).toEqual(['no', 'perhaps', 'yes'])
    expect([1870, 1880, 1900].map((year) => lived('1850', 'nach 1880', year))).toEqual(['yes', 'yes', 'perhaps'])
    expect([1896, 1904].map((year) => lived('um 1900', '1950', year))).toEqual(['perhaps', 'perhaps'])
  })

  it('nutzt datierte Ereignisse, aber nicht Bestattung und Nachlass als Lebenszeichen', () => {
    const event = (type: string, date: string) => ({ events: [{ id: 'e', type, date }] })
    expect(lived('1850', undefined, 1885, event('OCCU', 'von 1880 bis 1890'))).toBe('yes')
    expect(lived('1850', undefined, 1885, event('PROB', '1890'))).toBe('perhaps')
    expect(lived('1850', undefined, 1895, event('BURI', '1890'))).toBe('no')
  })

  it('legt sich bei widersprüchlichen und fremden Jahren nicht fest', () => {
    expect(lived('1900', '1850', 1870)).toBe('perhaps')
    expect(lived('44 v. Chr.', undefined, 1900)).toBe('perhaps')
    expect(lived('100 v. A. E.', '50 v. A. E.', 1900)).toBe('perhaps')
  })
})
