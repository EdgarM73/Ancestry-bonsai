import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const shim = (name: string): string => fileURLToPath(new URL(`src/mobile/node/${name}.ts`, import.meta.url))

/** Was „src/main“ von Node braucht und im Worker ohne Node ersetzt wird. */
export const nodeShims: Record<string, string> = {
  'node:crypto': shim('crypto'),
  'node:util': shim('util'),
  'node:zlib': shim('zlib')
}

/** Vite ersetzt alles Übrige von Node still durch leere Module; der Fehler fiele erst beim Benutzen auf. */
export const refuseNode: Plugin = {
  name: 'refuse-node',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source.startsWith('node:') || ['better-sqlite3', 'adm-zip', 'electron'].includes(source)) {
      throw new Error(`Der Worker darf „${source}“ nicht laden (aus ${importer}).`)
    }
  }
}
