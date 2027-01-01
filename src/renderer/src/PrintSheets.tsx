import { memo, useMemo, type ReactNode } from 'react'
import { frame, overlaps, pathBoxes, px, type Box, type PrintPlan } from '../../shared/print-layout'
import type { Portrait } from '../../shared/types'
import { PersonCardText } from './FamilyTree'
import { cardHeight, type TreeLayout } from './tree-layout'
import { toMillimetres } from './usePageSize'

const markLength = px(4)

const captionBox = (layout: TreeLayout): Box[] => layout.unconnectedY
  ? [{ x: 0, y: layout.unconnectedY - 32, width: 320, height: 20 }] : []

/** Alles, was auf dem Papier zu sehen ist; danach richtet sich, welche Blätter entfallen. */
export function treeContent(layout: TreeLayout): Box[] {
  return [
    ...layout.nodes.map(({ x, y }) => ({ x, y, width: layout.cardWidth, height: cardHeight })),
    ...layout.lines.flatMap(({ path }) => pathBoxes(path)),
    ...captionBox(layout)
  ]
}

/** Die Linie zu einem entfernten Partner verläuft unter den Karten, auch unter der letzten Reihe. */
export function treeSize(layout: TreeLayout, content: Box[]): { width: number; height: number } {
  const lineWidth = 3
  return {
    width: layout.width,
    height: content.reduce((height, box) => Math.max(height, box.y + box.height + (box.height < cardHeight ? lineWidth : 0)),
      layout.height)
  }
}

/** Nur was den Ausschnitt berührt: Sonst enthielte jedes Blatt den ganzen Baum. */
export const SheetTree = memo(function SheetTree(
  { layout, part, portraits }: { layout: TreeLayout; part: Box; portraits?: ReadonlyMap<string, Portrait> }
) {
  return (
    <>
      {layout.lines.filter(({ path }) => pathBoxes(path).some((box) => overlaps(box, part))).map((line) => (
        <path key={line.id} d={line.path} className={`tree-line ${line.type}`} />
      ))}
      {captionBox(layout).some((box) => overlaps(box, part)) && (
        <text x={0} y={layout.unconnectedY! - 16} className="tree-caption print-caption">Ohne Verbindung in dieser Ansicht</text>
      )}
      {layout.nodes.filter(({ x, y }) => overlaps({ x, y, width: layout.cardWidth, height: cardHeight }, part))
        .map(({ person, x, y }) => {
          const portrait = portraits?.get(person.id)
          return (
            <foreignObject key={person.id} x={x} y={y} width={layout.cardWidth} height={cardHeight}>
              <div className={portrait ? 'print-card with-portrait' : 'print-card'}>
                <PersonCardText person={person} portrait={portrait} />
              </div>
            </foreignObject>
          )
        })}
    </>
  )
})

/** Ecken des Bereichs, der beim Kleben übereinander liegt. */
function cornerMarks({ x, y, width, height }: Box): string {
  return [[x, y, 1, 1], [x + width, y, -1, 1], [x, y + height, 1, -1], [x + width, y + height, -1, -1]]
    .map(([left, top, right, down]) => `M${left + right * markLength} ${top}H${left}V${top + down * markLength}`).join('')
}

interface PrintSheetsProps {
  /** Zeichnet, was den Ausschnitt berührt. */
  draw: (part: Box) => ReactNode
  legend: string
  plan: PrintPlan
  title: string
  date: string
  people: number
}

export function PrintSheets({ draw, legend, plan, title, date, people }: PrintSheetsProps) {
  const { page, scale, sheets } = plan
  const trees = useMemo(() => sheets.map(({ part }) => draw(part)), [draw, sheets])
  const inner = page.width - 2 * frame.side
  return (
    <div className="print-sheets" role="region" aria-label="Vorschau">
      {sheets.map(({ part, row, column }, index) => {
        const width = part.width * scale
        const area = { x: (page.width - width) / 2, y: frame.top, width, height: part.height * scale }
        const footer = page.height - frame.side
        return (
          <svg key={`${row} ${column}`} className="print-sheet" role="img" aria-label={`Blatt ${index + 1} von ${sheets.length}`}
            width={`${toMillimetres(page.width)}mm`} height={`${toMillimetres(page.height)}mm`}
            viewBox={`0 0 ${page.width} ${page.height}`}>
            <foreignObject x={frame.side} y={frame.side} width={inner} height={px(8)}>
              <div className="print-title">{title}</div>
            </foreignObject>
            <svg {...area} viewBox={`${part.x} ${part.y} ${part.width} ${part.height}`}>{trees[index]}</svg>
            {sheets.length > 1 && <path d={cornerMarks(area)} className="print-mark" />}
            <text x={frame.side} y={footer - 14} className="print-note">
              {legend}
            </text>
            <text x={frame.side} y={footer} className="print-note">{date} · {people} {people === 1 ? 'Person' : 'Personen'}</text>
            {sheets.length > 1 && (
              <text x={page.width - frame.side} y={footer} textAnchor="end" className="print-note">
                {`Blatt ${index + 1} von ${sheets.length} · Reihe ${row}, Spalte ${column}`}
              </text>
            )}
          </svg>
        )
      })}
    </div>
  )
}
