/** Kurzer Prüfwert eines Textes, um Änderungen zu erkennen; schützt nicht vor Absicht. */
export function shortHash(text: string): string {
  let hash = 0x811c9dc5
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0
  return hash.toString(16).padStart(8, '0')
}
