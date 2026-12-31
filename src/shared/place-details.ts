import type { KnownPlace } from './places'
import { roundCoordinate } from './research'
import type { PlaceDetails } from './types'

type Parents = ReadonlyMap<string, string | undefined>

export const parentsOf = (details: PlaceDetails[]): Parents => new Map(details.map(({ name, parent }) => [name, parent]))

/** Die übergeordneten Orte, der nächste zuerst. Zwei Geräte können einen Kreis ergeben; dann endet sie vor der Wiederholung. */
export function parentChain(name: string, parents: Parents): string[] {
  const chain = new Set<string>()
  for (let next = parents.get(name); next && next !== name && !chain.has(next); next = parents.get(next)) chain.add(next)
  return [...chain]
}

export function isInsideItself(name: string, parents: Parents): boolean {
  return parents.get([name, ...parentChain(name, parents)].at(-1)!) === name
}

/** Ergänzt übergeordnete Orte, an denen selbst nichts geschah; alte Schreibweisen mit Angaben bleiben weg. */
export function withParents(places: KnownPlace[], details: PlaceDetails[]): KnownPlace[] {
  const parents = parentsOf(details)
  const known = new Set(places.map(({ name }) => name))
  const missing = new Set(places.flatMap(({ name }) => parentChain(name, parents)).filter((name) => !known.has(name)))
  if (missing.size === 0) return places
  const { compare } = new Intl.Collator('de', { numeric: true })
  return [...places, ...[...missing].map((name) => ({ name, entries: [] }))].sort((left, right) => compare(left.name, right.name))
}

/**
 * Angaben zu den Orten unter „shown“ und den ihnen übergeordneten. Ein Ort privater Personen, der
 * nicht auch unter „shown“ steht, fehlt auch als übergeordneter.
 */
export function publicPlaceDetails(details: PlaceDetails[], shown: ReadonlySet<string>, ofPrivate: ReadonlySet<string>): PlaceDetails[] {
  const open = details.map(({ parent, ...entry }): PlaceDetails =>
    parent && (shown.has(parent) || !ofPrivate.has(parent)) ? { ...entry, parent } : entry)
  const parents = parentsOf(open)
  const wanted = new Set([...shown].flatMap((name) => [name, ...parentChain(name, parents)]))
  return open.filter(({ name }) => wanted.has(name))
}

/** Liest ein kopiertes Paar, auch mit Dezimalkomma. Leer heißt keine Koordinaten. */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | undefined {
  const pair = text.trim().replace(/^\((.*)\)$/, '$1').trim()
  if (!pair) return undefined
  // Mit Punkt trennt das Komma die beiden Zahlen, sonst gehört es ohne Leerzeichen dahinter zur Zahl.
  const parts = pair.split(pair.includes('.') ? /\s*[,;]\s*|\s+/ : /\s*;\s*|,?\s+/).map((part) => part.replace(',', '.'))
  const [latitude, longitude] = parts.map((part) => /^[+-]?\d+(?:\.\d+)?$/.test(part) ? roundCoordinate(Number(part)) : NaN)
  if (parts.length !== 2 || !(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) {
    throw new Error('Bitte Breitengrad und Längengrad als Zahlen angeben, zum Beispiel 48.4011, 9.9876.')
  }
  return { latitude, longitude }
}

export const formatCoordinates = ({ latitude, longitude }: Pick<PlaceDetails, 'latitude' | 'longitude'>): string =>
  latitude === undefined || longitude === undefined ? '' : `${latitude}, ${longitude}`
