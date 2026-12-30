import type { MediaPreview } from '../shared/types'
import { seal, unseal } from './sync-folder'

/** Die Brücke des Handys hält jedes Bild mehrfach im Speicher. */
export const maxPictureBytes = 20 * 1024 * 1024

export type Picture = { type: string; bytes: Buffer } | { problem: string }

export const isPictureId = (id: string): boolean => /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(id)

const placeOf = (id: string): string => `bild/${id}`

/** Mit dem Schlüssel des Abgleichs verschlüsselt: Der Zugang eines Geräts allein öffnet weiterhin nichts. */
export function sealPicture(key: Buffer, id: string, picture: Picture): Promise<Buffer> {
  const { bytes, ...info } = 'bytes' in picture ? picture : { ...picture, bytes: Buffer.alloc(0) }
  return seal(key, placeOf(id), Buffer.concat([Buffer.from(`${JSON.stringify(info)}\n`), bytes]))
}

export async function openPicture(key: Buffer, id: string, sealed: Buffer): Promise<Picture> {
  const content = await unseal(key, placeOf(id), sealed)
  const end = content?.indexOf(10) ?? -1
  if (!content || end < 0) return { problem: 'Das Bild ist nicht vollständig angekommen.' }
  const info = JSON.parse(content.subarray(0, end).toString('utf8')) as { type?: string; problem?: string }
  return info.type ? { type: info.type, bytes: content.subarray(end + 1) } : { problem: info.problem ?? 'Das Bild fehlt.' }
}

export const toPreview = (picture: Picture): MediaPreview =>
  'problem' in picture ? picture : { url: `data:${picture.type};base64,${picture.bytes.toString('base64')}` }

const photoPlaceOf = (file: string): string => `foto/${file}`

export const sealPhoto = (key: Buffer, file: string, photo: Buffer): Promise<Buffer> => seal(key, photoPlaceOf(file), photo)

/** Fehlt bei falschem Schlüssel, falschem Namen oder unvollständigem Inhalt. */
export const openPhoto = (key: Buffer, file: string, sealed: Buffer): Promise<Buffer | undefined> => unseal(key, photoPlaceOf(file), sealed)
