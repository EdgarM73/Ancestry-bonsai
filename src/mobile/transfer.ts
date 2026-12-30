import type Database from 'better-sqlite3'
import { readMetadata, saveMetadata } from '../main/metadata'
import { importPeople, importRelationships, softDeletePerson } from '../main/people-db'
import { insertSource } from '../main/source-db'
import type { Citation, Person, Relationship, Source } from '../shared/types'

/** Übernimmt einmalig, was die frühere Browser-Variante in IndexedDB abgelegt hat. Dort bleibt alles stehen. */
const databaseName = 'ancestry-bonsai-mobile'
const doneKey = 'browser_transfer'
const storeNames = ['people', 'relationships', 'sources', 'citations', 'imports'] as const

type Deletable = { deletedAt?: string }
interface StoredImport {
  id: string
  fileName: string
  version: string
  text: string
  mapping: Array<{ sourceId: string; personId: string }>
  importedAt: string
}
export interface FormerRecords {
  people: Array<Person & Deletable>
  relationships: Array<Relationship & Deletable>
  sources: Array<Source & Deletable & { importKey?: string }>
  citations: Array<Citation & Deletable>
  imports: StoredImport[]
}

/** Liefert undefined, wenn es die frühere Ablage nie gab. */
export function readFormerRecords(): Promise<FormerRecords | undefined> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName)
    let isNew = false
    request.onupgradeneeded = () => {
      // Nur wenn es sie nicht gibt; der Abbruch verhindert, dass eine leere entsteht.
      isNew = true
      request.transaction!.abort()
    }
    request.onerror = () => isNew ? resolve(undefined) : reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const present = storeNames.filter((name) => database.objectStoreNames.contains(name))
      const records: FormerRecords = { people: [], relationships: [], sources: [], citations: [], imports: [] }
      const close = (done: () => void) => (): void => {
        database.close()
        done()
      }
      if (present.length === 0) return close(() => resolve(undefined))()
      const transaction = database.transaction(present, 'readonly')
      for (const name of present) {
        const all = transaction.objectStore(name).getAll()
        all.onsuccess = () => { records[name] = all.result }
      }
      transaction.oncomplete = close(() => resolve(records))
      transaction.onerror = close(() => reject(transaction.error))
    }
  })
}

export function storeFormerRecords(database: Database.Database, former: FormerRecords): void {
  const now = new Date().toISOString()
  const people = new Set(former.people.map(({ id }) => id))
  database.transaction(() => {
    // Wie ein Import, denn aus GEDCOM-Dateien stammen auch Personen ohne Namen.
    importPeople(database, former.people)
    const kept = former.relationships.filter(({ deletedAt, fromPersonId, toPersonId }) =>
      !deletedAt && people.has(fromPersonId) && people.has(toPersonId))
    importRelationships(database, kept)
    const relationships = new Set(kept.map(({ id }) => id))
    const sourceIds = new Map<string, string>()
    for (const source of former.sources) {
      const id = insertSource(database, source)
      sourceIds.set(source.id, id)
      database.prepare('UPDATE sources SET import_key = ?, deleted_at = ? WHERE id = ?')
        .run(source.importKey ?? null, source.deletedAt ?? null, id)
    }
    for (const citation of former.citations) {
      const sourceId = sourceIds.get(citation.sourceId)
      const hasOwner = citation.personId ? people.has(citation.personId) : relationships.has(citation.relationshipId ?? '')
      if (!sourceId || !hasOwner) continue
      database.prepare(`
        INSERT INTO citations (id, source_id, person_id, relationship_id, fact, detail_id, page, date, text, quality, notes,
          deleted_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        citation.id, sourceId, citation.personId ?? null, citation.personId ? null : citation.relationshipId, citation.fact,
        citation.detailId ?? null, citation.page ?? null, citation.date ?? null, citation.text ?? null,
        citation.quality ?? null, citation.notes ?? null, citation.deletedAt ?? null, now, now
      )
    }
    for (const entry of former.imports) {
      database.prepare(`
        INSERT INTO gedcom_import_sources (id, file_name, version, original_content, imported_at) VALUES (?, ?, ?, ?, ?)
      `).run(entry.id, entry.fileName, entry.version, Buffer.from(entry.text, 'utf8'), entry.importedAt)
      for (const { sourceId, personId } of entry.mapping.filter((known) => people.has(known.personId))) {
        database.prepare('INSERT INTO gedcom_person_mappings (import_id, source_id, person_id) VALUES (?, ?, ?)')
          .run(entry.id, sourceId, personId)
      }
    }
    for (const { id, deletedAt } of former.people) if (deletedAt) softDeletePerson(database, id)
    saveMetadata(database, doneKey, now)
  })()
}

export async function transferFormerRecords(database: Database.Database): Promise<void> {
  const isEmpty = database.prepare('SELECT 1 FROM people LIMIT 1').get() === undefined
  if (!isEmpty || readMetadata(database, doneKey)) return
  const former = await readFormerRecords()
  if (!former || (former.people.length === 0 && former.sources.length === 0)) return
  try {
    storeFormerRecords(database, former)
  } catch (cause) {
    throw new Error('Der bisher in diesem Browser gespeicherte Stammbaum ließ sich nicht übernehmen. Er ist dort noch vorhanden.', { cause })
  }
}
