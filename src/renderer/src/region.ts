import type { MediaRegion } from '../../shared/types'

export interface Point { x: number; y: number }

/** Beim Start der Tastatur- oder Mausbedienung steht ein Rechteck in der Mitte. */
export const startRegion: MediaRegion = { x: 0.35, y: 0.35, width: 0.3, height: 0.3 }

const step = 0.02
const round = (value: number): number => Number(value.toFixed(6))
const within = (value: number, from: number, to: number): number => round(Math.min(Math.max(value, from), to))

/** Rechteck als Anteil des Bildes aus zwei Punkten, auf das Bild begrenzt. */
export function regionFrom(start: Point, end: Point, box: { width: number; height: number }): MediaRegion {
  const [left, right] = [start.x, end.x].map((x) => within(x / box.width, 0, 1)).sort((a, b) => a - b)
  const [top, bottom] = [start.y, end.y].map((y) => within(y / box.height, 0, 1)).sort((a, b) => a - b)
  return { x: left, y: top, width: round(right - left), height: round(bottom - top) }
}

const directions: Record<string, [number, number]> = {
  ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]
}

/** Verschieben oder, mit „resize“, vergrößern um 2 Prozent; bleibt im Bild. */
export function nudge(region: MediaRegion, key: string, resize: boolean): MediaRegion {
  const direction = directions[key]
  if (!direction) return region
  const [dx, dy] = direction
  const { x, y, width, height } = region
  return resize
    ? { x, y, width: within(width + dx, step, 1 - x), height: within(height + dy, step, 1 - y) }
    : { x: within(x + dx, 0, 1 - width), y: within(y + dy, 0, 1 - height), width, height }
}
