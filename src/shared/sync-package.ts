import {
  deletionGroup, isValidValue, syncTables, type SyncTableName, type SyncValue
} from './sync-fields'
import type { PackageInfo } from './sync-merge'

export interface SyncChange {
  value: SyncValue[]
  /** Die Fassungen, die dadurch erledigt sind, als „Gerät:Nummer“. */
  replaces: string[]
}

export interface SyncRecord {
  table: SyncTableName
  id: string
  changedAt: string | null
  changes: Record<string, SyncChange>
  /** Originaldatei eines Imports in Base64. */
  content?: string
}

/** Alle Änderungen eines Geräts seit seinem vorigen Paket; sie werden nur gemeinsam übernommen. */
export interface SyncPackage extends PackageInfo {
  format: 1
  schema: number
  /** Kennung des Stammbaums, damit nie zwei fremde Bestände vermischt werden. */
  tree: string
  records: SyncRecord[]
}

const devicePattern = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/
const tagPattern = /^([A-Za-z0-9][A-Za-z0-9-]{0,63}):([1-9]\d{0,14})$/

export const isDeviceId = (value: unknown): value is string => typeof value === 'string' && devicePattern.test(value)

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNumber(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1
}

/** Liest „Gerät:Nummer“. */
export function parseTag(tag: string): { device: string; seq: number } {
  const [, device, seq] = tagPattern.exec(tag)!
  return { device, seq: Number(seq) }
}

function isChange(table: SyncTableName, group: string, change: unknown): boolean {
  if (!isObject(change) || !Array.isArray(change.value) || !Array.isArray(change.replaces)) return false
  const { value, replaces } = change as { value: unknown[]; replaces: unknown[] }
  if (!replaces.every((tag) => typeof tag === 'string' && tagPattern.test(tag))) return false
  if (group === deletionGroup) {
    return syncTables[table].deletable && value.length === 2 && (value[1] === 0 || value[1] === 1)
      && (value[0] === null ? value[1] === 0 : typeof value[0] === 'string' && value[0] !== '')
  }
  if (!Object.hasOwn(syncTables[table].groups, group)) return false
  const columns = syncTables[table].groups[group]
  return value.length === columns.length && columns.every((column, index) => isValidValue(table, column, value[index]))
}

function isRecord(record: unknown): boolean {
  if (!isObject(record) || typeof record.table !== 'string' || !Object.hasOwn(syncTables, record.table)
    || typeof record.id !== 'string' || !record.id || record.id.length > 200 || !isObject(record.changes)) return false
  const table = record.table as SyncTableName
  if (syncTables[table].hasUpdatedAt ? typeof record.changedAt !== 'string' : record.changedAt !== null) return false
  const isImport = table === 'gedcom_import_sources'
  if (isImport ? typeof record.content !== 'string' : record.content !== undefined) return false
  const changes = Object.entries(record.changes)
  if (changes.length === 0 || !changes.every(([group, change]) => isChange(table, group, change))) return false
  // Der Bezug steht seit dem Anlegen fest und gehört zu genau einer Person oder Partnerschaft.
  const origin = record.changes.origin as SyncChange | undefined
  if (!origin) return true
  if (origin.replaces.length > 0) return false
  const columns = syncTables[table].groups.origin
  const [person, relationship] = ['person_id', 'relationship_id'].map((column) => columns.indexOf(column))
  return relationship < 0 || (origin.value[person] === null) !== (origin.value[relationship] === null)
}

/** Eine noch gültige Fassung, wie sie in sync_versions steht. */
export type StandVersion = [
  table: SyncTableName, id: string, group: string, device: string, seq: number, position: number, value: string,
  changedAt: string | null
]

/** Der vollständige Stand des Abgleichs bis zu bestimmten Paketen; er ersetzt sie für neue Geräte. */
export interface SyncStand {
  format: 1
  schema: number
  tree: string
  /** Höchste enthaltene Paketnummer je Gerät. */
  known: Record<string, number>
  /** Angaben zu allen Paketen, auch den gelöschten; spätere Pakete beziehen sich darauf. */
  packages: Array<PackageInfo & { digest: string }>
  versions: StandVersion[]
  /** Originaldateien der Importe in Base64. */
  contents: Record<string, string>
}

export class NewerVersionError extends Error {
  constructor() {
    super('Ein anderes Gerät nutzt eine neuere Programmversion. Bitte die App aktualisieren.')
  }
}

/** Pakete kommen aus einem fremden Ordner; alles Unerwartete führt zur Ablehnung des ganzen Pakets. */
export function assertPackage(input: unknown, schema: number): asserts input is SyncPackage {
  if (isObject(input) && isNumber(input.schema) && input.schema > schema) {
    throw new NewerVersionError()
  }
  const valid = isObject(input) && input.format === 1 && isNumber(input.schema) && typeof input.tree === 'string'
    && isDeviceId(input.device) && isNumber(input.seq) && isNumber(input.clock) && isObject(input.known)
    && !Object.hasOwn(input.known, input.device)
    && Object.entries(input.known).every(([device, seq]) => isDeviceId(device) && isNumber(seq))
    && Array.isArray(input.records) && input.records.length > 0 && input.records.every(isRecord)
    && new Set(input.records.map(({ table, id }: SyncRecord) => `${table}/${id}`)).size === input.records.length
  if (!valid) throw new Error('Ein Änderungspaket ist beschädigt oder hat einen unbekannten Aufbau.')
}

const isKnown = (value: unknown): value is Record<string, number> =>
  isObject(value) && Object.entries(value).every(([device, seq]) => isDeviceId(device) && isNumber(seq))

function isStandVersion(version: unknown): boolean {
  if (!Array.isArray(version) || version.length !== 8) return false
  const [table, id, group, device, seq, position, value, changedAt] = version as unknown[]
  if (typeof group !== 'string' || !isDeviceId(device) || !isNumber(seq) || typeof value !== 'string'
    || !Number.isSafeInteger(position) || Number(position) < 0) return false
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    return false
  }
  return isRecord({
    table, id, changedAt, changes: { [group]: { value: parsed, replaces: [] } },
    content: table === 'gedcom_import_sources' ? '' : undefined
  })
}

/** Wie bei Paketen führt alles Unerwartete zur Ablehnung. */
export function assertStand(input: unknown, schema: number): asserts input is SyncStand {
  if (isObject(input) && isNumber(input.schema) && input.schema > schema) throw new NewerVersionError()
  const last: Record<string, number> = {}
  const valid = isObject(input) && input.format === 1 && isNumber(input.schema) && typeof input.tree === 'string'
    && isKnown(input.known) && Array.isArray(input.packages) && Array.isArray(input.versions)
    && input.packages.every((entry: unknown) => {
      if (!isObject(entry) || !isDeviceId(entry.device) || !isNumber(entry.clock) || !isKnown(entry.known)
        || typeof entry.digest !== 'string' || entry.seq !== (last[entry.device] ?? 0) + 1) return false
      last[entry.device] = Number(entry.seq)
      return true
    })
    && Object.keys(last).length === Object.keys(input.known).length
    && Object.entries(input.known).every(([device, seq]) => last[device] === seq)
    && input.versions.every((version) => isStandVersion(version) && version[4] <= (last[version[3]] ?? 0))
    && isObject(input.contents) && Object.values(input.contents).every((content) => typeof content === 'string')
  if (!valid) throw new Error('Der Gesamtstand im gemeinsamen Ordner ist beschädigt oder hat einen unbekannten Aufbau.')
}
