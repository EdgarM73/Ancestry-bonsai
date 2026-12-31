import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FurtherEvent, MergeChoices, Person, PersonName, Relationship } from '../shared/types'
import { listDeletedRecords, restoreRecord } from './deleted-records'
import { deleteMedia, linkMedia, listMedia, saveMedia, unlinkMedia } from './media-db'
import { mergePeople, undoMerge } from './merge-people'
import {
  addRelationship, createPerson, importGedcomRecords, listDeletedPeople, listPeople, listRelationships, removeRelationship,
  restorePerson, softDeletePerson, updatePerson, updateRelationship
} from './people-db'
import { deleteCitation, deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'
import { captureBackfill, exportPackages, listConflicts, mergePackages, resolveDeletion, resolveValue } from './sync-db'
import { allPackages, exchange, expectValid, openDevices, openNewcomer, snapshot, type Device } from './sync-test-devices'

// Auch die Kennungen stammen aus der Zufallsfolge, sonst liefe derselbe Ablauf jedes Mal anders.
const ids = vi.hoisted(() => ({ next: (): number => 0 }))

function seededId(): `${string}-${string}-${string}-${string}-${string}` {
  const digits = (length: number): string =>
    Array.from({ length }, () => Math.floor(ids.next() * 16).toString(16)).join('')
  return `${digits(8)}-${digits(4)}-${digits(4)}-${digits(4)}-${digits(12)}`
}

vi.mock('node:crypto', async (original) => ({ ...await original<object>(), randomUUID: seededId }))

/** Mit SYNC_SEED lässt sich ein gemeldeter Ablauf wiederholen, mit SYNC_RUNS die Zahl der Abläufe erhöhen. */
const firstSeed = Number(process.env.SYNC_SEED ?? 1)
const runs = Number(process.env.SYNC_RUNS ?? (process.env.SYNC_SEED ? 1 : 40))

function randomFrom(seed: number): () => number {
  let state = seed * 0x9e3779b9 >>> 0
  return () => {
    state = state + 0x6d2b79f5 >>> 0
    let value = Math.imul(state ^ state >>> 15, state | 1)
    value ^= value + Math.imul(value ^ value >>> 7, value | 61)
    return ((value ^ value >>> 14) >>> 0) / 4294967296
  }
}

const done = new Set<string>()
const seen = new Set<string>()

/** Ein Ablehnen durch die üblichen Prüfungen gehört dazu; alles andere ist ein Fehler. */
const expectedErrors = /bereits vorhanden|Nachfahrenkreis|noch Angaben|bereits zugeordnet|kann nicht wiederhergestellt|Beziehung eingetragen|Vorfahr|selbst zusammengeführt/

class Random {
  constructor(readonly next: () => number) {}
  chance(probability: number): boolean { return this.next() < probability }
  pick<T>(items: T[]): T | undefined { return items[Math.floor(this.next() * items.length)] }
  shuffle<T>(items: T[]): T[] {
    const result = [...items]
    for (let index = result.length - 1; index > 0; index--) {
      const other = Math.floor(this.next() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]]
    }
    return result
  }
}

function act(device: Device, random: Random): void {
  // Wenige Werte und Datensätze, damit sich die Geräte oft in die Quere kommen.
  const word = (): string => random.pick(['Ulm', 'Bonn', 'Kiel'])!
  const maybe = (): string | undefined => random.chance(0.3) ? undefined : word()
  const people = listPeople(device)
  const relationships = listRelationships(device)
  const partners = relationships.filter((entry) => entry.type === 'partner')
  const { sources, citations } = listSourceRecords(device)
  const { media, links } = listMedia(device)
  const person = random.pick(people)
  const other = random.pick(people.filter((entry) => entry !== person))
  const partner = random.pick(partners)
  const event = (): FurtherEvent => ({ id: crypto.randomUUID(), type: 'RESI', place: word() })
  const changedEvents = (events: FurtherEvent[] = []): FurtherEvent[] => random.chance(0.4)
    ? [...events, event()] : random.chance(0.5)
      ? events.filter(() => random.chance(0.5)) : events.map((entry) => ({ ...entry, place: word() }))
  const owner = partner && random.chance(0.5) ? { relationshipId: partner.id } : person && { personId: person.id }

  const actions: Record<string, () => unknown> = {
    createPerson: () => people.length < 8
      && createPerson(device, { id: '', firstName: word(), lastName: 'Neu', events: random.chance(0.5) ? [event()] : [] }),
    editPerson: () => {
      if (!person) return false
      const changed: Person = { ...person }
      const names = (): PersonName[] => random.chance(0.5)
        ? [...person.names ?? [], { id: crypto.randomUUID(), firstName: word(), lastName: 'Weitere' }]
        : (person.names ?? []).filter(() => random.chance(0.5))
      random.pick<() => unknown>([
        () => { changed.firstName = word() }, () => { changed.nickname = maybe() }, () => { changed.callName = maybe() },
        () => { changed.birthPlace = maybe() }, () => { changed.birthDate = maybe() },
        () => { changed.death = random.chance(0.4) ? undefined : { place: maybe() } },
        () => { changed.notes = maybe() }, () => { changed.private = !changed.private },
        () => { changed.names = names() }, () => { changed.events = changedEvents(person.events) },
        () => undefined
      ])!()
      return updatePerson(device, changed)
    },
    deletePerson: () => person && random.chance(0.6) && (softDeletePerson(device, person.id), true),
    restorePerson: () => {
      const deleted = random.pick(listDeletedPeople(device))
      return deleted && (undoMerge(device, deleted.id) || restorePerson(device, deleted.id), true)
    },
    mergePeople: () => person && other && random.chance(0.4)
      && mergePeople(device, person.id, other.id, randomChoices(random)),
    addRelationship: () => person && other && addRelationship(device, {
      id: '', type: random.pick(['partner', 'parent_child', 'parent_child', 'adoptive_parent_child'] as const)!,
      fromPersonId: person.id, toPersonId: other.id, status: 'unknown',
      marriage: random.chance(0.5) ? { place: word() } : undefined, events: random.chance(0.4) ? [event()] : []
    }),
    editRelationship: () => {
      const entry = random.pick(relationships)
      if (!entry) return false
      const changed: Relationship = { ...entry }
      random.pick<() => unknown>([
        () => { changed.status = random.pick(['active', 'ended', 'unknown'] as const)! },
        () => { changed.type = random.pick(['partner', 'parent_child', 'foster_parent_child'] as const)! },
        () => { [changed.fromPersonId, changed.toPersonId] = [entry.toPersonId, entry.fromPersonId] },
        () => { changed.marriage = random.chance(0.4) ? undefined : { place: word() } },
        () => { changed.notes = maybe() }, () => { changed.events = changedEvents(entry.events) }
      ])!()
      return (updateRelationship(device, changed), true)
    },
    removeRelationship: () => {
      const entry = random.pick(relationships)
      return entry && random.chance(0.5) && (removeRelationship(device, entry.id), true)
    },
    saveSource: () => {
      const source = random.chance(0.6) ? random.pick(sources) : undefined
      return (source || sources.length < 4) && saveSource(device, {
        ...source, id: source?.id ?? '', title: word(), notes: maybe()
      })
    },
    saveCitation: () => {
      const existing = random.chance(0.4) ? random.pick(citations) : undefined
      if (existing) return saveCitation(device, { ...existing, page: maybe() })
      const source = random.pick(sources)
      const detail = random.chance(0.5) ? random.pick(person?.events ?? []) : undefined
      if (!source || !owner || !person) return false
      return saveCitation(device, detail
        ? { id: '', sourceId: source.id, personId: person.id, fact: 'event', detailId: detail.id }
        : { id: '', sourceId: source.id, ...owner, fact: 'general', page: maybe() })
    },
    deleteCitation: () => {
      const citation = random.pick(citations)
      return citation && (deleteCitation(device, citation.id), true)
    },
    deleteSource: () => {
      const source = random.pick(sources)
      return source && random.chance(0.5) && (deleteSource(device, source.id), true)
    },
    saveMedia: () => {
      const medium = random.chance(0.6) ? random.pick(media) : undefined
      return (medium || media.length < 3) && saveMedia(device, {
        ...medium, id: medium?.id ?? '', title: word(), file: `${word()}.jpg`, notes: maybe()
      })
    },
    linkMedia: () => {
      const medium = random.pick(media)
      return medium && owner && linkMedia(device, { mediaId: medium.id, ...owner })
    },
    unlinkMedia: () => {
      const link = random.pick(links)
      return link && (unlinkMedia(device, link.id), true)
    },
    deleteMedia: () => {
      const medium = random.pick(media)
      return medium && random.chance(0.5) && (deleteMedia(device, medium.id), true)
    },
    restoreRecord: () => {
      const record = random.pick(listDeletedRecords(device))
      return record && (restoreRecord(device, record.kind, record.id), true)
    },
    importFile: () => {
      if (!random.chance(0.15)) return false
      const [parent, child] = [crypto.randomUUID(), crypto.randomUUID()]
      return importGedcomRecords(device,
        [{ id: parent, firstName: 'Import', lastName: 'Eltern' }, { id: child, firstName: 'Import', lastName: 'Kind' }],
        [{ id: crypto.randomUUID(), type: 'parent_child', fromPersonId: parent, toPersonId: child, status: 'active' }],
        {
          fileName: 'x.ged', version: '7.0', bytes: Buffer.from(`0 HEAD ${parent} ä`),
          mapping: [{ sourceId: '@I1@', personId: parent }, { sourceId: '@I2@', personId: child }],
          sources: { sources: [{ id: '@S1@', title: word() }], citations: [] }
        })
    },
    // Wie nach einer Aktualisierung: Jedes Gerät trägt zu denselben Quellen und Ereignissen dasselbe nach.
    backfill: () => {
      if (!random.chance(0.4)) return false
      captureBackfill(device, () => {
        device.exec(`
          INSERT OR IGNORE INTO repositories (id, import_key, name, updated_at) VALUES ('r', 'archiv', 'Archiv', '2020-01-01');
          UPDATE sources SET repository_id = 'r', call_number = 'KB 1' WHERE repository_id IS NULL;
          INSERT OR IGNORE INTO participants
            (id, person_id, relationship_id, fact, detail_id, name, role, created_at, updated_at)
            SELECT 'p-' || id, person_id, relationship_id, 'event', id, 'Berta', 'godparent', '2020-01-01', '2020-01-01' FROM events;
        `)
      })
      return true
    },
    editBackfilled: () => {
      const now = new Date().toISOString()
      return random.pick([
        () => device.prepare('UPDATE repositories SET name = ?, updated_at = ?').run(word(), now),
        () => device.prepare('UPDATE repositories SET deleted_at = ?, updated_at = ?').run(random.chance(0.5) ? now : null, now),
        () => device.prepare('UPDATE sources SET repository_id = NULL, call_number = NULL, updated_at = ? WHERE id = ?')
          .run(now, random.pick(sources)?.id),
        () => device.prepare('UPDATE participants SET name = ?, updated_at = ? WHERE detail_id = ?')
          .run(word(), now, random.pick(person?.events ?? [])?.id),
        () => device.prepare('UPDATE participants SET deleted_at = ?, updated_at = ? WHERE detail_id = ?')
          .run(now, now, random.pick(person?.events ?? [])?.id)
      ])!().changes > 0
    },
    decide: () => decideOne(device, random)
  }
  const name = random.pick([...Object.keys(actions), 'editPerson', 'editPerson', 'editRelationship', 'addRelationship', 'editBackfilled'])!
  try {
    if (actions[name]()) done.add(name)
  } catch (error) {
    if (!expectedErrors.test((error as Error).message)) throw error
  }
}

const randomChoices = (random: Random): MergeChoices =>
  Object.fromEntries((['name', 'nickname', 'callName', 'birthDate', 'birthPlace', 'deathPlace'] as const)
    .map((field) => [field, random.pick(['first', 'second'] as const)!]))

function decideOne(device: Device, random: Random): boolean {
  const conflict = random.pick(listConflicts(device))
  if (!conflict) return false
  if (conflict.kind === 'value') {
    const { value } = random.pick(conflict.versions)!
    resolveValue(device, conflict.table, conflict.id, conflict.group, value)
  } else if (conflict.kind === 'partner') {
    const row = device.prepare(
      'SELECT relationship_type, from_person_id, to_person_id FROM relationships WHERE id = ?'
    ).raw().get(conflict.id) as string[]
    resolveValue(device, 'relationships', conflict.id, 'kind', row)
  } else {
    resolveDeletion(device, conflict.table, conflict.id, conflict.kind === 'deleted' && random.chance(0.5))
  }
  return true
}

/** Zwei Geräte ändern, ohne voneinander zu wissen, dasselbe; der reine Zufall träfe manche Fälle zu selten. */
function collide(devices: Device[], random: Random): void {
  const [left, right] = random.shuffle(devices)
  const shared = <T extends { id: string }>(read: (device: Device) => T[]): [T, T] | undefined => {
    const others = new Map(read(right).map((entry) => [entry.id, entry]))
    const entry = random.pick(read(left).filter(({ id }) => others.has(id)))
    return entry && [entry, others.get(entry.id)!]
  }
  const people = shared(listPeople)
  const second = shared((device) => listPeople(device).filter(({ id }) => id !== people?.[0].id))
  // Nur ohne eigene Angaben lässt die App den Wechsel der Art zu.
  const partner = shared((device) => {
    const owned = [...listSourceRecords(device).citations, ...listMedia(device).links].map((entry) => entry.relationshipId)
    return listRelationships(device).filter(({ id, type, marriage, divorce, notes, events }) =>
      type === 'partner' && !marriage && !divorce && !notes && !events?.length && !owned.includes(id))
  })
  if (!people || !second) return
  const link = (type: Relationship['type'], from: string, to: string): Relationship =>
    ({ id: '', type, fromPersonId: from, toPersonId: to, status: 'unknown' })
  const [from, to] = [people[0].id, second[0].id]
  const pairs: Array<[() => unknown, () => unknown]> = [
    [() => updatePerson(left, { ...people[0], birthPlace: 'Links' }),
      () => updatePerson(right, { ...people[1], birthPlace: 'Rechts' })],
    [() => softDeletePerson(left, from), () => updatePerson(right, { ...people[1], notes: 'Rechts' })],
    [() => mergePeople(left, from, to, randomChoices(random)), () => mergePeople(right, to, from, randomChoices(random))],
    [() => mergePeople(left, from, to, randomChoices(random)), () => updatePerson(right, { ...people[1], notes: 'Rechts' })],
    [() => mergePeople(left, from, to, randomChoices(random)), () => softDeletePerson(right, to)],
    [() => mergePeople(left, from, to, randomChoices(random)), () => addRelationship(right, link('parent_child', from, to))],
    [() => softDeletePerson(left, from), () => addRelationship(right, link('parent_child', from, to))],
    [() => addRelationship(left, link('partner', from, to)), () => addRelationship(right, link('partner', to, from))],
    [() => addRelationship(left, link('parent_child', from, to)),
      () => addRelationship(right, link('parent_child', to, from))],
    ...partner ? [[() => updateRelationship(left, { ...partner[0], type: 'parent_child' }),
      () => updateRelationship(right, { ...partner[1], marriage: { place: 'Rechts' } })] as [() => unknown, () => unknown]] : []
  ]
  for (const action of partner && random.chance(0.7) ? pairs[pairs.length - 1] : random.pick(pairs)!) {
    try {
      action()
    } catch (error) {
      if (!expectedErrors.test((error as Error).message)) throw error
    }
  }
}

/** Liefert einen Teil der Pakete, durcheinander und manche doppelt. */
function deliver(devices: Device[], target: Device, random: Random): void {
  const packages = allPackages(devices.filter((device) => device !== target)).filter(() => random.chance(0.7))
  const { conflicts } = mergePackages(
    target, random.shuffle([...packages, ...packages.filter(() => random.chance(0.2))]))
  for (const { kind } of conflicts) seen.add(kind)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.spyOn(globalThis.crypto, 'randomUUID').mockImplementation(seededId)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Spielt einen Ablauf durch und liefert den Bestand, in dem alle Geräte enden. */
function play(seed: number): unknown {
  const random = new Random(randomFrom(seed))
  ids.next = randomFrom(seed + 0.5)
  vi.setSystemTime(Date.UTC(2026, 0, 1))
  const devices = openDevices(3, (device) => {
    for (const firstName of ['Anna', 'Bert', 'Clara', 'David']) {
      createPerson(device, { id: '', firstName, lastName: 'Test' })
    }
  })
  try {
    for (let step = 0; step < 70; step++) {
      vi.advanceTimersByTime(1000)
      const device = random.pick(devices)!
      act(device, random)
      if (random.chance(0.08)) collide(devices, random)
      if (random.chance(0.12)) {
        deliver(devices, device, random)
        expectValid(device)
      }
    }
    exchange(devices)
    const expected = snapshot(devices[0])
    for (const device of devices) {
      expect(snapshot(device)).toEqual(expected)
      expectValid(device)
    }

    // Ein später hinzugekommenes Gerät errechnet aus allen Paketen dasselbe.
    const packages = allPackages(devices)
    const newcomer = openNewcomer(devices[0], 'geraet-neu')
    const open = random.shuffle(packages)
    while (open.length > 0) {
      const part = open.splice(0, 5)
      if (mergePackages(newcomer, part).waiting > 0) open.push(...part)
    }
    expect(snapshot(newcomer)).toEqual(expected)

    // Übernehmen allein erzeugt keine neuen Änderungen.
    expect(allPackages(devices)).toEqual(packages)
    expect(exportPackages(newcomer)).toEqual([])

    // Alle Widersprüche lassen sich auf einem Gerät entscheiden und sind danach überall erledigt.
    for (let left = 200; left > 0 && decideOne(devices[1], random); left--) vi.advanceTimersByTime(1000)
    exchange(devices)
    for (const device of devices) {
      expect(listConflicts(device)).toEqual([])
      expect(snapshot(device)).toEqual(snapshot(devices[0]))
      expectValid(device)
    }
    newcomer.close()
    return snapshot(devices[0])
  } catch (error) {
    throw new Error(`Ablauf ${seed} ist gescheitert (mit SYNC_SEED=${seed} wiederholen).`, { cause: error })
  } finally {
    for (const device of devices) device.close()
  }
}

describe('Geräteabgleich mit zufälligen Abläufen', () => {
  it('endet auf drei Geräten immer im selben gültigen Bestand', () => {
    for (let seed = firstSeed; seed < firstSeed + runs; seed++) {
      play(seed)
    }
    if (runs < 20) return
    // Der Test wäre wertlos, wenn die schwierigen Fälle gar nicht vorkämen.
    expect(done.size).toBe(21)
    expect([...seen].sort()).toEqual(['cycle', 'deleted', 'partner', 'value'])
  }, 120_000)

  it('läuft mit derselben Nummer immer gleich ab', () => {
    expect(play(firstSeed)).toEqual(play(firstSeed))
  })
})
