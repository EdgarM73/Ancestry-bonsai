import type { WebContentsPrintOptions } from 'electron'
import type { PrintKind } from '../shared/types'

/** Prüft die Angaben aus dem Fenster. Die genaue Blattgröße steht zusätzlich in der Seite. */
export function printOptions(paper: unknown, landscape: unknown): WebContentsPrintOptions {
  if ((paper !== 'A4' && paper !== 'A3') || typeof landscape !== 'boolean') {
    throw new Error('Papier oder Format wird nicht unterstützt.')
  }
  return { silent: false, printBackground: true, pageSize: paper, landscape }
}

const pdfKinds: Record<PrintKind, { title: string; fileName: string }> = {
  tree: { title: 'Stammbaum als PDF speichern', fileName: 'stammbaum' },
  list: { title: 'Liste als PDF speichern', fileName: 'liste' }
}

/** Fenstertitel und Vorschlag für den Dateinamen, der keine Namen verrät. */
export function pdfNames(kind: unknown): { title: string; fileName: string } {
  if (typeof kind !== 'string' || !Object.hasOwn(pdfKinds, kind)) throw new Error('Diese Art von PDF gibt es nicht.')
  return pdfKinds[kind as PrintKind]
}

/** Liefert false, wenn der Druckdialog abgebrochen wurde. */
export function finishPrint(success: boolean, reason: string): boolean {
  if (success) return true
  if (/cancel/i.test(reason)) return false
  throw new Error('Der Druckauftrag ist gescheitert.')
}
