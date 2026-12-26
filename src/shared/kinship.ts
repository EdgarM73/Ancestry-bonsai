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

/** Ob jemand über Eltern-Kind-Beziehungen sein eigener Vorfahr wäre. */
export function hasAncestryCycle(relationships: Relationship[]): boolean {
  const children = new Map<string, string[]>()
  const openParents = new Map<string, number>()
  for (const { type, fromPersonId, toPersonId } of relationships) {
    if (type === 'partner') continue
    children.set(fromPersonId, [...children.get(fromPersonId) ?? [], toPersonId])
    openParents.set(fromPersonId, openParents.get(fromPersonId) ?? 0)
    openParents.set(toPersonId, (openParents.get(toPersonId) ?? 0) + 1)
  }
  // Wer keine offenen Eltern mehr hat, scheidet aus; in einem Kreis bleiben alle übrig.
  const done = [...openParents].filter(([, count]) => count === 0).map(([id]) => id)
  for (const id of done) {
    for (const child of children.get(id) ?? []) {
      const count = openParents.get(child)! - 1
      openParents.set(child, count)
      if (count === 0) done.push(child)
    }
  }
  return done.length < openParents.size
}
