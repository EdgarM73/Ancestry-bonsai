import { Kin } from './person-list'
import type { Box } from './print-layout'
import type { Person, Relationship } from './types'

export interface FanCell {
  /** Nach Kekule: Vater doppelte Nummer, Mutter eins mehr. */
  number: number
  /** 0 in der Mitte. */
  generation: number
  /** Fehlt bei einem leeren Feld. */
  personId?: string
  origin?: 'adoptive' | 'foster'
  /** Großelternlinie, von links gezählt. */
  branch?: number
  path: string
  /** Bogen am inneren Rand, zum Kind hin. */
  link: string
  /** Platz für den Text, um den Mittelpunkt des Fächers gedreht. */
  box: Box & { rotate: number }
  /** So viele Textzeilen passen hinein. */
  lines: number
}

export interface Fan {
  cells: FanCell[]
  width: number
  height: number
  center: { x: number; y: number }
  /** Belegte und mögliche Felder ohne die Mitte. */
  filled: number
  possible: number
}

export const fanGenerations = [3, 4, 5, 6, 7]
export const defaultFanGenerations = 4
/** 8 Punkt mit Zeilenabstand; in den Stilen steht dasselbe Maß. */
export const fanLineHeight = 12

/** Äußere Radien; die äußeren Ringe sind breiter, weil die Schrift dort zum Rand hin läuft. */
const radii = [70, 140, 200, 295, 395, 515, 620, 720]
/** Bis zu dieser Generation läuft die Schrift am Bogen entlang. */
const lastAlongArc = 2
const gap = 3
const edge = 2

const round = (value: number): number => Math.round(value * 100) / 100

/** Platz im Ringausschnitt mit der Mitte bei „middle“ Grad; 0 Grad liegt rechts, 90 oben. */
function textBox(generation: number, middle: number, halfAngle: number): Box & { rotate: number } {
  const outer = radii[generation] - gap
  if (generation === 0) return { x: -48, y: -46, width: 96, height: 44, rotate: 0 }
  const inner = radii[generation - 1] + gap
  const across = 2 * inner * Math.tan(halfAngle * Math.PI / 180) - 0.8
  if (generation <= lastAlongArc) {
    const top = Math.sqrt(outer ** 2 - (across / 2) ** 2)
    return { x: -across / 2, y: -top, width: across, height: top - inner, rotate: 90 - middle }
  }
  const end = Math.sqrt(outer ** 2 - (across / 2) ** 2)
  // Links ist die Schrift um 180 Grad gedreht, damit sie nie auf dem Kopf steht.
  return middle < 90
    ? { x: inner, y: -across / 2, width: end - inner, height: across, rotate: -middle }
    : { x: -end, y: -across / 2, width: end - inner, height: across, rotate: 180 - middle }
}

/** Die Ahnen als Halbkreis. „hidden“ nennt Personen, die weggelassen werden; ihre Linie endet dort. */
export function buildFan(
  rootId: string, people: Person[], relationships: Relationship[], generations: number, hidden: Set<string> = new Set()
): Fan {
  const kin = new Kin(people, relationships)
  const last = Math.min(Math.max(generations, 1), radii.length - 1)
  const center = { x: radii[last] + edge, y: radii[last] + edge }
  const at = (radius: number, degrees: number): string => {
    const angle = degrees * Math.PI / 180
    return `${round(center.x + radius * Math.cos(angle))} ${round(center.y - radius * Math.sin(angle))}`
  }
  const cells: FanCell[] = []
  let level: Array<Pick<FanCell, 'personId' | 'origin'>> = [{ personId: kin.byId.has(rootId) && !hidden.has(rootId) ? rootId : undefined }]
  for (let generation = 0; generation <= last; generation++) {
    const step = 180 / level.length
    level.forEach(({ personId, origin }, index) => {
      const [from, to] = [180 - index * step, 180 - (index + 1) * step]
      const [inner, outer] = [generation === 0 ? 0 : radii[generation - 1], radii[generation]]
      const box = textBox(generation, (from + to) / 2, step / 2)
      cells.push({
        number: level.length + index, generation, personId, origin,
        branch: generation < 2 ? undefined : Math.floor(index / (level.length / 4)),
        path: `M${at(inner, from)}L${at(outer, from)}A${outer} ${outer} 0 0 1 ${at(outer, to)}L${at(inner, to)}`
          + (inner ? `A${inner} ${inner} 0 0 0 ${at(inner, from)}` : '') + 'Z',
        link: inner ? `M${at(inner, from)}A${inner} ${inner} 0 0 1 ${at(inner, to)}` : '',
        box, lines: Math.floor(box.height / fanLineHeight)
      })
    })
    level = level.flatMap(({ personId }) => {
      const pair = personId ? kin.parentPair(personId).pair : []
      return [pair[0], pair[1]].map((parent) => !parent || hidden.has(parent.personId) ? {}
        : { personId: parent.personId, origin: parent.origin === 'birth' ? undefined : parent.origin })
    })
  }
  const ancestors = cells.slice(1)
  return {
    cells, center, width: 2 * center.x, height: center.y + edge,
    filled: ancestors.filter(({ personId }) => personId).length, possible: ancestors.length
  }
}
