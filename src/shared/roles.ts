/** Rollen auf dem Server, siehe docs/Konzept-Rollen.md. Die Desktop-App kennt nur einen Benutzer, der alles darf. */
export type Role = 'admin' | 'editor' | 'viewer'

export const roleNames: Record<Role, string> = { admin: 'Verwalten', editor: 'Bearbeiten', viewer: 'Ansehen' }

/** Jede Rolle darf auch alles, was die folgenden dürfen. */
const order: Role[] = ['admin', 'editor', 'viewer']

/**
 * Die nötige Rolle je Anfrage. Was hier fehlt, beantwortet der Server niemandem. Was „viewer“ darf, muss außerdem
 * „readPublicRecords“ ohne private Personen liefern. „readOnlyChannels“ taugt als Tabelle nicht: Auch das
 * Herunterladen der Sicherung ändert nichts am Stammbaum.
 */
const requiredRoles: Record<string, Role> = {
  'session:info': 'viewer', 'session:end': 'viewer', 'settings:get': 'viewer', 'settings:save': 'viewer',
  'tree:revision': 'viewer',
  'people:list': 'viewer', 'people:search': 'editor', 'people:create': 'editor', 'people:update': 'editor',
  'people:mark-private': 'editor', 'people:delete': 'editor', 'people:restore': 'editor', 'people:list-deleted': 'editor',
  'places:rename': 'editor',
  'people:merge-problem': 'editor', 'people:merge': 'editor', 'deleted:list': 'editor', 'deleted:restore': 'editor',
  'relationships:list': 'viewer', 'relationships:create': 'editor', 'relationships:update': 'editor',
  'relationships:remove': 'editor',
  'sources:list': 'viewer', 'sources:save': 'editor', 'sources:delete': 'editor', 'citations:save': 'editor',
  'citations:delete': 'editor',
  'media:list': 'viewer', 'media:preview': 'viewer', 'media:save': 'editor', 'media:delete': 'editor',
  'media:link': 'editor', 'media:unlink': 'editor', 'media:add-photo': 'editor',
  'tasks:list': 'editor', 'tasks:save': 'editor', 'tasks:delete': 'editor',
  'participants:list': 'viewer', 'participants:save': 'editor', 'participants:delete': 'editor',
  'repositories:list': 'viewer', 'repositories:save': 'editor', 'repositories:delete': 'editor',
  'places:list-details': 'viewer', 'places:save-details': 'editor',
  'portraits:list': 'viewer', 'portraits:save': 'editor', 'portraits:delete': 'editor',
  // Den Zustand des Abgleichs sehen und Widersprüche entscheiden; der Server übernimmt Änderungen ohnehin von selbst.
  'sync:check': 'editor', 'sync:apply': 'editor', 'sync:list-open': 'editor', 'sync:decide': 'editor',

  'gedcom:select': 'admin', 'gedcom:import': 'admin', 'gedcom:check-export': 'admin', 'gedcom:export': 'admin',
  'backup:create': 'admin', 'backup:restore': 'admin',
  'sync:select-folder': 'admin', 'sync:set-up': 'admin', 'sync:join': 'admin', 'sync:publish': 'admin',
  'sync:unlock': 'admin', 'sync:leave': 'admin', 'sync:remove-device': 'admin',
  'access:list': 'admin', 'access:create': 'admin', 'access:pair': 'admin', 'access:remove': 'admin',
  'account:list': 'admin', 'account:sign-out': 'admin',
  'invite:create': 'admin', 'invite:renew': 'admin', 'invite:remove': 'admin',
  'reader:list': 'admin', 'reader:create': 'admin', 'reader:remove': 'admin',
  'guest:status': 'admin', 'guest:set-password': 'admin', 'guest:remove': 'admin',
  // Eigene Verbindungen mit KI-Programmen; alle sieht und trennt nur „admin“.
  'ai:status': 'viewer', 'ai:remove': 'viewer', 'ai:enable': 'admin', 'ai:disable': 'admin'
}

export const roleChannels: readonly string[] = Object.keys(requiredRoles)

export function requiredRole(channel: string): Role | undefined {
  return Object.hasOwn(requiredRoles, channel) ? requiredRoles[channel] : undefined
}

export function isAllowed(role: Role, channel: string): boolean {
  const required = requiredRole(channel)
  return required !== undefined && order.includes(role) && order.indexOf(role) <= order.indexOf(required)
}
