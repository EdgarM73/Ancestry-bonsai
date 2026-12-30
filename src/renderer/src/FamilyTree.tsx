import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { formatLifeDates, shortenDate } from '../../shared/life-event'
import { displayName } from '../../shared/person-name'
import type { Person, Relationship } from '../../shared/types'
import { useFontScale } from './font-scale'
import { cardHeight, cardWidth, layoutFamilyTree, limitPeople, maxPeople } from './tree-layout'

const minScale = 0.05
const maxScale = 2
const readableScale = 0.6
/** Auf dem Handy passen so etwa zwei Karten nebeneinander. */
const narrowScale = 0.8
const padding = 40

interface FamilyTreeProps {
  people: Person[]
  relationships: Relationship[]
  selectedPersonId: string | null
  onSelect: (personId: string) => void
  onOpen: (personId: string) => void
}

/** Hält einen Punkt des Baums an einer Stelle des sichtbaren Bereichs fest. */
interface Anchor {
  treeX: number
  treeY: number
  viewX: number
  viewY: number
}

function limitScale(scale: number): number {
  return Math.min(maxScale, Math.max(minScale, scale))
}

/** Abstand und Mitte zweier Finger im sichtbaren Bereich. */
function fingers(element: HTMLElement, touches: TouchList) {
  const [first, second] = [touches[0], touches[1]]
  const bounds = element.getBoundingClientRect()
  return {
    distance: Math.max(1, Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)),
    x: (first.clientX + second.clientX) / 2 - bounds.left,
    y: (first.clientY + second.clientY) / 2 - bounds.top
  }
}

export function PersonCardText({ person }: { person: Person }) {
  return (
    <>
      <strong>{displayName(person)}</strong>
      {(person.birthDate || person.death) && (
        <span>{person.death ? formatLifeDates(person, shortenDate) : person.birthDate}</span>
      )}
    </>
  )
}

export function FamilyTree({ people, relationships, selectedPersonId, onSelect, onOpen }: FamilyTreeProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const anchor = useRef<Anchor | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const pinch = useRef<{ distance: number; scale: number; treeX: number; treeY: number } | null>(null)
  const [scale, setScale] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? narrowScale : 1)

  // Nur bei mehr als 500 Personen hängt der Ausschnitt von der Auswahl ab.
  const sectionStart = people.length > maxPeople ? selectedPersonId : null
  const layout = useMemo(() => layoutFamilyTree(
    limitPeople(people, relationships, sectionStart), relationships
  ), [people, relationships, sectionStart])

  const relatedIds = useMemo(() => new Set(relationships.flatMap((relationship) =>
    relationship.fromPersonId === selectedPersonId ? [relationship.toPersonId]
      : relationship.toPersonId === selectedPersonId ? [relationship.fromPersonId] : []
  )), [relationships, selectedPersonId])

  // Karten und Abstände wachsen mit der Schrift; sonst wäre der zweite Teil langer Namen abgeschnitten.
  const { probe, fontScale } = useFontScale()
  const contentWidth = layout.width * fontScale + 2 * padding
  const contentHeight = layout.height * fontScale + 2 * padding

  /** Punkt des Baums unter einer Stelle des sichtbaren Bereichs. */
  function treePoint(element: HTMLElement, x: number, y: number) {
    // Ein schmaler Baum steht mittig; dieser Rand gehört nicht zum Baum.
    const margin = Math.max(0, (element.clientWidth - contentWidth * scale) / 2)
    return { treeX: (element.scrollLeft + x - margin) / scale, treeY: (element.scrollTop + y) / scale }
  }

  function startPinch(element: HTMLElement, touches: TouchList) {
    const { distance, x, y } = fingers(element, touches)
    pinch.current = { distance, scale, ...treePoint(element, x, y) }
  }

  function movePinch(element: HTMLElement, touches: TouchList) {
    if (!pinch.current) return
    const { distance, x, y } = fingers(element, touches)
    const { treeX, treeY } = pinch.current
    const next = limitScale(pinch.current.scale * distance / pinch.current.distance)
    if (next === scale) {
      element.scrollLeft = treeX * scale - x
      element.scrollTop = treeY * scale - y
      return
    }
    anchor.current = { treeX, treeY, viewX: x, viewY: y }
    setScale(next)
  }

  function zoomTo(nextScale: number, viewX?: number, viewY?: number) {
    const element = viewport.current
    if (!element) return
    const x = viewX ?? element.clientWidth / 2
    const y = viewY ?? element.clientHeight / 2
    anchor.current = { ...treePoint(element, x, y), viewX: x, viewY: y }
    setScale(limitScale(nextScale))
  }

  function showAll() {
    const element = viewport.current
    if (!element) return
    anchor.current = { treeX: 0, treeY: 0, viewX: 0, viewY: 0 }
    setScale(Math.min(1, Math.max(minScale,
      Math.min(element.clientWidth / contentWidth, element.clientHeight / contentHeight))))
  }

  function centerPerson(personId: string | null) {
    const element = viewport.current
    const node = layout.nodes.find((entry) => entry.person.id === personId)
    if (!element || !node) return
    element.scrollLeft = ((node.x + cardWidth / 2) * fontScale + padding) * scale - element.clientWidth / 2
    element.scrollTop = ((node.y + cardHeight / 2) * fontScale + padding) * scale - element.clientHeight / 2
  }

  function showSelection() {
    const element = viewport.current
    const node = layout.nodes.find((entry) => entry.person.id === selectedPersonId)
    if (!element || !node) return
    if (scale >= readableScale) {
      centerPerson(selectedPersonId)
      return
    }
    anchor.current = {
      treeX: (node.x + cardWidth / 2) * fontScale + padding,
      treeY: (node.y + cardHeight / 2) * fontScale + padding,
      viewX: element.clientWidth / 2,
      viewY: element.clientHeight / 2
    }
    setScale(1)
  }

  useLayoutEffect(() => {
    const element = viewport.current
    if (!element || !anchor.current) return
    const { treeX, treeY, viewX, viewY } = anchor.current
    anchor.current = null
    element.scrollLeft = treeX * scale - viewX
    element.scrollTop = treeY * scale - viewY
  }, [scale])

  // Nach einem neuen Layout bei der ausgewählten oder der am stärksten vernetzten Person beginnen.
  useLayoutEffect(() => {
    const shown = new Set(layout.nodes.map((node) => node.person.id))
    if (selectedPersonId && shown.has(selectedPersonId)) {
      centerPerson(selectedPersonId)
      return
    }
    const counts = new Map<string, number>()
    for (const { fromPersonId, toPersonId } of relationships) {
      for (const id of [fromPersonId, toPersonId]) {
        if (shown.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
      }
    }
    const [start] = [...counts].sort((left, right) => right[1] - left[1])
    centerPerson(start?.[0] ?? layout.nodes[0]?.person.id ?? null)
  }, [layout, fontScale])

  // React registriert Mausrad-Ereignisse passiv; zum Zoomen muss der Bildlauf unterbunden werden.
  const zoomRef = useRef(zoomTo)
  zoomRef.current = zoomTo
  const scaleRef = useRef(scale)
  scaleRef.current = scale
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const bounds = element.getBoundingClientRect()
      zoomRef.current(
        scaleRef.current * Math.exp(-event.deltaY * 0.002),
        event.clientX - bounds.left, event.clientY - bounds.top
      )
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  // Zwei Finger zoomen den Baum statt der ganzen Seite; auch dafür darf das Ereignis nicht passiv sein.
  const pinchRef = useRef({ startPinch, movePinch })
  pinchRef.current = { startPinch, movePinch }
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const onStart = (event: TouchEvent) => {
      if (event.touches.length === 2) pinchRef.current.startPinch(element, event.touches)
      else pinch.current = null
    }
    const onMove = (event: TouchEvent) => {
      if (event.touches.length !== 2) return
      if (event.cancelable) event.preventDefault()
      pinchRef.current.movePinch(element, event.touches)
    }
    const onEnd = () => {
      pinch.current = null
    }
    element.addEventListener('touchstart', onStart, { passive: true })
    element.addEventListener('touchmove', onMove, { passive: false })
    element.addEventListener('touchend', onEnd)
    element.addEventListener('touchcancel', onEnd)
    return () => {
      element.removeEventListener('touchstart', onStart)
      element.removeEventListener('touchmove', onMove)
      element.removeEventListener('touchend', onEnd)
      element.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === '+') zoomTo(scale * 1.25)
    else if (event.key === '-') zoomTo(scale / 1.25)
    else if (event.key === '0') showAll()
    else return
    event.preventDefault()
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    // Touch verschiebt bereits über den normalen Bildlauf.
    if (event.pointerType === 'touch' || event.button !== 0) return
    if ((event.target as Element).closest('button')) return
    const element = event.currentTarget
    drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop }
    element.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    event.currentTarget.scrollLeft = drag.current.left - (event.clientX - drag.current.x)
    event.currentTarget.scrollTop = drag.current.top - (event.clientY - drag.current.y)
  }

  function endDrag() {
    drag.current = null
  }

  return (
    <>
      <span ref={probe} className="font-probe" aria-hidden="true">M</span>
      <div className="tree-zoom" role="group" aria-label="Darstellung">
        <button type="button" aria-label="Verkleinern" onClick={() => zoomTo(scale / 1.25)}>−</button>
        <output className="wide-only" aria-label="Zoomstufe">{Math.round(scale * 100)} %</output>
        <button type="button" aria-label="Vergrößern" onClick={() => zoomTo(scale * 1.25)}>+</button>
        <button type="button" onClick={showAll}>Ganzer Baum</button>
        <button type="button" className="wide-only" onClick={() => zoomTo(1)}>100 %</button>
        <button type="button" disabled={!selectedPersonId} onClick={showSelection}>
          Zur Auswahl
        </button>
      </div>
      <div
        ref={viewport}
        className="tree-canvas"
        role="region"
        aria-label="Stammbaum, verschiebbar mit den Pfeiltasten, Zoom mit Plus und Minus"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <svg
          width={contentWidth * scale}
          height={contentHeight * scale}
          viewBox={`${-padding} ${-padding} ${contentWidth} ${contentHeight}`}
        >
          {[false, true].map((highlighted) => layout.lines
            .filter((line) => highlighted === (selectedPersonId !== null && line.personIds.includes(selectedPersonId)))
            .map((line) => (
              <path
                key={line.id}
                d={line.path}
                transform={fontScale === 1 ? undefined : `scale(${fontScale})`}
                className={`tree-line ${line.type} ${highlighted ? 'highlighted' : ''}`}
              />
            )))}
          {layout.unconnectedY !== undefined && layout.unconnectedY > 0 && (
            <text x={0} y={(layout.unconnectedY - 16) * fontScale} className="tree-caption">Ohne Verbindung in dieser Ansicht</text>
          )}
          {layout.nodes.map(({ person, x, y }) => (
            <foreignObject key={person.id} x={x * fontScale} y={y * fontScale}
              width={cardWidth * fontScale} height={cardHeight * fontScale}>
              <button
                type="button"
                className={`person-card ${selectedPersonId === person.id ? 'selected' : ''} ${
                  relatedIds.has(person.id) ? 'related' : ''}`}
                aria-pressed={selectedPersonId === person.id}
                title={[displayName(person), formatLifeDates(person)].filter(Boolean).join(', ')}
                onClick={() => onSelect(person.id)}
                onDoubleClick={() => onOpen(person.id)}
              >
                <PersonCardText person={person} />
              </button>
            </foreignObject>
          ))}
        </svg>
      </div>
      <p className="tree-hint">
        Ziehen zum Verschieben, Strg + Mausrad zum Zoomen. Durchgezogene Linien: Eltern und Kinder;
        gestrichelt: Partnerschaft; gepunktet: Adoptiv- oder Pflegebeziehung.
      </p>
      {people.length > maxPeople && (
        <p role="status">
          Es werden {maxPeople} von {people.length} Personen angezeigt, beginnend bei der ausgewählten Person.
        </p>
      )}
    </>
  )
}
