import { describe, expect, it } from 'vitest'
import { parsePeople, parseRelationships } from './gedcom'
import { buildGedcom } from './gedcom-export'
import type { GedcomExportVersion, Person, Relationship } from './types'

const versions: GedcomExportVersion[] = ['7.0', '5.5.1']

describe('Notizen und Beschreibungen einlesen', () => {
  it.each([['SNOTE', '1 SNOTE @N1@'], ['NOTE', '1 NOTE @N1@']])(
    'fasst eigene, gemeinsame (%s) und an Ereignissen stehende Notizen zusammen', (tag, reference) => {
      const text = [
        '0 HEAD', '0 @I1@ INDI', '1 NAME Anna /Test/', '2 NOTE Rufname Anni',
        '1 NOTE Erste Zeile', '2 CONT', '2 CONT dritte Zei', '2 CONC le', reference, reference, '1 NOTE @FEHLT@',
        '1 BIRT', '2 NOTE laut Kirchenbuch',
        '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 NOTE Zur Ehe', '1 MARR', '2 TYPE kirchlich', '2 NOTE Trauzeuge',
        '0 @I2@ INDI', '1 NAME Bert /Test/', `0 @N1@ ${tag} Gemein`, '1 CONC sam', '0 TRLR'
      ].join('\n')
      expect(parsePeople(text)[0].notes)
        .toBe('Erste Zeile\n\ndritte Zeile\n\nGemeinsam\n\nName: Rufname Anni\n\nGeburt: laut Kirchenbuch')
      expect(parsePeople(text)[1].notes).toBeUndefined()
      expect(parseRelationships(text)[0]).toMatchObject({
        notes: 'Zur Ehe\n\nHeirat: Trauzeuge', marriage: { description: 'kirchlich' }
      })
    }
  )

  it('bewahrt Notizen einer Familie mit nur einem Elternteil und liest die Todesursache', () => {
    const [anna] = parsePeople([
      '0 HEAD', '0 @I1@ INDI', '1 NAME Anna /Test/', '1 DEAT', '2 TYPE Tod von Anna Test', '2 CAUS Fieber',
      '1 NOTE Eigene', '0 @F1@ FAM', '1 HUSB @VOID@', '1 WIFE @I1@', '1 NOTE Zur Familie', '0 TRLR'
    ].join('\n'))
    expect(anna).toMatchObject({ death: { description: 'Fieber' }, notes: 'Eigene\n\nFamilie: Zur Familie' })
  })

  it('lässt nur automatisch erzeugte Titel weg', () => {
    const read = (type: string): Person => parsePeople(
      `0 HEAD\n0 @I1@ INDI\n1 NAME Anna /Test/\n1 BIRT\n2 TYPE ${type}\n1 DEAT\n2 TYPE ${type}\n0 TRLR`
    )[0]
    expect(read('Tod von Anna Test').death).toEqual({})
    expect(read('Geburt von Anna Test').birthDescription).toBeUndefined()
    for (const text of ['Tod von Anna Test (Datum unsicher)', 'Tod von Anna', 'Herzversagen']) {
      expect(read(text)).toMatchObject({ birthDescription: text, death: { description: text } })
    }
  })
})

describe('Notizen und Beschreibungen exportieren', () => {
  const long = `${'Wörter mit  zwei Leerzeichen und a@b.de '.repeat(20)}Ende 😀`
  const people: Person[] = [
    {
      id: 'a', firstName: 'Anna', lastName: 'Test', birthDescription: 'nur geschätzt',
      death: { description: 'Herzversagen' }, notes: `@Anfang\n\n0 @X@ INDI\n${long}\n${'x'.repeat(700)}\n${'😀'.repeat(300)}`
    },
    { id: 'b', firstName: 'Bert', lastName: 'Test', private: true, notes: 'GEHEIM' }
  ]
  const relationships: Relationship[] = [{
    id: 'r', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'unknown',
    marriage: { date: '1950', description: 'kirchlich' }, divorce: { description: 'GEHEIM' }, notes: 'GEHEIM\nzwei'
  }]

  it.each(versions)('stellt sie nach erneutem Import wieder her (%s)', (version) => {
    const { text } = buildGedcom(people, relationships, { version, privatePeople: 'include' })
    const [anna, bert] = parsePeople(text)
    expect(anna).toMatchObject({
      birthDescription: 'nur geschätzt', death: { description: 'Herzversagen' }, notes: people[0].notes
    })
    expect(bert.notes).toBe('GEHEIM')
    expect(parseRelationships(text)[0]).toMatchObject({
      marriage: { description: 'kirchlich' }, divorce: { description: 'GEHEIM' }, notes: 'GEHEIM\nzwei'
    })
    if (version === '7.0') expect(text).not.toContain(' CONC ')
    else expect(Math.max(...text.split('\r\n').map((line) => line.length))).toBeLessThanOrEqual(255)
  })

  it.each(versions)('gibt Notizen privater Personen nicht preis (%s)', (version) => {
    for (const privatePeople of ['exclude', 'replace'] as const) {
      expect(buildGedcom(people, relationships, { version, privatePeople }).text).not.toContain('GEHEIM')
    }
  })
})
