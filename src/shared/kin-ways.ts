import { collectKin } from './kinship'
import type { Relationship } from './types'

export type Origin = 'birth' | 'adoptive' | 'foster'

export interface KinWay {
  /** Von der ersten Person aufwärts bis unter den gemeinsamen Vorfahren; leer, wenn sie selbst der Vorfahr ist. */
  first: string[]
  /** Ebenso für die zweite Person. */
  second: string[]
  /** Eine Person oder ein Paar. */
  ancestors: string[]
  /** Leiblich nur, wenn es jeder Schritt ist. */
  origin: Origin
  /** Bei Angeheirateten: wer nur über die Partnerschaft dazugehört. Die Linien gelten dann für dessen Partner. */
  partner?: { side: 'first' | 'second'; personId: string; married: boolean; ended: boolean }
}

/** Der engste erfasste Zusammenhang zwischen Elternteil und Kind. */
export function originOf(parentId: string, childId: string, relationships: Relationship[]): Origin {
  const found = relationships.filter(({ fromPersonId, toPersonId }) => fromPersonId === parentId && toPersonId === childId)
  return (['birth', 'adoptive', 'foster'] as const).find((origin) => found.some(({ type }) => origins[type] === origin)) ?? 'birth'
}

export interface ChainStep {
  personId: string
  /** Was diese Person für die vorige ist; fehlt bei der ersten. */
  relation?: 'partner' | 'parent' | 'child'
}

export interface KinResult {
  /** Der wichtigste Weg steht vorn. */
  ways: KinWay[]
  /** Die Suche wurde abgebrochen, es kann weitere Wege geben. */
  limited: boolean
  /** Nur ohne Wege: die kürzeste Verbindung über beliebige Beziehungen. */
  chain: ChainStep[]
}

/** Von einer Person aufwärts; „ids“ endet mit dem Vorfahren. */
interface Line {
  ids: string[]
  origin: Origin
}

const maxLines = 20_000
const maxComparisons = 200_000

const origins: Partial<Record<Relationship['type'], Origin>> = {
  parent_child: 'birth', adoptive_parent_child: 'adoptive', foster_parent_child: 'foster'
}
const originRank: Record<Origin, number> = { birth: 0, adoptive: 1, foster: 2 }
const weaker = (left: Origin, right: Origin): Origin => originRank[left] >= originRank[right] ? left : right

type ParentMap = Map<string, Map<string, Origin>>

function parentsByChild(relationships: Relationship[]): ParentMap {
  const parents: ParentMap = new Map()
  for (const { type, fromPersonId, toPersonId } of relationships) {
    const origin = origins[type]
    if (!origin) continue
    const known = parents.get(toPersonId) ?? new Map<string, Origin>()
    const before = known.get(fromPersonId)
    if (!before || originRank[origin] < originRank[before]) known.set(fromPersonId, origin)
    parents.set(toPersonId, known)
  }
  return parents
}

/** Alle Linien nach oben, die kürzesten zuerst. */
function linesUp(personId: string, parents: ParentMap): { lines: Line[]; limited: boolean } {
  const lines: Line[] = [{ ids: [personId], origin: 'birth' }]
  for (let index = 0; index < lines.length; index++) {
    const { ids, origin } = lines[index]
    for (const [parentId, link] of parents.get(ids[ids.length - 1]) ?? []) {
      // Nur beschädigte Daten enthalten einen Kreis.
      if (ids.includes(parentId)) continue
      if (lines.length >= maxLines) return { lines, limited: true }
      lines.push({ ids: [...ids, parentId], origin: weaker(origin, link) })
    }
  }
  return { lines, limited: false }
}

function groupByAncestor(lines: Line[]): Map<string, Line[]> {
  const groups = new Map<string, Line[]>()
  for (const line of lines) {
    const ancestorId = line.ids[line.ids.length - 1]
    const group = groups.get(ancestorId)
    if (group) group.push(line)
    else groups.set(ancestorId, [line])
  }
  return groups
}

/** Wege über gemeinsame Abstammung. */
function bloodWays(firstId: string, secondId: string, parents: ParentMap): { ways: KinWay[]; limited: boolean } {
  const [first, second] = [linesUp(firstId, parents), linesUp(secondId, parents)]
  let limited = first.limited || second.limited
  const secondLines = groupByAncestor(second.lines)
  const shared = [...groupByAncestor(first.lines)].flatMap(([ancestorId, lines]) => {
    const others = secondLines.get(ancestorId)
    return others ? [{ ancestorId, lines, others, nearest: lines[0].ids.length + others[0].ids.length }] : []
  }).sort((left, right) => left.nearest - right.nearest)

  const found = new Map<string, KinWay>()
  let comparisons = 0
  search: for (const { ancestorId, lines, others } of shared) {
    for (const line of lines) {
      const below = new Set(line.ids.slice(0, -1))
      for (const other of others) {
        if (++comparisons > maxComparisons) {
          limited = true
          break search
        }
        const otherBelow = other.ids.slice(0, -1)
        // Treffen sich die Linien schon vorher, ist dieser Vorfahr nicht der nächste gemeinsame.
        if (otherBelow.some((id) => below.has(id))) continue
        const origin = weaker(line.origin, other.origin)
        const key = `${[...below].join(' ')}|${otherBelow.join(' ')}`
        const same = found.get(key)
        // Dieselben Linien führen auch zum anderen Elternteil; beide zusammen sind ein Weg.
        if (same && originRank[same.origin] < originRank[origin]) continue
        if (same && same.origin === origin) same.ancestors.push(ancestorId)
        else found.set(key, { first: [...below], second: otherBelow, ancestors: [ancestorId], origin })
      }
    }
  }
  return { ways: [...found.values()], limited }
}

/** Zuerst die unmittelbare Familie, dann leibliche Wege, dann Adoption und Pflege, zuletzt Angeheiratete. */
function rank({ first, second, origin, partner }: KinWay): number {
  const steps = first.length + second.length
  if (partner) return steps === 0 ? 0 : 3
  if (steps === 1 || (first.length === 1 && second.length === 1)) return 0
  return origin === 'birth' ? 1 : 2
}

function shortestChain(firstId: string, secondId: string, relationships: Relationship[]): ChainStep[] {
  const next = new Map<string, ChainStep[]>()
  const connect = (from: string, step: ChainStep): void => {
    next.set(from, [...next.get(from) ?? [], step])
  }
  for (const { type, fromPersonId, toPersonId } of relationships) {
    connect(fromPersonId, { personId: toPersonId, relation: type === 'partner' ? 'partner' : 'child' })
    connect(toPersonId, { personId: fromPersonId, relation: type === 'partner' ? 'partner' : 'parent' })
  }
  const reachedBy = new Map<string, { from?: string; step: ChainStep }>([[firstId, { step: { personId: firstId } }]])
  for (const id of reachedBy.keys()) {
    if (id === secondId) break
    for (const step of next.get(id) ?? []) {
      if (!reachedBy.has(step.personId)) reachedBy.set(step.personId, { from: id, step })
    }
  }
  const chain: ChainStep[] = []
  for (let entry = reachedBy.get(secondId); entry; entry = entry.from === undefined ? undefined : reachedBy.get(entry.from)) {
    chain.unshift(entry.step)
  }
  return chain
}

/** Alle Wege, auf denen zwei Personen verwandt oder über eine Partnerschaft verschwägert sind. */
export function findKinWays(firstId: string, secondId: string, relationships: Relationship[]): KinResult {
  if (firstId === secondId) return { ways: [], limited: false, chain: [] }
  const parents = parentsByChild(relationships)
  const [firstLine, secondLine] = [firstId, secondId].map((id) => collectKin(id, relationships, 'ancestors'))
  const blood = bloodWays(firstId, secondId, parents)
  const ways = blood.ways
  let limited = blood.limited

  for (const side of ['first', 'second'] as const) {
    const [personId, otherId] = side === 'first' ? [firstId, secondId] : [secondId, firstId]
    for (const relationship of relationships) {
      if (relationship.type !== 'partner') continue
      const { fromPersonId, toPersonId, marriage, divorce, status } = relationship
      if (fromPersonId !== personId && toPersonId !== personId) continue
      const partnerId = fromPersonId === personId ? toPersonId : fromPersonId
      // Sind beide Eltern der anderen Person oder eines ihrer Vorfahren, ist die Person selbst schon ein Vorfahr.
      const line = side === 'first' ? secondLine : firstLine
      if ([...line].some((id) => parents.get(id)?.has(personId) && parents.get(id)?.has(partnerId))) continue
      const partner: KinWay['partner'] = {
        side, personId, married: Boolean(marriage || divorce), ended: status === 'ended' || Boolean(divorce)
      }
      if (partnerId === otherId) {
        // Die beiden sind selbst Partner; einmal genügt.
        if (side === 'second') ways.push({ first: [], second: [], ancestors: [otherId], origin: 'birth', partner })
        continue
      }
      const found = side === 'first' ? bloodWays(partnerId, secondId, parents) : bloodWays(firstId, partnerId, parents)
      limited ||= found.limited
      for (const way of found.ways) {
        if (![...way.first, ...way.second, ...way.ancestors].includes(personId)) ways.push({ ...way, partner })
      }
    }
  }

  const steps = ({ first, second }: KinWay): number => first.length + second.length
  ways.sort((left, right) => rank(left) - rank(right) || steps(left) - steps(right)
    || originRank[left.origin] - originRank[right.origin])
  return { ways, limited, chain: ways.length > 0 ? [] : shortestChain(firstId, secondId, relationships) }
}
