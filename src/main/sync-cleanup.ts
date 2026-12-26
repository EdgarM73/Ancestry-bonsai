import { isDeviceId } from '../shared/sync-package'

/** Höchste Paketnummer je Gerät. */
export type Known = Record<string, number>

/** Was ein Gerät den anderen in seiner Datei „geraet.bin“ mitteilt. */
export interface DeviceInfo {
  name?: string
  /** Bis wohin es die Pakete der anderen übernommen hat; fehlt bei älteren Programmversionen. */
  known?: Known
  /** Tag des letzten Abgleichs. */
  seenAt?: string
  /** Kennungen, die nicht mehr abgleichen. */
  removed: string[]
  /** Bis wohin Pakete gelöscht sein können; steht hier, bevor das erste fehlt. */
  cleaned: Known
  /** Der neueste Gesamtstand dieses Geräts. */
  stand?: { number: number; known: Known }
}

export interface StandRef {
  device: string
  number: number
  known: Known
}

function readKnown(value: unknown): Known | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const entries = Object.entries(value).sort(([left], [right]) => left < right ? -1 : 1)
  return entries.every(([device, seq]) => isDeviceId(device) && Number.isSafeInteger(seq) && seq >= 1)
    ? Object.fromEntries(entries) as Known : undefined
}

/** Übernimmt nur, was den erwarteten Aufbau hat, immer in derselben Reihenfolge. Fehlendes verhindert das Aufräumen. */
export function readInfo(input: unknown): DeviceInfo {
  const { name, known, seenAt, removed, cleaned, stand } = (input ?? {}) as Record<string, unknown>
  const { number, known: covered } = (stand ?? {}) as Record<string, unknown>
  const standKnown = readKnown(covered)
  return {
    name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : undefined,
    known: readKnown(known),
    seenAt: typeof seenAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(seenAt) ? seenAt : undefined,
    removed: Array.isArray(removed) ? [...new Set(removed.filter(isDeviceId))].sort() : [],
    cleaned: readKnown(cleaned) ?? {},
    stand: standKnown && Number.isSafeInteger(number) && Number(number) >= 1
      ? { number: Number(number), known: standKnown } : undefined
  }
}

export function highest(...vectors: Known[]): Known {
  const result: Known = {}
  for (const vector of vectors) {
    for (const [device, seq] of Object.entries(vector)) result[device] = Math.max(result[device] ?? 0, seq)
  }
  return result
}

export const covers = (left: Known, right: Known): boolean =>
  Object.entries(right).every(([device, seq]) => (left[device] ?? 0) >= seq)

const size = (known: Known): number => Object.values(known).reduce((sum, seq) => sum + seq, 0)

/** Was im gemeinsamen Ordner liegt, je Gerät. */
export interface FolderContent {
  infos: Map<string, DeviceInfo | undefined>
  packages: Map<string, number[]>
  stands: Map<string, number[]>
}

/** Die angekündigten Stände, deren Datei vorhanden ist, der umfassendste zuerst. */
export function listStands({ infos, stands }: FolderContent): StandRef[] {
  return [...infos].flatMap(([device, info]): StandRef[] =>
    info?.stand && stands.get(device)?.includes(info.stand.number) ? [{ device, ...info.stand }] : [])
    .sort((left, right) => size(right.known) - size(left.known) || (left.device < right.device ? -1 : 1))
}

export interface CleanUpPlan {
  /** Ein neuer Gesamtstand ist nötig; gelöscht wird dann erst beim nächsten Mal. */
  writeStand: boolean
  /** Bis wohin danach Pakete fehlen können. */
  cleaned: Known
  packages: Array<[device: string, seq: number]>
  stands: Array<[device: string, number: number]>
  /** Verzeichnisse entfernter Geräte, in denen nichts mehr liegt. */
  devices: string[]
}

/**
 * Entscheidet, was dieses Gerät löschen darf: nur Eigenes und die Dateien entfernter Geräte, und nur
 * Pakete, die jedes aktive Gerät übernommen hat und die außerdem im Gesamtstand stehen.
 */
export function planCleanUp(
  own: { device: string; known: Known; removed: string[] }, content: FolderContent, best: StandRef | undefined, from: number
): CleanUpPlan {
  const { infos, packages, stands } = content
  const isRemoved = (device: string): boolean => own.removed.includes(device)
  const others = [...infos.keys()].filter((device) => device !== own.device && !isRemoved(device))
  const everyoneHas = (device: string): number => Math.min(own.known[device] ?? 0,
    ...others.filter((other) => other !== device).map((other) => infos.get(other)?.known?.[device] ?? 0))
  // Version 2.0.0-beta.1 weiß nichts vom Entfernen und legte gelöschte Dateien immer wieder neu ab.
  const isOutdatedApp = (device: string): boolean => infos.get(device) !== undefined && !infos.get(device)!.known
  const isMine = (device: string): boolean => device === own.device || (isRemoved(device) && !isOutdatedApp(device))

  const plan: CleanUpPlan = { writeStand: false, cleaned: {}, packages: [], stands: [], devices: [] }
  let uncovered = 0
  for (const [device, files] of packages) {
    const limit = everyoneHas(device)
    const covered = best?.known[device] ?? 0
    uncovered += files.filter((seq) => seq > covered && seq <= limit).length
    const old = isMine(device) ? files.filter((seq) => seq <= Math.min(limit, covered)) : []
    if (old.length > 0) plan.cleaned[device] = Math.max(...old)
    plan.packages.push(...old.map((seq): [string, number] => [device, seq]))
  }
  // Meist schreibt nur ein Gerät; ist es lange aus, springt ein anderes ein.
  const isFirst = others.every((device) => own.device < device)
  plan.writeStand = uncovered >= (isFirst ? from : 2 * from)
  for (const [device, numbers] of stands) {
    if (!best || !isMine(device)) continue
    const current = infos.get(device)?.stand
    const isReplaced = current !== undefined && covers(best.known, current.known)
    plan.stands.push(...numbers.filter((number) => !(device === best.device && number === best.number)
      && (number !== current?.number || isReplaced)).map((number): [string, number] => [device, number]))
  }
  plan.devices = own.removed.filter((device) => device !== own.device && infos.has(device) && isMine(device)
    && !packages.get(device)?.length && !stands.get(device)?.length)
  return plan
}
