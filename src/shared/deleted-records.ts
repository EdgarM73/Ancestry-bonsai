import { describeEvent, eventLabel } from './details'
import { displayName } from './person-name'
import { eventFactLabels, roleLabels } from './research'
import { formatCitation } from './source'
import type {
  Citation, DeletedRecord, FurtherEvent, Media, MediaLink, Participant, Person, Relationship, Repository, Source, Task
} from './types'

type Owned = { personId?: string; relationshipId?: string }
export type OwnedEvent = FurtherEvent & Owned
export type DeletedParticipant = Omit<Participant, 'notes'>
export type DeletedTask = Omit<Task, 'createdAt'>

type Deletable<T> = T & { deletedAt?: string }

const ownerOf = (entry: { personId?: string; relationshipId?: string }): string =>
  entry.personId ?? entry.relationshipId ?? ''

/** Nur Personen und Partnerschaften tragen Belege und Medien. */
export function recordOwners(people: Person[], relationships: Relationship[]): Set<string> {
  return new Set([...people, ...relationships.filter(({ type }) => type === 'partner')].map(({ id }) => id))
}

/**
 * Was zusammen mit einer Quelle oder einem Medium gelöscht wurde, trägt denselben Zeitpunkt.
 * Gehört es nur zu entfernten Personen, bliebe der Eintrag auch wiederhergestellt unsichtbar und fehlt hier.
 */
function deletedParents<T extends { id: string }>(
  parents: Array<Deletable<T>>, childrenOf: (parentId: string) => Array<Deletable<Citation | MediaLink>>,
  owners: Set<string>, describe: (parent: T, count: number) => Omit<DeletedRecord, 'id' | 'owners' | 'deletedAt'>
): DeletedRecord[] {
  return parents.flatMap((parent) => {
    if (!parent.deletedAt) return []
    const removed = childrenOf(parent.id).filter((child) => child.deletedAt === parent.deletedAt)
    const shown = removed.map(ownerOf).filter((owner) => owners.has(owner))
    if (removed.length > 0 && shown.length === 0) return []
    return [{
      ...describe(parent, shown.length), id: parent.id, owners: [...new Set(shown)], deletedAt: parent.deletedAt
    }]
  })
}

function groupBy<T>(entries: T[], key: (entry: T) => string): (id: string) => T[] {
  const groups = new Map<string, T[]>()
  for (const entry of entries) {
    const group = groups.get(key(entry))
    if (group) group.push(entry)
    else groups.set(key(entry), [entry])
  }
  return (id) => groups.get(id) ?? []
}

const newestFirst = (left: DeletedRecord, right: DeletedRecord): number => right.deletedAt.localeCompare(left.deletedAt)

export function listDeletedSources(
  sources: Array<Deletable<Source>>, citations: Array<Deletable<Citation>>, owners: Set<string>
): DeletedRecord[] {
  const active = new Map(sources.filter((source) => !source.deletedAt).map((source) => [source.id, source]))
  return [
    ...deletedParents(sources, groupBy(citations, ({ sourceId }) => sourceId), owners, (source, count) => ({
      kind: 'source',
      title: source.title,
      detail: [source.author, source.publication, `Belege: ${count}`].filter(Boolean).join(' · ')
    })),
    // Mit der Quelle gelöschte Belege kehren mit ihr zurück und stehen deshalb nicht einzeln hier.
    ...citations.flatMap((citation): DeletedRecord[] => {
      const source = active.get(citation.sourceId)
      if (!citation.deletedAt || !source || !owners.has(ownerOf(citation))) return []
      return [{
        kind: 'citation', id: citation.id, title: formatCitation(citation, source),
        owners: [ownerOf(citation)], deletedAt: citation.deletedAt
      }]
    })
  ].sort(newestFirst)
}

export function listDeletedMedia(
  media: Array<Deletable<Media>>, links: Array<Deletable<MediaLink>>, owners: Set<string>
): DeletedRecord[] {
  return deletedParents(media, groupBy(links, ({ mediaId }) => mediaId), owners, (entry) => ({
    kind: 'media', title: entry.title, detail: entry.file
  })).sort(newestFirst)
}

/** „events“ enthält auch die vorhandenen, denn ein Beteiligter lässt sich nur zu einem solchen zurückholen. */
export function listDeletedResearch(
  { events, participants, repositories, tasks }: {
    events: Array<Deletable<OwnedEvent>>; participants: Array<Deletable<DeletedParticipant>>
    repositories: Array<Deletable<Repository>>; tasks: Array<Deletable<DeletedTask>>
  }, people: Person[], owners: Set<string>
): DeletedRecord[] {
  const active = new Map(events.filter(({ deletedAt }) => !deletedAt).map((event) => [event.id, event]))
  const names = new Map(people.map((person) => [person.id, displayName(person)]))
  return [
    ...events.flatMap((event): DeletedRecord[] => event.deletedAt && owners.has(ownerOf(event)) ? [{
      kind: 'event', id: event.id, title: describeEvent(event), owners: [ownerOf(event)], deletedAt: event.deletedAt
    }] : []),
    ...participants.flatMap((entry): DeletedRecord[] => {
      const event = entry.detailId ? active.get(entry.detailId) : undefined
      const name = entry.participantId ? names.get(entry.participantId) : entry.name
      if (!entry.deletedAt || !name || !owners.has(ownerOf(entry)) || (entry.detailId && !event)) return []
      return [{
        kind: 'participant', id: entry.id, title: name,
        detail: `${entry.roleText ?? roleLabels[entry.role]} · ${event ? eventLabel(event) : eventFactLabels[entry.fact]}`,
        owners: [...new Set([ownerOf(entry), ...entry.participantId ? [entry.participantId] : []])], deletedAt: entry.deletedAt
      }]
    }),
    ...repositories.flatMap((entry): DeletedRecord[] => entry.deletedAt ? [{
      kind: 'repository', id: entry.id, title: entry.name, ...entry.address ? { detail: entry.address.split('\n').join(', ') } : {}, owners: [],
      deletedAt: entry.deletedAt
    }] : []),
    ...tasks.flatMap((task): DeletedRecord[] => {
      const owner = ownerOf(task)
      return task.deletedAt && (!owner || owners.has(owner)) ? [{
        kind: 'task', id: task.id, title: task.text, ...task.description ? { detail: task.description } : {},
        owners: owner ? [owner] : [], deletedAt: task.deletedAt
      }] : []
    })
  ].sort(newestFirst)
}
