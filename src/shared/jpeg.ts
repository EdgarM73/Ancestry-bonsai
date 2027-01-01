const startOfScan = 0xda
const endOfImage = 0xd9

/** Beginnt der Inhalt eines Abschnitts mit dieser Kennung? */
const named = (jpeg: Uint8Array, at: number, name: string): boolean =>
  [...name].every((character, index) => jpeg[at + index] === character.charCodeAt(0))

/** Nach den Bilddaten folgt ein „FF“, hinter dem weder „00“ noch eine Wiederanlaufmarke noch ein weiteres „FF“ steht. */
function endOfScan(jpeg: Uint8Array, from: number): number {
  for (let at = from; at + 1 < jpeg.length; at++) {
    const next = jpeg[at + 1]
    if (jpeg[at] === 0xff && next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return at
  }
  return jpeg.length
}

interface Segment {
  from: number
  /** Beim Abschnitt mit den Bilddaten samt diesen. */
  to: number
  /** Was daran zu viel ist; ohne Angabe gehört der Abschnitt zum Bild. */
  extra?: string
}

/**
 * Die Abschnitte bis zum Bildende, samt diesem; undefined, wenn die Datei unvollständig ist. Erlaubt sind nur die, die
 * zum Anzeigen dienen: der JFIF-Kopf und das Farbprofil. Alles andere könnte Standort, Gerät oder ein zweites Bild tragen.
 */
function segmentsOf(jpeg: Uint8Array): Segment[] | undefined {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return undefined
  const segments: Segment[] = []
  let at = 2
  while (at < jpeg.length) {
    if (jpeg[at] !== 0xff) return undefined
    const marker = jpeg[at + 1]
    // Füllbytes vor einer Marke sind erlaubt.
    if (marker === 0xff) {
      at++
      continue
    }
    if (marker === endOfImage) return [...segments, { from: at, to: at + 2 }]
    const length = (jpeg[at + 2] << 8) | jpeg[at + 3]
    const end = at + 2 + length
    if (!(length >= 2) || end > jpeg.length) return undefined
    const isHeader = marker === 0xe0 && named(jpeg, at + 4, 'JFIF\0')
    const isProfile = marker === 0xe2 && named(jpeg, at + 4, 'ICC_PROFILE\0')
    const extra = marker === 0xfe ? 'ein Kommentar'
      : marker >= 0xe0 && marker <= 0xef && !isHeader && !isProfile ? `der Abschnitt APP${marker - 0xe0}` : undefined
    const to = marker === startOfScan ? endOfScan(jpeg, end) : end
    segments.push({ from: at, to, extra })
    at = to
  }
  return undefined
}

/** Nennt, was außer dem Bild im JPEG steckt; undefined, wenn es sauber ist. */
export function extraDataIn(jpeg: Uint8Array): string | undefined {
  const segments = segmentsOf(jpeg)
  if (!segments) return 'ein unvollständiges Bild'
  return segments.find(({ extra }) => extra)?.extra
    ?? (segments[segments.length - 1].to === jpeg.length ? undefined : 'Daten hinter dem Bild')
}

/**
 * Dasselbe Bild ohne alles, was nicht dazugehört. Manche Browser schreiben beim Neuzeichnen selbst einen Exif-Abschnitt,
 * den der Server ablehnt. Eine unvollständige Datei bleibt, wie sie ist.
 */
export function withoutExtraData(jpeg: Uint8Array): Uint8Array {
  const kept = segmentsOf(jpeg)?.filter(({ extra }) => !extra)
  if (!kept) return jpeg
  const parts = [jpeg.subarray(0, 2), ...kept.map(({ from, to }) => jpeg.subarray(from, to))]
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    result.set(part, at)
    at += part.length
  }
  return result
}
