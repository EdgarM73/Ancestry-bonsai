import { formatEvent, normalizePlaceAccuracy } from './life-event'
import { displayName, hasName } from './person-name'
import type { FurtherEvent, Person, PersonName, Relationship } from './types'

const repeatable = {
  BIRT: 'Geburt (weitere Angabe)', DEAT: 'Tod (weitere Angabe)'
}
const repeatablePartner = {
  MARR: 'Heirat (weitere Angabe)', DIV: 'Scheidung (weitere Angabe)'
}

export const personEventLabels: Record<string, string> = {
  BURI: 'Bestattung', CREM: 'Einäscherung', BAPM: 'Taufe', CHR: 'Kindstaufe', CHRA: 'Erwachsenentaufe',
  CONF: 'Konfirmation', FCOM: 'Erstkommunion', BARM: 'Bar Mizwa', BASM: 'Bat Mizwa', BLES: 'Segnung',
  ORDN: 'Ordination', OCCU: 'Beruf', RESI: 'Wohnort', EDUC: 'Ausbildung', GRAD: 'Abschluss',
  RETI: 'Ruhestand', NATI: 'Nationalität', RELI: 'Religion', TITL: 'Titel', CAST: 'Stand', DSCR: 'Beschreibung',
  PROP: 'Besitz', IDNO: 'Ausweisnummer', EMIG: 'Auswanderung', IMMI: 'Einwanderung', NATU: 'Einbürgerung',
  CENS: 'Volkszählung', PROB: 'Nachlassverfahren', WILL: 'Testament', ...repeatable,
  EVEN: 'Anderes Ereignis', FACT: 'Anderes Merkmal'
}

export const partnerEventLabels: Record<string, string> = {
  ENGA: 'Verlobung', MARB: 'Aufgebot', MARC: 'Ehevertrag', MARL: 'Heiratserlaubnis', MARS: 'Ehevereinbarung',
  ANUL: 'Annullierung', DIVF: 'Scheidungsantrag', RESI: 'Wohnort', CENS: 'Volkszählung', ...repeatablePartner,
  EVEN: 'Anderes Ereignis', FACT: 'Anderes Merkmal'
}

/** Merkmale tragen ihren Inhalt in der Zeile selbst; bei Ereignissen steht dort höchstens „Y“. */
const attributes = new Set([
  'OCCU', 'RESI', 'EDUC', 'NATI', 'RELI', 'TITL', 'CAST', 'DSCR', 'PROP', 'IDNO', 'FACT', 'EVEN'
])

export function hasValue(type: string): boolean {
  return attributes.has(type)
}

export const nameTypeLabels: Record<string, string> = {
  birth: 'Geburtsname', maiden: 'Mädchenname', married: 'Ehename', aka: 'Auch bekannt als',
  immigrant: 'Name nach Einwanderung', professional: 'Berufs- oder Künstlername'
}

export const sexLabels: Record<string, string> = { F: 'Weiblich', M: 'Männlich', X: 'Divers', U: 'Unbekannt' }

/** Von Gramps englisch benannte Ereignisse, die es bei der Person statt bei der Familie ablegt. */
const translatedTitles: Record<string, string> = { Marriage: 'Heirat', Divorce: 'Scheidung', Engagement: 'Verlobung' }

export function eventLabel({ type, description }: FurtherEvent): string {
  if ((type === 'EVEN' || type === 'FACT') && description) return translatedTitles[description] ?? description
  return personEventLabels[type] ?? partnerEventLabels[type] ?? type
}

/** Zum Beispiel „Bestattung: 1970, Ulm“. */
export function describeEvent(event: FurtherEvent): string {
  const label = eventLabel(event)
  const isTitle = event.type === 'EVEN' || event.type === 'FACT'
  const details = [
    event.value, formatEvent({ ...event, description: isTitle ? undefined : event.description })
  ].filter(Boolean).join(', ')
  return details ? `${label}: ${details}` : label
}

/** Zum Beispiel „Ehename: Anna Beispiel (Anni)“. */
export function describeName(name: PersonName): string {
  const label = name.type ? nameTypeLabels[name.type] ?? name.type : 'Weiterer Name'
  const text = hasName(name) ? displayName(name) : ''
  return `${label}: ${[
    text, name.nickname && `(${name.nickname})`, name.callName && `(Rufname ${name.callName})`
  ].filter(Boolean).join(' ')}`
}

export interface CitableDetail {
  id: string
  fact: 'name' | 'event'
  label: string
}

/** Einträge, die sich zusätzlich zu den festen Angaben belegen lassen. */
export function citableDetails({ names, events }: Pick<Person, 'names' | 'events'>): CitableDetail[] {
  return [
    ...(names ?? []).map((name) => ({ id: name.id, fact: 'name' as const, label: describeName(name) })),
    ...(events ?? []).map((event) => ({ id: event.id, fact: 'event' as const, label: eventLabel(event) }))
  ]
}

function trimmed(value: string | undefined): string | undefined {
  return value?.trim() || undefined
}

/** Bereinigt die Eingaben und lässt leer gebliebene Zeilen weg. */
export function normalizeNames(names: PersonName[] | undefined): PersonName[] | undefined {
  return names?.map((name) => ({
    id: name.id || crypto.randomUUID(),
    firstName: name.firstName.trim(),
    lastName: name.lastName.trim(),
    nickname: trimmed(name.nickname),
    callName: trimmed(name.callName),
    type: trimmed(name.type)
  })).filter((name) => hasName(name) || name.nickname)
}

export function normalizeEvents(
  events: FurtherEvent[] | undefined, labels: Record<string, string>
): FurtherEvent[] | undefined {
  return events?.map((event) => {
    if (!Object.hasOwn(labels, event.type)) throw new Error('Die Art des Ereignisses ist ungültig.')
    return {
      id: event.id || crypto.randomUUID(),
      type: event.type,
      value: hasValue(event.type) ? trimmed(event.value) : undefined,
      date: trimmed(event.date),
      place: trimmed(event.place),
      placeAccuracy: normalizePlaceAccuracy(event.placeAccuracy, event.place),
      description: trimmed(event.description),
      notes: trimmed(event.notes)
    }
  }).filter((event) => !['EVEN', 'FACT'].includes(event.type)
    || [event.value, event.date, event.place, event.description, event.notes].some(Boolean))
}

/** Kennungen aus einer Datei sind erst zusammen mit ihrem neuen Besitzer eindeutig. */
export function importedDetailId(ownerId: string, fileId: string): string {
  return `${ownerId}/${fileId}`
}

export function withImportedIds<T extends Pick<Person & Relationship, 'names' | 'events'>>(ownerId: string, owner: T): T {
  const rename = <D extends { id: string }>(details: D[] | undefined): D[] | undefined =>
    details?.map((detail) => ({ ...detail, id: importedDetailId(ownerId, detail.id) }))
  return {
    ...owner,
    ...(owner.names ? { names: rename(owner.names) } : {}),
    ...(owner.events ? { events: rename(owner.events) } : {})
  }
}
