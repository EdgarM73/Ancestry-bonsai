import { children, collectSharedNotes, fullText, furtherDetails, parseGedcom, parseNotes, voidPointer } from './gedcom'
import type { GedcomRecord } from './gedcom'
import { parseMedia } from './gedcom-media'
import { parseSources } from './gedcom-sources'
import { mediaKey } from './media'
import { roleLabels, roundCoordinate } from './research'
import { sourceKey } from './source'
import type { EventFact, Participant, ParticipantRole, Repository } from './types'

/**
 * Liest Beteiligte, Archive und Koordinaten. Bis Schema 11 kannte die App sie nicht und gab sie beim Export nur aus der
 * Originaldatei weiter. Import, Nachtrag und Export fragen deshalb alle „collectResearch“, welche Zeilen übernommen
 * sind: Was dort steht, kommt aus der Datenbank, alles andere weiter aus der Datei.
 */

export type ParsedParticipant = Pick<Participant, 'name' | 'role' | 'roleText' | 'notes'> & {
  /** Kennung der beteiligten Person in der Datei. */
  pointer?: string
}
export type ParsedRepository = Omit<Repository, 'id'>

export interface Coordinates {
  latitude: number
  longitude: number
}

const noNotes = new Map<string, string>()
const isPointer = (value: string): boolean => /^@[^@]+@$/.test(value)
const textOf = (record: GedcomRecord | undefined, tag: string): string | undefined => {
  const child = record && children(record, tag)[0]
  return child && fullText(child).trim() || undefined
}

const knownRoles: Record<string, ParticipantRole> = {
  GODP: 'godparent', CLERGY: 'clergy', NGHBR: 'neighbor', WITN: 'witness'
}

/** Übrige feste Rollen aus GEDCOM 7.0. */
const furtherRoles: Record<string, string> = {
  CHIL: 'Kind', FATH: 'Vater', FRIEND: 'Freund oder Freundin', HUSB: 'Ehemann', MOTH: 'Mutter', MULTIPLE: 'Mehrling',
  OFFICIATOR: 'Amtsperson', PARENT: 'Elternteil', SPOU: 'Ehepartner', WIFE: 'Ehefrau'
}

/** Wortlaut von „best_man“; GEDCOM kennt dafür nur den allgemeinen Zeugen. */
export const bestManText = 'Trauzeuge'

/** Rolle, wie GEDCOM 7.0 sie schreibt, mit abweichendem Wortlaut. */
export function gedcomRole({ role, roleText }: Pick<Participant, 'role' | 'roleText'>): { tag: string; phrase?: string } {
  if (role === 'best_man') return { tag: 'WITN', phrase: roleText ?? bestManText }
  if (role === 'informant') return { tag: 'OTHER', phrase: roleText ?? roleLabels.informant }
  if (role === 'other') {
    const fixed = Object.keys(furtherRoles).find((tag) => furtherRoles[tag] === roleText)
    return fixed ? { tag: fixed } : { tag: 'OTHER', phrase: roleText }
  }
  return { tag: Object.keys(knownRoles).find((tag) => knownRoles[tag] === role)!, phrase: roleText }
}

function roleOf(record: GedcomRecord): Pick<Participant, 'role' | 'roleText'> {
  const role = children(record, 'ROLE')[0]
  const tag = role?.value.trim().toUpperCase() ?? ''
  // 5.5.1 beschreibt die Rolle frei.
  const text = textOf(role, 'PHRASE') ?? textOf(record, 'RELA')
  if (tag === 'WITN' && /^trauzeug(?:e|in)$/i.test(text ?? '')) {
    return { role: 'best_man', ...text === bestManText ? {} : { roleText: text } }
  }
  if (Object.hasOwn(knownRoles, tag)) return { role: knownRoles[tag], ...text ? { roleText: text } : {} }
  if (text === roleLabels.informant) return { role: 'informant' }
  const wording = text ?? furtherRoles[tag] ?? (tag && tag !== 'OTHER' ? role.value.trim() : undefined)
  return { role: 'other', ...wording ? { roleText: wording } : {} }
}

/** Liefert undefined, wenn die App die Zeile nicht übernimmt; dann bleibt sie aufbewahrt. */
export function participantOf(record: GedcomRecord, sharedNotes = noNotes): ParsedParticipant | undefined {
  const pointer = isPointer(record.value) && record.value !== voidPointer ? record.value : undefined
  const name = pointer ? undefined : textOf(record, 'PHRASE') ?? (isPointer(record.value) ? undefined : fullText(record).trim())
  if (!pointer && !name) return undefined
  const notes = parseNotes(record, sharedNotes, {})
  return { ...pointer ? { pointer } : { name }, ...roleOf(record), ...notes ? { notes } : {} }
}

const addressParts = ['ADR1', 'ADR2', 'ADR3', 'POST', 'CITY', 'STAE', 'CTRY']

/** Manche Programme schreiben die Anschrift nur in einzelnen Teilen. */
function addressOf(record: GedcomRecord): string | undefined {
  const address = children(record, 'ADDR')[0]
  if (!address) return undefined
  return fullText(address).trim() || addressParts.map((tag) => textOf(address, tag)).filter(Boolean).join('\n') || undefined
}

/** Liefert undefined bei einem Archiv ohne Namen; dann bleibt es aufbewahrt. */
export function repositoryOf(record: GedcomRecord, sharedNotes = noNotes): ParsedRepository | undefined {
  const name = textOf(record, 'NAME')
  if (!name) return undefined
  const [address, url, notes] = [addressOf(record), textOf(record, 'WWW'), parseNotes(record, sharedNotes, {})]
  return { name, ...address ? { address } : {}, ...url ? { url } : {}, ...notes ? { notes } : {} }
}

/** Woran ein Archiv in verschiedenen Dateien erkannt wird. */
export function repositoryKey({ name, address }: Pick<Repository, 'name' | 'address'>): string {
  const plain = (text: string | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('de')
  return JSON.stringify([plain(name), plain(address)])
}

function parseCoordinate(text: string | undefined, [plus, minus]: string, limit: number): number | undefined {
  const match = text?.trim().toUpperCase().match(/^([NSEW+-]?)\s*(\d{1,3}(?:\.\d+)?)$/)
  if (!match || !['', '+', '-', plus, minus].includes(match[1])) return undefined
  const value = roundCoordinate(Number(match[2]))
  if (value > limit) return undefined
  return match[1] === minus || match[1] === '-' ? 0 - value : value
}

/** Liefert undefined bei unbrauchbaren oder ungewöhnlich aufgebauten Koordinaten; dann bleiben sie aufbewahrt. */
export function coordinatesOf(place: GedcomRecord): Coordinates | undefined {
  const [map, ...others] = children(place, 'MAP')
  if (!map || others.length > 0 || map.value.trim() || map.children.length !== 2
    || map.children.some(({ children: parts }) => parts.length > 0)) return undefined
  const latitude = parseCoordinate(textOf(map, 'LATI'), 'NS', 90)
  const longitude = parseCoordinate(textOf(map, 'LONG'), 'EW', 180)
  return latitude === undefined || longitude === undefined ? undefined : { latitude, longitude }
}

export const coordinatesKey = ({ latitude, longitude }: Coordinates): string => `${latitude}/${longitude}`

export interface ResearchFile {
  importId: string
  text: string
  mapping: Array<{ sourceId: string; personId: string; originalId?: string }>
}

/** Ein Ereignis in der Datei; ohne „personId“ gehört es einem Paar. */
export interface FileEvent {
  fact: EventFact
  /** Kennung des weiteren Ereignisses in der Datei. */
  eventId?: string
  personId?: string
  partnerIds?: [string, string]
}

/** Kennungen von Personen sind die beim Import vergebenen, auch wenn sie seither zusammengeführt wurden. */
export interface FileResearch {
  importId: string
  participants: Array<Omit<ParsedParticipant, 'pointer'> & FileEvent & { line: number; participantId?: string }>
  /** Ohne Archiv nur mit Signatur. */
  archives: Array<{ line: number; sourceKey: string; repositoryKey?: string; repository?: ParsedRepository; callNumber?: string }>
  /** Nur die jeweils erste Angabe zu einem Ortstext. */
  places: Array<Coordinates & { name: string }>
  /** Alle Koordinaten der Datei, auch abweichende zu einem Ortstext, der schon welche hat. */
  foundCoordinates: Array<Coordinates & { name: string; key: string; events: FileEvent[] }>
  /** Medien an der Quelle selbst, nicht an einem Beleg. */
  sourceMedia: Array<{ line: number; sourceKey: string; mediaKey: string }>
  /** Übernommene Zeilen; ihre Unterzeilen gehören dazu. */
  taken: Set<number>
}

/**
 * Liest alle Dateien, die älteste zuerst. Was für eine Person oder ein Paar gilt, bestimmt wie beim Import die erste
 * Datei, in der sie vorkommen; bei Quellen und Orten die erste, die dazu etwas sagt.
 */
export function collectResearch(files: Iterable<ResearchFile>): FileResearch[] {
  const knownPeople = new Set<string>()
  const knownFamilies = new Set<string>()
  const archivedSources = new Set<string>()
  const coordinates = new Map<string, string>()
  return [...files].map(({ importId, text, mapping }) => {
    const result: FileResearch = { importId, participants: [], archives: [], places: [], foundCoordinates: [], sourceMedia: [], taken: new Set() }
    let roots: GedcomRecord[]
    try {
      roots = parseGedcom(text)
    } catch {
      // Eine unlesbare Originaldatei darf weder das Öffnen der Datenbank noch den Export verhindern.
      return result
    }
    const sharedNotes = collectSharedNotes(roots)
    const people = new Map(mapping.map(({ sourceId, personId, originalId }) => [sourceId, originalId ?? personId]))
    const byXref = new Map(roots.flatMap((record) => record.xref ? [[record.xref, record] as const] : []))

    type Owner = { personId: string } | { partnerIds: [string, string] }
    const readEvent = (event: GedcomRecord, fact: EventFact, owners: Owner[], eventId?: string): void => {
      for (const record of children(event, 'ASSO')) {
        const parsed = participantOf(record, sharedNotes)
        const participantId = parsed?.pointer && people.get(parsed.pointer)
        if (!parsed || (parsed.pointer && !participantId)) continue
        const { pointer: _pointer, ...content } = parsed
        for (const owner of owners) {
          result.participants.push({
            line: record.lineNumber, fact, ...eventId ? { eventId } : {}, ...owner, ...content,
            ...participantId ? { participantId } : {}
          })
        }
        result.taken.add(record.lineNumber)
      }
      const place = children(event, 'PLAC')[0]
      const name = place && fullText(place).trim()
      const found = place && coordinatesOf(place)
      if (!name || !found) return
      const key = coordinatesKey(found)
      result.foundCoordinates.push({ name, key, ...found, events: owners.map((owner) => ({ fact, eventId, ...owner })) })
      if (!coordinates.has(name)) {
        coordinates.set(name, key)
        result.places.push({ name, ...found })
      }
      if (coordinates.get(name) === key) result.taken.add(children(place, 'MAP')[0].lineNumber)
    }
    const readDetails = (record: GedcomRecord, owners: Owner[], single = false): void => {
      for (const { id, kind, record: event } of furtherDetails(record, single)) {
        if (kind === 'event') readEvent(event, 'event', owners, id)
      }
    }

    const newPeople = new Set<string>()
    for (const record of roots) {
      const personId = record.tag === 'INDI' ? people.get(record.xref ?? '') : undefined
      if (!personId || knownPeople.has(personId)) continue
      knownPeople.add(personId)
      newPeople.add(personId)
      for (const [tag, fact] of [['BIRT', 'birth'], ['DEAT', 'death']] as const) {
        const event = children(record, tag)[0]
        if (event) readEvent(event, fact, [{ personId }])
      }
      readDetails(record, [{ personId }])
    }

    const newFamilies = new Set<string>()
    const readFacts = new Set<string>()
    for (const record of roots.filter(({ tag }) => tag === 'FAM')) {
      const pointers = (tag: string): string[] =>
        children(record, tag).map(({ value }) => value).filter((value) => value && value !== voidPointer)
      const [husbands, wives] = [pointers('HUSB'), pointers('WIFE')].map((ids) => ids.map((id) => people.get(id)))
      const parents = [...husbands, ...wives]
      if (parents.length === 0 || !parents.every((id) => id !== undefined)) continue
      const key = JSON.stringify([...parents].sort())
      if (knownFamilies.has(key) && !newFamilies.has(key)) continue
      knownFamilies.add(key)
      newFamilies.add(key)
      if (parents.length === 1) {
        if (newPeople.has(parents[0])) readDetails(record, [{ personId: parents[0] }], true)
        continue
      }
      const owners = husbands.flatMap((husband) => wives.map((wife) => ({ partnerIds: [husband!, wife!] as [string, string] })))
      if (owners.length === 0) continue
      for (const [tag, fact] of [['MARR', 'marriage'], ['DIV', 'divorce']] as const) {
        const event = children(record, tag)[0]
        // Ein zweiter Eintrag desselben Paars ergänzt weitere Ereignisse, aber keine zweite Heirat.
        if (!event || readFacts.has(`${key}/${tag}`)) continue
        readFacts.add(`${key}/${tag}`)
        readEvent(event, fact, owners)
      }
      readDetails(record, owners)
    }

    const sources = new Map(parseSources(text).sources.map((source) => [source.id, sourceKey(source)]))
    const media = parseMedia(text).media
    for (const record of roots) {
      const key = record.tag === 'SOUR' ? sources.get(record.xref ?? '') : undefined
      if (!key) continue
      for (const entry of children(record, 'OBJE')) {
        const own = byXref.get(entry.value)?.tag === 'OBJE' ? media.filter(({ id }) => id.startsWith(`${entry.value}#`)) : []
        if (own.length === 0) continue
        result.sourceMedia.push(...own.map((medium) => ({ line: entry.lineNumber, sourceKey: key, mediaKey: mediaKey(medium) })))
        result.taken.add(entry.lineNumber)
      }
      const link = children(record, 'REPO')[0]
      const target = link && byXref.get(link.value)
      const repository = target?.tag === 'REPO' ? repositoryOf(target, sharedNotes) : undefined
      const callNumber = link && textOf(link, 'CALN')
      const isCallNumberOnly = callNumber && (!link.value || link.value === voidPointer)
      if (!link || !(repository || isCallNumberOnly) || archivedSources.has(key)) continue
      archivedSources.add(key)
      result.archives.push({
        line: link.lineNumber, sourceKey: key, ...repository ? { repositoryKey: repositoryKey(repository), repository } : {},
        ...callNumber ? { callNumber } : {}
      })
      result.taken.add(link.lineNumber)
    }
    return result
  })
}
