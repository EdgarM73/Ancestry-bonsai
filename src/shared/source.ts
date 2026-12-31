import type { Citation, CitedFact, Source } from './types'

export const factLabels: Record<CitedFact, string> = {
  general: 'Allgemein', name: 'Name', birth: 'Geburt', death: 'Tod', marriage: 'Heirat', divorce: 'Scheidung',
  event: 'Weiteres Ereignis'
}

export const qualityLabels = ['unzuverlässig', 'zweifelhaft', 'mittelbarer Beleg', 'unmittelbarer Beleg']

export const personFacts: CitedFact[] = ['general', 'name', 'birth', 'death']
export const partnerFacts: CitedFact[] = ['general', 'marriage', 'divorce']

export const missingTitleMessage = 'Bitte einen Titel für die Quelle angeben.'

function trimmed(value: string | undefined): string | undefined {
  return value?.trim() || undefined
}

export function normalizeSource(input: Source): Source {
  const title = trimmed(input.title)
  if (!title) throw new Error(missingTitleMessage)
  return {
    id: input.id,
    title,
    author: trimmed(input.author),
    publication: trimmed(input.publication),
    abbreviation: trimmed(input.abbreviation),
    text: trimmed(input.text),
    notes: trimmed(input.notes),
    ...trimmed(input.repositoryId) ? { repositoryId: trimmed(input.repositoryId) } : {},
    ...trimmed(input.callNumber) ? { callNumber: trimmed(input.callNumber) } : {}
  }
}

/** Woran eine Quelle in verschiedenen Dateien erkannt wird. */
export function sourceKey(source: Source): string {
  return JSON.stringify([source.title, source.author ?? null, source.publication ?? null])
}

export function normalizeCitation(input: Citation): Citation {
  if (Boolean(input.personId) === Boolean(input.relationshipId)) {
    throw new Error('Ein Beleg gehört zu genau einer Person oder Partnerschaft.')
  }
  const facts = input.personId ? personFacts : partnerFacts
  if (input.fact === 'event' ? !input.detailId : !facts.includes(input.fact)) {
    throw new Error('Die belegte Angabe ist ungültig.')
  }
  if (input.quality !== undefined && !(input.quality in qualityLabels)) {
    throw new Error('Die Verlässlichkeit ist ungültig.')
  }
  return {
    id: input.id,
    sourceId: input.sourceId,
    ...(input.personId ? { personId: input.personId } : { relationshipId: input.relationshipId }),
    fact: input.fact,
    detailId: input.fact === 'event' || input.fact === 'name' ? input.detailId || undefined : undefined,
    page: trimmed(input.page),
    date: trimmed(input.date),
    text: trimmed(input.text),
    quality: input.quality,
    notes: trimmed(input.notes)
  }
}

/** Zum Beispiel „Geburt: Kirchenbuch Ulm, S. 12 (1900, mittelbarer Beleg)“. */
export function formatCitation(citation: Citation, source: Source | undefined, detailLabel?: string): string {
  const details = [
    citation.date, citation.quality === undefined ? undefined : qualityLabels[citation.quality]
  ].filter(Boolean).join(', ')
  const place = [source?.title ?? 'Unbekannte Quelle', citation.page].filter(Boolean).join(', ')
  return `${detailLabel ?? factLabels[citation.fact]}: ${place}${details && ` (${details})`}`
}
