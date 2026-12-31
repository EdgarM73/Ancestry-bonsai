import type Database from 'better-sqlite3'
import { expect } from 'vitest'
import { syncTableNames } from '../shared/sync-fields'
import type { SyncPackage } from '../shared/sync-package'
import { listDeletedRecords } from './deleted-records'
import { openDatabase } from './database'
import { listMedia } from './media-db'
import { listDeletedPeople, listPeople, listRelationships } from './people-db'
import { listPortraits } from './portraits-db'
import { listParticipants, listPlaceDetails, listRepositories, listTasks } from './research-db'
import { listSourceRecords } from './source-db'
import { exportPackages, listConflicts, mergePackages, startSync } from './sync-db'

/** Hilfen für die Tests des Geräteabgleichs. */
export type Device = Database.Database

/** Das erste Gerät richtet den Abgleich mit seinem Bestand ein, die übrigen beginnen leer. */
export function openDevices(count: number, prepare: (database: Device) => void = () => undefined): Device[] {
  const devices = Array.from({ length: count }, () => openDatabase(':memory:'))
  prepare(devices[0])
  const tree = startSync(devices[0], undefined, 'geraet-0')
  devices.slice(1).forEach((device, index) => startSync(device, tree, `geraet-${index + 1}`))
  exchange(devices)
  return devices
}

/** Ein weiteres, noch leeres Gerät für denselben Stammbaum. */
export function openNewcomer(first: Device, name: string): Device {
  const { tree } = first.prepare('SELECT tree_id AS tree FROM sync_state').get() as { tree: string }
  const device = openDatabase(':memory:')
  startSync(device, tree, name)
  return device
}

export function allPackages(devices: Device[]): SyncPackage[] {
  // Wie über einen Ordner: Es kommt nur an, was sich als Text übertragen lässt.
  return devices.flatMap((device) => JSON.parse(JSON.stringify(exportPackages(device))) as SyncPackage[])
}

export function exchange(devices: Device[]): void {
  const packages = allPackages(devices)
  for (const device of devices) expect(mergePackages(device, packages).waiting).toBe(0)
}

/** Alles, was auf jedem Gerät gleich sein muss, einschließlich der Reihenfolge der Zeilen. */
export function snapshot(device: Device): unknown {
  const conflicts = listConflicts(device)
  return {
    conflicts,
    tables: Object.fromEntries([...syncTableNames, 'gedcom_person_mappings'].map((table) => [
      table, device.prepare(`
        SELECT * FROM ${table} ORDER BY ${table === 'gedcom_person_mappings' ? 'import_id, source_id' : 'rowid'}
      `).all()
    ])),
    people: listPeople(device), deletedPeople: listDeletedPeople(device), relationships: listRelationships(device),
    sources: listSourceRecords(device), media: listMedia(device), deletedRecords: listDeletedRecords(device),
    participants: listParticipants(device), repositories: listRepositories(device), places: listPlaceDetails(device),
    tasks: listTasks(device), portraits: listPortraits(device, listPeople(device).map(({ id }) => id))
  }
}

export function expectValid(device: Device): void {
  const rows = (sql: string): unknown[] => device.prepare(sql).all()
  expect(device.pragma('foreign_key_check')).toEqual([])
  expect(rows(`
    SELECT person.id FROM people AS person
    LEFT JOIN person_names AS name ON name.person_id = person.id AND name.is_primary = 1 AND name.deleted_at IS NULL
    WHERE person.deleted_at IS NULL GROUP BY person.id
    HAVING count(name.id) <> 1 OR max(name.given_name) <> person.first_name OR max(name.surname) <> person.last_name
  `), 'genau ein passender Hauptname').toEqual([])
  expect(rows(`
    SELECT 1 FROM relationships WHERE deleted_at IS NULL
    GROUP BY relationship_type, CASE WHEN relationship_type = 'partner'
      THEN min(from_person_id, to_person_id) || '/' || max(from_person_id, to_person_id)
      ELSE from_person_id || '/' || to_person_id END
    HAVING count(*) > 1
  `), 'keine doppelte Beziehung').toEqual([])
  expect(rows(`
    WITH RECURSIVE edges(parent, child) AS (
      SELECT from_person_id, to_person_id FROM relationships
      WHERE deleted_at IS NULL AND relationship_type <> 'partner' AND NOT EXISTS (
        SELECT 1 FROM people WHERE people.id IN (from_person_id, to_person_id)
          AND merged_into IS NOT NULL AND people.deleted_at IS NOT NULL
      )
    ), reach(start, id) AS (
      SELECT parent, child FROM edges UNION SELECT start, child FROM reach JOIN edges ON parent = id
    ) SELECT * FROM reach WHERE start = id
  `), 'kein Kreis').toEqual([])
  expect(rows(`
    SELECT id FROM relationships WHERE deleted_at IS NULL AND relationship_type <> 'partner'
      AND (married OR divorced OR notes IS NOT NULL
        OR id IN (SELECT relationship_id FROM events WHERE deleted_at IS NULL AND relationship_id IS NOT NULL)
        OR id IN (SELECT relationship_id FROM citations WHERE deleted_at IS NULL AND relationship_id IS NOT NULL)
        OR id IN (SELECT relationship_id FROM media_links WHERE deleted_at IS NULL AND relationship_id IS NOT NULL)
        OR id IN (SELECT relationship_id FROM participants WHERE deleted_at IS NULL AND relationship_id IS NOT NULL)
        OR id IN (SELECT relationship_id FROM tasks WHERE deleted_at IS NULL AND relationship_id IS NOT NULL))
  `), 'Partnerangaben nur an Partnerschaften').toEqual([])
  expect(rows(`
    SELECT 1 FROM media_links WHERE deleted_at IS NULL
    GROUP BY media_id, person_id, relationship_id, source_id, fact, detail_id, citation_id HAVING count(*) > 1
  `), 'keine doppelte Zuordnung').toEqual([])
  expect(rows('SELECT 1 FROM portraits WHERE deleted_at IS NULL GROUP BY person_id HAVING count(*) > 1'),
    'höchstens ein Porträt').toEqual([])
  expect(rows(`
    SELECT citation.id FROM citations AS citation JOIN sources AS source ON source.id = citation.source_id
    WHERE citation.deleted_at IS NULL AND source.deleted_at IS NOT NULL
    UNION ALL SELECT link.id FROM media_links AS link JOIN media ON media.id = link.media_id
    WHERE link.deleted_at IS NULL AND media.deleted_at IS NOT NULL
    UNION ALL SELECT portrait.id FROM portraits AS portrait JOIN media ON media.id = portrait.media_id
    WHERE portrait.deleted_at IS NULL AND media.deleted_at IS NOT NULL
  `), 'keine Zuordnung zu gelöschten Quellen oder Medien').toEqual([])
}
