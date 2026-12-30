import { toGedcomDate } from './gedcom-date'

/*
 * Vereinheitlicht Namen, Orte und Daten für den Personenvergleich. Verschiedene Schreibweisen sollen denselben Text
 * ergeben, und zwar auf jedem Gerät genau denselben. Deshalb hängt hier nichts von der eingestellten Sprache ab.
 * Jede Änderung am Ergebnis macht hochgeladene Kennzeichen unvergleichbar und braucht eine neue matchVersion.
 */

const specialLetters: Record<string, string> = {
  ß: 'ss', æ: 'a', œ: 'o', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i'
}

/** Kleinbuchstaben ohne Akzente; „ä“, „ae“ und „a“ fallen zusammen. Wörter bleiben durch Leerzeichen getrennt. */
export function foldText(text: string): string {
  return toWords(withoutAccents(text).replace(/([aou])e/g, '$1'))
}

/** Wie „foldText“, aber „ae“ bleibt stehen; für Tippfehler, bei denen es kein Umlaut ist. Gleich viele Wörter. */
export function foldAccents(text: string): string {
  return toWords(withoutAccents(text))
}

const withoutAccents = (text: string): string => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  .replace(/[ßæœøłđðþı]/g, (letter) => specialLetters[letter])

const toWords = (text: string): string => text.replace(/['’`]/g, '').replace(/[^\p{L}]+/gu, ' ').trim()

function simplify(word: string): string {
  return word
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/ch|ck|c/g, 'k').replace(/y/g, 'i').replace(/ie/g, 'i')
    .replace(/([aeiou])h(?=[^aeiou]|$)/g, '$1')
    .replace(/(.)\1+/g, '$1')
}

/** Formen, die in Kirchenbüchern und Abschriften für dieselbe Person wechseln. */
const givenNameVariants = [
  ['Johann', 'Johannes', 'Hans', 'Hanns', 'Joh'],
  ['Maria', 'Marie'],
  ['Anna', 'Anne'],
  ['Katharina', 'Katharine', 'Catharina', 'Kathrin', 'Katrina'],
  ['Elisabeth', 'Elisabetha', 'Elise', 'Lisbeth', 'Elsbeth'],
  ['Margaretha', 'Margarete', 'Margarethe', 'Margret', 'Grete', 'Greta'],
  ['Friedrich', 'Friederich', 'Fritz', 'Friedr'],
  ['Heinrich', 'Hinrich', 'Henrich', 'Heinr'],
  ['Wilhelm', 'Willi', 'Wilh'],
  ['Christian', 'Christianus'],
  ['Christina', 'Christine', 'Kristina'],
  ['Sophia', 'Sophie'],
  ['Magdalena', 'Magdalene', 'Lena'],
  ['Barbara', 'Barbe'],
  ['Michael', 'Michel'],
  ['Matthias', 'Mathes', 'Matthes'],
  ['Nikolaus', 'Niklas', 'Klaus'],
  ['Andreas', 'Andres'],
  ['Georg', 'Jörg'],
  ['Karl', 'Carolus'],
  ['Ludwig', 'Ludewig'],
  ['Dorothea', 'Dorothee'],
  ['Julia', 'Julie'],
  ['Emilia', 'Emilie'],
  ['Louise', 'Luise', 'Luisa']
]

const givenNameForms = new Map(givenNameVariants.flatMap((variants) => {
  const [main, ...others] = variants.map((name) => simplify(foldText(name)))
  return others.map((other): [string, string] => [other, main])
}))

/** Einzelne Vornamen in vereinheitlichter Form; Abkürzungen auf einen Buchstaben und Ordnungszahlen entfallen. */
export function givenNameKeys(text: string): string[] {
  return unique(foldText(text).split(' ')
    .filter((word) => word.length > 1 && !/^[ivx]+$/.test(word))
    .map(simplify)
    .map((word) => givenNameForms.get(word) ?? word))
}

const nameParticles = new Set([
  'von', 'vom', 'van', 'zu', 'zum', 'zur', 'der', 'den', 'dem', 'de', 'di', 'du', 'del', 'la', 'le', 'und', 'geb'
])

/** Nachnamen nach Klang; bei Doppelnamen jeder Teil für sich. */
export function surnameKeys(text: string): string[] {
  const words = foldText(text).split(' ').filter(Boolean)
  const main = words.filter((word) => !nameParticles.has(word))
  return unique((main.length > 0 ? main : words).map((word) => {
    const code = colognePhonetics(word)
    // Andere Schriften haben keinen Klangwert, und sehr kurze Werte träfen auf zu viele Namen zu.
    return code.length > 1 ? code : word
  }))
}

/** Kölner Phonetik; erwartet Text aus foldText. */
export function colognePhonetics(word: string): string {
  let codes = ''
  for (let index = 0; index < word.length; index++) {
    const before = word[index - 1] ?? ''
    const after = word[index + 1] ?? ''
    codes += letterCode(word[index], before, after)
  }
  const joined = codes.replace(/(.)\1+/g, '$1').replaceAll('-', '')
  return joined.slice(0, 1) + joined.slice(1).replaceAll('0', '')
}

function letterCode(letter: string, before: string, after: string): string {
  const next = (letters: string): boolean => after !== '' && letters.includes(after)
  if ('aeijouy'.includes(letter)) return '0'
  if (letter === 'b') return '1'
  if (letter === 'p') return next('h') ? '3' : '1'
  if (letter === 'd' || letter === 't') return next('csz') ? '8' : '2'
  if ('fvw'.includes(letter)) return '3'
  if ('gkq'.includes(letter)) return '4'
  if (letter === 'x') return before !== '' && 'ckq'.includes(before) ? '8' : '48'
  if (letter === 'l') return '5'
  if (letter === 'm' || letter === 'n') return '6'
  if (letter === 'r') return '7'
  if (letter === 's' || letter === 'z') return '8'
  if (letter === 'c') {
    if (before === '') return next('ahkloqrux') ? '4' : '8'
    return !'sz'.includes(before) && next('ahkoqux') ? '4' : '8'
  }
  // „h“ ist stumm. Es trennt auch keine gleichen Laute.
  return ''
}

/** Nur der Ort selbst; Kreis, Land und Zusätze wie „am Main“ schreibt jeder anders. */
export function placeKey(text: string | undefined): string | undefined {
  const [first] = (text ?? '').replace(/\([^)]*\)/g, ' ').split(/[,;/]/)
  const words = foldText(first).split(' ')
  const end = words.findIndex((word, index) => index > 0 && /^(?:am|an|a|im|in|i|ob|bei|b|auf|vor)$/.test(word))
  const name = words.slice(0, end < 0 ? undefined : end).map((word) => word === 'st' ? 'sankt' : word)
  return name.map(simplify).join(' ') || undefined
}

export interface MatchDate {
  year: number
  /** Ob das Jahr als genau gilt. */
  exact: boolean
  /** Tag, Monat und Jahr, nur bei einer vollständigen Angabe. */
  day?: string
}

/** Liest, was sich vergleichen lässt. Zeiträume, „vor“, „nach“ und andere Zeitrechnungen ergeben nichts. */
export function matchDate(text: string | undefined): MatchDate | undefined {
  const date = text && toGedcomDate(text, '7.0')
  // „BEF“ und „AFT“ sehen wie Monate aus und müssen vorher ausscheiden.
  const match = date && !/^(?:BEF|AFT) /.test(date)
    && date.match(/^(ABT |CAL |EST )?(JULIAN )?(?:(?:(\d{1,2}) )?([A-Z]{3}) )?(\d{3,4})$/)
  if (!match) return undefined
  const [, approximate, julian, day, month, year] = match
  const exact = !approximate
  return {
    year: Number(year),
    exact,
    // Der julianische Tag weicht ab und würde nie zum gregorianischen passen.
    ...(exact && !julian && day ? { day: `${day} ${month} ${Number(year)}` } : {})
  }
}

export const unique = <T>(values: T[]): T[] => [...new Set(values)]
