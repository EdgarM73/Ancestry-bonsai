import type Database from 'better-sqlite3'
import { listDeletedMedia, listDeletedResearch, listDeletedSources, recordOwners } from '../shared/deleted-records'
import type { DeletedParticipant, DeletedTask, OwnedEvent } from '../shared/deleted-records'
import type { Citation, DeletedRecord, Media, MediaLink, Repository, Source } from '../shared/types'
import { listCopyOrigins } from './merged-records'
import { listPeople, listRelationships } from './people-db'
import { withoutNulls } from './rows'

/** Einträge einer Beziehung, die keine Partnerschaft mehr ist, zeigt niemand; zurückgeholt machten sie sie im Abgleich wieder dazu. */
const ofPartners = "relationship_id IN (SELECT id FROM relationships WHERE relationship_type = 'partner')"

export function listDeletedRecords(database: Database.Database): DeletedRecord[] {
  const read = <T>(sql: string): Array<T & { deletedAt?: string }> =>
    database.prepare(sql).all().map((row) => withoutNulls<T & { deletedAt?: string }>(row))
  const people = listPeople(database)
  const owners = recordOwners(people, listRelationships(database))
  // Beim Trennen entfernte Kopien gehören zu keiner geltenden Zusammenführung mehr; ihre Originale sind wieder da.
  let copies: Map<string, string> | undefined
  const isLeftover = ({ id }: { id: string }): boolean => id.startsWith('m-') && !(copies ??= listCopyOrigins(database)).has(id)
  return [
    ...listDeletedSources(
      read<Source>('SELECT id, title, author, publication, deleted_at AS deletedAt FROM sources'),
      read<Citation>(`
        SELECT id, source_id AS sourceId, person_id AS personId, relationship_id AS relationshipId, fact, page, date,
               quality, deleted_at AS deletedAt
        FROM citations WHERE deleted_at IS NOT NULL
      `).filter((citation) => !isLeftover(citation)), owners
    ),
    ...listDeletedMedia(
      read<Media>('SELECT id, title, file, deleted_at AS deletedAt FROM media WHERE deleted_at IS NOT NULL'),
      read<MediaLink>(`
        SELECT id, media_id AS mediaId, person_id AS personId, relationship_id AS relationshipId,
               deleted_at AS deletedAt
        FROM media_links WHERE deleted_at IS NOT NULL AND source_id IS NULL
      `), owners
    ),
    ...listDeletedResearch({
      events: read<OwnedEvent>(`
        SELECT id, person_id AS personId, relationship_id AS relationshipId, type, value, date, place,
               place_accuracy AS placeAccuracy, description, notes, deleted_at AS deletedAt FROM events
        WHERE relationship_id IS NULL OR ${ofPartners}
      `).filter((event) => !event.deletedAt || !isLeftover(event)),
      participants: read<DeletedParticipant>(`
        SELECT id, person_id AS personId, relationship_id AS relationshipId, fact, detail_id AS detailId,
               participant_id AS participantId, name, role, role_text AS roleText, deleted_at AS deletedAt
        FROM participants WHERE deleted_at IS NOT NULL AND (relationship_id IS NULL OR ${ofPartners})
      `).filter((entry) => !isLeftover(entry)),
      repositories: read<Repository>('SELECT id, name, address, deleted_at AS deletedAt FROM repositories WHERE deleted_at IS NOT NULL'),
      tasks: read<DeletedTask>(`
        SELECT id, person_id AS personId, relationship_id AS relationshipId, text, description, deleted_at AS deletedAt
        FROM tasks WHERE deleted_at IS NOT NULL
      `)
    }, people, owners)
  ]
}

/** Inzwischen kann aus der Partnerschaft eine andere Beziehung geworden sein, die nichts davon trägt. */
const hasOwner = `(person_id IS NOT NULL
  OR relationship_id IN (SELECT id FROM relationships WHERE relationship_type = 'partner'))`

const researchTables: Partial<Record<DeletedRecord['kind'], [table: string, message: string]>> = {
  event: ['events', 'Das Ereignis'], participant: ['participants', 'Der Eintrag'], repository: ['repositories', 'Das Archiv'],
  task: ['tasks', 'Die Aufgabe']
}

function restoreResearch(database: Database.Database, kind: DeletedRecord['kind'], id: string, now: string): void {
  const [table, label] = researchTables[kind]!
  const row = database.prepare(`SELECT deleted_at AS deletedAt FROM ${table} WHERE id = ? AND deleted_at IS NOT NULL${
    kind === 'repository' ? '' : kind === 'task' ? ` AND (${hasOwner} OR relationship_id IS NULL)` : ` AND ${hasOwner}`}${
    kind === 'participant' ? ' AND (detail_id IS NULL OR detail_id IN (SELECT id FROM events WHERE deleted_at IS NULL))' : ''}`)
    .get(id) as { deletedAt: string } | undefined
  if (!row) throw new Error(`${label} kann nicht wiederhergestellt werden.`)
  database.prepare(`UPDATE ${table} SET deleted_at = NULL, updated_at = ? WHERE id = ?`).run(now, id)
  if (kind === 'event') {
    database.prepare('UPDATE participants SET deleted_at = NULL, updated_at = ? WHERE detail_id = ? AND deleted_at = ?')
      .run(now, id, row.deletedAt)
  }
}

export function restoreRecord(database: Database.Database, kind: DeletedRecord['kind'], id: string): void {
  if (!['source', 'citation', 'media'].includes(kind) && !Object.hasOwn(researchTables, kind)) {
    throw new Error('Unbekannte Art eines gelöschten Eintrags.')
  }
  const now = new Date().toISOString()
  database.transaction(() => {
    if (Object.hasOwn(researchTables, kind)) return restoreResearch(database, kind, id, now)
    if (kind === 'citation') {
      const result = database.prepare(`
        UPDATE citations SET deleted_at = NULL, updated_at = ?
        WHERE id = ? AND deleted_at IS NOT NULL AND ${hasOwner}
          AND source_id IN (SELECT id FROM sources WHERE deleted_at IS NULL)
      `).run(now, id)
      if (result.changes !== 1) throw new Error('Der Beleg kann nicht wiederhergestellt werden.')
      return
    }
    const table = kind === 'source' ? 'sources' : 'media'
    const row = database.prepare(`SELECT deleted_at AS deletedAt FROM ${table} WHERE id = ? AND deleted_at IS NOT NULL`)
      .get(id) as { deletedAt: string } | undefined
    if (!row) {
      throw new Error(`${kind === 'source' ? 'Die Quelle' : 'Das Medium'} kann nicht wiederhergestellt werden.`)
    }
    database.prepare(`UPDATE ${table} SET deleted_at = NULL, updated_at = ? WHERE id = ?`).run(now, id)
    if (kind === 'source') {
      database.prepare(`
        UPDATE citations SET deleted_at = NULL, updated_at = ? WHERE source_id = ? AND deleted_at = ? AND ${hasOwner}
      `).run(now, id, row.deletedAt)
    } else {
      database.prepare(`
        UPDATE media_links SET deleted_at = NULL WHERE media_id = ? AND deleted_at = ? AND (${hasOwner} OR source_id IS NOT NULL)
      `).run(id, row.deletedAt)
      // Hat die Person inzwischen ein anderes Porträt, bleibt dieses.
      database.prepare(`
        UPDATE portraits SET deleted_at = NULL WHERE media_id = ? AND deleted_at = ?
          AND person_id NOT IN (SELECT person_id FROM portraits WHERE deleted_at IS NULL)
      `).run(id, row.deletedAt)
    }
  })()
}
