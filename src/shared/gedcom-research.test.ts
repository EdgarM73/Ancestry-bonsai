import { describe, expect, it } from 'vitest'
import { parseGedcom } from './gedcom'
import type { GedcomRecord } from './gedcom'
import {
  collectResearch, coordinatesOf, participantOf, repositoryKey, repositoryOf, type ResearchFile
} from './gedcom-research'

const first = (text: string): GedcomRecord => parseGedcom(`0 HEAD\n0 @X@ TEST\n${text}\n0 TRLR`)[1].children[0]
const file = (body: string, importId = 'eins'): ResearchFile => ({
  importId, text: `0 HEAD\n1 GEDC\n2 VERS 7.0\n${body}\n0 TRLR`,
  mapping: [...body.matchAll(/^0 @(I\d+)@ INDI/gm)].map(([, id]) => ({ sourceId: `@${id}@`, personId: `${importId}-${id}` }))
})
/** Die Zeilen zu den Nummern, damit die Tests lesbar bleiben. */
const linesOf = (entry: ResearchFile, taken: Set<number> | undefined): string[] => {
  const lines = entry.text.split('\n')
  return [...taken ?? []].sort((left, right) => left - right).map((line) => lines[line - 1])
}

describe('Beteiligte', () => {
  it.each([
    ['2 ROLE GODP', { role: 'godparent' }],
    ['2 ROLE CLERGY', { role: 'clergy' }],
    ['2 ROLE NGHBR', { role: 'neighbor' }],
    ['2 ROLE WITN', { role: 'witness' }],
    ['2 ROLE WITN\n3 PHRASE Trauzeuge', { role: 'best_man' }],
    ['2 ROLE WITN\n3 PHRASE Trauzeugin', { role: 'best_man', roleText: 'Trauzeugin' }],
    ['2 ROLE WITN\n3 PHRASE Nachbar', { role: 'witness', roleText: 'Nachbar' }],
    ['2 ROLE OTHER\n3 PHRASE Hebamme', { role: 'other', roleText: 'Hebamme' }],
    ['2 ROLE OTHER\n3 PHRASE Meldende Person', { role: 'informant' }],
    ['2 ROLE MOTH', { role: 'other', roleText: 'Mutter' }],
    ['2 RELA Pate', { role: 'other', roleText: 'Pate' }],
    ['2 ROLE OTHER', { role: 'other' }]
  ])('ordnet „%s“ zu', (role, expected) => {
    expect(participantOf(first(`1 ASSO @I1@\n${role}`))).toEqual({ pointer: '@I1@', ...expected })
  })

  it('übernimmt Namen ohne Eintrag samt Notiz, aber keine leeren Zeilen', () => {
    expect(participantOf(first('1 ASSO @VOID@\n2 PHRASE Berta\n2 ROLE GODP\n2 NOTE Aus Ulm')))
      .toEqual({ name: 'Berta', role: 'godparent', notes: 'Aus Ulm' })
    expect(participantOf(first('1 ASSO @VOID@\n2 ROLE GODP'))).toBeUndefined()
  })
})

describe('Archive und Koordinaten', () => {
  it('lesen Anschrift, Adresse im Netz und Notiz', () => {
    expect(repositoryOf(first('1 REPO\n2 NAME Archiv\n2 ADDR Weg 1\n3 CONT Ulm\n2 WWW https://x.example\n2 NOTE Zu')))
      .toEqual({ name: 'Archiv', address: 'Weg 1\nUlm', url: 'https://x.example', notes: 'Zu' })
    expect(repositoryOf(first('1 REPO\n2 NAME A\n2 ADDR\n3 ADR1 Weg 1\n3 POST 89073\n3 CITY Ulm'))?.address).toBe('Weg 1\n89073\nUlm')
    expect(repositoryOf(first('1 REPO\n2 ADDR Weg 1'))).toBeUndefined()
    expect(repositoryKey({ name: ' stadtarchiv  Ulm', address: 'Weg\n1' })).toBe(repositoryKey({ name: 'Stadtarchiv Ulm', address: 'Weg 1' }))
  })

  it.each([
    ['N48.4011', 'E9.9876', { latitude: 48.4011, longitude: 9.9876 }],
    ['S33.9', 'W18.4', { latitude: -33.9, longitude: -18.4 }],
    ['48.4', '-9.9', { latitude: 48.4, longitude: -9.9 }],
    ['N0', 'W0', { latitude: 0, longitude: 0 }],
    ['N48.12345678', 'E9', { latitude: 48.123457, longitude: 9 }],
    ['N91', 'E9', undefined], ['E48', 'N9', undefined], ['48°24′', 'E9', undefined], ['', 'E9', undefined]
  ])('liest %s %s', (latitude, longitude, expected) => {
    const found = coordinatesOf(first(`1 PLAC Ulm\n2 MAP\n3 LATI ${latitude}\n3 LONG ${longitude}`))
    expect(found).toEqual(expected)
    if (found) expect(Object.values(found).some((value) => Object.is(value, -0))).toBe(false)
  })

  it('lassen ungewöhnlich aufgebaute Koordinaten aufbewahrt', () => {
    expect(coordinatesOf(first('1 PLAC Ulm\n2 MAP\n3 LATI N48\n3 LONG E9\n3 _GENAU ja'))).toBeUndefined()
    expect(coordinatesOf(first('1 PLAC Ulm\n2 MAP\n3 LATI N48\n3 LONG E9\n2 MAP\n3 LATI N1\n3 LONG E1'))).toBeUndefined()
  })
})

describe('Übernommene Zeilen', () => {
  it('nennen Zeugen am Ereignis, nicht an der Person', () => {
    const own = file(`0 @I1@ INDI
1 BAPM
2 ASSO @I2@
3 ROLE GODP
2 ASSO @I9@
3 ROLE GODP
2 ASSO @VOID@
3 ROLE GODP
1 ASSO @I2@
2 ROLE FRIEND
0 @I2@ INDI`)
    expect(linesOf(own, collectResearch([own])[0].taken)).toEqual(['2 ASSO @I2@'])
    expect(collectResearch([own])[0].participants).toMatchObject([
      { fact: 'event', eventId: '@I1@:BAPM:1', personId: 'eins-I1', participantId: 'eins-I2', role: 'godparent' }
    ])
  })

  it('ordnen eine Familie mit nur einem Elternteil der Person zu', () => {
    const own = file('0 @I1@ INDI\n0 @I2@ INDI\n0 @F1@ FAM\n1 WIFE @I1@\n1 MARR\n2 ASSO @I2@\n3 ROLE WITN')
    expect(collectResearch([own])[0].participants).toMatchObject([
      { fact: 'event', eventId: '@F1@:MARR:1', personId: 'eins-I1', participantId: 'eins-I2' }
    ])
  })

  it('nehmen je Quelle das erste Archiv und je Ort die ersten Koordinaten, über alle Dateien', () => {
    const map = (latitude: number): string => `2 PLAC Neustadt\n3 MAP\n4 LATI N${latitude}\n4 LONG E9`
    const older = file(`0 @I1@ INDI\n1 BIRT\n${map(1)}\n1 DEAT\n${map(2)}\n0 @S1@ SOUR\n1 TITL Buch\n1 REPO @R1@\n1 REPO @R2@
0 @R1@ REPO\n1 NAME Eins\n0 @R2@ REPO\n1 NAME Zwei`)
    const newer = file(`0 @I1@ INDI\n1 BIRT\n${map(2)}\n1 DEAT\n${map(1)}\n0 @S1@ SOUR\n1 TITL Buch\n1 REPO @R2@
0 @R2@ REPO\n1 NAME Zwei`, 'zwei')
    const [first, second] = collectResearch([older, newer])
    expect(linesOf(older, first.taken)).toEqual(['3 MAP', '1 REPO @R1@'])
    expect(first.places).toEqual([{ name: 'Neustadt', latitude: 1, longitude: 9 }])
    expect(second).toMatchObject({ places: [], archives: [] })
    expect([...second.taken]).toHaveLength(1)
    expect(newer.text.split('\n').slice(0, [...second.taken][0]).filter((line) => line.startsWith('1 ')).at(-1)).toBe('1 DEAT')
  })

  it('überstehen eine unlesbare Datei', () => {
    expect(collectResearch([{ importId: 'x', text: 'kein GEDCOM', mapping: [] }])[0].taken).toEqual(new Set())
  })
})
