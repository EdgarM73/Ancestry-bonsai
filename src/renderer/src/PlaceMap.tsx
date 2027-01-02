import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { placeAccuracyLabels } from '../../shared/life-event'
import { mapPoints, type MapPoint } from '../../shared/map'
import { project } from '../../shared/map-projection'
import { displayName } from '../../shared/person-name'
import type { KnownPlace } from '../../shared/places'
import type { PlaceDetails } from '../../shared/types'
import { fitView, labelStart, panView, placeLabels, zoomView, type Box, type MapView, type Size } from './map-view'
import { countEvents } from './place-texts'
import type { Point } from './ZoomCanvas'

interface WorldMap {
  borders: string[]
  regions: string[]
  towns: [name: string, x: number, y: number, rank: number][]
}

/** Punkte mit denselben Koordinaten sind eine Marke. */
interface Marker extends Point { points: MapPoint[]; events: number; hollow: boolean }

const firstSize: Size = { width: 760, height: 480 }
const dragStart = 4
const panStep = 60
const fontSize = 13
const townSize = 11
const shownPeople = 20

const radius = (events: number): number => Math.min(16, 6 + 2 * Math.sqrt(events))
const describe = ({ name, events, accuracy, from }: MapPoint): string =>
  [name, countEvents(events), accuracy && placeAccuracyLabels[accuracy], from && `Lage nach ${from}`].filter(Boolean).join(', ')

function markersOf(points: MapPoint[]): Marker[] {
  const spots = new Map<string, Marker>()
  for (const point of points) {
    const key = `${point.latitude} ${point.longitude}`
    const marker = spots.get(key) ?? { ...project(point.latitude, point.longitude), points: [], events: 0, hollow: true }
    marker.points.push(point)
    marker.events += point.events
    marker.hollow &&= point.accuracy !== undefined
    spots.set(key, marker)
  }
  // Große zuerst, damit kleine darüber liegen bleiben.
  return [...spots.values()].sort((a, b) => b.events - a.events)
}

interface PlaceMapProps {
  places: KnownPlace[]
  details: PlaceDetails[]
  onOpen: (name: string) => void
  onOpenPerson: (personId: string) => void
}

export function PlaceMap({ places, details, onOpen, onOpenPerson }: PlaceMapProps) {
  const { points } = useMemo(() => mapPoints(places, details), [places, details])
  const markers = useMemo(() => markersOf(points), [points])
  const missing = useMemo(() => {
    const located = new Set(details.filter((entry) => entry.latitude !== undefined && entry.longitude !== undefined).map(({ name }) => name))
    return places.filter(({ name }) => !located.has(name)).map(({ name }) => name)
  }, [places, details])
  const [selected, setSelected] = useState<string>()
  const chosen = markers.find((marker) => marker.points.some((point) => point.name === selected))
  const byName = useMemo(() => new Map(places.map((place) => [place.name, place])), [places])

  return (
    <div className="place-map">
      <MapCanvas markers={markers} chosen={chosen} onChoose={(marker) => setSelected(marker.points[0].name)} />
      {chosen && (
        <ul className="map-chosen" aria-label="Ausgewählte Orte">
          {chosen.points.map((point) => {
            const people = [...new Map(byName.get(point.name)?.entries.flatMap((entry) => entry.people).map((person) => [person.id, person]))
              .values()]
            return <li key={point.name}>
              <div className="entry">
                <button type="button" className="name-button" onClick={() => onOpen(point.name)}>{point.name}</button>{' '}
                <span className="hint">{describe(point).slice(point.name.length + 2)}</span>
                <div>
                  {people.slice(0, shownPeople).map((person) => (
                    <button key={person.id} type="button" className="link-button" onClick={() => onOpenPerson(person.id)}>
                      {displayName(person)}</button>
                  ))}
                  {people.length > shownPeople && <span className="hint">und {people.length - shownPeople} weitere</span>}
                </div>
              </div>
            </li>
          })}
        </ul>
      )}
      <p className="hint">Die Karte zeigt heutige Grenzen. Ein hohler Ring steht für eine ungefähre oder unsichere Lage.</p>
      {missing.length > 0 && (
        <details>
          <summary>{missing.length === 1 ? '1 Ort hat' : `${missing.length} Orte haben`} noch keine Koordinaten.</summary>
          <ul className="map-missing">
            {missing.map((name) => <li key={name}><button type="button" className="link-button" onClick={() => onOpen(name)}>{name}</button></li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

function useWorldMap(): { map?: WorldMap; failed: boolean } {
  const [state, setState] = useState<{ map?: WorldMap; failed: boolean }>({ failed: false })
  useEffect(() => {
    let current = true
    // Erst hier geladen, damit der Start der App nicht auf die Karte wartet.
    import('./world-map.json').then(
      (loaded) => current && setState({ map: loaded.default as unknown as WorldMap, failed: false }),
      () => current && setState({ failed: true }))
    return () => { current = false }
  }, [])
  return state
}

function MapCanvas({ markers, chosen, onChoose }: { markers: Marker[]; chosen?: Marker; onChoose: (marker: Marker) => void }) {
  const { map, failed } = useWorldMap()
  const frame = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(firstSize)
  /** Ohne eigenen Ausschnitt sind alle Orte zu sehen. */
  const [moved, setMoved] = useState<MapView>()
  const view = moved ?? fitView(markers, size)
  const unit = view.span / size.width
  const pointers = useRef(new Map<number, Point>())
  const travelled = useRef(0)
  const live = useRef({ view, size })
  live.current = { view, size }

  // Eine Suche zeigt andere Orte; dann beginnt die Ansicht neu.
  const shown = markers.map((marker) => marker.points[0].name).join('\n')
  useEffect(() => setMoved(undefined), [shown])

  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width > 0 && contentRect.height > 0) setSize({ width: contentRect.width, height: contentRect.height })
    })
    observer.observe(element)
    // React registriert Mausrad-Ereignisse passiv; wie beim Baum zoomt nur Strg mit Mausrad.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const bounds = element.getBoundingClientRect()
      const at = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
      setMoved(zoomView(live.current.view, Math.exp(-event.deltaY * 0.002), at, live.current.size))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', onWheel)
    }
  }, [])

  const middle = { x: size.width / 2, y: size.height / 2 }
  const zoom = (factor: number): void => setMoved(zoomView(view, factor, middle, size))
  const pan = (dx: number, dy: number): void => setMoved(panView(view, dx, dy, size))

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const steps: Record<string, () => void> = {
      '+': () => zoom(1.5), '-': () => zoom(1 / 1.5), '0': () => setMoved(undefined),
      ArrowLeft: () => pan(panStep, 0), ArrowRight: () => pan(-panStep, 0), ArrowUp: () => pan(0, panStep), ArrowDown: () => pan(0, -panStep)
    }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    step()
  }

  function onPointerDown(event: PointerEvent) {
    if (pointers.current.size === 0) travelled.current = 0
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const before = pointers.current.get(event.pointerId)
    if (!before) return
    if (event.pointerType !== 'touch' && event.buttons === 0) return endPointer(event)
    const now = { x: event.clientX, y: event.clientY }
    travelled.current += Math.hypot(now.x - before.x, now.y - before.y)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, now)
    if (travelled.current < dragStart) return
    // Von hier an gilt der Klick der Fläche und nicht mehr der Marke darunter.
    event.currentTarget.setPointerCapture(event.pointerId)
    let next = panView(live.current.view, (now.x - before.x) / (other ? 2 : 1), (now.y - before.y) / (other ? 2 : 1), size)
    if (other) {
      const bounds = event.currentTarget.getBoundingClientRect()
      const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y))
      next = zoomView(next, factor, { x: (now.x + other.x) / 2 - bounds.left, y: (now.y + other.y) / 2 - bounds.top }, size)
    }
    live.current.view = next
    setMoved(next)
  }

  function endPointer(event: PointerEvent) {
    pointers.current.delete(event.pointerId)
  }

  const toScreen = ({ x, y }: Point): Point => ({ x: (x - view.x) / unit + middle.x, y: (y - view.y) / unit + middle.y })
  const inside = ({ x, y }: Point): boolean => x >= 0 && y >= 0 && x <= size.width && y <= size.height
  const drawn = markers.map((marker) => ({ marker, at: toScreen(marker), r: radius(marker.events) }))
  const covered: Box[] = drawn.map(({ at, r }) => ({ left: at.x - r, right: at.x + r, top: at.y - r, bottom: at.y + r }))
  const names = placeLabels(drawn.filter(({ at }) => inside(at)).map(({ marker, at, r }) => {
    const text = marker.points.map((point) => point.name).join(', ')
    return { text, x: labelStart(at.x, r, text, fontSize, size.width), y: at.y - 2 }
  }), fontSize)
  const rank = view.span > 60 ? 2 : view.span > 30 ? 4 : 10
  const towns = placeLabels((map?.towns ?? []).filter((town) => town[3] <= rank)
    .map(([text, x, y]) => ({ text, ...toScreen({ x, y }) })).filter(inside).map((town) => ({ ...town, x: town.x + 5, y: town.y + 4 })),
  townSize, [...covered, ...names.map(({ x, y, text }) => ({ left: x, right: x + text.length * fontSize * 0.6, top: y - fontSize, bottom: y + 3 }))])
  // Die vielen Punkte der Grenzen bleiben beim Verschieben stehen; es ändert sich nur die Verschiebung darum.
  const ground = useMemo(() => map && (
    <>
      {map.borders.map((path, index) => <path key={index} className="map-land" d={path} />)}
      {map.regions.map((path, index) => <path key={index} className="map-region" d={path} />)}
    </>
  ), [map])

  return (
    <>
      <div className="tree-zoom" role="group" aria-label="Darstellung der Karte">
        <button type="button" aria-label="Verkleinern" onClick={() => zoom(1 / 1.5)}>−</button>
        <button type="button" aria-label="Vergrößern" onClick={() => zoom(1.5)}>+</button>
        <button type="button" onClick={() => setMoved(undefined)}>Alle Orte</button>
      </div>
      {failed && <p role="alert">Die Karte konnte nicht geladen werden. Die Liste zeigt alle Orte.</p>}
      <div ref={frame} className="map-canvas" role="region" tabIndex={0} onKeyDown={onKeyDown}
        aria-label="Karte der Orte, verschiebbar mit den Pfeiltasten, Zoom mit Plus und Minus"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endPointer} onPointerCancel={endPointer}>
        <svg width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`}>
          <g transform={`translate(${middle.x - view.x / unit} ${middle.y - view.y / unit}) scale(${1 / unit})`}>{ground}</g>
          {towns.map(({ text, x, y }) => (
            <g key={`${text} ${x}`} className="map-town" aria-hidden="true">
              <circle cx={x - 5} cy={y - 4} r={2} />
              <text x={x} y={y}>{text}</text>
            </g>
          ))}
          {drawn.map(({ marker, at, r }) => (
            <g key={marker.points[0].name} role="button" tabIndex={0} aria-label={marker.points.map(describe).join('; ')}
              aria-pressed={marker === chosen} className={marker.hollow ? 'map-marker hollow' : 'map-marker'}
              onClick={() => onChoose(marker)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                onChoose(marker)
              }}>
              {/* Auch kleine Marken lassen sich mit dem Finger treffen. */}
              <circle className="map-hit" cx={at.x} cy={at.y} r={Math.max(r, 16)} />
              <circle className="map-dot" cx={at.x} cy={at.y} r={r} />
            </g>
          ))}
          {names.map(({ text, x, y }) => <text key={`${text} ${x}`} className="map-name" x={x} y={y} aria-hidden="true">{text}</text>)}
        </svg>
      </div>
    </>
  )
}
