import { describe, expect, it } from 'vitest'
import { finishPrint, printOptions } from './print'

describe('Drucken auf dem Desktop', () => {
  it('nimmt nur bekannte Papiere und Formate an', () => {
    expect(printOptions('A3', true)).toEqual({ silent: false, printBackground: true, pageSize: 'A3', landscape: true })
    expect(printOptions('A4', false)).toMatchObject({ pageSize: 'A4', landscape: false })
    expect(() => printOptions('A5', true)).toThrow('Papier')
    expect(() => printOptions('A4', 'ja')).toThrow('Papier')
  })

  it('unterscheidet Abbruch und Fehler', () => {
    expect(finishPrint(true, '')).toBe(true)
    expect(finishPrint(false, 'Print job canceled')).toBe(false)
    expect(() => finishPrint(false, 'Print job failed')).toThrow('Der Druckauftrag ist gescheitert.')
  })
})
