import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runnerImport } from 'vite'

/*
 * Vergleicht zwei GEDCOM-Dateien nur auf diesem Rechner: node scripts/personen-vergleichen.mjs <Datei 1> <Datei 2>
 * Hier erscheinen nur Zahlen. Namen stehen allein in der Tabelle unter test/import, das Git nicht aufnimmt.
 */
const root = resolve(import.meta.dirname, '..')
const load = async (path) => (await runnerImport(join(root, path), { root, configFile: false, logLevel: 'error' })).module

try {
  const files = process.argv.slice(2)
  if (files.length !== 2) {
    throw new Error('Bitte genau zwei GEDCOM-Dateien angeben:\n  node scripts/personen-vergleichen.mjs "Datei 1.ged" "Datei 2.ged"')
  }
  const { decodeGedcom } = await load('src/shared/gedcom-import.ts')
  const { parsePeople, parseRelationships } = await load('src/shared/gedcom.ts')
  const { checkSummary, checkTable, checkTrees } = await load('src/shared/person-match-check.ts')
  const trees = files.map((file, index) => {
    try {
      const text = decodeGedcom(readFileSync(file))
      const people = parsePeople(text)
      if (people.length === 0) throw new Error('Die Datei enthält keine Personen.')
      return { people, relationships: parseRelationships(text) }
    } catch (error) {
      throw new Error(`Datei ${index + 1} ließ sich nicht lesen. ${error.code === 'ENOENT' ? 'Es gibt sie nicht.' : error.message}`)
    }
  })
  const check = await checkTrees(...trees)
  console.log(checkSummary(check))

  const folder = join(root, 'test', 'import')
  mkdirSync(folder, { recursive: true })
  const table = join(folder, `personenvergleich-${new Date().toISOString().slice(0, 19).replace(/\D/g, '-')}.csv`)
  // „wx“: Eine schon beurteilte Tabelle wird nie überschrieben.
  writeFileSync(table, checkTable(check), { flag: 'wx' })
  console.log(`\nTabelle zum Beurteilen (enthält Namen und Daten): ${table}`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
