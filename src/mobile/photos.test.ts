import { afterEach, expect, it, vi } from 'vitest'
import { SyncPlaceError } from '../main/sync-remote'
import { isPhotoFile } from '../shared/media'
import { asMain } from './backup'
import { cleanPhoto } from '../renderer/src/clean-photo'
import { createPhotos } from './photos'
import { memoryStore } from './test-api'

afterEach(() => vi.unstubAllGlobals())

const medium = { id: '', title: 'Hochzeit', file: '' }

function setUp(send: (file: string, photo: Buffer) => Promise<void> = async () => undefined) {
  const store = memoryStore()
  const photos = createPhotos({
    database: () => asMain(store.database), store: store.photos, send, clean: async (bytes) => bytes.slice(1)
  })
  return { store, photos }
}

it('legt nur die bereinigte Fassung ab', async () => {
  const { store, photos } = setUp()
  const { file, format } = await photos.add(medium, new Uint8Array([9, 1, 2]))
  expect(isPhotoFile(file)).toBe(true)
  expect(format).toBe('image/jpeg')
  expect(await photos.read(file)).toEqual({ type: 'image/jpeg', bytes: Buffer.from([1, 2]) })
  expect(await store.photos.names()).toEqual([`${file}.2`])
})

it('lässt nichts zurück, wenn Foto oder Medium scheitern', async () => {
  const { store, photos } = setUp()
  const write = store.photos.write
  store.photos.write = async (name, content) => {
    await write(name, content.slice(1))
    throw new Error('Kein Platz')
  }
  await expect(photos.add(medium, new Uint8Array([9, 1, 2]))).rejects.toThrow('Kein Platz')
  store.photos.write = write
  store.database.exec('ALTER TABLE media RENAME TO weg')
  await expect(photos.add(medium, new Uint8Array([9, 1, 2]))).rejects.toThrow()
  expect(await store.photos.names()).toEqual([])
})

it('sendet nie dasselbe Foto gleichzeitig und nichts Abgeschnittenes', async () => {
  const send = vi.fn(async () => undefined)
  const { store, photos } = setUp(send)
  const { file } = await photos.add(medium, new Uint8Array([9, 1, 2]))
  await store.photos.write(`${file}.2`, new Uint8Array([1]))
  await photos.send()
  expect(send).not.toHaveBeenCalled()
  await store.photos.write(`${file}.2`, new Uint8Array([1, 2]))
  await Promise.all([photos.send(), photos.send()])
  expect(send).toHaveBeenCalledTimes(1)
  expect(await store.photos.names()).toEqual([])
})

it('lässt sich von einem abgelehnten Foto nicht aufhalten und sendet es nicht ständig neu', async () => {
  let failure: SyncPlaceError | undefined = new SyncPlaceError('Zu groß', undefined, 413)
  const asked: string[] = []
  const { store, photos } = setUp(async (file) => {
    asked.push(file)
    if (file === first.file && failure) throw failure
  })
  const first = await photos.add(medium, new Uint8Array([9, 1]))
  const second = await photos.add(medium, new Uint8Array([9, 2]))
  await photos.send()
  await photos.send()
  expect(asked).toEqual([first.file, second.file])
  expect(await photos.overview()).toEqual({ waiting: 1, waitingReason: 'Zu groß' })
  vi.useFakeTimers({ now: Date.now() + 11 * 60_000 })
  try {
    failure = undefined
    await photos.send()
  } finally {
    vi.useRealTimers()
  }
  expect(await photos.overview()).toEqual({ waiting: 0 })
  expect(await store.photos.names()).toEqual([])
})

it.each([
  ['pausiert bei einem Server, der keine Fotos annimmt', 404, 1],
  ['versucht es ohne Antwort beim nächsten Abgleich wieder', undefined, 2]
])('%s', async (_name, status, times) => {
  const send = vi.fn(async () => { throw new SyncPlaceError('Geht nicht', undefined, status) })
  const { photos } = setUp(send)
  await photos.add(medium, new Uint8Array([9, 1]))
  await photos.add(medium, new Uint8Array([9, 2]))
  await photos.send()
  await photos.send()
  expect(send).toHaveBeenCalledTimes(times)
  expect(await photos.overview()).toEqual({ waiting: 2, waitingReason: 'Geht nicht' })
})

/** Zeichenfläche des Browsers; „sizes“ sind die Längen der Ergebnisse nacheinander. */
function stubCanvas(width: number, height: number, sizes: number[], type = 'image/jpeg') {
  const made: Array<[number, number]> = []
  vi.stubGlobal('createImageBitmap', async () => ({ width, height, close: () => undefined }))
  vi.stubGlobal('OffscreenCanvas', class {
    constructor(readonly width: number, readonly height: number) { made.push([width, height]) }
    getContext = () => ({ fillRect: () => undefined, drawImage: () => undefined })
    convertToBlob = async () => new Blob([new Uint8Array(sizes.shift()!)], { type })
  })
  return made
}

it('gibt bei einem Fehler nie das Original heraus', async () => {
  await expect(cleanPhoto(new Uint8Array([1]))).rejects.toThrow()
  vi.stubGlobal('createImageBitmap', async () => { throw new Error('unlesbar') })
  await expect(cleanPhoto(new Uint8Array([1]))).rejects.toThrow('kann die App nicht lesen')
  stubCanvas(10, 10, [5, 5, 5], 'image/png')
  await expect(cleanPhoto(new Uint8Array([1]))).rejects.toThrow('zu groß')
})

it('entfernt, was der Browser beim Neuzeichnen selbst dazuschreibt', async () => {
  // So liefert es Safari: ein Exif-Abschnitt vor den Bilddaten.
  const exif = [0xff, 0xe1, 0, 8, 69, 120, 105, 102, 0, 0]
  const picture = [0xff, 0xda, 0, 3, 0, 1, 0xff, 0xd9]
  stubCanvas(10, 10, [1])
  vi.stubGlobal('OffscreenCanvas', class {
    getContext = () => ({ fillRect: () => undefined, drawImage: () => undefined })
    convertToBlob = async () => new Blob([new Uint8Array([0xff, 0xd8, ...exif, ...picture])], { type: 'image/jpeg' })
  })
  expect([...await cleanPhoto(new Uint8Array([1]))]).toEqual([0xff, 0xd8, ...picture])
})

it('behält die volle Auflösung und spart erst bei der Qualität', async () => {
  const limit = 20 * 1024 * 1024
  let made = stubCanvas(4080, 3072, [limit + 1, limit])
  expect((await cleanPhoto(new Uint8Array([1]))).length).toBe(limit)
  expect(made).toEqual([[4080, 3072]])
  made = stubCanvas(12_000, 6000, [1])
  await cleanPhoto(new Uint8Array([1]))
  expect(made).toEqual([[6000, 3000]])
})
