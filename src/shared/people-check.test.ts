import { describe, expect, it } from 'vitest'
import { checkPeople, type Hint } from './people-check'
import type { Person, Relationship } from './types'

const person = (id: string, more: Partial<Person> = {}): Person =>
  ({ id, firstName: id, lastName: 'Test', birthDate: '1800', birthPlace: '', private: false, death: {}, ...more }) as Person
const link = (from: string, to: string, more: Partial<Relationship> = {}): Relationship =>
  ({ id: `${from}-${to}`, type: 'parent_child', fromPersonId: from, toPersonId: to, status: 'active', ...more })
const marriage = (date: string): Relationship[] => [link('Anna', 'Bert', { type: 'partner', marriage: { date } })]

/** Ohne die Lücken; sie haben eigene Fälle. */
const check = (people: Person[], relationships: Relationship[] = []): string[] =>
  checkPeople(people, relationships, 2026).filter(({ group }) => group !== 'gaps')
    .map(({ group, personId, text }) => `${group} ${personId}: ${text}`)
const gaps = (people: Person[], relationships: Relationship[] = []): string[] =>
  checkPeople(people, relationships, 2026).filter(({ group }) => group === 'gaps').map(({ text }) => text)

describe('Unmögliche Angaben', () => {
  it('findet Tage, die es nicht gibt, bei jeder Art von Angabe', () => {
    const wrong = '31.02.1850'
    const text = 'Den 31.02.1850 gibt es nicht. Bitte prüfen.'
    expect(check([
      person('Anna', { birthDate: wrong, death: { date: wrong }, events: [{ id: 'e', type: 'BURI', date: wrong }] }), person('Bert')
    ], [link('Anna', 'Bert', { type: 'partner', marriage: { date: wrong }, divorce: { date: wrong } })])).toEqual([
      `impossible Anna: Geburt: ${text}`, `impossible Anna: Tod: ${text}`, `impossible Anna: Ereignis: ${text}`,
      `impossible Anna: Heirat: ${text}`, `impossible Anna: Scheidung: ${text}`
    ])
  })

  it('findet einen Tod vor der Geburt', () => {
    expect(check([person('Anna', { birthDate: '1800', death: { date: '1799' } })]))
      .toEqual(['impossible Anna: Der Tod läge vor der Geburt. Bitte prüfen.'])
    expect(check([person('Anna', { birthDate: '1800', death: { date: '1800' } })])).toEqual([])
  })

  it('findet zu junge Eltern und nennt sie beim Kind', () => {
    const family = (birthDate: string): string[] =>
      check([person('Bert', { birthDate: '1800', sex: 'M' }), person('Kind', { birthDate })], [link('Bert', 'Kind')])
    expect(family('1812')).toEqual([])
    expect(family('1811')).toEqual([
      'impossible Kind: Bert Test: Der Elternteil wäre bei der Geburt erst etwa 11 Jahre alt. Bitte die Geburtsdaten prüfen.'
    ])
  })
})

describe('Unwahrscheinliche Angaben', () => {
  it('findet ein Alter über 110 Jahren', () => {
    const lived = (death: string): string[] => check([person('Anna', { birthDate: '1800', death: { date: death } })])
    expect(lived('1910')).toEqual([])
    expect(lived('1911')).toEqual(['unlikely Anna: Wäre 111 Jahre alt geworden.'])
  })

  it('findet Mütter über 55, aber nicht Väter, Adoptiv- und Pflegemütter', () => {
    const family = (birthDate: string, sex = 'F', type: Relationship['type'] = 'parent_child'): string[] =>
      check([person('Anna', { birthDate: '1800', sex }), person('Kind', { birthDate })], [link('Anna', 'Kind', { type })])
    expect(family('1855')).toEqual([])
    expect(family('1856')).toEqual(['unlikely Kind: Die Mutter (Anna Test) wäre bei der Geburt etwa 56 Jahre alt gewesen.'])
    expect(family('1856', 'M')).toEqual([])
    expect(family('1856', 'F', 'adoptive_parent_child')).toEqual([])
    expect(family('1790', 'F', 'foster_parent_child')).toEqual([])
  })

  it('findet eine Geburt nach dem Tod der Mutter', () => {
    const family = (birthDate: string, sex = 'F'): string[] => check(
      [person('Anna', { birthDate: '1800', death: { date: '1830' }, sex }), person('Kind', { birthDate })], [link('Anna', 'Kind')])
    expect(family('1830')).toEqual([])
    expect(family('1831')).toEqual(['unlikely Kind: Geboren nach dem Tod der Mutter (Anna Test).'])
    expect(family('1831', 'M')).toEqual([])
  })

  it('findet Heiraten außerhalb des Lebens', () => {
    const couple = [person('Anna', { birthDate: '1800', death: { date: '1850' } }), person('Bert', { birthDate: '1700', death: { date: '1900' } })]
    const married = (date: string): string[] => check(couple, marriage(date)).filter((text) => !text.includes('Bert'))
    expect(married('1800')).toEqual([])
    expect(married('1850')).toEqual([])
    expect(married('1799')).toEqual(['unlikely Anna: Die Heirat läge vor der Geburt.'])
    expect(married('1851')).toEqual(['unlikely Anna: Die Heirat läge nach dem Tod.'])
  })

  it('schließt aus „vor“ und fremder Zeitrechnung nichts', () => {
    expect(check([person('Anna', { birthDate: 'vor 1700', death: { date: '1900' } })])).toEqual([])
    expect(check([person('Anna', { birthDate: '1700 D.Z.', death: { date: '1500 V.Z.' } })])).toEqual([])
  })
})

describe('Vielleicht noch lebend', () => {
  const living = (more: Partial<Person>): string[] => check([person('Anna', { death: undefined, ...more })])

  it('findet nicht private Personen ohne Tod, die höchstens 110 Jahre alt wären', () => {
    expect(living({ birthDate: '1916' }))
      .toEqual(['living Anna: Geboren 1916, kein Tod erfasst, nicht als privat gekennzeichnet.'])
    expect(living({ birthDate: '1915' })).toEqual([])
    expect(living({ birthDate: '2026' })).toHaveLength(1)
    expect(living({ birthDate: '2027' })).toEqual([])
    expect(living({ birthDate: '1950', private: true })).toEqual([])
    expect(living({ birthDate: '1950', death: {} })).toEqual([])
  })

  it.each(['vor 1950', '12.3.1950', '1950-03-12', '12 MAR 1950', '1950?', 'zwischen 1940 und 1950'])('liest „%s“', (birthDate) => {
    expect(living({ birthDate })).toHaveLength(1)
  })

  it.each(['BURI', 'CREM'])('hält niemanden für lebend, der bestattet ist (%s)', (type) => {
    expect(living({ birthDate: '1950', events: [{ id: 'e', type }] })).toEqual([])
    expect(living({ birthDate: '1950', events: [{ id: 'e', type: 'OCCU' }] })).toHaveLength(1)
  })

  it.each(['44 v. Chr.', '1980 D.Z.', '19 VSY', '', undefined])('übergeht „%s“', (birthDate) => {
    expect(living({ birthDate }).filter((hint) => hint.startsWith('living'))).toEqual([])
  })
})

describe('Unklar, ob noch lebend', () => {
  const groupsOf = (more: Partial<Person>): string[] =>
    checkPeople([person('Anna', { death: undefined, ...more })], [], 2026).map(({ group }) => group)

  it.each(['', undefined, '12. Mai', 'unbekannt'])('nennt Personen ohne Tod mit der Geburt „%s“', (birthDate) => {
    expect(check([person('Anna', { death: undefined, birthDate })]))
      .toEqual(['unclear Anna: Weder Geburtsjahr noch Tod erfasst, nicht als privat gekennzeichnet.'])
    // Das fehlende Jahr bleibt außerdem eine Lücke.
    expect(groupsOf({ birthDate })).toEqual(['unclear', 'gaps', 'gaps'])
  })

  it.each(['1950', '1800', 'vor 1900', '44 v. Chr.', '19 VSY'])('übergeht die Geburt „%s“', (birthDate) => {
    expect(groupsOf({ birthDate })).not.toContain('unclear')
  })

  it('übergeht Private, Verstorbene und Bestattete', () => {
    const none = { birthDate: '' }
    expect(groupsOf({ ...none, private: true })).not.toContain('unclear')
    expect(groupsOf({ ...none, death: {} })).not.toContain('unclear')
    for (const type of ['BURI', 'CREM']) expect(groupsOf({ ...none, events: [{ id: 'e', type }] })).not.toContain('unclear')
  })

  it('lässt die Kennungen der übrigen Hinweise, wie sie sind', () => {
    const keys = checkPeople([person('Anna', { death: undefined, birthDate: '1950' })], [], 2026).map(({ key }) => key)
    expect(keys).toEqual(['living:Anna:3d8105d2', 'alone:Anna:741638a5'])
  })
})

describe('Jahre vor Christus', () => {
  it.each(['v. Chr.', 'v.Chr.', 'vor Christus', 'v. u. Z.', 'BC', 'B.C.', 'BCE'])('zählt bei „%s“ rückwärts', (era) => {
    const mother = person('Tuja', { sex: 'F', birthDate: `1330 ${era}`, death: { date: `1250 ${era}` } })
    const child = person('Ramses', { birthDate: `1303 ${era}`, death: { date: `1213 ${era}` } })
    const wife = person('Nefertari', { birthDate: `1300 ${era}`, death: { date: `1255 ${era}` } })
    const links: Relationship[] = [link('Tuja', 'Ramses'),
      { ...link('Ramses', 'Nefertari'), type: 'partner', marriage: { date: `1280 ${era}` } }]
    expect(checkPeople([mother, child, wife], links, 2026)).toEqual([])
    const wrong = checkPeople([person('Falsch', { birthDate: `1213 ${era}`, death: { date: `1303 ${era}` } })], [], 2026)
    expect(wrong[0].text).toContain('Der Tod läge vor der Geburt')
  })
})

describe('Lücken', () => {
  it('nennt Personen ohne Beziehung und ohne Geburtsjahr', () => {
    expect(gaps([person('Anna', { birthDate: '' })])).toEqual(['Ohne Beziehung zu anderen Personen.', 'Ohne Geburtsjahr.'])
    expect(gaps([person('Anna'), person('Bert')], [link('Anna', 'Bert')])).toEqual([])
  })

  it('kennt auch Beziehungen zu ausgeblendeten Personen', () => {
    const hints = checkPeople([person('Anna')], [], 2026, [link('Anna', 'Privat')])
    expect(hints).toEqual([])
  })

  it.each(['44 v. Chr.', '19 VSY', '1980 D.Z.', 'um 1900', '312'])('hält „%s“ für ein Jahr', (birthDate) => {
    expect(gaps([person('Anna', { birthDate }), person('Bert')], [link('Anna', 'Bert')])).toEqual([])
  })

  it.each(['12. Mai', 'unbekannt'])('vermisst bei „%s“ das Jahr', (birthDate) => {
    expect(gaps([person('Anna', { birthDate }), person('Bert')], [link('Anna', 'Bert')])).toEqual(['Ohne Geburtsjahr.'])
  })
})

describe('Kennung eines Hinweises', () => {
  const keys = (mother: Partial<Person>, child: Partial<Person>): string[] => checkPeople(
    [person('mutter-id', { firstName: 'Geheimname', birthDate: '1800', sex: 'F', ...mother }), person('kind-id', { birthDate: '1870', ...child })],
    [link('mutter-id', 'kind-id')], 2026).map(({ key }: Hint) => key)

  it('ändert sich mit den beteiligten Daten, sonst nicht', () => {
    const [key, ...others] = keys({}, {})
    expect(others).toEqual([])
    expect(keys({ notes: 'neu', firstName: 'Anders' }, { notes: 'neu', birthPlace: 'Ulm' })).toEqual([key])
    expect(keys({ birthDate: '1801' }, {})).not.toEqual([key])
    expect(keys({}, { birthDate: '1871' })).not.toEqual([key])
  })

  it('enthält weder Namen noch Daten', () => {
    expect(keys({}, {})[0]).toContain('kind-id')
    expect(keys({}, {})[0]).not.toMatch(/Geheimname|1800|1870/)
  })

  it('ist für jeden Hinweis eine andere', () => {
    const wrong = '31.02.1850'
    const all = checkPeople([person('Anna', {
      birthDate: wrong, death: { date: wrong }, events: ['a', 'b'].map((id) => ({ id, type: 'OCCU', date: wrong }))
    })], [], 2026).map(({ key }) => key)
    expect(all).toHaveLength(5)
    expect(new Set(all).size).toBe(5)
  })
})

it('prüft 5.000 Personen schnell und überspringt fehlende', () => {
  const people = Array.from({ length: 5000 }, (_, index) => person(`p${index}`, { birthDate: String(1500 + index % 500), sex: 'F' }))
  const links = people.slice(1).map(({ id }, index) => link(`p${index}`, id))
  const started = performance.now()
  expect(checkPeople(people, [...links, link('fehlt', 'p1'), ...marriage('1800')], 2026).length).toBeGreaterThan(0)
  expect(performance.now() - started).toBeLessThan(1000)
})
