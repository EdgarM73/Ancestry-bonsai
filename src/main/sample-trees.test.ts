import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parsePeople, parseRelationships } from '../shared/gedcom'
import { buildGedcom } from '../shared/gedcom-export'
import { decodeGedcom, prepareImport } from '../shared/gedcom-import'
import { openDatabase } from './database'
import { importGedcomRecords, listPeople, listRelationships } from './people-db'

const samples = [
  {
    fileName: 'star-wars.ged', version: '7.0', people: 45, families: 16, sources: 12,
    links: { parent_child: 21, partner: 9, adoptive_parent_child: 2, foster_parent_child: 3 }
  },
  {
    fileName: 'mittelerde.ged', version: '5.5.1', people: 257, families: 135, sources: 6,
    links: { parent_child: 297, partner: 50, adoptive_parent_child: 1, foster_parent_child: 3 }
  },
  {
    fileName: 'game-of-thrones.ged', version: '7.0', people: 174, families: 79, sources: 4,
    links: { parent_child: 211, partner: 63, adoptive_parent_child: 3, foster_parent_child: 3 }
  }
]

function countTypes(relationships: Array<{ type: string }>): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const { type } of relationships) counts[type] = (counts[type] ?? 0) + 1
  return counts
}

/** Die mitgelieferten Stammbäume enthalten nur erfundene Figuren, anders als die Dateien in test/import. */
describe.each(samples)('Beispielstammbaum $fileName', ({ fileName, links, ...expected }) => {
  const bytes = readFileSync(join(process.cwd(), 'test', 'beispiele', fileName))
  const text = decodeGedcom(bytes)

  it('lässt sich vollständig und ohne Hinweise importieren', () => {
    const database = openDatabase(':memory:')
    try {
      const { people, relationships, mapping, report } = prepareImport(
        fileName, text, false, {}, { people: [], relationships: [], findKnown: () => new Map() }
      )
      expect(report).toMatchObject({
        ...expected, unsupportedTags: [], looseNotes: 0, referenceIssues: 0, skippedFamilies: 0, skippedRelationships: 0
      })
      importGedcomRecords(database, people, relationships, { fileName, version: expected.version, bytes, mapping })
      expect(listPeople(database)).toHaveLength(expected.people)
      expect(countTypes(listRelationships(database))).toEqual(links)
    } finally {
      database.close()
    }
  })

  it.each(['7.0', '5.5.1'] as const)('bleibt beim Export als %s erhalten', (version) => {
    const people = parsePeople(text)
    const exported = buildGedcom(people, parseRelationships(text), { version, privatePeople: 'include' }).text
    const summary = (list: typeof people) => list.map(({ firstName, lastName, birthDate, death, names }) => ({
      firstName, lastName, birthDate, death, names: names?.map(({ id: _id, ...name }) => name)
    }))
    expect(summary(parsePeople(exported))).toEqual(summary(people))
    expect(countTypes(parseRelationships(exported))).toEqual(links)
  })
})
