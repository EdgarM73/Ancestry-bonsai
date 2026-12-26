import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** Import, Export, Datenbank und Beziehungen nach Requirement.md, Abschnitt 11.1. */
const critical = 'src/{main/{backfill-life-events,backup-service,data-location,database,deleted-records,details-db,'
  + 'gedcom-dedup,gedcom-export-service,media-db,metadata,people-db,prepared,rows,schema,source-db,sync-*},'
  + 'shared/{deleted-records,details,gedcom*,kinship,media,relationship,source,sync-*}}.ts'

export default defineConfig({
  plugins: [react()],
  test: {
    // Das Kennwort des Abgleichs ist absichtlich aufwendig zu prüfen; unter Last dauert das.
    testTimeout: 20_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts', 'src/local-gedcom.ts', 'src/main/sync-test-*.ts'],
      reporter: ['text', 'json', 'json-summary'],
      thresholds: { statements: 70, [critical]: { branches: 90 } }
    }
  }
})
