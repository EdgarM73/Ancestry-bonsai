export type ForeignCalendar = 'hebrew' | 'islamic'

const word = (names: string): RegExp => new RegExp(`(?<![\\p{L}])(?:${names})(?!\\p{L})`, 'iu')

const hebrew = word('(?:#d)?hebrew|hebräisch\\p{L}*|jüdisch\\p{L}*|tischri|tishri|tishrei|cheschwan|marcheschwan|kislew|kislev|tewet|tevet'
  + '|schwat|shevat|adar|nisan|ijar|iyar|siwan|sivan|tammus|tammuz|elul')
/** Hidschri und das osmanische Rumi-Jahr; „osmanisch“ allein kann auch zu einer Beschreibung gehören. */
const islamic = word('rumi|hidschri|hidschra|hedschra|hijri|hicri'
  + '|(?:islamisch|osmanisch)(?=\\s*(?:\\)|$))|(?:islamisch|osmanisch)\\p{L}+\\s+(?:kalender|zeitrechnung|jahr)')
const anHegirae = /\d\s*AH(?!\p{L})|(?<!\p{L})AH\s*\d/u

/**
 * Der andere Kalender, zu dem ein Jahr gehört, wenn die Angabe einen nennt. Ein Jahr, das nur nach unserer Zählung
 * möglich ist, bleibt davon ausgenommen: „1906 (Rumi 1322)“ enthält 1906. Der Kalender der Französischen Republik
 * fehlt hier, weil seine Jahre höchstens zweistellig sind.
 */
export function foreignCalendarOf(date: string, year: number): ForeignCalendar | undefined {
  if (year > 3000) return hebrew.test(date) ? 'hebrew' : undefined
  return year <= 1500 && (islamic.test(date) || anHegirae.test(date)) ? 'islamic' : undefined
}
