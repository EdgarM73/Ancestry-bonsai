import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPictures } from './picture-cache'
import { folderStore, previewWithServer } from './picture-folder'
import type { Picture } from './sync-pictures'
import { SyncPlaceError } from './sync-remote'

const folders: string[] = []
const tempFolder = (): string => {
  const folder = mkdtempSync(join(tmpdir(), 'bonsai-bilder-'))
  folders.push(folder)
  return folder
}
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }) })

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const jpg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])
const urlOf = (type: string, bytes: Buffer): object => ({ url: `data:${type};base64,${bytes.toString('base64')}` })
const medium = { id: 'm', file: 'foto-1.jpg' }

/** Ein Computer mit eigenem Medienordner, verbunden oder nicht mit einem Server, der ein Bild hat. */
function setUp({ connected = true, answer, failed }: {
  connected?: boolean; answer?: () => Promise<Picture>; failed?: (error: unknown) => void
} = {}) {
  const [media, cacheFolder] = [tempFolder(), join(tempFolder(), 'Bilder vom Server')]
  let rows = [{ ...medium, title: 'Bild' }]
  const load = vi.fn(answer ?? (async (): Promise<Picture> => ({ type: 'image/jpeg', bytes: jpg })))
  const database = () => ({ prepare: () => ({ get: () => rows[0], all: () => rows }) }) as never
  const cache = createPictures({ database, load, store: folderStore(() => cacheFolder) })
  const preview = (entry = medium) => previewWithServer(entry, { folder: media },
    { connected: () => connected, preview: cache.preview, failed })
  const kept = (): string[] => {
    try {
      return readdirSync(cacheFolder)
    } catch {
      return []
    }
  }
  return { media, cacheFolder, load, preview, cache, kept, setRows: (next: typeof rows) => { rows = next } }
}

describe('Bilder vom Server', () => {
  it('nimmt eine eigene Datei vor dem Server', async () => {
    const { media, load, preview, kept } = setUp()
    writeFileSync(join(media, medium.file), png)
    expect(await preview()).toEqual(urlOf('image/png', png))
    expect(load).not.toHaveBeenCalled()
    expect(kept()).toEqual([])
  })

  it('holt ein fehlendes Bild einmal und behält es unverändert', async () => {
    const { load, preview, kept } = setUp()
    expect(await preview()).toEqual(urlOf('image/jpeg', jpg))
    expect(await preview()).toEqual(urlOf('image/jpeg', jpg))
    expect(load).toHaveBeenCalledTimes(1)
    expect(kept()).toEqual([expect.stringMatching(/^m\.[0-9a-f]{8}\.jpeg\.6$/)])
  })

  it('bleibt ohne direkte Verbindung bei der eigenen Meldung', async () => {
    const { load, preview } = setUp({ connected: false })
    expect(await preview()).toMatchObject({ problem: expect.stringContaining('nicht gefunden') })
    expect(load).not.toHaveBeenCalled()
  })

  it('sagt, warum das Bild fehlt, wenn der Server nicht antwortet, und fragt nicht sofort wieder', async () => {
    const { load, preview } = setUp({ answer: async () => { throw new SyncPlaceError('Der Server antwortet nicht.') } })
    expect(await preview()).toEqual({ problem: 'Der Server antwortet nicht.' })
    expect(await preview()).toEqual({ problem: 'Der Server antwortet nicht.' })
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('bleibt bei der eigenen Meldung, wenn das Holen sonst scheitert, und meldet den Fehler', async () => {
    const failed = vi.fn()
    const { preview } = setUp({ failed, answer: async () => { throw new Error('Schlüssel unlesbar') } })
    expect(await preview()).toMatchObject({ problem: expect.stringContaining('nicht gefunden') })
    expect(failed).toHaveBeenCalledWith(new Error('Schlüssel unlesbar'))
  })

  it('zeigt die Auskunft des Servers und merkt sich dann nichts', async () => {
    const { preview, kept } = setUp({ answer: async () => ({ problem: 'Der Server kennt dieses Medium noch nicht.' }) })
    expect(await preview()).toEqual({ problem: 'Der Server kennt dieses Medium noch nicht.' })
    expect(kept()).toEqual([])
  })

  it('behält nichts über 20 MB', async () => {
    const { preview, kept } = setUp({ answer: async () => ({ type: 'image/png', bytes: Buffer.alloc(20 * 1024 * 1024 + 1) }) })
    expect(await preview()).toEqual({ problem: 'Das Bild ist zu groß.' })
    expect(kept()).toEqual([])
  })

  it('räumt Kopien gelöschter und geänderter Medien weg', async () => {
    const { preview, cache, kept, setRows } = setUp()
    await preview()
    await cache.tidy()
    expect(kept()).toHaveLength(1)
    setRows([{ id: 'm', file: 'foto-2.jpg', title: 'Bild' }])
    await cache.tidy()
    expect(kept()).toEqual([])
  })

  it('lässt fremde Dateien im Ordner liegen', async () => {
    const { preview, cache, cacheFolder, kept, setRows } = setUp()
    await preview()
    writeFileSync(join(cacheFolder, 'Urlaub.jpg'), jpg)
    writeFileSync(join(cacheFolder, 'Opa.1950.Hochzeit.jpg'), jpg)
    setRows([])
    await cache.tidy()
    await cache.clear()
    expect(kept().sort()).toEqual(['Opa.1950.Hochzeit.jpg', 'Urlaub.jpg'])
  })

  it('schreibt mit einer fremden Kennung nirgendwo hin', async () => {
    const { load, preview } = setUp()
    for (const id of ['../x', 'a/b', 'a\\b', '']) expect(await preview({ id, file: medium.file })).toHaveProperty('problem')
    expect(load).not.toHaveBeenCalled()
    await expect(folderStore(() => tempFolder()).write('../x', new Uint8Array([1]))).rejects.toThrow()
  })
})
