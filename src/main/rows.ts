/** Wandelt die NULL-Werte einer Datenbankzeile in fehlende Felder um. */
export function withoutNulls<T>(row: unknown): T {
  return Object.fromEntries(Object.entries(row as object).filter(([, value]) => value !== null)) as T
}
