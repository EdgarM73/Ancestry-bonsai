import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = import.meta.dirname

/** Baut die Docker-Version: „vite build“ die Oberfläche, „vite build --ssr“ den Server. */
export default defineConfig(({ isSsrBuild }) => isSsrBuild ? {
  root,
  publicDir: false,
  // Im Container fehlen die Entwicklungsabhängigkeiten; nur das Datenbankmodul lässt sich nicht einpacken.
  ssr: { noExternal: true, external: ['better-sqlite3'] },
  build: {
    outDir: resolve(root, 'out-server'), emptyOutDir: false, target: 'node22',
    rollupOptions: { output: { entryFileNames: 'main.mjs' } }
  }
} : {
  root: resolve(root, 'src/renderer'),
  plugins: [react()],
  build: {
    outDir: resolve(root, 'out-server/public'), emptyOutDir: true,
    rollupOptions: { input: resolve(root, 'src/renderer/server.html') }
  }
})
