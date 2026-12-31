/** Teilt den Baum für den Ausdruck in Blätter auf. Alle Maße in CSS-Pixeln, 96 je Zoll. */
export type Paper = 'A4' | 'A3'
/** Auf ein Blatt, lesbar auf mehrere Blätter oder ein einziges Blatt in passender Größe. */
export type PrintSize = 'fit' | 'tiles' | 'large'

export interface Box { x: number; y: number; width: number; height: number }

export interface Sheet {
  /** Ausschnitt des Baums in dessen eigenen Maßen. */
  part: Box
  /** Lage im Raster, ab 1. */
  row: number
  column: number
}

export interface PrintPlan {
  page: { width: number; height: number }
  landscape: boolean
  /** 1 entspricht der Größe am Bildschirm. */
  scale: number
  sheets: Sheet[]
}

interface Size { width: number; height: number }

export const px = (millimetres: number): number => millimetres * 96 / 25.4

/** Darunter ist die Schrift kleiner als etwa 6 Punkt. */
export const readableScale = 0.6
/** Ab so vielen Blättern rät die App zu einem kleineren Ausschnitt. */
export const manySheets = 20
/** Ränder um den Baum: 10 mm, oben für den Titel und unten für die Fußzeile je 10 mm mehr. */
export const frame = { side: px(10), top: px(20), bottom: px(20) }

const overlap = px(10)
/** Viele Programme zeigen größere PDF-Seiten nicht richtig an. */
const longestEdge = px(5080)
/** Schmaler passte die Fußzeile nicht darunter. */
const smallestWidth = px(190)
const tolerance = 0.01
const papers: Record<Paper, Size> = {
  A4: { width: px(210), height: px(297) },
  A3: { width: px(297), height: px(420) }
}

function pageOf(paper: Paper, landscape: boolean): Size {
  const { width, height } = papers[paper]
  return landscape ? { width: height, height: width } : { width, height }
}

const inside = (page: Size): Size =>
  ({ width: page.width - 2 * frame.side, height: page.height - frame.top - frame.bottom })

const fitting = (tree: Size, area: Size, largest = 1): number =>
  Math.min(largest, area.width / tree.width, area.height / tree.height)

const whole = (tree: Size): Sheet[] => [{ part: { x: 0, y: 0, ...tree }, row: 1, column: 1 }]

/** „largest“ über 1 vergrößert, bis das Blatt gefüllt ist. */
export function fitOnePage(tree: Size, paper: Paper, largest = 1): PrintPlan {
  const [wide, tall] = [true, false].map((landscape): PrintPlan => {
    const page = pageOf(paper, landscape)
    return { page, landscape, scale: fitting(tree, inside(page), largest), sheets: whole(tree) }
  })
  return tall.scale > wide.scale ? tall : wide
}

const countTiles = (length: number, tile: number): number =>
  length <= tile + tolerance ? 1 : Math.ceil((length - overlap - tolerance) / (tile - overlap))

function splitPages(tree: Size, content: Box[], paper: Paper): PrintPlan {
  const [wide, tall] = [true, false].map((landscape): PrintPlan => {
    const page = pageOf(paper, landscape)
    const tile = inside(page)
    const sheets: Sheet[] = []
    for (let row = 0; row < countTiles(tree.height, tile.height); row++) {
      for (let column = 0; column < countTiles(tree.width, tile.width); column++) {
        const part = { x: column * (tile.width - overlap), y: row * (tile.height - overlap), ...tile }
        if (content.some((box) => overlaps(box, part))) sheets.push({ part, row: row + 1, column: column + 1 })
      }
    }
    return { page, landscape, scale: 1, sheets }
  })
  return tall.sheets.length < wide.sheets.length ? tall : wide
}

const wholeMillimetres = (pixels: number): number => px(Math.ceil(pixels * 25.4 / 96 - tolerance))

function oneLargePage(tree: Size): PrintPlan {
  const scale = fitting(tree, inside({ width: longestEdge, height: longestEdge }))
  // Ganze Millimeter: Eine gerundete Seite, die kleiner als ihr Inhalt ist, ergäbe ein zweites, leeres Blatt.
  const page = {
    width: wholeMillimetres(Math.max(smallestWidth, tree.width * scale) + 2 * frame.side),
    height: wholeMillimetres(tree.height * scale + frame.top + frame.bottom)
  }
  return { page, landscape: page.width >= page.height, scale, sheets: whole(tree) }
}

/** „content“ sind Karten und Linien; Blätter ohne Inhalt entfallen. */
export function planPrint(tree: Size, content: Box[], paper: Paper, size: PrintSize): PrintPlan {
  if (size === 'large') return oneLargePage(tree)
  return size === 'fit' ? fitOnePage(tree, paper) : splitPages(tree, content, paper)
}

export function suggestSize(tree: Size, paper: Paper): 'fit' | 'tiles' {
  return fitOnePage(tree, paper).scale >= readableScale ? 'fit' : 'tiles'
}

/** Die Rechtecke eines Linienpfads aus „tree-layout“, je Teilstrecke eines. */
export function pathBoxes(path: string): Box[] {
  const boxes: Box[] = []
  let [x, y] = [0, 0]
  for (const [, command, values] of path.matchAll(/([MHVhv])([^MHVhv]*)/g)) {
    const [first, second] = values.trim().split(/[\s,]+/).map(Number)
    const [fromX, fromY] = [x, y]
    if (command === 'M') [x, y] = [first, second]
    else if (command === 'H') x = first
    else if (command === 'h') x += first
    else if (command === 'V') y = first
    else y += first
    if (command !== 'M') {
      boxes.push({ x: Math.min(x, fromX), y: Math.min(y, fromY), width: Math.abs(x - fromX), height: Math.abs(y - fromY) })
    }
  }
  return boxes
}

export function overlaps(left: Box, right: Box): boolean {
  return left.x <= right.x + right.width && right.x <= left.x + left.width
    && left.y <= right.y + right.height && right.y <= left.y + left.height
}
