import type { LifeEvent, Person, PlaceAccuracy } from './types'

export const placeAccuracyLabels: Record<PlaceAccuracy, string> = { approximate: 'ungefähr', uncertain: 'unsicher' }

/** Verwirft unbekannte Werte und eine Genauigkeit ohne Ort. */
export function normalizePlaceAccuracy(value: string | null | undefined, place: string | null | undefined): PlaceAccuracy | undefined {
  const accuracy = value?.trim().toLowerCase() ?? ''
  return place?.trim() && Object.hasOwn(placeAccuracyLabels, accuracy) ? accuracy as PlaceAccuracy : undefined
}

/** Zum Beispiel „Ulm (unsicher)“. */
export function formatPlace(place: string | undefined, accuracy: PlaceAccuracy | undefined): string | undefined {
  return place && accuracy ? `${place} (${placeAccuracyLabels[accuracy]})` : place
}

export function normalizeEvent(event: LifeEvent | undefined): LifeEvent | undefined {
  return event && {
    date: event.date?.trim() || undefined,
    place: event.place?.trim() || undefined,
    placeAccuracy: normalizePlaceAccuracy(event.placeAccuracy, event.place),
    description: event.description?.trim() || undefined
  }
}

export function formatEvent(event: LifeEvent): string {
  return [event.date, formatPlace(event.place, event.placeAccuracy), event.description].filter(Boolean).join(', ')
}

/** Lässt Tag und Monat weg, behält aber Zusätze wie „um“ oder „ABT“. */
export function shortenDate(date: string): string {
  return date
    .replace(/\b(\d{4})-\d{1,2}(?:-\d{1,2})?\b/g, '$1')
    .replace(/\b(?:\d{1,2}\.\s*){1,2}(?=\d{3,4}\b)/g, '')
    .replace(/(?<!\p{L})(?:\d{1,2}\.?\s*)?(?:Januar|Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember) (?=\d{3,4}\b)/giu, '')
    .replace(/\b(?:\d{1,2} )?(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) (?=\d{3,4}\b)/gi, '')
}

/** Zum Beispiel „* 1900 † 1970“; ohne bekanntes Sterbedatum nur „†“. */
export function formatLifeDates(person: Person, format: (date: string) => string = (date) => date): string {
  return [
    person.birthDate && `* ${format(person.birthDate)}`,
    person.death && (person.death.date ? `† ${format(person.death.date)}` : '†')
  ].filter(Boolean).join(' ')
}
