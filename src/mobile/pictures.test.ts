import { expect, it } from 'vitest'
import { openDatabase } from '../main/database'
import { deleteMedia, linkMedia, saveMedia } from '../main/media-db'
import { saveSource } from '../main/source-db'
import { openPicture, sealPicture, type Picture } from '../main/sync-pictures'
import { createPictures, type PictureStore } from '../main/picture-cache'
import { shrinkPicture } from './pictures'

const bytes = Buffer.from('ein großes Bild')
const picture: Picture = { type: 'image/png', bytes }

/** Ein Medium „m“ und ein Speicher, der auch voll sein kann. */
function setUp(shrink?: Parameters<typeof createPictures>[0]['shrink'], full = false, loaded: Picture = picture) {
  const files = new Map<string, Uint8Array>()
  const store: PictureStore = {
    names: async () => [...files.keys()], read: async (name) => files.get(name),
    write: async (name, content) => {
      if (full) throw new Error('Kein Platz')
      files.set(name, content)
    },
    remove: async (name) => void files.delete(name)
  }
  const row = { id: 'm', title: 'Bild', file: 'a.png' }
  const database = () => ({ prepare: () => ({ get: () => row, all: () => [row] }) }) as never
  return { files, pictures: createPictures({ database, store, shrink, load: async () => loaded }) }
}

it('speichert die verkleinerte Fassung', async () => {
  const { files, pictures } = setUp(async () => ({ type: 'image/jpeg', bytes: new Uint8Array([1, 2]) }))
  expect(await pictures.preview('m')).toEqual({ url: 'data:image/jpeg;base64,AQI=' })
  expect(await pictures.preview('m')).toEqual({ url: 'data:image/jpeg;base64,AQI=' })
  expect([...files.keys()]).toEqual([expect.stringMatching(/^m\.[0-9a-f]{8}\.jpeg\.2$/)])
})

it('behält das Original, wenn das Verkleinern nicht gelingt', async () => {
  const { files, pictures } = setUp(async () => { throw new Error('unlesbar') })
  expect(await pictures.keep('m')).toEqual({})
  expect([...files.values()]).toEqual([bytes])
  expect(await shrinkPicture(bytes, 'image/png')).toBeUndefined()
})

it('zeigt das Bild auch ohne Platz, meldet ihn beim Herunterladen aber', async () => {
  const { pictures } = setUp(undefined, true)
  expect(await pictures.preview('m')).toMatchObject({ url: expect.stringContaining('image/png') })
  await expect(pictures.keep('m')).rejects.toThrow('Kein Platz')
})

it('lehnt zu große Bilder ab', async () => {
  const { pictures } = setUp(undefined, false, { type: 'image/png', bytes: Buffer.alloc(20 * 1024 * 1024 + 1) })
  expect(await pictures.keep('m')).toEqual({ problem: 'Das Bild ist zu groß.' })
})

it('öffnet ein Bild nur mit dem richtigen Schlüssel und am richtigen Platz', async () => {
  const [key, other] = [Buffer.alloc(32, 1), Buffer.alloc(32, 2)]
  const sealed = await sealPicture(key, 'm', picture)
  expect(await openPicture(key, 'm', sealed)).toEqual(picture)
  const broken = { problem: 'Das Bild ist nicht vollständig angekommen.' }
  expect(await openPicture(other, 'm', sealed)).toEqual(broken)
  expect(await openPicture(key, 'anderes', sealed)).toEqual(broken)
  expect(await openPicture(key, 'm', sealed.subarray(0, -1))).toEqual(broken)
})

it('nimmt auch ein Bild mit, das nur an einer Quelle hängt', async () => {
  const database = openDatabase(':memory:')
  try {
    const { id } = saveMedia(database, { id: '', title: 'Scan', file: 'scan.png' })
    linkMedia(database, { mediaId: id, sourceId: saveSource(database, { id: '', title: 'Kirchenbuch' }).id })
    const files = new Map<string, Uint8Array>()
    const pictures = createPictures({
      database: () => database, load: async () => picture,
      store: {
        names: async () => [...files.keys()], read: async (name) => files.get(name),
        write: async (name, content) => void files.set(name, content), remove: async (name) => void files.delete(name)
      }
    })
    expect(await pictures.overview()).toMatchObject({ stored: 0, missing: [id] })
    expect(await pictures.keep(id)).toEqual({})
    expect(await pictures.overview()).toMatchObject({ stored: 1, missing: [] })
    deleteMedia(database, id)
    await pictures.tidy()
    expect(files.size).toBe(0)
  } finally {
    database.close()
  }
})
