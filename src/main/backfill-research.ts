import type Database from 'better-sqlite3'
import { importedDetailId } from '../shared/details'
import { collectResearch, repositoryKey, type Coordinates, type FileEvent, type FileResearch, type ResearchFile } from '../shared/gedcom-research'
import { mediaKey } from '../shared/media'
import { similarPlaces } from '../shared/places'
import { sourceKey } from '../shared/source'
import type { EventFact, Media, Repository, Source } from '../shared/types'
import { copyMergedParticipants } from './merged-records'
import { readBytes } from './rows'
import { importedParticipantId, importedRepositoryId, importedSourceLinkId, placeId } from './research-ids'

/** Ab diesem Schema enthält ein Bestand Beteiligte, Archive und Koordinaten. */
export const researchSchema = 12

/** Alle früheren Importe, die älteste Datei zuerst, mit den damals vergebenen Kennungen der Personen. */
export function* researchFiles(database: Database.Database): Generator<ResearchFile> {
  const mappings = database.prepare(
    'SELECT source_id AS sourceId, person_id AS personId FROM gedcom_person_mappings WHERE import_id = ?')
  const content = database.prepare('SELECT original_content FROM gedcom_import_sources WHERE id = ?').pluck()
  const ids = database.prepare('SELECT id FROM gedcom_import_sources ORDER BY imported_at, rowid').pluck().all() as string[]
  for (const importId of ids) {
    yield {
      importId, text: readBytes(content.get(importId) as Buffer).toString('utf8'),
      mapping: mappings.all(importId) as ResearchFile['mapping']
    }
  }
}

/** Findet Einträge auch unter dem Namen, den sie beim Import trugen; nicht gelöschte haben Vorrang. */
function idsByKey<T extends { id: string }>(
  database: Database.Database, sql: string, key: (row: T) => string
): Map<string, { id: string; isDeleted: boolean }> {
  const rows = database.prepare(sql).all() as Array<T & { importKey: string | null; deletedAt: string | null }>
  const found = new Map<string, { id: string; isDeleted: boolean }>()
  for (const isDeleted of [true, false]) {
    const own = rows.filter((row) => (row.deletedAt !== null) === isDeleted)
    for (const row of own) found.set(key(row), { id: row.id, isDeleted })
    for (const row of own) if (row.importKey) found.set(row.importKey, { id: row.id, isDeleted })
  }
  return found
}

/** Die Person oder die Partnerschaften des Paars, zu denen ein Ereignis gehört; gelöschte zuletzt. */
function ownersOf(database: Database.Database): (event: FileEvent) => string[] {
  const partnerships = database.prepare(`
    SELECT id FROM relationships WHERE relationship_type = 'partner'
      AND ((from_person_id = @first AND to_person_id = @second) OR (from_person_id = @second AND to_person_id = @first))
    ORDER BY deleted_at IS NOT NULL, rowid
  `).pluck()
  return ({ personId, partnerIds }) => personId ? [personId]
    : partnerships.all({ first: partnerIds![0], second: partnerIds![1] }) as string[]
}

function addParticipants(database: Database.Database, { importId, participants }: FileResearch, importedAt: string): void {
  const findOwners = ownersOf(database)
  const findEvent = database.prepare('SELECT 1 FROM events WHERE id = ?')
  const findPerson = database.prepare('SELECT 1 FROM people WHERE id = ?')
  const insert = database.prepare(`
    INSERT OR IGNORE INTO participants
    (id, person_id, relationship_id, fact, detail_id, participant_id, name, role, role_text, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  for (const entry of participants) {
    const { personId, participantId, eventId } = entry
    const owners = findOwners(entry)
    const detailOf = (ownerId: string): string | null => eventId ? importedDetailId(ownerId, eventId) : null
    // Eine Partnerschaft kann gelöscht und neu eingetragen sein; ihre Ereignisse stehen dann bei der alten.
    const owner = eventId ? owners.find((id) => findEvent.get(detailOf(id))) : owners[0]
    if (!owner || (personId && !findPerson.get(personId)) || (participantId && !findPerson.get(participantId))) continue
    insert.run(
      importedParticipantId(importId, owner, entry.line), personId ?? null, personId ? null : owner, entry.fact,
      detailOf(owner), participantId ?? null, participantId ? null : entry.name, entry.role, entry.roleText ?? null,
      entry.notes ?? null, importedAt, importedAt
    )
  }
}

function addArchives(database: Database.Database, { archives }: FileResearch, importedAt: string): void {
  if (archives.length === 0) return
  const sources = idsByKey<Source>(database, `
    SELECT id, title, author, publication, import_key AS importKey, deleted_at AS deletedAt FROM sources
  `, sourceKey)
  const repositories = idsByKey<Repository>(database, `
    SELECT id, name, address, import_key AS importKey, deleted_at AS deletedAt FROM repositories
  `, repositoryKey)
  const insert = database.prepare(`
    INSERT INTO repositories (id, name, address, url, notes, import_key, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  const setArchive = database.prepare(`
    UPDATE sources SET repository_id = ?, call_number = ? WHERE id = ? AND repository_id IS NULL AND call_number IS NULL
  `)
  for (const { sourceKey: source, repositoryKey: key, repository, callNumber } of archives) {
    const sourceId = sources.get(source)?.id
    if (!sourceId) continue
    let id = key && repositories.get(key)?.id
    if (key && repository && !id) {
      id = importedRepositoryId(key)
      insert.run(id, repository.name, repository.address ?? null, repository.url ?? null, repository.notes ?? null, key, importedAt)
      repositories.set(key, { id, isDeleted: false })
    }
    setArchive.run(id ?? null, callNumber ?? null, sourceId)
  }
}

function addPlaces(database: Database.Database, { places }: FileResearch, importedAt: string): void {
  const insert = database.prepare('INSERT OR IGNORE INTO place_details (id, name, updated_at) VALUES (?, ?, ?)')
  const setCoordinates = database.prepare(`
    UPDATE place_details SET latitude = ?, longitude = ? WHERE id = ? AND deleted_at IS NULL AND latitude IS NULL
  `)
  for (const { name, latitude, longitude } of places) {
    insert.run(placeId(name), name, importedAt)
    setCoordinates.run(latitude, longitude, placeId(name))
  }
}

const placeColumns: Record<EventFact, string> = {
  birth: 'birth_place FROM people', death: 'death_place FROM people',
  marriage: 'marriage_place FROM relationships', divorce: 'divorce_place FROM relationships', event: 'place FROM events'
}

/**
 * Orte, die seit dem Import anders geschrieben werden, bekommen die Koordinaten ihrer Ereignisse, wenn dort noch nichts
 * steht. Nur bei ähnlicher Schreibweise und wenn alle übereinstimmen: Sonst kann ein anderer Ort gemeint sein.
 */
function addRenamedPlaces(database: Database.Database, files: Array<{ file: FileResearch; time: string }>): void {
  const findOwners = ownersOf(database)
  const findPlace = Object.fromEntries(Object.entries(placeColumns).map(([fact, column]) =>
    [fact, database.prepare(`SELECT ${column} WHERE id = ? AND deleted_at IS NULL`).pluck()]))
  const renamed = new Map<string, Coordinates & { key: string; time: string; isClear: boolean }>()
  for (const { file, time } of files) {
    for (const { name, events, ...found } of file.foundCoordinates) {
      const current = events.flatMap((event) => findOwners(event).map((owner) =>
        (findPlace[event.fact].get(event.eventId ? importedDetailId(owner, event.eventId) : owner) as string | null | undefined)?.trim()))
      for (const place of new Set(current)) {
        if (!place || place === name || similarPlaces([name, place]).size === 0) continue
        const known = renamed.get(place)
        if (!known) renamed.set(place, { ...found, time, isClear: true })
        else if (known.key !== found.key) known.isClear = false
      }
    }
  }
  const insert = database.prepare('INSERT OR IGNORE INTO place_details (id, name, latitude, longitude, updated_at) VALUES (?, ?, ?, ?, ?)')
  for (const [name, { latitude, longitude, time, isClear }] of renamed) {
    if (isClear) insert.run(placeId(name), name, latitude, longitude, time)
  }
}

function addSourceMedia(database: Database.Database, { sourceMedia }: FileResearch, importedAt: string): void {
  if (sourceMedia.length === 0) return
  const sources = idsByKey<Source>(database, `
    SELECT id, title, author, publication, import_key AS importKey, deleted_at AS deletedAt FROM sources
  `, sourceKey)
  const media = idsByKey<Media>(database, `
    SELECT id, title, file, import_key AS importKey, deleted_at AS deletedAt FROM media
  `, mediaKey)
  const insert = database.prepare(`
    INSERT OR IGNORE INTO media_links (id, media_id, source_id, created_at) VALUES (?, ?, ?, ?)
  `)
  for (const entry of sourceMedia) {
    const [source, medium] = [sources.get(entry.sourceKey), media.get(entry.mediaKey)]
    if (!source || !medium || source.isDeleted || medium.isDeleted) continue
    insert.run(importedSourceLinkId(source.id, medium.id), medium.id, source.id, importedAt)
  }
}

/**
 * Schema 12: trägt Beteiligte, Archive, Koordinaten und Medien an Quellen aus den Originaldateien ein, beim Umstellen,
 * bei jedem Import und wenn ein Gerät mit älterem Schema einen Import schickt. Ohne „importIds“ alle Importe.
 * Vorhandene Zeilen bleiben unverändert, auch gelöschte.
 */
export function backfillResearch(database: Database.Database, importIds?: string[]): void {
  if (!importIds || importIds.length > 0) {
    const importedAt = database.prepare('SELECT imported_at FROM gedcom_import_sources WHERE id = ?').pluck()
    const files = collectResearch(researchFiles(database)).filter(({ importId }) => !importIds || importIds.includes(importId))
      .map((file) => ({ file, time: importedAt.get(file.importId) as string }))
    for (const { file, time } of files) {
      addParticipants(database, file, time)
      addArchives(database, file, time)
      addPlaces(database, file, time)
      addSourceMedia(database, file, time)
    }
    addRenamedPlaces(database, files)
  }
  copyMergedParticipants(database)
}
