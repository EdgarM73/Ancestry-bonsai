/** Wandelt die NULL-Werte einer Datenbankzeile in fehlende Felder um. */
export function withoutNulls<T>(row: unknown): T {
  return Object.fromEntries(Object.entries(row as object).filter(([, value]) => value !== null)) as T
}

/** Dateien stehen je nach Herkunft als Bytes oder, bei sehr alten Importen, als Text in der Datenbank. */
export const readBytes = (content: Buffer | Uint8Array | string): Buffer => Buffer.from(content as string)
