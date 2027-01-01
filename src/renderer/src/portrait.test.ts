import { afterEach, describe, expect, it, vi } from 'vitest'
import { cropOf, cutPortrait, nudgeSquare, squareFrom, startSquare } from './portrait'

const wide = { width: 400, height: 200 }
const tall = { width: 200, height: 400 }

describe('Vorschlag für den Ausschnitt', () => {
  it('liegt ohne Markierung mittig, 80 Prozent der kürzeren Seite', () => {
    expect(startSquare(wide)).toEqual({ x: 0.3, y: 0.1, size: 0.8 })
    expect(startSquare(tall)).toEqual({ x: 0.1, y: 0.3, size: 0.8 })
  })

  it('umschließt die Markierung mit ihrer längeren Seite', () => {
    // 40 × 60 Bildpunkte ab (100, 40): Quadrat 60 × 60 um dieselbe Mitte
    expect(startSquare(wide, { x: 0.25, y: 0.2, width: 0.1, height: 0.3 })).toEqual({ x: 0.225, y: 0.2, size: 0.3 })
  })

  it('bleibt bei Markierungen am Rand und größeren als das Bild innen', () => {
    expect(startSquare(wide, { x: 0.9, y: 0, width: 0.1, height: 0.5 })).toEqual({ x: 0.75, y: 0, size: 0.5 })
    expect(startSquare(wide, { x: 0, y: 0, width: 1, height: 1 })).toEqual({ x: 0.25, y: 0, size: 1 })
  })
})

describe('Quadrat aufziehen und verschieben', () => {
  it('zieht in jede Richtung ein Quadrat auf', () => {
    expect(squareFrom({ x: 40, y: 20 }, { x: 140, y: 60 }, wide)).toEqual({ x: 0.1, y: 0.1, size: 0.5 })
    expect(squareFrom({ x: 140, y: 120 }, { x: 40, y: 80 }, wide)).toEqual({ x: 0.1, y: 0.1, size: 0.5 })
  })

  it('endet am Bildrand und bleibt quadratisch', () => {
    expect(squareFrom({ x: 300, y: 100 }, { x: 900, y: 900 }, wide)).toEqual({ x: 0.75, y: 0.5, size: 0.5 })
    expect(squareFrom({ x: -50, y: -50 }, { x: 100, y: 10 }, wide)).toEqual({ x: 0, y: 0, size: 0.5 })
  })

  it('verschiebt um 2 Prozent der kürzeren Seite und hält an den Rändern', () => {
    const square = { x: 0.3, y: 0.1, size: 0.8 }
    expect(nudgeSquare(square, 'ArrowLeft', false, wide)).toEqual({ ...square, x: 0.29 })
    expect(nudgeSquare(square, 'ArrowDown', false, wide)).toEqual({ ...square, y: 0.12 })
    expect(nudgeSquare({ x: 0, y: 0.2, size: 0.8 }, 'ArrowLeft', false, wide).x).toBe(0)
    expect(nudgeSquare({ x: 0.6, y: 0.2, size: 0.8 }, 'ArrowRight', false, wide).x).toBe(0.6)
    expect(nudgeSquare(square, 'a', false, wide)).toBe(square)
  })

  it('ändert mit Umschalt die Größe, nicht unter 2 Prozent und nicht über den Rand', () => {
    const square = { x: 0.3, y: 0.1, size: 0.5 }
    expect(nudgeSquare(square, 'ArrowRight', true, wide).size).toBe(0.52)
    expect(nudgeSquare(square, 'ArrowUp', true, wide).size).toBe(0.48)
    expect(nudgeSquare({ x: 0, y: 0, size: 0.02 }, 'ArrowLeft', true, wide).size).toBe(0.02)
    expect(nudgeSquare({ x: 0, y: 0.2, size: 0.8 }, 'ArrowRight', true, wide).size).toBe(0.8)
  })

  it('rechnet den Ausschnitt in Bildpunkte', () => {
    expect(cropOf({ x: 0.25, y: 0.5, size: 0.5 }, wide)).toEqual({ left: 100, top: 100, side: 100 })
    expect(cropOf({ x: 0.5, y: 0.25, size: 0.5 }, tall)).toEqual({ left: 100, top: 100, side: 100 })
  })
})

describe('Porträt ausschneiden', () => {
  afterEach(() => vi.unstubAllGlobals())

  const jpeg = (bytes: number): Uint8Array => {
    const data = new Uint8Array(bytes)
    data.set([0xff, 0xd8, 0xff, 0xda, 0, 2])
    data.set([0xff, 0xd9], bytes - 2)
    return data
  }
  /** „sizes“ je Qualitätsstufe in Bytes. */
  function fakeCanvas(sizes: number[]) {
    const drawn = vi.fn()
    const close = vi.fn()
    const converted: number[] = []
    vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({ width: 400, height: 200, close, size: blob.size }))
    vi.stubGlobal('OffscreenCanvas', class {
      constructor(readonly width: number, readonly height: number) {}
      getContext = () => ({ fillRect: () => undefined, drawImage: drawn, fillStyle: '' })
      convertToBlob = async ({ quality }: { quality: number }) => {
        converted.push(quality)
        return new Blob([new Uint8Array(jpeg(sizes[converted.length - 1] ?? sizes.at(-1)!))], { type: 'image/jpeg' })
      }
    })
    return { drawn, close, converted }
  }
  const url = `data:image/png;base64,${btoa('bild')}`

  it('zeichnet das Quadrat auf 160 Bildpunkte und liefert ein JPEG', async () => {
    const { drawn, close } = fakeCanvas([100])
    const cut = await cutPortrait(url, { x: 0.25, y: 0.5, size: 0.5 })
    expect(cut.startsWith('data:image/jpeg;base64,/9j/')).toBe(true)
    expect(drawn.mock.calls[0].slice(1)).toEqual([100, 100, 100, 100, 0, 0, 160, 160])
    expect(close).toHaveBeenCalled()
  })

  it('verdichtet stärker, bis es unter 15 KB bleibt', async () => {
    const { converted } = fakeCanvas([20_000, 16_000, 9_000])
    const cut = await cutPortrait(url, { x: 0, y: 0, size: 1 })
    expect(converted).toHaveLength(3)
    expect(atob(cut.split(',')[1])).toHaveLength(9_000)
  })

  it('meldet einen Fehler, wenn das nicht gelingt oder das Bild unlesbar ist', async () => {
    const { close } = fakeCanvas([20_000])
    await expect(cutPortrait(url, { x: 0, y: 0, size: 1 })).rejects.toThrow('zu groß')
    expect(close).toHaveBeenCalled()
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('nein') })
    await expect(cutPortrait(url, { x: 0, y: 0, size: 1 })).rejects.toThrow('nicht lesen')
  })
})
