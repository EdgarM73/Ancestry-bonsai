import { withoutExtraData } from '../../shared/jpeg'
import { maxPortraitBytes } from '../../shared/media'
import type { MediaRegion } from '../../shared/types'
import type { Point } from './region'

/** x, y: Anteil von Breite und Höhe; size: Anteil der kürzeren Seite. Wie im Typ „Portrait“. */
export interface Square { x: number; y: number; size: number }

interface Size { width: number; height: number }

/** So groß wird das gespeicherte Porträt. */
const edge = 160
const step = 0.02
const round = (value: number): number => Number(value.toFixed(6))
const within = (value: number, from: number, to: number): number => Math.min(Math.max(value, from), to)

/** Macht aus Bildpunkten Anteile und hält das Quadrat im Bild. */
function square(left: number, top: number, side: number, { width, height }: Size): Square {
  const short = Math.min(width, height)
  const inside = Math.min(side, short)
  return {
    x: round(within(left, 0, width - inside) / width),
    y: round(within(top, 0, height - inside) / height),
    size: round(inside / short)
  }
}

/** Vorschlag: um die Markierung der Person, sonst mittig. Bleibt im Bild. */
export function startSquare(image: Size, mark?: MediaRegion): Square {
  const { width, height } = image
  const short = Math.min(width, height)
  const side = Math.min(short, mark ? Math.max(mark.width * width, mark.height * height) : 0.8 * short)
  const [x, y] = mark ? [(mark.x + mark.width / 2) * width, (mark.y + mark.height / 2) * height] : [width / 2, height / 2]
  return square(x - side / 2, y - side / 2, side, image)
}

/** Quadrat vom Anfangspunkt in Richtung des Zeigers, höchstens bis zum Rand. */
export function squareFrom(start: Point, end: Point, box: Size): Square {
  const from = { x: within(start.x, 0, box.width), y: within(start.y, 0, box.height) }
  const [right, down] = [end.x >= from.x, end.y >= from.y]
  const side = Math.min(
    Math.max(Math.abs(end.x - from.x), Math.abs(end.y - from.y)),
    right ? box.width - from.x : from.x, down ? box.height - from.y : from.y)
  return square(right ? from.x : from.x - side, down ? from.y : from.y - side, side, box)
}

const directions: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
}

/** Verschieben oder, mit „resize“, vergrößern um 2 Prozent der kürzeren Seite; bleibt im Bild. */
export function nudgeSquare(current: Square, key: string, resize: boolean, image: Size): Square {
  const direction = directions[key]
  if (!direction) return current
  const [dx, dy] = direction
  const { width, height } = image
  const short = Math.min(width, height)
  const [left, top, side] = [current.x * width, current.y * height, current.size * short]
  if (!resize) return square(left + dx * step * short, top + dy * step * short, side, image)
  // Rechts und unten größer, links und oben kleiner; die linke obere Ecke bleibt.
  const size = within(side + (dx + dy) * step * short, step * short, Math.min(width - left, height - top))
  return square(left, top, size, image)
}

/** Der Ausschnitt in Bildpunkten des Bildes. */
export function cropOf({ x, y, size }: Square, { width, height }: Size): { left: number; top: number; side: number } {
  return { left: Math.round(x * width), top: Math.round(y * height), side: Math.round(size * Math.min(width, height)) }
}

/** Liest die Data-URL selbst; „fetch“ erlaubt die Sicherheitsregel des Servers nicht. */
function blobOf(url: string): Blob {
  const [head, encoded] = url.split(',')
  const binary = atob(encoded ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) })
}

/** JPEG mit 160 Bildpunkten und höchstens 15 KB als Data-URL. */
export async function cutPortrait(url: string, selected: Square): Promise<string> {
  const image = await Promise.resolve().then(() => createImageBitmap(blobOf(url))).catch(() => {
    throw new Error('Dieses Bild kann die App nicht lesen.')
  })
  try {
    const canvas = new OffscreenCanvas(edge, edge)
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, edge, edge)
    const { left, top, side } = cropOf(selected, image)
    context.drawImage(image, left, top, side, side, 0, 0, edge, edge)
    for (const quality of [0.85, 0.7, 0.55, 0.4, 0.25]) {
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
      if (blob.type !== 'image/jpeg') break
      const bytes = withoutExtraData(new Uint8Array(await blob.arrayBuffer()))
      if (bytes.length <= maxPortraitBytes) return `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`
    }
    throw new Error('Das Porträt ist zu groß.')
  } finally {
    image.close()
  }
}
