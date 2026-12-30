import { createHash } from 'node:crypto'
import type { KeyedAnniversary } from '../shared/anniversaries'

const dayMs = 24 * 60 * 60 * 1000
const maxLineBytes = 75

const compact = (time: number): string => new Date(time).toISOString().slice(0, 10).replaceAll('-', '')

const escapeText = (text: string): string => text.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n').replace(/\p{Cc}/gu, '')

/** Fortsetzungen beginnen mit einem Leerzeichen, das mitzählt. */
function fold(line: string): string {
  let [folded, bytes] = ['', 0]
  for (const character of line) {
    const size = Buffer.byteLength(character)
    if (bytes + size > maxLineBytes) {
      folded += '\r\n '
      bytes = 1
    }
    folded += character
    bytes += size
  }
  return folded
}

/** Ganztägige Termine nach RFC 5545. */
export function toCalendar(entries: KeyedAnniversary[], now: Date): string {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ancestry Bonsai//Jahrestage//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Jahrestage',
    ...entries.flatMap(({ key, datum, text }) => [
      // Unabhängig von Tag und Name: Nach einer Korrektur verschiebt sich der Termin, statt doppelt zu erscheinen.
      'BEGIN:VEVENT', `UID:${createHash('sha256').update(key).digest('hex').slice(0, 32)}-${datum.slice(0, 4)}@ancestry-bonsai`,
      `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(Date.parse(datum))}`, `DTEND;VALUE=DATE:${compact(Date.parse(datum) + dayMs)}`,
      `SUMMARY:${escapeText(text)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT'
    ]),
    'END:VCALENDAR'
  ]
  return lines.map((line) => `${fold(line)}\r\n`).join('')
}
