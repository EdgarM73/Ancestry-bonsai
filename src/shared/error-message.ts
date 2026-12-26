/** Meldungen von Betriebssystem und SQLite, wenn kein Platz mehr ist oder ein Kontingent erschöpft ist. */
const noSpace = /^(?:ENOSPC|EDQUOT)\b|^database or disk is full$/

/** Entfernt den technischen Vorspann, den Electron Fehlern aus dem Hauptprozess voranstellt. */
export function errorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  const message = text
    .replace(/^Error invoking remote method '[^']*': /, '')
    .replace(/^(?:[A-Z]\w*)?Error: /, '')
  return noSpace.test(message)
    ? 'Der Datenträger ist voll. Bitte geben Sie Speicherplatz frei und versuchen Sie es erneut.' : message
}
