import { useLayoutEffect } from 'react'

/** In Millimetern, auf Hundertstel gerundet. */
export const toMillimetres = (pixels: number): number => Math.round(pixels * 25.4 / 96 * 100) / 100

/**
 * Setzt Papiergröße und Titel, solange die Druckseite offen ist. Der Titel gelangt in die Eigenschaften des PDFs.
 * Ein eingefügtes style-Element verbieten die Sicherheitsregeln des Servers.
 */
export function usePageSize(page: { width: number; height: number }, title: string): void {
  const [width, height] = [toMillimetres(page.width), toMillimetres(page.height)]
  useLayoutEffect(() => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`@page { size: ${width}mm ${height}mm; margin: 0 }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((entry) => entry !== sheet)
    }
  }, [width, height])
  useLayoutEffect(() => {
    const before = document.title
    document.title = title
    return () => {
      document.title = before
    }
  }, [title])
}
