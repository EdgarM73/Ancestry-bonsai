import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = import.meta.dirname

/** Baut Schlüsseldienst und Austauschserver des Personenabgleichs in eine Datei; beide laufen in eigenen Containern. */
export default defineConfig({
  root,
  publicDir: false,
  ssr: { noExternal: ['@noble/curves', '@noble/hashes'] },
  build: {
    ssr: resolve(root, 'src/match-server/main.ts'),
    outDir: resolve(root, 'out-match-server'), emptyOutDir: true, target: 'node22',
    rollupOptions: { output: { entryFileNames: 'main.mjs' } }
  }
})
