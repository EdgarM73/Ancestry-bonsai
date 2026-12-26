import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const folder = join(process.cwd(), 'test', 'import')

/**
 * Nur für Tests: der echte Testbestand nach Requirement.md, Abschnitt 7.1. Er enthält persönliche Daten,
 * liegt nur lokal und fehlt deshalb zum Beispiel nach einem frischen Klonen. Jeder Export daraus zählt,
 * unabhängig vom Datum im Dateinamen.
 */
export const localGedcomFiles = existsSync(folder)
  ? readdirSync(folder).filter((name) => /\.ged$/i.test(name)).sort() : []

export const readLocalGedcom = (fileName: string): Buffer => readFileSync(join(folder, fileName))
