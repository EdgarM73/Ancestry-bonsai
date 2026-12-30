/** Schickt Bytes durch einen Strom des Browsers und bricht ab, sobald mehr als „limit“ herauskommt. */
export async function pipe(
  content: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Number.POSITIVE_INFINITY
): Promise<Uint8Array> {
  const reader = new Blob([content as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream).getReader()
  const parts: Uint8Array[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.length
    if (length > limit) {
      await reader.cancel()
      throw new RangeError('Der entpackte Inhalt ist zu groß.')
    }
    parts.push(value)
  }
  const result = new Uint8Array(length)
  let at = 0
  for (const part of parts) {
    result.set(part, at)
    at += part.length
  }
  return result
}
