import type { GedcomExportVersion } from './types'

/** Maskiert "@", das in GEDCOM Verweise einleitet, und entfernt unzulässige Steuerzeichen. */
function escapeLine(value: string, version: GedcomExportVersion): string {
  const line = value.replace(/[\u0000-\u0008\u000B-\u001F]/g, '')
  return version === '7.0' ? line.replace(/^@/, '@@') : line.replace(/@/g, '@@')
}

export function escapeText(value: string, version: GedcomExportVersion): string {
  return escapeLine(value.replace(/[\r\n\u2028\u2029]+/g, ' ').trim(), version)
}

const maxValueLength = 200

/** GEDCOM 5.5.1 begrenzt Zeilen auf 255 Zeichen; getrennt wird nur innerhalb von Wörtern. */
function splitValue(value: string, limit: number): string[] {
  const parts: string[] = []
  let rest = value
  while (rest.length > limit) {
    let end = limit
    while (end > 1 && (/[\s@]/.test(rest[end - 1] + rest[end]) || /[\uDC00-\uDFFF]/.test(rest[end]))) end--
    if (end === 1) end = limit
    parts.push(rest.slice(0, end))
    rest = rest.slice(end)
  }
  return [...parts, rest]
}

/** Schreibt einen auch mehrzeiligen Text mit den nötigen Fortsetzungszeilen. */
export function textLines(
  level: number, tag: string, value: string | undefined, version: GedcomExportVersion, limit = maxValueLength
): string[] {
  const text = value?.trim()
  if (!text) return []
  return text.split(/\r\n|[\r\n\u2028\u2029]/).flatMap((line, index) => {
    const escaped = escapeLine(line, version)
    const [first, ...rest] = version === '7.0' ? [escaped] : splitValue(escaped, limit)
    return [
      `${index === 0 ? `${level} ${tag}` : `${level + 1} CONT`}${first && ` ${first}`}`,
      ...rest.map((part) => `${level + 1} CONC ${part}`)
    ]
  })
}
