import { useLayoutEffect } from 'react'

/** In Millimetern, auf Hundertstel gerundet. */
export const toMillimetres = (pixels: number): number => Math.round(pixels * 25.4 / 96 * 100) / 100

/** Ränder und Seitenzahl für fließenden Text. Kennt der Browser die Seitenzahl nicht, fehlt nur diese. */
const textMargins = `margin: 15mm 15mm 18mm; @bottom-right { content: "Seite " counter(page) " von " counter(pages); font: 9pt sans-serif }`

/**
 * Setzt Papiergröße und Titel, solange die Druckseite offen ist. Der Titel gelangt in die Eigenschaften des PDFs.
 * Mit „flowing“ bricht der Browser den Text selbst um; sonst füllt jedes Blatt seine Seite bis zum Rand.
 * Ein eingefügtes style-Element verbieten die Sicherheitsregeln des Servers.
 */
export function usePageSize(page: { width: number; height: number }, title: string, flowing = false): void {
  const [width, height] = [toMillimetres(page.width), toMillimetres(page.height)]
  useLayoutEffect(() => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`@page { size: ${width}mm ${height}mm; ${flowing ? textMargins : 'margin: 0'} }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((entry) => entry !== sheet)
    }
  }, [width, height, flowing])
  useLayoutEffect(() => {
    const before = document.title
    document.title = title
    return () => {
      document.title = before
    }
  }, [title])
}
