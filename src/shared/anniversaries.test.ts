import { describe, expect, it } from 'vitest'
import { anniversaryKinds, findAnniversaries, type AnniversaryOptions } from './anniversaries'
import type { FurtherEvent, Person, Relationship } from './types'

const person = (firstName: string, birthDate?: string, more: Partial<Person> = {}): Person =>
  ({ id: firstName, firstName, lastName: 'Probe', birthDate, ...more })
const event = (type: string, date: string, more: Partial<FurtherEvent> = {}): FurtherEvent => ({ id: `${type}-1`, type, date, ...more })
const couple = (date: string, more: Partial<Relationship> = {}): Relationship =>
  ({ id: 'paar', type: 'partner', fromPersonId: 'Eva', toPersonId: 'Paul', status: 'unknown', marriage: { date }, ...more })

const find = (people: Person[], relationships: Relationship[] = [], options: Partial<AnniversaryOptions> = {}) =>
  findAnniversaries(people, relationships, { today: '2027-03-10', kinds: anniversaryKinds, days: 365, ...options })
const texts = (...given: Parameters<typeof find>): string[] => find(...given).map(({ text }) => text)
const kinds = (...given: Parameters<typeof find>): string[] => find(...given).map(({ art }) => art)

describe('Geburtstage', () => {
  it('nennen Tag, Abstand und Alter', () => {
    expect(find([person('Anna', '12.3.1987')])).toEqual([{
      key: 'geburt:Anna', art: 'geburtstag', datum: '2027-03-12', inTagen: 2, jahre: 40, rund: true,
      personen: [{ id: 'Anna', name: 'Anna Probe' }], text: 'Anna Probe wird 40'
    }])
  })

  it('beginnen heute und reichen bis zum letzten Tag', () => {
    expect(find([person('Anna', '10.3.1997')], [], { days: 0 })[0]).toMatchObject({ inTagen: 0, jahre: 30 })
    expect(find([person('Anna', '11.3.1997')], [], { days: 0 })).toEqual([])
    expect(find([person('Anna', '11.3.1997')], [], { days: 1 })).toHaveLength(1)
    expect(find([person('Anna', '9.3.1997')], [], { days: 364 })).toEqual([])
    expect(find([person('Anna', '9.3.1997')], [], { days: 366 })[0]).toMatchObject({ datum: '2028-03-09', inTagen: 365 })
  })

  it('reichen über den Jahreswechsel', () => {
    expect(find([person('Anna', '2.1.2000')], [], { today: '2027-12-30', days: 5 })[0])
      .toMatchObject({ datum: '2028-01-02', inTagen: 3, jahre: 28 })
  })

  it('fallen vom 29. Februar auf den 28., wenn es den Schalttag nicht gibt', () => {
    const born = [person('Anna', '29.2.2000')]
    expect(find(born, [], { today: '2027-02-01', days: 60 })[0].datum).toBe('2027-02-28')
    expect(find(born, [], { today: '2028-02-01', days: 60 })[0].datum).toBe('2028-02-29')
    expect(find(born, [], { today: '2027-02-28', days: 0 })).toHaveLength(1)
  })

  it('beginnen mit dem ersten Jahr', () => {
    expect(find([person('Anna', '12.3.2027')], [], { days: 10 })).toEqual([])
    expect(find([person('Anna', '12.3.2026')], [], { days: 10 })[0].jahre).toBe(1)
    expect(find([person('Anna', '12.3.2030')])).toEqual([])
    expect(find([person('Anna', '10.3.2027')], [], { days: 366 })[0]).toMatchObject({ datum: '2028-03-10', inTagen: 366, jahre: 1 })
  })

  it.each<[string, Person, string[]]>([
    ['Tod ohne Datum', person('Karl', '12.3.1950', { death: {} }), ['gedenktag']],
    ['Tod mit Datum', person('Karl', '12.3.1950', { death: { date: '1.4.2001' } }), ['gedenktag', 'todestag']],
    ['Bestattung', person('Karl', '12.3.1950', { events: [event('BURI', '')] }), ['gedenktag']],
    ['Einäscherung', person('Karl', '12.3.1950', { events: [event('CREM', '')] }), ['gedenktag']],
    ['mehr als 110 Jahre', person('Karl', '12.3.1916'), ['gedenktag']],
    ['110 Jahre', person('Karl', '12.3.1917'), ['geburtstag']],
    ['ungenauer Tag', person('Karl', 'um 1950'), []],
    ['nichts bekannt', person('Karl'), []]
  ])('trennen Lebende und Verstorbene: %s', (_name, one, expected) => expect(kinds([one])).toEqual(expected))
})

describe('Hochzeitstage', () => {
  const [eva, paul] = [person('Eva', '1.1.1960'), person('Paul', '1.1.1960')]
  const only = { kinds: ['hochzeitstag', 'gedenktag'] as const, days: 15 }
  const of = (people: Person[], relationship: Relationship): string[] =>
    find(people, [relationship], only).map(({ art, text }) => `${art}: ${text}`)

  it('gelten Paaren, bei denen niemand verstorben ist', () => {
    expect(of([eva, paul], couple('20.3.2015'))).toEqual(['hochzeitstag: 12. Hochzeitstag von Eva und Paul Probe'])
    expect(of([person('Eva'), paul], couple('20.3.2015'))).toEqual(['hochzeitstag: 12. Hochzeitstag von Eva und Paul Probe'])
  })

  it('sind Gedenktage, wenn jemand verstorben ist oder die Heirat lange zurückliegt', () => {
    const late = 'gedenktag: 12. Hochzeitstag von Eva und Paul Probe'
    expect(of([eva, { ...paul, death: {} }], couple('20.3.2015'))).toEqual([late])
    expect(of([person('Eva'), person('Paul')], couple('20.3.1947'))[0]).toContain('hochzeitstag: 80.')
    expect(of([person('Eva'), person('Paul')], couple('20.3.1946'))[0]).toContain('gedenktag: 81.')
  })

  it.each<[string, Partial<Relationship>]>([
    ['beendet', { status: 'ended' }], ['Scheidung ohne Datum', { divorce: {} }], ['Annullierung', { events: [event('ANUL', '')] }]
  ])('entfallen ganz: %s', (_name, more) => {
    expect(of([eva, paul], couple('20.3.2015', more))).toEqual([])
    expect(of([eva, { ...paul, death: {} }], couple('20.3.2015', more))).toEqual([])
  })

  it('entfallen, wenn ein Partner fehlt', () => expect(of([eva], couple('20.3.2015'))).toEqual([]))

  it.each([[2002, 'Silberne'], [1977, 'Goldene'], [1967, 'Diamantene'], [1962, 'Eiserne']])('%i: %s Hochzeit', (year, name) => {
    expect(of([person('Eva'), person('Paul')], couple(`20.3.${year}`)))
      .toEqual([`hochzeitstag: ${name} Hochzeit von Eva und Paul Probe`])
  })

  it('nennen verschiedene Nachnamen und fehlende Vornamen ganz', () => {
    expect(of([{ ...eva, lastName: 'Muster' }, paul], couple('20.3.2015'))[0]).toContain('von Eva Muster und Paul Probe')
    expect(of([{ ...eva, firstName: '' }, paul], couple('20.3.2015'))[0]).toContain('von Probe und Paul Probe')
  })
})

describe('Weitere Tage', () => {
  it('sind nur bekannte Anlässe und verraten keinen Inhalt', () => {
    const secret = { value: 'GEHEIM', description: 'GEHEIM', notes: 'GEHEIM', place: 'GEHEIM' }
    const lena = person('Eva', undefined, {
      notes: 'GEHEIM', birthPlace: 'GEHEIM',
      events: ['BAPM', 'OCCU', 'WILL', 'BURI', 'EIGENES'].map((type) => event(type, '20.3.2017', secret))
    })
    const found = find([lena, person('Paul')], [couple('', { notes: 'GEHEIM', events: [event('ENGA', '21.3.2026', secret)] })])
    expect(found.map(({ text }) => text)).toEqual(['Taufe von Eva Probe vor 10 Jahren', 'Verlobung von Eva und Paul Probe vor 1 Jahr'])
    expect(found[0].key).toBe('ereignis:BAPM-1')
    expect(JSON.stringify(found)).not.toContain('GEHEIM')
  })

  it('kennen nach einer Trennung keine Verlobung mehr', () => {
    expect(find([person('Eva'), person('Paul')], [couple('', { divorce: {}, events: [event('ENGA', '21.3.2026')] })])).toEqual([])
  })
})

describe('Auswahl', () => {
  it('liefert nur die gewünschten Arten', () => {
    const karl = person('Karl', '12.3.1950', { death: { date: '15.3.2017' } })
    expect(kinds([karl], [], { kinds: ['todestag'] })).toEqual(['todestag'])
    expect(kinds([karl], [], { kinds: [] })).toEqual([])
  })

  it('kennt runde Jahre', () => {
    const round = (year: number, more: Partial<Person> = {}): boolean =>
      find([person('Karl', `12.3.${year}`, more)], [], { roundOnly: true }).length > 0
    expect([18, 25, 30, 75].map((age) => round(2027 - age))).toEqual([true, true, true, true])
    expect([17, 35, 65].map((age) => round(2027 - age))).toEqual([false, false, false])
    expect(find([person('Karl', undefined, { death: { date: '12.3.2009' } })], [], { roundOnly: true })).toEqual([])
  })

  it('verschweigt auf Wunsch Alter und Jahr', () => {
    const people = [person('Anna', '12.3.1987', { events: [event('CONF', '13.3.2001')] }), person('Karl', '14.3.1900', { death: { date: '15.3.2017' } }),
      person('Eva'), person('Paul')]
    const found = find(people, [couple('20.3.1977')], { hideAge: true })
    expect(found.map(({ text }) => text)).toEqual(['Geburtstag von Anna Probe', 'Konfirmation von Anna Probe', 'Geburtstag von Karl Probe',
      'Todestag von Karl Probe', 'Hochzeitstag von Eva und Paul Probe'])
    for (const entry of found) {
      expect(entry).not.toHaveProperty('jahre')
      expect(entry).not.toHaveProperty('rund')
    }
  })

  it('nennt das Gedenken beim Namen', () => {
    expect(texts([person('Karl', '12.3.1927', { death: { date: '15.3.2017' } })]))
      .toEqual(['100. Geburtstag von Karl Probe', '10. Todestag von Karl Probe'])
  })

  it('ordnet nach Tag, Art und Text', () => {
    const people = [person('Zoe', '12.3.1990'), person('Ärne', '12.3.1990'), person('Bert', '11.3.1990'),
      person('Alt', undefined, { death: { date: '12.3.2000' } })]
    expect(texts(people)).toEqual(['Bert Probe wird 37', 'Ärne Probe wird 37', 'Zoe Probe wird 37', '27. Todestag von Alt Probe'])
  })
})
