const [maxEdge, keepBelow] = [1600, 300 * 1024]

/** Ein Kamerabild hat mehrere Megabyte; für den Bildschirm genügt ein Bruchteil. Die Drehung aus der Datei bleibt erhalten. */
export async function shrinkPicture(bytes: Uint8Array, type: string): Promise<{ type: string; bytes: Uint8Array } | undefined> {
  if (bytes.length <= keepBelow) return undefined
  const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type }))
  try {
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
    const context = canvas.getContext('2d')!
    // JPEG kennt keine Durchsicht; ohne Hintergrund würde sie schwarz.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const smaller = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer())
    return smaller.length < bytes.length ? { type: 'image/jpeg', bytes: smaller } : undefined
  } finally {
    image.close()
  }
}
