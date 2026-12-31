import { createHash } from 'node:crypto'

const digest = (...parts: unknown[]): string => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 32)

/**
 * Kennungen, die auf jedem Gerät gleich ausfallen. Zwei Geräte tragen dieselbe Datei getrennt nach und geben
 * demselben Ort getrennt Angaben; daraus darf jeweils nur eine Zeile entstehen.
 */
export const placeId = (name: string): string => `p-${digest(name)}`
export const importedRepositoryId = (importKey: string): string => `r-${digest(importKey)}`
export const importedParticipantId = (importId: string, ownerId: string, line: number): string => `b-${digest(importId, ownerId, line)}`
export const importedSourceLinkId = (sourceId: string, mediaId: string): string => `l-${digest(sourceId, mediaId)}`
