/** Seite, auf der Verwandte eine Einladung annehmen; dahinter steht der einmalige Code. */
export const invitationPath = '/einladung/'
export const invitationDays = 7

/** Verwalten gibt es per Einladung nicht: Damit ließe sich der ganze Bestand mitnehmen oder ersetzen. */
export type InvitedRole = 'editor' | 'viewer'

/** Ein Konto, das durch eine Einladung entstanden ist, also ohne den Anmeldedienst. */
export interface InvitedAccount {
  id: string
  name: string
  role: InvitedRole
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
  /** Bis wann eine noch nicht angenommene Einladung gilt. */
  openUntil?: string
}

export interface Invitation {
  name: string
  url: string
}
