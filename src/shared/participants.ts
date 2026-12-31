import { eventLabel } from './details'
import { shortenDate } from './life-event'
import { compareDates } from './places'
import { roleLabels } from './research'
import type { EventFact, FurtherEvent, Participant, ParticipantRole, Person, Relationship } from './types'

/** Benennt ein Ereignis einer Person oder Partnerschaft. */
export type EventRef = Pick<Participant, 'personId' | 'relationshipId' | 'fact' | 'detailId'>

export const eventKey = ({ personId, relationshipId, fact, detailId }: EventRef): string =>
  [personId ?? relationshipId, fact, detailId].filter(Boolean).join(' ')

/** „Pate oder Patin“ steht nur da, wenn das Geschlecht nicht bekannt ist. */
export function roleName({ role, roleText }: Pick<Participant, 'role' | 'roleText'>, sex: string | undefined): string {
  if (roleText) return roleText
  if (role === 'other') return 'Beteiligt'
  const [male, female = male] = roleLabels[role].split(' oder ')
  return sex === 'M' ? male : sex === 'F' ? female : roleLabels[role]
}

/** Wendungen, die auch in GEDCOM 5.5.1 stehen, zum Beispiel „Pate bei der Taufe“. */
export const gedcomOccasions: Record<string, string> = {
  birth: 'bei der Geburt', death: 'beim Tod', BAPM: 'bei der Taufe', CHR: 'bei der Taufe', CHRA: 'bei der Taufe',
  CONF: 'bei der Konfirmation', FCOM: 'bei der Erstkommunion', BURI: 'bei der Bestattung'
}

const occasions: Record<string, string> = {
  ...gedcomOccasions, marriage: 'bei der Heirat', divorce: 'bei der Scheidung',
  BIRT: 'bei der Geburt', DEAT: 'beim Tod', MARR: 'bei der Heirat', DIV: 'bei der Scheidung',
  CREM: 'bei der Einäscherung', BARM: 'bei der Bar Mizwa', BASM: 'bei der Bat Mizwa', BLES: 'bei der Segnung',
  ORDN: 'bei der Ordination', GRAD: 'beim Abschluss', EMIG: 'bei der Auswanderung', IMMI: 'bei der Einwanderung',
  NATU: 'bei der Einbürgerung', CENS: 'bei der Volkszählung', PROB: 'beim Nachlassverfahren', WILL: 'beim Testament',
  ENGA: 'bei der Verlobung', MARB: 'beim Aufgebot', MARC: 'beim Ehevertrag', MARL: 'bei der Heiratserlaubnis',
  MARS: 'bei der Ehevereinbarung', ANUL: 'bei der Annullierung', DIVF: 'beim Scheidungsantrag'
}

/** Zum Beispiel „bei der Taufe“ oder „bei „Umzug““. */
export const occasionOf = (fact: EventFact, event?: FurtherEvent): string =>
  occasions[event?.type ?? fact] ?? `bei „${event ? eventLabel(event) : fact}“`

/** Angaben zur Person, bei denen niemand dabei ist. */
const attributes = new Set(['OCCU', 'EDUC', 'RETI', 'NATI', 'RELI', 'TITL', 'CAST', 'DSCR', 'PROP', 'IDNO', 'FACT'])
export const takesParticipants = (eventType: string): boolean => !attributes.has(eventType)

const usualRoles: Record<string, ParticipantRole> = {
  BAPM: 'godparent', CHR: 'godparent', CHRA: 'godparent', CONF: 'godparent', marriage: 'best_man', MARR: 'best_man',
  birth: 'informant', BIRT: 'informant', death: 'informant', DEAT: 'informant'
}
export const suggestedRole = (fact: EventFact, eventType?: string): ParticipantRole =>
  usualRoles[eventType ?? fact] ?? 'witness'

/** Woran jemand beteiligt war, zum Beispiel „1901 Pate bei der Taufe von Karl Beispiel“. */
export interface Involvement {
  id: string
  /** Gekürzte Angabe; fehlt ohne Datum. */
  when?: string
  /** Alles vor den Namen. */
  text: string
  /** Eine Person oder beide Partner. */
  owners: Person[]
  notes?: string
}

/** Nach der Zeit; fehlt eine der Personen in „people“, fehlt auch der Eintrag. */
export function involvementsOf(
  personId: string, participants: Participant[], people: Person[], relationships: Relationship[]
): Involvement[] {
  const own = participants.filter(({ participantId }) => participantId === personId)
  if (own.length === 0) return []
  const personOf = new Map(people.map((person) => [person.id, person]))
  const relationshipOf = new Map(relationships.map((relationship) => [relationship.id, relationship]))
  const sex = personOf.get(personId)?.sex
  return own.flatMap((entry) => {
    const { fact, detailId } = entry
    const relationship = relationshipOf.get(entry.relationshipId ?? '')
    const ownerIds = entry.personId ? [entry.personId] : relationship ? [relationship.fromPersonId, relationship.toPersonId] : []
    const owners = ownerIds.flatMap((id) => personOf.get(id) ?? [])
    const event = (relationship ?? owners[0])?.events?.find(({ id }) => id === detailId)
    if (owners.length === 0 || owners.length < ownerIds.length || (fact === 'event' && !event)) return []
    const date = (fact === 'event' ? event?.date : fact === 'birth' ? owners[0].birthDate
      : fact === 'death' ? owners[0].death?.date : relationship?.[fact]?.date)?.trim() || undefined
    return [{ entry, date, event, owners }]
  }).sort(compareDates).map(({ entry, date, event, owners }) => ({
    id: entry.id, when: date && shortenDate(date), text: `${roleName(entry, sex)} ${occasionOf(entry.fact, event)} von`, owners,
    notes: entry.notes
  }))
}
