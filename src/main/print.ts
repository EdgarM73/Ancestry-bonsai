import type { WebContentsPrintOptions } from 'electron'

/** Prüft die Angaben aus dem Fenster. Die genaue Blattgröße steht zusätzlich in der Seite. */
export function printOptions(paper: unknown, landscape: unknown): WebContentsPrintOptions {
  if ((paper !== 'A4' && paper !== 'A3') || typeof landscape !== 'boolean') {
    throw new Error('Papier oder Format wird nicht unterstützt.')
  }
  return { silent: false, printBackground: true, pageSize: paper, landscape }
}

/** Liefert false, wenn der Druckdialog abgebrochen wurde. */
export function finishPrint(success: boolean, reason: string): boolean {
  if (success) return true
  if (/cancel/i.test(reason)) return false
  throw new Error('Der Druckauftrag ist gescheitert.')
}
