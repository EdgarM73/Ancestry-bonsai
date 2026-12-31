import type { Origin } from './kin-ways'
import { yearOf } from './person-search'
import type { Person, Relationship } from './types'

type OtherOrigin = Exclude<Origin, 'birth'>

export interface ListPartner {
  personId: string
  relationship: Relationship
  /** Nummer des Eintrags, bei dem diese Person ausführlich steht. */
  see?: string
}

export interface ListEntry {
  /** Kekule-Nummer oder Gliederung wie „1.2.1“. */
  number: string
  personId: string
  /** 0 für die Ausgangsperson. */
  generation: number
  origin?: OtherOrigin
  /** Nummer des ausführlichen Eintrags; dieser hier endet dann. */
  see?: string
  partners: ListPartner[]
  /** Ahnenliste: erfasste Eltern ohne eigene Nummer. */
  otherParentIds: string[]
  /** Nachkommenliste: der andere Elternteil, wenn er sonst nicht eindeutig wäre. */
  coParentIds: string[]
}

export interface PersonList {
  entries: ListEntry[]
  /** Weitere Generationen sind erfasst. */
  limited: boolean
  /** Mindestens eine Linie endet an einer weggelassenen Person. */
  cut: boolean
}

export interface FamilyUnit {
  partnerId?: string
  relationship?: Relationship
  children: Array<{ personId: string; origin?: OtherOrigin }>
}

interface Link { personId: string; origin: Origin }

const origins: Partial<Record<Relationship['type'], Origin>> = {
  parent_child: 'birth', adoptive_parent_child: 'adoptive', foster_parent_child: 'foster'
}
const originOrder: Origin[] = ['birth', 'adoptive', 'foster']
const special = (origin: Origin): OtherOrigin | undefined => origin === 'birth' ? undefined : origin

/** Eltern, Kinder und Partner je Person, in der Reihenfolge der Eintragung. */
export class Kin {
  readonly byId: Map<string, Person>
  private readonly parents = new Map<string, Link[]>()
  private readonly children = new Map<string, Link[]>()
  private readonly partners = new Map<string, ListPartner[]>()

  constructor(people: Person[], relationships: Relationship[]) {
    this.byId = new Map(people.map((person) => [person.id, person]))
    for (const relationship of relationships) {
      const { type, fromPersonId, toPersonId } = relationship
      if (!this.byId.has(fromPersonId) || !this.byId.has(toPersonId)) continue
      const origin = origins[type]
      if (origin) {
        this.connect(this.parents, toPersonId, { personId: fromPersonId, origin })
        this.connect(this.children, fromPersonId, { personId: toPersonId, origin })
      } else {
        this.partners.set(fromPersonId, [...this.partnersOf(fromPersonId), { personId: toPersonId, relationship }])
        this.partners.set(toPersonId, [...this.partnersOf(toPersonId), { personId: fromPersonId, relationship }])
      }
    }
  }

  /** Dasselbe Paar kann leiblich und durch Adoption verbunden sein; es zählt der engste Zusammenhang. */
  private connect(map: Map<string, Link[]>, from: string, link: Link): void {
    const links = map.get(from) ?? []
    const known = links.find(({ personId }) => personId === link.personId)
    if (!known) map.set(from, [...links, link])
    else if (originOrder.indexOf(link.origin) < originOrder.indexOf(known.origin)) known.origin = link.origin
  }

  parentsOf(id: string): Link[] {
    return this.parents.get(id) ?? []
  }

  partnersOf(id: string): ListPartner[] {
    return this.partners.get(id) ?? []
  }

  /** Nach Geburtsjahr, ohne Jahr am Ende. */
  childrenOf(id: string): Link[] {
    const year = ({ personId }: Link): number => yearOf(this.byId.get(personId)!.birthDate) ?? 10000
    return [...this.children.get(id) ?? []].sort((left, right) => year(left) - year(right))
  }

  /** Vater und Mutter; ohne eindeutiges Geschlecht entscheidet die Reihenfolge der Eintragung. */
  parentPair(childId: string): { pair: [Link?, Link?]; others: Link[] } {
    const all = this.parentsOf(childId)
    const birth = all.filter(({ origin }) => origin === 'birth')
    const rest = birth.length > 0 ? birth : [...all]
    const take = (matches: (link: Link) => boolean): Link | undefined => {
      const index = rest.findIndex(matches)
      return index < 0 ? undefined : rest.splice(index, 1)[0]
    }
    const hasSex = (sex: string) => ({ personId }: Link): boolean => this.byId.get(personId)!.sex === sex
    let father = take(hasSex('M'))
    let mother = take(hasSex('F'))
    father ??= take(() => true)
    mother ??= take(() => true)
    return { pair: [father, mother], others: all.filter((link) => link !== father && link !== mother) }
  }
}

const isVisible = (hidden: Set<string>) => ({ personId }: { personId: string }): boolean => !hidden.has(personId)

/**
 * Ahnen nach Kekule: Vater doppelte Nummer, Mutter eins mehr. Wer auf mehreren Linien vorkommt, steht unter der
 * kleinsten Nummer. „hidden“ nennt Personen, die weggelassen werden; ihre Linie endet dort.
 */
export function listAncestors(
  rootId: string, people: Person[], relationships: Relationship[], generations: number, hidden: Set<string>
): PersonList {
  const kin = new Kin(people, relationships)
  const list: PersonList = { entries: [], limited: false, cut: false }
  if (!kin.byId.has(rootId) || hidden.has(rootId)) return list
  const visible = isVisible(hidden)
  const numberOf = new Map<string, string>()
  const shownPartnerships = new Set<string>()
  let level: Array<{ link: Link; number: bigint }> = [{ link: { personId: rootId, origin: 'birth' }, number: 1n }]
  for (let generation = 0; level.length > 0; generation++) {
    const following: typeof level = []
    for (const { link: { personId, origin }, number } of level) {
      const see = numberOf.get(personId)
      const entry: ListEntry = {
        number: String(number), personId, generation, origin: special(origin), see, partners: [], otherParentIds: [], coParentIds: []
      }
      list.entries.push(entry)
      if (see) continue
      numberOf.set(personId, entry.number)
      entry.partners = kin.partnersOf(personId).filter(visible)
        .filter(({ relationship }) => !shownPartnerships.has(relationship.id))
      for (const { relationship } of entry.partners) shownPartnerships.add(relationship.id)
      const { pair, others } = kin.parentPair(personId)
      entry.otherParentIds = others.filter(visible).map((parent) => parent.personId)
      pair.forEach((parent, index) => {
        if (!parent) return
        if (!visible(parent)) list.cut = true
        else if (generation >= generations) list.limited = true
        else following.push({ link: parent, number: number * 2n + BigInt(index) })
      })
    }
    level = following
  }
  return list
}

interface Branch {
  entry: ListEntry
  children: Branch[]
}

/** Nachkommen in Gliederung 1, 1.1, 1.1.1. Wer mehrfach vorkommt, steht in der frühesten Generation ausführlich. */
export function listDescendants(
  rootId: string, people: Person[], relationships: Relationship[], generations: number, hidden: Set<string>
): PersonList {
  const kin = new Kin(people, relationships)
  const list: PersonList = { entries: [], limited: false, cut: false }
  if (!kin.byId.has(rootId) || hidden.has(rootId)) return list
  const visible = isVisible(hidden)
  const numberOf = new Map<string, string>()
  const branch = (number: string, { personId, origin }: Link, generation: number, coParentIds: string[]): Branch => {
    const see = numberOf.get(personId)
    if (!see) numberOf.set(personId, number)
    return {
      entry: { number, personId, generation, origin: special(origin), see, partners: [], otherParentIds: [], coParentIds },
      children: []
    }
  }
  const root = branch('1', { personId: rootId, origin: 'birth' }, 0, [])
  let level = [root]
  while (level.length > 0) {
    const following: Branch[] = []
    for (const { entry, children } of level) {
      if (entry.see) continue
      entry.partners = kin.partnersOf(entry.personId).filter(visible).map((partner) => ({ ...partner }))
      const all = kin.childrenOf(entry.personId)
      const shown = all.filter(visible)
      if (shown.length < all.length) list.cut = true
      if (entry.generation >= generations) {
        if (shown.length > 0) list.limited = true
        continue
      }
      const coParents = shown.map(({ personId, origin }) => kin.parentsOf(personId).filter(visible)
        .filter((parent) => parent.origin === origin && parent.personId !== entry.personId).map((parent) => parent.personId))
      const candidates = new Set([...entry.partners.map(({ personId }) => personId), ...coParents.flat()])
      const clear = candidates.size <= 1 && entry.partners.length === candidates.size
      shown.forEach((child, index) => children.push(
        branch(`${entry.number}.${index + 1}`, child, entry.generation + 1, clear ? [] : coParents[index])))
      following.push(...children)
    }
    level = following
  }

  // Erst jetzt stehen alle Nummern fest. Ein Stapel statt Rekursion, falls eine Linie sehr lang ist.
  const partnerAt = new Map<string, string>()
  const stack = [root]
  for (let next = stack.pop(); next; next = stack.pop()) {
    const { entry, children } = next
    list.entries.push(entry)
    for (const partner of entry.partners) {
      partner.see = numberOf.get(partner.personId) ?? partnerAt.get(partner.personId)
      if (!partner.see) partnerAt.set(partner.personId, entry.number)
    }
    stack.push(...children.reverse())
  }
  return list
}

/** Die Familien einer Person: je Partner oder anderem Elternteil eine, Kinder ohne zweiten Elternteil zuletzt. */
export function familyUnits(
  personId: string, people: Person[], relationships: Relationship[], hidden: Set<string>
): FamilyUnit[] {
  const kin = new Kin(people, relationships)
  const visible = isVisible(hidden)
  const units: FamilyUnit[] = kin.partnersOf(personId).filter(visible)
    .map((partner) => ({ partnerId: partner.personId, relationship: partner.relationship, children: [] }))
  const alone: FamilyUnit = { children: [] }
  for (const child of kin.childrenOf(personId).filter(visible)) {
    const others = kin.parentsOf(child.personId).filter(visible).filter((parent) => parent.personId !== personId)
    const other = others.find(({ origin }) => origin === child.origin) ?? others[0]
    let unit = other ? units.find(({ partnerId }) => partnerId === other.personId) : alone
    if (!unit) units.push(unit = { partnerId: other.personId, children: [] })
    unit.children.push({ personId: child.personId, origin: special(child.origin) })
  }
  return alone.children.length > 0 || units.length === 0 ? [...units, alone] : units
}

export function partnersOf(personId: string, people: Person[], relationships: Relationship[], hidden: Set<string>): ListPartner[] {
  return new Kin(people, relationships).partnersOf(personId).filter(isVisible(hidden))
}

/** Die Eltern für das Familienblatt, Vater zuerst. */
export function parentIdsOf(personId: string, people: Person[], relationships: Relationship[], hidden: Set<string>): string[] {
  const { pair, others } = new Kin(people, relationships).parentPair(personId)
  return [...pair, ...others].filter((link) => link !== undefined).filter(isVisible(hidden)).map((link) => link.personId)
}
