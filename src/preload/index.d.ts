import type { Api } from '../shared/api'

declare global {
  interface Window {
    /** Zusammenführen, Medien, Export, Sicherung und Geräteabgleich fehlen in der Browser-Variante. */
    api: Api
  }
}

export {}
