import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { ParsedMedia } from '../shared/gedcom-media'
import { mediaKey, normalizeMedia } from '../shared/media'
import type { LinkInput, Media, MediaLink, MediaRecords, MediaRegion } from '../shared/types'
import { readMetadata, saveMetadata } from './metadata'
import { withoutNulls } from './rows'
import type { CitationOwners } from '../shared/gedcom-sources'
import { importedDetailId } from '../shared/details'
import { prepared } from './prepared'
import { assertEventOf } from './research-db'
import { citationLineKey, type StoredCitations } from './source-db'

/**
 * Medien, die ausschließlich gelöschten Einträgen zugeordnet sind, bleiben verborgen. Fehlt das Ereignis oder der Beleg,
 * gilt das Medium für die Person oder Partnerschaft insgesamt.
 */
export function listMedia(database: Database.Database): MediaRecords {
  const links = database.prepare(`
    SELECT link.id, link.media_id AS mediaId, link.person_id AS personId, link.relationship_id AS relationshipId,
           link.source_id AS sourceId, citation.id AS citationId, event.id AS detailId,
           CASE WHEN link.detail_id IS NOT NULL AND event.id IS NULL THEN NULL ELSE link.fact END AS fact,
           region_x AS x, region_y AS y, region_width AS width, region_height AS height
    FROM media_links AS link
    LEFT JOIN sources AS source ON source.id = link.source_id
    LEFT JOIN citations AS citation ON citation.id = link.citation_id AND citation.deleted_at IS NULL
    LEFT JOIN events AS event ON event.id = link.detail_id AND event.deleted_at IS NULL
    LEFT JOIN people AS person ON person.id = link.person_id
    LEFT JOIN relationships AS relationship ON relationship.id = link.relationship_id
    LEFT JOIN people AS first_person ON first_person.id = relationship.from_person_id
    LEFT JOIN people AS second_person ON second_person.id = relationship.to_person_id
    WHERE link.deleted_at IS NULL
      AND ((person.id IS NOT NULL AND person.deleted_at IS NULL)
        OR (relationship.id IS NOT NULL AND relationship.deleted_at IS NULL
          AND first_person.deleted_at IS NULL AND second_person.deleted_at IS NULL)
        OR (source.id IS NOT NULL AND source.deleted_at IS NULL))
    ORDER BY link.rowid
  `).all().map((row): MediaLink => {
    const { x, y, width, height, ...link } = withoutNulls<MediaLink & Partial<MediaRegion>>(row)
    return x === undefined ? link : { ...link, region: { x, y: y!, width: width!, height: height! } }
  })
  const visible = new Set(links.map((link) => link.mediaId))
  const linked = new Set((database.prepare(
    'SELECT DISTINCT media_id AS id FROM media_links WHERE deleted_at IS NULL'
  ).all() as Array<{ id: string }>).map((row) => row.id))
  const media = database.prepare(`
    SELECT id, title, file, format, notes FROM media WHERE deleted_at IS NULL ORDER BY title, rowid
  `).all().map((row) => withoutNulls<Media>(row))
    .filter((entry) => visible.has(entry.id) || !linked.has(entry.id))
  const folder = readMediaFolder(database)
  return { media, links, ...(folder ? { folder } : {}) }
}

/** Auch Medien gelöschter Personen, denn die lassen sich zurückholen. */
export const listStoredMedia = (database: Database.Database): Array<Pick<Media, 'id' | 'title' | 'file'>> =>
  database.prepare('SELECT id, title, file FROM media WHERE deleted_at IS NULL ORDER BY title, rowid')
    .all() as Array<Pick<Media, 'id' | 'title' | 'file'>>

export function findMedia(database: Database.Database, mediaId: string): Media {
  const row = database.prepare(
    'SELECT id, title, file, format, notes FROM media WHERE id = ? AND deleted_at IS NULL'
  ).get(mediaId)
  if (!row) throw new Error('Medium wurde nicht gefunden.')
  return withoutNulls<Media>(row)
}

export function readMediaFolder(database: Database.Database): string | undefined {
  return readMetadata(database, 'media_folder')
}

export function saveMediaFolder(database: Database.Database, folder: string): void {
  saveMetadata(database, 'media_folder', folder)
}

/** Verwendet wie insertLink nur Spalten aus Schema 8, weil auch dessen Nachtrag darauf aufbaut. */
function insertMedia(database: Database.Database, media: Media, importKey: string | null): string {
  const id = randomUUID()
  const now = new Date().toISOString()
  prepared(database, `
    INSERT INTO media (id, title, file, format, notes, import_key, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, media.title, media.file, media.format ?? null, media.notes ?? null, importKey, now, now)
  return id
}

function insertLink(database: Database.Database, link: Omit<MediaLink, 'id'>): string {
  const id = randomUUID()
  prepared(database, `
    INSERT INTO media_links (id, media_id, person_id, relationship_id, created_at) VALUES (?, ?, ?, ?, ?)
  `).run(id, link.mediaId, link.personId ?? null, link.relationshipId ?? null, new Date().toISOString())
  // Der Nachtrag für Schema 8 liefert diese Angaben nie, denn die Spalten gibt es dort noch nicht.
  if (link.fact || link.citationId) {
    prepared(database, 'UPDATE media_links SET fact = ?, detail_id = ?, citation_id = ? WHERE id = ?')
      .run(link.fact ?? null, link.detailId ?? null, link.citationId ?? null, id)
  }
  if (link.region) {
    const { x, y, width, height } = link.region
    prepared(database, 'UPDATE media_links SET region_x = ?, region_y = ?, region_width = ?, region_height = ? WHERE id = ?')
      .run(x, y, width, height, id)
  }
  return id
}

/**
 * Übernimmt die Medien einer Datei. Schon vorhandene werden wiederverwendet, auch wenn sie seither
 * geändert wurden. Medien, die nur zu bereits vorhandenen Personen gehören, entfallen wie deren
 * übrige Angaben; gelöschte kehren nur mit einer neuen Zuordnung zurück. „citations“ sind die Belege aus derselben
 * Datei; ohne sie, wie im Nachtrag für Schema 8, stehen alle Medien nur bei Person oder Partnerschaft.
 */
export function importMedia(
  database: Database.Database, { media, links }: ParsedMedia, { personIdOf, relationshipIdOf }: CitationOwners,
  citations?: StoredCitations
): void {
  const rows = database.prepare(`
    SELECT id, title, file, import_key AS importKey, deleted_at AS deletedAt FROM media
  `).all() as Array<Media & { importKey: string | null; deletedAt: string | null }>
  const active = rows.filter((row) => !row.deletedAt)
  const known = new Map([
    ...active.map((row) => [mediaKey(row), row.id] as const),
    ...active.flatMap((row) => row.importKey ? [[row.importKey, row.id] as const] : [])
  ])
  const deleted = new Set(rows.flatMap((row) => row.deletedAt ? [row.importKey ?? mediaKey(row)] : []))
  const byFileId = new Map(media.map((entry) => [entry.id, entry]))
  const mediaIdOf = (fileId: string): string => {
    const entry = byFileId.get(fileId)!
    const key = mediaKey(entry)
    const id = known.get(key) ?? insertMedia(database, entry, key)
    known.set(key, id)
    return id
  }
  const linked = new Set(links.map((link) => link.mediaId))
  for (const entry of media) {
    if (!linked.has(entry.id) && !deleted.has(mediaKey(entry))) mediaIdOf(entry.id)
  }
  const stored = new Set<string>()
  for (const { mediaId, personId: filePersonId, partnerIds, fact, detailId, citationLine } of links) {
    const personId = filePersonId ? personIdOf(filePersonId) : undefined
    const relationshipId = partnerIds ? relationshipIdOf(...partnerIds) : undefined
    if (!personId && !relationshipId) continue
    const ownerId = (personId ?? relationshipId)!
    const target = citations && {
      fact, detailId: detailId && importedDetailId(ownerId, detailId),
      citationId: citationLine === undefined ? undefined : citations.get(citationLineKey(ownerId, citationLine))
    }
    const link = { mediaId: mediaIdOf(mediaId), personId, relationshipId, ...target }
    const key = JSON.stringify(link)
    if (stored.has(key)) continue
    stored.add(key)
    insertLink(database, link)
  }
}

/** Legt ein Medium ohne Kennung neu an, sonst wird das vorhandene geändert. */
export function saveMedia(database: Database.Database, input: Media): Media {
  const existing = input.id ? findMedia(database, input.id) : undefined
  // Der Typ gehört zur Datei; bei einer anderen Datei gilt deren Endung.
  const media = normalizeMedia({ ...input, format: existing?.file === input.file.trim() ? existing.format : undefined })
  if (!existing) return { ...media, id: insertMedia(database, media, null) }
  database.prepare('UPDATE media SET title = ?, file = ?, format = ?, notes = ?, updated_at = ? WHERE id = ?')
    .run(media.title, media.file, media.format ?? null, media.notes ?? null, new Date().toISOString(), media.id)
  return media
}

/** Entfernt ein Medium mit seinen Zuordnungen; die Datei selbst bleibt unberührt. */
export function deleteMedia(database: Database.Database, mediaId: string): void {
  const now = new Date().toISOString()
  database.transaction(() => {
    const result = database.prepare(
      'UPDATE media SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
    ).run(now, now, mediaId)
    if (result.changes !== 1) throw new Error('Medium wurde nicht gefunden.')
    for (const table of ['media_links', 'portraits']) {
      database.prepare(`UPDATE ${table} SET deleted_at = ? WHERE media_id = ? AND deleted_at IS NULL`).run(now, mediaId)
    }
  })()
}

function normalizeRegion(region: MediaRegion): MediaRegion {
  const [x, y, width, height] = [region.x, region.y, region.width, region.height]
    .map((value) => typeof value === 'number' ? Number(value.toFixed(6)) : Number.NaN)
  if (![x, y, width, height].every((value) => value >= 0 && value <= 1) || width === 0 || height === 0) {
    throw new Error('Der Ausschnitt ist ungültig.')
  }
  return { x, y, width, height }
}

/**
 * Ordnet ein Medium einer Person, einer Partnerschaft oder einer Quelle zu, auf Wunsch genau einem Ereignis oder Beleg.
 * Gibt es die Zuordnung schon, ändert „region“ nur deren Ausschnitt; „null“ entfernt ihn.
 */
export function linkMedia(database: Database.Database, input: LinkInput): MediaLink {
  const { mediaId, personId, relationshipId, sourceId, fact, detailId, citationId } = input
  findMedia(database, mediaId)
  if ([personId, relationshipId, sourceId].filter(Boolean).length !== 1) {
    throw new Error('Ein Medium gehört zu genau einer Person, Partnerschaft oder Quelle.')
  }
  const exists = (sql: string, ...values: unknown[]): boolean => database.prepare(sql).get(...values) !== undefined
  if (personId && !exists('SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL', personId)
    || relationshipId && !exists(`
        SELECT 1 FROM relationships WHERE id = ? AND relationship_type = 'partner' AND deleted_at IS NULL
      `, relationshipId)) throw new Error('Die Person oder Partnerschaft wurde nicht gefunden.')
  if (sourceId && (!exists('SELECT 1 FROM sources WHERE id = ? AND deleted_at IS NULL', sourceId) || fact || detailId || citationId)) {
    throw new Error('Die Quelle wurde nicht gefunden.')
  }
  if (fact && citationId) throw new Error('Ein Medium gehört zu einem Ereignis oder zu einem Beleg, nicht zu beiden.')
  if (fact || detailId) assertEventOf(database, { personId, relationshipId, fact: fact!, detailId })
  if (citationId && !exists(
    'SELECT 1 FROM citations WHERE id = ? AND person_id IS ? AND relationship_id IS ? AND deleted_at IS NULL',
    citationId, personId ?? null, relationshipId ?? null)) throw new Error('Der Beleg wurde nicht gefunden.')
  const target = [personId, relationshipId, sourceId, fact, detailId, citationId].map((value) => value ?? null)
  const existing = database.prepare(`
    SELECT id FROM media_links WHERE media_id = ? AND person_id IS ? AND relationship_id IS ? AND source_id IS ?
      AND fact IS ? AND detail_id IS ? AND citation_id IS ? AND deleted_at IS NULL
  `).pluck().get(mediaId, ...target) as string | undefined
  const { region: wanted, ...plain } = input
  const region = wanted ? normalizeRegion(wanted) : undefined
  const link = { ...plain, ...region ? { region } : {} }
  if (existing) {
    if (wanted === undefined) throw new Error('Dieses Medium ist hier bereits zugeordnet.')
    database.prepare('UPDATE media_links SET region_x = ?, region_y = ?, region_width = ?, region_height = ? WHERE id = ?')
      .run(region?.x ?? null, region?.y ?? null, region?.width ?? null, region?.height ?? null, existing)
    return { ...link, id: existing }
  }
  if (!sourceId) return { ...link, id: insertLink(database, link) }
  const id = randomUUID()
  prepared(database, 'INSERT INTO media_links (id, media_id, source_id, created_at) VALUES (?, ?, ?, ?)')
    .run(id, mediaId, sourceId, new Date().toISOString())
  return { ...link, id }
}

export function unlinkMedia(database: Database.Database, linkId: string): void {
  const result = database.prepare('UPDATE media_links SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL')
    .run(new Date().toISOString(), linkId)
  if (result.changes !== 1) throw new Error('Die Zuordnung wurde nicht gefunden.')
}
