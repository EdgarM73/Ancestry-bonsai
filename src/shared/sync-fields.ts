/**
 * Beschreibt, was der Geräteabgleich überträgt. Verglichen wird je Angabe: Spalten, die fachlich
 * zusammengehören und deshalb nur gemeinsam übernommen werden, etwa Datum und Ort einer Geburt.
 */
export type SyncValue = string | number | null
export type SyncRow = Record<string, SyncValue>

export type SyncTableName =
  | 'people' | 'person_names' | 'relationships' | 'events' | 'sources' | 'citations' | 'media' | 'media_links'
  | 'gedcom_import_sources'

interface SyncTable {
  groups: Record<string, readonly string[]>
  /** Tabellen ohne Löschkennzeichen werden nur ergänzt und nie geändert. */
  deletable: boolean
  hasUpdatedAt: boolean
}

const event = (prefix: string, flag: string): string[] =>
  [flag, `${prefix}_date`, `${prefix}_place`, `${prefix}_place_accuracy`, `${prefix}_description`]

/** Eltern stehen vor den Tabellen, die auf sie verweisen. „origin“ steht seit dem Anlegen fest. */
export const syncTables: Record<SyncTableName, SyncTable> = {
  people: {
    groups: {
      origin: ['created_at'],
      name: ['first_name', 'last_name'],
      sex: ['sex'],
      private: ['private'],
      birth: ['birth_date', 'birth_place', 'birth_place_accuracy', 'birth_description'],
      death: event('death', 'deceased'),
      notes: ['notes'],
      merged: ['merged_into', 'merged_undo']
    },
    deletable: true, hasUpdatedAt: true
  },
  person_names: {
    groups: {
      origin: ['person_id'],
      name: ['given_name', 'surname', 'nickname', 'call_name', 'name_type'],
      primary: ['is_primary']
    },
    deletable: true, hasUpdatedAt: false
  },
  relationships: {
    groups: {
      origin: ['created_at'],
      kind: ['relationship_type', 'from_person_id', 'to_person_id'],
      status: ['status'],
      marriage: event('marriage', 'married'),
      divorce: event('divorce', 'divorced'),
      notes: ['notes']
    },
    deletable: true, hasUpdatedAt: true
  },
  events: {
    groups: {
      origin: ['person_id', 'relationship_id', 'created_at'],
      event: ['type', 'value', 'date', 'place', 'place_accuracy', 'description', 'notes']
    },
    deletable: true, hasUpdatedAt: true
  },
  sources: {
    groups: {
      origin: ['created_at'],
      source: ['title', 'author', 'publication', 'abbreviation'],
      text: ['text'],
      notes: ['notes'],
      importKey: ['import_key']
    },
    deletable: true, hasUpdatedAt: true
  },
  citations: {
    groups: {
      origin: ['person_id', 'relationship_id', 'created_at'],
      citation: ['source_id', 'fact', 'detail_id', 'page', 'date', 'text', 'quality', 'notes']
    },
    deletable: true, hasUpdatedAt: true
  },
  media: {
    groups: {
      origin: ['created_at'],
      medium: ['title', 'file', 'format'],
      notes: ['notes'],
      importKey: ['import_key']
    },
    deletable: true, hasUpdatedAt: true
  },
  media_links: {
    groups: { origin: ['media_id', 'person_id', 'relationship_id', 'created_at'] },
    deletable: true, hasUpdatedAt: false
  },
  // Ein Import ist eine Einheit: "mapping" enthält seine Zeilen aus gedcom_person_mappings,
  // "sha256" steht für die Originaldatei, die getrennt übertragen wird.
  gedcom_import_sources: {
    groups: { origin: ['file_name', 'version', 'imported_at', 'sha256', 'mapping'] },
    deletable: false, hasUpdatedAt: false
  }
}

export const syncTableNames = Object.keys(syncTables) as SyncTableName[]

/** Angabe für das Löschkennzeichen: Zeitpunkt oder null, dazu 1, wenn der Eintrag trotzdem vorläufig bleibt. */
export const deletionGroup = 'deletion'

export function columnsOf(table: SyncTableName): string[] {
  const { groups, deletable, hasUpdatedAt } = syncTables[table]
  return [...Object.values(groups).flat(), ...deletable ? ['deleted_at'] : [], ...hasUpdatedAt ? ['updated_at'] : []]
}

const flags = new Set(['private', 'deceased', 'married', 'divorced', 'is_primary'])
const required = new Set([
  'created_at', 'first_name', 'last_name', 'name_type', 'relationship_type', 'from_person_id', 'to_person_id',
  'status', 'type', 'title', 'file', 'source_id', 'fact', 'media_id', 'file_name', 'version', 'imported_at',
  'sha256', 'mapping'
])
const choices: Record<string, readonly SyncValue[]> = {
  relationship_type: ['partner', 'parent_child', 'adoptive_parent_child', 'foster_parent_child'],
  status: ['active', 'ended', 'unknown']
}

export function isValidValue(table: SyncTableName, column: string, value: unknown): value is SyncValue {
  if (flags.has(column)) return value === 0 || value === 1
  if (column === 'quality') return value === null || Number.isSafeInteger(value)
  if (value === null) return !required.has(column) && !(table === 'person_names' && column === 'person_id')
  return typeof value === 'string' && (!Object.hasOwn(choices, column) || choices[column].includes(value))
}

function defaultOf(column: string): SyncValue | undefined {
  if (flags.has(column)) return 0
  if (column === 'status') return 'unknown'
  return required.has(column) ? undefined : null
}

/** Der Wert einer Angabe, die nie eingetragen wurde; undefined, wenn sie nicht fehlen darf. */
export function emptyValue(table: SyncTableName, group: string): SyncValue[] | undefined {
  if (group === 'origin') return undefined
  const values = syncTables[table].groups[group].map(defaultOf)
  return values.includes(undefined) ? undefined : values as SyncValue[]
}

export function readGroup(table: SyncTableName, group: string, row: SyncRow): SyncValue[] {
  return syncTables[table].groups[group].map((column) => row[column])
}
