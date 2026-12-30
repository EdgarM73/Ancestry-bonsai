import { displayName } from './person-name'
import type { Person, Relationship } from './types'

/** „near“ folgt allen Beziehungen, auch Partnerschaften. */
export type KinDirection = 'ancestors' | 'descendants' | 'near'

/** Die Ausgangsperson und alle in dieser Richtung verbundenen Personen, auf Wunsch nur bis zu einer Zahl von Schritten. */
export function collectKin(
  rootId: string, relationships: Relationship[], direction: KinDirection, maxSteps = Infinity
): Set<string> {
  const next = new Map<string, string[]>()
  const connect = (from: string, to: string): void => {
    const targets = next.get(from)
    if (targets) targets.push(to)
    else next.set(from, [to])
  }
  for (const { type, fromPersonId, toPersonId } of relationships) {
    if (direction === 'near') {
      connect(fromPersonId, toPersonId)
      connect(toPersonId, fromPersonId)
    } else if (type !== 'partner') {
      if (direction === 'ancestors') connect(toPersonId, fromPersonId)
      else connect(fromPersonId, toPersonId)
    }
  }
  const found = new Set([rootId])
  let level = [rootId]
  for (let step = 0; step < maxSteps && level.length > 0; step++) {
    const following: string[] = []
    for (const id of level) {
      for (const target of next.get(id) ?? []) {
        if (found.has(target)) continue
        found.add(target)
        following.push(target)
      }
    }
    level = following
  }
  return found
}

export interface Relative {
  person: Person
  relationship: Relationship
}

export interface Family {
  parents: Relative[]
  partners: Relative[]
  children: Relative[]
  siblings: Person[]
}

/** Ein Merkmal, an dem sich Namensgleiche unterscheiden lassen, zum Beispiel „Kind von Hamfast und Bell“. */
export function describeFamily({ parents, partners, children }: Family): string {
  const [label, relatives] = parents.length > 0 ? ['Kind von', parents]
    : partners.length > 0 ? ['Partner:', partners] : ['Elternteil von', children]
  const names = relatives.slice(0, 2).map(({ person }) => displayName(person)).join(' und ')
  return names && `${label} ${names}`
}

/** Die unmittelbare Familie einer Person; Geschwister teilen mindestens ein Elternteil. */
export function familyOf(personId: string, people: Person[], relationships: Relationship[]): Family {
  const byId = new Map(people.map((person) => [person.id, person]))
  const family: Family = { parents: [], partners: [], children: [], siblings: [] }
  for (const relationship of relationships) {
    const { type, fromPersonId, toPersonId } = relationship
    if (fromPersonId !== personId && toPersonId !== personId) continue
    const person = byId.get(fromPersonId === personId ? toPersonId : fromPersonId)
    if (!person) continue
    const group = type === 'partner' ? family.partners : toPersonId === personId ? family.parents : family.children
    group.push({ person, relationship })
  }
  const parentIds = new Set(family.parents.map(({ person }) => person.id))
  const siblingIds = new Set(relationships
    .filter(({ type, fromPersonId, toPersonId }) =>
      type !== 'partner' && parentIds.has(fromPersonId) && toPersonId !== personId)
    .map(({ toPersonId }) => toPersonId))
  family.siblings = people.filter(({ id }) => siblingIds.has(id))
  return family
}
