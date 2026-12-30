import { useLayoutEffect, useRef, useState } from 'react'

const normalSize = 16

/**
 * Wie viel größer Schrift hier erscheint als üblich, mindestens 1. Gemessen wird echter Text: Android vergrößert ihn
 * für die ganze App, ohne dass sich die Einheit „rem“ darauf verlassen ließe. „probe“ gehört an ein Element mit der
 * Klasse „font-probe“.
 */
export function useFontScale() {
  const probe = useRef<HTMLSpanElement>(null)
  const [fontScale, setFontScale] = useState(1)
  useLayoutEffect(() => {
    const element = probe.current
    if (!element) return
    const measure = (): void => setFontScale(Math.max(1, element.offsetHeight / normalSize))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { probe, fontScale }
}
