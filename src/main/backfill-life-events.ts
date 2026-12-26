import type Database from 'better-sqlite3'
import { parsePeople, parseRelationships } from '../shared/gedcom'
import { importedDetailId, withImportedIds } from '../shared/details'
import { parseSources } from '../shared/gedcom-sources'
import type { ParsedCitation } from '../shared/gedcom-sources'
import type { Person, Relationship, Source } from '../shared/types'
import { parseMedia } from '../shared/gedcom-media'
import { saveEvents, saveNames } from './details-db'
import { importMedia } from './media-db'
import { insertSource, storeCitations } from './source-db'
import type { CitationOwners } from '../shared/gedcom-sources'
import { sourceKey } from '../shared/source'

const partnerRow = `relationship_type = 'partner' AND deleted_at IS NULL
  AND ((from_person_id = @first AND to_person_id = @second)
    OR (from_person_id = @second AND to_person_id = @first))`

interface ImportSource {
  text: string
  /** Kennung in der Datei zu Kennung in der Datenbank. */
  personIds: Map<string, string>
  /** Personen der Datei mit ihrer Kennung in der Datenbank. */
  people: Array<{ personId: string; person: Person }>
  partners: Array<{ first: string; second: string; relationship: Relationship }>
}

/** Liest die gespeicherten Originaldateien; wie beim Import selbst hat die älteste Vorrang. */
function forEachImportSource(database: Database.Database, apply: (source: ImportSource) => void): void {
  const sources = database.prepare(
    'SELECT id FROM gedcom_import_sources ORDER BY imported_at, rowid'
  ).all() as Array<{ id: string }>
  const readContent = database.prepare(
    'SELECT original_content AS content FROM gedcom_import_sources WHERE id = ?'
  )
  const readMappings = database.prepare(
    'SELECT source_id AS sourceId, person_id AS personId FROM gedcom_person_mappings WHERE import_id = ?'
  )
  for (const { id } of sources) {
    let text: string
    let people: Person[]
    let relationships: Relationship[]
    try {
      text = (readContent.get(id) as { content: Buffer }).content.toString('utf8')
      people = parsePeople(text)
      relationships = parseRelationships(text)
    } catch {
      // Eine unlesbare Originaldatei darf das Öffnen der Datenbank nicht verhindern.
      continue
    }
    const personIds = new Map(
      (readMappings.all(id) as Array<{ sourceId: string; personId: string }>)
        .map((entry) => [entry.sourceId, entry.personId])
    )
    apply({
      text,
      personIds,
      people: people.flatMap((person) => {
        const personId = personIds.get(person.id)
        return personId ? [{ personId, person }] : []
      }),
      partners: relationships.flatMap((relationship) => {
        const first = personIds.get(relationship.fromPersonId)
        const second = personIds.get(relationship.toPersonId)
        return relationship.type === 'partner' && first && second ? [{ first, second, relationship }] : []
      })
    })
  }
}

/** Schema 3: trägt Sterbedaten, Heirat und Scheidung nach, ohne vorhandene Angaben zu ändern. */
export function backfillLifeEvents(database: Database.Database): void {
  const setDeath = database.prepare(`
    UPDATE people SET deceased = 1, death_date = ?, death_place = ? WHERE id = ? AND deceased = 0
  `)
  const setMarriage = database.prepare(`
    UPDATE relationships SET married = 1, marriage_date = @date, marriage_place = @place
    WHERE married = 0 AND ${partnerRow}
  `)
  const setDivorce = database.prepare(`
    UPDATE relationships SET divorced = 1, divorce_date = @date, divorce_place = @place,
      status = CASE status WHEN 'unknown' THEN 'ended' ELSE status END
    WHERE divorced = 0 AND ${partnerRow}
  `)
  forEachImportSource(database, ({ people, partners }) => {
    for (const { personId, person: { death } } of people) {
      if (death) setDeath.run(death.date ?? null, death.place ?? null, personId)
    }
    for (const { first, second, relationship: { marriage, divorce } } of partners) {
      for (const [event, statement] of [[marriage, setMarriage], [divorce, setDivorce]] as const) {
        if (event) statement.run({ first, second, date: event.date ?? null, place: event.place ?? null })
      }
    }
  })
}

/**
 * Schema 4: trägt Notizen und Beschreibungen nach. Eine Beschreibung gehört zum damaligen Datum;
 * wurde es inzwischen geändert, etwa weil es nur ein Platzhalter war, passt sie nicht mehr.
 */
export function backfillNotes(database: Database.Database): void {
  const setBirth = database.prepare(`
    UPDATE people SET birth_description = ?
    WHERE id = ? AND birth_description IS NULL AND birth_date IS ?
  `)
  const setDeath = database.prepare(`
    UPDATE people SET death_description = ?
    WHERE id = ? AND death_description IS NULL AND deceased = 1 AND death_date IS ?
  `)
  const setNotes = database.prepare('UPDATE people SET notes = ? WHERE id = ? AND notes IS NULL')
  const setMarriage = database.prepare(`
    UPDATE relationships SET marriage_description = @description
    WHERE marriage_description IS NULL AND married = 1 AND marriage_date IS @date AND ${partnerRow}
  `)
  const setDivorce = database.prepare(`
    UPDATE relationships SET divorce_description = @description
    WHERE divorce_description IS NULL AND divorced = 1 AND divorce_date IS @date AND ${partnerRow}
  `)
  const setPartnerNotes = database.prepare(`
    UPDATE relationships SET notes = @notes WHERE notes IS NULL AND ${partnerRow}
  `)
  forEachImportSource(database, ({ people, partners }) => {
    for (const { personId, person } of people) {
      if (person.birthDescription) setBirth.run(person.birthDescription, personId, person.birthDate ?? null)
      if (person.death?.description) setDeath.run(person.death.description, personId, person.death.date ?? null)
      if (person.notes) setNotes.run(person.notes, personId)
    }
    for (const { first, second, relationship: { marriage, divorce, notes } } of partners) {
      for (const [event, statement] of [[marriage, setMarriage], [divorce, setDivorce]] as const) {
        if (event?.description) {
          statement.run({ first, second, description: event.description, date: event.date ?? null })
        }
      }
      if (notes) setPartnerNotes.run({ first, second, notes })
    }
  })
}

/** Schema 5 kannte keine weiteren Ereignisse und Namen und hielt den Bezug als Notiz fest. */
function asGeneralCitation({ about, detailId, ...citation }: ParsedCitation): ParsedCitation {
  if (!detailId) return citation
  return {
    ...citation,
    fact: 'general',
    notes: [`Betrifft: ${about}`, citation.notes].filter(Boolean).join('\n\n')
  }
}

/**
 * Kommt eine Person in mehreren Importen vor, zählen nur die Angaben des ältesten; bei einem Paar
 * die des ältesten Imports, der welche enthält.
 */
function forEachImportOwners(
  database: Database.Database, apply: (text: string, owners: CitationOwners) => void
): void {
  const findPartners = database.prepare(`SELECT id FROM relationships WHERE ${partnerRow}`)
  const finished = new Set<string>()
  forEachImportSource(database, ({ text, personIds }) => {
    const current = new Set<string>()
    const claim = (id: string | undefined): string | undefined => {
      if (!id || finished.has(id)) return undefined
      current.add(id)
      return id
    }
    apply(text, {
      personIdOf: (sourceId) => claim(personIds.get(sourceId)),
      relationshipIdOf: (from, to) => {
        const row = findPartners.get({ first: personIds.get(from) ?? null, second: personIds.get(to) ?? null }) as
          { id: string } | undefined
        return claim(row?.id)
      }
    })
    for (const id of personIds.values()) finished.add(id)
    for (const id of current) finished.add(id)
  })
}

/** Schema 5: übernimmt Quellen und Belege. */
export function backfillSources(database: Database.Database): void {
  forEachImportOwners(database, (text, owners) => {
    const { sources, citations } = parseSources(text)
    const existing = new Map((
      database.prepare('SELECT id, title, author, publication FROM sources').all() as Source[]
    ).map((source) => [sourceKey(source), source.id]))
    const sourceIds = new Map(sources.map((source) =>
      [source.id, existing.get(sourceKey(source)) ?? insertSource(database, source)]))
    storeCitations(database, citations.map(asGeneralCitation), (sourceId) => sourceIds.get(sourceId)!, owners)
  })
}

/**
 * Schema 7: trägt weitere Namen und Ereignisse nach und verknüpft Belege, die bisher nur mit
 * einem Hinweis wie „Betrifft: Bestattung“ bei der Person standen. Geänderte Belege bleiben, wie sie sind.
 */
export function backfillDetails(database: Database.Database): void {
  const setNameDetails = database.prepare(`
    UPDATE person_names SET nickname = ?, name_type = coalesce(?, name_type)
    WHERE person_id = ? AND is_primary = 1 AND given_name = ? AND surname = ?
  `)
  const findPartners = database.prepare(`SELECT id FROM relationships WHERE ${partnerRow}`)
  const linkCitation = database.prepare(`
    UPDATE citations SET fact = @fact, detail_id = @detailId, notes = @notes
    WHERE id = (
      SELECT citation.id FROM citations AS citation JOIN sources AS source ON source.id = citation.source_id
      WHERE citation.deleted_at IS NULL AND citation.fact = 'general' AND source.import_key = @sourceKey
        AND coalesce(citation.person_id, citation.relationship_id) = @owner
        AND citation.notes = @oldNotes AND citation.page IS @page AND citation.date IS @date
        AND citation.text IS @text AND citation.quality IS @quality
      ORDER BY citation.rowid LIMIT 1
    )
  `)
  const finished = new Set<string>()
  forEachImportSource(database, ({ text, personIds, people, partners }) => {
    const current = new Set<string>()
    for (const { personId, person } of people) {
      if (finished.has(personId) || current.has(personId)) continue
      current.add(personId)
      setNameDetails.run(
        person.nickname ?? null, person.nameType ?? null, personId, person.firstName, person.lastName
      )
      const { names, events } = withImportedIds(personId, person)
      saveNames(database, personId, names)
      saveEvents(database, { personId }, events)
    }
    const eventsByPair = new Map<string, NonNullable<Relationship['events']>>()
    for (const { first, second, relationship } of partners) {
      const row = findPartners.get({ first, second }) as { id: string } | undefined
      if (!row || !relationship.events || finished.has(row.id)) continue
      const { events } = withImportedIds(row.id, relationship)
      eventsByPair.set(row.id, [...eventsByPair.get(row.id) ?? [], ...events!])
    }
    for (const [relationshipId, events] of eventsByPair) {
      current.add(relationshipId)
      saveEvents(database, { relationshipId }, events)
    }

    const { sources, citations } = parseSources(text)
    const sourceKeys = new Map(sources.map((source) => [source.id, sourceKey(source)]))
    for (const citation of citations) {
      if (!citation.detailId) continue
      const partner = citation.partnerIds && findPartners.get({
        first: personIds.get(citation.partnerIds[0]) ?? null, second: personIds.get(citation.partnerIds[1]) ?? null
      }) as { id: string } | undefined
      const owner = citation.personId ? personIds.get(citation.personId) : partner?.id
      if (!owner || !current.has(owner)) continue
      linkCitation.run({
        fact: citation.fact,
        detailId: importedDetailId(owner, citation.detailId),
        notes: citation.notes ?? null,
        sourceKey: sourceKeys.get(citation.sourceId),
        owner,
        oldNotes: asGeneralCitation(citation).notes,
        page: citation.page ?? null,
        date: citation.date ?? null,
        text: citation.text ?? null,
        quality: citation.quality ?? null
      })
    }
    for (const id of current) finished.add(id)
  })
}

/** Schema 8: übernimmt Medien und trägt Rufnamen nach, deren Name seither unverändert ist. */
export function backfillMedia(database: Database.Database): void {
  forEachImportOwners(database, (text, owners) => importMedia(database, parseMedia(text), owners))
  const setPrimary = database.prepare(`
    UPDATE person_names SET call_name = ?
    WHERE person_id = ? AND is_primary = 1 AND call_name IS NULL AND given_name = ? AND surname = ?
  `)
  const setFurther = database.prepare(`
    UPDATE person_names SET call_name = ? WHERE id = ? AND call_name IS NULL AND given_name = ? AND surname = ?
  `)
  // Nicht jede GEDCOM-Version enthält Rufnamen, deshalb zählt der älteste Import, der einen nennt.
  forEachImportSource(database, ({ people }) => {
    for (const { personId, person } of people) {
      if (person.callName) setPrimary.run(person.callName, personId, person.firstName, person.lastName)
      for (const { id, callName, firstName, lastName } of person.names ?? []) {
        if (callName) setFurther.run(callName, importedDetailId(personId, id), firstName, lastName)
      }
    }
  })
}
