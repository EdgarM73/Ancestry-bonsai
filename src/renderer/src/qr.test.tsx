import encodeQR from 'qr'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { invitationPath } from '../../shared/invitation'
import { formatPairingLink } from '../../shared/sync-place'
import { QrCode } from './QrCode'
import { readQr } from './QrScanner'

const token = 'aB3_-'.repeat(9).slice(0, 43)

/** Zeichnet das Bild so, wie es die Kamera sähe: aus dem erzeugten SVG, vergrößert und auf Wunsch gedreht. */
function photograph(text: string, scale: number, turned = false) {
  const svg = renderToStaticMarkup(<QrCode text={text} label="Test" />)
  const size = Number(svg.match(/viewBox="0 0 (\d+)/)![1])
  const width = size * scale
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  for (const [, x, y] of svg.matchAll(/M(\d+) (\d+)h1/g)) {
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < scale; dx++) {
        const [column, row] = [Number(x) * scale + dx, Number(y) * scale + dy]
        const at = turned ? column * width + (width - 1 - row) : row * width + column
        data.fill(30, at * 4, at * 4 + 3)
      }
    }
  }
  return { width, height: width, data }
}

it('liest, was die Seite zeichnet', () => {
  for (const text of [formatPairingLink('https://ancestry.example.org', token), `https://ancestry.example.org${invitationPath}${token}`]) {
    expect(readQr(photograph(text, 5))).toBe(text)
    expect(readQr(photograph(text, 7, true))).toBe(text)
  }
})

it('findet in einem Bild ohne Code nichts', () => {
  expect(readQr({ width: 200, height: 200, data: new Uint8ClampedArray(200 * 200 * 4).fill(200) })).toBeUndefined()
  expect(encodeQR('x', 'raw').length).toBeGreaterThan(20)
})
