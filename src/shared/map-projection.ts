// Ohne Importe: Auch „scripts/build-map.mjs“ lädt diese Datei, damit Karte und Punkte gleich gerechnet werden.

/** Mercator in Grad: Breite der Welt 360, Mitte bei 0/0, Norden oben (kleineres y). */
export function project(latitude: number, longitude: number): { x: number; y: number } {
  const limited = Math.max(-85, Math.min(85, latitude))
  const y = Math.atanh(Math.sin(limited * Math.PI / 180)) * 180 / Math.PI
  return { x: longitude, y: 0 - y }
}
