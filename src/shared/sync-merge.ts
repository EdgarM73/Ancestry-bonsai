import {
  columnsOf, deletionGroup, emptyValue, syncTableNames, syncTables,
  type SyncRow, type SyncTableName, type SyncValue
} from './sync-fields'

/**
 * Errechnet aus den Fassungen aller Geräte den gemeinsamen Bestand. Das Ergebnis hängt nur von der Menge
 * der Fassungen ab, nie von der Reihenfolge ihres Eintreffens; sonst liefen die Geräte auseinander.
 */

/** Was ein Gerät beim Schreiben eines Pakets kannte. */
export interface PackageInfo {
  device: string
  seq: number
  /** Größer als bei allen bekannten Paketen; ersetzt die Uhrzeit, der bei zwei Geräten nicht zu trauen ist. */
  clock: number
  /** Höchste bekannte Paketnummer je anderem Gerät. */
  known: Record<string, number>
  /**
   * Von der App aus früheren Importen nachgetragen, nicht von jemandem eingegeben. Solche Fassungen gelten nur, solange
   * es keine andere gibt, und halten nichts Gelöschtes am Leben.
   */
  backfill?: true
}

/** Eine noch nicht ersetzte Fassung einer Angabe. */
export interface Version {
  info: PackageInfo
  /** Platz des Datensatzes im Paket. */
  position: number
  /** JSON-Feld in der Reihenfolge der Spalten. */
  value: string
  changedAt: string | null
}

export type Groups = Map<string, Version[]>
export type SyncState = Record<SyncTableName, Map<string, Groups>>

export interface ConflictVersion {
  value: SyncValue[]
  device: string
  seq: number
  /** Nach der Uhr des anderen Geräts und deshalb nur zur Anzeige. */
  changedAt: string | null
}

export type SyncConflict =
  /** Dieselbe Angabe wurde verschieden geändert; die erste Fassung gilt vorläufig. */
  | { kind: 'value'; table: SyncTableName; id: string; group: string; versions: ConflictVersion[] }
  /** Auf einem Gerät gelöscht, auf einem anderen geändert oder zugeordnet; der Datensatz bleibt vorläufig. */
  | { kind: 'deleted'; table: SyncTableName; id: string }
  /** Die Beziehung ist zurückgestellt, weil jemand sonst sein eigener Vorfahr wäre. */
  | { kind: 'cycle'; table: 'relationships'; id: string }
  /** Die Art wurde geändert, zugleich kamen Angaben hinzu, die nur eine Partnerschaft tragen kann. */
  | { kind: 'partner'; table: 'relationships'; id: string }

export interface Projection {
  /** Je Tabelle in der Reihenfolge des Anlegens. */
  rows: Record<SyncTableName, Map<string, SyncRow>>
  conflicts: SyncConflict[]
  /** Kennungen aller Zeilen, die als eine erscheinen, je beteiligter Zeile. */
  merged: Map<string, string[]>
  /** Datensätze, die trotz Löschung vorläufig bleiben und noch keine Entscheidung haben. */
  pending: Set<string>
}

export const recordKey = (table: SyncTableName, id: string): string => `${table}/${id}`
export const versionTag = ({ info }: Version): string => `${info.device}:${info.seq}`

export function newState(): SyncState {
  return Object.fromEntries(syncTableNames.map((table) => [table, new Map()])) as unknown as SyncState
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

export function compareVersions(left: Version, right: Version): number {
  return left.info.clock - right.info.clock || compareText(left.info.device, right.info.device)
    || left.info.seq - right.info.seq || left.position - right.position
}

export function latestVersion(versions: Version[]): Version {
  return versions.reduce((latest, version) => compareVersions(version, latest) > 0 ? version : latest)
}

function knows(left: PackageInfo, right: PackageInfo): boolean {
  return left.device === right.device ? left.seq >= right.seq : (left.known[right.device] ?? 0) >= right.seq
}

export function isDeletion({ value }: Version): boolean {
  const [deletedAt, kept] = JSON.parse(value) as [string | null, 0 | 1]
  return deletedAt !== null && !kept
}

const deletionTime = ({ value }: Version): string | null => (JSON.parse(value) as [string | null])[0]

const ownedTables: SyncTableName[] = ['events', 'participants', 'citations', 'media_links', 'portraits', 'tasks']

/** Die Datensätze, zu denen eine Zeile gehört. Wer sie ändert, braucht auch diese weiterhin. */
export function parentsOf(table: SyncTableName, row: SyncRow): Array<[SyncTableName, string]> {
  const candidates: Array<[SyncTableName, SyncValue | undefined]> = []
  switch (table) {
    case 'person_names':
      candidates.push(['people', row.person_id])
      break
    case 'relationships':
      candidates.push(['people', row.from_person_id], ['people', row.to_person_id])
      break
    case 'citations':
      candidates.push([row.fact === 'event' ? 'events' : 'person_names', row.detail_id], ['sources', row.source_id])
      break
    case 'participants':
      candidates.push(['events', row.detail_id], ['people', row.participant_id])
      break
    case 'sources':
      candidates.push(['repositories', row.repository_id])
      break
    case 'media_links':
      candidates.push(
        ['media', row.media_id], ['sources', row.source_id], ['citations', row.citation_id], ['events', row.detail_id])
      break
    case 'portraits':
      candidates.push(['media', row.media_id])
      break
  }
  if (ownedTables.includes(table)) candidates.push(['people', row.person_id], ['relationships', row.relationship_id])
  return candidates.filter((entry): entry is [SyncTableName, string] => typeof entry[1] === 'string')
}

/** Zeilen, die die App zusammen mit ihrem Datensatz löscht und wiederherstellt. */
export const dependentTables: Partial<Record<SyncTableName, Array<[table: SyncTableName, column: string]>>> = {
  people: [['person_names', 'person_id']], events: [['participants', 'detail_id']], sources: [['citations', 'source_id']],
  media: [['media_links', 'media_id'], ['portraits', 'media_id']]
}

/** Umgekehrt: womit eine Zeile gelöscht wird. */
const removedWith = new Map(Object.entries(dependentTables).flatMap(([owner, tables]) =>
  tables.map(([table, column]) => [table, [owner as SyncTableName, column]] as const)))

interface Entry {
  table: SyncTableName
  id: string
  groups: Groups
  row: SyncRow
  alive: boolean
  children: Entry[]
}

function changesOf({ groups }: Entry): Version[] {
  return [...groups].flatMap(([group, versions]) =>
    group === 'importKey' || group === 'merged' ? [] : group === deletionGroup ? versions.filter((version) => !isDeletion(version)) : versions)
    .filter(({ info }) => !info.backfill)
}

/** Ein Nachtrag weicht jeder Fassung, die jemand eingegeben hat. „origin“ steht fest und ist immer dieselbe. */
function withoutBackfills(groups: Groups): Groups {
  if (![...groups.values()].some((versions) => versions.length > 1 && versions.some(({ info }) => info.backfill))) return groups
  return new Map([...groups].map(([group, versions]) => {
    const entered = versions.filter(({ info }) => !info.backfill)
    return [group, group === 'origin' || entered.length === 0 ? versions : entered]
  }))
}

/** Eine Löschung gilt nicht, wenn ein anderes Gerät gleichzeitig etwas am Datensatz geändert hat. */
function decideAlive(entries: Map<string, Entry>): void {
  // Wer zwei Personen zusammenführt, braucht die verbleibende auch dann, wenn sich an ihr nichts ändert.
  const absorbed = new Map<string, Version[]>()
  for (const { table, groups, row } of entries.values()) {
    if (table !== 'people' || typeof row.merged_into !== 'string') continue
    absorbed.set(row.merged_into, [...absorbed.get(row.merged_into) ?? [], ...groups.get('merged') ?? []])
  }
  const decided = new Map<Entry, boolean>()
  const changes = new Map<Entry, Version[]>()
  const collect = (entry: Entry): Version[] => {
    let found = changes.get(entry)
    if (!found) {
      found = [
        ...changesOf(entry), ...entry.children.filter(isAlive).flatMap(collect),
        ...entry.table === 'people' ? absorbed.get(entry.id) ?? [] : []
      ]
      changes.set(entry, found)
    }
    return found
  }
  const isAlive = (entry: Entry): boolean => {
    let alive = decided.get(entry)
    if (alive === undefined) {
      const versions = entry.groups.get(deletionGroup) ?? []
      alive = versions.length === 0 || !versions.every(isDeletion) || versions.every(({ info: deletion }) =>
        collect(entry).some(({ info }) => !knows(deletion, info) && !knows(info, deletion)))
      decided.set(entry, alive)
    }
    return alive
  }
  for (const entry of entries.values()) entry.alive = isAlive(entry)
}

/** Bleibt ein Datensatz erhalten, kehrt zurück, was dieselbe Löschung mit entfernt hatte. */
function keepDependents(entries: Map<string, Entry>, conflicts: SyncConflict[], pending: Set<string>): void {
  const keptTimes = new Map<string, Set<string | null>>()
  for (const entry of entries.values()) {
    const versions = entry.groups.get(deletionGroup) ?? []
    if (!entry.alive || versions.every((version) => deletionTime(version) === null)) continue
    keptTimes.set(recordKey(entry.table, entry.id), new Set(versions.map(deletionTime)))
    // Nur ein vorläufiges Behalten ist keine Entscheidung; ein ausdrückliches Wiederherstellen schon.
    if (versions.some(isDeletion) || versions.every((version) => deletionTime(version) !== null)) {
      pending.add(recordKey(entry.table, entry.id))
    }
  }
  for (const entry of entries.values()) {
    const key = recordKey(entry.table, entry.id)
    const versions = entry.groups.get(deletionGroup) ?? []
    const owner = removedWith.get(entry.table)
    const times = owner && keptTimes.get(recordKey(owner[0], String(entry.row[owner[1]])))
    const removedTogether = times !== undefined
      && versions.some((version) => isDeletion(version) && times.has(deletionTime(version)))
    if (removedTogether && !entry.alive) {
      entry.alive = true
      pending.add(key)
    }
    if (pending.has(key) && !removedTogether) conflicts.push({ kind: 'deleted', table: entry.table, id: entry.id })
  }
}

function groupBy<T>(items: Iterable<T>, keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
}

/** Jede Person hat genau einen Hauptnamen; er bestimmt auch den Namen in der Personentabelle. */
function settleNames(people: Iterable<Entry>): void {
  for (const person of people) {
    const names = person.children.filter((entry) => entry.table === 'person_names')
    // Der zuletzt bestimmte zuerst: Zu ihm gehört auch der Name, der bei der Person gilt.
    const setAt = (name: Entry): Version => latestVersion(name.groups.get('primary')!)
    const primaries = names.filter((name) => name.row.is_primary === 1)
      .sort((left, right) => compareVersions(setAt(right), setAt(left)))
    if (person.alive) {
      const [kept = primaries[0]] = primaries.filter((name) => name.alive)
      if (kept) kept.alive = true
      for (const name of primaries) if (name !== kept && name.alive) name.row.is_primary = 0
    }
    const primary = primaries.find((name) => name.alive) ?? primaries[0]
    const own = person.groups.get('name')
    const other = primary?.groups.get('name')
    if (!own || !other) continue
    const [latest, latestOther] = [latestVersion(own), latestVersion(other)]
    if (versionTag(latest) !== versionTag(latestOther) && compareVersions(latestOther, latest) > 0) {
      person.row.first_name = primary.row.given_name ?? ''
      person.row.last_name = primary.row.surname ?? ''
    }
  }
}

const mergedGroups = ['status', 'marriage', 'divorce', 'notes']

function hasPartnerDetails({ row, children }: Entry): boolean {
  return row.married === 1 || row.divorced === 1 || row.notes !== null || children.some((entry) => entry.alive)
}

function createsCycle(edges: Map<string, string[]>, from: string, to: string): boolean {
  const seen = new Set([to])
  for (const id of seen) {
    if (id === from) return true
    for (const next of edges.get(id) ?? []) seen.add(next)
  }
  return false
}

/** Entfernt der Reihe nach alle, auf die nichts mehr zeigt; bleibt etwas übrig, gibt es einen Kreis. */
function hasCycle(relationships: Entry[]): boolean {
  const incoming = new Map<string, number>()
  for (const { row } of relationships) {
    incoming.set(String(row.to_person_id), (incoming.get(String(row.to_person_id)) ?? 0) + 1)
  }
  const byParent = groupBy(relationships, ({ row }) => String(row.from_person_id))
  const open = [...byParent.keys()].filter((id) => !incoming.has(id))
  let removed = 0
  for (let id = open.pop(); id !== undefined; id = open.pop()) {
    for (const { row } of byParent.get(id) ?? []) {
      removed++
      const child = String(row.to_person_id)
      const left = incoming.get(child)! - 1
      incoming.set(child, left)
      if (left === 0) open.push(child)
    }
  }
  return removed < relationships.length
}

/** Blendet eine Zeile aus, ohne dass jemand sie gelöscht hat. Der Zeitpunkt muss auf allen Geräten gleich sein. */
function hide(entry: Entry): void {
  entry.alive = false
  entry.row.deleted_at = entry.row.created_at
}

function settleRelationships(
  entries: Entry[], absorbed: Set<SyncValue>, merged: Map<string, string[]>, conflicts: SyncConflict[]
): void {
  const alive = entries.filter((entry) => entry.alive)
  for (const entry of alive) {
    if (entry.row.relationship_type === 'partner' || !hasPartnerDetails(entry)) continue
    entry.row.relationship_type = 'partner'
    conflicts.push({ kind: 'partner', table: 'relationships', id: entry.id })
  }

  const same = groupBy(alive, ({ row }) => {
    const pair = [String(row.from_person_id), String(row.to_person_id)]
    return JSON.stringify([row.relationship_type, ...row.relationship_type === 'partner' ? pair.sort() : pair])
  })
  const leaders: Entry[] = []
  for (const members of same.values()) {
    const [leader, ...others] = members
    leaders.push(leader)
    if (others.length === 0) continue
    const ids = members.map((entry) => entry.id)
    for (const id of ids) merged.set(recordKey('relationships', id), ids)
    for (const group of mergedGroups) {
      const versions = members.flatMap((entry) => entry.groups.get(group) ?? [])
      if (versions.length === 0) continue
      leader.groups = new Map(leader.groups).set(group, versions)
      applyGroup(leader, group)
    }
    for (const entry of others) {
      hide(entry)
      for (const child of entry.children) child.row.relationship_id = leader.id
      leader.children.push(...entry.children)
    }
  }

  // Statt der Beziehungen eines zusammengeführten Eintrags gelten die der verbleibenden Person.
  const parental = leaders.filter(({ row }) => row.relationship_type !== 'partner'
    && !absorbed.has(row.from_person_id) && !absorbed.has(row.to_person_id))
  if (!hasCycle(parental)) return
  const edges = new Map<string, string[]>()
  const kindOf = new Map(parental.map((entry) => [entry, latestVersion(entry.groups.get('kind')!)]))
  for (const entry of parental.sort((left, right) => compareVersions(kindOf.get(left)!, kindOf.get(right)!))) {
    const [from, to] = [String(entry.row.from_person_id), String(entry.row.to_person_id)]
    if (createsCycle(edges, from, to)) {
      hide(entry)
      conflicts.push({ kind: 'cycle', table: 'relationships', id: entry.id })
    } else {
      edges.set(from, [...edges.get(from) ?? [], to])
    }
  }
}

function settleLinks(links: Iterable<Entry>, merged: Map<string, string[]>): void {
  const same = groupBy([...links].filter((entry) => entry.alive), ({ row }) =>
    JSON.stringify([
      row.media_id, row.person_id, row.relationship_id, row.source_id, row.fact, row.detail_id, row.citation_id
    ]))
  for (const members of same.values()) {
    if (members.length === 1) continue
    const ids = members.map((entry) => entry.id)
    for (const id of ids) merged.set(recordKey('media_links', id), ids)
    const [leader, ...others] = members
    const regions = members.flatMap((entry) => entry.groups.get('region') ?? [])
    if (regions.length > 0) {
      leader.groups = new Map(leader.groups).set('region', regions)
      applyGroup(leader, 'region')
    }
    others.forEach(hide)
  }
}

/** Je Person gilt nur das zuletzt gewählte Porträt. Wer es löscht, löscht die abgelösten mit. */
function settlePortraits(portraits: Iterable<Entry>, merged: Map<string, string[]>): void {
  const setAt = ({ groups }: Entry): Version => latestVersion(groups.get('origin')!)
  const byPerson = groupBy([...portraits].filter((entry) => entry.alive), ({ row }) => String(row.person_id))
  for (const members of byPerson.values()) {
    if (members.length === 1) continue
    const ids = members.map((entry) => entry.id)
    for (const id of ids) merged.set(recordKey('portraits', id), ids)
    for (const entry of members.sort((left, right) => compareVersions(setAt(right), setAt(left))).slice(1)) hide(entry)
  }
}

function applyGroup({ table, groups, row }: Entry, group: string): void {
  const versions = groups.get(group)
  const values = versions?.length
    ? JSON.parse(latestVersion(versions).value) as SyncValue[] : emptyValue(table, group)
  if (!values) throw new Error(`Dem Datensatz ${table} fehlt die Angabe ${group}.`)
  syncTables[table].groups[group].forEach((column, index) => { row[column] = values[index] })
}

/** Hier gilt ohne Rückfrage die spätere Fassung oder eine eigene Regel. */
const silentGroups = new Set([deletionGroup, 'origin', 'importKey', 'primary', 'merged', 'done'])

function findValueConflicts(entry: Entry, conflicts: SyncConflict[]): void {
  for (const [group, versions] of entry.groups) {
    if (versions.length < 2 || silentGroups.has(group)) continue
    // Der Hauptname steht doppelt; gemeldet wird er dort, wo auch Rufname und Art stehen.
    if (entry.table === 'people' && group === 'name' && entry.children.some((child) => child.row.is_primary === 1)) continue
    const distinct = new Map<string, Version>()
    for (const version of [...versions].sort((left, right) => compareVersions(right, left))) {
      if (!distinct.has(version.value)) distinct.set(version.value, version)
    }
    if (distinct.size < 2) continue
    conflicts.push({
      kind: 'value', table: entry.table, id: entry.id, group,
      versions: [...distinct.values()].map(({ value, info, changedAt }) =>
        ({ value: JSON.parse(value) as SyncValue[], device: info.device, seq: info.seq, changedAt }))
    })
  }
}

export function project(state: SyncState): Projection {
  const entries = new Map<string, Entry>()
  for (const table of syncTableNames) {
    const created = [...state[table]].map(([id, all]) => {
      const groups = withoutBackfills(all)
      const origin = groups.get('origin')
      if (!origin) throw new Error(`Der Datensatz ${table} wurde nie angelegt.`)
      // Führen zwei Geräte dieselben Personen zusammen, legen beide dieselben Kopien an.
      const [first] = [...origin].sort(compareVersions)
      return { id, groups, origin: first }
    }).sort((left, right) => compareVersions(left.origin, right.origin))
    for (const { id, groups } of created) {
      const entry: Entry = { table, id, groups, row: { id }, alive: true, children: [] }
      for (const group of Object.keys(syncTables[table].groups)) applyGroup(entry, group)
      entries.set(recordKey(table, id), entry)
    }
  }
  for (const entry of entries.values()) {
    for (const [table, id] of parentsOf(entry.table, entry.row)) {
      entries.get(recordKey(table, id))?.children.push(entry)
    }
  }

  const conflicts: SyncConflict[] = []
  const merged = new Map<string, string[]>()
  const pending = new Set<string>()
  const of = (table: SyncTableName): Entry[] => [...entries.values()].filter((entry) => entry.table === table)
  decideAlive(entries)
  keepDependents(entries, conflicts, pending)
  settleNames(of('people'))
  for (const entry of entries.values()) {
    const versions = entry.groups.get(deletionGroup)
    if (syncTables[entry.table].deletable) {
      entry.row.deleted_at = entry.alive || !versions
        ? null : deletionTime(latestVersion(versions.filter(isDeletion)))
    }
  }
  const absorbed = new Set(of('people').filter(({ alive, row }) => !alive && row.merged_into !== null).map(({ id }) => id))
  settleRelationships(of('relationships'), absorbed, merged, conflicts)
  settleLinks(of('media_links'), merged)
  settlePortraits(of('portraits'), merged)

  const rows = Object.fromEntries(syncTableNames.map((table) => [table, new Map()])) as unknown as Projection['rows']
  for (const entry of entries.values()) {
    if (syncTables[entry.table].hasUpdatedAt) {
      entry.row.updated_at = [...entry.groups.values()].flat()
        .reduce((latest, { changedAt }) => changedAt !== null && changedAt > latest ? changedAt : latest, '')
    }
    if (entry.alive) findValueConflicts(entry, conflicts)
    rows[entry.table].set(entry.id, entry.row)
  }
  // Fehlt nur die nähere Bestimmung, etwa das Ereignis oder das Archiv, ist der Eintrag weiter zu sehen.
  const isDetail = (table: SyncTableName, parent: SyncTableName): boolean =>
    ['events', 'person_names', 'repositories'].includes(parent)
    || (table === 'media_links' && ['sources', 'citations'].includes(parent))
  const visible = (table: SyncTableName, id: string): boolean => {
    const entry = entries.get(recordKey(table, id))!
    return entry.alive && parentsOf(table, entry.row).every(([parentTable, parentId]) =>
      isDetail(table, parentTable) || visible(parentTable, parentId))
  }
  const shown = conflicts.filter((conflict) => {
    const { row } = entries.get(recordKey(conflict.table, conflict.id))!
    return conflict.kind === 'cycle'
      ? visible('people', String(row.from_person_id)) && visible('people', String(row.to_person_id))
      : visible(conflict.table, conflict.id)
  })
  const sortKey = (conflict: SyncConflict): string =>
    [conflict.kind, conflict.table, conflict.id, 'group' in conflict ? conflict.group : ''].join('/')
  return {
    rows, merged, pending,
    conflicts: shown.sort((left, right) => compareText(sortKey(left), sortKey(right)))
  }
}

export function sameRow(table: SyncTableName, left: SyncRow, right: SyncRow): boolean {
  return columnsOf(table).every((column) => left[column] === right[column])
}
