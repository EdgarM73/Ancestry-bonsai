import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hasAncestryCycle } from '../../shared/kinship'
import type { GedcomImportPreview, Relationship } from '../../shared/types'
import { installMobileStore } from './mobile-store'

const gedcom = (extra = ''): string => `0 HEAD
1 GEDC
2 VERS 7.0
0 @I1@ INDI
1 NAME Anna /Beispiel/
2 SOUR @S1@
1 NAME Anna /Altname/
2 TYPE MAIDEN
1 SEX F
1 BIRT
2 DATE 1900
2 SOUR @S1@
3 PAGE S. 5
1 BURI
2 PLAC Ulm
2 SOUR @S2@
1 NOTE Erste Zeile
2 CONT Zweite Zeile
0 @I2@ INDI
1 NAME Bert /Beispiel/
0 @I3@ INDI
1 NAME Clara /Beispiel/
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I3@
1 MARR
2 DATE 1925
2 SOUR @S1@
${extra}0 @S1@ SOUR
1 TITL Kirchenbuch
0 @S2@ SOUR
1 TITL Friedhofsbuch
0 TRLR
`

let nextFile: { name: string; text: string | Uint8Array } | null

/** Ersetzt die Dateiauswahl des Browsers. */
function installDocument() {
  vi.stubGlobal('document', {
    body: { append: () => undefined },
    createElement: () => {
      const listeners: Record<string, () => void> = {}
      const file = nextFile && new File([nextFile.text as BlobPart], nextFile.name)
      return {
        files: file ? [file] : [],
        remove: () => undefined,
        addEventListener: (name: string, listener: () => void) => { listeners[name] = listener },
        click: () => listeners[file ? 'change' : 'cancel']()
      }
    }
  })
}

function suggested(preview: GedcomImportPreview): Record<string, string> {
  return Object.fromEntries(preview.duplicateCandidates.map((item) => [item.sourceId, item.suggestedPersonId ?? 'new']))
}

async function select(text: string | Uint8Array, name = 'test.ged'): Promise<GedcomImportPreview> {
  nextFile = { name, text }
  return (await window.api.selectGedcom())!
}

async function importText(text: string) {
  const preview = await select(text)
  return window.api.importGedcom(preview.filePath, false, suggested(preview))
}

describe('GEDCOM-Import im Browser', () => {
  beforeEach(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('ancestry-bonsai-mobile')
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
    vi.stubGlobal('window', {})
    installDocument()
    installMobileStore()
  })

  it('übernimmt Personen, Beziehungen, Namen, Ereignisse und Quellen', async () => {
    expect(await importText(gedcom())).toMatchObject({ fileName: 'test.ged', importedPeople: 3, linkedPeople: 0 })
    const people = await window.api.listPeople()
    const anna = people.find((person) => person.firstName === 'Anna')!
    expect(anna).toMatchObject({
      lastName: 'Beispiel', sex: 'F', birthDate: '1900', notes: 'Erste Zeile\nZweite Zeile',
      names: [{ lastName: 'Altname' }], events: [{ type: 'BURI', place: 'Ulm' }]
    })
    const relationships = await window.api.listRelationships()
    expect(relationships.map(({ type }) => type).sort()).toEqual(['parent_child', 'parent_child', 'partner'])
    expect(relationships.find(({ type }) => type === 'partner')).toMatchObject({ marriage: { date: '1925' } })
    const { sources, citations } = await window.api.listSources()
    expect(sources.map(({ title }) => title)).toEqual(['Friedhofsbuch', 'Kirchenbuch'])
    expect(sources[0]).not.toHaveProperty('importKey')
    expect(citations.map(({ fact }) => fact).sort()).toEqual(['birth', 'event', 'marriage', 'name'])
    expect(citations.find(({ fact }) => fact === 'event')!.detailId).toBe(anna.events![0].id)
  })

  it('erkennt beim erneuten Import auch geänderte Personen und Quellen wieder', async () => {
    await importText(gedcom())
    const bert = (await window.api.listPeople()).find((person) => person.firstName === 'Bert')!
    await window.api.updatePerson({ ...bert, firstName: 'Norbert' })
    const book = (await window.api.listSources()).sources.find(({ title }) => title === 'Kirchenbuch')!
    await window.api.saveSource({ ...book, title: 'Taufbuch' })
    await window.api.deleteSource((await window.api.listSources()).sources.find(({ title }) => title === 'Friedhofsbuch')!.id)

    const added = '0 @I4@ INDI\n1 NAME Dora /Neu/\n1 BIRT\n2 SOUR @S1@\n'
    expect(await importText(gedcom(added))).toMatchObject({
      importedPeople: 1, linkedPeople: 3, skippedRelationships: 3
    })
    expect((await window.api.listPeople()).map(({ firstName }) => firstName).sort())
      .toEqual(['Anna', 'Clara', 'Dora', 'Norbert'])
    const { sources, citations } = await window.api.listSources()
    expect(sources.map(({ title }) => title)).toEqual(['Taufbuch'])
    expect(citations).toHaveLength(4)
  })

  it('ändert bei Abbruch, ungültiger Datei oder fehlender Prüfung nichts', async () => {
    nextFile = null
    expect(await window.api.selectGedcom()).toBeNull()
    await expect(select(new Uint8Array([0x30, 0xff, 0xfe]))).rejects.toThrow('UTF-8')
    await expect(window.api.importGedcom('test.ged', false, {})).rejects.toThrow('erneut auswählen')

    const broken = await select(gedcom().replace('1 CHIL @I3@', '1 CHIL @I9@'))
    expect(broken.referenceIssues).toHaveLength(1)
    await expect(window.api.importGedcom(broken.filePath, false, {})).rejects.toThrow('ausdrücklich')
    expect(await window.api.listPeople()).toEqual([])
    expect(await window.api.importGedcom(broken.filePath, true, {})).toMatchObject({ importedPeople: 3, skippedFamilies: 1 })
    expect(await window.api.listRelationships()).toEqual([])
    await expect(window.api.importGedcom(broken.filePath, true, {})).rejects.toThrow('erneut auswählen')
  })

  it('lehnt widersprüchliche Abstammung ab', async () => {
    const circle = '0 @F2@ FAM\n1 HUSB @I3@\n1 CHIL @I2@\n'
    await expect(importText(gedcom(circle))).rejects.toThrow('Vorfahr')
    expect(await window.api.listPeople()).toEqual([])
    const link = (fromPersonId: string, toPersonId: string): Relationship =>
      ({ id: fromPersonId + toPersonId, type: 'parent_child', fromPersonId, toPersonId, status: 'active' })
    expect(hasAncestryCycle([link('a', 'b'), link('a', 'c'), link('b', 'd'), link('c', 'd')])).toBe(false)
    expect(hasAncestryCycle([link('x', 'a'), link('a', 'b'), link('b', 'a')])).toBe(true)
  })
})
