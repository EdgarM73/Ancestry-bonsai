// Baut die Karte der App aus Natural Earth (gemeinfrei). Einmal beim Entwickeln:
//   node scripts/build-map.mjs <Ordner mit den drei GeoJSON-Dateien>
// Quelle: github.com/nvkelso/natural-earth-vector, Ordner „geojson“.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { project } from '../src/shared/map-projection.ts'

const source = process.argv[2]
if (!source) throw new Error('Aufruf: node scripts/build-map.mjs <Ordner>')
const read = (name) => JSON.parse(readFileSync(join(source, `${name}.geojson`), 'utf8')).features

/** Länder, für die Binnengrenzen und Städte dazukommen. */
const detailed = new Set(['DEU', 'TUR', 'BIH'])
/** Natural Earth nennt diese Städte englisch oder ohne Sonderzeichen. */
const townNames = { Munich: 'München', Cologne: 'Köln', Hanover: 'Hannover', Icel: 'Mersin', Corum: 'Çorum', Samandagi: 'Samandağı' }

const round = (value) => Math.round(value * 100) / 100

/** Douglas-Peucker: lässt Punkte weg, die weniger als „tolerance“ von der Linie abweichen. */
function simplify(points, tolerance) {
  if (points.length < 3) return points
  const keep = new Set([0, points.length - 1])
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()
    const [a, b] = [points[first], points[last]]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    let far = 0, index = 0
    for (let i = first + 1; i < last; i++) {
      const p = points[i]
      const distance = length === 0 ? Math.hypot(p.x - a.x, p.y - a.y)
        : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / length
      if (distance > far) [far, index] = [distance, i]
    }
    if (far <= tolerance) continue
    keep.add(index)
    stack.push([first, index], [index, last])
  }
  return [...keep].sort((a, b) => a - b).map((i) => points[i])
}

function path(line, tolerance, closed) {
  const points = simplify(line.map(([longitude, latitude]) => project(latitude, longitude)), tolerance)
    .map(({ x, y }) => `${round(x)},${round(y)}`)
    .filter((point, i, all) => point !== all[i - 1])
  return points.length < (closed ? 3 : 2) ? '' : `M${points.join('L')}${closed ? 'Z' : ''}`
}

/** Alle Linien oder Ringe einer Fläche als ein Pfad. */
function shape({ type, coordinates }, tolerance) {
  const closed = type.endsWith('Polygon')
  const lines = type === 'LineString' ? [coordinates]
    : type === 'MultiPolygon' ? coordinates.flat() : coordinates
  return lines.map((line) => path(line, tolerance, closed)).join('')
}

const borders = read('ne_50m_admin_0_countries').map(({ geometry }) => shape(geometry, 0.02)).filter(Boolean)
const regions = read('ne_10m_admin_1_states_provinces_lines')
  .filter(({ properties }) => detailed.has(properties.ADM0_A3))
  .map(({ geometry }) => shape(geometry, 0.01)).filter(Boolean)
const towns = read('ne_10m_populated_places_simple')
  .map(({ properties }) => properties)
  .filter((town) => detailed.has(town.adm0_a3))
  .sort((a, b) => a.scalerank - b.scalerank || b.pop_max - a.pop_max)
  .map(({ name, latitude, longitude, scalerank }) => {
    const { x, y } = project(latitude, longitude)
    return [townNames[name] ?? name, round(x), round(y), scalerank]
  })

const target = join(import.meta.dirname, '../src/renderer/src/world-map.json')
const text = JSON.stringify({ borders, regions, towns })
writeFileSync(target, `${text}\n`)
const size = (part) => `${Math.round(JSON.stringify(part).length / 1024)} KB`
console.log(`Länder ${borders.length} (${size(borders)}), Binnengrenzen ${regions.length} (${size(regions)}), `
  + `Städte ${towns.length} (${size(towns)}), zusammen ${Math.round(Buffer.byteLength(text) / 1024)} KB`)
