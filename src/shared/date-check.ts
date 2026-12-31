import { foreignCalendarOf } from './foreign-calendar'
import type { Person, Relationship } from './types'

const months: Record<string, number> = {
  januar: 1, jänner: 1, februar: 2, märz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10,
  november: 11, dezember: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
}
const monthNames = Object.keys(months).join('|')

/** Vierstellige Jahre genügen: So meldet sich die Prüfung nicht schon, während das Jahr noch getippt wird. */
const patterns: Array<[RegExp, (parts: string[]) => [day: number, month: number, year: number]]> = [
  [/(?<!\d)(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?!\d)/g, ([day, month, year]) => [Number(day), Number(month), Number(year)]],
  [/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, ([year, month, day]) => [Number(day), Number(month), Number(year)]],
  [new RegExp(`(?<!\\d)(\\d{1,2})\\.?\\s*(${monthNames})\\s+(\\d{4})(?!\\d)`, 'gi'),
    ([day, month, year]) => [Number(day), months[month.toLowerCase()], Number(year)]]
]

function exists(day: number, month: number, year: number): boolean {
  // Nach dem julianischen Kalender ist jedes vierte Jahr ein Schaltjahr, auch 1900.
  const days = [31, year % 4 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  return days !== undefined && day >= 1 && day <= days
}

/** Hinweis auf einen Tag, den es nicht gibt. Freie Angaben wie „um 1900“ bleiben unbeanstandet. */
export function dateProblem(date: string | undefined): string | undefined {
  for (const [pattern, read] of patterns) {
    for (const [text, ...parts] of (date ?? '').matchAll(pattern)) {
      const day = read(parts)
      if (!foreignCalendarOf(date!, day[2]) && !exists(...day)) return `Den ${text} gibt es nicht. Bitte prüfen.`
    }
  }
  return undefined
}

export interface ExactDay { day: number; month: number; year: number }

/** Nur, wenn die ganze Angabe ein genauer Tag ist; „um 12.3.1950“ und Zeiträume sind keiner. */
export function readExactDay(date: string | undefined): ExactDay | undefined {
  const text = date?.trim() ?? ''
  for (const [pattern, read] of patterns) {
    const [match] = text.matchAll(pattern)
    if (match?.[0] !== text) continue
    const [day, month, year] = read(match.slice(1))
    return exists(day, month, year) ? { day, month, year } : undefined
  }
  return undefined
}

/** Jahr und Zeitrechnung; undefined, wenn die Angabe nach einer Seite offen ist oder kein vierstelliges Jahr enthält. */
function comparableYear(date: string | undefined): { year: number; era: string } | undefined {
  const text = date?.trim() ?? ''
  if (/^(?:vor|nach|zwischen|von|bis|ab|BEF|AFT|BET|FROM|TO)\s/i.test(text)) return undefined
  const match = text.match(/(?<!\d)(\d{4})(?:-\d{1,2}){0,2}(?!\d)(.*)$/)
  if (!match) return undefined
  const year = Number(match[1])
  return { year, era: foreignCalendarOf(text, year) ?? match[2].trim() }
}

/** Vor Christus zählen die Jahre rückwärts. */
const countsDown = /^(?:v\.?\s*(?:chr|u\.?\s*z)|vor\s+(?:chr|unserer)|b\.?\s*c)/i

export function yearsBetween(from: string | undefined, to: string | undefined): number | undefined {
  const [start, end] = [comparableYear(from), comparableYear(to)]
  if (!start || !end || start.era !== end.era) return undefined
  return countsDown.test(start.era) ? start.year - end.year : end.year - start.year
}

export function lifeProblem({ birthDate, death }: Person): string | undefined {
  const years = yearsBetween(birthDate, death?.date)
  return years !== undefined && years < 0 ? 'Der Tod läge vor der Geburt. Bitte prüfen.' : undefined
}

const youngestParent = 12

/** Nur bei leiblichen Eltern; bei Adoption und Pflege sagt das Alter nichts aus. */
export function ageProblem(
  type: Relationship['type'], parent: Person | undefined, child: Person | undefined
): string | undefined {
  const years = type === 'parent_child' ? yearsBetween(parent?.birthDate, child?.birthDate) : undefined
  if (years === undefined || years >= youngestParent) return undefined
  if (years < 0) return 'Das Kind wäre vor dem Elternteil geboren. Bitte die Geburtsdaten prüfen.'
  return years === 0 ? 'Kind und Elternteil wären im selben Jahr geboren. Bitte die Geburtsdaten prüfen.'
    : `Der Elternteil wäre bei der Geburt erst etwa ${years} Jahre alt. Bitte die Geburtsdaten prüfen.`
}
