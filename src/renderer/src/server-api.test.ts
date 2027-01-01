import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServerApi, listAccounts, signOutAccount } from './server-api'

afterEach(() => vi.unstubAllGlobals())

describe('Bild aus dem Browser', () => {
  const drawn = new Uint8Array([9, 8, 7])
  /** Das Neuzeichnen kann nur ein Browser; hier liefert es immer dasselbe. */
  const stubCanvas = (readable = true): void => {
    vi.stubGlobal('createImageBitmap', async () => {
      if (!readable) throw new Error('kaputt')
      return { width: 40, height: 30, close: () => undefined }
    })
    vi.stubGlobal('OffscreenCanvas', class {
      getContext = () => ({ fillRect: () => undefined, drawImage: () => undefined })
      convertToBlob = async () => new Blob([drawn], { type: 'image/jpeg' })
    })
  }
  const medium = { id: '', title: 'Taufschein', file: '', notes: 'Zeile 1\nZeile 2' }

  it('geht neu gezeichnet als eine Anfrage an den Server', async () => {
    stubCanvas()
    const fetched = vi.fn(async (_url: string, _request: RequestInit) =>
      new Response(JSON.stringify({ result: { ...medium, id: 'm1' }, revision: 'r' })))
    vi.stubGlobal('fetch', fetched)
    expect(await createServerApi().addPhoto(medium, new Uint8Array([1, 2, 3]))).toMatchObject({ id: 'm1' })
    const [url, request] = fetched.mock.calls[0]
    expect(url).toBe('/api/media:add-photo')
    const body = new Uint8Array(await (request.body as Blob).arrayBuffer())
    const end = body.indexOf(10)
    expect(JSON.parse(new TextDecoder().decode(body.subarray(0, end)))).toEqual(medium)
    expect(body.subarray(end + 1)).toEqual(drawn)
  })

  it('verlässt den Browser nie unbearbeitet', async () => {
    stubCanvas(false)
    const fetched = vi.fn()
    vi.stubGlobal('fetch', fetched)
    await expect(createServerApi().addPhoto(medium, new Uint8Array([1, 2, 3]))).rejects.toThrow('nicht lesen')
    expect(fetched).not.toHaveBeenCalled()
  })
})

describe('Stand nach der Seite „Konten“', () => {
  it('bleibt bekannt, damit das nächste Speichern nicht als überholt gilt', async () => {
    const sent: Array<string | undefined> = []
    vi.stubGlobal('document', { querySelector: () => null })
    vi.stubGlobal('fetch', vi.fn(async (url: string, request: RequestInit) => {
      sent.push((request.headers as Record<string, string>)['X-Revision'])
      // Konten beantwortet der Server ohne Stand, sie gehören nicht zum Stammbaum.
      return new Response(JSON.stringify(url.startsWith('/api/account:') ? { result: null } : { result: [], revision: 'r1' }))
    }))
    const api = createServerApi()
    await api.listPeople()
    await listAccounts()
    await signOutAccount('a1', false)
    await api.createPerson({} as never)
    expect(sent.at(-1)).toBe('r1')
  })
})
