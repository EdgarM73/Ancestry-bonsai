import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { imageType } from '../main/media-files'

/**
 * Legt ein Foto unter seinem geprüften Namen ab. Ein vorhandenes wird nie ersetzt; „false“ heißt, dass dort schon ein
 * anderes liegt. Dasselbe noch einmal zu senden ist erlaubt, denn vielleicht ging nur die Antwort verloren.
 */
export async function storePhoto(folder: string, file: string, photo: Buffer): Promise<boolean> {
  if (imageType(photo) !== 'image/jpeg') throw new Error('Das ist kein Foto im Format JPEG.')
  const target = join(folder, file)
  const present = await readFile(target).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined
    throw error
  })
  if (present) return present.equals(photo)
  await mkdir(folder, { recursive: true })
  const partial = `${target}.unfertig`
  try {
    await writeFile(partial, photo, { flush: true })
    await rename(partial, target)
  } finally {
    await rm(partial, { force: true })
  }
  return true
}
