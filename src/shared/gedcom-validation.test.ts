import { describe, expect, it } from 'vitest'
import { inspectGedcom, inspectReferences, parseGedcom, parsePeople, selectImportRelationships } from './gedcom'

describe('GEDCOM-Formatprüfung', () => {
  it('übernimmt Namen und Geburtsangaben aus synthetischen Daten', () => {
    const text = [
      '0 @I1@ INDI', '1 NAME Beispiel /Test/',
      '2 GIVN Beispiel', '2 SURN Test',
      '1 BIRT', '2 DATE 1 JAN 1900', '2 PLAC Beispielort'
    ].join('\n')
    expect(parsePeople(text)).toEqual([expect.objectContaining({
      id: '@I1@', firstName: 'Beispiel', lastName: 'Test',
      birthDate: '1 JAN 1900', birthPlace: 'Beispielort'
    })])
  })

  it('meldet fehlerhafte Zeilen und fehlende Zwischenebenen', () => {
    expect(() => parseGedcom('0 HEAD\nkeine gültige Zeile\n0 TRLR')).toThrow('Zeile 2')
    expect(() => parseGedcom('0 HEAD\n2 VERS 7.0\n0 TRLR')).toThrow('Zeile 2')
  })

  it('verträgt mehrere Leerzeichen vor Kennung und Kennwort, wie sie RootsMagic schreibt', () => {
    expect(parseGedcom('0  _PUBLISH\n1 _USERNAME \n0  @N1@  SNOTE  Text')).toMatchObject([
      { tag: '_PUBLISH', value: '', children: [{ tag: '_USERNAME' }] },
      // Das zweite Leerzeichen vor dem Text gehört zum Wert.
      { xref: '@N1@', tag: 'SNOTE', value: ' Text' }
    ])
  })

  it('lehnt unvollständige Dateien und doppelte Kennungen ab', () => {
    expect(() => inspectGedcom('0 HEAD\n1 GEDC\n2 VERS 7.0')).toThrow('TRLR')
    expect(() => inspectGedcom(
      '0 HEAD\n1 GEDC\n2 VERS 7.0\n0 @I1@ INDI\n0 @I1@ INDI\n0 TRLR'
    )).toThrow('mehrfach vorhanden')
  })

  it.each(['7.0', '7.0.14', '5.5.1', '5.5'])('akzeptiert Version %s', (version) => {
    expect(inspectGedcom(`0 HEAD\n1 GEDC\n2 VERS ${version}\n0 TRLR`).version).toBe(version)
  })

  it.each(['7.1', '7.0.', '5.5.5', '17.0'])('lehnt Version %s ab', (version) => {
    expect(() => inspectGedcom(`0 HEAD\n1 GEDC\n2 VERS ${version}\n0 TRLR`)).toThrow('Version')
  })

  it('behandelt @VOID@ als leeren Platzhalter und behält die übrige Familie', () => {
    const text = [
      '0 HEAD', '1 GEDC', '2 VERS 7.0',
      '0 @I1@ INDI', '1 NAME First /Person/', '1 FAMC @VOID@',
      '0 @I2@ INDI', '1 NAME Second /Person/',
      '0 @F1@ FAM', '1 HUSB @VOID@', '1 WIFE @I1@', '1 CHIL @VOID@', '1 CHIL @I2@',
      '0 TRLR'
    ].join('\n')
    const selection = selectImportRelationships(text, false)
    expect(selection.issues).toEqual([])
    expect(selection.relationships).toEqual([
      expect.objectContaining({ type: 'parent_child', fromPersonId: '@I1@', toPersonId: '@I2@' })
    ])
  })

  it('lehnt nicht unterstützte Versionen und Kodierungen ab', () => {
    expect(() => inspectGedcom('0 HEAD\n1 GEDC\n2 VERS 4.0\n0 TRLR')).toThrow('Version')
    expect(() => inspectGedcom('0 HEAD\n1 GEDC\n2 VERS 5.5.1\n1 CHAR ANSEL\n0 TRLR'))
      .toThrow('Zeichenkodierung')
  })

  it('lässt nur nach Bestätigung Beziehungen fehlerhafter Familien aus', () => {
    const text = [
      '0 HEAD', '1 GEDC', '2 VERS 7.0',
      '0 @I1@ INDI', '1 NAME First /Person/',
      '0 @I2@ INDI', '1 NAME Second /Person/',
      '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @MISSING@',
      '0 @F2@ FAM', '1 HUSB @I1@', '1 CHIL @I2@',
      '0 TRLR'
    ].join('\n')
    expect(inspectReferences(text)).toEqual([
      { recordId: '@F1@', tag: 'CHIL', targetId: '@MISSING@', lineNumber: 10 }
    ])
    expect(() => selectImportRelationships(text, false)).toThrow('ausdrücklich bestätigt')
    const selection = selectImportRelationships(text, true)
    expect(selection.skippedFamilies).toBe(1)
    expect(selection.relationships).toEqual([
      expect.objectContaining({ fromPersonId: '@I1@', toPersonId: '@I2@' })
    ])
  })
})
