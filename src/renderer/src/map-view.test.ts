import { describe, expect, it } from 'vitest'
import { fitView, labelStart, limitView, maxSpan, minSpan, panView, placeLabels, zoomView } from './map-view'

const size = { width: 800, height: 400 }

describe('Ausschnitt der Karte', () => {
  it('fasst alle Punkte mit Rand, auch weit auseinander liegende', () => {
    const view = fitView([{ x: -74, y: -45 }, { x: 35, y: -40 }], size)
    expect(view.x).toBeCloseTo(-19.5)
    expect(view.span).toBeGreaterThan(109)
    expect(view.span).toBeLessThanOrEqual(maxSpan)
    // Die Höhe zählt mit, wenn sie knapper ist.
    expect(fitView([{ x: 0, y: -40 }, { x: 1, y: 0 }], size).span).toBeGreaterThanOrEqual(80)
  })

  it('vergrößert einen einzelnen Punkt nicht endlos und zeigt ohne Punkte Europa', () => {
    expect(fitView([{ x: 10, y: -55 }], size)).toEqual({ x: 10, y: -55, span: 6 })
    const empty = fitView([], size)
    expect(empty.span).toBe(60)
    expect(empty.x).toBeGreaterThan(0)
  })

  it('hält beim Vergrößern die Stelle unter dem Zeiger fest und bleibt in den Grenzen', () => {
    const view = { x: 10, y: -50, span: 40 }
    const zoomed = zoomView(view, 2, { x: 600, y: 100 }, size)
    expect(zoomed.span).toBe(20)
    // Punkt unter dem Zeiger: vorher (20, -55), nachher ebenso.
    expect(zoomed.x + (600 - 400) * zoomed.span / 800).toBeCloseTo(20)
    expect(zoomed.y + (100 - 200) * zoomed.span / 800).toBeCloseTo(-55)
    expect(zoomView(view, 1e9, { x: 400, y: 200 }, size).span).toBe(minSpan)
    expect(zoomView(view, 1e-9, { x: 400, y: 200 }, size).span).toBe(maxSpan)
    expect(limitView({ x: 999, y: 999, span: 10 })).toEqual({ x: 180, y: 180, span: 10 })
  })

  it('verschiebt um gezogene Bildpunkte', () => {
    expect(panView({ x: 0, y: 0, span: 80 }, 100, -50, size)).toEqual({ x: -10, y: 5, span: 80 })
  })
})

describe('Beschriftungen', () => {
  it('steht links vom Punkt, wenn rechts der Platz fehlt', () => {
    expect(labelStart(100, 8, 'Ulm', 10, 400)).toBe(111)
    expect(labelStart(380, 8, 'Örnek Köy', 10, 400)).toBe(315)
  })

  it('lässt weg, was eine frühere verdecken würde', () => {
    const labels = [
      { text: 'Frankfurt', x: 100, y: 100 }, { text: 'Wiesbaden', x: 80, y: 103 }, { text: 'Kassel', x: 100, y: 40 }
    ]
    expect(placeLabels(labels, 12).map(({ text }) => text)).toEqual(['Frankfurt', 'Kassel'])
    expect(placeLabels(labels.slice(1), 12, [{ left: 70, right: 200, top: 90, bottom: 110 }]).map(({ text }) => text)).toEqual(['Kassel'])
  })
})
