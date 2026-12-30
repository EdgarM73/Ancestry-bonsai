import { pipe } from './streams'

/** Liest und schreibt die Sicherungsarchive (.abk) ohne Node; mehr als einfache ZIP-Dateien kann es nicht. */
const [localMark, centralMark, endMark] = [0x04034b50, 0x02014b50, 0x06054b50]
const unreadable = 'Die Datei ist kein lesbares Sicherungsarchiv.'

const crcTable = Uint32Array.from({ length: 256 }, (_, start) => {
  let value = start
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value
})

export function crc32(content: Uint8Array): number {
  let value = 0xffffffff
  for (let index = 0; index < content.length; index++) value = crcTable[(value ^ content[index]) & 0xff] ^ (value >>> 8)
  return (value ^ 0xffffffff) >>> 0
}

function dosTime(date: Date): number {
  return ((date.getFullYear() - 1980) << 25 | (date.getMonth() + 1) << 21 | date.getDate() << 16
    | date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1) >>> 0
}

export async function writeZip(entries: Record<string, Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = []
  const directory: Uint8Array[] = []
  const time = dosTime(new Date())
  let offset = 0
  for (const [name, content] of Object.entries(entries)) {
    const packed = await pipe(content, new CompressionStream('deflate-raw'))
    const encodedName = new TextEncoder().encode(name)
    // Dieselben Angaben stehen vor dem Eintrag und noch einmal im Verzeichnis am Ende.
    const describe = (view: DataView, at: number): void => {
      view.setUint16(at, 20, true)
      view.setUint16(at + 2, 0x0800, true)
      view.setUint16(at + 4, 8, true)
      view.setUint32(at + 6, time, true)
      view.setUint32(at + 10, crc32(content), true)
      view.setUint32(at + 14, packed.length, true)
      view.setUint32(at + 18, content.length, true)
      view.setUint16(at + 22, encodedName.length, true)
    }
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, localMark, true)
    describe(local, 4)
    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0, centralMark, true)
    central.setUint16(4, 20, true)
    describe(central, 6)
    central.setUint32(42, offset, true)
    parts.push(new Uint8Array(local.buffer), encodedName, packed)
    directory.push(new Uint8Array(central.buffer), encodedName)
    offset += 30 + encodedName.length + packed.length
  }
  const end = new DataView(new ArrayBuffer(22))
  const count = Object.keys(entries).length
  end.setUint32(0, endMark, true)
  end.setUint16(8, count, true)
  end.setUint16(10, count, true)
  end.setUint32(12, directory.reduce((sum, { length }) => sum + length, 0), true)
  end.setUint32(16, offset, true)
  return new Uint8Array(await new Blob([...parts, ...directory, new Uint8Array(end.buffer)] as BlobPart[]).arrayBuffer())
}

/** Liefert die Einträge nach Namen; jeder wird erst beim Aufruf entpackt und gegen seine Prüfsumme geprüft. */
export function readZip(archive: Uint8Array, limit: number): Map<string, () => Promise<Uint8Array>> {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.length)
  const entries = new Map<string, () => Promise<Uint8Array>>()
  try {
    let end = archive.length - 22
    while (view.getUint32(end, true) !== endMark) end--
    let at = view.getUint32(end + 16, true)
    for (let left = view.getUint16(end + 10, true); left > 0; left--) {
      if (view.getUint32(at, true) !== centralMark) throw new Error()
      const [flags, method] = [view.getUint16(at + 8, true), view.getUint16(at + 10, true)]
      const [checksum, packedLength, length] = [16, 20, 24].map((field) => view.getUint32(at + field, true))
      const [nameLength, extraLength, commentLength] = [28, 30, 32].map((field) => view.getUint16(at + field, true))
      const start = view.getUint32(at + 42, true)
      const name = new TextDecoder().decode(archive.subarray(at + 46, at + 46 + nameLength))
      at += 46 + nameLength + extraLength + commentLength
      if (view.getUint32(start, true) !== localMark) throw new Error()
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true)
      if (from + packedLength > archive.length) throw new Error()
      entries.set(name, async () => {
        if (flags & 1 || ![0, 8].includes(method) || length > limit) throw new Error(unreadable)
        const packed = archive.subarray(from, from + packedLength)
        let content: Uint8Array
        try {
          content = method === 0 ? packed.slice() : await pipe(packed, new DecompressionStream('deflate-raw'), length)
        } catch {
          throw new Error(unreadable)
        }
        if (content.length !== length || crc32(content) !== checksum) throw new Error(unreadable)
        return content
      })
    }
  } catch {
    throw new Error(unreadable)
  }
  return entries
}
