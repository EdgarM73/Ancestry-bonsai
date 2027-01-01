import { describe, expect, it } from 'vitest'
import { extraDataIn, withoutExtraData } from './jpeg'

const bytes = (...parts: Array<number[] | string>): number[] =>
  parts.flatMap((part) => typeof part === 'string' ? [...part].map((character) => character.charCodeAt(0)) : part)
const segment = (marker: number, content: number[]): number[] => [0xff, marker, 0, content.length + 2, ...content]
const start = [0xff, 0xd8]
const jfif = segment(0xe0, bytes('JFIF\0', [1, 1, 0, 0, 1, 0, 1, 0, 0]))
const tables = segment(0xdb, [0, 1, 2])
const scan = [...segment(0xda, [0]), 1, 0xff, 0x00, 2, 0xff, 0xd0, 3]
const end = [0xff, 0xd9]
const jpeg = (...parts: number[][]): Uint8Array => new Uint8Array([...start, ...parts.flat(), ...end])

describe('extraDataIn', () => {
  it('nimmt an, was beim Neuzeichnen entsteht', () => {
    expect(extraDataIn(jpeg(jfif, tables, scan))).toBeUndefined()
    const profile = segment(0xe2, bytes('ICC_PROFILE\0', [1, 1, 5, 5]))
    expect(extraDataIn(jpeg(jfif, profile, tables, scan))).toBeUndefined()
  })

  it('nimmt mehrere Bilddurchgänge und Füllbytes an', () => {
    expect(extraDataIn(jpeg(jfif, scan, [0xff], tables, scan))).toBeUndefined()
  })

  it.each([
    ['Exif', segment(0xe1, bytes('Exif\0\0', [1, 2]))],
    ['XMP', segment(0xe1, bytes('http://ns.adobe.com/xap/1.0/\0<x/>'))],
    ['IPTC', segment(0xed, bytes('Photoshop 3.0\0'))],
    ['Kommentar', segment(0xfe, bytes('Ulm'))],
    ['MPF', segment(0xe2, bytes('MPF\0', [0]))],
    ['Vorschaubild', segment(0xe0, bytes('JFXX\0', [0x10, 0xff, 0xd8, 0xff, 0xd9]))]
  ])('lehnt %s ab', (_name, extra) => {
    expect(extraDataIn(jpeg(jfif, extra, tables, scan))).toBeTruthy()
    // Auch zwischen zwei Durchgängen.
    expect(extraDataIn(jpeg(jfif, scan, extra, scan))).toBeTruthy()
  })

  it('lehnt Daten hinter dem Bildende ab', () => {
    expect(extraDataIn(new Uint8Array([...jpeg(jfif, scan), 0, 1]))).toBeTruthy()
  })

  it('lehnt Unvollständiges und anderes ab', () => {
    expect(extraDataIn(new Uint8Array([...start, ...jfif, ...scan]))).toBeTruthy()
    expect(extraDataIn(new Uint8Array([...start, 0xff, 0xe0, 0xff, 0xff]))).toBeTruthy()
    expect(extraDataIn(new Uint8Array([...start, 7, 7, 7]))).toBeTruthy()
    expect(extraDataIn(new Uint8Array([1, 2, 3]))).toBeTruthy()
  })
})

describe('withoutExtraData', () => {
  const profile = segment(0xe2, bytes('ICC_PROFILE\0', [1, 1, 5, 5]))
  const clean = jpeg(jfif, profile, tables, scan, tables, scan)

  // Safari schreibt beim Neuzeichnen selbst einen Exif-Abschnitt.
  it('lässt das Bild übrig, ohne alles andere', () => {
    const extras = [segment(0xe1, bytes('Exif\0\0', [1, 2])), segment(0xed, bytes('Photoshop 3.0\0')), segment(0xfe, bytes('Ulm'))]
    const dirty = jpeg(jfif, extras[0], profile, extras[1], tables, scan, extras[2], tables, scan)
    expect(withoutExtraData(new Uint8Array([...dirty, 1, 2]))).toEqual(clean)
  })

  it('ändert ein sauberes Bild nicht, auch nicht mit Füllbytes', () => {
    expect(withoutExtraData(clean)).toEqual(clean)
    expect(extraDataIn(withoutExtraData(jpeg(jfif, scan, [0xff], tables, scan)))).toBeUndefined()
  })

  it('lässt Unlesbares, wie es ist, damit der Server es ablehnt', () => {
    for (const broken of [new Uint8Array([1, 2, 3]), new Uint8Array([...start, ...jfif, ...scan])]) {
      expect(withoutExtraData(broken)).toEqual(broken)
    }
  })
})
