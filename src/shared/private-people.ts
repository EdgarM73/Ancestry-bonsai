import type { GedcomExportOptions, MediaRecords, Participant, Person, Relationship, SourceRecords } from './types'

/** Was beim Weitergeben mit privaten Personen geschieht. */
export type PrivatePeople = GedcomExportOptions['privatePeople']

export function protectPeople(people: Person[], mode: PrivatePeople): Person[] {
  if (mode === 'exclude') return people.filter((person) => !person.private)
  return people.map((person): Person => person.private && mode === 'replace'
    ? { id: person.id, firstName: 'Privat', lastName: '', private: true }
    : person)
}

/** Zahl der Gruppen, die untereinander nicht verbunden sind; nur solche mit mindestens einer gezählten Person. */
export function countGroups(
  people: Person[], relationships: Relationship[], isCounted: (person: Person) => boolean = () => true
): number {
  const groupOf = new Map(people.map(({ id }) => [id, id]))
  const find = (id: string): string => {
    let root = id
    while (groupOf.get(root) !== root) root = groupOf.get(root)!
    groupOf.set(id, root)
    return root
  }
  for (const { fromPersonId, toPersonId } of relationships) {
    if (groupOf.has(fromPersonId) && groupOf.has(toPersonId)) groupOf.set(find(fromPersonId), find(toPersonId))
  }
  return new Set(people.filter(isCounted).map(({ id }) => find(id))).size
}

interface PrivateSources {
  people: Person[]
  relationships: Relationship[]
  participants: Participant[]
  sourceRecords: SourceRecords
  mediaRecords: MediaRecords
}

/**
 * Bilder, die eine private Person zeigen oder nennen können: über die Person selbst, ihre Partnerschaft, eine Quelle,
 * die sie belegt, oder ein Ereignis, an dem sie beteiligt war. Braucht den ungefilterten Bestand.
 */
export function mediaShowingPrivate(
  { people, relationships, participants, sourceRecords, mediaRecords }: PrivateSources
): Set<string> {
  const ids = new Set(people.filter((person) => person.private).map(({ id }) => id))
  const owners = new Set([...ids, ...relationships.filter(({ fromPersonId, toPersonId }) =>
    ids.has(fromPersonId) || ids.has(toPersonId)).map(({ id }) => id)])
  const isPrivate = ({ personId, relationshipId }: { personId?: string; relationshipId?: string }): boolean =>
    owners.has(personId ?? relationshipId ?? '')
  const sources = new Set(sourceRecords.citations.filter(isPrivate).map(({ sourceId }) => sourceId))
  const eventKey = (entry: { fact?: string; detailId?: string; personId?: string; relationshipId?: string }): string =>
    JSON.stringify([entry.fact, entry.detailId, entry.personId, entry.relationshipId])
  const events = new Set(participants.filter(({ participantId }) => participantId && ids.has(participantId)).map(eventKey))
  return new Set(mediaRecords.links.filter((link) => isPrivate(link) || (link.sourceId && sources.has(link.sourceId))
    || (link.fact && events.has(eventKey(link)))).map(({ mediaId }) => mediaId))
}

/** Ohne „Anzeigen“ erscheint weder das Porträt einer privaten Person noch eines aus einem Bild, das sie zeigen kann. */
export function printablePortraits<T extends { mediaId: string }>(
  portraits: ReadonlyMap<string, T>, people: Person[], mode: PrivatePeople, privateMedia: ReadonlySet<string>
): Map<string, T> {
  return new Map(people.flatMap((person) => {
    const portrait = portraits.get(person.id)
    const allowed = portrait && (mode === 'include' || (!person.private && !privateMedia.has(portrait.mediaId)))
    return allowed ? [[person.id, portrait] as const] : []
  }))
}
