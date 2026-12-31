import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { resolveCitationLines } from '../shared/gedcom-sources'
import type { CitationOwners, ParsedSources } from '../shared/gedcom-sources'
import { normalizeCitation, normalizeSource, sourceKey } from '../shared/source'
import type { Citation, Source, SourceRecords } from '../shared/types'
import { withoutNulls } from './rows'
import { prepared } from './prepared'

/**
 * Liefert Belege nur zu vorhandenen Personen und Partnerschaften. Quellen, die ausschließlich
 * bei gelöschten Einträgen vorkommen, bleiben ebenfalls verborgen. Wurde der belegte Name oder
 * das belegte Ereignis entfernt, gilt der Beleg für die Person oder Partnerschaft insgesamt.
 */
export function listSourceRecords(database: Database.Database): SourceRecords {
  const citations = database.prepare(`
    SELECT citation.id, citation.source_id AS sourceId, citation.person_id AS personId,
           citation.relationship_id AS relationshipId, coalesce(name.id, event.id) AS detailId,
           CASE WHEN citation.detail_id IS NOT NULL AND name.id IS NULL AND event.id IS NULL
             THEN 'general' ELSE citation.fact END AS fact, citation.page, citation.date,
           citation.text, citation.quality, citation.notes
    FROM citations AS citation
    LEFT JOIN people AS person ON person.id = citation.person_id
    LEFT JOIN relationships AS relationship ON relationship.id = citation.relationship_id
    LEFT JOIN people AS first_person ON first_person.id = relationship.from_person_id
    LEFT JOIN people AS second_person ON second_person.id = relationship.to_person_id
    LEFT JOIN person_names AS name ON name.id = citation.detail_id AND name.deleted_at IS NULL
    LEFT JOIN events AS event ON event.id = citation.detail_id AND event.deleted_at IS NULL
    WHERE citation.deleted_at IS NULL
      AND ((person.id IS NOT NULL AND person.deleted_at IS NULL)
        OR (relationship.id IS NOT NULL AND relationship.deleted_at IS NULL
          AND first_person.deleted_at IS NULL AND second_person.deleted_at IS NULL))
    ORDER BY citation.rowid
  `).all().map((row) => withoutNulls<Citation>(row))
  const visible = new Set(citations.map((citation) => citation.sourceId))
  const cited = new Set((database.prepare(
    'SELECT DISTINCT source_id AS id FROM citations WHERE deleted_at IS NULL'
  ).all() as Array<{ id: string }>).map((row) => row.id))
  const sources = database.prepare(`
    SELECT id, title, author, publication, abbreviation, text, notes, call_number AS callNumber,
      (SELECT place.id FROM repositories AS place WHERE place.id = repository_id AND place.deleted_at IS NULL) AS repositoryId
    FROM sources WHERE deleted_at IS NULL ORDER BY title, rowid
  `).all().map((row) => withoutNulls<Source>(row))
    .filter((source) => visible.has(source.id) || !cited.has(source.id))
  return { sources, citations }
}

/** Verwendet nur Spalten aus Schema 5, weil auch dessen Nachtrag darauf aufbaut. */
export function insertSource(database: Database.Database, source: Source): string {
  const id = randomUUID()
  const now = new Date().toISOString()
  prepared(database, `
    INSERT INTO sources (id, title, author, publication, abbreviation, text, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, source.title, source.author ?? null, source.publication ?? null, source.abbreviation ?? null,
    source.text ?? null, source.notes ?? null, now, now
  )
  return id
}

/** Verwendet nur Spalten aus Schema 5, weil auch dessen Nachtrag darauf aufbaut. */
function insertCitation(database: Database.Database, citation: Omit<Citation, 'id'>): string {
  const id = randomUUID()
  const now = new Date().toISOString()
  prepared(database, `
    INSERT INTO citations
    (id, source_id, person_id, relationship_id, fact, page, date, text, quality, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, citation.sourceId, citation.personId ?? null, citation.relationshipId ?? null, citation.fact,
    citation.page ?? null, citation.date ?? null, citation.text ?? null, citation.quality ?? null,
    citation.notes ?? null, now, now
  )
  // Der Nachtrag für Schema 5 liefert diese Angabe nie, denn die Spalte gibt es dort noch nicht.
  if (citation.detailId) {
    prepared(database, 'UPDATE citations SET detail_id = ? WHERE id = ?').run(citation.detailId, id)
  }
  return id
}

/** Kennungen neuer Belege nach ihrem Besitzer und ihrer Zeile in der Datei. */
export type StoredCitations = Map<string, string>
export const citationLineKey = (ownerId: string, line: number): string => JSON.stringify([ownerId, line])

/** Speichert die Belege einer Datei; ohne Zuordnung zu Person oder Partnerschaft entfallen sie. */
export function storeCitations(
  database: Database.Database,
  citations: ParsedSources['citations'],
  sourceIdOf: (fileId: string) => string,
  owners: CitationOwners
): StoredCitations {
  return new Map(resolveCitationLines(citations, sourceIdOf, owners).flatMap(({ citation, lines }) => {
    const id = insertCitation(database, citation)
    return lines.map((line) => [citationLineKey((citation.personId ?? citation.relationshipId)!, line), id] as const)
  }))
}

/**
 * Übernimmt die Quellen einer Datei. Schon vorhandene werden wiederverwendet, auch wenn sie seit
 * ihrem Import in der App geändert wurden. Gelöschte Quellen kehren nur zurück, wenn ein neuer
 * Beleg sie braucht.
 */
export function importSources(
  database: Database.Database, { sources, citations }: ParsedSources, owners: CitationOwners
): StoredCitations {
  const rows = database.prepare(`
    SELECT id, title, author, publication, import_key AS importKey, deleted_at AS deletedAt FROM sources
  `).all() as Array<Source & { importKey: string | null; deletedAt: string | null }>
  const active = rows.filter((row) => !row.deletedAt)
  const known = new Map([
    ...active.map((row) => [sourceKey(row), row.id] as const),
    ...active.flatMap((row) => row.importKey ? [[row.importKey, row.id] as const] : [])
  ])
  const deleted = new Set(rows.flatMap((row) => row.deletedAt ? [row.importKey ?? sourceKey(row)] : []))
  const setImportKey = database.prepare(
    'UPDATE sources SET import_key = ? WHERE id = ? AND import_key IS NULL'
  )
  const byFileId = new Map(sources.map((source) => [source.id, source]))
  const sourceIds = new Map<string, string>()
  const sourceIdOf = (fileId: string): string => {
    let id = sourceIds.get(fileId)
    if (!id) {
      const source = byFileId.get(fileId)!
      const key = sourceKey(source)
      id = known.get(key) ?? insertSource(database, source)
      setImportKey.run(key, id)
      sourceIds.set(fileId, id)
    }
    return id
  }
  for (const source of sources) {
    const key = sourceKey(source)
    if (known.has(key) || !deleted.has(key)) sourceIdOf(source.id)
  }
  return storeCitations(database, citations, sourceIdOf, owners)
}

/** Fehlende Angaben bleiben unverändert, leerer Text entfernt sie. */
function saveArchive(database: Database.Database, id: string, { repositoryId, callNumber }: Partial<Source>): void {
  if (repositoryId?.trim() && !prepared(database, 'SELECT 1 FROM repositories WHERE id = ? AND deleted_at IS NULL').get(repositoryId.trim())) {
    throw new Error('Das Archiv wurde nicht gefunden.')
  }
  for (const [column, value] of [['repository_id', repositoryId], ['call_number', callNumber]] as const) {
    if (value !== undefined) prepared(database, `UPDATE sources SET ${column} = ? WHERE id = ?`).run(value.trim() || null, id)
  }
}

/** Legt eine Quelle ohne Kennung neu an, sonst wird die vorhandene geändert. */
export function saveSource(database: Database.Database, input: Source): Source {
  return database.transaction(() => {
    const source = storeSource(database, normalizeSource(input))
    saveArchive(database, source.id, input)
    return source
  })()
}

function storeSource(database: Database.Database, source: Source): Source {
  if (!source.id) return { ...source, id: insertSource(database, source) }
  const result = database.prepare(`
    UPDATE sources SET title = ?, author = ?, publication = ?, abbreviation = ?, text = ?, notes = ?, updated_at = ?
    WHERE id = ? AND deleted_at IS NULL
  `).run(
    source.title, source.author ?? null, source.publication ?? null, source.abbreviation ?? null,
    source.text ?? null, source.notes ?? null, new Date().toISOString(), source.id
  )
  if (result.changes !== 1) throw new Error('Quelle wurde nicht gefunden.')
  return source
}

/** Entfernt eine Quelle zusammen mit ihren Belegen. */
export function deleteSource(database: Database.Database, sourceId: string): void {
  const now = new Date().toISOString()
  database.transaction(() => {
    const result = database.prepare(
      'UPDATE sources SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
    ).run(now, now, sourceId)
    if (result.changes !== 1) throw new Error('Quelle wurde nicht gefunden.')
    database.prepare(
      'UPDATE citations SET deleted_at = ?, updated_at = ? WHERE source_id = ? AND deleted_at IS NULL'
    ).run(now, now, sourceId)
  })()
}

/** Legt einen Beleg ohne Kennung neu an, sonst wird er geändert; sein Bezug bleibt dabei fest. */
export function saveCitation(database: Database.Database, input: Citation): Citation {
  const citation = normalizeCitation(input)
  const exists = (sql: string, ...values: unknown[]): boolean => database.prepare(sql).get(...values) !== undefined
  if (!exists('SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL', citation.sourceId)) {
    throw new Error('Quelle wurde nicht gefunden.')
  }
  const detailTable = citation.fact === 'event' ? 'events' : 'person_names'
  if (citation.detailId && !exists(
    `SELECT 1 FROM ${detailTable} WHERE id = ? AND deleted_at IS NULL
      AND ${citation.personId ? 'person_id' : 'relationship_id'} = ?`,
    citation.detailId, citation.personId ?? citation.relationshipId
  )) throw new Error('Das belegte Ereignis oder der belegte Name wurde nicht gefunden.')
  if (citation.id) {
    const result = database.prepare(`
      UPDATE citations
      SET source_id = ?, fact = ?, detail_id = ?, page = ?, date = ?, text = ?, quality = ?, notes = ?, updated_at = ?
      WHERE id = ? AND person_id IS ? AND relationship_id IS ? AND deleted_at IS NULL
    `).run(
      citation.sourceId, citation.fact, citation.detailId ?? null, citation.page ?? null, citation.date ?? null,
      citation.text ?? null, citation.quality ?? null, citation.notes ?? null, new Date().toISOString(),
      citation.id, citation.personId ?? null, citation.relationshipId ?? null
    )
    if (result.changes !== 1) throw new Error('Beleg wurde nicht gefunden.')
    return citation
  }
  const ownerExists = citation.personId
    ? exists('SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL', citation.personId)
    : exists(`
        SELECT 1 FROM relationships
        WHERE id = ? AND relationship_type = 'partner' AND deleted_at IS NULL
      `, citation.relationshipId)
  if (!ownerExists) throw new Error('Die belegte Person oder Partnerschaft wurde nicht gefunden.')
  return { ...citation, id: insertCitation(database, citation) }
}

export function deleteCitation(database: Database.Database, citationId: string): void {
  const now = new Date().toISOString()
  const result = database.prepare(
    'UPDATE citations SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
  ).run(now, now, citationId)
  if (result.changes !== 1) throw new Error('Beleg wurde nicht gefunden.')
}
