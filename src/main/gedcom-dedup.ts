import type Database from 'better-sqlite3'
import { matchKnownPeople } from '../shared/gedcom-dedup'
import type { EarlierImport, KnownPerson } from '../shared/gedcom-dedup'
import type { Person } from '../shared/types'

/** Ordnet Personen anhand der in der Datenbank gespeicherten früheren Importe zu. */
export function findKnownPeople(database: Database.Database, incoming: Person[]): Map<string, KnownPerson> {
  return matchKnownPeople(earlierImports(database), incoming)
}

/** Die neuesten zuerst. */
export function* earlierImports(database: Database.Database): Generator<EarlierImport> {
  const sources = database.prepare(
    'SELECT id, original_content AS content FROM gedcom_import_sources ORDER BY imported_at DESC, rowid DESC'
  )
  const mappings = database.prepare(
    'SELECT source_id AS sourceId, person_id AS personId FROM gedcom_person_mappings WHERE import_id = ?'
  )
  const deleted = new Map((database.prepare(
    'SELECT id, merged_into AS mergedInto FROM people WHERE deleted_at IS NOT NULL'
  ).all() as Array<{ id: string; mergedInto: string | null }>).map(({ id, mergedInto }) => [id, mergedInto]))
  /** Für eine zusammengeführte Person steht die verbleibende; gewöhnlich entfernte entfallen. */
  const currentId = (personId: string): string | null => {
    let id: string | null = personId
    while (id !== null && deleted.has(id)) id = deleted.get(id)!
    return id
  }
  for (const source of sources.iterate() as IterableIterator<{ id: string; content: Buffer }>) {
    const mapping = (mappings.all(source.id) as EarlierImport['mapping']).flatMap(({ sourceId, personId }) => {
      const current = currentId(personId)
      return current === null ? [] : [{ sourceId, personId: current, originalId: personId }]
    })
    yield { text: source.content.toString('utf8'), mapping }
  }
}
