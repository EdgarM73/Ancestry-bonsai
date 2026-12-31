import type Database from 'better-sqlite3'
import { createHash, randomUUID } from 'node:crypto'
import type { NewPortrait, Portrait } from '../shared/types'
import { prepared } from './prepared'
import { readBytes } from './rows'

/** Ein Porträt ist im Stammbaum nur daumengroß; mehr würde jede Sicherung und jeden Abgleich aufblähen. */
export const maxPortraitBytes = 15 * 1024

/** Nur zu vorhandenen Personen und Medien. */
export function listPortraits(database: Database.Database, personIds: string[]): Portrait[] {
  if (!Array.isArray(personIds) || !personIds.every((id) => typeof id === 'string')) throw new Error('Die Personen sind ungültig.')
  return (prepared(database, `
    SELECT portrait.id, portrait.person_id AS personId, portrait.media_id AS mediaId, portrait.region_x AS x,
           portrait.region_y AS y, portrait.region_size AS size, portrait.image
    FROM portraits AS portrait JOIN people AS person ON person.id = portrait.person_id JOIN media ON media.id = portrait.media_id
    WHERE portrait.deleted_at IS NULL AND person.deleted_at IS NULL AND media.deleted_at IS NULL
      AND portrait.person_id IN (SELECT value FROM json_each(?))
    ORDER BY portrait.rowid
  `).all(JSON.stringify(personIds)) as Array<Omit<Portrait, 'url'> & { image: Buffer }>)
    .map(({ image, ...row }) => ({ ...row, url: `data:image/jpeg;base64,${readBytes(image).toString('base64')}` }))
}

function readJpeg(url: unknown): Buffer {
  const encoded = typeof url === 'string' ? url.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1] : undefined
  // Schon die Länge des Texts zeigt, ob das Bild zu groß ist.
  if (!encoded || encoded.length > maxPortraitBytes * 2) throw new Error('Das Porträt ist kein JPEG oder zu groß.')
  const bytes = Buffer.from(encoded, 'base64')
  const isJpeg = bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9
  if (!isJpeg || bytes.length > maxPortraitBytes) throw new Error('Das Porträt ist kein JPEG oder zu groß.')
  return bytes
}

/** Ein neues Porträt ersetzt das bisherige der Person. */
export function savePortrait(database: Database.Database, { personId, mediaId, x, y, size, url }: NewPortrait): Portrait {
  const image = readJpeg(url)
  const region = [x, y, size].map((value) => typeof value === 'number' ? Number(value.toFixed(6)) : Number.NaN)
  if (!region.every((value) => value >= 0 && value <= 1) || region[2] === 0) throw new Error('Der Ausschnitt ist ungültig.')
  const exists = (table: 'people' | 'media', id: string): boolean =>
    prepared(database, `SELECT 1 FROM ${table} WHERE id = ? AND deleted_at IS NULL`).get(id) !== undefined
  if (!exists('people', personId)) throw new Error('Person wurde nicht gefunden.')
  if (!exists('media', mediaId)) throw new Error('Medium wurde nicht gefunden.')
  const [id, now] = [randomUUID(), new Date().toISOString()]
  database.transaction(() => {
    prepared(database, 'UPDATE portraits SET deleted_at = ? WHERE person_id = ? AND deleted_at IS NULL').run(now, personId)
    prepared(database, `
      INSERT INTO portraits (id, person_id, media_id, region_x, region_y, region_size, sha256, image, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, personId, mediaId, ...region, createHash('sha256').update(image).digest('hex'), image, now)
  })()
  return { id, personId, mediaId, x: region[0], y: region[1], size: region[2], url }
}

export function deletePortrait(database: Database.Database, id: string): void {
  const { changes } = prepared(database, 'UPDATE portraits SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL')
    .run(new Date().toISOString(), id)
  if (changes !== 1) throw new Error('Das Porträt wurde nicht gefunden.')
}
