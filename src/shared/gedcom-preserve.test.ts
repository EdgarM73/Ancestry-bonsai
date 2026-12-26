import { describe, expect, it } from 'vitest'
import { inspectGedcom, inspectReferences, parsePeople, parseRelationships } from './gedcom'
import { prepareImportPeople } from './gedcom-dedup'
import { buildGedcom, findDanglingPointers } from './gedcom-export'
import { newOwners, parseSources, resolveCitations } from './gedcom-sources'
import { sourceKey } from './source'
import type { Citation, GedcomExportOptions, Person, Relationship } from './types'

/** Die Kennungen stehen absichtlich nicht in der Reihenfolge, in der die App neue vergibt. */
const original = `0 HEAD
1 GEDC
2 VERS 7.0
0 @I9@ INDI
1 NAME Dr. Anna /von Beispiel/
2 NPFX Dr.
2 GIVN Anna
2 SPFX von
2 SURN Beispiel
1 BIRT
2 DATE 1900
3 PHRASE im Jahr der Ausstellung
3 TIME 10:00
2 PLAC Ulm
3 MAP
4 LATI N48.4
4 LONG E9.9
2 ASSO @I2@
3 ROLE GODP
2 SOUR @S7@
3 PAGE 5
3 _APID 1,2::3
1 EVEN Fest
2 TYPE Feier
2 ASSO @I4@
3 ROLE WITN
3 PHRASE geheime Trauzeugin
1 ASSO @I2@
2 ROLE FRIEND
1 _KEKULE 1
1 FAMS @F5@
1 CHAN
2 DATE 1 JAN 2020
0 @I4@ INDI
1 NAME Petra /Privat/
1 RESN CONFIDENTIAL
1 _GEHEIM ja
1 BIRT
2 DATE 1950
2 AGNC Geheimes Amt
0 @I2@ INDI
1 NAME Bert /Beispiel/
1 SEX M
1 FAMS @F5@
0 @I3@ INDI
1 NAME Clara /Beispiel/
1 FAMC @F5@
2 PEDI OTHER
3 PHRASE Ziehkind
0 @F5@ FAM
1 HUSB @I2@
1 WIFE @I9@
1 CHIL @I3@
1 NCHI 3
1 MARR
2 DATE 1925
2 HUSB
3 AGE 25y
2 ASSO @I3@
3 ROLE WITN
0 @S7@ SOUR
1 TITL Kirchenbuch
1 REPO @R3@
2 CALN 12/4
0 @R3@ REPO
1 NAME Archiv Ulm
1 ADDR Marktplatz 1
2 CITY Ulm
0 TRLR
`

function load(text: string) {
  const { people, relationships, mapping } = prepareImportPeople(parsePeople(text), [], parseRelationships(text), {})
  const parsed = parseSources(text)
  const sources = parsed.sources.map((source) => ({ ...source, id: `quelle ${source.id}` }))
  const citations = resolveCitations(
    parsed.citations, (id) => `quelle ${id}`, newOwners(people, relationships, mapping)
  ).map((citation, index): Citation => ({ ...citation, id: String(index) }))
  return {
    people, relationships, records: { sources, citations },
    originals: { files: [{ text, mapping }], sourceIds: new Map(sources.map((source) => [sourceKey(source), source.id])), mediaIds: new Map<string, string>() }
  }
}

type Loaded = ReturnType<typeof load>

function build(loaded: Loaded, options: Partial<GedcomExportOptions> = {}) {
  const result = buildGedcom(loaded.people, loaded.relationships,
    { version: '7.0', privatePeople: 'include', ...options }, loaded.records, undefined, loaded.originals)
  expect(findDanglingPointers(result.text)).toEqual([])
  expect(inspectReferences(result.text)).toEqual([])
  return result
}

/** Zeilen eines Datensatzes; die Person wird über ihren Vornamen gefunden. */
function recordOf(text: string, content: string): string {
  return text.split(/\r\n(?=0 )/).find((record) => record.includes(content))!.replace(/\r\n/g, '\n')
}

const refOf = (text: string, content: string): string => recordOf(text, content).match(/^0 (@[^@]+@)/)![1]
const paths = (losses: Array<{ path: string }>): string[] => losses.map((loss) => loss.path).sort()

function change(loaded: Loaded, firstName: string, changes: Partial<Person>): Loaded {
  return { ...loaded, people: loaded.people.map((person) => person.firstName === firstName ? { ...person, ...changes } : person) }
}

describe('Beim Export erhaltene Inhalte', () => {
  it('gibt unbekannte Angaben mit umgeschriebenen Verweisen weiter', () => {
    const { text, losses } = build(load(original))
    expect(losses).toEqual([])
    const [anna, bert, clara, petra] = ['2 GIVN Anna', '2 GIVN Bert', '2 GIVN Clara', '2 GIVN Petra']
      .map((content) => refOf(text, content))
    expect(new Set([anna, bert, clara, petra]).size).toBe(4)
    const record = recordOf(text, '2 GIVN Anna')
    expect(record).toContain('1 NAME Dr. Anna /von Beispiel/')
    expect(record).toContain('2 NPFX Dr.')
    expect(record).toContain('2 DATE 1900\n3 PHRASE im Jahr der Ausstellung\n3 TIME 10:00\n2 PLAC Ulm\n3 MAP\n4 LATI N48.4\n4 LONG E9.9')
    expect(record).toContain(`2 ASSO ${bert}\n3 ROLE GODP`)
    expect(record).toContain(`2 ASSO ${petra}\n3 ROLE WITN\n4 PHRASE`.replace('4 PHRASE', '3 PHRASE geheime Trauzeugin'))
    expect(record).toContain(`1 ASSO ${bert}\n2 ROLE FRIEND`)
    expect(record).toContain('3 PAGE 5\n3 _APID 1,2::3')
    expect(record).toContain('1 _KEKULE 1')
    expect(record).not.toContain('CHAN')
    expect(recordOf(text, '2 GIVN Clara')).toContain('2 PEDI OTHER\n3 PHRASE Ziehkind')
    const family = recordOf(text, ' FAM\n'.replace('\n', '\r\n'))
    expect(family).toContain(`2 ASSO ${clara}\n3 ROLE WITN`)
    expect(family).toContain('2 HUSB\n3 AGE 25y')
    expect(family).toContain('1 NCHI 3')
    const archive = refOf(text, '1 NAME Archiv Ulm')
    expect(recordOf(text, '1 TITL Kirchenbuch')).toContain(`1 REPO ${archive}\n2 CALN 12/4`)
    expect(recordOf(text, '1 NAME Archiv Ulm')).toContain('1 ADDR Marktplatz 1\n2 CITY Ulm')
  })

  it('ergibt nach erneutem Import und Export dieselbe Datei', () => {
    const { text } = build(load(original))
    expect(build(load(text)).text).toBe(text)
  })

  it.each(['exclude', 'replace'] as const)('verrät nichts über private Personen (%s)', (privatePeople) => {
    const { text, losses } = build(load(original), { privatePeople })
    for (const secret of ['geheime', 'Geheimes', '_GEHEIM', 'Petra', '1950']) expect(text).not.toContain(secret)
    expect(losses).toEqual([])
    expect(recordOf(text, '2 GIVN Anna')).toContain('1 _KEKULE 1')
  })

  it.each([
    ['Bert', 'exclude'], ['Bert', 'replace'], ['Clara', 'exclude'], ['Clara', 'replace']
  ] as const)('verrät nichts über %s als private Person in der Familie (%s)', (firstName, privatePeople) => {
    const { text, losses } = build(change(load(original), firstName, { private: true }), { privatePeople })
    const secrets = firstName === 'Bert'
      ? ['Bert', '25y', 'NCHI', 'Ziehkind', 'GODP', 'FRIEND', '1925'] : ['Clara', 'Ziehkind']
    for (const secret of secrets) expect(text).not.toContain(secret)
    expect(losses).toEqual([])
    // Trauzeugin ist hier das private Kind; ohne sie bleibt die Heirat bestehen.
    if (firstName === 'Clara') expect(recordOf(text, '2 DATE 1925')).not.toContain('ASSO')
  })

  it('gibt Klammeraffen und mehrzeilige Texte unverändert weiter', () => {
    const withText = original.replace('1 _KEKULE 1', '1 _KONTAKT @@name bei a@b.example\n2 CONT @@zweite Zeile\n1 RESI\n2 ADDR Weg 1\n2 EMAIL a@b.example')
    const same = build(load(withText)).text
    expect(same).toContain('1 _KONTAKT @@name bei a@b.example\r\n2 CONT @@zweite Zeile')
    expect(same).toContain('2 EMAIL a@b.example')
    const older = build(load(withText), { version: '5.5.1' }).text
    expect(older).toContain('1 _KONTAKT @@name bei a@@b.example\r\n2 CONT @@zweite Zeile')
    expect(older).toContain('2 EMAIL a@@b.example')
    const back = build(load(older)).text
    expect(back).toContain('1 _KONTAKT @@name bei a@b.example\r\n2 CONT @@zweite Zeile')
    expect(back).toContain('2 EMAIL a@b.example')
  })

  it('überträgt nach 5.5.1 nur Verträgliches und meldet den Rest', () => {
    const { text, losses } = build(load(original), { version: '5.5.1' })
    expect(paths(losses)).toEqual([
      'FAM.MARR.ASSO', 'INDI.BIRT.ASSO', 'INDI.BIRT.DATE.PHRASE', 'INDI.BIRT.DATE.TIME', 'INDI.EVEN.ASSO',
      'INDI.FAMC.PEDI', 'INDI.FAMC.PEDI.PHRASE'
    ])
    expect(recordOf(text, '2 GIVN Anna')).toContain(`1 ASSO ${refOf(text, '2 GIVN Bert')}\n2 RELA FRIEND`)
    expect(text).toContain('2 NPFX Dr.')
    expect(text).toContain('4 LATI N48.4')
    expect(text).toContain('1 NAME Archiv Ulm')
  })

  it('lässt Zusätze weg, deren Angabe in der App geändert oder entfernt wurde', () => {
    const loaded = change(load(original), 'Anna', { birthPlace: 'Bonn', events: [] })
    const { text, losses } = build(loaded)
    expect(text).toContain('2 PLAC Bonn')
    expect(text).not.toContain('LATI')
    expect(text).not.toContain('geheime Trauzeugin')
    expect(text).toContain('3 TIME 10:00')
    expect(losses).toEqual([])
    const renamed = build(change(load(original), 'Anna', { lastName: 'Neu' }))
    expect(renamed.text).toContain('1 NAME Anna /Neu/')
    expect(paths(renamed.losses)).toEqual(['INDI.NAME.NPFX', 'INDI.NAME.SPFX'])
  })

  it('ordnet das Alter dem richtigen Ehepartner zu, wenn die Plätze wechseln', () => {
    const loaded = change(change(load(original), 'Bert', { sex: 'F' }), 'Anna', { sex: 'M' })
    expect(recordOf(build(loaded).text, '1 NCHI')).toContain('2 WIFE\n3 AGE 25y')
  })

  it('verdoppelt nichts, wenn dieselbe Datei zweimal importiert wurde', () => {
    const loaded = load(original)
    const files = [...loaded.originals.files, ...loaded.originals.files]
    expect(build({ ...loaded, originals: { ...loaded.originals, files } }).text).toBe(build(loaded).text)
  })

  it('meldet, was schon der Import nicht zuordnen kann', () => {
    const { losses } = build(load(original.replace('0 TRLR', `0 @F8@ FAM
1 CHIL @I2@
0 @N1@ SNOTE Lose Notiz
0 @R9@ REPO
1 NAME Unbenutzt
0 TRLR`)))
    expect(paths(losses)).toEqual(['FAM', 'REPO'])
  })

  describe('Notizen ohne Bezug', () => {
    const withNote = original.replace('0 TRLR', '0 @N1@ SNOTE Lose Notiz\n1 CONT zweite Zeile\n1 CHAN\n2 DATE 1 JAN 2020\n0 TRLR')

    it.each([['7.0', 'SNOTE'], ['5.5.1', 'NOTE']] as const)('gibt sie in %s als %s weiter', (version, tag) => {
      const loaded = load(withNote)
      const { text, losses } = build(loaded, { version })
      expect(recordOf(text, 'Lose Notiz')).toMatch(new RegExp(`^0 @X\\d+@ ${tag} Lose Notiz\\n1 CONT zweite Zeile$`))
      expect(paths(losses)).not.toContain('SNOTE')
      expect(inspectGedcom(text).looseNotes).toBe(1)
      const back = build(load(text))
      expect(recordOf(back.text, 'Lose Notiz')).toMatch(/^0 @X\d+@ SNOTE Lose Notiz\n1 CONT zweite Zeile$/)
      const files = [...loaded.originals.files, ...loaded.originals.files]
      const twice = build({ ...loaded, originals: { ...loaded.originals, files } }, { version })
      expect(twice.text.match(/Lose Notiz/g)).toHaveLength(1)
    })

    it.each(['exclude', 'replace'] as const)('lässt sie weg und meldet sie, wenn private Personen fehlen (%s)', (privatePeople) => {
      const { text, losses } = build(load(withNote), { privatePeople })
      expect(text).not.toContain('Lose Notiz')
      expect(losses).toEqual([{ path: 'SNOTE', label: 'Notizen ohne Bezug zu einer Person', count: 1 }])
    })

    it('lässt sie beim Export eines Zweigs weg und meldet sie', () => {
      const loaded = load(withNote)
      const personId = loaded.people.find(({ firstName }) => firstName === 'Anna')!.id
      const { text, losses } = build(loaded, { branch: { personId, direction: 'descendants' } })
      expect(text).not.toContain('Lose Notiz')
      expect(paths(losses)).toContain('SNOTE')
    })

    it('zählt beim Import nur Notizen, auf die nichts verweist', () => {
      expect(inspectGedcom(withNote).looseNotes).toBe(1)
      expect(inspectGedcom(withNote.replace('1 _KEKULE 1', '1 SNOTE @N1@')).looseNotes).toBe(0)
    })
  })
})

describe('Export eines Familienzweigs', () => {
  const person = (id: string, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: 'Test', ...more })
  const link = (fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship =>
    ({ id: fromPersonId + toPersonId, type, fromPersonId, toPersonId, status: 'unknown' })
  const people = ['Opa', 'Oma', 'Vater', 'Mutter', 'Kind', 'Onkel', 'Tante', 'Cousin'].map((id) => person(id))
  const relationships = [
    link('Opa', 'Oma', 'partner'), link('Opa', 'Vater'), link('Oma', 'Vater'), link('Opa', 'Onkel'), link('Oma', 'Onkel'),
    link('Vater', 'Kind'), link('Mutter', 'Kind'), link('Onkel', 'Tante', 'partner'), link('Onkel', 'Cousin')
  ]
  const sources = {
    sources: [{ id: 'q', title: 'Quelle zum Onkel' }, { id: 'r', title: 'Lose Quelle' }],
    citations: [{ id: 'c', sourceId: 'q', personId: 'Onkel', fact: 'general' as const }]
  }
  const names = (personId: string, direction: 'ancestors' | 'descendants'): string[] => {
    const { text } = buildGedcom(people, relationships,
      { version: '7.0', privatePeople: 'exclude', branch: { personId, direction } }, sources)
    expect(findDanglingPointers(text)).toEqual([])
    if (personId === 'Kind' || personId === 'Vater') expect(text).not.toContain('Quelle')
    return parsePeople(text).map(({ firstName }) => firstName).sort()
  }

  it('enthält Vorfahren oder Nachkommen samt Partnern und anderen Elternteilen', () => {
    expect(names('Kind', 'ancestors')).toEqual(['Kind', 'Mutter', 'Oma', 'Opa', 'Vater'])
    expect(names('Vater', 'descendants')).toEqual(['Kind', 'Mutter', 'Vater'])
    expect(names('Onkel', 'descendants')).toEqual(['Cousin', 'Onkel', 'Tante'])
  })
})
