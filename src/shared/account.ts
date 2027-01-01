import type { Role } from './roles'

/** Ein Konto auf dem Server, wie es die Seite „Konten“ zeigt. */
export interface ListedAccount {
  id: string
  name: string
  origin: 'oidc' | 'invited'
  own: boolean
  /** Fehlt, wenn erst die nächste Anmeldung sie wieder verrät. */
  role?: Role
  /** Letzte Anmeldung über den Anmeldedienst. */
  signedInAt?: string
  /** Bei Eingeladenen der Tag der letzten Benutzung. */
  usedAt?: string
  /** Bis wann eine noch nicht angenommene Einladung gilt. */
  openUntil?: string
  /** Namen der verbundenen Geräte. */
  devices: string[]
  aiConnections: number
  readers: number
}
