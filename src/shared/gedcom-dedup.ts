import { withImportedIds } from './details'
import { parsePeople } from './gedcom'
import { displayName } from './person-name'
import type { GedcomDuplicateCandidate, Person, Relationship } from './types'

function nameKey(person: Person): string {
  const first = person.firstName.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
  const last = person.lastName.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
  return first || last ? `${first}\0${last}` : ''
}

export interface KnownPerson {
  personId: string
  /** Der Name in der Datei ist seit dem früheren Import unverändert. */
  unchanged: boolean
}

/** Ein früherer Import: die Originaldatei und welche ihrer Kennungen zu welcher Person wurde. */
export interface EarlierImport {
  importId?: string
  text: string
  /** „originalId“ ist die beim Import vergebene Kennung, falls die Person seither zusammengeführt wurde. */
  mapping: Array<{ sourceId: string; personId: string; originalId?: string }>
}

/**
 * Ordnet Personen anhand früherer Importe derselben Quelle zu, die neuesten zuerst.
 *
 * Kennungen wie "@I1@" kommen in beliebigen Dateien vor. Ein früherer Import gilt deshalb nur
 * dann als dieselbe Quelle, wenn die Mehrheit der gemeinsamen Kennungen auch denselben Namen
 * trägt. Verglichen wird mit der damaligen Originaldatei, damit spätere Änderungen in der App
 * die Wiedererkennung nicht verhindern.
 */
export function matchKnownPeople(imports: Iterable<EarlierImport>, incoming: Person[]): Map<string, KnownPerson> {
  const known = new Map<string, KnownPerson>()
  for (const { text, mapping } of imports) {
    const previousNames = new Map(parsePeople(text).map((person) => [person.id, nameKey(person)]))
    let comparable = 0
    let matching = 0
    for (const person of incoming) {
      const name = nameKey(person)
      const previousName = previousNames.get(person.id)
      if (!name || !previousName) continue
      comparable++
      if (name === previousName) matching++
    }
    if (matching * 2 <= comparable) continue

    const personIds = new Map(mapping.map((entry) => [entry.sourceId, entry.personId]))
    for (const person of incoming) {
      const personId = personIds.get(person.id)
      if (!personId || known.has(person.id)) continue
      known.set(person.id, { personId, unchanged: previousNames.get(person.id) === nameKey(person) })
    }
    if (known.size === incoming.length) break
  }
  return known
}

export function findDuplicateCandidates(
  incoming: Person[],
  existing: Person[],
  known: Map<string, KnownPerson> = new Map()
): GedcomDuplicateCandidate[] {
  const existingById = new Map(existing.map((person) => [person.id, person]))
  const existingByName = new Map<string, Person[]>()
  for (const person of existing) {
    const key = nameKey(person)
    if (!key) continue
    const matches = existingByName.get(key) ?? []
    matches.push(person)
    existingByName.set(key, matches)
  }
  return incoming.flatMap((person) => {
    const sameName = existingByName.get(nameKey(person)) ?? []
    const previous = known.get(person.id)
    const knownPerson = previous && existingById.get(previous.personId)
    const candidates = knownPerson
      ? [knownPerson, ...sameName.filter((candidate) => candidate.id !== knownPerson.id)]
      : sameName
    if (candidates.length === 0) return []
    return [{
      sourceId: person.id,
      sourceName: displayName(person),
      candidates,
      ...(knownPerson && previous.unchanged ? { suggestedPersonId: knownPerson.id } : {})
    }]
  })
}

export function prepareImportPeople(
  incoming: Person[],
  existing: Person[],
  relationships: Relationship[],
  choices: Record<string, string>,
  existingRelationships: Relationship[] = [],
  known: Map<string, KnownPerson> = new Map()
): {
  people: Person[]
  relationships: Relationship[]
  mapping: Array<{ sourceId: string; personId: string }>
  linkedPeople: number
  skippedRelationships: number
} {
  const candidates = new Map(findDuplicateCandidates(incoming, existing, known).map((item) => [item.sourceId, item]))
  const mapping = new Map<string, string>()
  const people: Person[] = []
  let linkedPeople = 0
  for (const person of incoming) {
    const possible = candidates.get(person.id)
    const choice = choices[person.id]
    if (possible && !choice) throw new Error('Bitte für jede mögliche Dublette eine Entscheidung treffen.')
    if (choice && choice !== 'new') {
      if (!possible?.candidates.some((candidate) => candidate.id === choice)) {
        throw new Error('Eine Dublettenentscheidung ist ungültig oder veraltet. Bitte erneut prüfen.')
      }
      mapping.set(person.id, choice)
      linkedPeople++
    } else {
      const id = crypto.randomUUID()
      mapping.set(person.id, id)
      people.push(withImportedIds(id, { ...person, id }))
    }
  }
  const keys = new Set(existingRelationships.map(relationshipKey))
  const linkedPairs = new Set(existingRelationships.map(pairKey))
  const mappedRelationships: Relationship[] = []
  const mappedByKey = new Map<string, Relationship>()
  let skippedRelationships = 0
  for (const relationship of relationships) {
    const fromPersonId = mapping.get(relationship.fromPersonId)
    const toPersonId = mapping.get(relationship.toPersonId)
    if (!fromPersonId || !toPersonId) {
      throw new Error('Eine Familienbeziehung verweist auf eine nicht vorhandene Person.')
    }
    if (fromPersonId === toPersonId) {
      throw new Error('Eine Dublettenentscheidung würde eine Beziehung zu derselben Person erzeugen.')
    }
    const mapped = { ...relationship, id: crypto.randomUUID(), fromPersonId, toPersonId }
    const key = relationshipKey(mapped)
    // Sind beide schon anders verbunden, wurde die Art in der App geändert; das gilt weiter.
    if (keys.has(key) || linkedPairs.has(pairKey(mapped))) {
      skippedRelationships++
      // Dasselbe Paar kann in der Datei auf mehrere Familien verteilt sein.
      const earlier = mappedByKey.get(key)
      if (earlier) {
        earlier.marriage ??= mapped.marriage
        earlier.divorce ??= mapped.divorce
        earlier.notes ??= mapped.notes
        if (relationship.events) {
          earlier.events = [
            ...earlier.events ?? [], ...withImportedIds(earlier.id, { events: relationship.events }).events!
          ]
        }
      }
    } else {
      keys.add(key)
      const imported = withImportedIds(mapped.id, mapped)
      mappedByKey.set(key, imported)
      mappedRelationships.push(imported)
    }
  }
  return {
    people,
    relationships: mappedRelationships,
    mapping: [...mapping].map(([sourceId, personId]) => ({ sourceId, personId })),
    linkedPeople,
    skippedRelationships
  }
}

function pairKey({ fromPersonId, toPersonId }: Relationship): string {
  return JSON.stringify([fromPersonId, toPersonId].sort())
}

function relationshipKey(relationship: Relationship): string {
  const endpoints = [relationship.fromPersonId, relationship.toPersonId]
  if (relationship.type === 'partner') endpoints.sort()
  return JSON.stringify([relationship.type, ...endpoints])
}
