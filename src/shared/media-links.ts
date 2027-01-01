import type { EventRef } from './participants'
import type { EventFact, MediaLink, MediaRegion } from './types'

/** Wohin ein Medium kommt. Ein Beleg nennt immer auch seine Person oder Partnerschaft. */
export type LinkTarget =
  | { personId: string; citationId?: string; fact?: EventFact; detailId?: string }
  | { relationshipId: string; citationId?: string; fact?: EventFact; detailId?: string }
  | { sourceId: string }

/** Zuordnungen genau an dieser Stelle: Beleg, Ereignis oder Quelle. */
export function linksAt(links: MediaLink[], place: { citationId: string } | EventRef | { sourceId: string }): MediaLink[] {
  if ('citationId' in place) return links.filter((link) => link.citationId === place.citationId)
  if ('sourceId' in place) return links.filter((link) => link.sourceId === place.sourceId)
  const { personId, relationshipId, fact, detailId } = place
  return links.filter((link) => !link.citationId && link.personId === personId
    && link.relationshipId === relationshipId && link.fact === fact && link.detailId === detailId)
}

export type Mark = MediaLink & { personId: string; region: MediaRegion }

/** Alle markierten Personen eines Bildes, je Person eine. */
export function marksOf(links: MediaLink[], mediaId: string): Mark[] {
  const marks = new Map<string, Mark>()
  for (const link of links) {
    const { personId, region } = link
    if (link.mediaId === mediaId && personId && region && !marks.has(personId)) {
      marks.set(personId, { ...link, personId, region })
    }
  }
  return [...marks.values()]
}
