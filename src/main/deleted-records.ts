import type Database from 'better-sqlite3'
import { listDeletedMedia, listDeletedSources, recordOwners } from '../shared/deleted-records'
import type { Citation, DeletedRecord, Media, MediaLink, Source } from '../shared/types'
import { listPeople, listRelationships } from './people-db'
import { withoutNulls } from './rows'

export function listDeletedRecords(database: Database.Database): DeletedRecord[] {
  const read = <T>(sql: string): Array<T & { deletedAt?: string }> =>
    database.prepare(sql).all().map((row) => withoutNulls<T & { deletedAt?: string }>(row))
  const owners = recordOwners(listPeople(database), listRelationships(database))
  return [
    ...listDeletedSources(
      read<Source>('SELECT id, title, author, publication, deleted_at AS deletedAt FROM sources'),
      read<Citation>(`
        SELECT id, source_id AS sourceId, person_id AS personId, relationship_id AS relationshipId, fact, page, date,
               quality, deleted_at AS deletedAt
        FROM citations WHERE deleted_at IS NOT NULL
      `), owners
    ),
    ...listDeletedMedia(
      read<Media>('SELECT id, title, file, deleted_at AS deletedAt FROM media WHERE deleted_at IS NOT NULL'),
      read<MediaLink>(`
        SELECT id, media_id AS mediaId, person_id AS personId, relationship_id AS relationshipId,
               deleted_at AS deletedAt
        FROM media_links WHERE deleted_at IS NOT NULL
      `), owners
    )
  ]
}

/** Inzwischen kann aus der Partnerschaft eine andere Beziehung geworden sein, die nichts davon trägt. */
const hasOwner = `(person_id IS NOT NULL
  OR relationship_id IN (SELECT id FROM relationships WHERE relationship_type = 'partner'))`

export function restoreRecord(database: Database.Database, kind: DeletedRecord['kind'], id: string): void {
  if (!['source', 'citation', 'media'].includes(kind)) throw new Error('Unbekannte Art eines gelöschten Eintrags.')
  const now = new Date().toISOString()
  database.transaction(() => {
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
      database.prepare(`UPDATE media_links SET deleted_at = NULL WHERE media_id = ? AND deleted_at = ? AND ${hasOwner}`)
        .run(id, row.deletedAt)
    }
  })()
}
