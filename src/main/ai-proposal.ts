import { randomBytes, randomUUID } from 'node:crypto'
import { eventLines, citationLines, furtherEventLines, nameLines, sexLines, sourceLines } from '../shared/gedcom-export'
import { textLines } from '../shared/gedcom-lines'
import { formatEvent, formatLifeDates } from '../shared/life-event'
import { displayName, hasName } from '../shared/person-name'
import { assertRelationshipAllowed, samePair } from '../shared/relationship'
import type { AiProposalDetails, AiProposalSummary, FurtherEvent, LifeEvent, Person, Relationship } from '../shared/types'

/** Was die KI falsch gemacht hat; die Meldung geht an sie zurück, damit sie den Aufruf berichtigen kann. */
export class ProposalError extends Error {}

export interface AiProposal extends AiProposalSummary {
  fileName: string
  /** Der Vorschlag als GEDCOM, damit er denselben Weg nimmt wie eine importierte Datei. */
  text: string
  /** Kennungen im Text, die vorhandene Personen meinen. */
  linked: Map<string, string>
  details: AiProposalDetails
}

const [maxPeople, maxRelationships, maxText, maxErrors] = [500, 1500, 4000, 10]
const version = '7.0'

export const sexes: Record<string, string> = { männlich: 'M', weiblich: 'F', divers: 'X' }
export const parentTypes: Record<string, Relationship['type']> = {
  leiblich: 'parent_child', adoptiv: 'adoptive_parent_child', pflege: 'foster_parent_child'
}
const parentWords: Partial<Record<Relationship['type'], string>> = {
  parent_child: 'Elternteil', adoptive_parent_child: 'Adoptivelternteil', foster_parent_child: 'Pflegeelternteil'
}

export const text = (description: string) => ({ type: 'string', description })
export const event = (description: string, more: Record<string, unknown> = {}) => ({
  type: 'object',
  description,
  properties: {
    datum: text('Wie im Dokument, z. B. „12.03.1890“, „1890“ oder „um 1890“'),
    ort: text('Ort'),
    ...more
  },
  additionalProperties: false
})
const reference = (who: string) =>
  text(`${who}: die „kennung“ aus „personen“ oder die „id“ einer vorhandenen Person aus personen_suchen`)

/** Beschreibt der KI den Aufruf; geprüft wird er zusätzlich in createProposal. */
export const proposalSchema = {
  type: 'object' as const,
  properties: {
    quelle: {
      type: 'object',
      description: 'Das Dokument, aus dem die Angaben stammen',
      properties: { titel: text('Bezeichnung des Dokuments'), autor: text('Verfasser oder Behörde') },
      required: ['titel'],
      additionalProperties: false
    },
    personen: {
      type: 'array',
      description: 'Nur neue Personen. Vorhandene hier weglassen und bei den Beziehungen mit ihrer „id“ nennen.',
      items: {
        type: 'object',
        properties: {
          kennung: text('Frei gewählt und eindeutig, z. B. „p1“'),
          vorname: text('Alle Vornamen'),
          nachname: text('Nachname'),
          geburtsname: text('Nachname bei der Geburt, falls abweichend'),
          geschlecht: { type: 'string', enum: Object.keys(sexes) },
          geburt: event('Geburt'),
          taufe: event('Taufe'),
          tod: event('Nur angeben, wenn die Person laut Dokument verstorben ist; ohne Einzelheiten ein leeres Objekt', {
            ursache: text('Todesursache')
          }),
          bestattung: event('Bestattung'),
          beruf: text('Beruf'),
          wohnort: text('Wohnort'),
          notiz: text('Weitere Angaben aus dem Dokument'),
          fundstelle: text('Seite oder Eintrag im Dokument'),
          textstelle: text('Wortlaut der Stelle im Dokument'),
          unsicher: text('Was schwer lesbar oder nicht eindeutig ist')
        },
        required: ['kennung'],
        additionalProperties: false
      }
    },
    eltern: {
      type: 'array',
      description: 'Ein Eintrag je Elternteil und Kind',
      items: {
        type: 'object',
        properties: {
          elternteil: reference('Vater oder Mutter'),
          kind: reference('Das Kind'),
          art: { type: 'string', enum: Object.keys(parentTypes), description: 'Ohne Angabe „leiblich“' }
        },
        required: ['elternteil', 'kind'],
        additionalProperties: false
      }
    },
    partnerschaften: {
      type: 'array',
      description: 'Ehen und Partnerschaften, die im Dokument stehen',
      items: {
        type: 'object',
        properties: {
          person1: reference('Erste Person'),
          person2: reference('Zweite Person'),
          heirat: event('Heirat; ohne Einzelheiten ein leeres Objekt'),
          scheidung: event('Scheidung; ohne Einzelheiten ein leeres Objekt'),
          notiz: text('Weitere Angaben aus dem Dokument'),
          fundstelle: text('Seite oder Eintrag im Dokument')
        },
        required: ['person1', 'person2'],
        additionalProperties: false
      }
    }
  },
  required: ['quelle'],
  additionalProperties: false
}

export type Fields = Record<string, unknown>

/** Liest die Angaben der KI und sammelt alle Fehler, damit sie nicht einzeln zurückgehen. */
export class Reader {
  readonly errors: string[] = []

  constructor(private readonly refusal = 'Der Vorschlag wurde nicht angenommen. Bitte berichtigen und erneut senden:') {}

  /** Kleine Modelle füllen nicht genutzte Felder gern mit null oder einem leeren Text. */
  private isMissing(value: unknown): boolean {
    return value === undefined || value === null || value === ''
  }

  object(value: unknown, path: string, allowed: Record<string, unknown>): Fields | undefined {
    if (this.isMissing(value)) return undefined
    if (typeof value !== 'object' || Array.isArray(value)) {
      this.errors.push(`${path} muss ein Objekt sein.`)
      return undefined
    }
    for (const name of Object.keys(value!)) {
      if (!Object.hasOwn(allowed, name)) {
        this.errors.push(`${path}: Das Feld „${name.slice(0, 40)}“ gibt es nicht. Erlaubt sind ${Object.keys(allowed).join(', ')}.`)
      }
    }
    return value as Fields
  }

  list(value: unknown, path: string, max: number, allowed: Record<string, unknown>): Fields[] {
    if (this.isMissing(value)) return []
    if (!Array.isArray(value)) {
      this.errors.push(`${path} muss eine Liste sein.`)
      return []
    }
    if (value.length > max) throw new ProposalError(`${path} darf höchstens ${max} Einträge haben. Bitte aufteilen.`)
    return value.map((entry, index) => this.object(entry, `${path}[${index}]`, allowed) ?? {})
  }

  text(fields: Fields, name: string, path: string): string | undefined {
    const value = fields[name]
    if (this.isMissing(value)) return undefined
    if (typeof value !== 'string' && typeof value !== 'number') {
      this.errors.push(`${path}.${name} muss ein Text sein.`)
      return undefined
    }
    const result = String(value).trim()
    if (result.length > maxText) this.errors.push(`${path}.${name} ist länger als ${maxText} Zeichen.`)
    return result || undefined
  }

  choice<T>(fields: Fields, name: string, path: string, choices: Record<string, T>): T | undefined {
    const value = this.text(fields, name, path)?.toLocaleLowerCase('de')
    if (value === undefined) return undefined
    if (Object.hasOwn(choices, value)) return choices[value]
    this.errors.push(`${path}.${name} muss einer dieser Werte sein: ${Object.keys(choices).join(', ')}.`)
    return undefined
  }

  /** Ein leeres Objekt heißt: Es fand statt, Einzelheiten sind unbekannt. „more“ nennt das Feld für eine Beschreibung. */
  event(fields: Fields, name: string, path: string, more: [string?] = []): LifeEvent | undefined {
    const inner = `${path}.${name}`
    const value = this.object(fields[name], inner, Object.fromEntries(['datum', 'ort', ...more].map((key) => [key, 1])))
    return value && {
      date: this.text(value, 'datum', inner), place: this.text(value, 'ort', inner),
      description: more[0] ? this.text(value, more[0], inner) : undefined
    }
  }

  finish(): void {
    if (this.errors.length === 0) return
    const more = this.errors.length - maxErrors
    throw new ProposalError([
      this.refusal,
      ...this.errors.slice(0, maxErrors).map((error) => `- ${error}`), ...(more > 0 ? [`- und ${more} weitere Fehler`] : [])
    ].join('\n'))
  }
}

interface ProposedPerson {
  person: Person
  page?: string
  quote?: string
  uncertain?: string
}

type ProposedRelationship = Relationship & { page?: string }

const { quelle, personen, eltern, partnerschaften } = proposalSchema.properties

function readPerson(reader: Reader, fields: Fields, path: string): ProposedPerson {
  const read = (name: string): string | undefined => reader.text(fields, name, path)
  const birth = reader.event(fields, 'geburt', path)
  const birthName = read('geburtsname')
  const uncertain = read('unsicher')
  const events: FurtherEvent[] = [
    ...([['BAPM', 'taufe'], ['BURI', 'bestattung']] as const).flatMap(([type, name]) => {
      const { date, place } = reader.event(fields, name, path) ?? {}
      return date || place ? [{ id: name, type, date, place }] : []
    }),
    ...([['OCCU', 'beruf'], ['RESI', 'wohnort']] as const).flatMap(([type, name]) => {
      const value = read(name)
      return value ? [{ id: name, type, value }] : []
    })
  ]
  const person: Person = {
    id: read('kennung') ?? '',
    firstName: read('vorname') ?? '',
    lastName: read('nachname') ?? '',
    sex: reader.choice(fields, 'geschlecht', path, sexes),
    birthDate: birth?.date,
    birthPlace: birth?.place,
    death: reader.event(fields, 'tod', path, ['ursache']),
    notes: [read('notiz'), uncertain && `Unsicher: ${uncertain}`].filter(Boolean).join('\n\n') || undefined,
    names: birthName ? [{ id: 'geburtsname', firstName: '', lastName: birthName, type: 'birth' }] : [],
    events
  }
  if (!person.id) reader.errors.push(`${path}.kennung fehlt.`)
  if (!hasName(person)) reader.errors.push(`${path} braucht einen Vor- oder Nachnamen.`)
  return { person, page: read('fundstelle'), quote: read('textstelle'), uncertain }
}

/**
 * Prüft einen Vorschlag und bereitet ihn für die Importprüfung vor. Gespeichert wird hier nichts.
 * „existing“ enthält nur, was die KI sehen darf; „relationships“ alle, damit kein Kreis entsteht.
 */
export function createProposal(input: unknown, existing: Person[], relationships: Relationship[]): AiProposal {
  const reader = new Reader()
  const root = reader.object(input, 'Der Aufruf', proposalSchema.properties) ?? {}
  const source = reader.object(root['quelle'], 'quelle', quelle.properties) ?? {}
  const title = reader.text(source, 'titel', 'quelle')
  const author = reader.text(source, 'autor', 'quelle')
  if (!title) reader.errors.push('quelle.titel fehlt.')

  const existingById = new Map(existing.map((person) => [person.id, person]))
  const proposed = new Map<string, ProposedPerson>()
  reader.list(root['personen'], 'personen', maxPeople, personen.items.properties).forEach((fields, index) => {
    const entry = readPerson(reader, fields, `personen[${index}]`)
    const { id } = entry.person
    if (proposed.has(id) || existingById.has(id)) reader.errors.push(`personen[${index}].kennung „${id}“ ist schon vergeben.`)
    proposed.set(id, entry)
  })

  const mentioned = new Map<string, Person>()
  const added: ProposedRelationship[] = []
  const refer = (fields: Fields, name: string, path: string): Person | undefined => {
    const id = reader.text(fields, name, path)
    const person = id === undefined ? undefined : proposed.get(id)?.person ?? existingById.get(id)
    if (!person) reader.errors.push(`${path}.${name} ${id ? `„${id.slice(0, 40)}“ ist unbekannt` : 'fehlt'}.`)
    else if (!proposed.has(person.id)) mentioned.set(person.id, person)
    return person
  }
  const add = (path: string, from: Person | undefined, to: Person | undefined, more: Pick<ProposedRelationship, 'type'> & Partial<ProposedRelationship>): void => {
    if (!from || !to) return
    const relationship: ProposedRelationship = { id: path, fromPersonId: from.id, toPersonId: to.id, status: 'unknown', ...more }
    try {
      if ([...relationships, ...added].some((other) => samePair(other, relationship))) {
        throw new Error('Diese beiden Personen sind schon miteinander verbunden; bitte weglassen.')
      }
      assertRelationshipAllowed([...relationships, ...added], relationship)
      added.push(relationship)
    } catch (error) {
      reader.errors.push(`${path}: ${(error as Error).message}`)
    }
  }
  reader.list(root['eltern'], 'eltern', maxRelationships, eltern.items.properties).forEach((fields, index) => {
    const path = `eltern[${index}]`
    add(path, refer(fields, 'elternteil', path), refer(fields, 'kind', path),
      { type: reader.choice(fields, 'art', path, parentTypes) ?? 'parent_child' })
  })
  reader.list(root['partnerschaften'], 'partnerschaften', maxRelationships, partnerschaften.items.properties).forEach((fields, index) => {
    const path = `partnerschaften[${index}]`
    add(path, refer(fields, 'person1', path), refer(fields, 'person2', path), {
      type: 'partner', marriage: reader.event(fields, 'heirat', path), divorce: reader.event(fields, 'scheidung', path),
      notes: reader.text(fields, 'notiz', path), page: reader.text(fields, 'fundstelle', path)
    })
  })
  if (proposed.size === 0 && added.length === 0) reader.errors.push('Es fehlen Personen oder Beziehungen.')
  reader.finish()

  const people = [...proposed.values()]
  const written = writeGedcom(people, [...mentioned.values()], added, { title: title!, author })
  const nameOf = (id: string): string => proposed.has(id)
    ? displayName(proposed.get(id)!.person) : describeExisting(existingById.get(id)!)
  return {
    id: randomUUID(),
    title: title!,
    receivedAt: new Date().toISOString(),
    people: people.length,
    relationships: added.length,
    fileName: `KI-Vorschlag: ${title}`,
    ...written,
    details: {
      title: title!,
      source: [title, author].filter(Boolean).join(', '),
      people: people.map((entry) => ({ id: entry.person.id, name: displayName(entry.person), lines: describePerson(entry) })),
      relationships: added.map((relationship) => describeRelationship(relationship, nameOf))
    }
  }
}

function describeExisting(person: Person): string {
  return `${[displayName(person), formatLifeDates(person)].filter(Boolean).join(' ')} (schon vorhanden)`
}

function describePerson({ person, page, quote }: ProposedPerson): string[] {
  const { birthDate, birthPlace, death, names = [], events = [], notes } = person
  const find = (type: string): FurtherEvent | undefined => events.find((event) => event.type === type)
  const birth = formatEvent({ date: birthDate, place: birthPlace })
  const line = (label: string, value: string | undefined): string[] => value ? [`${label}: ${value}`] : []
  const sex = Object.entries(sexes).find(([, value]) => value === person.sex)?.[0]
  return [
    ...line('Geburtsname', names[0]?.lastName),
    ...line('Geschlecht', sex),
    ...line('Geburt', birth),
    ...line('Taufe', find('BAPM') && formatEvent(find('BAPM')!)),
    ...line('Tod', death && (formatEvent(death) || 'ja, ohne Einzelheiten')),
    ...line('Bestattung', find('BURI') && formatEvent(find('BURI')!)),
    ...line('Beruf', find('OCCU')?.value),
    ...line('Wohnort', find('RESI')?.value),
    ...line('Notiz', notes),
    ...line('Fundstelle', page),
    ...line('Wortlaut', quote)
  ]
}

function describeRelationship(relationship: ProposedRelationship, nameOf: (id: string) => string): string {
  const { type, marriage, divorce, notes, page } = relationship
  const [from, to] = [nameOf(relationship.fromPersonId), nameOf(relationship.toPersonId)]
  if (type !== 'partner') return `${from} ist ${parentWords[type]} von ${to}`
  const describe = (label: string, event: LifeEvent | undefined): string | undefined =>
    event && [label, formatEvent(event)].filter(Boolean).join(': ')
  return [
    `${from} und ${to} sind ein Paar`, describe('Heirat', marriage), describe('Scheidung', divorce),
    notes && `Notiz: ${notes}`, page && `Fundstelle: ${page}`
  ].filter(Boolean).join('; ')
}

function writeGedcom(
  people: ProposedPerson[], mentioned: Person[], relationships: ProposedRelationship[],
  source: { title: string; author?: string }
): { text: string; linked: Map<string, string> } {
  // Einmalige Kennungen, damit spätere Vorschläge nicht als derselbe Import gelten.
  const prefix = `KI${randomBytes(4).toString('hex').toUpperCase()}`
  const refs = new Map([...people.map(({ person }) => person), ...mentioned]
    .map((person, index) => [person.id, `@${prefix}_I${index + 1}@`]))
  const sourceRef = `@${prefix}_S1@`
  const cite = (level: number, page?: string, quote?: string): string[] =>
    citationLines(level, { id: '', sourceId: '', fact: 'general', page, text: quote }, sourceRef, version)

  const families: Array<{ ref: string; parents: string[]; children: string[]; lines: string[] }> = []
  const addFamily = (parents: string[], lines: string[] = []) => {
    const family = { ref: `@${prefix}_F${families.length + 1}@`, parents, children: [], lines }
    families.push(family)
    return family
  }
  for (const { type, fromPersonId, toPersonId, marriage, divorce, notes, page } of relationships) {
    if (type !== 'partner') continue
    addFamily([fromPersonId, toPersonId], [
      ...eventLines('MARR', marriage, version), ...eventLines('DIV', divorce, version),
      ...textLines(1, 'NOTE', notes, version), ...cite(1, page)
    ])
  }
  const childLinks = new Map<string, string[]>()
  const parentsOf = new Map<string, { child: string; type: Relationship['type']; parents: string[] }>()
  for (const { type, fromPersonId, toPersonId } of relationships) {
    if (type === 'partner') continue
    const key = JSON.stringify([toPersonId, type])
    const entry = parentsOf.get(key) ?? { child: toPersonId, type, parents: [] }
    entry.parents.push(fromPersonId)
    parentsOf.set(key, entry)
  }
  for (const { child, type, parents } of parentsOf.values()) {
    const remaining = new Set(parents)
    const place = (family: (typeof families)[number]): void => {
      family.children.push(child)
      family.parents.forEach((parent) => remaining.delete(parent))
      childLinks.set(child, [
        ...childLinks.get(child) ?? [], `1 FAMC ${family.ref}`,
        `2 PEDI ${type === 'adoptive_parent_child' ? 'ADOPTED' : type === 'foster_parent_child' ? 'FOSTER' : 'BIRTH'}`
      ])
    }
    for (const family of families) {
      if (family.parents.length === 2 && family.parents.every((parent) => remaining.has(parent))) place(family)
    }
    // Zwei Eltern in einer Familie gälten als Paar, auch wenn das Dokument davon nichts sagt.
    for (const parent of [...remaining]) {
      place(families.find((family) => family.parents.length === 1 && family.parents[0] === parent) ?? addFamily([parent]))
    }
  }

  const links = (id: string): string[] => [
    ...childLinks.get(id) ?? [],
    ...families.filter((family) => family.parents.includes(id)).map((family) => `1 FAMS ${family.ref}`)
  ]
  const lines = [
    '0 HEAD', '1 GEDC', `2 VERS ${version}`,
    ...people.flatMap(({ person, page, quote }) => {
      const { birthDate, birthPlace, names = [], events = [] } = person
      const birth = birthDate || birthPlace ? { date: birthDate, place: birthPlace } : undefined
      return [
        `0 ${refs.get(person.id)} INDI`,
        ...nameLines(person, version),
        ...names.flatMap((name) => nameLines(name, version)),
        ...sexLines(person),
        ...eventLines('BIRT', birth, version),
        ...eventLines('DEAT', person.death, version),
        ...events.flatMap((entry) => furtherEventLines(entry, version)),
        ...links(person.id),
        ...textLines(1, 'NOTE', person.notes, version),
        ...cite(1, page, quote)
      ]
    }),
    ...mentioned.flatMap((person) => [`0 ${refs.get(person.id)} INDI`, ...nameLines(person, version), ...links(person.id)]),
    ...families.flatMap(({ ref, parents, children, lines: own }) => [
      `0 ${ref} FAM`,
      ...parents.map((parent, index) => `1 ${index === 0 ? 'HUSB' : 'WIFE'} ${refs.get(parent)}`),
      ...children.map((child) => `1 CHIL ${refs.get(child)}`),
      ...own
    ]),
    ...sourceLines({ id: '', ...source, notes: 'Angaben von einer KI ausgelesen' }, sourceRef, version),
    '0 TRLR'
  ]
  return { text: `${lines.join('\n')}\n`, linked: new Map(mentioned.map((person) => [refs.get(person.id)!, person.id])) }
}
