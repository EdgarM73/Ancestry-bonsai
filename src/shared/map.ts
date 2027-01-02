import { parentChain, parentsOf } from './place-details'
import type { KnownPlace } from './places'
import type { PlaceAccuracy, PlaceDetails } from './types'

const osm = 'https://www.openstreetmap.org'

/** Seite von OpenStreetMap mit einer Marke auf den Koordinaten. Mehr als diese geht nicht hinaus. */
export const osmLink = (latitude: number, longitude: number): string =>
  `${osm}/?mlat=${latitude}&mlon=${longitude}#map=12/${latitude}/${longitude}`

/** Suche von OpenStreetMap nach dem Ortstext. */
export const osmSearchLink = (name: string): string => `${osm}/search?query=${encodeURIComponent(name)}`

export interface MapPoint {
  name: string
  latitude: number
  longitude: number
  /** Zahl der Ereignisse an diesem Ort. */
  events: number
  /** Nur wenn kein Eintrag den Ort sicher nennt, oder die Lage vom übergeordneten stammt. */
  accuracy?: PlaceAccuracy
  /** Der übergeordnete Ort, dessen Koordinaten hier stehen. */
  from?: string
}

function accuracyOf({ entries }: KnownPlace): PlaceAccuracy | undefined {
  if (entries.length === 0 || entries.some((entry) => !entry.accuracy)) return undefined
  return entries.some((entry) => entry.accuracy === 'uncertain') ? 'uncertain' : 'approximate'
}

/** Was auf die Karte kommt, und wie viele Orte noch keine eigenen Koordinaten haben. */
export function mapPoints(places: KnownPlace[], details: PlaceDetails[]): { points: MapPoint[]; missing: number } {
  const byName = new Map(details.map((entry) => [entry.name, entry]))
  const parents = parentsOf(details)
  const located = (name: string) => {
    const { latitude, longitude } = byName.get(name) ?? {}
    return latitude === undefined || longitude === undefined ? undefined : { latitude, longitude }
  }
  const points: MapPoint[] = []
  let missing = 0
  for (const place of places) {
    const { name, entries } = place
    let position = located(name)
    let from: string | undefined
    if (!position) {
      missing++
      // Ohne eigenes Ereignis stünde derselbe Punkt nur doppelt da.
      from = entries.length > 0 ? parentChain(name, parents).find(located) : undefined
      position = from ? located(from) : undefined
    }
    if (!position) continue
    const accuracy = accuracyOf(place) ?? (from ? 'approximate' : undefined)
    points.push({ name, ...position, events: entries.length, ...(accuracy && { accuracy }), ...(from && { from }) })
  }
  return { points, missing }
}
