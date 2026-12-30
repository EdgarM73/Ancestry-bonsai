import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readPictureList } from '../main/backup-service'
import { pictureFolderName, restoredFolderName, restorePictures, storePictures } from '../main/media-backup'
import type { Media } from '../shared/types'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type FakeIssuer, type TestServer } from './test-server'

vi.mock('../main/media-backup', async (importOriginal) => {
  const original = await importOriginal<typeof import('../main/media-backup')>()
  return { ...original, storePictures: vi.fn(original.storePictures), restorePictures: vi.fn(original.restorePictures) }
})

afterEach(cleanUp)

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const jpg = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])
const urlOf = (type: string, bytes: Buffer): object => ({ url: `data:${type};base64,${bytes.toString('base64')}` })
const photo = 'foto-12345678-1234-1234-1234-123456789abc.jpg'

interface Setup {
  issuer: FakeIssuer
  folders: { dataDir: string; mediaDir: string; backupDir: string }
  open: (more?: Record<string, string>) => Promise<{ server: TestServer; client: Client }>
}

/** Ein Stammbaum mit einem Bild im Medienordner, einem Foto vom Handy und einer Datei außerhalb. */
async function setUp(): Promise<Setup & { ids: string[]; outside: string }> {
  const issuer = await startIssuer()
  const folders = { dataDir: tempFolder(), mediaDir: tempFolder(), backupDir: join(tempFolder(), 'sicherungen') }
  const open: Setup['open'] = async (more = { BACKUP_DIR: folders.backupDir }) => {
    const server = await startTestServer({ ...oidcEnv(issuer, folders.dataDir), MEDIA_DIR: folders.mediaDir, ...more })
    const client = new Client(server.origin)
    await client.open('/')
    await client.call('people:list')
    return { server, client }
  }
  const outside = join(tempFolder(), 'geheim.png')
  writeFileSync(outside, png)
  writeFileSync(join(folders.mediaDir, 'bild.png'), png)
  mkdirSync(join(folders.dataDir, 'fotos'), { recursive: true })
  writeFileSync(join(folders.dataDir, 'fotos', photo), jpg)
  const { server, client } = await open({})
  const ids: string[] = []
  for (const file of ['bild.png', photo, outside]) {
    ids.push((await client.call('media:save', { id: '', title: file, file }) as Media).id)
  }
  await server.close()
  return { issuer, folders, open, ids, outside }
}

const backupIn = (folder: string): string | undefined => existsSync(folder)
  ? readdirSync(folder).filter((name) => name.endsWith('.abk')).map((name) => join(folder, name))[0] : undefined
const waitForBackup = (folder: string): Promise<string> => vi.waitFor(() => {
  const path = backupIn(folder)
  if (!path) throw new Error('noch keine Sicherung')
  return path
}, 10_000)

describe('Bilder in den Sicherungen des Servers', () => {
  it('liegen neben der täglichen Sicherung, aber nur aus den eigenen Ordnern', async () => {
    const { folders, open } = await setUp()
    const { server } = await open()
    const archive = await waitForBackup(folders.backupDir)
    expect(readdirSync(join(folders.backupDir, pictureFolderName)).sort()).toEqual(['bild.png', photo].sort())
    expect(readPictureList(archive)?.pictures.map(({ name }) => name).sort()).toEqual(['bild.png', photo].sort())
    expect(server.log.join('')).not.toContain('geheim')
  })

  it('kommen beim Wiederherstellen zurück, wenn sie fehlen', async () => {
    const { folders, open, ids } = await setUp()
    const { client } = await open()
    const archive = new Uint8Array(readFileSync(await waitForBackup(folders.backupDir)))
    rmSync(join(folders.dataDir, 'fotos', photo))
    expect(await client.call('media:preview', ids[1])).toHaveProperty('problem')
    await client.upload('backup:restore', 'x.abk', archive)
    await vi.waitFor(async () => expect(await client.call('media:preview', ids[1])).toEqual(urlOf('image/jpeg', jpg)), 10_000)
    expect(readdirSync(join(folders.dataDir, restoredFolderName)).sort()).toEqual(['bilder.json', photo])
    expect(await client.call('media:preview', ids[0])).toEqual(urlOf('image/png', png))
  })

  it('sind zum Wiederherstellen nicht nötig', async () => {
    const { folders, open } = await setUp()
    const first = await open()
    const archive = new Uint8Array(readFileSync(await waitForBackup(folders.backupDir)))
    await first.server.close()
    const { client } = await open({})
    await client.upload('backup:restore', 'x.abk', archive)
    expect(await client.call('media:list')).toMatchObject({ media: [{}, {}, {}] })
  })

  it('halten niemanden auf, während sie kopiert werden', async () => {
    const { folders, open } = await setUp()
    let release = (): void => {}
    const paused = new Promise<void>((resolve) => { release = resolve })
    vi.mocked(storePictures).mockImplementationOnce(async () => {
      await paused
      return { list: { format: 1, pictures: [] }, missing: [], problem: 'Kein Platz' }
    })
    const { server, client } = await open()
    expect(await client.call('people:list')).toEqual([])
    expect(backupIn(folders.backupDir)).toBeUndefined()
    release()
    // Die Sicherung des Stammbaums entsteht auch ohne die Bilder; das Protokoll nennt den Grund.
    await waitForBackup(folders.backupDir)
    await vi.waitFor(() => expect(server.log.join('')).toContain('Kein Platz'))
  })

  it('beginnen von vorn, wenn sich der Bestand währenddessen ändert', async () => {
    const { folders, open } = await setUp()
    let release = (): void => {}
    const paused = new Promise<void>((resolve) => { release = resolve })
    const original = vi.mocked(storePictures).getMockImplementation()!
    vi.mocked(storePictures).mockImplementationOnce(async (...args) => {
      const stored = await original(...args)
      await paused
      return stored
    })
    const { client } = await open()
    writeFileSync(join(folders.mediaDir, 'neu.png'), Buffer.concat([png, png]))
    await client.call('media:save', { id: '', title: 'Neu', file: 'neu.png' })
    release()
    const list = readPictureList(await waitForBackup(folders.backupDir))
    expect(list?.pictures.map(({ name }) => name).sort()).toEqual(['bild.png', 'neu.png', photo].sort())
  })

  it('holt der Server nach einem Neustart weiter zurück', async () => {
    const { folders, open, ids } = await setUp()
    const first = await open()
    const archive = new Uint8Array(readFileSync(await waitForBackup(folders.backupDir)))
    rmSync(join(folders.dataDir, 'fotos', photo))
    // Der Server endet mitten im Zurückholen.
    vi.mocked(restorePictures).mockRejectedValueOnce(new Error('unterbrochen'))
    await first.client.upload('backup:restore', 'x.abk', archive)
    await first.server.close()
    const second = await open()
    await vi.waitFor(async () => expect(await second.client.call('media:preview', ids[1])).toEqual(urlOf('image/jpeg', jpg)), 10_000)
    await vi.waitFor(() => expect(readdirSync(folders.dataDir)).not.toContain('bilder-zurueckholen.json'))
  })

  it('hält das Beenden nicht auf, bis alles kopiert ist', async () => {
    const { folders, open } = await setUp()
    vi.mocked(storePictures).mockImplementationOnce(async (media, find) => {
      for (;;) {
        await find(media[0])
        await new Promise((resolve) => setTimeout(resolve, 5))
      }
    })
    const { server } = await open()
    await server.close()
    expect(backupIn(folders.backupDir)).toBeUndefined()
  })

  it('fehlen in der Sicherung, die der Browser lädt', async () => {
    const { open } = await setUp()
    const { client } = await open({})
    const { content } = await client.call('backup:create', true) as { content: string }
    const file = join(tempFolder(), 'x.abk')
    writeFileSync(file, Buffer.from(content, 'base64'))
    expect(readPictureList(file)).toBeUndefined()
  })

  it('gibt es in der Demo nicht', async () => {
    const backupDir = join(tempFolder(), 'sicherungen')
    const server = await startTestServer({
      DEMO: '1', DEMO_FILE: join(process.cwd(), 'test', 'beispiele', 'mittelerde.ged'), BACKUP_DIR: backupDir
    })
    const client = new Client(server.origin)
    await client.get('/')
    await client.call('people:list')
    expect(existsSync(backupDir)).toBe(false)
  })
})
