import type { Point } from './ZoomCanvas'

/** Ausschnitt der Karte in Karteneinheiten (Längengraden): Mitte und Breite. */
export interface MapView extends Point { span: number }
export interface Size { width: number; height: number }
export interface Box { left: number; right: number; top: number; bottom: number }

export const minSpan = 0.3
export const maxSpan = 360
/** Ein einzelner Ort soll mit seiner Umgebung erscheinen. */
const singleSpan = 6
const europe: MapView = { x: 12, y: -58, span: 60 }

const between = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value))

export const limitView = ({ x, y, span }: MapView): MapView =>
  ({ x: between(x, -180, 180), y: between(y, -180, 180), span: between(span, minSpan, maxSpan) })

/** Alle Punkte mit etwas Rand. */
export function fitView(points: Point[], { width, height }: Size): MapView {
  if (points.length === 0) return europe
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const needed = Math.max(right - left, (bottom - top) * width / height) * 1.2
  return limitView({ x: (left + right) / 2, y: (top + bottom) / 2, span: Math.max(needed, singleSpan) })
}

/** Vergrößert um „factor“; die Stelle „at“ (Bildpunkte im Ausschnitt) bleibt stehen. */
export function zoomView({ x, y, span }: MapView, factor: number, at: Point, { width, height }: Size): MapView {
  const next = between(span / factor, minSpan, maxSpan)
  const shift = (span - next) / width
  return limitView({ x: x + (at.x - width / 2) * shift, y: y + (at.y - height / 2) * shift, span: next })
}

export function panView({ x, y, span }: MapView, dx: number, dy: number, { width }: Size): MapView {
  const unit = span / width
  return limitView({ x: x - dx * unit, y: y - dy * unit, span })
}

/** Die Fläche einer Beschriftung ab ihrem Anfang auf der Grundlinie; die Breite ist geschätzt. */
const labelBox = ({ text, x, y }: Point & { text: string }, size: number): Box =>
  ({ left: x, right: x + text.length * size * 0.6, top: y - size, bottom: y + size * 0.25 })

/** Rechts neben der Marke; fehlt dort der Platz, links davon. */
export function labelStart(x: number, radius: number, text: string, size: number, width: number): number {
  const right = x + radius + 3
  return right + text.length * size * 0.6 <= width ? right : x - radius - 3 - text.length * size * 0.6
}

const overlap = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** Behält von vorn nach hinten, was nichts Früheres verdeckt. */
export function placeLabels<Label extends Point & { text: string }>(labels: Label[], size: number, taken: Box[] = []): Label[] {
  const boxes = [...taken]
  return labels.filter((label) => {
    const box = labelBox(label, size)
    if (boxes.some((other) => overlap(box, other))) return false
    boxes.push(box)
    return true
  })
}
