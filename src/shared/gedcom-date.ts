import type { GedcomExportVersion } from './types'

const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** Kalender mit eigenen Monaten. Die Ergänzungstage der Republik (COMP) zählen höchstens sechs Tage. */
const otherCalendars = [
  {
    pattern: /^(?:@#DHEBREW@|HEBREW) (?:(?:(\d{1,2}) )?([A-Z]{3}) )?(\d{1,4})$/, tags: { '5.5.1': '@#DHEBREW@', '7.0': 'HEBREW' },
    months: ['TSH', 'CSH', 'KSL', 'TVT', 'SHV', 'ADR', 'ADS', 'NSN', 'IYR', 'SVN', 'TMZ', 'AAV', 'ELL']
  },
  {
    pattern: /^(?:@#DFRENCH R@|FRENCH_R) (?:(?:(\d{1,2}) )?([A-Z]{4}) )?(\d{1,2})$/, tags: { '5.5.1': '@#DFRENCH R@', '7.0': 'FRENCH_R' },
    months: ['VEND', 'BRUM', 'FRIM', 'NIVO', 'PLUV', 'VENT', 'GERM', 'FLOR', 'PRAI', 'MESS', 'THER', 'FRUC', 'COMP']
  }
]

function toOtherCalendar(value: string, version: GedcomExportVersion): string | null {
  for (const { pattern, tags, months: names } of otherCalendars) {
    const [matched, day, month, year] = value.toUpperCase().match(pattern) ?? []
    if (!matched) continue
    const longest = month === 'COMP' ? 6 : 30
    if ((month && !names.includes(month)) || (day && (Number(day) < 1 || Number(day) > longest))) return null
    return [tags[version], day && String(Number(day)), month, year].filter(Boolean).join(' ')
  }
  return null
}

function toDate(text: string, version: GedcomExportVersion): string | null {
  const value = text.trim()
  const other = toOtherCalendar(value, version)
  if (other) return other
  const iso = value.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)
  const german = value.match(/^(?:(\d{1,2})\.\s*)?(\d{1,2})\.\s*(\d{3,4})$/)
  if (iso || german) {
    const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : [german![3], german![2], german![1]]
    const monthName = months[Number(month) - 1]
    if (!monthName || !validDay(day)) return null
    return [day && String(Number(day)), monthName, String(Number(year))].filter(Boolean).join(' ')
  }
  const match = value.toUpperCase().match(
    /^(?:(?:@#D)?(GREGORIAN|JULIAN)@? )?(?:(?:(\d{1,2}) )?([A-Z]{3}) )?(\d{1,4})( (?:BCE|B\.C\.|BC))?$/
  )
  if (!match) return null
  const [, calendar, day, month, year, beforeChrist] = match
  if ((month && !months.includes(month)) || !validDay(day)) return null
  return [
    calendar === 'JULIAN' ? (version === '7.0' ? 'JULIAN' : '@#DJULIAN@') : '',
    day && String(Number(day)), month, year,
    beforeChrist && (version === '7.0' ? 'BCE' : 'B.C.')
  ].filter(Boolean).join(' ')
}

function validDay(day: string | undefined): boolean {
  return day === undefined || (Number(day) >= 1 && Number(day) <= 31)
}

const qualifiers: Array<[RegExp, string]> = [
  [/^(?:ABT|um|ca\.?|circa|etwa|ungefähr)\s+/i, 'ABT'],
  [/^(?:BEF|vor)\s+/i, 'BEF'],
  [/^(?:AFT|nach)\s+/i, 'AFT'],
  [/^CAL\s+/i, 'CAL'],
  [/^EST\s+/i, 'EST']
]

/**
 * Übersetzt eine frei eingegebene Datumsangabe in das GEDCOM-Format.
 * Liefert null, wenn sie sich nur als Text weitergeben lässt.
 */
export function toGedcomDate(text: string, version: GedcomExportVersion): string | null {
  const value = text.trim().replace(/\s+/g, ' ')
  const between = value.match(/^(?:BET|zwischen) (.+) (?:AND|und) (.+)$/i)
  const period = value.match(/^FROM (.+?)(?: TO (.+))?$/i)
  const until = value.match(/^TO (.+)$/i)
  if (between) {
    const [from, to] = [toDate(between[1], version), toDate(between[2], version)]
    return from && to ? `BET ${from} AND ${to}` : null
  }
  if (period) {
    const from = toDate(period[1], version)
    if (!period[2]) return from && `FROM ${from}`
    const to = toDate(period[2], version)
    return from && to ? `FROM ${from} TO ${to}` : null
  }
  if (until) {
    const to = toDate(until[1], version)
    return to && `TO ${to}`
  }
  for (const [pattern, keyword] of qualifiers) {
    if (!pattern.test(value)) continue
    const date = toDate(value.replace(pattern, ''), version)
    return date && `${keyword} ${date}`
  }
  return toDate(value, version)
}
