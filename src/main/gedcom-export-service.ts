import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { GedcomExportOptions, GedcomExportReport } from '../shared/types'
import { createGedcomExport } from './gedcom-export'

export { assertExportOptions, checkGedcomExport } from './gedcom-export'

/** Erzeugt und prüft die Datei vollständig, bevor eine vorhandene Datei ersetzt wird. */
export async function exportGedcomFile(
  database: Database.Database, filePath: string, options: GedcomExportOptions, acceptLosses = false
): Promise<GedcomExportReport> {
  const { text, ...check } = createGedcomExport(database, options, acceptLosses)
  const temporaryPath = join(dirname(filePath), `.ancestry-export-${randomUUID()}.tmp`)
  try {
    await writeFile(temporaryPath, text, { encoding: 'utf8', flag: 'wx' })
    await rename(temporaryPath, filePath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
  return { filePath, ...check }
}
