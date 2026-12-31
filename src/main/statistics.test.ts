import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { prepareImport } from '../shared/gedcom-import'
import { parseSources } from '../shared/gedcom-sources'
import { buildStatistics } from '../shared/statistics'
import { openDatabase } from './database'
import { importGedcomRecords, listPeople, listRelationships } from './people-db'
import { listSourceRecords } from './source-db'

/** Zählt nur mit Suchmustern in der Datei, ohne etwas aus der App zu benutzen. */
function countInFile(text: string) {
  const records = text.replace(/\r/g, '').split(/\n(?=0 )/)
  const people = records.filter((record) => /^0 @[^@]+@ INDI/.test(record))
  const families = records.filter((record) => /^0 @[^@]+@ FAM(?:\n|$)/.test(record))
  const decades = (tag: string): Record<string, number> => {
    const counts: Record<string, number> = {}
    for (const person of people) {
      const [, year] = person.match(new RegExp(`\\n1 ${tag}[^\\n]*(?:\\n[2-9][^\\n]*)*?\\n2 DATE(?:\\n3 PHRASE)?[^\\n]*?(?<!\\d)(\\d{3,4})(?!\\d)`)) ?? []
      if (year) counts[Math.floor(Number(year) / 10) * 10] = (counts[Math.floor(Number(year) / 10) * 10] ?? 0) + 1
    }
    return counts
  }
  return {
    people: people.length, partnerships: families.filter((family) => /\n1 HUSB @/.test(family) && /\n1 WIFE @/.test(family)).length,
    sources: records.filter((record) => /^0 @[^@]+@ SOUR/.test(record)).length,
    births: decades('BIRT'), deaths: decades('DEAT')
  }
}

describe('Statistik der Beispieldateien', () => {
  for (const name of ['game-of-thrones', 'mittelerde', 'star-wars']) {
    it(`stimmt bei ${name} mit einer Zählung in der Datei überein`, () => {
      const text = readFileSync(join('test/beispiele', `${name}.ged`), 'utf8')
      const database = openDatabase(':memory:')
      try {
        const { people, relationships, mapping } = prepareImport('test.ged', text, false, {}, {
          people: [], relationships: [], findKnown: () => new Map()
        })
        importGedcomRecords(database, people, relationships, {
          fileName: 'test.ged', version: '7.0', bytes: Buffer.from(text), mapping, sources: parseSources(text), media: { media: [], links: [] }
        })
        const result = buildStatistics(listPeople(database), listRelationships(database), listSourceRecords(database))
        const filled = (counts: Array<{ label: string; count: number }>) =>
          Object.fromEntries(counts.filter(({ count }) => count > 0).map(({ label, count }) => [label.split('–')[0], count]))
        expect({
          people: result.people, partnerships: result.partnerships, sources: result.sources,
          births: filled(result.births), deaths: filled(result.deaths)
        }).toEqual(countInFile(text))
      } finally {
        database.close()
      }
    })
  }
})
