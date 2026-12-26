import type Database from 'better-sqlite3'
import { eventLabel, nameTypeLabels, sexLabels } from '../shared/details'
import { placeAccuracyLabels } from '../shared/life-event'
import { displayName } from '../shared/person-name'
import { relationshipLabels } from '../shared/relationship'
import { factLabels, qualityLabels } from '../shared/source'
import { readGroup, syncTables, type SyncRow, type SyncTableName, type SyncValue } from '../shared/sync-fields'
import type { SyncConflict } from '../shared/sync-merge'
import type { CitedFact, ConflictChoice, ConflictLine, OpenConflict, PossibleDuplicate } from '../shared/types'
import { prepared } from './prepared'

/** Macht aus den Widersprüchen des Abgleichs lesbare Fragen. */

const groupLabels: Record<string, string> = {
  name: 'Name', sex: 'Geschlecht', private: 'Privat', birth: 'Geburt', death: 'Tod', notes: 'Notizen',
  kind: 'Art der Beziehung', status: 'Status', marriage: 'Heirat', divorce: 'Scheidung', event: 'Ereignis',
  source: 'Quelle', text: 'Text der Quelle', citation: 'Beleg', medium: 'Medium'
}

const recordLabels: Record<SyncTableName, string> = {
  people: 'Person', person_names: 'Name', relationships: 'Beziehung', events: 'Ereignis', sources: 'Quelle',
  citations: 'Beleg', media: 'Medium', media_links: 'Zuordnung eines Mediums', gedcom_import_sources: 'Import'
}

const columnLabels: Record<string, string> = {
  first_name: 'Vorname', last_name: 'Nachname', given_name: 'Vorname', surname: 'Nachname', nickname: 'Spitzname',
  call_name: 'Rufname', name_type: 'Art', sex: 'Geschlecht', private: 'Privat', deceased: 'Verstorben',
  married: 'Verheiratet', divorced: 'Geschieden', notes: 'Notizen', relationship_type: 'Art',
  from_person_id: 'Von', to_person_id: 'Zu', status: 'Status', type: 'Art', value: 'Inhalt', date: 'Datum',
  place: 'Ort', place_accuracy: 'Genauigkeit', description: 'Beschreibung', title: 'Titel', author: 'Autor',
  publication: 'Veröffentlichung', abbreviation: 'Abkürzung', text: 'Text', source_id: 'Quelle', fact: 'Belegt',
  detail_id: 'Einzelangabe', page: 'Fundstelle', quality: 'Einschätzung', file: 'Datei', format: 'Dateiart'
}

const statusLabels: Record<string, string> = { active: 'Aktiv', ended: 'Beendet', unknown: 'Unbekannt' }
const flags = ['private', 'deceased', 'married', 'divorced']

function findRow(database: Database.Database, table: SyncTableName, id: SyncValue): SyncRow | undefined {
  return id === null ? undefined : prepared(database, `SELECT * FROM ${table} WHERE id = ?`).get(id) as SyncRow | undefined
}

function personName(database: Database.Database, id: SyncValue): string {
  const row = findRow(database, 'people', id)
  return row ? displayName({ firstName: String(row.first_name), lastName: String(row.last_name) }) : 'Unbekannte Person'
}

const eventName = (row: SyncRow): string => eventLabel({
  id: '', type: String(row.type), description: row.description === null ? undefined : String(row.description)
})

function detailName(database: Database.Database, id: SyncValue): string {
  const event = findRow(database, 'events', id)
  if (event) return [eventName(event), event.date].filter(Boolean).join(', ')
  const name = findRow(database, 'person_names', id)
  return name ? displayName({ firstName: String(name.given_name ?? ''), lastName: String(name.surname ?? '') }) : 'nicht vorhanden'
}

function formatValue(database: Database.Database, table: SyncTableName, column: string, value: SyncValue): string {
  if (value === null || value === '') return '–'
  const text = String(value)
  if (flags.includes(column)) return value ? 'Ja' : 'Nein'
  switch (column) {
    case 'sex': return sexLabels[text] ?? text
    case 'name_type': return nameTypeLabels[text] ?? text
    case 'relationship_type': return relationshipLabels[text as keyof typeof relationshipLabels] ?? text
    case 'status': return statusLabels[text] ?? text
    case 'fact': return factLabels[text as CitedFact] ?? text
    case 'quality': return qualityLabels[Number(value)] ?? text
    case 'from_person_id': case 'to_person_id': return personName(database, value)
    case 'source_id': return String(findRow(database, 'sources', value)?.title ?? 'Unbekannte Quelle')
    case 'detail_id': return detailName(database, value)
    case 'type': return table === 'events' ? eventLabel({ id: '', type: text }) : text
  }
  if (column.endsWith('place_accuracy')) return placeAccuracyLabels[text as keyof typeof placeAccuracyLabels] ?? text
  return text
}

/** Nur Zeilen, zu denen mindestens eine Fassung etwas sagt. */
function describeChoices(
  database: Database.Database, table: SyncTableName, group: string, values: SyncValue[][]
): ConflictLine[][] {
  const columns = syncTables[table].groups[group]
  const isShown = columns.map((_, index) => values.some((value) => value[index] !== null && value[index] !== ''))
  return values.map((value) => columns.flatMap((column, index) => isShown[index] ? [{
    label: columnLabels[column] ?? columnLabels[column.replace(/^(?:birth|death|marriage|divorce)_/, '')] ?? column,
    text: formatValue(database, table, column, value[index])
  }] : []))
}

function ownersOf(database: Database.Database, table: SyncTableName, row: SyncRow): SyncValue[] {
  if (table === 'people') return [row.id]
  const relationship = table === 'relationships' ? row : findRow(database, 'relationships', row.relationship_id ?? null)
  if (relationship) return [relationship.from_person_id, relationship.to_person_id]
  return row.person_id ? [row.person_id] : []
}

function recordTitle(database: Database.Database, table: SyncTableName, row: SyncRow): string {
  switch (table) {
    case 'people': return personName(database, row.id)
    case 'person_names': return displayName({ firstName: String(row.given_name ?? ''), lastName: String(row.surname ?? '') })
    case 'relationships': return formatValue(database, table, 'relationship_type', row.relationship_type)
    case 'events': return eventName(row)
    case 'sources': case 'media': return String(row.title || row.file)
    case 'citations': return formatValue(database, table, 'source_id', row.source_id)
    case 'media_links': return String(findRow(database, 'media', row.media_id)?.title ?? '')
    default: return ''
  }
}

/** „deviceName“ nennt ein Gerät so, wie der Benutzer es kennt. */
export function describeConflicts(
  database: Database.Database, conflicts: SyncConflict[], deviceName: (device: string) => string
): OpenConflict[] {
  return conflicts.map((conflict): OpenConflict => {
    const { kind, table, id } = conflict
    const row = findRow(database, table, id)!
    const owners = [...new Set(ownersOf(database, table, row))]
    const people = owners.map((owner) => ({ id: String(owner), name: personName(database, owner) }))
    const group = kind === 'value' ? conflict.group : kind === 'partner' ? 'kind' : undefined
    const record = table === 'people' ? '' : recordTitle(database, table, row)
    const label = group && kind === 'value' ? groupLabels[group] ?? group : recordLabels[table]
    const values = kind === 'value' ? conflict.versions.map(({ value }) => value) : group ? [readGroup(table, group, row)] : []
    const mergedInto = kind === 'deleted' && row.merged_into ? row.merged_into : null
    const lines = group ? describeChoices(database, table, group, values) : []
    return {
      kind, table, id, group,
      title: record && record !== label ? `${label}: ${record}` : label,
      people,
      ...(mergedInto ? { mergedInto: personName(database, mergedInto) } : {}),
      private: [...owners, mergedInto].some((owner) => findRow(database, 'people', owner)?.private === 1),
      choices: values.map((value, index): ConflictChoice => {
        const version = kind === 'value' ? conflict.versions[index] : undefined
        return {
          value, lines: lines[index],
          device: version ? deviceName(version.device) : '',
          changedAt: version?.changedAt ?? undefined
        }
      }),
      isText: kind === 'value' && (group === 'notes' || group === 'text')
    }
  })
}

interface PersonOrigin {
  id: string
  firstName: string
  lastName: string
  birthDate: string | null
  birthPlace: string | null
  private: 0 | 1
  device: string
}

/**
 * Personen gleichen Namens, die auf verschiedenen Geräten angelegt wurden und deren Geburtsdaten sich nicht
 * widersprechen. Was ein Gerät allein angelegt hat, hat dort schon jemand nebeneinander gesehen.
 */
export function findPossibleDuplicates(database: Database.Database, dismissed: string[]): PossibleDuplicate[] {
  const people = prepared(database, `
    SELECT person.id, first_name AS firstName, last_name AS lastName, birth_date AS birthDate,
           birth_place AS birthPlace, private, version.device_id AS device
    FROM people AS person JOIN sync_versions AS version
      ON version.table_name = 'people' AND version.record_id = person.id AND version.field_group = 'origin'
    WHERE person.deleted_at IS NULL AND trim(first_name) <> '' AND trim(last_name) <> ''
    ORDER BY person.id
  `).all() as PersonOrigin[]
  const known = new Set(dismissed)
  const byName = new Map<string, PersonOrigin[]>()
  const found: PossibleDuplicate[] = []
  for (const person of people) {
    const name = JSON.stringify([person.firstName, person.lastName].map((part) => part.trim().toLocaleLowerCase('de')))
    const earlier = byName.get(name) ?? []
    byName.set(name, [...earlier, person])
    for (const other of earlier) {
      const key = `${other.id}/${person.id}`
      if (other.device === person.device || known.has(key)
        || (person.birthDate && other.birthDate && person.birthDate !== other.birthDate)) continue
      found.push({
        key, private: person.private === 1 || other.private === 1,
        people: [other, person].map((entry) => ({
          id: entry.id, name: displayName(entry),
          detail: [entry.birthDate && `* ${entry.birthDate}`, entry.birthPlace].filter(Boolean).join(' ')
        }))
      })
    }
  }
  return found
}
