import { describe, expect, it } from 'vitest'
import { localGedcomFiles, readLocalGedcom } from '../local-gedcom'
import { inspectGedcom, inspectReferences, parsePeople, parseRelationships } from './gedcom'
import { toGedcomDate } from './gedcom-date'
import { buildGedcom } from './gedcom-export'
import type { GedcomExportVersion, LifeEvent, Person, Relationship } from './types'

const versions: GedcomExportVersion[] = ['7.0', '5.5.1']

function relation(
  fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'
): Relationship {
  return { id: `${type}${fromPersonId}${toPersonId}`, type, fromPersonId, toPersonId, status: 'unknown' }
}

/** Beziehungen samt Ereignissen vergleichen, unabhängig von Kennungen und Reihenfolge der Partner. */
function normalized(people: Person[], relationships: Relationship[]): string[] {
  const index = new Map(people.map((person, position) => [person.id, position]))
  const event = (value: LifeEvent | undefined): string => JSON.stringify(value && [
    value.date && (toGedcomDate(value.date, '7.0') ?? value.date), value.place
  ])
  return [...new Set(relationships.map(({ type, fromPersonId, toPersonId, marriage, divorce }) => {
    const ends = [index.get(fromPersonId)!, index.get(toPersonId)!]
    if (type === 'partner') ends.sort((left, right) => left - right)
    return [type, ...ends, event(marriage), event(divorce)].join(':')
  }))].sort()
}

const people: Person[] = [
  { id: 'v', firstName: 'Max', lastName: 'Muster', sex: 'M', birthDate: 'um 1900', birthPlace: '@Hof, Köln', death: { date: '3.5.1970', place: 'Bonn' } },
  { id: 'm', firstName: 'Eva', lastName: '', sex: 'F', birthPlace: 'Ulm', death: {} },
  { id: 'k', firstName: '', lastName: 'Muster/Test', birthDate: 'kurz nach dem Krieg' },
  { id: 'a', firstName: 'Ada', lastName: 'Adoptiv', sex: 'F', private: true },
  { id: 'p', firstName: 'Paul', lastName: 'Pflege', sex: 'M' }
]
const relationships = [
  { ...relation('m', 'v', 'partner'), marriage: { date: 'im Frühling', place: 'Ulm' }, divorce: {} },
  relation('v', 'k'), relation('m', 'k'),
  relation('a', 'k', 'adoptive_parent_child'), relation('p', 'k', 'foster_parent_child')
]

describe('GEDCOM-Export', () => {
  it.each(versions)('stellt Personen und Beziehungen nach erneutem Import wieder her (%s)', (version) => {
    const result = buildGedcom(people, relationships, { version, privatePeople: 'include' })
    expect(inspectGedcom(result.text)).toMatchObject({
      version, people: 5, families: result.families, unsupportedTags: []
    })
    expect(inspectReferences(result.text)).toEqual([])
    const imported = parsePeople(result.text)
    expect(imported.map(({ id: _id, ...person }) => person)).toEqual([
      {
        firstName: 'Max', lastName: 'Muster', sex: 'M', birthDate: 'ABT 1900', birthPlace: '@Hof, Köln',
        death: { date: '3 MAY 1970', place: 'Bonn' }
      },
      { firstName: 'Eva', lastName: '', sex: 'F', birthPlace: 'Ulm', death: {} },
      { firstName: '', lastName: 'Muster/Test', birthDate: 'kurz nach dem Krieg' },
      { firstName: 'Ada', lastName: 'Adoptiv', sex: 'F', private: true },
      { firstName: 'Paul', lastName: 'Pflege', sex: 'M' }
    ])
    expect(normalized(imported, parseRelationships(result.text))).toEqual(normalized(people, relationships))
  })

  it('ordnet HUSB und WIFE nach Geschlecht zu', () => {
    const { text } = buildGedcom(people, relationships, { version: '7.0', privatePeople: 'include' })
    expect(text).toContain('1 HUSB @I1@\r\n1 WIFE @I2@')
    expect(text).toContain('0 @F2@ FAM\r\n1 WIFE @I4@')
  })

  it('lässt private Personen samt ihren Beziehungen weg', () => {
    const result = buildGedcom(people, relationships, { version: '7.0', privatePeople: 'exclude' })
    expect(result).toMatchObject({ people: 4, protectedPeople: 1 })
    expect(result.text).not.toContain('Ada')
    expect(result.text).not.toContain('ADOPTED')
    expect(inspectReferences(result.text)).toEqual([])
  })

  it('ersetzt private Personen ohne Angaben preiszugeben', () => {
    const secret: Person[] = [
      { id: 's', firstName: 'Geheim', lastName: 'Name', sex: 'F', birthDate: '1980', birthPlace: 'Ort', death: { date: '1990', place: 'Ort' }, private: true },
      { id: 'k', firstName: 'Kind', lastName: 'Offen' },
      { id: 'g', firstName: 'Gatte', lastName: 'Offen' }
    ]
    const links = [relation('s', 'k'), {
      ...relation('s', 'g', 'partner'), marriage: { date: '1985', place: 'Ort' }, divorce: { date: '1988' }
    }]
    const result = buildGedcom(secret, links, { version: '5.5.1', privatePeople: 'replace' })
    expect(result).toMatchObject({ people: 3, families: 2, protectedPeople: 1 })
    expect(result.text).toContain('1 NAME Privat')
    expect(result.text).not.toMatch(/Geheim|Name\/|SEX|19\d\d|Ort|DEAT|MARR|DIV/)
  })

  it('teilt mehr als zwei Elternteile auf mehrere Familien auf', () => {
    const many = ['a', 'b', 'c', 'k'].map((id) => ({ id, firstName: id, lastName: 'Test' }))
    const links = [relation('a', 'k'), relation('b', 'k'), relation('c', 'k'), relation('c', 'a', 'partner')]
    const { text } = buildGedcom(many, links, { version: '7.0', privatePeople: 'exclude' })
    expect(normalized(parsePeople(text), parseRelationships(text))).toEqual(normalized(many, links))
  })

  it('bestätigt Ereignisse ohne Angaben mit "Y"', () => {
    const { text } = buildGedcom(people, relationships, { version: '7.0', privatePeople: 'include' })
    expect(text).toContain('1 DEAT Y\r\n')
    expect(text).toContain('1 DIV Y\r\n')
    expect(text).toContain('1 DEAT\r\n2 DATE 3 MAY 1970')
  })

  it('lässt keine zusätzlichen GEDCOM-Zeilen durch Eingaben zu', () => {
    const { text } = buildGedcom(
      [{ id: 'x', firstName: 'Anna\n0 @X@ INDI', lastName: 'Test', birthDate: 'a\r\n1 NOTE b' }], [],
      { version: '7.0', privatePeople: 'exclude' }
    )
    expect(inspectGedcom(text).people).toBe(1)
    expect(text).not.toMatch(/^1 NOTE/m)
  })

  for (const fileName of localGedcomFiles) {
    for (const version of versions) {
      it(`erhält ${fileName} im Rundlauf über ${version}`, () => {
        const source = readLocalGedcom(fileName).toString('utf8')
        const before = parsePeople(source)
        const links = parseRelationships(source)
        const { text } = buildGedcom(before, links, { version, privatePeople: 'include' })
        const after = parsePeople(text)
        expect(after.filter((person) => person.death)).toHaveLength(85)
        const comparable = ({ id: _id, birthDate, death, names, events, ...person }: Person) => ({
          ...person,
          names: names?.map(({ id: _nameId, ...name }) => ({
            ...name, firstName: name.firstName.trim(), lastName: name.lastName.trim()
          })),
          events: events?.map(({ id: _eventId, ...event }) => ({
            ...event, date: event.date && (toGedcomDate(event.date, version) ?? event.date)
          })),
          firstName: person.firstName.trim(), lastName: person.lastName.trim(),
          birthDate: birthDate && (toGedcomDate(birthDate, version) ?? birthDate),
          death: death && { ...death, date: death.date && (toGedcomDate(death.date, version) ?? death.date) }
        })
        expect(after.map(comparable)).toEqual(before.map(comparable))
        expect(normalized(after, parseRelationships(text))).toEqual(normalized(before, links))
      })
    }
  }
})

describe('GEDCOM-Datum', () => {
  it.each([
    ['12 JAN 1900', '12 JAN 1900'], ['1900', '1900'], ['1815-12-10', '10 DEC 1815'],
    ['10.12.1815', '10 DEC 1815'], ['3. 5. 1920', '3 MAY 1920'], ['05.1920', 'MAY 1920'],
    ['ca. 1900', 'ABT 1900'], ['vor 1.2.1900', 'BEF 1 FEB 1900'], ['nach 1900', 'AFT 1900'],
    ['zwischen 1900 und 1910', 'BET 1900 AND 1910'], ['BET JAN 1900 AND 1901', 'BET JAN 1900 AND 1901'],
    ['FROM 1900 TO 1910', 'FROM 1900 TO 1910'], ['FROM 1900', 'FROM 1900'], ['TO 1910', 'TO 1910'], ['44 B.C.', '44 BCE'], ['@#DJULIAN@ 1 MAR 1700', 'JULIAN 1 MAR 1700']
  ])('übersetzt %s', (input, expected) => {
    expect(toGedcomDate(input, '7.0')).toBe(expected)
  })

  it.each(['Sommer 1900', '45.1.1900', '12 XYZ 1900', 'zwischen 1900 und Ostern', 'FROM Ostern', 'FROM 1900 TO Ostern', 'TO Ostern', '1900-13-01', 'um Ostern', 'unbekannt'])(
    'gibt %s nicht als Datum aus', (input) => {
      expect(toGedcomDate(input, '7.0')).toBeNull()
    }
  )

  it('verwendet in 5.5.1 die dortige Kalenderschreibweise', () => {
    expect(toGedcomDate('JULIAN 1 MAR 1700', '5.5.1')).toBe('@#DJULIAN@ 1 MAR 1700')
    expect(toGedcomDate('44 BCE', '5.5.1')).toBe('44 B.C.')
  })

  it.each([
    ['5 TSH 5600', '@#DHEBREW@', 'HEBREW'], ['ADS 5784', '@#DHEBREW@', 'HEBREW'], ['5600', '@#DHEBREW@', 'HEBREW'],
    ['13 VEND 4', '@#DFRENCH R@', 'FRENCH_R'], ['6 COMP 3', '@#DFRENCH R@', 'FRENCH_R'], ['12', '@#DFRENCH R@', 'FRENCH_R']
  ])('gibt %s im Kalender %s in beiden Versionen aus', (date, old, current) => {
    for (const calendar of [old, current]) {
      expect(toGedcomDate(`${calendar} ${date}`, '5.5.1')).toBe(`${old} ${date}`)
      expect(toGedcomDate(`${calendar} ${date}`, '7.0')).toBe(`${current} ${date}`)
    }
    expect(toGedcomDate(`um ${current} ${date}`, '5.5.1')).toBe(`ABT ${old} ${date}`)
    expect(toGedcomDate(`BET ${old} ${date} AND 1900`, '7.0')).toBe(`BET ${current} ${date} AND 1900`)
  })

  it.each(['HEBREW 5 JAN 5600', 'HEBREW 31 TSH 5600', 'HEBREW 5 TSH 5600 BCE', 'FRENCH_R 7 COMP 3', 'FRENCH_R 5 TSH 4',
    'FRENCH_R 5 VEND 1795', '5 TSH 5600', 'JULIAN 5 TSH 5600'])('gibt %s nicht als Datum aus', (input) => {
    expect(toGedcomDate(input, '7.0')).toBeNull()
  })
})
