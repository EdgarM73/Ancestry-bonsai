import { describe, expect, it } from 'vitest'
import { errorMessage } from './error-message'

describe('Fehlermeldungen', () => {
  it.each([
    [new Error("Error invoking remote method 'people:create': Error: Name fehlt."), 'Name fehlt.'],
    [new Error("Error invoking remote method 'backup:restore': SqliteError: Datei: gesperrt"), 'Datei: gesperrt'],
    [new Error('Person wurde nicht gefunden.'), 'Person wurde nicht gefunden.'],
    ['Error: Text', 'Text']
  ])('zeigt nur die eigentliche Meldung (%s)', (error, expected) => {
    expect(errorMessage(error)).toBe(expected)
  })

  it.each([
    "Error invoking remote method 'backup:create': Error: ENOSPC: no space left on device, open '/x/y.abk'",
    "Error invoking remote method 'gedcom:import': SqliteError: database or disk is full",
    'EDQUOT: disk quota exceeded, write'
  ])('erklärt fehlenden Speicherplatz verständlich (%s)', (text) => {
    expect(errorMessage(new Error(text))).toBe(
      'Der Datenträger ist voll. Bitte geben Sie Speicherplatz frei und versuchen Sie es erneut.')
  })

  it('lässt Meldungen unverändert, die den Ausdruck nur enthalten', () => {
    expect(errorMessage(new Error('Quelle „ENOSPC“ wurde nicht gefunden.'))).toBe('Quelle „ENOSPC“ wurde nicht gefunden.')
  })
})
