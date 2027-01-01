import { describe, expect, it } from 'vitest'
import { nudge, regionFrom, startRegion } from './region'

const box = { width: 200, height: 100 }

describe('Rechteck aufziehen', () => {
  it('gibt Anteile des Bildes, auch rückwärts gezogen', () => {
    const expected = { x: 0.1, y: 0.2, width: 0.4, height: 0.5 }
    expect(regionFrom({ x: 20, y: 20 }, { x: 100, y: 70 }, box)).toEqual(expected)
    expect(regionFrom({ x: 100, y: 70 }, { x: 20, y: 20 }, box)).toEqual(expected)
  })

  it('bleibt im Bild', () => {
    expect(regionFrom({ x: -50, y: 50 }, { x: 500, y: 400 }, box)).toEqual({ x: 0, y: 0.5, width: 1, height: 0.5 })
  })

  it('verschiebt um 2 Prozent und hält an den Rändern', () => {
    expect(nudge(startRegion, 'ArrowLeft', false)).toEqual({ ...startRegion, x: 0.33 })
    expect(nudge(startRegion, 'ArrowDown', false)).toEqual({ ...startRegion, y: 0.37 })
    expect(nudge({ x: 0, y: 0.7, width: 0.3, height: 0.3 }, 'ArrowLeft', false).x).toBe(0)
    expect(nudge({ x: 0, y: 0.7, width: 0.3, height: 0.3 }, 'ArrowDown', false).y).toBe(0.7)
  })

  it('ändert mit Umschalt die Größe, nicht unter 2 Prozent und nicht über den Rand', () => {
    expect(nudge(startRegion, 'ArrowRight', true)).toEqual({ ...startRegion, width: 0.32 })
    expect(nudge(startRegion, 'ArrowUp', true)).toEqual({ ...startRegion, height: 0.28 })
    expect(nudge({ x: 0.5, y: 0.5, width: 0.02, height: 0.5 }, 'ArrowLeft', true).width).toBe(0.02)
    expect(nudge({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, 'ArrowRight', true).width).toBe(0.5)
    expect(nudge(startRegion, 'a', false)).toBe(startRegion)
  })
})
