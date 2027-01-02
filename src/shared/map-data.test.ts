import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { project } from './map-projection'

const file = join(__dirname, '../renderer/src/world-map.json')

describe('Projektion der Karte', () => {
  it('legt Null in die Mitte, Norden nach oben und begrenzt die Pole', () => {
    expect(project(0, 0)).toEqual({ x: 0, y: 0 })
    expect(project(0, 180).x).toBe(180)
    expect(project(48, 10).y).toBeLessThan(0)
    expect(project(90, 0)).toEqual(project(85, 0))
    expect(project(-90, 0).y).toBeCloseTo(-project(90, 0).y)
    expect(project(60, 0).y).toBeCloseTo(-75.456, 2)
  })
})

describe('Kartendaten', () => {
  const map = JSON.parse(readFileSync(file, 'utf8')) as { borders: string[]; regions: string[]; towns: [string, number, number, number][] }

  it('bleibt unter 2 MB, damit die Web-App sie ohne Netz hat', () => {
    expect(statSync(file).size).toBeLessThan(2 * 1024 * 1024)
  })

  it('enthält Grenzen als Pfade und Städte an ihrem Platz', () => {
    expect(map.borders.length).toBeGreaterThan(200)
    expect(map.regions.length).toBeGreaterThan(100)
    expect([...map.borders, ...map.regions].filter((path) => !/^M[-\d.,LMZ]+$/.test(path))).toEqual([])
    const town = (name: string) => map.towns.find((entry) => entry[0] === name)!
    for (const name of ['Berlin', 'München', 'Köln', 'Ankara', 'Sarajevo']) expect(town(name), name).toBeDefined()
    const berlin = project(52.52, 13.4)
    expect(town('Berlin')[1]).toBeCloseTo(berlin.x, 0)
    expect(town('Berlin')[2]).toBeCloseTo(berlin.y, 0)
  })
})
