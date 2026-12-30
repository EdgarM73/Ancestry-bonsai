import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * Dieselben Tests noch einmal mit der Datenbank der Browser- und Handy-Fassung: SQLite als WebAssembly statt
 * better-sqlite3. „src/mobile“ läuft schon im normalen Durchgang und vergleicht dort beide.
 */
export default defineConfig({
  resolve: { alias: [
    { find: /^better-sqlite3$/, replacement: fileURLToPath(new URL('src/mobile/test-sqlite.ts', import.meta.url)) }
  ] },
  test: {
    testTimeout: 30_000,
    include: ['src/{main,server}/**/*.test.ts', 'src/shared/gedcom*.test.ts'],
    // Einzelne Tests nehmen sich mit „skipIf“ selbst aus und nennen dort den Grund.
    env: { SQLITE_WASM: '1' },
    exclude: [
      // Ein laufender Dienst und sein Befehl „einladen“ öffnen dieselbe Datei gleichzeitig. Die Nachbildung für Tests hält
      // ihre Daten im Arbeitsspeicher und kann das nicht. Den Personenabgleich gibt es nur in der Desktop-App.
      'src/main/match-service.test.ts'
    ]
  }
})
