import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'

const minScale = 0.05
const maxScale = 2
const readableScale = 0.6
/** Auf dem Handy passen so etwa zwei Karten nebeneinander. */
const narrowScale = 0.8
const padding = 40
const narrowWindow = 768
/** Erst ab dieser Strecke wird aus einem Klick ein Ziehen. */
const dragStart = 4

export interface Point { x: number; y: number }

interface ZoomCanvasProps {
  /** Größe der Zeichnung ohne Rand. */
  width: number
  height: number
  label: string
  /** Beschriftung der Schaltfläche, die alles zeigt. */
  wholeLabel: string
  /** Ändert sich dieser Wert oder die Größe, beginnt die Ansicht neu bei „start“. */
  layout: unknown
  start: () => Point | null
  /** Auf breiten Fenstern zu Beginn alles zeigen. */
  startWhole?: boolean
  /** Lage der ausgewählten Person; null, wenn sie hier fehlt. */
  selection: Point | null
  hasSelection: boolean
  children: ReactNode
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

/** Verschieben und Zoomen mit Maus, Fingern und Tastatur. */
export function ZoomCanvas(props: ZoomCanvasProps) {
  const { width, height, layout, selection } = props
  const viewport = useRef<HTMLDivElement>(null)
  const anchor = useRef<Anchor | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const pinch = useRef<{ distance: number; scale: number; treeX: number; treeY: number } | null>(null)
  const [scale, setScale] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < narrowWindow ? narrowScale : 1)

  const contentWidth = width + 2 * padding
  const contentHeight = height + 2 * padding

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

  function center(point: Point | null) {
    const element = viewport.current
    if (!element || !point) return
    element.scrollLeft = (point.x + padding) * scale - element.clientWidth / 2
    element.scrollTop = (point.y + padding) * scale - element.clientHeight / 2
  }

  function showSelection() {
    const element = viewport.current
    if (!element || !selection) return
    if (scale >= readableScale) {
      center(selection)
      return
    }
    anchor.current = {
      treeX: selection.x + padding, treeY: selection.y + padding,
      viewX: element.clientWidth / 2, viewY: element.clientHeight / 2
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

  useLayoutEffect(() => {
    if (props.startWhole && window.innerWidth >= narrowWindow) showAll()
    else center(props.start())
  }, [layout, width, height])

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
    if ((event.target as Element).closest('.person-card')) return
    const element = event.currentTarget
    drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    const element = event.currentTarget
    if (!element.hasPointerCapture(event.pointerId)) {
      if (event.buttons === 0) return endDrag()
      if (Math.hypot(event.clientX - drag.current.x, event.clientY - drag.current.y) < dragStart) return
      // Von hier an gilt der Klick der Fläche und nicht mehr der Person darunter.
      element.setPointerCapture(event.pointerId)
    }
    event.currentTarget.scrollLeft = drag.current.left - (event.clientX - drag.current.x)
    event.currentTarget.scrollTop = drag.current.top - (event.clientY - drag.current.y)
  }

  function endDrag() {
    drag.current = null
  }

  return (
    <>
      <div className="tree-zoom" role="group" aria-label="Darstellung">
        <button type="button" aria-label="Verkleinern" onClick={() => zoomTo(scale / 1.25)}>−</button>
        <output className="wide-only" aria-label="Zoomstufe">{Math.round(scale * 100)} %</output>
        <button type="button" aria-label="Vergrößern" onClick={() => zoomTo(scale * 1.25)}>+</button>
        <button type="button" onClick={showAll}>{props.wholeLabel}</button>
        <button type="button" className="wide-only" onClick={() => zoomTo(1)}>100 %</button>
        <button type="button" disabled={!props.hasSelection} onClick={showSelection}>
          Zur Auswahl
        </button>
      </div>
      <div
        ref={viewport}
        className="tree-canvas"
        role="region"
        aria-label={`${props.label}, verschiebbar mit den Pfeiltasten, Zoom mit Plus und Minus`}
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
          {props.children}
        </svg>
      </div>
    </>
  )
}
