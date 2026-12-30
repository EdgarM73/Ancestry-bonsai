import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import type { ParsedMedia } from '../shared/gedcom-media'
import { mediaKey, normalizeMedia } from '../shared/media'
import type { Media, MediaLink, MediaRecords } from '../shared/types'
import { readMetadata, saveMetadata } from './metadata'
import { withoutNulls } from './rows'
import type { CitationOwners } from '../shared/gedcom-sources'
import { prepared } from './prepared'

/** Medien, die ausschließlich gelöschten Einträgen zugeordnet sind, bleiben verborgen. */
export function listMedia(database: Database.Database): MediaRecords {
  const links = database.prepare(`
    SELECT link.id, link.media_id AS mediaId, link.person_id AS personId, link.relationship_id AS relationshipId
    FROM media_links AS link
    LEFT JOIN people AS person ON person.id = link.person_id
    LEFT JOIN relationships AS relationship ON relationship.id = link.relationship_id
    LEFT JOIN people AS first_person ON first_person.id = relationship.from_person_id
    LEFT JOIN people AS second_person ON second_person.id = relationship.to_person_id
    WHERE link.deleted_at IS NULL
      AND ((person.id IS NOT NULL AND person.deleted_at IS NULL)
        OR (relationship.id IS NOT NULL AND relationship.deleted_at IS NULL
          AND first_person.deleted_at IS NULL AND second_person.deleted_at IS NULL))
    ORDER BY link.rowid
  `).all().map((row) => withoutNulls<MediaLink>(row))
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
  return id
}

/**
 * Übernimmt die Medien einer Datei. Schon vorhandene werden wiederverwendet, auch wenn sie seither
 * geändert wurden. Medien, die nur zu bereits vorhandenen Personen gehören, entfallen wie deren
 * übrige Angaben; gelöschte kehren nur mit einer neuen Zuordnung zurück.
 */
export function importMedia(
  database: Database.Database, { media, links }: ParsedMedia, { personIdOf, relationshipIdOf }: CitationOwners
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
  for (const { mediaId, personId: filePersonId, partnerIds } of links) {
    const personId = filePersonId ? personIdOf(filePersonId) : undefined
    const relationshipId = partnerIds ? relationshipIdOf(...partnerIds) : undefined
    if (!personId && !relationshipId) continue
    const link = { mediaId: mediaIdOf(mediaId), personId, relationshipId }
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
    database.prepare('UPDATE media_links SET deleted_at = ? WHERE media_id = ? AND deleted_at IS NULL').run(now, mediaId)
  })()
}

export function linkMedia(database: Database.Database, link: Omit<MediaLink, 'id'>): MediaLink {
  findMedia(database, link.mediaId)
  if (Boolean(link.personId) === Boolean(link.relationshipId)) {
    throw new Error('Ein Medium gehört zu genau einer Person oder Partnerschaft.')
  }
  const owner = link.personId
    ? database.prepare('SELECT 1 FROM people WHERE id = ? AND deleted_at IS NULL').get(link.personId)
    : database.prepare(`
        SELECT 1 FROM relationships WHERE id = ? AND relationship_type = 'partner' AND deleted_at IS NULL
      `).get(link.relationshipId)
  if (!owner) throw new Error('Die Person oder Partnerschaft wurde nicht gefunden.')
  if (database.prepare(`
    SELECT 1 FROM media_links
    WHERE media_id = ? AND person_id IS ? AND relationship_id IS ? AND deleted_at IS NULL
  `).get(link.mediaId, link.personId ?? null, link.relationshipId ?? null)) {
    throw new Error('Dieses Medium ist hier bereits zugeordnet.')
  }
  return { ...link, id: insertLink(database, link) }
}

export function unlinkMedia(database: Database.Database, linkId: string): void {
  const result = database.prepare('UPDATE media_links SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL')
    .run(new Date().toISOString(), linkId)
  if (result.changes !== 1) throw new Error('Die Zuordnung wurde nicht gefunden.')
}
