import type Database from 'better-sqlite3'
import { fileNameOf } from '../shared/media'
import { listMedia } from '../main/media-db'
import { listPeople, listRelationships } from '../main/people-db'
import { listSourceRecords } from '../main/source-db'
import { currentPersonIds } from '../main/merged-records'
import { listPortraits } from '../main/portraits-db'
import { listParticipants, listPlaceDetails, listRepositories } from '../main/research-db'
import { publicPlaceDetails } from '../shared/place-details'
import { listPlaces } from '../shared/places'
import type {
  MediaRecords, Participant, Person, PlaceDetails, Portrait, Relationship, Repository, SourceRecords
} from '../shared/types'

interface PublicRecords {
  people: Person[]
  relationships: Relationship[]
  sources: SourceRecords
  media: MediaRecords
}

/**
 * Bilder, die eine private Person zeigen oder nennen können: über die Person selbst, ihre Partnerschaft, ihr Porträt,
 * eine Quelle, die sie belegt, oder ein Ereignis, an dem sie beteiligt war. Auch gelöschte Personen zählen: Ihr Bild wird
 * nicht öffentlich, nur weil der Eintrag im Papierkorb liegt.
 */
function mediaOfPrivatePeople(database: Database.Database): Set<string> {
  const rows = database.prepare(`
    SELECT link.media_id AS id FROM media_links AS link
    LEFT JOIN relationships AS relationship ON relationship.id = link.relationship_id
    JOIN people AS person
      ON person.id IN (link.person_id, relationship.from_person_id, relationship.to_person_id)
    WHERE link.deleted_at IS NULL AND person.private = 1
    UNION SELECT portrait.media_id FROM portraits AS portrait JOIN people AS person ON person.id = portrait.person_id
    WHERE portrait.deleted_at IS NULL AND person.private = 1
    UNION SELECT link.media_id FROM media_links AS link
    JOIN citations AS citation ON citation.source_id = link.source_id AND citation.deleted_at IS NULL
    LEFT JOIN relationships AS relationship ON relationship.id = citation.relationship_id
    JOIN people AS person
      ON person.id IN (citation.person_id, relationship.from_person_id, relationship.to_person_id)
    WHERE link.deleted_at IS NULL AND person.private = 1
  `).all() as Array<{ id: string }>
  const present = database.prepare(`
    SELECT link.media_id AS id, entry.participant_id AS personId FROM media_links AS link
    JOIN participants AS entry ON entry.fact = link.fact AND entry.detail_id IS link.detail_id
      AND entry.person_id IS link.person_id AND entry.relationship_id IS link.relationship_id
    WHERE link.deleted_at IS NULL AND entry.deleted_at IS NULL AND entry.participant_id IS NOT NULL
  `).all() as Array<{ id: string; personId: string }>
  const privateIds = new Set((database.prepare('SELECT id FROM people WHERE private = 1').all() as Array<{ id: string }>).map(({ id }) => id))
  // Bei einer zusammengeführten Person genügt es, wenn einer der beiden Einträge privat ist.
  const currentId = currentPersonIds(database)
  return new Set([
    ...rows, ...present.filter(({ personId }) => privateIds.has(personId) || privateIds.has(currentId(personId) ?? ''))
  ].map(({ id }) => id))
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
  // Eine Quelle allein sagt nicht, wen ein Bild zeigt; es muss auch zu einer sichtbaren Person gehören.
  const ownLinks = links.filter((link) => isShown(link) && !hidden.has(link.mediaId))
  const linked = new Set(ownLinks.map(({ mediaId }) => mediaId))
  const shownLinks = links.filter(({ mediaId, sourceId, ...link }) =>
    linked.has(mediaId) && (sourceId ? cited.has(sourceId) : isShown(link)))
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

/** Ohne private Beteiligte und ohne solche, die nur mit Namen eingetragen sind: Dahinter kann eine private Person stehen. */
export function readPublicParticipants(database: Database.Database): Participant[] {
  const { people, relationships } = readPublicRecords(database)
  const shown = new Set(people.map(({ id }) => id))
  const owners = new Set([...shown, ...relationships.map(({ id }) => id)])
  return listParticipants(database).filter(({ personId, relationshipId, participantId }) =>
    owners.has(personId ?? relationshipId ?? '') && participantId !== undefined && shown.has(participantId))
}

/** Notizen zu Archiven und Orten können private Personen nennen; niemand hat das vermerkt. */
const withoutNotes = <T extends { notes?: string }>({ notes: _, ...entry }: T): Omit<T, 'notes'> => entry

export function readPublicRepositories(database: Database.Database): Array<Omit<Repository, 'notes'>> {
  const used = new Set(readPublicRecords(database).sources.sources.map(({ repositoryId }) => repositoryId))
  return listRepositories(database).filter(({ id }) => used.has(id)).map(withoutNotes)
}

/** Orte aller privaten Personen und ihrer Partnerschaften. Auch Gelöschtes zählt, wie bei den Bildern. */
function placesOfPrivatePeople(database: Database.Database): Set<string> {
  const rows = database.prepare(`
    WITH hidden AS (SELECT * FROM people WHERE private = 1),
      hidden_relationships AS (SELECT * FROM relationships
        WHERE from_person_id IN (SELECT id FROM hidden) OR to_person_id IN (SELECT id FROM hidden))
    SELECT birth_place AS place FROM hidden UNION SELECT death_place FROM hidden
    UNION SELECT marriage_place FROM hidden_relationships UNION SELECT divorce_place FROM hidden_relationships
    UNION SELECT place FROM events
      WHERE person_id IN (SELECT id FROM hidden) OR relationship_id IN (SELECT id FROM hidden_relationships)
  `).all() as Array<{ place: string | null }>
  return new Set(rows.flatMap(({ place }) => place?.trim() || []))
}

export function readPublicPlaceDetails(database: Database.Database): Array<Omit<PlaceDetails, 'notes'>> {
  const { people, relationships } = readPublicRecords(database)
  const shown = new Set(listPlaces(people, relationships).map(({ name }) => name))
  return publicPlaceDetails(listPlaceDetails(database), shown, placesOfPrivatePeople(database)).map(withoutNotes)
}

export function readPublicPortraits(database: Database.Database, personIds: string[]): Portrait[] {
  const { people, media } = readPublicRecords(database)
  const [shownPeople, shownMedia] = [people, media.media].map((entries) => new Set(entries.map(({ id }) => id)))
  return listPortraits(database, personIds).filter(({ personId, mediaId }) => shownPeople.has(personId) && shownMedia.has(mediaId))
}
