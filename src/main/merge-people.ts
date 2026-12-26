import type Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { joinTexts, mergePersons } from '../shared/merge-people'
import { mediaKey } from '../shared/media'
import { displayName } from '../shared/person-name'
import { relationshipLabels } from '../shared/relationship'
import { sourceKey } from '../shared/source'
import { columnsOf, readGroup, syncTables, type SyncRow, type SyncTableName, type SyncValue } from '../shared/sync-fields'
import type { MergeChoices, MergeResult, Source } from '../shared/types'
import { unspecifiedType } from './details-db'
import { listPeople, softDeletePerson, updatePerson } from './people-db'
import { prepared } from './prepared'

/**
 * Führt zwei Einträge derselben Person zusammen. Die Angaben der entfernten Person werden kopiert statt
 * umgehängt: Der Geräteabgleich lässt den Besitzer eines Eintrags nicht ändern, und mit den unberührten
 * Originalen lässt sich der Schritt jederzeit zurücknehmen.
 */

type CopyTable = 'person_names' | 'relationships' | 'events' | 'citations' | 'media_links'
type Row = SyncRow & { id: string }
type Owner = { person_id: string | null; relationship_id: string | null }

interface Copy {
  table: CopyTable
  id: string
  /** Der Eintrag, von dem die Kopie stammt. */
  from: string
  /** Prüfsumme des Inhalts beim Zusammenführen; weicht sie ab, wurde die Kopie seither geändert. */
  digest: string
}

interface ChangedGroup {
  table: 'people' | 'person_names' | 'relationships'
  id: string
  group: string
  before: SyncValue[]
  after: SyncValue[]
}

/** Steht bei der entfernten Person in der Spalte merged_undo. */
interface MergeRecord {
  copies: Copy[]
  changes: ChangedGroup[]
}

const digestOf = (content: string): string => createHash('sha256').update(content).digest('hex')

/**
 * Auf allen Geräten gleich, damit ein doppelt ausgeführtes Zusammenführen nichts verdoppelt. Die Zuordnung
 * gehört dazu: Angaben einer Partnerschaft können je nach Gerät zu verschiedenen Beziehungen kommen.
 */
const copyId = (table: CopyTable, from: string, row: SyncRow): string =>
  `m-${digestOf(JSON.stringify([from, readGroup(table, 'origin', row)])).slice(0, 32)}`

const isSame = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right)

function findRow(database: Database.Database, table: SyncTableName, id: string): Row | undefined {
  return prepared(database, `SELECT * FROM ${table} WHERE id = ?`).get(id) as Row | undefined
}

function activeRows(database: Database.Database, table: CopyTable, column: string, ownerId: string): Row[] {
  return prepared(database, `SELECT * FROM ${table} WHERE ${column} = ? AND deleted_at IS NULL ORDER BY rowid`)
    .all(ownerId) as Row[]
}

const contentGroups = (table: SyncTableName): string[] =>
  Object.keys(syncTables[table].groups).filter((group) => group !== 'origin')

const contentOf = (table: SyncTableName, row: SyncRow): SyncValue[][] =>
  contentGroups(table).map((group) => readGroup(table, group, row))

function readRecord(row: Row): MergeRecord {
  return row.merged_undo ? JSON.parse(String(row.merged_undo)) as MergeRecord : { copies: [], changes: [] }
}

/** Beziehungen zusammengeführter Einträge zählen nicht mehr. */
function isAncestor(database: Database.Database, ancestorId: string, personId: string): boolean {
  return prepared(database, `
    WITH RECURSIVE descendants(id) AS (
      SELECT relationship.to_person_id FROM relationships AS relationship
      WHERE relationship.from_person_id = @ancestorId AND ${activeParental}
      UNION
      SELECT relationship.to_person_id
      FROM descendants JOIN relationships AS relationship ON relationship.from_person_id = descendants.id
      WHERE ${activeParental}
    )
    SELECT 1 FROM descendants WHERE id = @personId
  `).get({ ancestorId, personId }) !== undefined
}

const activeParental = `relationship.relationship_type <> 'partner' AND relationship.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM people AS merged WHERE merged.id IN (relationship.from_person_id, relationship.to_person_id)
      AND merged.merged_into IS NOT NULL AND merged.deleted_at IS NOT NULL
  )`

/** Nennt den Grund, aus dem sich zwei Personen nicht zusammenführen lassen. */
export function findMergeProblem(database: Database.Database, firstId: string, secondId: string): string | null {
  const find = prepared(database, 'SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL')
  if (firstId === secondId) return 'Bitte zwei verschiedene Personen auswählen.'
  if (!find.get(firstId) || !find.get(secondId)) return 'Eine der beiden Personen ist nicht mehr vorhanden.'
  const direct = prepared(database, `
    SELECT relationship_type AS type FROM relationships
    WHERE deleted_at IS NULL AND ((from_person_id = @firstId AND to_person_id = @secondId)
      OR (from_person_id = @secondId AND to_person_id = @firstId))
  `).get({ firstId, secondId }) as { type: keyof typeof relationshipLabels } | undefined
  if (direct) {
    return `Zwischen beiden Personen ist eine Beziehung eingetragen (${relationshipLabels[direct.type]}). `
      + 'Sind sie dieselbe Person, entfernen Sie bitte zuerst diese Beziehung.'
  }
  if (isAncestor(database, firstId, secondId) || isAncestor(database, secondId, firstId)) {
    return 'Eine der beiden Personen ist als Vorfahr der anderen eingetragen. Zusammengeführt wäre sie ihr eigener '
      + 'Vorfahr. Sind sie dieselbe Person, entfernen Sie bitte zuerst die falsche Beziehung dazwischen.'
  }
  return null
}

class Merger {
  private readonly now = new Date().toISOString()
  private readonly copies = new Map<string, Copy>()
  private readonly changes: ChangedGroup[] = []
  private readonly earlier: MergeRecord
  /** Namen und Ereignisse der entfernten Person und wo sie jetzt stehen. */
  private readonly details = new Map<string, string>()

  constructor(
    private readonly database: Database.Database, private readonly keptId: string, private readonly removed: Row
  ) {
    // Die Person kann nach einem Widerspruch zwischen zwei Geräten zurückgekehrt sein.
    this.earlier = removed.merged_into === keptId ? readRecord(removed) : { copies: [], changes: [] }
  }

  private track(table: ChangedGroup['table'], id: string, action: () => void): void {
    const before = findRow(this.database, table, id)
    action()
    const after = findRow(this.database, table, id)
    if (!before || !after) return
    for (const group of contentGroups(table)) {
      const [old, next] = [readGroup(table, group, before), readGroup(table, group, after)]
      if (!isSame(old, next)) this.changes.push({ table, id, group, before: old, after: next })
    }
  }

  private copy(table: CopyTable, source: Row, replaced: Partial<SyncRow>, from = source.id): string {
    const columns = columnsOf(table)
    const row: SyncRow = { ...source, ...replaced, deleted_at: null, ...syncTables[table].hasUpdatedAt ? { updated_at: this.now } : {} }
    const id = copyId(table, from, row)
    const existing = findRow(this.database, table, id)
    if (!existing) {
      prepared(this.database, `INSERT INTO ${table} (id, ${columns.join(', ')}) VALUES (?${', ?'.repeat(columns.length)})`)
        .run(id, ...columns.map((column) => row[column]))
    } else if (existing.deleted_at !== null || this.isUnchanged(table, existing)) {
      const { origin } = syncTables[table].groups
      const own = columns.filter((column) => !origin.includes(column))
      prepared(this.database, `UPDATE ${table} SET ${own.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`)
        .run(...own.map((column) => row[column]), id)
    } else {
      // Seither von Hand geändert; das gilt weiter.
      return id
    }
    this.copies.set(id, { table, id, from, digest: '' })
    return id
  }

  private isUnchanged(table: CopyTable, row: Row): boolean {
    return this.earlier.copies.some((copy) => copy.id === row.id
      && copy.digest === digestOf(JSON.stringify(contentOf(table, row))))
  }

  /** Kopiert Einträge, die es bei der verbleibenden Person noch nicht mit demselben Inhalt gibt. */
  private copyMissing(table: CopyTable, rows: Row[], existing: Row[], owner: Partial<Owner>, contentKey: (row: Row) => unknown): void {
    const known = new Map(existing.map((row) => [JSON.stringify(contentKey(row)), row.id]))
    for (const row of rows) {
      const key = JSON.stringify(contentKey(row))
      const id = known.get(key) ?? this.copy(table, row, owner)
      known.set(key, id)
      this.details.set(row.id, id)
    }
  }

  addOtherName(primary: Row, name: { firstName: string; lastName: string; type?: string }, isRemoved: boolean): void {
    const id = this.copy('person_names', primary, {
      person_id: this.keptId, given_name: name.firstName, surname: name.lastName, nickname: null, call_name: null,
      name_type: name.type ?? unspecifiedType, is_primary: 0
    })
    if (isRemoved) this.details.set(primary.id, id)
  }

  copyDetails(from: string, to: Owner): void {
    const column = to.person_id ? 'person_id' : 'relationship_id'
    const target = (to.person_id ?? to.relationship_id)!
    const rows = (table: CopyTable, ownerId: string): Row[] => activeRows(this.database, table, column, ownerId)
    const content = (table: CopyTable) => (row: Row): unknown => contentOf(table, row)
    this.copyMissing('events', rows('events', from), rows('events', target), to, content('events'))

    const sourceKeyOf = (id: SyncValue): string => sourceKey(
      prepared(this.database, 'SELECT title, author, publication FROM sources WHERE id = ?').get(id) as Source)
    const primary = to.person_id && activeRows(this.database, 'person_names', 'person_id', from)
      .find((row) => row.is_primary === 1)
    const citations = rows('citations', from).map((row): Row => {
      const detail = row.detail_id ?? (row.fact === 'name' && primary ? primary.id : null)
      const mapped = detail === null ? undefined : this.details.get(String(detail))
      // Wurde die belegte Einzelangabe gelöscht, gilt der Beleg wie bisher insgesamt.
      return { ...row, detail_id: mapped ?? null, fact: row.detail_id !== null && !mapped ? 'general' : row.fact }
    })
    this.copyMissing('citations', citations, rows('citations', target), to, (row) =>
      [sourceKeyOf(row.source_id), contentOf('citations', { ...row, source_id: null })])

    const mediaKeyOf = (row: Row): string => mediaKey(
      prepared(this.database, 'SELECT title, file FROM media WHERE id = ?').get(row.media_id) as { title: string; file: string })
    this.copyMissing('media_links', rows('media_links', from), rows('media_links', target), to, mediaKeyOf)
  }

  copyNames(): void {
    const names = (id: string): Row[] => activeRows(this.database, 'person_names', 'person_id', id)
      .filter((row) => row.is_primary === 0)
    this.copyMissing('person_names', names(this.removed.id), names(this.keptId), { person_id: this.keptId },
      (row) => readGroup('person_names', 'name', row))
  }

  /** Auch Beziehungen zu entfernten Personen, damit sie nach deren Wiederherstellen vollständig sind. */
  copyRelationships(): void {
    const rows = prepared(this.database, `
      SELECT * FROM relationships WHERE deleted_at IS NULL AND (from_person_id = @id OR to_person_id = @id) ORDER BY rowid
    `).all({ id: this.removed.id }) as Row[]
    for (const row of rows) {
      const move = (id: SyncValue): string => id === this.removed.id ? this.keptId : String(id)
      const [from, to] = [move(row.from_person_id), move(row.to_person_id)]
      const existing = prepared(this.database, `
        SELECT * FROM relationships WHERE deleted_at IS NULL AND relationship_type = @type
          AND ((from_person_id = @from AND to_person_id = @to)
            OR (relationship_type = 'partner' AND from_person_id = @to AND to_person_id = @from))
      `).get({ type: row.relationship_type, from, to }) as Row | undefined
      if (existing) this.combineRelationship(existing, row)
      const target = existing?.id ?? this.copy('relationships', row, { from_person_id: from, to_person_id: to })
      if (row.relationship_type === 'partner') this.copyDetails(row.id, { person_id: null, relationship_id: target })
    }
  }

  private combineRelationship(existing: Row, added: Row): void {
    const next: SyncRow = {
      ...existing, status: existing.status === 'unknown' ? added.status : existing.status,
      notes: joinTexts(existing.notes as string | null, added.notes as string | null) ?? null
    }
    for (const [group, type] of [['marriage', 'MARR'], ['divorce', 'DIV']] as const) {
      const { groups } = syncTables.relationships
      if (!added[groups[group][0]]) continue
      const [happened, date, place, accuracy, description] = groups[group]
      const contradicts = [date, place, accuracy, description].some((column) =>
        existing[column] && added[column] && existing[column] !== added[column])
      if (!contradicts) {
        for (const column of [date, place, description]) next[column] = existing[column] ?? added[column]
        next[accuracy] = existing[accuracy] ?? added[accuracy]
        next[happened] = 1
        continue
      }
      // Beides bleibt sichtbar; was stimmt, entscheidet der Benutzer auf der Seite der Beziehung.
      const event: Row = {
        id: `${added.id}:${group}`, person_id: null, relationship_id: existing.id, type, value: null, date: added[date],
        place: added[place], place_accuracy: added[accuracy], description: added[description], notes: null,
        created_at: added.created_at
      }
      this.copyMissing('events', [event], activeRows(this.database, 'events', 'relationship_id', existing.id), {},
        (row) => contentOf('events', row))
    }
    const columns = contentGroups('relationships').flatMap((group) => syncTables.relationships.groups[group])
    this.track('relationships', existing.id, () => {
      if (columns.every((column) => next[column] === existing[column])) return
      prepared(this.database, `
        UPDATE relationships SET ${columns.map((column) => `${column} = ?`).join(', ')}, updated_at = ? WHERE id = ?
      `).run(...columns.map((column) => next[column]), this.now, existing.id)
    })
  }

  update(person: Parameters<typeof updatePerson>[1], primaryId: string | undefined): void {
    this.track('people', this.keptId, () => {
      if (primaryId) this.track('person_names', primaryId, () => updatePerson(this.database, person))
      else updatePerson(this.database, person)
    })
  }

  finish(): void {
    const digested = [...this.copies.values()].map((copy): Copy => ({
      ...copy, digest: digestOf(JSON.stringify(contentOf(copy.table, findRow(this.database, copy.table, copy.id)!)))
    }))
    const changes = new Map(this.earlier.changes.map((change) => [`${change.table}/${change.id}/${change.group}`, change]))
    for (const change of this.changes) {
      const key = `${change.table}/${change.id}/${change.group}`
      changes.set(key, { ...change, before: changes.get(key)?.before ?? change.before })
    }
    const record: MergeRecord = {
      copies: [...this.earlier.copies.filter(({ id }) => !this.copies.has(id)), ...digested], changes: [...changes.values()]
    }
    softDeletePerson(this.database, this.removed.id)
    prepared(this.database, 'UPDATE people SET merged_into = ?, merged_undo = ? WHERE id = ?')
      .run(this.keptId, JSON.stringify(record), this.removed.id)
  }
}

const swapChoices = (choices: MergeChoices): MergeChoices => Object.fromEntries(Object.entries(choices)
  .map(([field, choice]) => [field, choice === 'first' ? 'second' : choice === 'second' ? 'first' : choice]))

export function mergePeople(
  database: Database.Database, firstId: string, secondId: string, choices: MergeChoices
): MergeResult {
  return database.transaction((): MergeResult => {
    const problem = findMergeProblem(database, firstId, secondId)
    if (problem) throw new Error(problem)
    const people = listPeople(database)
    // Welcher Eintrag bleibt, muss auf allen Geräten gleich ausfallen; sonst entfernte jedes einen anderen.
    const [kept, removed] = [firstId, secondId].map((id) => findRow(database, 'people', id)!)
      .sort((left, right) => String(left.created_at) < String(right.created_at) ? -1
        : left.created_at === right.created_at && left.id < right.id ? -1 : 1)
    // Auch das Ergebnis darf nicht davon abhängen, welche Person zuerst genannt wurde.
    const isSwapped = kept.id !== firstId
    const [first, second] = [kept, removed].map((row) => people.find((entry) => entry.id === row.id)!)
    const { person, otherName } = mergePersons(first, second, isSwapped ? swapChoices(choices) : choices)
    const primaryOf = (id: string): Row | undefined =>
      activeRows(database, 'person_names', 'person_id', id).find((row) => row.is_primary === 1)
    const merger = new Merger(database, kept.id, removed)
    merger.update({ ...person, id: kept.id }, primaryOf(kept.id)?.id)
    const removedPrimary = primaryOf(removed.id)
    if (otherName && removedPrimary) {
      merger.addOtherName(removedPrimary, otherName.name, otherName.from === 'second')
    }
    merger.copyNames()
    merger.copyDetails(removed.id, { person_id: kept.id, relationship_id: null })
    merger.copyRelationships()
    merger.finish()
    return { personId: kept.id, removedId: removed.id }
  })()
}

/**
 * Nimmt ein Zusammenführen zurück. Was seither an der verbleibenden Person geändert wurde, bleibt bei ihr.
 * Liefert false, wenn die Person nicht zusammengeführt, sondern gewöhnlich entfernt wurde.
 */
export function undoMerge(database: Database.Database, personId: string): boolean {
  return database.transaction((): boolean => {
    const removed = findRow(database, 'people', personId)
    if (!removed?.merged_into || removed.deleted_at === null) return false
    const kept = findRow(database, 'people', String(removed.merged_into))
    if (kept?.merged_into && kept.deleted_at !== null) {
      throw new Error(`Der Eintrag wurde inzwischen selbst zusammengeführt. Bitte zuerst dies rückgängig machen: ${
        displayName({ firstName: String(kept.first_name), lastName: String(kept.last_name) })}.`)
    }
    const { copies, changes } = readRecord(removed)
    const now = new Date().toISOString()
    revertChanges(database, changes, now)
    removeCopies(database, copies, now)
    prepared(database, `
      UPDATE people SET deleted_at = NULL, merged_into = NULL, merged_undo = NULL, updated_at = ? WHERE id = ?
    `).run(now, personId)
    prepared(database, 'UPDATE person_names SET deleted_at = NULL WHERE person_id = ? AND deleted_at = ?')
      .run(personId, removed.deleted_at)
    if (isAncestor(database, personId, personId)) {
      throw new Error('Mit den früheren Beziehungen wäre die Person jetzt ihr eigener Vorfahr. '
        + 'Bitte zuerst die seither eingetragene Beziehung entfernen.')
    }
    return true
  })()
}

function revertChanges(database: Database.Database, changes: ChangedGroup[], now: string): void {
  const isUntouched = ({ table, id, group, after }: ChangedGroup): boolean => {
    const row = findRow(database, table, id)
    return row !== undefined && isSame(readGroup(table, group, row), after)
      && (table !== 'person_names' || row.is_primary === 1)
  }
  // Der Hauptname steht an zwei Stellen, die zusammenpassen müssen.
  const isName = ({ table, group }: ChangedGroup): boolean => group === 'name' && table !== 'relationships'
  const keepsName = changes.filter(isName).some((change) => !isUntouched(change))
  for (const change of changes) {
    if (isName(change) ? keepsName : !isUntouched(change)) continue
    const { table, id, group, before } = change
    prepared(database, `UPDATE ${table} SET ${syncTables[table].groups[group].map((column) => `${column} = ?`).join(', ')}
      ${syncTables[table].hasUpdatedAt ? ', updated_at = ?' : ''} WHERE id = ?`)
      .run(...before, ...syncTables[table].hasUpdatedAt ? [now] : [], id)
  }
}

function removeCopies(database: Database.Database, copies: Copy[], now: string): void {
  const remove = ({ table, id, digest }: Copy): void => {
    const row = findRow(database, table, id)
    if (!row || digestOf(JSON.stringify(contentOf(table, row))) !== digest) return
    prepared(database, `UPDATE ${table} SET deleted_at = ?${syncTables[table].hasUpdatedAt ? ', updated_at = ?' : ''} WHERE id = ?`)
      .run(now, ...syncTables[table].hasUpdatedAt ? [now] : [], id)
  }
  copies.filter(({ table }) => table !== 'relationships').forEach(remove)
  // Eine Partnerschaft, zu der seither etwas hinzukam, bleibt mit diesen Angaben bestehen.
  copies.filter(({ table, id }) => table === 'relationships' && prepared(database, `
    SELECT 1 FROM events WHERE relationship_id = @id AND deleted_at IS NULL
    UNION ALL SELECT 1 FROM citations WHERE relationship_id = @id AND deleted_at IS NULL
    UNION ALL SELECT 1 FROM media_links WHERE relationship_id = @id AND deleted_at IS NULL
  `).get({ id }) === undefined).forEach(remove)
}

/** Woher die Kopien aller geltenden Zusammenführungen stammen. */
export function listCopyOrigins(database: Database.Database): Map<string, string> {
  const rows = database.prepare(
    'SELECT merged_undo FROM people WHERE merged_into IS NOT NULL AND deleted_at IS NOT NULL'
  ).all() as Row[]
  return new Map(rows.flatMap((row) => readRecord(row).copies.map(({ id, from }) => [id, from] as const)))
}
