import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('Pakete', () => {
  it('bringt das Symbol für Linux in den Größen mit, die dort gesucht werden', () => {
    // Nur mit 1024 Pixeln zeigt Ubuntu ein Zahnrad: Die Symbolordner des Systems enden bei 512.
    const { build } = JSON.parse(readFileSync('package.json', 'utf8'))
    const sizes = readdirSync(build.linux.icon).map((name) => {
      const png = readFileSync(join(build.linux.icon, name))
      const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)]
      expect(name).toBe(`${width}x${height}.png`)
      return width
    })
    expect(sizes.sort((a, b) => a - b)).toEqual([16, 24, 32, 48, 64, 128, 256, 512])
  })
})
