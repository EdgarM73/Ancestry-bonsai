import type Database from 'better-sqlite3'
import { sourceKey } from '../shared/source'
import type { Source } from '../shared/types'
import { backfillResearch } from './backfill-research'
import { backfillDetails, backfillLifeEvents, backfillMedia, backfillNotes, backfillSources } from './backfill-life-events'

export interface Migration {
  version: number
  up: (database: Database.Database) => void
  /**
   * Trägt nach, was frühere Importe zu den neuen Tabellen enthalten. Läuft erst, wenn alle Umstellungen fertig sind,
   * und muss auf jedem Gerät dieselben Zeilen mit denselben Kennungen ergeben.
   */
  backfill?: (database: Database.Database) => void
}

/**
 * Aufsteigend nummeriert. Veröffentlichte Einträge nie ändern, sondern einen neuen anhängen.
 *
 * Version 1 bezeichnet Datenbanken aus der Zeit vor den Migrationen. Sie tragen alle diese
 * Nummer, obwohl ihnen je nach Alter Tabellen oder Spalten fehlen. Version 2 ergänzt deshalb
 * nur das jeweils Fehlende und legt zugleich neue Datenbanken an.
 */
export const migrations: Migration[] = [
  {
    version: 2,
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS people (
          id TEXT PRIMARY KEY,
          first_name TEXT NOT NULL,
          last_name TEXT NOT NULL,
          birth_date TEXT,
          birth_place TEXT,
          sex TEXT,
          private INTEGER NOT NULL DEFAULT 0,
          deleted_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS person_names (
          id TEXT PRIMARY KEY,
          person_id TEXT NOT NULL,
          given_name TEXT,
          surname TEXT,
          name_type TEXT NOT NULL,
          is_primary INTEGER NOT NULL DEFAULT 0,
          deleted_at TEXT,
          FOREIGN KEY(person_id) REFERENCES people(id)
        );
        CREATE TABLE IF NOT EXISTS gedcom_import_sources (
          id TEXT PRIMARY KEY,
          file_name TEXT NOT NULL,
          version TEXT NOT NULL,
          original_content BLOB NOT NULL,
          imported_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS gedcom_person_mappings (
          import_id TEXT NOT NULL,
          source_id TEXT NOT NULL,
          person_id TEXT NOT NULL,
          PRIMARY KEY (import_id, source_id),
          FOREIGN KEY (import_id) REFERENCES gedcom_import_sources(id),
          FOREIGN KEY (person_id) REFERENCES people(id)
        );
        CREATE INDEX IF NOT EXISTS idx_people_names ON people(last_name, first_name);
        CREATE INDEX IF NOT EXISTS idx_people_birth_place ON people(birth_place);
        CREATE INDEX IF NOT EXISTS idx_people_birth_date ON people(birth_date);
        CREATE TABLE IF NOT EXISTS relationships (
          id TEXT PRIMARY KEY,
          relationship_type TEXT NOT NULL,
          from_person_id TEXT NOT NULL,
          to_person_id TEXT NOT NULL,
          status TEXT NOT NULL,
          deleted_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY(from_person_id) REFERENCES people(id),
          FOREIGN KEY(to_person_id) REFERENCES people(id)
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_relationship_unique
          ON relationships(relationship_type, from_person_id, to_person_id)
          WHERE deleted_at IS NULL;
        CREATE INDEX IF NOT EXISTS idx_relationship_from ON relationships(from_person_id);
        CREATE INDEX IF NOT EXISTS idx_relationship_to ON relationships(to_person_id);
      `)
      const columns = database.prepare('PRAGMA table_info(people)').all() as Array<{ name: string }>
      if (!columns.some((column) => column.name === 'private')) {
        database.exec('ALTER TABLE people ADD COLUMN private INTEGER NOT NULL DEFAULT 0')
      }
    }
  },
  {
    // Sterbedaten, Heirat und Scheidung; ein Ereignis kann ohne Datum und Ort bekannt sein.
    version: 3,
    up: (database) => {
      database.exec(`
        ALTER TABLE people ADD COLUMN deceased INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE people ADD COLUMN death_date TEXT;
        ALTER TABLE people ADD COLUMN death_place TEXT;
        ALTER TABLE relationships ADD COLUMN married INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE relationships ADD COLUMN marriage_date TEXT;
        ALTER TABLE relationships ADD COLUMN marriage_place TEXT;
        ALTER TABLE relationships ADD COLUMN divorced INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE relationships ADD COLUMN divorce_date TEXT;
        ALTER TABLE relationships ADD COLUMN divorce_place TEXT;
      `)
      backfillLifeEvents(database)
    }
  },
  {
    version: 4,
    up: (database) => {
      database.exec(`
        ALTER TABLE people ADD COLUMN birth_description TEXT;
        ALTER TABLE people ADD COLUMN death_description TEXT;
        ALTER TABLE people ADD COLUMN notes TEXT;
        ALTER TABLE relationships ADD COLUMN marriage_description TEXT;
        ALTER TABLE relationships ADD COLUMN divorce_description TEXT;
        ALTER TABLE relationships ADD COLUMN notes TEXT;
      `)
      backfillNotes(database)
    }
  },
  {
    version: 5,
    up: (database) => {
      database.exec(`
        CREATE TABLE sources (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          author TEXT,
          publication TEXT,
          abbreviation TEXT,
          text TEXT,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE citations (
          id TEXT PRIMARY KEY,
          source_id TEXT NOT NULL REFERENCES sources(id),
          person_id TEXT REFERENCES people(id),
          relationship_id TEXT REFERENCES relationships(id),
          fact TEXT NOT NULL,
          page TEXT,
          date TEXT,
          text TEXT,
          quality INTEGER,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK ((person_id IS NULL) <> (relationship_id IS NULL))
        );
        CREATE INDEX idx_citations_source ON citations(source_id);
        CREATE INDEX idx_citations_person ON citations(person_id);
        CREATE INDEX idx_citations_relationship ON citations(relationship_id);
      `)
      backfillSources(database)
    }
  },
  {
    // import_key hält fest, wie eine Quelle beim Import hieß; bis hier waren Quellen unveränderlich.
    version: 6,
    up: (database) => {
      database.exec(`
        ALTER TABLE sources ADD COLUMN import_key TEXT;
        ALTER TABLE sources ADD COLUMN deleted_at TEXT;
        ALTER TABLE citations ADD COLUMN deleted_at TEXT;
      `)
      const setImportKey = database.prepare('UPDATE sources SET import_key = ? WHERE id = ?')
      const sources = database.prepare('SELECT id, title, author, publication FROM sources').all() as Source[]
      for (const source of sources) setImportKey.run(sourceKey(source), source.id)
    }
  },
  {
    version: 7,
    up: (database) => {
      database.exec(`
        CREATE TABLE events (
          id TEXT PRIMARY KEY,
          person_id TEXT REFERENCES people(id),
          relationship_id TEXT REFERENCES relationships(id),
          type TEXT NOT NULL,
          value TEXT,
          date TEXT,
          place TEXT,
          description TEXT,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK ((person_id IS NULL) <> (relationship_id IS NULL))
        );
        CREATE INDEX idx_events_person ON events(person_id);
        CREATE INDEX idx_events_relationship ON events(relationship_id);
        ALTER TABLE person_names ADD COLUMN nickname TEXT;
        CREATE INDEX idx_person_names_person ON person_names(person_id);
        ALTER TABLE citations ADD COLUMN detail_id TEXT;
      `)
      backfillDetails(database)
    }
  },
  {
    version: 8,
    up: (database) => {
      database.exec(`
        CREATE TABLE media (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          file TEXT NOT NULL,
          format TEXT,
          notes TEXT,
          import_key TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT
        );
        CREATE TABLE media_links (
          id TEXT PRIMARY KEY,
          media_id TEXT NOT NULL REFERENCES media(id),
          person_id TEXT REFERENCES people(id),
          relationship_id TEXT REFERENCES relationships(id),
          created_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK ((person_id IS NULL) <> (relationship_id IS NULL))
        );
        CREATE INDEX idx_media_links_media ON media_links(media_id);
        CREATE INDEX idx_media_links_person ON media_links(person_id);
        CREATE INDEX idx_media_links_relationship ON media_links(relationship_id);
        ALTER TABLE person_names ADD COLUMN call_name TEXT;
      `)
      backfillMedia(database)
    }
  },
  {
    // Genauigkeit der Ortsangaben; frühere Importe können sie nicht enthalten.
    version: 9,
    up: (database) => {
      database.exec(`
        ALTER TABLE people ADD COLUMN birth_place_accuracy TEXT;
        ALTER TABLE people ADD COLUMN death_place_accuracy TEXT;
        ALTER TABLE relationships ADD COLUMN marriage_place_accuracy TEXT;
        ALTER TABLE relationships ADD COLUMN divorce_place_accuracy TEXT;
        ALTER TABLE events ADD COLUMN place_accuracy TEXT;
      `)
    }
  },
  {
    // Grundlage des Geräteabgleichs; die Tabellen bleiben leer, solange er nicht eingerichtet ist.
    version: 10,
    up: (database) => {
      database.exec(`
        CREATE TABLE sync_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          tree_id TEXT NOT NULL,
          device_id TEXT NOT NULL
        );
        CREATE TABLE sync_packages (
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          clock INTEGER NOT NULL,
          known TEXT NOT NULL,
          digest TEXT NOT NULL,
          content TEXT,
          PRIMARY KEY (device_id, seq)
        );
        CREATE TABLE sync_versions (
          table_name TEXT NOT NULL,
          record_id TEXT NOT NULL,
          field_group TEXT NOT NULL,
          device_id TEXT NOT NULL,
          seq INTEGER NOT NULL,
          position INTEGER NOT NULL,
          value TEXT NOT NULL,
          changed_at TEXT,
          PRIMARY KEY (table_name, record_id, field_group, device_id, seq)
        ) WITHOUT ROWID;
      `)
    }
  },
  {
    // Zusammengeführte Personen: wohin, und was beim Rückgängigmachen zu ändern ist.
    version: 11,
    up: (database) => {
      database.exec(`
        ALTER TABLE people ADD COLUMN merged_into TEXT;
        ALTER TABLE people ADD COLUMN merged_undo TEXT;
      `)
    }
  },
  {
    // Aufgaben, Beteiligte, Archive, Medien an Belegen, Ortsangaben und Porträts.
    version: 12,
    up: (database) => {
      const region = (columns: string[]): string => `(
            (${columns.map((column) => `${column} IS NULL`).join(' AND ')})
            OR (${columns.map((column) => `${column} IS NOT NULL`).join(' AND ')}
              AND region_x BETWEEN 0 AND 1 AND region_y BETWEEN 0 AND 1
              AND ${columns.slice(2).map((column) => `${column} > 0 AND ${column} <= 1`).join(' AND ')})
          )`
      database.exec(`
        CREATE TABLE participants (
          id TEXT PRIMARY KEY,
          person_id TEXT REFERENCES people(id),
          relationship_id TEXT REFERENCES relationships(id),
          fact TEXT NOT NULL CHECK (fact IN ('birth', 'death', 'marriage', 'divorce', 'event')),
          detail_id TEXT,
          participant_id TEXT REFERENCES people(id),
          name TEXT,
          role TEXT NOT NULL,
          role_text TEXT,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK ((person_id IS NULL) <> (relationship_id IS NULL)),
          CHECK ((participant_id IS NULL) <> (name IS NULL)),
          CHECK ((fact = 'event') = (detail_id IS NOT NULL))
        );
        CREATE INDEX idx_participants_person ON participants(person_id);
        CREATE INDEX idx_participants_relationship ON participants(relationship_id);
        CREATE INDEX idx_participants_detail ON participants(detail_id);
        CREATE INDEX idx_participants_participant ON participants(participant_id);

        CREATE TABLE repositories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          address TEXT,
          url TEXT,
          notes TEXT,
          import_key TEXT,
          updated_at TEXT NOT NULL,
          deleted_at TEXT
        );
        ALTER TABLE sources ADD COLUMN repository_id TEXT REFERENCES repositories(id);
        ALTER TABLE sources ADD COLUMN call_number TEXT;
        CREATE INDEX idx_sources_repository ON sources(repository_id);

        CREATE TABLE media_links_new (
          id TEXT PRIMARY KEY,
          media_id TEXT NOT NULL REFERENCES media(id),
          person_id TEXT REFERENCES people(id),
          relationship_id TEXT REFERENCES relationships(id),
          source_id TEXT REFERENCES sources(id),
          fact TEXT CHECK (fact IN ('birth', 'death', 'marriage', 'divorce', 'event')),
          detail_id TEXT,
          citation_id TEXT REFERENCES citations(id),
          region_x REAL,
          region_y REAL,
          region_width REAL,
          region_height REAL,
          created_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK ((person_id IS NOT NULL) + (relationship_id IS NOT NULL) + (source_id IS NOT NULL) = 1),
          CHECK ((fact IS 'event') = (detail_id IS NOT NULL)),
          CHECK ${region(['region_x', 'region_y', 'region_width', 'region_height'])}
        );
        INSERT INTO media_links_new (rowid, id, media_id, person_id, relationship_id, created_at, deleted_at)
          SELECT rowid, id, media_id, person_id, relationship_id, created_at, deleted_at FROM media_links ORDER BY rowid;
        DROP TABLE media_links;
        ALTER TABLE media_links_new RENAME TO media_links;
        CREATE INDEX idx_media_links_media ON media_links(media_id);
        CREATE INDEX idx_media_links_person ON media_links(person_id);
        CREATE INDEX idx_media_links_relationship ON media_links(relationship_id);
        CREATE INDEX idx_media_links_source ON media_links(source_id);

        CREATE TABLE portraits (
          id TEXT PRIMARY KEY,
          person_id TEXT NOT NULL REFERENCES people(id),
          media_id TEXT NOT NULL REFERENCES media(id),
          region_x REAL NOT NULL,
          region_y REAL NOT NULL,
          region_size REAL NOT NULL,
          sha256 TEXT NOT NULL,
          image BLOB NOT NULL,
          created_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK ${region(['region_x', 'region_y', 'region_size'])}
        );
        CREATE INDEX idx_portraits_person ON portraits(person_id);
        CREATE INDEX idx_portraits_media ON portraits(media_id);

        CREATE TABLE place_details (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          other_names TEXT,
          parent TEXT,
          latitude REAL,
          longitude REAL,
          notes TEXT,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK ((latitude IS NULL) = (longitude IS NULL)),
          CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
        );
        CREATE INDEX idx_place_details_name ON place_details(name);

        CREATE TABLE tasks (
          id TEXT PRIMARY KEY,
          person_id TEXT REFERENCES people(id),
          relationship_id TEXT REFERENCES relationships(id),
          text TEXT NOT NULL,
          description TEXT,
          done_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          CHECK (person_id IS NULL OR relationship_id IS NULL)
        );
        CREATE INDEX idx_tasks_person ON tasks(person_id);
        CREATE INDEX idx_tasks_relationship ON tasks(relationship_id);

        ALTER TABLE sync_packages ADD COLUMN backfill INTEGER NOT NULL DEFAULT 0;
      `)
    },
    backfill: (database) => backfillResearch(database)
  }
]

export const currentSchemaVersion = migrations[migrations.length - 1].version

export function hasTable(database: Database.Database, name: string): boolean {
  return database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined
}

/** Liefert 0 für eine neue, leere Datenbank. */
export function readSchemaVersion(database: Database.Database): number {
  if (!hasTable(database, 'metadata')) return hasTable(database, 'people') ? 1 : 0
  const row = database.prepare("SELECT value FROM metadata WHERE key = 'schema_version'").get() as
    { value: string } | undefined
  const version = Number(row?.value ?? 1)
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new Error('Die Schema-Version der Datenbank ist ungültig.')
  }
  return version
}
