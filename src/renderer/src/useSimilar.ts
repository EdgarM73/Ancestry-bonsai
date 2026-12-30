import { useMemo } from 'react'
import { buildSimilarIndex, findSimilar } from '../../shared/similar-names'
import type { Person } from '../../shared/types'

/** Ähnlich geschriebene Namen zum Suchtext; das Verzeichnis entsteht beim ersten Suchen und bleibt für diesen Bestand. */
export function useSimilar(people: Person[], query: string): Person[] {
  const searching = query.trim() !== ''
  const index = useMemo(() => searching ? buildSimilarIndex(people) : [], [people, searching])
  return useMemo(() => findSimilar(index, query), [index, query])
}
