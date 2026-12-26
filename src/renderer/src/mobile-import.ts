import { normalizeEvents, normalizeNames, partnerEventLabels, personEventLabels } from '../../shared/details'
import { matchKnownPeople } from '../../shared/gedcom-dedup'
import type { EarlierImport } from '../../shared/gedcom-dedup'
import { decodeGedcom, prepareImport, previewImport } from '../../shared/gedcom-import'
import type { ExistingRecords } from '../../shared/gedcom-import'
import { newOwners, parseSources, resolveCitations } from '../../shared/gedcom-sources'
import type { CitationOwners, ParsedSources } from '../../shared/gedcom-sources'
import { hasAncestryCycle } from '../../shared/kinship'
import { sourceKey } from '../../shared/source'
import type { Citation, GedcomImportPreview, GedcomImportReport, Source } from '../../shared/types'
import { chooseFile } from './choose-file'
import { putAll, readStore } from './mobile-db'

type Records = Pick<Window['api'], 'listPeople' | 'listRelationships'>

/** Merkt sich, woran die Quelle beim nächsten Import erkannt wird, auch wenn sie inzwischen geändert wurde. */
export type StoredSource = Source & { importKey?: string; deletedAt?: string }

interface StoredImport extends EarlierImport {
  id: string
  fileName: string
  version: string
  importedAt: string
}

/** Die zuletzt geprüfte Datei; nur sie lässt sich importieren. */
let pending: { id: string; fileName: string; text: string } | null = null

async function readExisting(records: Records): Promise<ExistingRecords> {
  const [people, relationships, imports] = await Promise.all([
    records.listPeople(), records.listRelationships(), readStore<StoredImport>('imports')
  ])
  const present = new Set(people.map((person) => person.id))
  const earlier = imports.sort((left, right) => right.importedAt.localeCompare(left.importedAt))
    .map(({ text, mapping }) => ({ text, mapping: mapping.filter((entry) => present.has(entry.personId)) }))
  return { people, relationships, findKnown: (incoming) => matchKnownPeople(earlier, incoming) }
}

export async function selectGedcom(records: Records): Promise<GedcomImportPreview | null> {
  pending = null
  const file = await chooseFile()
  if (!file) return null
  const text = decodeGedcom(new Uint8Array(await file.arrayBuffer()))
  const id = crypto.randomUUID()
  // Den Pfad der Datei verrät der Browser nicht; eine eigene Kennung ersetzt ihn.
  const preview = previewImport(
    { filePath: id, fileName: file.name, fileSize: file.size }, text, await readExisting(records)
  )
  pending = { id, fileName: file.name, text }
  return preview
}

/**
 * Schon vorhandene Quellen werden wiederverwendet. In der App gelöschte kehren nur zurück, wenn ein
 * neuer Beleg sie braucht; erkennbar sind sie daran, dass eine frühere Datei sie enthielt.
 */
async function prepareSources(
  { sources, citations }: ParsedSources, owners: CitationOwners
): Promise<{ sources: StoredSource[]; citations: Citation[] }> {
  const [existing, imports] = await Promise.all([
    readStore<StoredSource>('sources'), readStore<StoredImport>('imports')
  ])
  const known = new Map(existing.filter((source) => !source.deletedAt).flatMap((source) => [
    [sourceKey(source), source] as const, ...source.importKey ? [[source.importKey, source] as const] : []
  ]))
  const importedBefore = new Set(imports.flatMap(({ text }) => parseSources(text).sources.map(sourceKey)))
  const byFileId = new Map(sources.map((source) => [source.id, source]))
  const stored = new Map<string, StoredSource>()
  const sourceIdOf = (fileId: string): string => {
    const source = byFileId.get(fileId)!
    const importKey = sourceKey(source)
    const target = known.get(importKey) ?? { ...source, id: crypto.randomUUID() }
    const entry = { ...target, importKey: target.importKey ?? importKey }
    known.set(importKey, entry)
    stored.set(entry.id, entry)
    return entry.id
  }
  for (const source of sources) {
    const key = sourceKey(source)
    if (known.has(key) || !importedBefore.has(key)) sourceIdOf(source.id)
  }
  const resolved = resolveCitations(citations, sourceIdOf, owners)
  return {
    sources: [...stored.values()],
    citations: resolved.map((citation) => ({ ...citation, id: crypto.randomUUID() }))
  }
}

export async function importGedcom(
  records: Records, filePath: string, allowPartial: boolean, choices: Record<string, string>
): Promise<GedcomImportReport> {
  if (!pending || pending.id !== filePath) {
    throw new Error('Bitte die GEDCOM-Datei vor dem Import erneut auswählen und prüfen.')
  }
  const { id, fileName, text } = pending
  const existing = await readExisting(records)
  const { people, relationships, mapping, report } = prepareImport(fileName, text, allowPartial, choices, existing)
  if (hasAncestryCycle([...existing.relationships, ...relationships])) {
    throw new Error('Die Beziehung würde einen Vorfahr-/Nachfahrenkreis erzeugen.')
  }
  const { sources, citations } = await prepareSources(parseSources(text), newOwners(people, relationships, mapping))
  const now = new Date().toISOString()
  const imported: StoredImport = { id, fileName, version: report.version, text, mapping, importedAt: now }
  await putAll({
    people: people.map((person) => ({
      ...person,
      names: normalizeNames(person.names),
      events: normalizeEvents(person.events, personEventLabels),
      private: Boolean(person.private),
      createdAt: now,
      updatedAt: now
    })),
    relationships: relationships.map((relationship) => ({
      ...relationship,
      events: relationship.type === 'partner' ? normalizeEvents(relationship.events, partnerEventLabels) : undefined
    })),
    sources,
    citations,
    imports: [imported]
  })
  pending = null
  // Bittet den Browser, die Angaben bei knappem Speicher nicht von selbst zu löschen.
  void navigator.storage?.persist?.().catch(() => false)
  return report
}
