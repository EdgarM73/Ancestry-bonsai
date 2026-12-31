import type Database from 'better-sqlite3'
import type { FurtherEvent, Person, PersonName } from '../shared/types'
import { withoutNulls } from './rows'
import { prepared } from './prepared'

/** Wert der Spalte name_type, wenn die Art eines Namens nicht angegeben ist. */
export const unspecifiedType = 'known_as'

type Owner = { personId: string } | { relationshipId: string }

function grouped<T extends { ownerId: string }>(rows: T[]): Map<string, Array<Omit<T, 'ownerId'>>> {
  const groups = new Map<string, Array<Omit<T, 'ownerId'>>>()
  for (const { ownerId, ...row } of rows) {
    const group = groups.get(ownerId)
    if (group) group.push(row)
    else groups.set(ownerId, [row])
  }
  return groups
}

export function listEvents(database: Database.Database): Map<string, FurtherEvent[]> {
  return grouped(database.prepare(`
    SELECT coalesce(person_id, relationship_id) AS ownerId, id, type, value, date, place,
           place_accuracy AS placeAccuracy, description, notes
    FROM events WHERE deleted_at IS NULL ORDER BY rowid
  `).all().map((row) => withoutNulls<FurtherEvent & { ownerId: string }>(row)))
}

/** Liefert je Person Art und Spitznamen des Hauptnamens sowie ihre weiteren Namen. */
export function listNames(
  database: Database.Database
): Map<string, Pick<Person, 'nickname' | 'callName' | 'nameType' | 'names'>> {
  const rows = database.prepare(`
    SELECT person_id AS ownerId, id, coalesce(given_name, '') AS firstName, coalesce(surname, '') AS lastName,
           nickname, call_name AS callName, nullif(name_type, '${unspecifiedType}') AS type, is_primary AS isPrimary
    FROM person_names WHERE deleted_at IS NULL ORDER BY rowid
  `).all().map((row) => withoutNulls<PersonName & { ownerId: string; isPrimary: number }>(row))
  return new Map([...grouped(rows)].map(([personId, entries]) => {
    const primary = entries.find((entry) => entry.isPrimary)
    const names = entries.filter((entry) => !entry.isPrimary).map(({ isPrimary: _isPrimary, ...name }) => name)
    return [personId, {
      nickname: primary?.nickname, callName: primary?.callName, nameType: primary?.type,
      names: names.length > 0 ? names : undefined
    }]
  }))
}

/** Gleicht den Hauptnamen mit der Person ab. */
export function savePrimaryName(database: Database.Database, person: Person): void {
  const values = [
    person.firstName.trim(), person.lastName.trim(), person.nickname?.trim() || null,
    person.nameType?.trim() || unspecifiedType
  ]
  const result = prepared(database, `
    UPDATE person_names SET given_name = ?, surname = ?, nickname = ?, name_type = ?
    WHERE person_id = ? AND is_primary = 1 AND deleted_at IS NULL
  `).run(...values, person.id)
  if (result.changes > 0) return
  prepared(database, `
    INSERT INTO person_names (given_name, surname, nickname, name_type, person_id, id, is_primary)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(...values, person.id, crypto.randomUUID())
}

/** Ersetzt die weiteren Namen einer Person; undefined lässt sie unverändert. */
export function saveNames(database: Database.Database, personId: string, names: PersonName[] | undefined): void {
  if (!names) return
  const update = prepared(database, `
    UPDATE person_names SET given_name = ?, surname = ?, nickname = ?, name_type = ?
    WHERE id = ? AND person_id = ? AND is_primary = 0 AND deleted_at IS NULL
  `)
  const insert = prepared(database, `
    INSERT INTO person_names (given_name, surname, nickname, name_type, id, person_id, is_primary)
    VALUES (?, ?, ?, ?, ?, ?, 0)
  `)
  for (const name of names) {
    const values = [
      name.firstName, name.lastName, name.nickname ?? null, name.type ?? unspecifiedType, name.id, personId
    ]
    if (update.run(...values).changes === 0) insert.run(...values)
  }
  prepared(database, `
    UPDATE person_names SET deleted_at = ?
    WHERE person_id = ? AND is_primary = 0 AND deleted_at IS NULL AND id NOT IN (SELECT value FROM json_each(?))
  `).run(new Date().toISOString(), personId, JSON.stringify(names.map((name) => name.id)))
}

/** Eigener Schritt, weil der Nachtrag für Schema 7 die Spalte noch nicht kennt. */
export function saveCallNames(database: Database.Database, person: Person, names: PersonName[] | undefined): void {
  prepared(database, `
    UPDATE person_names SET call_name = ? WHERE person_id = ? AND is_primary = 1 AND deleted_at IS NULL
  `).run(person.callName?.trim() || null, person.id)
  const update = prepared(database, 'UPDATE person_names SET call_name = ? WHERE id = ? AND person_id = ?')
  for (const name of names ?? []) update.run(name.callName ?? null, name.id, person.id)
}

/** Eigener Schritt, weil der Nachtrag für Schema 7 die Spalte noch nicht kennt. */
export function saveEventAccuracies(database: Database.Database, events: FurtherEvent[] | undefined): void {
  const update = prepared(database, 'UPDATE events SET place_accuracy = ? WHERE id = ?')
  for (const event of events ?? []) update.run(event.placeAccuracy ?? null, event.id)
}

/**
 * Ersetzt die weiteren Ereignisse einer Person oder Partnerschaft; undefined lässt sie unverändert. Liefert, welche dabei
 * entfallen sind; deren Beteiligte löscht der Aufrufer, weil der Nachtrag für Schema 7 noch keine kennt.
 */
export function saveEvents(
  database: Database.Database, owner: Owner, events: FurtherEvent[] | undefined
): { removed: string[]; now: string } | undefined {
  if (!events) return undefined
  const [column, ownerId] = 'personId' in owner
    ? ['person_id', owner.personId] : ['relationship_id', owner.relationshipId]
  const now = new Date().toISOString()
  const update = prepared(database, `
    UPDATE events SET type = ?, value = ?, date = ?, place = ?, description = ?, notes = ?, updated_at = ?
    WHERE id = ? AND ${column} = ? AND deleted_at IS NULL
  `)
  const insert = prepared(database, `
    INSERT INTO events (type, value, date, place, description, notes, updated_at, id, ${column}, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const event of events) {
    const values = [
      event.type, event.value ?? null, event.date ?? null, event.place ?? null, event.description ?? null,
      event.notes ?? null, now, event.id, ownerId
    ]
    if (update.run(...values).changes === 0) insert.run(...values, now)
  }
  const kept = JSON.stringify(events.map((event) => event.id))
  const isRemoved = `${column} = ? AND deleted_at IS NULL AND id NOT IN (SELECT value FROM json_each(?))`
  const removed = prepared(database, `SELECT id FROM events WHERE ${isRemoved}`).all(ownerId, kept) as Array<{ id: string }>
  if (removed.length > 0) {
    prepared(database, `UPDATE events SET deleted_at = ?, updated_at = ? WHERE ${isRemoved}`).run(now, now, ownerId, kept)
  }
  return { removed: removed.map(({ id }) => id), now }
}
