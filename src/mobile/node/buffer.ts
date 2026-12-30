/**
 * Der benutzte Teil von Buffer für Umgebungen ohne Node. „sqlite.ts“ und „src/main“ verlassen sich darauf, dass
 * „toString“ den Inhalt liefert; bei einem gewöhnlichen Uint8Array ergäbe das ohne Fehler eine Zahlenliste.
 */
type Encoding = 'utf8' | 'base64' | 'hex'

const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
const chunkBytes = 0x8000

export class MobileBuffer extends Uint8Array {
  static override from(value: unknown, encoding: unknown = 'utf8'): MobileBuffer {
    if (typeof value === 'string') {
      if (encoding === 'base64') {
        // Wie in Node zählen fremde Zeichen nicht, und das Auffüllen am Ende darf fehlen.
        const text = value.replace(/-/g, '+').replace(/_/g, '/').split('=')[0].replace(/[^A-Za-z0-9+/]/g, '')
        const binary = atob(text.length % 4 === 1 ? text.slice(0, -1) : text)
        const result = new MobileBuffer(binary.length)
        for (let index = 0; index < binary.length; index++) result[index] = binary.charCodeAt(index)
        return result
      }
      if (encoding !== 'utf8') throw new TypeError(`Kodierung ${String(encoding)} fehlt.`)
      const bytes = new TextEncoder().encode(value)
      return new MobileBuffer(bytes.buffer, bytes.byteOffset, bytes.length)
    }
    if (value instanceof ArrayBuffer) return new MobileBuffer(value)
    return new MobileBuffer(value as ArrayLike<number>)
  }

  static alloc(length: number): MobileBuffer {
    return new MobileBuffer(length)
  }

  static concat(parts: Uint8Array[]): MobileBuffer {
    const result = new MobileBuffer(parts.reduce((sum, { length }) => sum + length, 0))
    let at = 0
    for (const part of parts) {
      result.set(part, at)
      at += part.length
    }
    return result
  }

  equals(other: Uint8Array): boolean {
    return this.length === other.length && this.every((byte, index) => byte === other[index])
  }

  override toString(encoding: Encoding = 'utf8'): string {
    if (encoding === 'utf8') return decoder.decode(this)
    if (encoding === 'hex') return Array.from(this, (byte) => byte.toString(16).padStart(2, '0')).join('')
    if (encoding !== 'base64') throw new TypeError(`Kodierung ${String(encoding)} fehlt.`)
    let binary = ''
    for (let start = 0; start < this.length; start += chunkBytes) {
      binary += String.fromCharCode(...new Uint8Array(this.buffer, this.byteOffset + start, Math.min(chunkBytes, this.length - start)))
    }
    return btoa(binary)
  }
}
