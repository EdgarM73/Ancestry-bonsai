import { factLabels } from './source'
import type { EventFact, FormerPlaceName, ParticipantRole } from './types'

/** Rollen der Beteiligten an einem Ereignis; bei „other“ steht der Wortlaut im Eintrag. */
export const roleLabels: Record<ParticipantRole, string> = {
  godparent: 'Pate oder Patin', best_man: 'Trauzeuge oder Trauzeugin', witness: 'Zeuge oder Zeugin',
  clergy: 'Geistlicher oder Geistliche', informant: 'Meldende Person', neighbor: 'Nachbar oder Nachbarin', other: 'Andere Rolle'
}

/** Feste Angaben, an denen es Beteiligte und Medien geben kann; „event“ meint ein weiteres Ereignis. */
export const eventFacts: EventFact[] = ['birth', 'death', 'marriage', 'divorce', 'event']

export const eventFactLabels: Record<EventFact, string> = {
  birth: factLabels.birth, death: factLabels.death, marriage: factLabels.marriage, divorce: factLabels.divorce,
  event: factLabels.event
}

/** Höchstens sechs Nachkommastellen, das sind bei Koordinaten rund zehn Zentimeter. */
export const roundCoordinate = (value: number): number => Number(value.toFixed(6))

/** „other_names“ einer Ortsangabe; undefined, wenn der Text anders aufgebaut ist. */
export function readFormerNames(text: string): FormerPlaceName[] | undefined {
  let list: unknown
  try {
    list = JSON.parse(text)
  } catch {
    return undefined
  }
  const isEntry = (entry: unknown): entry is FormerPlaceName => typeof entry === 'object' && entry !== null
    && typeof (entry as FormerPlaceName).name === 'string' && (entry as FormerPlaceName).name !== ''
    && ['string', 'undefined'].includes(typeof (entry as FormerPlaceName).period)
  return Array.isArray(list) && list.length > 0 && list.every(isEntry) ? list : undefined
}
