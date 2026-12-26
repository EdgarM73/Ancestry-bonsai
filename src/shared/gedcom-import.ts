import { inspectGedcom, inspectReferences, parsePeople, selectImportRelationships } from './gedcom'
import { findDuplicateCandidates, prepareImportPeople } from './gedcom-dedup'
import type { KnownPerson } from './gedcom-dedup'
import type { GedcomImportPreview, GedcomImportReport, Person, Relationship } from './types'

/** Was vor dem Import schon gespeichert ist. */
export interface ExistingRecords {
  people: Person[]
  relationships: Relationship[]
  /** Erkennt Personen aus früheren Importen derselben Datei wieder. */
  findKnown: (incoming: Person[]) => Map<string, KnownPerson>
}

export function decodeGedcom(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Die Datei ist kein gültiges UTF-8.')
  }
}

export function previewImport(
  file: Pick<GedcomImportPreview, 'filePath' | 'fileName' | 'fileSize'>, text: string,
  existing: Pick<ExistingRecords, 'people' | 'findKnown'>
): GedcomImportPreview {
  const people = parsePeople(text)
  return {
    ...file,
    summary: inspectGedcom(text),
    referenceIssues: inspectReferences(text),
    duplicateCandidates: findDuplicateCandidates(people, existing.people, existing.findKnown(people))
  }
}

export interface PreparedImport extends ReturnType<typeof prepareImportPeople> {
  report: GedcomImportReport
}

/** Bestimmt, was der Import anlegt; gespeichert wird hier noch nichts. */
export function prepareImport(
  fileName: string, text: string, allowPartial: boolean, choices: Record<string, string>, existing: ExistingRecords
): PreparedImport {
  const people = parsePeople(text)
  const selection = selectImportRelationships(text, allowPartial === true)
  if (!choices || typeof choices !== 'object' || Array.isArray(choices)) {
    throw new Error('Dublettenentscheidungen fehlen.')
  }
  const prepared = prepareImportPeople(
    people, existing.people, selection.relationships, choices, existing.relationships, existing.findKnown(people)
  )
  return {
    ...prepared,
    report: {
      ...inspectGedcom(text),
      fileName,
      importedPeople: prepared.people.length,
      replacedPeople: 0,
      skippedFamilies: selection.skippedFamilies,
      referenceIssues: selection.issues.length,
      linkedPeople: prepared.linkedPeople,
      skippedRelationships: prepared.skippedRelationships
    }
  }
}
