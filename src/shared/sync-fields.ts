import { eventFacts, readFormerNames, roleLabels } from './research'

/**
 * Beschreibt, was der Geräteabgleich überträgt. Verglichen wird je Angabe: Spalten, die fachlich
 * zusammengehören und deshalb nur gemeinsam übernommen werden, etwa Datum und Ort einer Geburt.
 */
export type SyncValue = string | number | null
export type SyncRow = Record<string, SyncValue>

export type SyncTableName =
  | 'people' | 'person_names' | 'relationships' | 'events' | 'participants' | 'repositories' | 'sources' | 'citations'
  | 'media' | 'media_links' | 'portraits' | 'place_details' | 'tasks' | 'gedcom_import_sources'

interface SyncTable {
  groups: Record<string, readonly string[]>
  /** Tabellen ohne Löschkennzeichen werden nur ergänzt und nie geändert. */
  deletable: boolean
  hasUpdatedAt: boolean
}

const event = (prefix: string, flag: string): string[] =>
  [flag, `${prefix}_date`, `${prefix}_place`, `${prefix}_place_accuracy`, `${prefix}_description`]

/**
 * Eltern stehen vor den Tabellen, die auf sie verweisen. „origin“ steht seit dem Anlegen fest.
 *
 * Eine bestehende Gruppe bekommt nie eine weitere Spalte: Ältere Pakete und Gesamtstände enthielten dann zu wenige
 * Werte und würden abgelehnt. Neue Spalten bilden eine neue Gruppe, die leer sein darf.
 */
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
  participants: {
    groups: {
      origin: ['person_id', 'relationship_id', 'created_at'],
      participant: ['fact', 'detail_id', 'participant_id', 'name', 'role', 'role_text', 'notes']
    },
    deletable: true, hasUpdatedAt: true
  },
  // Ohne „created_at“: Zwei Geräte können dasselbe Archiv und denselben Ort getrennt anlegen.
  repositories: {
    groups: { origin: ['import_key'], repository: ['name', 'address', 'url'], notes: ['notes'] },
    deletable: true, hasUpdatedAt: true
  },
  sources: {
    groups: {
      origin: ['created_at'],
      source: ['title', 'author', 'publication', 'abbreviation'],
      text: ['text'],
      notes: ['notes'],
      importKey: ['import_key'],
      archive: ['repository_id', 'call_number']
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
    groups: {
      origin: ['media_id', 'person_id', 'relationship_id', 'created_at'],
      target: ['source_id', 'fact', 'detail_id', 'citation_id'],
      region: ['region_x', 'region_y', 'region_width', 'region_height']
    },
    deletable: true, hasUpdatedAt: false
  },
  // Das Bild wird wie die Originaldatei eines Imports getrennt übertragen; hier steht nur seine Prüfsumme.
  portraits: {
    groups: { origin: ['person_id', 'media_id', 'region_x', 'region_y', 'region_size', 'sha256', 'created_at'] },
    deletable: true, hasUpdatedAt: false
  },
  place_details: {
    groups: {
      origin: ['name'], names: ['other_names'], parent: ['parent'], coordinates: ['latitude', 'longitude'], notes: ['notes']
    },
    deletable: true, hasUpdatedAt: true
  },
  tasks: {
    groups: {
      origin: ['created_at'], owner: ['person_id', 'relationship_id'], task: ['text', 'description'], done: ['done_at']
    },
    deletable: true, hasUpdatedAt: true
  },
  // Ein Import ist eine Einheit: "mapping" enthält seine Zeilen aus gedcom_person_mappings,
  // "sha256" steht für die Originaldatei, die getrennt übertragen wird.
  gedcom_import_sources: {
    groups: { origin: ['file_name', 'version', 'imported_at', 'sha256', 'mapping'] },
    deletable: false, hasUpdatedAt: false
  }
}

export const syncTableNames = Object.keys(syncTables) as SyncTableName[]

/** Tabellen mit Dateien, die neben dem Datensatz reisen, sobald dieser sein „origin“ mitbringt. */
export const contentColumns: Partial<Record<SyncTableName, string>> = {
  gedcom_import_sources: 'original_content', portraits: 'image'
}

/** Angabe für das Löschkennzeichen: Zeitpunkt oder null, dazu 1, wenn der Eintrag trotzdem vorläufig bleibt. */
export const deletionGroup = 'deletion'

export function columnsOf(table: SyncTableName): string[] {
  const { groups, deletable, hasUpdatedAt } = syncTables[table]
  return [...Object.values(groups).flat(), ...deletable ? ['deleted_at'] : [], ...hasUpdatedAt ? ['updated_at'] : []]
}

const flags = new Set(['private', 'deceased', 'married', 'divorced', 'is_primary'])
/** Was in keinem Eintrag fehlen darf. */
const required: Record<SyncTableName, readonly string[]> = {
  people: ['created_at', 'first_name', 'last_name'],
  person_names: ['person_id', 'name_type'],
  relationships: ['created_at', 'relationship_type', 'from_person_id', 'to_person_id', 'status'],
  events: ['created_at', 'type'],
  participants: ['created_at', 'fact', 'role'],
  repositories: ['name'],
  sources: ['created_at', 'title'],
  citations: ['created_at', 'source_id', 'fact'],
  media: ['created_at', 'title', 'file'],
  media_links: ['created_at', 'media_id'],
  portraits: ['person_id', 'media_id', 'region_x', 'region_y', 'region_size', 'sha256', 'created_at'],
  place_details: ['name'],
  tasks: ['created_at', 'text'],
  gedcom_import_sources: ['file_name', 'version', 'imported_at', 'sha256', 'mapping']
}
const choices: Partial<Record<SyncTableName, Record<string, readonly SyncValue[]>>> = {
  relationships: {
    relationship_type: ['partner', 'parent_child', 'adoptive_parent_child', 'foster_parent_child'],
    status: ['active', 'ended', 'unknown']
  },
  participants: { fact: eventFacts, role: Object.keys(roleLabels) },
  media_links: { fact: eventFacts }
}

/** Zahlen mit Nachkommastellen und ihre Grenzen; „above“ schließt die untere Grenze aus. */
const numbers: Record<string, { from: number; to: number; above?: true }> = {
  region_x: { from: 0, to: 1 }, region_y: { from: 0, to: 1 }, region_width: { from: 0, to: 1, above: true },
  region_height: { from: 0, to: 1, above: true }, region_size: { from: 0, to: 1, above: true },
  latitude: { from: -90, to: 90 }, longitude: { from: -180, to: 180 }
}

function isInRange(value: unknown, { from, to, above }: { from: number; to: number; above?: true }): boolean {
  return typeof value === 'number' && (above ? value > from : value >= from) && value <= to
    && Number(value.toFixed(6)) === value
}

export function isValidValue(table: SyncTableName, column: string, value: unknown): value is SyncValue {
  if (flags.has(column)) return value === 0 || value === 1
  if (column === 'quality') return value === null || Number.isSafeInteger(value)
  if (value === null) return !required[table].includes(column)
  if (Object.hasOwn(numbers, column)) return isInRange(value, numbers[column])
  if (typeof value !== 'string') return false
  if (column === 'other_names') return readFormerNames(value) !== undefined
  return choices[table]?.[column]?.includes(value) ?? true
}

/** Prüft, was erst mehrere Spalten zusammen ergeben; jede einzelne ist dann schon gültig. */
export function isValidGroup(table: SyncTableName, group: string, value: SyncValue[]): boolean {
  const get = (column: string): SyncValue => value[syncTables[table].groups[group].indexOf(column)]
  const isWhole = (): boolean => value.every((entry) => entry === null) || !value.includes(null)
  const isPlaced = (): boolean => (get('fact') === 'event') === (get('detail_id') !== null)
  switch (`${table}/${group}`) {
    case 'events/origin': case 'citations/origin': case 'participants/origin':
      return (get('person_id') === null) !== (get('relationship_id') === null)
    // Ohne beide hängt das Medium an einer Quelle; sie steht in einer anderen Gruppe und wird in der Datenbank geprüft.
    case 'media_links/origin': case 'tasks/owner':
      return get('person_id') === null || get('relationship_id') === null
    case 'participants/participant':
      return isPlaced() && (get('participant_id') === null) !== (get('name') === null)
    case 'media_links/target': return isPlaced()
    case 'media_links/region': case 'place_details/coordinates': return isWhole()
    default: return true
  }
}

function defaultOf(table: SyncTableName, column: string): SyncValue | undefined {
  if (flags.has(column)) return 0
  if (column === 'status') return 'unknown'
  return required[table].includes(column) ? undefined : null
}

/** Der Wert einer Angabe, die nie eingetragen wurde; undefined, wenn sie nicht fehlen darf. */
export function emptyValue(table: SyncTableName, group: string): SyncValue[] | undefined {
  if (group === 'origin') return undefined
  const values = syncTables[table].groups[group].map((column) => defaultOf(table, column))
  return values.includes(undefined) ? undefined : values as SyncValue[]
}

export function readGroup(table: SyncTableName, group: string, row: SyncRow): SyncValue[] {
  return syncTables[table].groups[group].map((column) => row[column])
}
