import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { isInsideItself, parentsOf } from '../shared/place-details'
import { eventFacts, readFormerNames, roleLabels, roundCoordinate } from '../shared/research'
import type { EventFact, Participant, PlaceDetails, Repository, Task } from '../shared/types'
import { currentPersonIds } from './merged-records'
import { prepared } from './prepared'
import { placeId } from './research-ids'
import { withoutNulls } from './rows'

const trimmed = (text: unknown): string | undefined => typeof text === 'string' && text.trim() ? text.trim() : undefined

const removeRow = (database: Database.Database, table: string, id: string, message: string): void => {
  const now = new Date().toISOString()
  const { changes } = prepared(database, `UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`)
    .run(now, now, id)
  if (changes !== 1) throw new Error(message)
}

const isActivePerson = (database: Database.Database, id: string): boolean =>
  prepared(database, 'SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL').get(id) !== undefined
const isActivePartnership = (database: Database.Database, id: string): boolean => prepared(database, `
  SELECT 1 FROM relationships WHERE id = ? AND relationship_type = 'partner' AND deleted_at IS NULL
`).get(id) !== undefined

type Owner = { personId?: string; relationshipId?: string }

function assertOwner(database: Database.Database, { personId, relationshipId }: Owner): void {
  if (personId ? !isActivePerson(database, personId) : !isActivePartnership(database, relationshipId ?? '')) {
    throw new Error('Die Person oder Partnerschaft wurde nicht gefunden.')
  }
}

/** Prüft auch, dass das Ereignis zu dieser Person oder Partnerschaft gehört. */
export function assertEventOf(
  database: Database.Database, { personId, relationshipId, fact, detailId }: Owner & { fact: EventFact; detailId?: string }
): void {
  const allowed: EventFact[] = personId ? ['birth', 'death', 'event'] : ['marriage', 'divorce', 'event']
  if (!eventFacts.includes(fact) || !allowed.includes(fact) || (fact === 'event') !== Boolean(detailId)) {
    throw new Error('Das Ereignis ist ungültig.')
  }
  if (detailId && !prepared(database, `
    SELECT 1 FROM events WHERE id = ? AND person_id IS ? AND relationship_id IS ? AND deleted_at IS NULL
  `).get(detailId, personId ?? null, relationshipId ?? null)) throw new Error('Das Ereignis wurde nicht gefunden.')
}

/**
 * Liefert Beteiligte nur an Ereignissen, die es gibt, und nur mit vorhandenen Personen. Wurde die beteiligte Person
 * zusammengeführt, steht hier die verbleibende.
 */
export function listParticipants(database: Database.Database): Participant[] {
  const currentId = currentPersonIds(database)
  return database.prepare(`
    SELECT entry.id, entry.person_id AS personId, entry.relationship_id AS relationshipId, entry.fact,
           entry.detail_id AS detailId, entry.participant_id AS participantId, entry.name, entry.role,
           entry.role_text AS roleText, entry.notes
    FROM participants AS entry
    LEFT JOIN people AS person ON person.id = entry.person_id
    LEFT JOIN relationships AS relationship ON relationship.id = entry.relationship_id
    LEFT JOIN people AS first_person ON first_person.id = relationship.from_person_id
    LEFT JOIN people AS second_person ON second_person.id = relationship.to_person_id
    LEFT JOIN events AS event ON event.id = entry.detail_id
    WHERE entry.deleted_at IS NULL AND CASE WHEN entry.person_id IS NOT NULL THEN person.deleted_at IS NULL
        ELSE relationship.relationship_type = 'partner' AND relationship.deleted_at IS NULL
          AND first_person.deleted_at IS NULL AND second_person.deleted_at IS NULL END
      AND CASE entry.fact WHEN 'birth' THEN 1 WHEN 'death' THEN person.deceased WHEN 'marriage' THEN relationship.married
        WHEN 'divorce' THEN relationship.divorced ELSE event.id IS NOT NULL AND event.deleted_at IS NULL END
    ORDER BY entry.rowid
  `).all().flatMap((row) => {
    const entry = withoutNulls<Participant>(row)
    if (!entry.participantId) return [entry]
    const participantId = currentId(entry.participantId)
    return participantId === null ? [] : [{ ...entry, participantId }]
  })
}

/** Legt einen Eintrag ohne Kennung neu an, sonst wird er geändert; Person oder Partnerschaft bleiben dabei fest. */
export function saveParticipant(database: Database.Database, input: Participant): Participant {
  const name = trimmed(input.name)
  const entry: Participant = {
    id: input.id, ...input.personId ? { personId: input.personId } : { relationshipId: input.relationshipId },
    fact: input.fact, detailId: input.detailId || undefined,
    ...input.participantId ? { participantId: input.participantId } : { name },
    role: input.role, roleText: trimmed(input.roleText), notes: trimmed(input.notes)
  }
  if (Boolean(input.personId) === Boolean(input.relationshipId)) throw new Error('Beteiligte gehören zu genau einer Person oder Partnerschaft.')
  if (!input.participantId && !name) throw new Error('Bitte eine Person auswählen oder einen Namen angeben.')
  if (!Object.hasOwn(roleLabels, entry.role)) throw new Error('Die Rolle ist ungültig.')
  if (entry.role === 'other' && !entry.roleText) throw new Error('Bitte die Rolle angeben.')
  assertOwner(database, entry)
  assertEventOf(database, entry)
  if (entry.participantId && !isActivePerson(database, entry.participantId)) {
    throw new Error('Die beteiligte Person wurde nicht gefunden.')
  }
  const now = new Date().toISOString()
  const values = [
    entry.fact, entry.detailId ?? null, entry.participantId ?? null, entry.name ?? null, entry.role,
    entry.roleText ?? null, entry.notes ?? null, now
  ]
  const owner = [entry.personId ?? null, entry.relationshipId ?? null]
  if (!entry.id) {
    const id = randomUUID()
    prepared(database, `
      INSERT INTO participants (fact, detail_id, participant_id, name, role, role_text, notes, updated_at,
        id, person_id, relationship_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(...values, id, ...owner, now)
    return { ...entry, id }
  }
  const { changes } = prepared(database, `
    UPDATE participants SET fact = ?, detail_id = ?, participant_id = ?, name = ?, role = ?, role_text = ?, notes = ?, updated_at = ?
    WHERE id = ? AND person_id IS ? AND relationship_id IS ? AND deleted_at IS NULL
  `).run(...values, entry.id, ...owner)
  if (changes !== 1) throw new Error('Der Eintrag wurde nicht gefunden.')
  return entry
}

export const deleteParticipant = (database: Database.Database, id: string): void =>
  removeRow(database, 'participants', id, 'Der Eintrag wurde nicht gefunden.')

/** Zusammen mit dem Ereignis gelöscht, tragen Beteiligte denselben Zeitpunkt und kehren mit ihm zurück. */
export function deleteParticipantsOf(database: Database.Database, eventIds: string[], now: string): void {
  prepared(database, `
    UPDATE participants SET deleted_at = @now, updated_at = @now
    WHERE deleted_at IS NULL AND detail_id IN (SELECT value FROM json_each(@ids))
  `).run({ now, ids: JSON.stringify(eventIds) })
}

export const listRepositories = (database: Database.Database): Repository[] => database.prepare(`
  SELECT id, name, address, url, notes FROM repositories WHERE deleted_at IS NULL ORDER BY name, rowid
`).all().map((row) => withoutNulls<Repository>(row))

export function saveRepository(database: Database.Database, input: Repository): Repository {
  const name = trimmed(input.name)
  if (!name) throw new Error('Bitte einen Namen für das Archiv angeben.')
  const entry: Repository = {
    id: input.id || randomUUID(), name, address: trimmed(input.address), url: trimmed(input.url), notes: trimmed(input.notes)
  }
  const values = [name, entry.address ?? null, entry.url ?? null, entry.notes ?? null, new Date().toISOString(), entry.id]
  if (!input.id) {
    prepared(database, 'INSERT INTO repositories (name, address, url, notes, updated_at, id) VALUES (?, ?, ?, ?, ?, ?)').run(...values)
  } else if (prepared(database, `
    UPDATE repositories SET name = ?, address = ?, url = ?, notes = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL
  `).run(...values).changes !== 1) throw new Error('Das Archiv wurde nicht gefunden.')
  return entry
}

/** Die Quellen behalten ihren Verweis und zeigen das Archiv nach dem Wiederherstellen wieder. */
export const deleteRepository = (database: Database.Database, id: string): void =>
  removeRow(database, 'repositories', id, 'Das Archiv wurde nicht gefunden.')

export const listPlaceDetails = (database: Database.Database): PlaceDetails[] => (database.prepare(`
  SELECT name, other_names AS otherNames, parent, latitude, longitude, notes
  FROM place_details WHERE deleted_at IS NULL ORDER BY name
`).all() as Array<{ otherNames: string | null }>).map(({ otherNames, ...row }) => ({
  ...withoutNulls<PlaceDetails>(row), ...otherNames ? { otherNames: readFormerNames(otherNames) } : {}
}))

function coordinate(value: unknown, limit: number): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !(Math.abs(value) <= limit)) throw new Error('Die Koordinaten sind ungültig.')
  return roundCoordinate(value)
}

/** Mit „parent“ als neuem übergeordneten Ort. */
function wouldBeInsideItself(database: Database.Database, name: string, parent: string): boolean {
  return isInsideItself(name, new Map([...parentsOf(listPlaceDetails(database)), [name, parent]]))
}

/** Ersetzt alle Angaben zu diesem Ortstext. */
export function savePlaceDetails(database: Database.Database, input: PlaceDetails): PlaceDetails {
  const name = trimmed(input.name)
  if (!name) throw new Error('Der Ort ist ungültig.')
  const [latitude, longitude] = [coordinate(input.latitude, 90), coordinate(input.longitude, 180)]
  if ((latitude === undefined) !== (longitude === undefined)) throw new Error('Bitte Breite und Länge angeben.')
  const otherNames = (input.otherNames ?? []).flatMap(({ name: former, period }) => {
    const text = trimmed(former)
    return text ? [{ name: text, ...trimmed(period) ? { period: trimmed(period) } : {} }] : []
  })
  const entry: PlaceDetails = {
    name, ...otherNames.length > 0 ? { otherNames } : {}, parent: trimmed(input.parent), latitude, longitude, notes: trimmed(input.notes)
  }
  if (entry.parent && wouldBeInsideItself(database, name, entry.parent)) {
    throw new Error(entry.parent === name ? 'Ein Ort liegt nicht in sich selbst. Bitte einen anderen übergeordneten Ort angeben.'
      : `„${entry.parent}“ liegt selbst in „${name}“. Bitte einen anderen übergeordneten Ort angeben.`)
  }
  prepared(database, `
    INSERT INTO place_details (id, name, other_names, parent, latitude, longitude, notes, updated_at)
    VALUES (@id, @name, @otherNames, @parent, @latitude, @longitude, @notes, @now)
    ON CONFLICT (id) DO UPDATE SET other_names = @otherNames, parent = @parent, latitude = @latitude,
      longitude = @longitude, notes = @notes, updated_at = @now, deleted_at = NULL
  `).run({
    id: placeId(name), name, otherNames: otherNames.length > 0 ? JSON.stringify(otherNames) : null, parent: entry.parent ?? null,
    latitude: latitude ?? null, longitude: longitude ?? null, notes: entry.notes ?? null, now: new Date().toISOString()
  })
  return entry
}

/** Nach dem Umbenennen gelten die Angaben auch für die neue Schreibweise, wenn sie noch keine hat. Die alten bleiben. */
export function copyPlaceDetails(database: Database.Database, from: string, to: string): void {
  const [source, target] = [from.trim(), to.trim()]
  if (source === target) return
  const { changes } = prepared(database, `
    INSERT INTO place_details (id, name, other_names, parent, latitude, longitude, notes, updated_at)
    SELECT @id, @target, other_names, parent, latitude, longitude, notes, @now FROM place_details
    WHERE id = @source AND deleted_at IS NULL AND coalesce(other_names, parent, latitude, notes) IS NOT NULL
    ON CONFLICT (id) DO UPDATE SET other_names = excluded.other_names, parent = excluded.parent, latitude = excluded.latitude,
      longitude = excluded.longitude, notes = excluded.notes, updated_at = excluded.updated_at, deleted_at = NULL
    WHERE deleted_at IS NOT NULL OR coalesce(other_names, parent, latitude, notes) IS NULL
  `).run({ id: placeId(target), target, source: placeId(source), now: new Date().toISOString() })
  if (changes === 0) return
  const parents = parentsOf(listPlaceDetails(database))
  // Aus „Ulm“ wird sein übergeordneter Ort „Württemberg“; mit der Kopie läge er in sich selbst.
  if (isInsideItself(target, parents)) prepared(database, 'UPDATE place_details SET parent = NULL WHERE id = ?').run(placeId(target))
}

/** Aufgaben entfernter Personen fehlen, bis diese wiederhergestellt sind. */
export const listTasks = (database: Database.Database): Task[] => {
  const currentId = currentPersonIds(database)
  return database.prepare(`
    SELECT task.id, task.person_id AS personId, task.relationship_id AS relationshipId, task.text, task.description,
           task.done_at AS doneAt, task.created_at AS createdAt
    FROM tasks AS task LEFT JOIN relationships AS relationship ON relationship.id = task.relationship_id
    LEFT JOIN people AS first_person ON first_person.id = relationship.from_person_id
    LEFT JOIN people AS second_person ON second_person.id = relationship.to_person_id
    WHERE task.deleted_at IS NULL AND (task.relationship_id IS NULL OR (relationship.deleted_at IS NULL
      AND relationship.relationship_type = 'partner' AND first_person.deleted_at IS NULL AND second_person.deleted_at IS NULL))
    ORDER BY task.created_at, task.rowid
  `).all().flatMap((row) => {
    const task = withoutNulls<Task>(row)
    if (!task.personId) return [task]
    // Ein Gerät mit einer älteren Version hängt Aufgaben beim Zusammenführen nicht um.
    const personId = currentId(task.personId)
    return personId === null ? [] : [{ ...task, personId }]
  })
}

export function saveTask(database: Database.Database, input: Omit<Task, 'createdAt'> & { createdAt?: string }): Task {
  const text = trimmed(input.text)
  if (!text) throw new Error('Bitte die Aufgabe angeben.')
  if (input.personId && input.relationshipId) throw new Error('Eine Aufgabe gehört höchstens zu einer Person oder Partnerschaft.')
  if (input.personId || input.relationshipId) assertOwner(database, input)
  if (input.doneAt && Number.isNaN(Date.parse(input.doneAt))) throw new Error('Der Zeitpunkt ist ungültig.')
  const now = new Date().toISOString()
  const owner: Owner = input.personId ? { personId: input.personId } : input.relationshipId ? { relationshipId: input.relationshipId } : {}
  const content = { ...owner, text, description: trimmed(input.description), doneAt: input.doneAt || undefined }
  const values = [
    owner.personId ?? null, owner.relationshipId ?? null, text, content.description ?? null, content.doneAt ?? null, now
  ]
  if (!input.id) {
    const id = randomUUID()
    prepared(database, `
      INSERT INTO tasks (person_id, relationship_id, text, description, done_at, updated_at, id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(...values, id, now)
    return { id, ...content, createdAt: now }
  }
  const row = prepared(database, `
    UPDATE tasks SET person_id = ?, relationship_id = ?, text = ?, description = ?, done_at = ?, updated_at = ?
    WHERE id = ? AND deleted_at IS NULL RETURNING created_at AS createdAt
  `).get(...values, input.id) as { createdAt: string } | undefined
  if (!row) throw new Error('Die Aufgabe wurde nicht gefunden.')
  return { id: input.id, ...content, ...row }
}

export const deleteTask = (database: Database.Database, id: string): void =>
  removeRow(database, 'tasks', id, 'Die Aufgabe wurde nicht gefunden.')
