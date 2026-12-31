import type Database from 'better-sqlite3'
import { createHash, randomUUID } from 'node:crypto'
import {
  columnsOf, contentColumns, deletionGroup, emptyValue, readGroup, syncTableNames, syncTables,
  type SyncRow, type SyncTableName, type SyncValue
} from '../shared/sync-fields'
import {
  dependentTables, isDeletion, newState, parentsOf, project, recordKey, sameRow, versionTag,
  type PackageInfo, type Projection, type SyncConflict, type SyncState, type Version
} from '../shared/sync-merge'
import {
  assertPackage, assertStand, isDeviceId, parseTag, type StandVersion, type SyncChange, type SyncPackage, type SyncRecord,
  type SyncStand
} from '../shared/sync-package'
import { readBytes } from './rows'
import { prepared } from './prepared'
import { backfillResearch, researchSchema } from './backfill-research'
import { currentSchemaVersion } from './schema'

/**
 * Grundlage des Geräteabgleichs, siehe docs/Konzept-Geraeteabgleich.md. Den Ablauf steuert sync-service.ts.
 *
 * Nach jedem Schritt gleicht der Bestand dem errechneten Stand aller bekannten Fassungen. Was danach
 * abweicht, hat jemand auf diesem Gerät geändert. Die Speicherfunktionen müssen deshalb nichts melden,
 * und auch nach einem Absturz fehlt keine Änderung.
 */

interface PackageRow extends PackageInfo {
  digest: string
}

type StoredPackage = Omit<PackageRow, 'known' | 'backfill'> & { known: string; backfill: 0 | 1 }

const readPackages = (database: Database.Database): PackageRow[] => (prepared(database, `
  SELECT device_id AS device, seq, clock, known, digest, backfill FROM sync_packages ORDER BY device_id, seq
`).all() as StoredPackage[]).map(({ known, backfill, ...row }) =>
  ({ ...row, known: JSON.parse(known) as PackageInfo['known'], ...backfill ? { backfill: true as const } : {} }))

interface Session {
  tree: string
  device: string
  state: SyncState
  projection: Projection
  packages: Map<string, PackageRow[]>
}

type TableRows = Record<SyncTableName, Map<string, SyncRow>>

const sha256 = (content: string | Buffer): string => createHash('sha256').update(content).digest('hex')

/** Ohne die Originaldateien, für die bereits ihre Prüfsumme im Paket steht. */
function withoutContent(entry: SyncPackage): string {
  return JSON.stringify({ ...entry, records: entry.records.map(({ content: _content, ...record }) => record) })
}

const digestOf = (entry: SyncPackage): string => sha256(withoutContent(entry))

function readTables(database: Database.Database): TableRows {
  const mappings = new Map<string, Array<[string, string]>>()
  for (const { importId, sourceId, personId } of prepared(database, `
    SELECT import_id AS importId, source_id AS sourceId, person_id AS personId
    FROM gedcom_person_mappings ORDER BY import_id, source_id
  `).all() as Array<{ importId: string; sourceId: string; personId: string }>) {
    const mapping = mappings.get(importId)
    if (mapping) mapping.push([sourceId, personId])
    else mappings.set(importId, [[sourceId, personId]])
  }
  return Object.fromEntries(syncTableNames.map((table) => {
    const rows = new Map<string, SyncRow>()
    if (table === 'gedcom_import_sources') {
      for (const { content, ...row } of prepared(database, `
        SELECT id, file_name, version, imported_at, original_content AS content FROM ${table} ORDER BY rowid
      `).iterate() as IterableIterator<SyncRow & { id: string; content: Buffer | string }>) {
        rows.set(row.id, { ...row, sha256: sha256(content), mapping: JSON.stringify(mappings.get(row.id) ?? []) })
      }
    } else {
      for (const row of prepared(database, `SELECT id, ${columnsOf(table).join(', ')} FROM ${table} ORDER BY rowid`)
        .iterate() as IterableIterator<SyncRow & { id: string }>) rows.set(row.id, row)
    }
    return [table, rows]
  })) as TableRows
}

function readSession(database: Database.Database): Session {
  const identity = prepared(database, 'SELECT tree_id AS tree, device_id AS device FROM sync_state').get() as
    { tree: string; device: string } | undefined
  if (!identity) throw new Error('Der Geräteabgleich ist nicht eingerichtet.')
  const packages = new Map<string, PackageRow[]>()
  const infos = new Map<string, PackageInfo>()
  for (const info of readPackages(database)) {
    packages.set(info.device, [...packages.get(info.device) ?? [], info])
    infos.set(`${info.device}:${info.seq}`, info)
  }
  const state = newState()
  for (const row of prepared(database, `
    SELECT table_name AS "table", record_id AS id, field_group AS "group", device_id AS device, seq, position,
           value, changed_at AS changedAt
    FROM sync_versions
  `).iterate() as IterableIterator<{
    table: SyncTableName; id: string; group: string; device: string; seq: number
  } & Omit<Version, 'info'>>) {
    const { table, id, group, device, seq, position, value, changedAt } = row
    addVersion(state, table, id, group, { info: infos.get(`${device}:${seq}`)!, position, value, changedAt })
  }
  return { ...identity, state, packages, projection: project(state) }
}

function addVersion(state: SyncState, table: SyncTableName, id: string, group: string, version: Version): void {
  let groups = state[table].get(id)
  if (!groups) state[table].set(id, groups = new Map())
  groups.set(group, [...groups.get(group) ?? [], version])
}

const lastSeq = ({ packages }: Session, device: string): number => packages.get(device)?.at(-1)?.seq ?? 0

const lastClock = ({ packages }: Session): number =>
  Math.max(0, ...[...packages.values()].map((entries) => entries.at(-1)!.clock))

function versionsOf({ state }: Session, table: SyncTableName, id: string, group: string): Version[] {
  return state[table].get(id)?.get(group) ?? []
}

/** Sammelt die Änderungen eines neuen eigenen Pakets. */
class Draft {
  readonly records = new Map<string, SyncRecord>()

  constructor(private readonly session: Session, readonly isBackfill = false) {}

  set(
    table: SyncTableName, id: string, group: string, value: SyncValue[], replaced: Version[], changedAt: string | null
  ): void {
    const key = recordKey(table, id)
    let record = this.records.get(key)
    if (!record) this.records.set(key, record = { table, id, changedAt, changes: {} })
    record.changes[group] = { value, replaces: replaced.map(versionTag) }
  }

  /** Alle Zeilen, die in der App als diese eine erscheinen. */
  members(table: SyncTableName, id: string): string[] {
    return this.session.projection.merged.get(recordKey(table, id)) ?? [id]
  }

  /**
   * Trägt eine gewöhnliche Bearbeitung ein. Sie ersetzt nur die angezeigte Fassung; eine abweichende
   * eines anderen Geräts kannte man dabei womöglich nicht, sie bleibt deshalb zur Entscheidung stehen.
   */
  edit(table: SyncTableName, id: string, group: string, before: SyncRow, after: SyncRow, changedAt: string | null): void {
    const value = readGroup(table, group, after)
    if (this.isBackfill) {
      // Ein Nachtrag ersetzt nie etwas. Was jemand eingegeben oder geleert hat, stellt writeTables wieder her.
      if (versionsOf(this.session, table, id, group).length === 0) this.set(table, id, group, value, [], changedAt)
      return
    }
    const shown = JSON.stringify(readGroup(table, group, before))
    let replaced = false
    for (const member of this.members(table, id)) {
      const versions = versionsOf(this.session, table, member, group)
      const matching = versions.filter((version) => version.value === shown)
      // Bliebe eine zusammengeführte Beziehung bei ihrer alten Art, erschiene sie wieder als zweite.
      const targets = group === 'kind' && (member !== id || matching.length === 0) ? versions : matching
      if (targets.length === 0) continue
      this.set(table, member, group, value, targets, changedAt)
      replaced = true
    }
    if (!replaced) this.set(table, id, group, value, versionsOf(this.session, table, id, group), changedAt)
  }

  /** Löschen und Wiederherstellen sind immer eine ausdrückliche Entscheidung und ersetzen alle Fassungen. */
  setDeletion(table: SyncTableName, id: string, deletedAt: string | null, changedAt: string | null): void {
    for (const member of this.members(table, id)) {
      this.set(table, member, deletionGroup, [deletedAt, 0],
        versionsOf(this.session, table, member, deletionGroup), changedAt)
    }
  }

  /**
   * Wer an einem gelöschten, aber vorläufig behaltenen Datensatz weiterarbeitet, braucht ihn noch. Ohne
   * diesen Vermerk gälte die Löschung wieder, sobald die ursprüngliche Änderung ersetzt ist.
   */
  keepPending(rows: TableRows): void {
    const { projection } = this.session
    const seen = new Set<string>()
    const keep = (table: SyncTableName, id: string): void => {
      const key = recordKey(table, id)
      if (seen.has(key)) return
      seen.add(key)
      const versions = versionsOf(this.session, table, id, deletionGroup)
      if (projection.pending.has(key) && versions.length > 0 && versions.every(isDeletion)
        && !this.records.get(key)?.changes[deletionGroup]) {
        const [deletedAt] = JSON.parse(versions[0].value) as [string]
        this.set(table, id, deletionGroup, [deletedAt, 1], versions,
          (projection.rows[table].get(id)?.updated_at ?? null) as string | null)
      }
      const row = rows[table].get(id)
      if (row) for (const [parentTable, parentId] of parentsOf(table, row)) keep(parentTable, parentId)
    }
    for (const { table, id, changes } of [...this.records.values()]) {
      const deletion = changes[deletionGroup]
      if (Object.keys(changes).some((group) => group !== deletionGroup) || (deletion && deletion.value[0] === null)) {
        keep(table, id)
      }
    }
  }
}

/** Findet alles, was seit dem letzten Schritt auf diesem Gerät geändert wurde. */
function draftLocalChanges(session: Session, rows: TableRows, isBackfill = false): Draft {
  const draft = new Draft(session, isBackfill)
  for (const table of syncTableNames) {
    const before = session.projection.rows[table]
    const { groups, deletable } = syncTables[table]
    for (const id of before.keys()) {
      if (!rows[table].has(id)) throw new Error('Ein abgeglichener Datensatz fehlt in der Datenbank.')
    }
    for (const [id, row] of rows[table]) {
      const changedAt = (row.updated_at ?? null) as string | null
      const known = before.get(id)
      if (!known) {
        for (const group of Object.keys(groups)) {
          const value = readGroup(table, group, row)
          if (JSON.stringify(value) !== JSON.stringify(emptyValue(table, group))) {
            draft.set(table, id, group, value, [], changedAt)
          }
        }
        if (deletable) draft.set(table, id, deletionGroup, [row.deleted_at, 0], [], changedAt)
        continue
      }
      for (const group of Object.keys(groups)) {
        if (JSON.stringify(readGroup(table, group, known)) === JSON.stringify(readGroup(table, group, row))) continue
        if (group === 'origin') throw new Error('Die Zuordnung eines abgeglichenen Datensatzes wurde verändert.')
        draft.edit(table, id, group, known, row, changedAt)
      }
      if (deletable && known.deleted_at !== row.deleted_at) {
        draft.setDeletion(table, id, row.deleted_at as string | null, changedAt)
      }
    }
  }
  if (!isBackfill) draft.keepPending(rows)
  return draft
}

/** Übernimmt ein Paket in den Stand; den Bestand schreibt erst writeTables. */
function recordPackage(database: Database.Database, session: Session, entry: SyncPackage, digest: string): void {
  const { device, seq, clock, known, records } = entry
  const own = device === session.device
  const clocks = Object.entries({ ...known, [device]: seq - 1 })
    .map(([name, last]) => session.packages.get(name)?.[last - 1]?.clock ?? 0)
  if (clock !== Math.max(0, ...clocks) + 1) throw new Error('Die Zählung eines Änderungspakets ist ungültig.')
  prepared(database, `
    INSERT INTO sync_packages (device_id, seq, clock, known, digest, content, backfill) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(device, seq, clock, JSON.stringify(known), digest, own ? withoutContent(entry) : null, entry.backfill ? 1 : 0)
  const info: PackageRow = { device, seq, clock, known, digest, ...entry.backfill ? { backfill: true } : {} }
  session.packages.set(device, [...session.packages.get(device) ?? [], info])

  const insert = prepared(database, `
    INSERT INTO sync_versions
    (table_name, record_id, field_group, device_id, seq, position, value, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const remove = prepared(database, `
    DELETE FROM sync_versions
    WHERE table_name = ? AND record_id = ? AND field_group = ? AND device_id = ? AND seq = ?
  `)
  records.forEach(({ table, id, changedAt, changes }, position) => {
    const origins = versionsOf(session, table, id, 'origin')
    // Zweimal angelegt sein kann nur dieselbe Kopie aus einem Zusammenführen auf zwei Geräten.
    if (changes.origin ? origins.length > 0 && !origins.some(({ value }) => value === JSON.stringify(changes.origin.value))
      : origins.length === 0) {
      throw new Error('Ein Änderungspaket passt nicht zum vorhandenen Bestand.')
    }
    for (const [group, change] of Object.entries(changes)) {
      const replaced = new Set(change.replaces)
      for (const tag of replaced) {
        const target = parseTag(tag)
        if (target.seq > (target.device === device ? seq - 1 : known[target.device] ?? 0)) {
          throw new Error('Ein Änderungspaket ersetzt eine Fassung, die es nicht kennen kann.')
        }
        remove.run(table, id, group, target.device, target.seq)
      }
      const value = JSON.stringify(change.value)
      const remaining = versionsOf(session, table, id, group).filter((version) => !replaced.has(versionTag(version)))
      session.state[table].get(id)?.set(group, remaining)
      insert.run(table, id, group, device, seq, position, value, changedAt)
      addVersion(session.state, table, id, group, { info, position, value, changedAt })
    }
  })
}

function insertRow(
  database: Database.Database, table: SyncTableName, id: string, row: SyncRow, contents: Map<string, Buffer>
): void {
  if (table === 'gedcom_import_sources') {
    prepared(database, `
      INSERT INTO ${table} (id, file_name, version, imported_at, original_content) VALUES (?, ?, ?, ?, ?)
    `).run(id, row.file_name, row.version, row.imported_at, contents.get(id))
    const insertMapping = prepared(database, `
      INSERT INTO gedcom_person_mappings (import_id, source_id, person_id) VALUES (?, ?, ?)
    `)
    for (const [sourceId, personId] of JSON.parse(String(row.mapping)) as Array<[string, string]>) {
      insertMapping.run(id, sourceId, personId)
    }
    return
  }
  const columns = columnsOf(table)
  const content = contentColumns[table]
  prepared(database, `
    INSERT INTO ${table} (id, ${[...columns, ...content ? [content] : []].join(', ')})
    VALUES (?${', ?'.repeat(columns.length + (content ? 1 : 0))})
  `).run(id, ...columns.map((column) => row[column]), ...content ? [contents.get(id)] : [])
}

/** Listen erscheinen in der Reihenfolge der Zeilen; sie soll auf allen Geräten gleich sein. */
function orderRows(database: Database.Database, table: SyncTableName, wanted: string[]): void {
  const current = (prepared(database, `SELECT id FROM ${table} ORDER BY rowid`).all() as Array<{ id: string }>)
    .map(({ id }) => id)
  const first = wanted.findIndex((id, index) => id !== current[index])
  if (first < 0) return
  let next = (prepared(database, `SELECT max(rowid) AS last FROM ${table}`).get() as { last: number }).last
  const move = prepared(database, `UPDATE ${table} SET rowid = ? WHERE id = ?`)
  for (const id of wanted.slice(first)) move.run(++next, id)
}

/** Bringt den Bestand auf den errechneten Stand. */
function writeTables(
  database: Database.Database, session: Session, rows: TableRows, contents: Map<string, Buffer>
): void {
  session.projection = project(session.state)
  // Neue Zeilen können auf spätere verweisen; geprüft wird am Ende der Transaktion.
  database.pragma('defer_foreign_keys = ON')
  for (const table of syncTableNames) {
    const target = session.projection.rows[table]
    const changed = [...target].filter(([id, row]) => {
      const current = rows[table].get(id)
      return !current || !sameRow(table, current, row)
    })
    const existing = changed.filter(([id]) => rows[table].has(id))
    if (table === 'relationships') {
      // Zwei Beziehungen können ihre Art tauschen; dazwischen darf keine doppelt erscheinen.
      const release = prepared(database, "UPDATE relationships SET deleted_at = 'abgleich' WHERE id = ?")
      for (const [id] of existing) release.run(id)
    }
    if (existing.length > 0) {
      const columns = columnsOf(table)
      const update = prepared(database, `
        UPDATE ${table} SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?
      `)
      for (const [id, row] of existing) update.run(...columns.map((column) => row[column]), id)
    }
    for (const [id, row] of changed) if (!rows[table].has(id)) insertRow(database, table, id, row, contents)
    orderRows(database, table, [...target.keys()])
  }
}

function saveDraft(database: Database.Database, session: Session, draft: Draft, rows: TableRows): void {
  if (draft.records.size > 0) {
    const known = Object.fromEntries([...session.packages.keys()]
      .filter((device) => device !== session.device).map((device) => [device, lastSeq(session, device)]))
    const entry: SyncPackage = {
      format: 1, schema: currentSchemaVersion, tree: session.tree, device: session.device,
      seq: lastSeq(session, session.device) + 1, clock: lastClock(session) + 1, known,
      ...draft.isBackfill ? { backfill: true } : {},
      records: [...draft.records.values()]
    }
    recordPackage(database, session, entry, digestOf(entry))
  }
  writeTables(database, session, rows, new Map())
}

function captureChanges(database: Database.Database): Session {
  const session = readSession(database)
  const rows = readTables(database)
  saveDraft(database, session, draftLocalChanges(session, rows), rows)
  return session
}

function captureBackfills(database: Database.Database, apply: () => void): Session {
  const session = captureChanges(database)
  apply()
  const rows = readTables(database)
  saveDraft(database, session, draftLocalChanges(session, rows, true), rows)
  return session
}

/** Hält erst die eigenen Änderungen fest, dann das Ergebnis von „apply“ als Nachtrag. Ohne Abgleich nur „apply“. */
export function captureBackfill(database: Database.Database, apply: () => void): void {
  database.transaction(() => {
    if (prepared(database, 'SELECT 1 FROM sync_state').get()) captureBackfills(database, apply)
    else apply()
  })()
}

/** Prüft eine getrennt übertragene Datei gegen die Prüfsumme in „origin“. */
function checkedContent(table: SyncTableName, content: string, origin: SyncValue[]): Buffer {
  const bytes = Buffer.from(content, 'base64')
  if (sha256(bytes) !== origin[syncTables[table].groups.origin.indexOf('sha256')]) {
    throw new Error(table === 'portraits' ? 'Das Bild eines Porträts ist beschädigt.' : 'Die Originaldatei eines Imports ist beschädigt.')
  }
  return bytes
}

function readContents({ records }: SyncPackage, contents: Map<string, Buffer>): void {
  for (const { table, id, changes, content } of records) {
    if (content !== undefined) contents.set(id, checkedContent(table, content, changes.origin.value))
  }
}

function storedContent(database: Database.Database, table: SyncTableName, id: string): string {
  const row = prepared(database, `SELECT ${contentColumns[table]} AS content FROM ${table} WHERE id = ?`)
    .get(id) as { content: Buffer | string }
  return readBytes(row.content).toString('base64')
}

export const incompleteFolderMessage = 'Der Ordner ist noch nicht vollständig übertragen. '
  + 'Bitte warten, bis der Cloud-Dienst fertig ist, und es dann erneut versuchen.'

export interface MergeResult {
  conflicts: SyncConflict[]
  /** Pakete, denen noch ein Vorgänger fehlt; sie müssen später erneut übergeben werden. */
  waiting: number
}

/**
 * Richtet den Abgleich ein. Das erste Gerät macht seinen Bestand zur Grundlage; weitere nennen die
 * Kennung des Stammbaums und beginnen leer, denn getrennt entstandene Bestände lassen sich nicht vereinen.
 */
export function startSync(database: Database.Database, tree?: string, device: string = randomUUID()): string {
  if (!isDeviceId(device)) throw new Error('Die Gerätekennung ist ungültig.')
  return database.transaction(() => {
    if (prepared(database, 'SELECT 1 FROM sync_state').get()) {
      throw new Error('Der Geräteabgleich ist bereits eingerichtet.')
    }
    if (tree !== undefined && Object.values(readTables(database)).some((rows) => rows.size > 0)) {
      throw new Error('Auf diesem Gerät liegt bereits ein Stammbaum.')
    }
    const treeId = tree ?? randomUUID()
    prepared(database, 'INSERT INTO sync_state (id, tree_id, device_id) VALUES (1, ?, ?)').run(treeId, device)
    captureChanges(database)
    return treeId
  })()
}

export interface SyncIdentity {
  tree: string
  device: string
  /** Höchste enthaltene Paketnummer je Gerät, einschließlich des eigenen. */
  known: Record<string, number>
}

/** Liest nur, welchen Stand die Datenbank hat; ohne eingerichteten Abgleich undefined. */
export function readSyncIdentity(database: Database.Database): SyncIdentity | undefined {
  const identity = prepared(database, 'SELECT tree_id AS tree, device_id AS device FROM sync_state').get() as
    { tree: string; device: string } | undefined
  return identity && {
    ...identity,
    known: Object.fromEntries((prepared(database, `
      SELECT device_id AS device, max(seq) AS seq FROM sync_packages GROUP BY device_id
    `).all() as Array<{ device: string; seq: number }>).map(({ device, seq }) => [device, seq]))
  }
}

/** Ob ein eigenes Paket aus dem Ordner wirklich von diesem Bestand stammt. */
export function isOwnPackage(database: Database.Database, entry: SyncPackage): boolean {
  const row = prepared(database, 'SELECT digest FROM sync_packages WHERE device_id = ? AND seq = ?')
    .get(entry.device, entry.seq) as { digest: string } | undefined
  return row?.digest === digestOf(entry)
}

/** Liefert bereits festgehaltene Pakete dieses Geräts, einschließlich der Originaldateien und Bilder. */
export function readOwnPackage(database: Database.Database, device: string, seq: number): SyncPackage {
  const { content } = prepared(database, 'SELECT content FROM sync_packages WHERE device_id = ? AND seq = ?')
    .get(device, seq) as { content: string }
  const entry = JSON.parse(content) as SyncPackage
  for (const record of entry.records) {
    if (contentColumns[record.table] && record.changes.origin) {
      record.content = storedContent(database, record.table, record.id)
    }
  }
  return entry
}

/** Hält die Änderungen dieses Geräts fest und liefert seine Pakete nach der angegebenen Nummer. */
export function exportPackages(database: Database.Database, after = 0): SyncPackage[] {
  return database.transaction(() => {
    const session = captureChanges(database)
    const packages: SyncPackage[] = []
    for (let seq = after + 1; seq <= lastSeq(session, session.device); seq++) {
      packages.push(readOwnPackage(database, session.device, seq))
    }
    return packages
  })()
}

/** Beendet den Abgleich in dieser Datenbank; der Stammbaum selbst bleibt unverändert. */
export function stopSync(database: Database.Database): void {
  database.transaction(() => {
    for (const table of ['sync_versions', 'sync_packages', 'sync_state']) database.exec(`DELETE FROM ${table}`)
  })()
}

/**
 * Macht den Bestand zur Grundlage eines neuen Abgleichs. Liefert, wie viele Einträge die Regeln zum
 * Zusammenführen dabei bereinigt haben, etwa eine doppelte Zuordnung aus einer älteren Programmversion.
 */
export function beginTree(database: Database.Database, device: string): { tree: string; adjusted: number } {
  return database.transaction(() => {
    const before = readTables(database)
    stopSync(database)
    const tree = startSync(database, undefined, device)
    const after = readTables(database)
    const adjusted = syncTableNames.reduce((sum, table) =>
      sum + [...before[table]].filter(([id, row]) => !sameRow(table, row, after[table].get(id)!)).length, 0)
    return { tree, adjusted }
  })()
}

/** Fasst alles zusammen, was bis zum letzten festgehaltenen Paket gilt. */
export function createStand(database: Database.Database): SyncStand {
  return database.transaction(() => {
    const { tree, known } = readSyncIdentity(database)!
    const versions = database.prepare(`
      SELECT table_name, record_id, field_group, device_id, seq, position, value, changed_at FROM sync_versions
    `).raw().all() as StandVersion[]
    return {
      format: 1 as const, schema: currentSchemaVersion, tree, known,
      packages: readPackages(database),
      versions,
      contents: Object.fromEntries(versions.filter(([table, , group]) => contentColumns[table] && group === 'origin')
        .map(([table, id]) => [id, storedContent(database, table, id)]))
    }
  })()
}

/** Übernimmt einen Gesamtstand in eine leere, gerade begonnene Datenbank. */
function loadStand(database: Database.Database, stand: SyncStand): void {
  const insertPackage = prepared(database, `
    INSERT INTO sync_packages (device_id, seq, clock, known, digest, content, backfill) VALUES (?, ?, ?, ?, ?, NULL, ?)
  `)
  for (const { device, seq, clock, known, digest, backfill } of stand.packages) {
    insertPackage.run(device, seq, clock, JSON.stringify(known), digest, backfill ? 1 : 0)
  }
  const insertVersion = prepared(database, `
    INSERT INTO sync_versions
    (table_name, record_id, field_group, device_id, seq, position, value, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const contents = new Map<string, Buffer>()
  for (const version of stand.versions) {
    insertVersion.run(...version)
    const [table, id, group, , , , value] = version
    if (!contentColumns[table] || group !== 'origin') continue
    contents.set(id, checkedContent(table, stand.contents[id] ?? '', JSON.parse(value) as SyncValue[]))
  }
  writeTables(database, readSession(database), readTables(database), contents)
}

/**
 * Ersetzt den ganzen Bestand durch den aus Gesamtstand und Paketen. Fehlt etwas davon, auch gemessen an
 * den Paketnummern in „required“, bleibt alles, wie es war.
 */
export function replaceTree(
  database: Database.Database, tree: string, device: string, packages: unknown[], stand?: unknown,
  required: Record<string, number> = {}
): MergeResult {
  if (stand !== undefined) {
    assertStand(stand, currentSchemaVersion)
    if (stand.tree !== tree) throw new Error('Der Gesamtstand gehört zu einem anderen Stammbaum.')
  }
  return database.transaction(() => {
    stopSync(database)
    database.pragma('defer_foreign_keys = ON')
    for (const table of ['gedcom_person_mappings', ...syncTableNames.toReversed()]) database.exec(`DELETE FROM ${table}`)
    startSync(database, tree, device)
    if (stand !== undefined) loadStand(database, stand)
    let result = mergePackages(database, packages)
    if (stand !== undefined && stand.schema < researchSchema) {
      result = { ...result, conflicts: captureBackfills(database, () => backfillResearch(database)).projection.conflicts }
    }
    const { known } = readSyncIdentity(database)!
    if (result.waiting > 0 || Object.entries(required).some(([name, seq]) => (known[name] ?? 0) < seq)) throw new Error(incompleteFolderMessage)
    return result
  })()
}

/** Übernimmt Pakete anderer Geräte, gleich in welcher Reihenfolge; bei einem Fehler bleibt alles, wie es war. */
export function mergePackages(database: Database.Database, packages: unknown[]): MergeResult {
  return database.transaction(() => {
    const session = captureChanges(database)
    const contents = new Map<string, Buffer>()
    let open = packages.map((entry) => {
      assertPackage(entry, currentSchemaVersion)
      if (entry.tree !== session.tree) throw new Error('Ein Änderungspaket gehört zu einem anderen Stammbaum.')
      return { entry, digest: digestOf(entry) }
    })
    let waiting: typeof open
    let applied = false
    /** Importe von Geräten, die Beteiligte, Archive und Koordinaten noch nicht kennen; undefined ohne solche Geräte. */
    let olderImports: string[] | undefined
    for (;;) {
      waiting = []
      for (const { entry, digest } of open) {
        const last = lastSeq(session, entry.device)
        if (entry.seq <= last) {
          const known = session.packages.get(entry.device)!.find(({ seq }) => seq === entry.seq)
          if (known?.digest !== digest) throw new Error('Zwei Geräte verwenden dieselbe Kennung.')
          continue
        }
        if (entry.device === session.device) {
          throw new Error('Der Bestand dieses Geräts ist älter als seine bereits abgegebenen Änderungen.')
        }
        if (entry.seq > last + 1
          || Object.entries(entry.known).some(([device, seq]) => seq > lastSeq(session, device))) {
          waiting.push({ entry, digest })
          continue
        }
        readContents(entry, contents)
        recordPackage(database, session, entry, digest)
        applied = true
        if (entry.schema < researchSchema) {
          olderImports = [...olderImports ?? [], ...entry.records.filter(({ table }) => table === 'gedcom_import_sources').map(({ id }) => id)]
        }
      }
      if (waiting.length === open.length) break
      open = waiting
    }
    if (applied) writeTables(database, session, readTables(database), contents)
    const { projection } = olderImports
      ? captureBackfills(database, () => backfillResearch(database, olderImports)) : session
    return { conflicts: projection.conflicts, waiting: waiting.length }
  })()
}

/** Die offenen Widersprüche einschließlich der noch nicht festgehaltenen eigenen Änderungen. */
export function listConflicts(database: Database.Database): SyncConflict[] {
  return database.transaction(() => captureChanges(database).projection.conflicts)()
}

function decide(database: Database.Database, change: (draft: Draft, session: Session) => void): void {
  database.transaction(() => {
    const session = captureChanges(database)
    const draft = new Draft(session)
    change(draft, session)
    const rows = readTables(database)
    draft.keepPending(rows)
    saveDraft(database, session, draft, rows)
  })()
}

/**
 * Entscheidet zwischen verschiedenen Fassungen einer Angabe. Notizen und Texte dürfen auch neu
 * zusammengestellt sein; sonst muss es eine der vorhandenen Fassungen sein.
 */
export function resolveValue(
  database: Database.Database, table: SyncTableName, id: string, group: string, value: SyncValue[]
): void {
  decide(database, (draft, session) => {
    const wanted = JSON.stringify(value)
    const row = session.projection.rows[table].get(id)
    // Zur Art einer Beziehung kann es beides zugleich geben: verschiedene Fassungen und Partnerangaben.
    const conflicts = session.projection.conflicts.filter((entry) => entry.table === table && entry.id === id
      && (entry.kind === 'value' ? entry.group === group : entry.kind === 'partner' && group === 'kind'))
    if (!row || conflicts.length === 0) throw new Error('Dieser Widerspruch besteht nicht mehr.')
    const offered = [
      JSON.stringify(readGroup(table, group, row)),
      ...conflicts.flatMap((entry) =>
        entry.kind === 'value' ? entry.versions.map((version) => JSON.stringify(version.value)) : [])
    ]
    const isText = (group === 'notes' || group === 'text') && value.length === 1
      && (value[0] === null || typeof value[0] === 'string')
    if (!isText && !offered.includes(wanted)) throw new Error('Diese Fassung steht nicht zur Auswahl.')
    const now = new Date().toISOString()
    for (const member of draft.members(table, id)) {
      const versions = versionsOf(session, table, member, group)
      if (versions.length > 0) {
        draft.set(table, member, group, value, versions, syncTables[table].hasUpdatedAt ? now : null)
      }
    }
  })
}

/** Entscheidet, ob ein woanders gelöschter oder zurückgestellter Datensatz bleibt oder gelöscht wird. */
export function resolveDeletion(database: Database.Database, table: SyncTableName, id: string, keep: boolean): void {
  decide(database, (draft, { projection }) => {
    const conflict = projection.conflicts.find((entry) => entry.table === table && entry.id === id
      && (entry.kind === 'deleted' || (entry.kind === 'cycle' && !keep)))
    if (!conflict) throw new Error('Dieser Widerspruch besteht nicht mehr.')
    const now = new Date().toISOString()
    const dependents = (dependentTables[table] ?? []).flatMap(([dependentTable, column]) =>
      [...projection.rows[dependentTable]].filter(([dependentId, row]) => row[column] === id && row.deleted_at === null
        && (!keep || projection.pending.has(recordKey(dependentTable, dependentId))))
        .map(([dependentId]): [SyncTableName, string] => [dependentTable, dependentId]))
    const targets: Array<[SyncTableName, string]> = [[table, id], ...dependents]
    for (const [targetTable, targetId] of targets) {
      draft.setDeletion(targetTable, targetId, keep ? null : now, syncTables[targetTable].hasUpdatedAt ? now : null)
    }
  })
}
