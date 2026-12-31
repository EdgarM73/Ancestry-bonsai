import type Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { columnsOf, readGroup, syncTables, type SyncRow, type SyncTableName, type SyncValue } from '../shared/sync-fields'
import { prepared } from './prepared'

/** Was zusammengeführte Personen über ihre Kopien festhalten und wie sich diese wiederfinden lassen. */
export type CopyTable = 'person_names' | 'relationships' | 'events' | 'participants' | 'citations' | 'media_links' | 'portraits'
export type Row = SyncRow & { id: string }
export type Owner = { person_id: string | null; relationship_id: string | null }

export interface Copy {
  table: CopyTable
  id: string
  /** Der Eintrag, von dem die Kopie stammt. */
  from: string
  /** Prüfsumme des Inhalts beim Zusammenführen; weicht sie ab, wurde die Kopie seither geändert. */
  digest: string
}

export interface ChangedGroup {
  table: 'people' | 'person_names' | 'relationships' | 'tasks'
  id: string
  group: string
  before: SyncValue[]
  after: SyncValue[]
}

/** Steht bei der entfernten Person in der Spalte merged_undo. */
export interface MergeRecord {
  copies: Copy[]
  changes: ChangedGroup[]
}

export const digestOf = (content: string): string => createHash('sha256').update(content).digest('hex')

/**
 * Auf allen Geräten gleich, damit ein doppelt ausgeführtes Zusammenführen nichts verdoppelt. Die Zuordnung
 * gehört dazu: Angaben einer Partnerschaft können je nach Gerät zu verschiedenen Beziehungen kommen.
 */
export const copyId = (table: CopyTable, from: string, row: SyncRow): string =>
  `m-${digestOf(JSON.stringify([from, readGroup(table, 'origin', row)])).slice(0, 32)}`

export function findRow(database: Database.Database, table: SyncTableName, id: string): Row | undefined {
  return prepared(database, `SELECT * FROM ${table} WHERE id = ?`).get(id) as Row | undefined
}

export function activeRows(database: Database.Database, table: CopyTable, column: string, ownerId: string): Row[] {
  return prepared(database, `SELECT * FROM ${table} WHERE ${column} = ? AND deleted_at IS NULL ORDER BY rowid`)
    .all(ownerId) as Row[]
}

export const contentGroups = (table: SyncTableName): string[] =>
  Object.keys(syncTables[table].groups).filter((group) => group !== 'origin')

/** Die leeren neuen Angaben eines Mediums zählen nicht, damit Prüfsummen aus der Zeit vor Schema 12 weiter stimmen. */
export const contentOf = (table: SyncTableName, row: SyncRow): SyncValue[][] =>
  contentGroups(table).map((group) => readGroup(table, group, row))
    .filter((values) => table !== 'media_links' || values.some((value) => value !== null))

export function readRecord(row: Row): MergeRecord {
  return row.merged_undo ? JSON.parse(String(row.merged_undo)) as MergeRecord : { copies: [], changes: [] }
}

/**
 * Der Eintrag eines Beteiligten bei der verbleibenden Person; undefined, wenn das Ereignis dort fehlt. „detailOf“ nennt
 * zu einem Ereignis der entfernten Person das entsprechende, zu einer abweichenden Heirat das daraus entstandene.
 */
export function movedParticipant(row: Row, to: Owner, detailOf: (id: string) => string | undefined): Row | undefined {
  const detail = detailOf(row.fact === 'event' ? String(row.detail_id) : `${row.relationship_id}:${row.fact}`)
  if (row.fact === 'event' && !detail) return undefined
  return { ...row, ...to, ...detail ? { fact: 'event', detail_id: detail } : {} }
}

interface MergedOwner {
  from: Owner
  to: Owner
}

/** Zu welcher Person und welchen Partnerschaften die Angaben einer zusammengeführten Person gekommen sind. */
function mergedOwners(database: Database.Database, removed: Row, { copies }: MergeRecord): MergedOwner[] {
  const keptId = String(removed.merged_into)
  const partnerships = prepared(database, `
    SELECT * FROM relationships WHERE relationship_type = 'partner' AND deleted_at IS NULL
      AND (from_person_id = @id OR to_person_id = @id) ORDER BY rowid
  `).all({ id: removed.id }) as Row[]
  return [
    { from: { person_id: removed.id, relationship_id: null }, to: { person_id: keptId, relationship_id: null } },
    ...partnerships.flatMap((row): MergedOwner[] => {
      const other = row.from_person_id === removed.id ? row.to_person_id : row.from_person_id
      const target = copies.find(({ table, from }) => table === 'relationships' && from === row.id)?.id
        ?? prepared(database, `
          SELECT id FROM relationships WHERE relationship_type = 'partner' AND deleted_at IS NULL
            AND ((from_person_id = @keptId AND to_person_id = @other) OR (from_person_id = @other AND to_person_id = @keptId))
        `).pluck().get({ keptId, other }) as string | undefined
      return target ? [{ from: { person_id: null, relationship_id: row.id }, to: { person_id: null, relationship_id: target } }] : []
    })
  ]
}

const ownerColumn = ({ person_id: personId }: Owner): 'person_id' | 'relationship_id' => personId ? 'person_id' : 'relationship_id'
const ownerId = (owner: Owner): string => (owner.person_id ?? owner.relationship_id)!

/** Findet zu Ereignissen der entfernten Person ihre Kopie oder ein gleiches, das es schon gab. */
function mergedDetails(database: Database.Database, { from, to }: MergedOwner, { copies }: MergeRecord) {
  const events = (owner: Owner): Row[] => activeRows(database, 'events', ownerColumn(owner), ownerId(owner))
  const known = new Map(events(to).map((row) => [JSON.stringify(contentOf('events', row)), row.id]))
  const details = new Map(events(from).flatMap((row) => {
    const id = known.get(JSON.stringify(contentOf('events', row)))
    return id ? [[row.id, id] as const] : []
  }))
  for (const copy of copies) if (copy.table === 'events') details.set(copy.from, copy.id)
  return (id: string): string | undefined => details.get(id)
}

/** Nennt für eine zusammengeführte Person die verbleibende und für eine gewöhnlich entfernte null. */
export function currentPersonIds(database: Database.Database): (personId: string) => string | null {
  const deleted = new Map((database.prepare(
    'SELECT id, merged_into AS mergedInto FROM people WHERE deleted_at IS NOT NULL'
  ).all() as Array<{ id: string; mergedInto: string | null }>).map(({ id, mergedInto }) => [id, mergedInto]))
  return (personId) => {
    let id: string | null = personId
    while (id !== null && deleted.has(id)) id = deleted.get(id)!
    return id
  }
}

const listMerged = (database: Database.Database): Row[] => prepared(database,
  'SELECT * FROM people WHERE merged_into IS NOT NULL AND deleted_at IS NOT NULL ORDER BY rowid').all() as Row[]

/**
 * Trägt Beteiligte nach, die erst nach dem Zusammenführen zur entfernten Person kamen, etwa aus deren Originaldatei.
 * Was es bei der verbleibenden Person schon gibt oder gab, bleibt unverändert.
 */
export function copyMergedParticipants(database: Database.Database): void {
  const columns = columnsOf('participants')
  const insert = prepared(database, `
    INSERT INTO participants (id, ${columns.join(', ')}) VALUES (?${', ?'.repeat(columns.length)})
  `)
  // Die verbleibende Person kann selbst zusammengeführt sein, deshalb so lange, bis nichts mehr dazukommt.
  for (let added = true; added;) {
    added = false
    for (const removed of listMerged(database)) {
      const record = readRecord(removed)
      for (const owners of mergedOwners(database, removed, record)) {
        const { from, to } = owners
        const rows = activeRows(database, 'participants', ownerColumn(from), ownerId(from))
        if (rows.length === 0) continue
        const detailOf = mergedDetails(database, owners, record)
        const known = new Set((prepared(database, `SELECT * FROM participants WHERE ${ownerColumn(to)} = ?`)
          .all(ownerId(to)) as Row[]).map((row) => JSON.stringify(contentOf('participants', row))))
        for (const row of rows) {
          const moved = movedParticipant(row, to, detailOf)
          if (!moved) continue
          const id = copyId('participants', row.id, moved)
          const content = JSON.stringify(contentOf('participants', moved))
          if (known.has(content) || findRow(database, 'participants', id)) continue
          insert.run(id, ...columns.map((column) => moved[column]))
          known.add(content)
          added = true
        }
      }
    }
  }
}

/** Nachgetragene Kopien stehen nicht in „merged_undo“; erkannt werden sie an ihrer berechneten Kennung. */
export function addedCopies(database: Database.Database, removed: Row, record: MergeRecord): Copy[] {
  const known = new Set(record.copies.map(({ id }) => id))
  return mergedOwners(database, removed, record).flatMap((owners): Copy[] => {
    const { from, to } = owners
    const detailOf = mergedDetails(database, owners, record)
    return activeRows(database, 'participants', ownerColumn(from), ownerId(from)).flatMap((row): Copy[] => {
      const moved = movedParticipant(row, to, detailOf)
      const id = moved && copyId('participants', row.id, moved)
      return moved && id && !known.has(id)
        ? [{ table: 'participants', id, from: row.id, digest: digestOf(JSON.stringify(contentOf('participants', moved))) }] : []
    })
  })
}

/** Woher die Kopien aller geltenden Zusammenführungen stammen. */
export const listCopyOrigins = (database: Database.Database): Map<string, string> =>
  new Map(listMerged(database).flatMap((removed) => {
    const record = readRecord(removed)
    return [...record.copies, ...addedCopies(database, removed, record)].map(({ id, from }) => [id, from] as const)
  }))
