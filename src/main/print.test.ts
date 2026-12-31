import { describe, expect, it } from 'vitest'
import { finishPrint, pdfNames, printOptions } from './print'

describe('Drucken auf dem Desktop', () => {
  it('nimmt nur bekannte Papiere und Formate an', () => {
    expect(printOptions('A3', true)).toEqual({ silent: false, printBackground: true, pageSize: 'A3', landscape: true })
    expect(printOptions('A4', false)).toMatchObject({ pageSize: 'A4', landscape: false })
    expect(() => printOptions('A5', true)).toThrow('Papier')
    expect(() => printOptions('A4', 'ja')).toThrow('Papier')
  })

  it('benennt PDFs nach ihrer Art und lehnt Unbekanntes ab', () => {
    expect(pdfNames('tree')).toEqual({ title: 'Stammbaum als PDF speichern', fileName: 'stammbaum' })
    expect(pdfNames('list')).toEqual({ title: 'Liste als PDF speichern', fileName: 'liste' })
    for (const kind of [undefined, '../x', 'toString']) expect(() => pdfNames(kind)).toThrow('PDF')
  })

  it('unterscheidet Abbruch und Fehler', () => {
    expect(finishPrint(true, '')).toBe(true)
    expect(finishPrint(false, 'Print job canceled')).toBe(false)
    expect(() => finishPrint(false, 'Print job failed')).toThrow('Der Druckauftrag ist gescheitert.')
  })
})
