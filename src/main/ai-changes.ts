import type Database from 'better-sqlite3'
import { describeEvent, describeName } from '../shared/details'
import { displayName, hasName } from '../shared/person-name'
import { assertRelationshipAllowed, samePair } from '../shared/relationship'
import type { FurtherEvent, LifeEvent, Person, Relationship } from '../shared/types'
import { event, parentTypes, ProposalError, Reader, sexes, text, type Fields } from './ai-proposal'
import {
  addRelationship, createPerson, listDeletedPeople, removeRelationship, restorePerson, softDeletePerson, updatePerson,
  updateRelationship
} from './people-db'

/**
 * Die ändernden Werkzeuge für KI-Programme. Es gibt sie nur, wenn der Benutzer sie eigens erlaubt hat.
 * „people“ enthält nie private Personen, „relationships“ dagegen alle, damit kein Kreis entsteht.
 */
interface Context {
  database: Database.Database
  people: Person[]
  relationships: Relationship[]
}

type Tool = (input: Fields, context: Context) => Record<string, unknown>

const maxSameName = 25
const refused = 'Es wurde nichts geändert. Bitte berichtigen und erneut senden:'
const statuses: Record<string, Relationship['status']> = { aktiv: 'active', beendet: 'ended', unbekannt: 'unknown' }
const kinds: Record<string, Relationship['type']> = { ...parentTypes, partner: 'partner' }

export const wordFor = (words: Record<string, string>, value: string | undefined): string | undefined =>
  Object.entries(words).find(([, other]) => other === value)?.[0]

export const describeLifeEvent = (entry: LifeEvent | undefined) =>
  entry && { datum: entry.date, ort: entry.place, hinweis: entry.description }

export function summarize(person: Person) {
  return {
    id: person.id, name: displayName(person), geburt: person.birthDate, geburtsort: person.birthPlace,
    ...(person.death ? { verstorben: true, tod: person.death.date, sterbeort: person.death.place } : {})
  }
}

/** Alle Angaben zur Person selbst, ohne ihre Angehörigen. */
export function describePerson(person: Person) {
  return {
    ...summarize(person),
    vorname: person.firstName, nachname: person.lastName, geschlecht: person.sex, spitzname: person.nickname,
    rufname: person.callName, weitere_namen: person.names?.map(describeName),
    geburtshinweis: person.birthDescription, todeshinweis: person.death?.description,
    ereignisse: person.events?.map(describeEvent), notizen: person.notes
  }
}

export function describePartnership({ status, marriage, divorce, notes }: Relationship) {
  return {
    status: wordFor(statuses, status), heirat: describeLifeEvent(marriage), scheidung: describeLifeEvent(divorce), notiz: notes
  }
}

const personId = text('Die „id“ aus personen_suchen')
const relationshipId = text('Die „beziehung“ aus person_lesen')
const removal = (names: string[]) => ({
  type: 'array', items: { type: 'string', enum: names },
  description: 'Angaben, die leer werden sollen. Leere Texte und null gelten sonst als nicht angegeben.'
})
const schema = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: 'object' as const, properties, required, additionalProperties: false })

const personFields = {
  vorname: text('Alle Vornamen'),
  nachname: text('Nachname'),
  geburtsname: text('Nachname bei der Geburt, falls abweichend'),
  spitzname: text('Spitzname'),
  rufname: text('Der im Alltag benutzte Vorname'),
  geschlecht: { type: 'string', enum: Object.keys(sexes) },
  geburt: event('Geburt', { hinweis: text('Hinweis zur Geburt') }),
  taufe: event('Taufe'),
  tod: event('Nur bei Verstorbenen; ohne Einzelheiten ein leeres Objekt', { ursache: text('Todesursache') }),
  bestattung: event('Bestattung'),
  beruf: text('Beruf'),
  wohnort: text('Wohnort'),
  notiz: text('Notiz; ersetzt beim Ändern die ganze bisherige Notiz')
}
const removablePersonFields = Object.keys(personFields).flatMap((name) => [name, ...({
  geburt: ['geburt.datum', 'geburt.ort', 'geburt.hinweis'], tod: ['tod.datum', 'tod.ort', 'tod.ursache'],
  taufe: ['taufe.datum', 'taufe.ort'], bestattung: ['bestattung.datum', 'bestattung.ort']
}[name] ?? [])])

const partnerFields = {
  status: { type: 'string', enum: Object.keys(statuses), description: 'Nur bei Partnerschaften' },
  heirat: event('Nur bei Partnerschaften; ohne Einzelheiten ein leeres Objekt'),
  scheidung: event('Nur bei Partnerschaften; ohne Einzelheiten ein leeres Objekt'),
  notiz: text('Nur bei Partnerschaften; ersetzt beim Ändern die ganze bisherige Notiz')
}
const removablePartnerFields = [
  'heirat', 'heirat.datum', 'heirat.ort', 'scheidung', 'scheidung.datum', 'scheidung.ort', 'notiz'
]

const roles = ['kind', 'elternteil', 'partner']
const relativeFields = {
  person: personId,
  rolle: { type: 'string', enum: roles, description: 'Was die neue Person für die vorhandene ist' },
  art: { type: 'string', enum: Object.keys(parentTypes), description: 'Bei Eltern und Kindern; ohne Angabe „leiblich“' }
}

const newPersonSchema = schema({
  ...personFields,
  angehoerig: {
    ...schema(relativeFields, ['person', 'rolle']),
    description: 'Verbindet die neue Person im selben Schritt mit einer vorhandenen'
  },
  gleichnamige_erlauben: {
    type: 'boolean', description: 'Nur true, wenn der Benutzer bestätigt hat, dass es eine andere Person gleichen Namens ist'
  }
})
const personChangeSchema = schema({ id: personId, ...personFields, entfernen: removal(removablePersonFields) }, ['id'])
const newRelationshipSchema = schema({
  art: { type: 'string', enum: Object.keys(kinds) },
  person1: text('Die „id“ des Elternteils oder des ersten Partners'),
  person2: text('Die „id“ des Kindes oder des zweiten Partners'),
  ...partnerFields
}, ['art', 'person1', 'person2'])
const relationshipChangeSchema = schema({
  id: relationshipId,
  art: { type: 'string', enum: Object.keys(parentTypes), description: 'Nur bei Eltern und Kindern' },
  ...partnerFields, entfernen: removal(removablePartnerFields)
}, ['id'])
const personOnly = schema({ id: personId }, ['id'])
const relationshipOnly = schema({ id: relationshipId }, ['id'])

const adds = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
const replaces = { readOnlyHint: false, destructiveHint: true, openWorldHint: false }

export const changeTools = [
  {
    name: 'person_erstellen',
    description: 'Legt sofort eine neue Person an, auf Wunsch gleich als Kind, Elternteil oder Partner einer vorhandenen. '
      + 'Vorher mit personen_suchen prüfen, ob es sie schon gibt.',
    inputSchema: newPersonSchema, annotations: adds
  },
  {
    name: 'person_aendern',
    description: 'Ändert sofort Angaben einer Person. Nicht genannte Angaben bleiben, wie sie sind. Die Antwort nennt den Stand davor.',
    inputSchema: personChangeSchema, annotations: replaces
  },
  {
    name: 'person_loeschen',
    description: 'Entfernt eine Person sofort aus dem Stammbaum. Nur auf ausdrücklichen Wunsch des Benutzers. '
      + 'Mit person_wiederherstellen kehrt sie samt Beziehungen zurück.',
    inputSchema: personOnly, annotations: replaces
  },
  {
    name: 'geloeschte_personen',
    description: 'Nennt die zuletzt gelöschten Personen, die sich wiederherstellen lassen.',
    inputSchema: schema({}), annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'person_wiederherstellen',
    description: 'Holt eine gelöschte Person mit ihren Beziehungen zurück.',
    inputSchema: schema({ id: text('Die „id“ aus geloeschte_personen') }, ['id']), annotations: adds
  },
  {
    name: 'beziehung_erstellen',
    description: 'Verbindet sofort zwei vorhandene Personen als Elternteil und Kind oder als Paar.',
    inputSchema: newRelationshipSchema, annotations: adds
  },
  {
    name: 'beziehung_aendern',
    description: 'Ändert sofort die Art einer Eltern-Kind-Beziehung oder die Angaben einer Partnerschaft. '
      + 'Nicht genannte Angaben bleiben. Die Antwort nennt den Stand davor.',
    inputSchema: relationshipChangeSchema, annotations: replaces
  },
  {
    name: 'beziehung_loeschen',
    description: 'Entfernt sofort eine Beziehung; die Personen bleiben. Nur auf ausdrücklichen Wunsch des Benutzers. '
      + 'Das lässt sich nicht zurücknehmen, nur neu eintragen.',
    inputSchema: relationshipOnly, annotations: replaces
  }
]

function open(input: Fields, { properties }: ReturnType<typeof schema>): { reader: Reader; fields: Fields } {
  const reader = new Reader(refused)
  return { reader, fields: reader.object(input, 'Der Aufruf', properties) ?? {} }
}

function findPerson(id: unknown, people: Person[]): Person {
  const person = people.find((entry) => entry.id === id)
  if (!person) throw new ProposalError('Diese Person gibt es nicht. Bitte zuerst mit personen_suchen suchen.')
  return person
}

/** Eine Beziehung zu einer privaten Person gilt als unbekannt. */
function findRelationship(id: unknown, { people, relationships }: Context): Relationship {
  const visible = new Set(people.map((person) => person.id))
  const found = relationships.find((entry) => entry.id === id)
  if (!found || !visible.has(found.fromPersonId) || !visible.has(found.toPersonId)) {
    throw new ProposalError('Diese Beziehung gibt es nicht. Bitte die „beziehung“ aus person_lesen verwenden.')
  }
  return found
}

function readRemovals(reader: Reader, fields: Fields, allowed: string[]): Set<string> {
  const value = fields['entfernen'] ?? []
  if (!Array.isArray(value)) {
    reader.errors.push('entfernen muss eine Liste sein.')
    return new Set()
  }
  const unknown = value.filter((name) => !allowed.includes(name))
  if (unknown.length > 0) reader.errors.push(`entfernen: Erlaubt sind nur ${allowed.join(', ')}.`)
  return new Set(value)
}

/** Ergänzt ein Ereignis; die Genauigkeit galt nur für den bisherigen Ort. */
function patchEvent<T extends LifeEvent>(
  current: T | undefined, given: LifeEvent | undefined, removed: Set<string>, name: string
): LifeEvent | T | undefined {
  const kept: LifeEvent | undefined = removed.has(name) ? undefined : current && {
    ...current,
    ...(removed.has(`${name}.datum`) ? { date: undefined } : {}),
    ...(removed.has(`${name}.ort`) ? { place: undefined, placeAccuracy: undefined } : {}),
    ...(removed.has(`${name}.hinweis`) || removed.has(`${name}.ursache`) ? { description: undefined } : {})
  }
  if (!given) return kept
  return {
    ...kept,
    ...(given.date ? { date: given.date } : {}),
    ...(given.place && given.place !== kept?.place ? { place: given.place, placeAccuracy: undefined } : {}),
    ...(given.description ? { description: given.description } : {})
  }
}

const severalEntries = (name: string): string => `${name}: Dazu gibt es mehrere Einträge. Das lässt sich nur in der App ändern.`

function patchPerson(reader: Reader, fields: Fields, person: Person, removed: Set<string>): Person {
  const path = 'Der Aufruf'
  const read = (name: string, current: string | undefined): string | undefined =>
    reader.text(fields, name, path) ?? (removed.has(name) ? undefined : current)

  const birth = patchEvent({
    date: person.birthDate, place: person.birthPlace, placeAccuracy: person.birthPlaceAccuracy, description: person.birthDescription
  }, reader.event(fields, 'geburt', path, ['hinweis']), removed, 'geburt')

  let events = person.events
  const patchFurther = (name: string, type: string, change: (current: FurtherEvent | undefined) => LifeEvent & Pick<FurtherEvent, 'value'> | undefined): void => {
    const found = (events ?? []).filter((entry) => entry.type === type)
    if (found.length > 1) {
      reader.errors.push(severalEntries(name))
      return
    }
    const next = change(found[0])
    const others = (events ?? []).filter((entry) => entry !== found[0])
    if (!next) events = found[0] ? others : events
    else if (found[0]) events = events!.map((entry) => entry === found[0] ? { ...entry, ...next } : entry)
    else events = [...others, { id: '', type, ...next }]
  }
  for (const [name, type] of [['taufe', 'BAPM'], ['bestattung', 'BURI']]) {
    const given = reader.event(fields, name, path)
    if (given || [...removed].some((entry) => entry.split('.')[0] === name)) {
      patchFurther(name, type, (current) => patchEvent(current, given, removed, name))
    }
  }
  for (const [name, type] of [['beruf', 'OCCU'], ['wohnort', 'RESI']]) {
    const given = reader.text(fields, name, path)
    if (given || removed.has(name)) {
      patchFurther(name, type, (current) => !given ? undefined
        // Aus Dateien steht der Wohnort oft als Ort des Ereignisses da.
        : type === 'RESI' && current?.place && !current.value ? { place: given, placeAccuracy: undefined } : { value: given })
    }
  }

  let names = person.names
  const birthName = reader.text(fields, 'geburtsname', path)
  if (birthName || removed.has('geburtsname')) {
    const found = (names ?? []).filter(({ type }) => type === 'birth' || type === 'maiden')
    if (found.length > 1) reader.errors.push(severalEntries('geburtsname'))
    else if (!birthName) names = names?.filter((entry) => entry !== found[0])
    else if (found[0]) names = names!.map((entry) => entry === found[0] ? { ...entry, lastName: birthName } : entry)
    else names = [...names ?? [], { id: '', firstName: '', lastName: birthName, type: 'birth' }]
  }

  const next: Person = {
    ...person,
    firstName: read('vorname', person.firstName) ?? '',
    lastName: read('nachname', person.lastName) ?? '',
    nickname: read('spitzname', person.nickname),
    callName: read('rufname', person.callName),
    sex: reader.choice(fields, 'geschlecht', path, sexes) ?? (removed.has('geschlecht') ? undefined : person.sex),
    birthDate: birth?.date, birthPlace: birth?.place, birthPlaceAccuracy: birth?.placeAccuracy, birthDescription: birth?.description,
    death: patchEvent(person.death, reader.event(fields, 'tod', path, ['ursache']), removed, 'tod'),
    notes: read('notiz', person.notes),
    names, events
  }
  if (!hasName(next)) reader.errors.push('Die Person braucht einen Vor- oder Nachnamen.')
  return next
}

function patchPartnership(reader: Reader, fields: Fields, current: Relationship, removed: Set<string>): Relationship {
  const path = 'Der Aufruf'
  if (current.type !== 'partner') {
    if (Object.keys(partnerFields).some((name) => (fields[name] ?? '') !== '') || removed.size > 0) {
      reader.errors.push('Status, Heirat, Scheidung und Notiz gibt es nur bei Partnerschaften.')
    }
    return current
  }
  return {
    ...current,
    status: reader.choice(fields, 'status', path, statuses) ?? current.status,
    marriage: patchEvent(current.marriage, reader.event(fields, 'heirat', path), removed, 'heirat'),
    divorce: patchEvent(current.divorce, reader.event(fields, 'scheidung', path), removed, 'scheidung'),
    notes: reader.text(fields, 'notiz', path) ?? (removed.has('notiz') ? undefined : current.notes)
  }
}

function assertChanged(before: unknown, after: unknown): void {
  if (JSON.stringify(before) === JSON.stringify(after)) throw new ProposalError('Es ändert sich nichts: Es fehlen neue Angaben, oder sie stehen schon so da.')
}

/** Die Meldungen dieser Prüfung sind für die KI gedacht; andere Fehler bleiben in der App. */
function assertAllowed(relationships: Relationship[], relationship: Relationship): void {
  if (relationships.some((other) => other.id !== relationship.id && samePair(other, relationship))) {
    throw new ProposalError('Diese beiden Personen sind schon miteinander verbunden.')
  }
  try {
    assertRelationshipAllowed(relationships, relationship)
  } catch (error) {
    throw new ProposalError((error as Error).message)
  }
}

const nameKey = (person: Person): string => displayName(person).toLocaleLowerCase('de').replace(/\s+/g, ' ')

export const changeActions: Record<string, Tool> = {
  person_erstellen(input, { database, people }) {
    const { reader, fields } = open(input, newPersonSchema)
    const person = patchPerson(reader, fields, { id: '', firstName: '', lastName: '' }, new Set())
    const allowSameName = fields['gleichnamige_erlauben'] ?? false
    if (typeof allowSameName !== 'boolean') reader.errors.push('gleichnamige_erlauben muss true oder false sein.')
    const relative = reader.object(fields['angehoerig'], 'angehoerig', relativeFields)
    const role = relative && reader.choice(relative, 'rolle', 'angehoerig', Object.fromEntries(roles.map((name) => [name, name])))
    const type = relative && reader.choice(relative, 'art', 'angehoerig', parentTypes)
    if (relative && !role) reader.errors.push('angehoerig.rolle fehlt.')
    if (role === 'partner' && type) reader.errors.push('angehoerig.art gibt es nur bei Eltern und Kindern.')
    reader.finish()
    const other = relative && findPerson(relative['person'], people)

    const sameName = people.filter((entry) => nameKey(entry) === nameKey(person)).slice(0, maxSameName)
    if (sameName.length > 0 && allowSameName !== true) {
      throw new ProposalError('Es wurde nichts angelegt, denn diese Personen heißen genauso. Frage den Benutzer, ob es dieselbe ist: '
        + JSON.stringify(sameName.map(summarize)))
    }
    if (!other) return { status: 'Die Person ist gespeichert.', person: summarize(createPerson(database, person)) }
    const relationship = addRelationship(database, {
      id: '', status: 'unknown', type: role === 'partner' ? 'partner' : type ?? 'parent_child',
      fromPersonId: role === 'elternteil' ? '' : other.id, toPersonId: role === 'elternteil' ? other.id : ''
    }, person)
    const id = role === 'elternteil' ? relationship.fromPersonId : relationship.toPersonId
    return {
      status: `Die Person ist gespeichert und als ${role} von ${displayName(other)} eingetragen.`,
      person: summarize({ ...person, id }), beziehung: relationship.id
    }
  },

  person_aendern(input, { database, people }) {
    const { reader, fields } = open(input, personChangeSchema)
    const person = findPerson(fields['id'], people)
    const next = patchPerson(reader, fields, person, readRemovals(reader, fields, removablePersonFields))
    reader.finish()
    assertChanged(person, next)
    updatePerson(database, next)
    return { status: 'Die Änderung ist gespeichert.', vorher: describePerson(person), nachher: describePerson(next) }
  },

  person_loeschen(input, { database, people }) {
    const { reader, fields } = open(input, personOnly)
    reader.finish()
    const person = findPerson(fields['id'], people)
    softDeletePerson(database, person.id)
    return { status: 'Die Person ist gelöscht. Mit person_wiederherstellen kehrt sie zurück.', person: summarize(person) }
  },

  person_wiederherstellen(input, { database }) {
    const { reader, fields } = open(input, personOnly)
    reader.finish()
    const person = restorable(database).find(({ id }) => id === fields['id'])
    if (!person) throw new ProposalError('Diese gelöschte Person gibt es nicht. Bitte die „id“ aus geloeschte_personen verwenden.')
    restorePerson(database, person.id)
    return { status: 'Die Person ist wiederhergestellt.', person: summarize(person) }
  },

  beziehung_erstellen(input, { database, people, relationships }) {
    const { reader, fields } = open(input, newRelationshipSchema)
    const type = reader.choice(fields, 'art', 'Der Aufruf', kinds)
    if (!type) reader.errors.push('art fehlt oder ist ungültig.')
    const relationship = patchPartnership(reader, fields, {
      id: '', type: type ?? 'partner', status: 'unknown',
      fromPersonId: findPerson(fields['person1'], people).id, toPersonId: findPerson(fields['person2'], people).id
    }, new Set())
    reader.finish()
    assertAllowed(relationships, relationship)
    return { status: 'Die Beziehung ist gespeichert.', beziehung: addRelationship(database, relationship).id }
  },

  beziehung_aendern(input, context) {
    const { reader, fields } = open(input, relationshipChangeSchema)
    const relationship = findRelationship(fields['id'], context)
    const type = reader.choice(fields, 'art', 'Der Aufruf', parentTypes)
    if (type && relationship.type === 'partner') reader.errors.push('Die Art einer Partnerschaft lässt sich nur in der App ändern.')
    const next = {
      ...patchPartnership(reader, fields, relationship, readRemovals(reader, fields, removablePartnerFields)),
      type: type ?? relationship.type
    }
    reader.finish()
    assertChanged(relationship, next)
    updateRelationship(context.database, next)
    return { status: 'Die Änderung ist gespeichert.', vorher: describeRelationship(relationship, context.people) }
  },

  beziehung_loeschen(input, context) {
    const { reader, fields } = open(input, relationshipOnly)
    reader.finish()
    const relationship = findRelationship(fields['id'], context)
    removeRelationship(context.database, relationship.id)
    return { status: 'Die Beziehung ist gelöscht.', vorher: describeRelationship(relationship, context.people) }
  }
}

function describeRelationship(relationship: Relationship, people: Person[]) {
  const [person1, person2] = [relationship.fromPersonId, relationship.toPersonId].map((id) => summarize(findPerson(id, people)))
  return {
    art: wordFor(kinds, relationship.type), person1, person2,
    ...(relationship.type === 'partner' ? describePartnership(relationship) : {})
  }
}

/** Das Zusammenführen nimmt nur der Benutzer selbst zurück. */
function restorable(database: Database.Database): Person[] {
  return listDeletedPeople(database).filter((person) => !person.private && !person.mergedInto)
}

export function listRestorable(database: Database.Database, max: number) {
  const people = restorable(database)
  return { treffer: people.length, personen: people.slice(0, max).map(summarize) }
}
