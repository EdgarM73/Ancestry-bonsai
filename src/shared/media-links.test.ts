import { describe, expect, it } from 'vitest'
import { linksAt, marksOf } from './media-links'
import type { MediaLink } from './types'

const region = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
const links: MediaLink[] = [
  { id: 'person', mediaId: 'm', personId: 'a', region },
  { id: 'birth', mediaId: 'm', personId: 'a', fact: 'birth' },
  { id: 'death', mediaId: 'm', personId: 'a', fact: 'death' },
  { id: 'baptism', mediaId: 'm', personId: 'a', fact: 'event', detailId: 'e' },
  { id: 'marriage', mediaId: 'm', relationshipId: 'r', fact: 'marriage' },
  { id: 'citation', mediaId: 'm', personId: 'a', citationId: 'c' },
  { id: 'source', mediaId: 'm', sourceId: 's' },
  { id: 'unmarked', mediaId: 'm', personId: 'b' },
  { id: 'other', mediaId: 'n', personId: 'a', region }
]
const ids = (found: MediaLink[]) => found.map(({ id }) => id)

describe('Zuordnungen an einer Stelle', () => {
  it('findet genau den Beleg, das Ereignis oder die Quelle', () => {
    expect(ids(linksAt(links, { citationId: 'c' }))).toEqual(['citation'])
    expect(ids(linksAt(links, { sourceId: 's' }))).toEqual(['source'])
    expect(ids(linksAt(links, { personId: 'a', fact: 'birth' }))).toEqual(['birth'])
    expect(ids(linksAt(links, { personId: 'a', fact: 'event', detailId: 'e' }))).toEqual(['baptism'])
    expect(ids(linksAt(links, { relationshipId: 'r', fact: 'marriage' }))).toEqual(['marriage'])
    expect(ids(linksAt(links, { relationshipId: 'r', fact: 'divorce' }))).toEqual([])
  })

  it('nennt je Person eine Markierung eines Bildes', () => {
    expect(ids(marksOf([...links, { id: 'twice', mediaId: 'm', personId: 'a', region }], 'm'))).toEqual(['person'])
  })
})
