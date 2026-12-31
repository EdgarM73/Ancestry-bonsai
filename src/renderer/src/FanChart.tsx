import type { CSSProperties, ReactNode } from 'react'
import type { Fan, FanCell } from '../../shared/fan-chart'
import { formatLifeDates, shortenDate } from '../../shared/life-event'
import { displayName } from '../../shared/person-name'
import type { Person } from '../../shared/types'
import { useFontScale } from './font-scale'
import { ZoomCanvas, type Point } from './ZoomCanvas'

/** Am Bildschirm größer als auf dem Papier. */
const screenScale = 1.25

const generationNames = ['Mitte', 'Eltern', 'Großeltern', 'Urgroßeltern']
const nameOf = (generation: number): string => generationNames[generation] ?? `${generation}. Ahnengeneration`

interface FanDrawingProps {
  fan: Fan
  people: Map<string, Person>
  scale?: number
  selectedPersonId?: string | null
  /** Fehlt auf dem Papier. */
  onSelect?: (personId: string) => void
  onOpen?: (personId: string) => void
}

function CellText({ person, lines }: { person: Person; lines: number }) {
  const dates = lines > 1 ? formatLifeDates(person, shortenDate) : ''
  const nameLines = lines - (dates ? 1 : 0)
  return (
    <>
      <strong className={nameLines > 1 ? undefined : 'one-line'}
        style={nameLines > 1 ? { WebkitLineClamp: nameLines } as CSSProperties : undefined}>{displayName(person)}</strong>
      {dates && <span className="one-line">{dates}</span>}
    </>
  )
}

/** Bildschirm und Papier zeichnen dieselben Felder. */
export function FanDrawing({ fan, people, scale = 1, selectedPersonId, onSelect, onOpen }: FanDrawingProps) {
  const zoom = scale === 1 ? undefined : `scale(${scale})`
  const isSelected = ({ personId }: FanCell): boolean => personId !== undefined && personId === selectedPersonId
  const generations = [...new Set(fan.cells.map(({ generation }) => generation))]

  function renderText(cell: FanCell, person: Person): ReactNode {
    const { x, y, width, height, rotate } = cell.box
    const origin = cell.origin && (cell.origin === 'adoptive' ? 'adoptiert' : 'Pflege')
    const title = [`Nr. ${cell.number}`, displayName(person), formatLifeDates(person), origin].filter(Boolean).join(', ')
    return (
      <foreignObject x={x * scale} y={y * scale} width={width * scale} height={height * scale}
        transform={`translate(${fan.center.x * scale} ${fan.center.y * scale}) rotate(${rotate})`}>
        {onSelect ? (
          <button type="button" className="fan-name" aria-pressed={isSelected(cell)} aria-label={title} title={title}
            onClick={() => onSelect(person.id)} onDoubleClick={() => onOpen?.(person.id)}>
            <CellText person={person} lines={cell.lines} />
          </button>
        ) : <div className="fan-name"><CellText person={person} lines={cell.lines} /></div>}
      </foreignObject>
    )
  }

  return (
    <>
      <g transform={zoom} aria-hidden="true">
        {fan.cells.map((cell) => {
          const { number, personId, branch, path } = cell
          const color = personId ? branch === undefined ? 'middle' : `branch-${branch}` : 'empty'
          return (
            <path key={number} d={path} className={`fan-cell ${color} ${isSelected(cell) ? 'selected' : ''}`}
              onClick={personId && onSelect ? () => onSelect(personId) : undefined}
              onDoubleClick={personId && onOpen ? () => onOpen(personId) : undefined} />
          )
        })}
        {/* Eigene Umrisse: Ein umsortiertes Feld würde neu erzeugt, und ein Doppelklick ginge ins Leere. */}
        {fan.cells.filter(isSelected).map(({ number, path }) => <path key={number} d={path} className="fan-outline" />)}
        {fan.cells.filter(({ origin }) => origin).map(({ number, link }) => <path key={number} d={link} className="fan-link" />)}
      </g>
      {generations.map((generation) => {
        const cells = fan.cells.filter((cell) => cell.generation === generation)
        const filled = cells.filter(({ personId }) => personId && people.has(personId))
        return filled.length > 0 && (
          <g key={generation} role="list" aria-label={generation === 0 ? nameOf(0) : `${nameOf(generation)}, ${filled.length} von ${cells.length} erfasst`}>
            {filled.map((cell) => <g key={cell.number} role="listitem">{renderText(cell, people.get(cell.personId!)!)}</g>)}
          </g>
        )
      })}
    </>
  )
}

interface FanChartProps {
  fan: Fan
  people: Map<string, Person>
  selectedPersonId: string | null
  onSelect: (personId: string) => void
  onOpen: (personId: string) => void
}

export function FanChart({ fan, people, selectedPersonId, onSelect, onOpen }: FanChartProps) {
  const { probe, fontScale } = useFontScale()
  const scale = screenScale * fontScale
  /** Mitte des Felds, in dem die Person zuerst vorkommt. */
  const pointOf = (personId: string | null): Point | null => {
    const box = fan.cells.find((cell) => cell.personId !== undefined && cell.personId === personId)?.box
    if (!box) return null
    const turn = box.rotate * Math.PI / 180
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    return {
      x: (fan.center.x + x * Math.cos(turn) - y * Math.sin(turn)) * scale,
      y: (fan.center.y + x * Math.sin(turn) + y * Math.cos(turn)) * scale
    }
  }
  return (
    <>
      <span ref={probe} className="font-probe" aria-hidden="true">M</span>
      <ZoomCanvas width={fan.width * scale} height={fan.height * scale} label="Fächer der Ahnen" wholeLabel="Ganzer Fächer"
        layout={fan} start={() => ({ x: fan.center.x * scale, y: (fan.center.y - 100) * scale })} startWhole
        selection={pointOf(selectedPersonId)} hasSelection={pointOf(selectedPersonId) !== null}>
        <FanDrawing fan={fan} people={people} scale={scale} selectedPersonId={selectedPersonId} onSelect={onSelect} onOpen={onOpen} />
      </ZoomCanvas>
      <p className="tree-hint">
        Ziehen zum Verschieben, Strg + Mausrad zum Zoomen. Väter stehen links, Mütter rechts. Leere Felder: nicht erfasst;
        gepunkteter Bogen: Adoptiv- oder Pflegebeziehung.
      </p>
    </>
  )
}
