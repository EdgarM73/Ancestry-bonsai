import type Database from 'better-sqlite3'
import type { PlaceChange, PlaceKind } from '../shared/places'
import { copyPlaceDetails } from './research-db'

const columns: Record<PlaceKind, [table: string, column: string]> = {
  birth: ['people', 'birth_place'],
  death: ['people', 'death_place'],
  marriage: ['relationships', 'marriage_place'],
  divorce: ['relationships', 'divorce_place'],
  event: ['events', 'place']
}

const isChange = (change: PlaceChange | null | undefined): boolean => typeof change?.kind === 'string'
  && Object.hasOwn(columns, change.kind) && [change.id, change.from, change.to].every((text) => typeof text === 'string')
  && change.to.trim() !== ''

/** Ändert nur Orte, die noch so lauten wie in der Vorschau, und liefert diese Änderungen. Bei einem Fehler ändert sich nichts. */
export function renamePlaces(database: Database.Database, changes: PlaceChange[]): PlaceChange[] {
  if (!Array.isArray(changes) || !changes.every(isChange)) throw new Error('Die Änderung der Orte ist ungültig.')
  const now = new Date().toISOString()
  const updates = Object.fromEntries(Object.entries(columns).map(([kind, [table, column]]) => [kind, database.prepare(
    `UPDATE ${table} SET ${column} = ?, updated_at = ? WHERE id = ? AND ${column} = ? AND deleted_at IS NULL`
  )]))
  return database.transaction(() => {
    const done = changes.filter(({ kind, id, from, to }) => from !== to && updates[kind].run(to, now, id, from).changes === 1)
    for (const [from, to] of new Map(done.map(({ from, to }) => [JSON.stringify([from, to]), [from, to] as const])).values()) {
      copyPlaceDetails(database, from, to)
    }
    return done
  })()
}
