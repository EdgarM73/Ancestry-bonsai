type Entry = Record<string, unknown> & { id: string }

/** Formulare speichern ganze Einträge; bei diesen Anfragen steht der Eintrag an erster Stelle. */
const saving = new Set(['people:update', 'relationships:update', 'sources:save', 'citations:save', 'media:save'])
const listing = new Set(['people:list', 'relationships:list', 'sources:list', 'media:list'])

/** Leere Angaben und fehlende gelten als gleich, die Reihenfolge der Namen in einem Objekt zählt nicht. */
function plain(value: unknown): unknown {
  if (value === null || value === '' || value === false) return undefined
  if (Array.isArray(value)) return value.length === 0 ? undefined : value.map((item) => plain(item) ?? null)
  if (typeof value !== 'object') return value
  const entries = Object.entries(value).map(([name, item]) => [name, plain(item)] as const)
    .filter(([, item]) => item !== undefined).sort(([left], [right]) => left < right ? -1 : 1)
  return entries.length === 0 ? undefined : Object.fromEntries(entries)
}
const isSame = (left: unknown, right: unknown): boolean => JSON.stringify(plain(left)) === JSON.stringify(plain(right))

/** Nimmt aus dem Formular nur, was dort gegenüber „base“ geändert wurde, und alles andere aus „current“. */
export function rebase<T extends object>(base: T, draft: T, current: T): T {
  const [before, edited, now] = [base, draft, current] as Array<Record<string, unknown>>
  const names = new Set([...Object.keys(before), ...Object.keys(edited), ...Object.keys(now)])
  return Object.fromEntries([...names].map((name) =>
    [name, isSame(before[name], edited[name]) ? now[name] : edited[name]])) as T
}

/**
 * Lehnt der Server eine Änderung ab, weil sein Bestand neuer ist, stehen im offenen Formular noch die alten Angaben. Ein
 * zweiter Versuch schriebe sie alle zurück, und die Änderung des anderen wäre unbemerkt weg, mit Geräteabgleich überall.
 */
export class Drafts {
  private readonly loaded = new Map<string, Map<string, Entry>>()
  /** Der Stand, mit dem ein noch offenes Formular geöffnet wurde. */
  private readonly bases = new Map<string, Entry>()

  /** Ohne offenes Formular beginnt das nächste mit dem gerade geladenen Stand. */
  remember(channel: string, result: unknown, isEditing: boolean): void {
    if (!listing.has(channel)) return
    if (!isEditing) this.bases.clear()
    const lists = Array.isArray(result) ? [result] : Object.values(result ?? {}).filter(Array.isArray)
    this.loaded.set(channel, new Map((lists.flat() as Entry[]).map((entry) => [entry.id, entry])))
  }

  private find(id: string): Entry | undefined {
    for (const entries of this.loaded.values()) if (entries.has(id)) return entries.get(id)
    return undefined
  }

  private idOf(channel: string, args: unknown[]): string | undefined {
    return saving.has(channel) ? (args[0] as Entry | undefined)?.id || undefined : undefined
  }

  prepare(channel: string, args: unknown[]): unknown[] {
    const id = this.idOf(channel, args)
    const [base, current] = id ? [this.bases.get(id), this.find(id)] : []
    return base && current ? [rebase(base, args[0] as Entry, current), ...args.slice(1)] : args
  }

  /** Gleich danach lädt die App neu. Das kann auch eine andere Aktion auslösen, während ein Formular offen ist. */
  rejected(): void {
    for (const entries of this.loaded.values()) {
      for (const [id, entry] of entries) if (!this.bases.has(id)) this.bases.set(id, entry)
    }
  }

  accepted(channel: string, args: unknown[]): void {
    const id = this.idOf(channel, args)
    if (id) this.bases.delete(id)
  }
}
