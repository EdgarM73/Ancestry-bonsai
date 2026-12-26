import { collectKin } from './kinship'
import type { Relationship } from './types'

export const relationshipLabels: Record<Relationship['type'], string> = {
  parent_child: 'Elternteil des Kindes',
  partner: 'Ehe oder Partnerschaft',
  adoptive_parent_child: 'Adoptivbeziehung',
  foster_parent_child: 'Pflegebeziehung'
}

type Link = Pick<Relationship, 'id' | 'type' | 'fromPersonId' | 'toPersonId'>

export function samePair(left: Omit<Link, 'id' | 'type'>, right: Omit<Link, 'id' | 'type'>): boolean {
  return (left.fromPersonId === right.fromPersonId && left.toPersonId === right.toPersonId)
    || (left.fromPersonId === right.toPersonId && left.toPersonId === right.fromPersonId)
}

/** Prüft eine neue oder geänderte Beziehung gegen alle übrigen; Partnerschaften haben keine Richtung. */
export function assertRelationshipAllowed(relationships: Link[], input: Link): void {
  if (!input.fromPersonId || !input.toPersonId) throw new Error('Beide Personen sind erforderlich.')
  if (input.fromPersonId === input.toPersonId) {
    throw new Error('Eine Person kann nicht mit sich selbst verknüpft werden.')
  }
  const others = relationships.filter((relationship) => relationship.id !== input.id)
  if (others.some((relationship) => relationship.type === input.type && (input.type === 'partner'
    ? samePair(relationship, input)
    : relationship.fromPersonId === input.fromPersonId && relationship.toPersonId === input.toPersonId))) {
    throw new Error('Diese Beziehung ist bereits vorhanden.')
  }
  if (input.type !== 'partner'
    && collectKin(input.toPersonId, others as Relationship[], 'descendants').has(input.fromPersonId)) {
    throw new Error('Die Beziehung würde einen Vorfahr-/Nachfahrenkreis erzeugen.')
  }
}

/**
 * Prüft den Wechsel der Art. Die beteiligten Personen bleiben dieselben, dürfen aber die Plätze tauschen.
 * Angaben, die nur eine Partnerschaft tragen kann, gingen verloren und müssen deshalb vorher entfernt werden.
 */
export function assertRelationshipChange(
  relationships: Link[], existing: Relationship, input: Relationship, hasRecords: boolean
): void {
  if (!['active', 'ended', 'unknown'].includes(input.status)) throw new Error('Der Beziehungsstatus ist ungültig.')
  if (!['parent_child', 'partner', 'adoptive_parent_child', 'foster_parent_child'].includes(input.type)) {
    throw new Error('Die Art der Beziehung ist ungültig.')
  }
  if (!samePair(existing, input)) throw new Error('Die beteiligten Personen lassen sich nicht ändern.')
  if (existing.type === 'partner' && input.type !== 'partner') {
    const { marriage, divorce, notes, events } = existing
    if (marriage || divorce || notes || events?.length || hasRecords) {
      throw new Error('Zu dieser Partnerschaft gibt es noch Angaben, etwa Heirat, Notizen, Belege oder Medien. '
        + 'Bitte entfernen und speichern Sie diese zuerst, dann lässt sich die Art ändern.')
    }
  }
  if (existing.type !== input.type || existing.fromPersonId !== input.fromPersonId) {
    assertRelationshipAllowed(relationships, input)
  }
}

/** Setzt die neue Person auf den noch freien Platz. */
export function withNewPerson(relationship: Relationship, personId: string): Relationship {
  if (Boolean(relationship.fromPersonId) === Boolean(relationship.toPersonId)) {
    throw new Error('Genau eine der beiden Personen muss schon vorhanden sein.')
  }
  return relationship.fromPersonId
    ? { ...relationship, toPersonId: personId } : { ...relationship, fromPersonId: personId }
}
