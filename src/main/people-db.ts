import type Database from 'better-sqlite3'
import { newOwners } from '../shared/gedcom-sources'
import type { ParsedSources } from '../shared/gedcom-sources'
import type { DeletedPerson, LifeEvent, Person, PlaceAccuracy, Relationship } from '../shared/types'
import { normalizeEvent, normalizePlaceAccuracy } from '../shared/life-event'
import { assertHasName } from '../shared/person-name'
import { assertRelationshipAllowed, assertRelationshipChange, withNewPerson } from '../shared/relationship'
import { randomUUID } from 'node:crypto'
import { normalizeEvents, normalizeNames, partnerEventLabels, personEventLabels } from '../shared/details'
import type { ParsedMedia } from '../shared/gedcom-media'
import { listEvents, listNames, saveCallNames, saveEventAccuracies, saveEvents, saveNames, savePrimaryName } from './details-db'
import { backfillResearch } from './backfill-research'
import { importMedia } from './media-db'
import { deleteParticipantsOf } from './research-db'
import { importSources } from './source-db'
import { prepared } from './prepared'

export interface PersonImportResult {
  importedPeople: number
  replacedPeople: number
}

interface PersonRow {
  id: string
  firstName: string
  lastName: string
  birthDate: string | null
  birthPlace: string | null
  birthPlaceAccuracy: PlaceAccuracy | null
  sex: string | null
  private: number
  deceased: number
  deathDate: string | null
  deathPlace: string | null
  deathPlaceAccuracy: PlaceAccuracy | null
  deathDescription: string | null
  birthDescription: string | null
  notes: string | null
}

const personColumns = `
  id, first_name AS firstName, last_name AS lastName,
  birth_date AS birthDate, birth_place AS birthPlace,
  birth_place_accuracy AS birthPlaceAccuracy, sex, private,
  deceased, death_date AS deathDate, death_place AS deathPlace,
  death_place_accuracy AS deathPlaceAccuracy,
  death_description AS deathDescription, birth_description AS birthDescription, notes
`

function readEvent(
  happened: number, date: string | null, place: string | null, placeAccuracy: PlaceAccuracy | null,
  description: string | null
): LifeEvent | undefined {
  return happened ? {
    date: date ?? undefined, place: place ?? undefined, placeAccuracy: placeAccuracy ?? undefined,
    description: description ?? undefined
  } : undefined
}

/** Werte für die Spalten eines Ereignisses: stattgefunden, Datum, Ort, dessen Genauigkeit, Beschreibung. */
function eventValues(input: LifeEvent | undefined): [number, ...Array<string | null>] {
  const event = normalizeEvent(input)
  return [event ? 1 : 0, event?.date ?? null, event?.place ?? null, event?.placeAccuracy ?? null, event?.description ?? null]
}

function textValue(text: string | undefined): string | null {
  return text?.trim() || null
}

function readPeople(database: Database.Database, rows: unknown[]): Person[] {
  const names = listNames(database)
  const events = listEvents(database)
  return rows.map((row) => {
    const person = normalizePersonRow(row as PersonRow)
    return { ...person, ...names.get(person.id), events: events.get(person.id) }
  })
}

function saveDetails(database: Database.Database, person: Person): void {
  savePrimaryName(database, person)
  const names = normalizeNames(person.names)
  saveNames(database, person.id, names)
  saveCallNames(database, person, names)
  const events = normalizeEvents(person.events, personEventLabels)
  removeParticipantsWith(database, saveEvents(database, { personId: person.id }, events))
  saveEventAccuracies(database, events)
}

function normalizePersonRow(row: PersonRow): Person {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    birthDate: row.birthDate ?? undefined,
    birthPlace: row.birthPlace ?? undefined,
    birthPlaceAccuracy: row.birthPlaceAccuracy ?? undefined,
    sex: row.sex ?? undefined,
    private: Boolean(row.private),
    birthDescription: row.birthDescription ?? undefined,
    death: readEvent(row.deceased, row.deathDate, row.deathPlace, row.deathPlaceAccuracy, row.deathDescription),
    notes: row.notes ?? undefined
  }
}

export function listPeople(database: Database.Database): Person[] {
  return readPeople(database, database.prepare(`
    SELECT ${personColumns}
    FROM people WHERE deleted_at IS NULL
    ORDER BY last_name, first_name
  `).all())
}

/** Zuletzt entfernte zuerst. */
export function listDeletedPeople(database: Database.Database): DeletedPerson[] {
  return database.prepare(`
    SELECT ${personColumns}, deleted_at AS deletedAt, merged_into AS mergedInto
    FROM people WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, last_name, first_name
  `).all().map((row) => {
    const { deletedAt, mergedInto } = row as { deletedAt: string; mergedInto: string | null }
    return { ...normalizePersonRow(row as PersonRow), deletedAt, ...(mergedInto ? { mergedInto } : {}) }
  })
}

export function searchPeople(database: Database.Database, query: string): Person[] {
  const normalized = query.trim()
  if (!normalized) return listPeople(database)
  const pattern = `%${normalized}%`
  return readPeople(database, database.prepare(`
    SELECT ${personColumns}
    FROM people
    WHERE deleted_at IS NULL
      AND (first_name LIKE ? OR last_name LIKE ? OR birth_place LIKE ? OR birth_date LIKE ?)
    ORDER BY last_name, first_name
  `).all(pattern, pattern, pattern, pattern))
}

export function createPerson(database: Database.Database, input: Person): Person {
  assertHasName(input)
  const person: Person = { ...input, id: input.id || randomUUID() }
  const now = new Date().toISOString()
  const transaction = database.transaction(() => {
    database.prepare(`
      INSERT INTO people
      (id, first_name, last_name, birth_date, birth_place, birth_place_accuracy, sex, private,
       deceased, death_date, death_place, death_place_accuracy, death_description, birth_description, notes,
       deleted_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `).run(
      person.id,
      person.firstName.trim(),
      person.lastName.trim(),
      person.birthDate ?? null,
      person.birthPlace ?? null,
      normalizePlaceAccuracy(person.birthPlaceAccuracy, person.birthPlace) ?? null,
      person.sex ?? null,
      person.private ? 1 : 0,
      ...eventValues(person.death),
      textValue(person.birthDescription),
      textValue(person.notes),
      now,
      now
    )
    saveDetails(database, person)
  })
  transaction()
  return person
}

export function updatePerson(database: Database.Database, input: Person): Person {
  assertHasName(input)
  const now = new Date().toISOString()
  database.transaction(() => {
    const result = database.prepare(`
      UPDATE people
      SET first_name = ?, last_name = ?, birth_date = ?, birth_place = ?, birth_place_accuracy = ?, sex = ?, private = ?,
          deceased = ?, death_date = ?, death_place = ?, death_place_accuracy = ?, death_description = ?,
          birth_description = ?, notes = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `).run(
      input.firstName.trim(),
      input.lastName.trim(),
      input.birthDate ?? null,
      input.birthPlace ?? null,
      normalizePlaceAccuracy(input.birthPlaceAccuracy, input.birthPlace) ?? null,
      input.sex ?? null,
      input.private ? 1 : 0,
      ...eventValues(input.death),
      textValue(input.birthDescription),
      textValue(input.notes),
      now,
      input.id
    )
    if (result.changes !== 1) throw new Error('Person wurde nicht gefunden.')
    saveDetails(database, input)
  })()
  return input
}

/** Ändert nur die Kennzeichnung. Liefert die Personen, bei denen sie vorher anders war. */
export function markPrivate(database: Database.Database, personIds: string[], isPrivate: boolean): string[] {
  if (!Array.isArray(personIds) || personIds.some((id) => typeof id !== 'string')) throw new Error('Die Auswahl ist ungültig.')
  const now = new Date().toISOString()
  const value = isPrivate ? 1 : 0
  const mark = database.prepare(
    'UPDATE people SET private = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL AND private <> ?'
  )
  return database.transaction(() => personIds.filter((id) => mark.run(value, now, id, value).changes === 1))()
}

export function softDeletePerson(database: Database.Database, personId: string): void {
  const now = new Date().toISOString()
  database.transaction(() => {
    const result = database.prepare(`
      UPDATE people SET deleted_at = ?, updated_at = ?, merged_into = NULL, merged_undo = NULL
      WHERE id = ? AND deleted_at IS NULL
    `).run(now, now, personId)
    if (result.changes !== 1) throw new Error('Person wurde nicht gefunden.')
    database.prepare(
      'UPDATE person_names SET deleted_at = ? WHERE person_id = ? AND deleted_at IS NULL'
    ).run(now, personId)
  })()
}

export function restorePerson(database: Database.Database, personId: string): void {
  const now = new Date().toISOString()
  database.transaction(() => {
    const person = database.prepare(
      'SELECT deleted_at FROM people WHERE id = ? AND deleted_at IS NOT NULL'
    ).get(personId) as { deleted_at: string } | undefined
    if (!person) throw new Error('Person kann nicht wiederhergestellt werden.')
    database.prepare('UPDATE people SET deleted_at = NULL, updated_at = ? WHERE id = ?')
      .run(now, personId)
    database.prepare(
      'UPDATE person_names SET deleted_at = NULL WHERE person_id = ? AND deleted_at = ?'
    ).run(personId, person.deleted_at)
  })()
}

interface RelationshipRow extends Omit<Relationship, 'marriage' | 'divorce' | 'notes' | 'events'> {
  married: number
  marriageDate: string | null
  marriagePlace: string | null
  marriagePlaceAccuracy: PlaceAccuracy | null
  marriageDescription: string | null
  divorced: number
  divorceDate: string | null
  divorcePlace: string | null
  divorcePlaceAccuracy: PlaceAccuracy | null
  divorceDescription: string | null
  notes: string | null
}

export function listRelationships(database: Database.Database): Relationship[] {
  const events = listEvents(database)
  return database.prepare(`
    SELECT relationship.id,
           relationship.relationship_type AS type,
           relationship.from_person_id AS fromPersonId,
           relationship.to_person_id AS toPersonId,
           relationship.status,
           relationship.married,
           relationship.marriage_date AS marriageDate,
           relationship.marriage_place AS marriagePlace,
           relationship.marriage_place_accuracy AS marriagePlaceAccuracy,
           relationship.marriage_description AS marriageDescription,
           relationship.divorced,
           relationship.divorce_date AS divorceDate,
           relationship.divorce_place AS divorcePlace,
           relationship.divorce_place_accuracy AS divorcePlaceAccuracy,
           relationship.divorce_description AS divorceDescription,
           relationship.notes
    FROM relationships AS relationship
    JOIN people AS first_person ON first_person.id = relationship.from_person_id
    JOIN people AS second_person ON second_person.id = relationship.to_person_id
    WHERE relationship.deleted_at IS NULL
      AND first_person.deleted_at IS NULL AND second_person.deleted_at IS NULL
    ORDER BY relationship.rowid
  `).all().map((row) => {
    const {
      married, marriageDate, marriagePlace, marriagePlaceAccuracy, marriageDescription,
      divorced, divorceDate, divorcePlace, divorcePlaceAccuracy, divorceDescription, notes, ...relationship
    } = row as RelationshipRow
    return {
      ...relationship,
      marriage: readEvent(married, marriageDate, marriagePlace, marriagePlaceAccuracy, marriageDescription),
      divorce: readEvent(divorced, divorceDate, divorcePlace, divorcePlaceAccuracy, divorceDescription),
      notes: notes ?? undefined,
      events: events.get(relationship.id)
    }
  })
}

export function createRelationship(database: Database.Database, input: Relationship): Relationship {
  if (!input.fromPersonId || !input.toPersonId) throw new Error('Beide Personen sind erforderlich.')
  if (input.fromPersonId === input.toPersonId) throw new Error('Eine Person kann nicht mit sich selbst verknüpft werden.')

  const fromExists = prepared(database,
    'SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL'
  ).get(input.fromPersonId)
  const toExists = prepared(database,
    'SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL'
  ).get(input.toPersonId)
  if (!fromExists || !toExists) throw new Error('Eine beteiligte Person wurde nicht gefunden.')

  if (input.type !== 'partner') {
    // In der Datenbank gesucht, weil ein Import diese Prüfung für jede Beziehung durchläuft.
    const wouldLoop = prepared(database, `
      WITH RECURSIVE descendants(id) AS (
        SELECT ?
        UNION
        SELECT relationship.to_person_id
        FROM descendants
        JOIN relationships relationship ON relationship.from_person_id = descendants.id
        JOIN people child ON child.id = relationship.to_person_id
        WHERE relationship.relationship_type <> 'partner' AND relationship.deleted_at IS NULL
          AND (child.merged_into IS NULL OR child.deleted_at IS NULL)
      )
      SELECT 1 FROM descendants WHERE id = ?
    `).get(input.toPersonId, input.fromPersonId)
    if (wouldLoop) {
      throw new Error('Die Beziehung würde einen Vorfahr-/Nachfahrenkreis erzeugen.')
    }
  }

  const duplicate = prepared(database, `
    SELECT 1 FROM relationships
    WHERE relationship_type = ? AND from_person_id = ? AND to_person_id = ?
      AND deleted_at IS NULL
  `).get(input.type, input.fromPersonId, input.toPersonId)
  if (duplicate) throw new Error('Diese Beziehung ist bereits vorhanden.')

  const relationship: Relationship = {
    ...input,
    id: input.id || randomUUID(),
    status: input.status || 'unknown'
  }
  const now = new Date().toISOString()
  prepared(database, `
    INSERT INTO relationships
    (id, relationship_type, from_person_id, to_person_id, status,
     married, marriage_date, marriage_place, marriage_place_accuracy, marriage_description,
     divorced, divorce_date, divorce_place, divorce_place_accuracy, divorce_description, notes,
     deleted_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `).run(
    relationship.id,
    relationship.type,
    relationship.fromPersonId,
    relationship.toPersonId,
    relationship.status,
    ...eventValues(relationship.type === 'partner' ? relationship.marriage : undefined),
    ...eventValues(relationship.type === 'partner' ? relationship.divorce : undefined),
    textValue(relationship.type === 'partner' ? relationship.notes : undefined),
    now,
    now
  )
  if (relationship.type === 'partner') savePartnerEvents(database, relationship)
  return relationship
}

function savePartnerEvents(database: Database.Database, { id, events }: Relationship): void {
  const normalized = normalizeEvents(events, partnerEventLabels)
  removeParticipantsWith(database, saveEvents(database, { relationshipId: id }, normalized))
  saveEventAccuracies(database, normalized)
}

/** Ohne die Beziehungen zusammengeführter Einträge, an deren Stelle die der verbleibenden Person gelten. */
function listLinks(database: Database.Database): Array<Pick<Relationship, 'id' | 'type' | 'fromPersonId' | 'toPersonId'>> {
  return database.prepare(`
    SELECT id, relationship_type AS type, from_person_id AS fromPersonId, to_person_id AS toPersonId
    FROM relationships WHERE deleted_at IS NULL AND NOT EXISTS (
      SELECT 1 FROM people WHERE people.id IN (from_person_id, to_person_id)
        AND merged_into IS NOT NULL AND people.deleted_at IS NOT NULL
    )
  `).all() as ReturnType<typeof listLinks>
}

/** Legt eine Beziehung an; eine noch nicht vorhandene Person entsteht im selben Schritt am freien Platz. */
export function addRelationship(
  database: Database.Database, input: Relationship, newPerson?: Person
): Relationship {
  return database.transaction(() => {
    const relationship = newPerson ? withNewPerson(input, createPerson(database, { ...newPerson, id: '' }).id) : input
    assertRelationshipAllowed(listLinks(database), { ...relationship, id: '' })
    return createRelationship(database, relationship)
  })()
}

/** Ändert Art, Status, Heirat, Scheidung, Notizen und weitere Ereignisse; die beteiligten Personen bleiben. */
function removeParticipantsWith(database: Database.Database, change: ReturnType<typeof saveEvents>): void {
  if (change && change.removed.length > 0) deleteParticipantsOf(database, change.removed, change.now)
}

export function updateRelationship(database: Database.Database, input: Relationship): void {
  const existing = listRelationships(database).find((relationship) => relationship.id === input.id)
  if (!existing) throw new Error('Beziehung wurde nicht gefunden.')
  const hasRecords = database.prepare(`
    SELECT 1 FROM citations WHERE relationship_id = @id AND deleted_at IS NULL
    UNION ALL SELECT 1 FROM media_links WHERE relationship_id = @id AND deleted_at IS NULL
    UNION ALL SELECT 1 FROM tasks WHERE relationship_id = @id AND deleted_at IS NULL
  `).get({ id: input.id }) !== undefined
  assertRelationshipChange(listLinks(database), existing, input, hasRecords)
  const isPartner = input.type === 'partner'
  database.transaction(() => {
    database.prepare(`
      UPDATE relationships
      SET relationship_type = ?, from_person_id = ?, to_person_id = ?,
          status = ?, married = ?, marriage_date = ?, marriage_place = ?,
          marriage_place_accuracy = ?, marriage_description = ?,
          divorced = ?, divorce_date = ?, divorce_place = ?, divorce_place_accuracy = ?,
          divorce_description = ?, notes = ?, updated_at = ?
      WHERE id = ?
    `).run(
      input.type,
      input.fromPersonId,
      input.toPersonId,
      input.status,
      ...eventValues(isPartner ? input.marriage : undefined),
      ...eventValues(isPartner ? input.divorce : undefined),
      textValue(isPartner ? input.notes : undefined),
      new Date().toISOString(),
      input.id
    )
    if (isPartner) savePartnerEvents(database, input)
    else {
      // Übrig sind höchstens Beteiligte an einer Heirat oder Scheidung, die es schon nicht mehr gibt; niemand sieht sie.
      const now = new Date().toISOString()
      database.prepare('UPDATE participants SET deleted_at = ?, updated_at = ? WHERE relationship_id = ? AND deleted_at IS NULL')
        .run(now, now, input.id)
    }
  })()
}

export function removeRelationship(database: Database.Database, relationshipId: string): void {
  const now = new Date().toISOString()
  const result = database.prepare(`
    UPDATE relationships
    SET deleted_at = ?, updated_at = ?
    WHERE id = ? AND deleted_at IS NULL
  `).run(now, now, relationshipId)
  if (result.changes !== 1) throw new Error('Beziehung wurde nicht gefunden.')
}

export function importRelationships(database: Database.Database, relationships: Relationship[]): number {
  const transaction = database.transaction((records: Relationship[]) => {
    for (const relationship of records) {
      createRelationship(database, relationship)
    }
  })
  transaction(relationships)
  return relationships.length
}

export function importPeople(database: Database.Database, people: Person[]): PersonImportResult {
  const findExisting = database.prepare('SELECT id FROM people WHERE id = ?')
  const insert = database.prepare(`
    INSERT INTO people
    (id, first_name, last_name, birth_date, birth_place, birth_place_accuracy, sex, private,
     deceased, death_date, death_place, death_place_accuracy, death_description, birth_description, notes,
     deleted_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `)
  const now = new Date().toISOString()

  const transaction = database.transaction((records: Person[]) => {
    for (const person of records) {
      const existing = findExisting.get(person.id)
      if (existing) {
        throw new Error(`Import abgebrochen: Die Personenkennung ${person.id} ist bereits vorhanden.`)
      }
      insert.run(
        person.id,
        person.firstName,
        person.lastName,
        person.birthDate ?? null,
        person.birthPlace ?? null,
        normalizePlaceAccuracy(person.birthPlaceAccuracy, person.birthPlace) ?? null,
        person.sex ?? null,
        person.private ? 1 : 0,
        ...eventValues(person.death),
        textValue(person.birthDescription),
        textValue(person.notes),
        now,
        now
      )
      saveDetails(database, person)
    }
  })

  transaction(people)
  return { importedPeople: people.length, replacedPeople: 0 }
}

export function importGedcomRecords(
  database: Database.Database,
  people: Person[],
  relationships: Relationship[],
  source: {
    fileName: string
    version: string
    bytes: Buffer
    mapping: Array<{ sourceId: string; personId: string }>
    sources?: ParsedSources
    media?: ParsedMedia
  }
): PersonImportResult {
  return database.transaction(() => {
    const result = importPeople(database, people)
    importRelationships(database, relationships)
    const importId = randomUUID()
    database.prepare(`
      INSERT INTO gedcom_import_sources (id, file_name, version, original_content, imported_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(importId, source.fileName, source.version, source.bytes, new Date().toISOString())
    const insertMapping = database.prepare(`
      INSERT INTO gedcom_person_mappings (import_id, source_id, person_id) VALUES (?, ?, ?)
    `)
    for (const entry of source.mapping) insertMapping.run(importId, entry.sourceId, entry.personId)
    if (source.sources || source.media) {
      const owners = newOwners(people, relationships, source.mapping)
      const citations = source.sources && importSources(database, source.sources, owners)
      if (source.media) importMedia(database, source.media, owners, citations ?? new Map())
      backfillResearch(database, [importId])
    }
    return result
  })()
}
