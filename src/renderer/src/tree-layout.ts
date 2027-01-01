import { defaultFanGenerations } from '../../shared/fan-chart'
import { collectKin } from '../../shared/kinship'
import type { KinDirection } from '../../shared/kinship'
import type { Person, Relationship } from '../../shared/types'

export const cardWidth = 150
export const cardHeight = 72
/** Mit Porträts neben dem Namen. */
export const portraitCardWidth = 206
const partnerGap = 28
const unitGap = 32
const componentGap = 96
const laneHeight = 12
const gapAboveLanes = 28
const gapBelowLanes = 22
const partnerDip = 14

export interface TreeNode {
  person: Person
  x: number
  y: number
}

export interface TreeLine {
  id: string
  path: string
  type: Relationship['type']
  personIds: string[]
}

export interface TreeLayout {
  width: number
  height: number
  nodes: TreeNode[]
  lines: TreeLine[]
  cardWidth: number
  /** Oberkante des Bereichs mit Personen ohne sichtbare Beziehung. */
  unconnectedY?: number
}

/** Personen, die nebeneinander stehen: Paare oder Ketten aus mehreren Partnerschaften. */
interface Unit {
  members: string[]
  generation: number
  x: number
  cardWidth: number
}

/** Gemeinsame Kinder derselben Eltern in derselben Generation. */
interface Family {
  type: Relationship['type']
  parents: string[]
  parentUnit: Unit
  children: string[]
}

interface Link {
  family: Family
  child: string
  childUnit: Unit
}

function unitWidth(unit: Unit): number {
  return unit.members.length * (unit.cardWidth + partnerGap) - partnerGap
}

function memberCenter(unit: Unit, id: string): number {
  return unit.x + unit.members.indexOf(id) * (unit.cardWidth + partnerGap) + unit.cardWidth / 2
}

function familyCenter(family: Family): number {
  const centers = family.parents.map((id) => memberCenter(family.parentUnit, id))
  return (Math.min(...centers) + Math.max(...centers)) / 2
}

function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key)
  if (value === undefined) {
    value = create()
    map.set(key, value)
  }
  return value
}

function buildUnits(ids: string[], relationships: Relationship[]): Map<string, Unit> {
  const neighbours = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]))
  const connect = (left: string, right: string): void => {
    neighbours.get(left)!.add(right)
    neighbours.get(right)!.add(left)
  }
  const birthParents = new Map<string, string[]>()
  for (const relationship of relationships) {
    if (relationship.type === 'partner') connect(relationship.fromPersonId, relationship.toPersonId)
    if (relationship.type === 'parent_child') {
      getOrCreate(birthParents, relationship.toPersonId, () => []).push(relationship.fromPersonId)
    }
  }
  // Eltern eines gemeinsamen Kindes gehören auch ohne erfasste Partnerschaft nebeneinander.
  for (const parents of birthParents.values()) {
    if (parents.length === 2) connect(parents[0], parents[1])
  }

  const unitOf = new Map<string, Unit>()
  // Mit den Enden einer Kette beginnen, damit Partner möglichst direkt nebeneinander stehen.
  const byDegree = [...ids].sort((left, right) => neighbours.get(left)!.size - neighbours.get(right)!.size)
  for (const start of byDegree) {
    if (unitOf.has(start)) continue
    const unit: Unit = { members: [], generation: 0, x: 0, cardWidth }
    const stack = [start]
    while (stack.length > 0) {
      const id = stack.pop()!
      if (unitOf.has(id)) continue
      unitOf.set(id, unit)
      unit.members.push(id)
      stack.push(...[...neighbours.get(id)!].reverse())
    }
  }
  return unitOf
}

function assignGenerations(units: Unit[], links: Link[]): void {
  const children = new Map<Unit, Set<Unit>>(units.map((unit) => [unit, new Set()]))
  for (const link of links) children.get(link.family.parentUnit)!.add(link.childUnit)

  // Kreise (z. B. fehlerhafte Daten) auftrennen, damit die Berechnung immer endet.
  const state = new Map<Unit, 'open' | 'done'>()
  const topological: Unit[] = []
  const visit = (unit: Unit): void => {
    state.set(unit, 'open')
    for (const child of [...children.get(unit)!]) {
      if (state.get(child) === 'open') children.get(unit)!.delete(child)
      else if (!state.has(child)) visit(child)
    }
    state.set(unit, 'done')
    topological.unshift(unit)
  }
  for (const unit of units) if (!state.has(unit)) visit(unit)

  const parents = new Map<Unit, Unit[]>(units.map((unit) => [unit, []]))
  for (const [unit, targets] of children) for (const child of targets) parents.get(child)!.push(unit)

  // Generationen von einer Person aus zählen; so stehen auch eingeheiratete Familien richtig.
  const seen = new Set<Unit>([units[0]])
  units[0].generation = 0
  const queue = [units[0]]
  for (const unit of queue) {
    const step = (next: Unit, generation: number): void => {
      if (seen.has(next)) return
      seen.add(next)
      next.generation = generation
      queue.push(next)
    }
    for (const child of children.get(unit)!) step(child, unit.generation + 1)
    for (const parent of parents.get(unit)!) step(parent, unit.generation - 1)
  }
  // Bei Ehen zwischen Generationen müssen Kinder trotzdem unter allen Eltern stehen.
  for (const unit of topological) {
    for (const parent of parents.get(unit)!) {
      unit.generation = Math.max(unit.generation, parent.generation + 1)
    }
  }
  for (const unit of units) {
    const targets = [...children.get(unit)!]
    if (parents.get(unit)!.length === 0 && targets.length > 0) {
      unit.generation = Math.min(...targets.map((child) => child.generation)) - 1
    }
  }
  const first = Math.min(...units.map((unit) => unit.generation))
  for (const unit of units) unit.generation -= first
}

/** Setzt eine Zeile so nah wie möglich an die Wunschpositionen, ohne Überlappung. */
function placeRow(row: Unit[], desired: Map<Unit, { x: number; weight: number }>): void {
  const blocks: Array<{ sum: number; weight: number; count: number }> = []
  const offsets: number[] = []
  let offset = 0
  for (const unit of row) {
    offsets.push(offset)
    const target = desired.get(unit)!
    let block = { sum: (target.x - offset) * target.weight, weight: target.weight, count: 1 }
    offset += unitWidth(unit) + unitGap
    while (blocks.length > 0) {
      const previous = blocks[blocks.length - 1]
      if (previous.sum / previous.weight <= block.sum / block.weight) break
      blocks.pop()
      block = {
        sum: previous.sum + block.sum,
        weight: previous.weight + block.weight,
        count: previous.count + block.count
      }
    }
    blocks.push(block)
  }
  let index = 0
  for (const block of blocks) {
    for (let count = 0; count < block.count; count++, index++) {
      row[index].x = block.sum / block.weight + offsets[index]
    }
  }
}

function arrange(units: Unit[], links: Link[]): Unit[][] {
  const toParents = new Map<Unit, Link[]>(units.map((unit) => [unit, []]))
  const toChildren = new Map<Unit, Link[]>(units.map((unit) => [unit, []]))
  for (const link of links) {
    toParents.get(link.childUnit)!.push(link)
    toChildren.get(link.family.parentUnit)!.push(link)
  }

  // Startreihenfolge: Verwandte nacheinander besuchen, damit Familien zusammenbleiben.
  const rows: Unit[][] = Array.from(
    { length: Math.max(...units.map((unit) => unit.generation)) + 1 }, () => []
  )
  const seen = new Set<Unit>()
  const visit = (unit: Unit): void => {
    if (seen.has(unit)) return
    seen.add(unit)
    rows[unit.generation].push(unit)
    for (const link of toChildren.get(unit)!) visit(link.childUnit)
    for (const link of toParents.get(unit)!) visit(link.family.parentUnit)
  }
  for (const unit of [...units].sort((left, right) => left.generation - right.generation)) visit(unit)
  for (const row of rows) {
    placeRow(row, new Map(row.map((unit) => [unit, { x: 0, weight: 1 }])))
  }

  const settle = (row: Unit[], up: boolean, down: boolean, reorder: boolean): void => {
    const desired = new Map(row.map((unit) => {
      const wishes = [
        ...(up ? toParents.get(unit)! : []).map((link) =>
          familyCenter(link.family) - (memberCenter(unit, link.child) - unit.x)),
        ...(down ? toChildren.get(unit)! : []).map((link) =>
          memberCenter(link.childUnit, link.child) - (familyCenter(link.family) - unit.x))
      ]
      return [unit, wishes.length > 0
        ? { x: wishes.reduce((sum, wish) => sum + wish, 0) / wishes.length, weight: wishes.length }
        : { x: unit.x, weight: 0.01 }] as const
    }))
    if (reorder) {
      row.sort((left, right) =>
        desired.get(left)!.x + unitWidth(left) / 2 - desired.get(right)!.x - unitWidth(right) / 2)
    }
    placeRow(row, desired)
  }

  // Partner so herum stellen, dass jeder näher bei den eigenen Eltern steht.
  const orient = (unit: Unit): void => {
    if (unit.members.length < 2) return
    const cost = (): number => toParents.get(unit)!.reduce((sum, link) =>
      sum + Math.abs(familyCenter(link.family) - memberCenter(unit, link.child)), 0)
    const before = cost()
    unit.members.reverse()
    if (cost() >= before) unit.members.reverse()
  }

  const score = (): number => {
    let crossings = 0
    let length = 0
    const ends = links.map((link) => ({
      top: familyCenter(link.family),
      bottom: memberCenter(link.childUnit, link.child),
      from: link.family.parentUnit.generation,
      to: link.childUnit.generation
    }))
    for (const [index, left] of ends.entries()) {
      length += Math.abs(left.top - left.bottom)
      for (let other = index + 1; other < ends.length; other++) {
        const right = ends[other]
        if (left.from === right.from && left.to === right.to
          && (left.top - right.top) * (left.bottom - right.bottom) < 0) crossings++
      }
    }
    return crossings * 1000 + length
  }
  const snapshot = () => ({
    score: score(),
    rows: rows.map((row) => row.map((unit) => ({ unit, x: unit.x, members: [...unit.members] })))
  })

  let best = snapshot()
  for (let round = 0; round < 24; round++) {
    for (const row of rows) {
      row.forEach(orient)
      settle(row, true, false, true)
    }
    for (const row of [...rows].reverse()) settle(row, false, true, true)
    const current = snapshot()
    if (current.score < best.score) best = current
  }
  best.rows.forEach((row, index) => {
    rows[index] = row.map((entry) => {
      entry.unit.x = entry.x
      entry.unit.members = entry.members
      return entry.unit
    })
  })
  for (let round = 0; round < 24; round++) {
    for (const row of rows) settle(row, true, true, false)
    for (const row of [...rows].reverse()) settle(row, true, true, false)
  }
  return rows
}

/** Verteilt waagerechte Linien auf Spuren, damit sich verschiedene Familien nicht überdecken. */
function assignLanes(families: Family[], unitOf: Map<string, Unit>): Map<Family, number> {
  const spans = families.map((family) => {
    const points = [familyCenter(family), ...family.children.map((id) => memberCenter(unitOf.get(id)!, id))]
    return { family, from: Math.min(...points), to: Math.max(...points) }
  }).sort((left, right) => left.from - right.from)
  const laneEnds: number[] = []
  const lanes = new Map<Family, number>()
  for (const span of spans) {
    let lane = laneEnds.findIndex((end) => end + 8 < span.from)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = span.to
    lanes.set(span.family, lane)
  }
  return lanes
}

export function layoutFamilyTree(people: Person[], allRelationships: Relationship[], nodeWidth = cardWidth): TreeLayout {
  const personById = new Map(people.map((person) => [person.id, person]))
  const relationships = allRelationships.filter((relationship) =>
    relationship.fromPersonId !== relationship.toPersonId
    && personById.has(relationship.fromPersonId) && personById.has(relationship.toPersonId))
  const unitOf = buildUnits([...personById.keys()], relationships)
  for (const unit of unitOf.values()) unit.cardWidth = nodeWidth

  const parentsOf = new Map<string, { child: string; type: Relationship['type']; unit: Unit; parents: string[] }>()
  for (const { type, fromPersonId, toPersonId } of relationships) {
    if (type === 'partner') continue
    const unit = unitOf.get(fromPersonId)!
    // Elternteil und Kind zugleich als Partner erfasst: nicht als Generation darstellbar.
    if (unit === unitOf.get(toPersonId)) continue
    const key = JSON.stringify([toPersonId, type, unit.members[0]])
    const entry = getOrCreate(parentsOf, key, () => ({ child: toPersonId, type, unit, parents: [] }))
    if (!entry.parents.includes(fromPersonId)) entry.parents.push(fromPersonId)
  }
  const allFamilies = new Map<string, Family>()
  const allLinks: Link[] = []
  for (const { child, type, unit, parents } of parentsOf.values()) {
    const family = getOrCreate(allFamilies, JSON.stringify([type, ...parents.sort()]), () => ({
      type, parents, parentUnit: unit, children: []
    }))
    family.children.push(child)
    allLinks.push({ family, child, childUnit: unitOf.get(child)! })
  }

  const unitNeighbours = new Map<Unit, Set<Unit>>([...unitOf.values()].map((unit) => [unit, new Set()]))
  for (const link of allLinks) {
    unitNeighbours.get(link.family.parentUnit)!.add(link.childUnit)
    unitNeighbours.get(link.childUnit)!.add(link.family.parentUnit)
  }
  const components: Unit[][] = []
  const seen = new Set<Unit>()
  for (const start of unitNeighbours.keys()) {
    if (seen.has(start)) continue
    seen.add(start)
    const component = [start]
    for (const unit of component) {
      for (const next of unitNeighbours.get(unit)!) {
        if (!seen.has(next)) {
          seen.add(next)
          component.push(next)
        }
      }
    }
    components.push(component)
  }
  const size = (component: Unit[]): number =>
    component.reduce((sum, unit) => sum + unit.members.length, 0)
  const connected = components.filter((component) => size(component) > 1)
    .sort((left, right) => size(right) - size(left))
  const single = components.filter((component) => size(component) === 1)

  const nodes: TreeNode[] = []
  const lines: TreeLine[] = []
  let width = 0
  let height = 0

  for (const units of connected) {
    const members = new Set(units)
    const links = allLinks.filter((link) => members.has(link.childUnit))
    assignGenerations(units, links)
    const rows = arrange(units, links)
    const left = Math.min(...units.map((unit) => unit.x))
    const startX = width > 0 ? width + componentGap : 0
    for (const unit of units) unit.x += startX - left

    // Geschwister können bei Ehen zwischen Generationen in verschiedenen Zeilen stehen.
    const familiesByRow = rows.map(() => new Map<Family, Family>())
    for (const link of links) {
      getOrCreate(familiesByRow[link.childUnit.generation], link.family, () => ({
        ...link.family, children: []
      })).children.push(link.child)
    }
    const rowY: number[] = []
    let y = 0
    const lanesByRow = familiesByRow.map((families, generation) => {
      const lanes = assignLanes([...families.values()], unitOf)
      const laneCount = lanes.size > 0 ? Math.max(...lanes.values()) + 1 : 0
      if (generation > 0) y += gapAboveLanes + laneCount * laneHeight + gapBelowLanes
      rowY.push(y)
      y += cardHeight
      return { lanes, laneCount }
    })

    for (const unit of units) {
      for (const id of unit.members) {
        nodes.push({
          person: personById.get(id)!,
          x: memberCenter(unit, id) - nodeWidth / 2,
          y: rowY[unit.generation]
        })
      }
    }
    lanesByRow.forEach(({ lanes, laneCount }, generation) => {
      for (const [family, lane] of lanes) {
        const top = rowY[family.parentUnit.generation]
        const positions = family.parents.map((id) => family.parentUnit.members.indexOf(id))
        const distance = Math.max(...positions) - Math.min(...positions)
        const startY = top + (distance === 0
          ? cardHeight : distance === 1 ? cardHeight / 2 : cardHeight + partnerDip)
        const childY = rowY[generation]
        const laneY = childY - gapBelowLanes - (laneCount - 1 - lane) * laneHeight
        const center = familyCenter(family)
        const childCenters = family.children.map((id) => memberCenter(unitOf.get(id)!, id))
        lines.push({
          id: JSON.stringify([family.type, generation, ...family.parents]),
          type: family.type,
          personIds: [...family.parents, ...family.children],
          path: `M${center} ${startY}V${laneY}`
            + `M${Math.min(center, ...childCenters)} ${laneY}H${Math.max(center, ...childCenters)}`
            + childCenters.map((x) => `M${x} ${laneY}V${childY}`).join('')
        })
      }
    })
    for (const relationship of relationships) {
      const unit = unitOf.get(relationship.fromPersonId)!
      if (!members.has(unit) || unit !== unitOf.get(relationship.toPersonId)) continue
      const centers = [relationship.fromPersonId, relationship.toPersonId]
        .map((id) => memberCenter(unit, id)).sort((a, b) => a - b)
      const top = rowY[unit.generation]
      const adjacent = centers[1] - centers[0] <= nodeWidth + partnerGap
      lines.push({
        id: relationship.id,
        type: relationship.type,
        personIds: [relationship.fromPersonId, relationship.toPersonId],
        path: adjacent
          ? `M${centers[0] + nodeWidth / 2} ${top + cardHeight / 2}H${centers[1] - nodeWidth / 2}`
          : `M${centers[0]} ${top + cardHeight}v${partnerDip}H${centers[1]}v${-partnerDip}`
      })
    }
    width = Math.max(...units.map((unit) => unit.x + unitWidth(unit)))
    height = Math.max(height, y)
  }

  if (single.length === 0) return { width, height, nodes, lines, cardWidth: nodeWidth }

  const unconnectedY = height > 0 ? height + componentGap : 0
  const columnWidth = nodeWidth + unitGap
  const columns = Math.min(single.length, Math.max(5, Math.floor((width + unitGap) / columnWidth)))
  single.forEach(([unit], index) => {
    nodes.push({
      person: personById.get(unit.members[0])!,
      x: (index % columns) * columnWidth,
      y: unconnectedY + Math.floor(index / columns) * (cardHeight + unitGap)
    })
  })
  return {
    width: Math.max(width, columns * columnWidth - unitGap),
    height: unconnectedY + Math.ceil(single.length / columns) * (cardHeight + unitGap) - unitGap,
    nodes,
    lines,
    cardWidth: nodeWidth,
    unconnectedY
  }
}

/** Personen in der Reihenfolge ihrer Verwandtschaftsnähe zu einer Ausgangsperson. */
export function peopleByProximity(
  people: Person[], relationships: Relationship[], startId: string | null
): Person[] {
  const personById = new Map(people.map((person) => [person.id, person]))
  const neighbours = new Map<string, string[]>()
  for (const { fromPersonId, toPersonId } of relationships) {
    getOrCreate(neighbours, fromPersonId, () => []).push(toPersonId)
    getOrCreate(neighbours, toPersonId, () => []).push(fromPersonId)
  }
  const ordered = new Set<string>()
  for (const start of [...(startId ? [startId] : []), ...personById.keys()]) {
    if (ordered.has(start) || !personById.has(start)) continue
    ordered.add(start)
    const queue = [start]
    for (const id of queue) {
      for (const next of neighbours.get(id) ?? []) {
        if (personById.has(next) && !ordered.has(next)) {
          ordered.add(next)
          queue.push(next)
        }
      }
    }
  }
  return [...ordered].map((id) => personById.get(id)!)
}

/**
 * Personen, die beim Ausblenden eines Zweigs verschwinden: die Nachkommen und alle, die nur
 * über sie mit der Ausgangsperson verbunden sind (z. B. deren Partner und Schwiegereltern).
 */
export function collectHiddenBranch(
  rootId: string, descendants: Set<string>, relationships: Relationship[]
): Set<string> {
  const reach = (blocked: Set<string>): Set<string> => {
    const reached = new Set([rootId])
    const neighbours = new Map<string, string[]>()
    for (const { fromPersonId, toPersonId } of relationships) {
      if (blocked.has(fromPersonId) || blocked.has(toPersonId)) continue
      getOrCreate(neighbours, fromPersonId, () => []).push(toPersonId)
      getOrCreate(neighbours, toPersonId, () => []).push(fromPersonId)
    }
    for (const id of reached) for (const next of neighbours.get(id) ?? []) reached.add(next)
    return reached
  }
  const remaining = reach(new Set([...descendants].filter((id) => id !== rootId)))
  return new Set([...reach(new Set())].filter((id) => !remaining.has(id)))
}

export interface TreeState {
  mode: 'all' | KinDirection | 'fan'
  /** 0 zeigt alle Generationen oder Schritte. */
  steps: number
  collapsedRootId: string | null
  /** Mitte des Fächers; ohne Angabe die ausgewählte Person. */
  centerId?: string
}

/** Zu Beginn gezeigte Schritte oder Generationen einer Ansicht. */
export const firstSteps = (mode: TreeState['mode']): number => mode === 'near' ? 2 : mode === 'fan' ? defaultFanGenerations : 0

/** Die Person in der Mitte; fehlt sie inzwischen, tritt die ausgewählte an ihre Stelle. */
export function findCenter(people: Person[], { mode, centerId }: TreeState, selectedPersonId: string | null): Person | undefined {
  if (mode !== 'fan') return undefined
  return people.find(({ id }) => id === centerId) ?? people.find(({ id }) => id === selectedPersonId)
}

/** Die Personen, die der Baum mit dieser Ansicht zeigt. */
export function selectVisible(
  people: Person[], relationships: Relationship[], { mode, steps, collapsedRootId }: TreeState,
  selectedPersonId: string | null
): Person[] {
  let hidden = new Set<string>()
  if (collapsedRootId) {
    const descendants = collectKin(collapsedRootId, relationships, 'descendants')
    descendants.delete(collapsedRootId)
    hidden = collectHiddenBranch(collapsedRootId, descendants, relationships)
  }
  const shown = mode !== 'all' && mode !== 'fan' && selectedPersonId
    ? collectKin(selectedPersonId, relationships, mode, steps || Infinity) : null
  return people.filter(({ id }) => !hidden.has(id) && (!shown || shown.has(id)))
}

export const maxPeople = 500

/** Höchstens „maxPeople“, beginnend bei der ausgewählten Person. */
export function limitPeople(
  people: Person[], relationships: Relationship[], selectedPersonId: string | null
): Person[] {
  return people.length > maxPeople
    ? peopleByProximity(people, relationships, selectedPersonId).slice(0, maxPeople) : people
}
