import { withoutExtraData } from '../../shared/jpeg'
import { maxPictureBytes } from '../../shared/media'

/** Mehr hat kaum eine Kamera, und eine größere Zeichenfläche überfordert ältere Handys. */
const maxEdge = 6000

/**
 * Zeichnet das Foto neu, damit Standort, Gerät und alle übrigen Angaben der Kamera wegfallen. Die Drehung bleibt.
 * Gelingt es nicht, gibt es einen Fehler; das Original darf das Gerät nie verlassen.
 */
export async function cleanPhoto(bytes: Uint8Array): Promise<Uint8Array> {
  const image = await createImageBitmap(new Blob([new Uint8Array(bytes)])).catch(() => {
    throw new Error('Dieses Bild kann die App nicht lesen. Möglich sind zum Beispiel JPEG, PNG und WebP.')
  })
  try {
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
    const context = canvas.getContext('2d')!
    // JPEG kennt keine Durchsicht; ohne Hintergrund würde sie schwarz.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.92, 0.8, 0.6]) {
      const photo = await canvas.convertToBlob({ type: 'image/jpeg', quality })
      if (photo.type === 'image/jpeg' && photo.size <= maxPictureBytes) return withoutExtraData(new Uint8Array(await photo.arrayBuffer()))
    }
    throw new Error('Das Foto ist zu groß.')
  } finally {
    image.close()
  }
}
