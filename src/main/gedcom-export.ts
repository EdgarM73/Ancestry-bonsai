import type Database from 'better-sqlite3'
import { inspectGedcom, inspectReferences } from '../shared/gedcom'
import { buildGedcom, findDanglingPointers } from '../shared/gedcom-export'
import type { GedcomExportResult } from '../shared/gedcom-export'
import type { PreservedOriginals } from '../shared/gedcom-preserve'
import { collectResearch, repositoryKey } from '../shared/gedcom-research'
import { mediaKey } from '../shared/media'
import { sourceKey } from '../shared/source'
import type { GedcomExportCheck, GedcomExportOptions, Media, Repository, ResearchRecords, Source } from '../shared/types'
import { researchFiles } from './backfill-research'
import { earlierImports } from './gedcom-dedup'
import { listPeople, listRelationships } from './people-db'
import { listMedia } from './media-db'
import { listCopyOrigins } from './merged-records'
import { listParticipants, listPlaceDetails, listRepositories, listTasks } from './research-db'
import { importedParticipantId } from './research-ids'
import { listSourceRecords } from './source-db'

export function assertExportOptions({ version, privatePeople, branch }: GedcomExportOptions): void {
  if (!['7.0', '5.5.1'].includes(version) || !['exclude', 'replace', 'include'].includes(privatePeople)
    || (branch && (typeof branch.personId !== 'string' || !['ancestors', 'descendants'].includes(branch.direction)))) {
    throw new Error('Die Exporteinstellungen sind ungültig.')
  }
}

/** Dieselbe Entscheidung wie beim Import und beim Nachtrag, damit nichts doppelt oder gar nicht in der Datei steht. */
function readResearchOriginals(database: Database.Database): Pick<PreservedOriginals, 'research' | 'participantLines'> {
  const research = collectResearch(researchFiles(database))
  const partnerships = new Map<string, string[]>()
  for (const { id, first, second } of database.prepare(`
    SELECT id, min(from_person_id, to_person_id) AS first, max(from_person_id, to_person_id) AS second
    FROM relationships WHERE relationship_type = 'partner'
  `).all() as Array<{ id: string; first: string; second: string }>) {
    const key = JSON.stringify([first, second])
    partnerships.set(key, [...partnerships.get(key) ?? [], id])
  }
  return {
    research, participantLines: new Map(research.flatMap(({ importId, participants }) =>
      participants.flatMap(({ line, personId, partnerIds }) =>
        (personId ? [personId] : partnerships.get(JSON.stringify([...partnerIds!].sort())) ?? [])
          .map((ownerId) => [importedParticipantId(importId, ownerId, line), { importId, line }] as const))))
  }
}

const readResearch = (database: Database.Database): ResearchRecords => ({
  participants: listParticipants(database), repositories: listRepositories(database), places: listPlaceDetails(database),
  tasks: listTasks(database), portraits: database.prepare(`
    SELECT person_id AS personId FROM portraits JOIN media ON media.id = portraits.media_id
    WHERE portraits.deleted_at IS NULL AND media.deleted_at IS NULL
  `).all() as ResearchRecords['portraits']
})

function readOriginals(database: Database.Database): PreservedOriginals {
  // Der Name beim Import hat Vorrang, denn unter ihm steht der Eintrag in der Originaldatei.
  const byKey = <T extends { id: string; importKey: string | null }>(rows: T[], key: (row: T) => string) =>
    new Map([
      ...rows.map((row) => [key(row), row.id] as const),
      ...rows.flatMap((row) => row.importKey ? [[row.importKey, row.id] as const] : [])
    ])
  return {
    ...readResearchOriginals(database),
    repositoryIds: byKey(database.prepare(`
      SELECT id, name, address, import_key AS importKey FROM repositories ORDER BY deleted_at IS NULL
    `).all() as Array<Repository & { importKey: string | null }>, repositoryKey),
    files: [...earlierImports(database)].reverse(),
    copiedFrom: listCopyOrigins(database),
    formerPartners: database.prepare(`
      SELECT id, from_person_id AS fromPersonId, to_person_id AS toPersonId FROM relationships
      WHERE relationship_type = 'partner' AND deleted_at IS NULL AND EXISTS (
        SELECT 1 FROM people WHERE people.id IN (from_person_id, to_person_id)
          AND merged_into IS NOT NULL AND people.deleted_at IS NOT NULL
      )
    `).all() as PreservedOriginals['formerPartners'],
    sourceIds: byKey(database.prepare(`
      SELECT id, title, author, publication, import_key AS importKey FROM sources WHERE deleted_at IS NULL
    `).all() as Array<Source & { importKey: string | null }>, sourceKey),
    mediaIds: byKey(database.prepare(`
      SELECT id, title, file, import_key AS importKey FROM media WHERE deleted_at IS NULL
    `).all() as Array<Media & { importKey: string | null }>, mediaKey)
  }
}

function build(database: Database.Database, options: GedcomExportOptions): GedcomExportResult {
  const people = listPeople(database)
  if (options.branch && !people.some((person) => person.id === options.branch!.personId)) {
    throw new Error('Die Person, deren Zweig exportiert werden soll, wurde nicht gefunden.')
  }
  const result = buildGedcom(
    people, listRelationships(database), options, listSourceRecords(database), listMedia(database),
    readOriginals(database), readResearch(database)
  )
  if (result.people === 0) throw new Error('Mit diesen Einstellungen bleibt keine Person zum Exportieren übrig.')
  const summary = inspectGedcom(result.text)
  if (summary.people !== result.people || summary.families !== result.families
    || inspectReferences(result.text).length > 0 || findDanglingPointers(result.text).length > 0) {
    throw new Error('Die erzeugte GEDCOM-Datei ist fehlerhaft. Es wurde nichts gespeichert.')
  }
  return result
}

/** Zeigt vorab, was die Datei enthalten würde und was sich nicht übertragen lässt. */
export function checkGedcomExport(database: Database.Database, options: GedcomExportOptions): GedcomExportCheck {
  const { text: _text, ...check } = build(database, options)
  return check
}

/** Der vollständige Inhalt der Datei; liefert ihn nur, wenn nichts verloren geht oder das bestätigt ist. */
export function createGedcomExport(
  database: Database.Database, options: GedcomExportOptions, acceptLosses = false
): GedcomExportResult {
  const result = build(database, options)
  if (result.losses.length > 0 && !acceptLosses) {
    throw new Error('Einige Angaben lassen sich nicht übertragen. Bitte den Export ausdrücklich bestätigen.')
  }
  return result
}
