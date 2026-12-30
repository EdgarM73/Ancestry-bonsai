import type { GedcomExportOptions, Person, Relationship } from './types'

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
