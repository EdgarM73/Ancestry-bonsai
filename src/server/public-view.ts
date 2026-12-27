import type Database from 'better-sqlite3'
import { fileNameOf } from '../shared/media'
import { listMedia } from '../main/media-db'
import { listPeople, listRelationships } from '../main/people-db'
import { listSourceRecords } from '../main/source-db'
import type { MediaRecords, Person, Relationship, SourceRecords } from '../shared/types'

interface PublicRecords {
  people: Person[]
  relationships: Relationship[]
  sources: SourceRecords
  media: MediaRecords
}

/** Auch gelöschte Personen zählen: Ihr Bild wird nicht öffentlich, nur weil der Eintrag im Papierkorb liegt. */
function mediaOfPrivatePeople(database: Database.Database): Set<string> {
  const rows = database.prepare(`
    SELECT DISTINCT link.media_id AS id FROM media_links AS link
    LEFT JOIN relationships AS relationship ON relationship.id = link.relationship_id
    JOIN people AS person
      ON person.id IN (link.person_id, relationship.from_person_id, relationship.to_person_id)
    WHERE link.deleted_at IS NULL AND person.private = 1
  `).all() as Array<{ id: string }>
  return new Set(rows.map(({ id }) => id))
}

/**
 * Der Bestand für die Rolle „Ansehen“: ohne private Personen und ohne alles, was zu ihnen gehört. Strenger als
 * „withoutPrivate“ in der Oberfläche: Quellen und Medien ohne sichtbare Verknüpfung fehlen, denn bei ihnen ist nicht
 * erkennbar, zu wem sie gehören, und ein Bild fehlt schon, wenn eine private Person darauf vermerkt ist.
 */
export function readPublicRecords(database: Database.Database): PublicRecords {
  const people = listPeople(database).filter((person) => !person.private)
  const owners = new Set(people.map(({ id }) => id))
  const relationships = listRelationships(database)
    .filter(({ fromPersonId, toPersonId }) => owners.has(fromPersonId) && owners.has(toPersonId))
  for (const { id } of relationships) owners.add(id)
  const isShown = (entry: { personId?: string; relationshipId?: string }): boolean =>
    owners.has(entry.personId ?? entry.relationshipId ?? '')

  const records = listSourceRecords(database)
  const citations = records.citations.filter(isShown)
  const cited = new Set(citations.map(({ sourceId }) => sourceId))

  const { media, links } = listMedia(database)
  const hidden = mediaOfPrivatePeople(database)
  const shownLinks = links.filter((link) => isShown(link) && !hidden.has(link.mediaId))
  const linked = new Set(shownLinks.map(({ mediaId }) => mediaId))
  return {
    people,
    relationships,
    sources: { sources: records.sources.filter(({ id }) => cited.has(id)), citations },
    media: {
      // Der ganze Pfad verriete den Benutzernamen und die Ordner eines fremden Computers.
      media: media.filter(({ id }) => linked.has(id)).map((entry) => ({ ...entry, file: fileNameOf(entry.file) })),
      links: shownLinks
    }
  }
}
