import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { claimInstance, instanceChannel } from './single-instance'

const newChannel = (): string => instanceChannel(`C:\\Test\\${randomUUID()}`)

describe('Zweiter Start', () => {
  it('entpackt die portable Version bei jedem Start in einen eigenen Ordner', () => {
    // Nur true lässt den festen Ordnernamen weg. Mit ihm löscht ein zweiter Start Dateien der laufenden App.
    const { build } = JSON.parse(readFileSync('package.json', 'utf8'))
    expect(build.portable.unpackDirName).toBe(true)
  })

  it('erkennt denselben Ordner in anderer Schreibweise und trennt verschiedene', () => {
    expect(instanceChannel('C:\\Stamm\\Baum\\')).toBe(instanceChannel('c:/stamm/baum'))
    expect(instanceChannel('C:\\Stamm\\Baum')).not.toBe(instanceChannel('D:\\Stamm\\Baum'))
  })

  describe.runIf(process.platform === 'win32')('über den Windows-Kanal', () => {
    it('zeigt das offene Fenster, statt ein zweites Mal zu starten', async () => {
      const channel = newChannel()
      let shown = 0
      expect(await claimInstance(channel, () => { shown += 1; return true })).toBe('first')
      expect(await claimInstance(channel, () => true)).toBe('shown')
      expect(await claimInstance(channel, () => true)).toBe('shown')
      expect(shown).toBe(2)
    })

    it('lässt bei gleichzeitigen Starts genau einen zu', async () => {
      const channel = newChannel()
      const claims = await Promise.all(Array.from({ length: 6 }, () => claimInstance(channel, () => true)))
      expect(claims.filter((claim) => claim === 'first')).toHaveLength(1)
      expect(claims.filter((claim) => claim === 'shown')).toHaveLength(5)
    })

    it('meldet eine App, die nicht antwortet', async () => {
      const channel = newChannel()
      await claimInstance(channel, () => false)
      expect(await claimInstance(channel, () => true, 500)).toBe('busy')
    })

    it('startet, sobald die vorige App beendet ist, auch nach einem Absturz', async () => {
      const channel = newChannel()
      const holder = spawn(process.execPath, ['-e',
        `require('net').createServer((s) => s.destroy()).listen(${JSON.stringify(channel)}, () => console.log('da'))`])
      await once(holder.stdout, 'data')
      const claim = claimInstance(channel, () => true)
      setTimeout(() => holder.kill('SIGKILL'), 600)
      expect(await claim).toBe('first')
    })
  })
})
