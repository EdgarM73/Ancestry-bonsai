import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, connect, type AddressInfo, type Server, type Socket } from 'node:net'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Device, password } from '../main/sync-test-computers'
import { createSyncBackups, type BackupFolder } from '../renderer/src/auto-backup'
import type { Host } from '../mobile/host'
import { connectStore, memoryStore } from '../mobile/test-api'
import { createApi } from '../shared/api'
import { defaultSettings } from '../shared/settings'
import { parseConnectionCode } from '../shared/sync-place'
import type { Person } from '../shared/types'
import { answerExchange } from './exchange'
import { sealPhoto } from '../main/sync-pictures'
import { cleanUp, Client, oidcEnv, startIssuer, startTestServer, tempFolder, type TestServer, tinyJpeg } from './test-server'

/** Die Android-App am echten Server; nur Android selbst ist nachgestellt. */
type Trouble = 'none' | 'offline' | 'silent' | 'cut-upload' | 'cut-download'

/** Eine Leitung zum Server, die sich wie ein schlechtes WLAN verhält. */
class Line {
  trouble: Trouble = 'none'
  private readonly sockets = new Set<Socket>()
  private readonly server: Server
  port = 0

  constructor(target: number) {
    this.server = createServer((near) => {
      const far = connect(target, '127.0.0.1')
      for (const socket of [near, far]) {
        this.sockets.add(socket)
        socket.on('error', () => undefined)
        socket.on('close', () => this.sockets.delete(socket))
      }
      near.on('close', () => far.destroy())
      // Erst ausliefern, was der Server noch geschickt hat.
      far.on('close', () => near.end())
      const { trouble } = this
      if (trouble === 'offline') return void near.destroy()
      if (trouble === 'silent') return
      let head = ''
      near.on('data', (chunk) => {
        head += chunk.toString('latin1')
        if (trouble === 'cut-upload' && head.startsWith('PUT ')) {
          // Der Kopf und ein Teil des Inhalts kommen an, dann ist die Verbindung weg.
          const end = head.indexOf('\r\n\r\n')
          if (end < 0 || head.length < end + 40) return
          far.write(Buffer.from(head.slice(0, end + 30), 'latin1'), () => near.destroy())
        } else far.write(chunk)
      })
      far.on('data', (chunk) => {
        if (trouble === 'cut-download' && /^GET \S+\d{6}\.bin /.test(head)) near.write(chunk.subarray(0, chunk.length - 20), () => near.destroy())
        else near.write(chunk)
      })
    })
  }

  async open(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve))
    this.port = (this.server.address() as AddressInfo).port
    return this
  }

  close(): void {
    for (const socket of this.sockets) socket.destroy()
    this.server.close()
  }
}

class Phone {
  readonly store = memoryStore()
  readonly backups = new Map<string, Uint8Array>()
  readonly requests: string[] = []
  readonly cancelled: string[] = []
  keyStoreWorks = true
  invoke!: ReturnType<typeof connectStore>
  api = this.start()

  constructor(private readonly timeoutMs = 20_000) {}

  /** Wie ein Neustart der App. */
  start(): ReturnType<typeof createApi> {
    const folder: BackupFolder = {
      list: async () => [...this.backups].map(([name, content]) => ({ name, size: content.length, savedAt: 0 })),
      read: async (name) => this.backups.get(name)!,
      write: async (name, content) => void this.backups.set(name, content),
      remove: async (name) => void this.backups.delete(name)
    }
    const running = new Map<string, AbortController>()
    const host: Host = {
      ...createSyncBackups(folder),
      deviceName: async () => 'Pixel',
      protect: async (text) => this.keyStoreWorks ? `geschützt:${text}` : undefined,
      reveal: async (text) => {
        if (!this.keyStoreWorks) throw new Error('Schlüsselspeicher gestört')
        return text.replace('geschützt:', '')
      },
      request: async ({ id, url, method, headers, body }) => {
        this.requests.push(`${method} ${new URL(url).pathname}`)
        const controller = new AbortController()
        running.set(id, controller)
        const response = await fetch(url, {
          method, headers: { ...headers, Connection: 'close' }, redirect: 'manual', ...(body ? { body: new Uint8Array(body) } : {}),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(this.timeoutMs)])
        })
        return { status: response.status, headers: Object.fromEntries(response.headers), body: new Uint8Array(await response.arrayBuffer()) }
      },
      cancelRequest: async (id) => {
        this.cancelled.push(id)
        running.get(id)?.abort()
        return undefined
      }
    }
    this.invoke = connectStore(this.store, host)
    return this.api = createApi(this.invoke)
  }

  async names(): Promise<string[]> {
    return (await this.api.listPeople()).map(({ firstName }) => firstName).sort()
  }

  add(firstName: string): Promise<Person> {
    return this.api.createPerson({ id: '', firstName, lastName: 'Muster' })
  }

  async find(firstName: string): Promise<Person> {
    return (await this.api.listPeople()).find((person) => person.firstName === firstName)!
  }

  async sync() {
    const status = await this.api.checkSync()
    return status.incoming > 0 ? this.api.applySync() : status
  }
}

let server: TestServer
let client: Client
let line: Line
let mediaDir: string
let dataDir: string

beforeEach(async () => {
  mediaDir = tempFolder()
  dataDir = tempFolder()
  server = await startTestServer({ ...oidcEnv(await startIssuer(), dataDir), MEDIA_DIR: mediaDir })
  client = new Client(server.origin)
  await client.open('/login')
  await client.call('people:list')
  line = await new Line(Number(new URL(server.origin).port)).open()
})
afterEach(async () => {
  line.close()
  await cleanUp()
})

/** Ein Verbindungscode des Servers, der über die Leitung führt. */
async function codeFor(name: string, port = line.port): Promise<string> {
  const code: string = await client.call('access:create', name)
  return code.replace(server.origin, `http://127.0.0.1:${port}`)
}

const serverNames = async (): Promise<string[]> => {
  await client.call('sync:check')
  return (await client.call('people:list')).map(({ firstName }: Person) => firstName).sort()
}

async function pairWithLaptop(phone = new Phone()): Promise<{ laptop: Device; phone: Phone }> {
  const laptop = new Device('Laptop')
  laptop.person('Anna', { birthDate: '1900' })
  await laptop.service.selectServer(await codeFor('Laptop', Number(new URL(server.origin).port)))
  await laptop.service.setUp(password)
  await client.call('sync:select-folder')
  await client.call('sync:join', password)
  await client.call('people:list')
  expect(await phone.api.selectSyncServer(await codeFor('Pixel'))).toMatchObject({ exists: true })
  expect(await phone.api.joinSync(password)).toMatchObject({ people: 1, status: { state: 'ready' } })
  return { laptop, phone }
}

describe('Handy, Server und Desktop', () => {
  it('gleichen in alle Richtungen ab', async () => {
    const { laptop, phone } = await pairWithLaptop()
    await phone.add('Vom Handy')
    await phone.sync()
    expect(await serverNames()).toEqual(['Anna', 'Vom Handy'])
    await laptop.sync()
    laptop.person('Vom Laptop')
    await laptop.sync()
    await client.call('people:create', { id: '', firstName: 'Vom Server', lastName: 'Muster' })
    await client.call('sync:check')
    expect((await phone.sync()).otherDevices.map(({ name }) => name)).toContain('Laptop')
    expect(await phone.names()).toEqual(['Anna', 'Vom Handy', 'Vom Laptop', 'Vom Server'])
    await laptop.sync()
    expect(laptop.names()).toEqual(await phone.names())
    expect((await laptop.sync()).otherDevices.map(({ name }) => name)).toContain('Pixel')
  })

  it('fragen nach gleichzeitigen Änderungen ohne Verbindung, was gelten soll', async () => {
    const { laptop, phone } = await pairWithLaptop()
    line.trouble = 'offline'
    await phone.api.updatePerson({ ...await phone.find('Anna'), birthPlace: 'Ulm' })
    await phone.add('Unterwegs')
    expect(await phone.sync()).toMatchObject({ state: 'unreachable' })
    const { updatePerson } = await import('../main/people-db')
    updatePerson(laptop.database, { ...laptop.find('Anna'), birthPlace: 'Köln' })
    laptop.person('Zuhause')
    await laptop.sync()

    line.trouble = 'none'
    expect(await phone.sync()).toMatchObject({ state: 'ready', open: 1 })
    const { conflicts } = await phone.api.listOpenConflicts()
    expect(conflicts).toHaveLength(1)
    expect(JSON.stringify(conflicts)).toMatch(/Köln.*Ulm|Ulm.*Köln/)
    expect(await phone.names()).toEqual(['Anna', 'Unterwegs', 'Zuhause'])
    await laptop.sync()
    // Beide zeigen bis zur Entscheidung dieselbe Angabe.
    expect(laptop.find('Anna').birthPlace).toBe((await phone.find('Anna')).birthPlace)
    expect([...phone.backups.keys()].filter((name) => name.startsWith('vor-abgleich-'))).toHaveLength(1)
  })

  it.each<Trouble>(['cut-upload', 'cut-download'])('verlieren nichts, wenn die Übertragung abbricht (%s)', async (trouble) => {
    const { laptop, phone } = await pairWithLaptop()
    laptop.person('Vom Laptop')
    await laptop.sync()
    await phone.add('Vom Handy')
    line.trouble = trouble
    for (let attempt = 0; attempt < 3; attempt++) expect(await phone.sync()).toMatchObject({ state: 'unreachable', incoming: 0 })
    expect(await phone.names()).toEqual(['Anna', 'Vom Handy'])
    if (trouble === 'cut-upload') expect(await serverNames()).toEqual(['Anna', 'Vom Laptop'])
    phone.start()
    line.trouble = 'none'
    await phone.sync()
    await laptop.sync()
    expect(await phone.names()).toEqual(['Anna', 'Vom Handy', 'Vom Laptop'])
    expect(laptop.names()).toEqual(await phone.names())
    expect(await serverNames()).toEqual(await phone.names())
  })

  it('halten die App nicht auf, solange der Server schweigt', async () => {
    const { phone } = await pairWithLaptop(new Phone(1500))
    line.trouble = 'silent'
    let done = false
    const checking = phone.api.checkSync().finally(() => { done = true })
    await phone.add('Sofort')
    expect(await phone.names()).toEqual(['Anna', 'Sofort'])
    expect(done).toBe(false)
    expect(await checking).toMatchObject({ state: 'unreachable' })
  })
})

describe('Die Android-App', () => {
  it('macht den eigenen Stammbaum zur Grundlage, wenn es noch keinen Abgleich gibt', async () => {
    const phone = new Phone()
    await phone.add('Anna')
    expect(await phone.api.selectSyncServer(await codeFor('Pixel'))).toMatchObject({ exists: false })
    expect(await phone.api.setUpSync(password)).toMatchObject({ people: 1, backupPath: 'in dieser App unter „Sicherung“' })
    expect([...phone.backups.keys()]).toEqual([expect.stringMatching(/^vor-einrichten-[\d-]+\.abk$/)])
    await client.call('sync:select-folder')
    await client.call('sync:join', password)
    expect((await client.call('people:list')).map(({ firstName }: Person) => firstName)).toEqual(['Anna'])
  })

  it('läuft nach einem Neustart ohne Kennwort weiter und fragt ohne Schlüsselspeicher danach', async () => {
    const { phone } = await pairWithLaptop()
    phone.start()
    expect(await phone.api.checkSync()).toMatchObject({ state: 'ready' })
    phone.keyStoreWorks = false
    phone.start()
    expect(await phone.api.checkSync()).toMatchObject({ state: 'locked' })
    await expect(phone.api.unlockSync('falsches Kennwort')).rejects.toThrow('Das Kennwort stimmt nicht.')
    expect(await phone.api.unlockSync(password)).toMatchObject({ state: 'ready' })
  })

  it('meldet einen widerrufenen Zugang und nimmt einen neuen Code an', async () => {
    const { phone } = await pairWithLaptop()
    const entries: Array<{ id: string; name: string }> = await client.call('access:list')
    await client.call('access:remove', entries.find(({ name }) => name === 'Pixel')!.id)
    expect((await phone.api.checkSync()).message).toContain('gilt nicht mehr')
    expect(await phone.api.renewSyncAccess(await codeFor('Pixel'))).toMatchObject({ state: 'ready' })
  })

  it('hält nach dem Wiederherstellen einer Sicherung an', async () => {
    const { phone } = await pairWithLaptop()
    const { content } = await phone.invoke('backup:create')
    await phone.add('Danach')
    await phone.sync()
    expect(await phone.invoke('backup:restore', 'x.abk', content)).toMatchObject({ people: 1 })
    expect(await phone.api.checkSync()).toMatchObject({ state: 'diverged' })
    expect(await phone.api.joinSync()).toMatchObject({ people: 2, status: { state: 'ready' } })
  })

  it('folgt keiner Umleitung und gibt den Zugang nicht weiter', async () => {
    const { createServer: createHttp } = await import('node:http')
    const seen: string[] = []
    const other = createHttp((request, response) => {
      seen.push(request.url!)
      response.writeHead(302, { Location: '/fremd', 'x-ancestry-bonsai': '1' }).end()
    })
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve))
    try {
      const code = await codeFor('Pixel', (other.address() as AddressInfo).port)
      await expect(new Phone().api.selectSyncServer(code)).rejects.toThrow('Der Server antwortet nicht.')
      expect(seen).toEqual(['/abgleich/abgleich.json'])
    } finally {
      other.close()
    }
  })

  it('kennt keine Ordner', async () => {
    await expect(new Phone().api.selectSyncFolder()).rejects.toThrow('Das gibt es auf diesem Gerät nicht.')
  })
})

describe('QR-Code für das Handy', () => {
  /** Der Inhalt des QR-Codes, der über die Leitung führt. */
  const linkFor = async (name: string): Promise<string> =>
    (await client.call('access:pair', name)).replace(server.origin, `http://127.0.0.1:${line.port}`)

  it('richtet Abgleich und Einstellungen ohne Kennwort ein', async () => {
    const { laptop } = await pairWithLaptop()
    await client.call('settings:save', { ...defaultSettings, pageSize: 50, treeMode: 'near' })
    const phone = new Phone()
    await phone.add('Vorher')
    const link = await linkFor('Tablet')
    expect(await phone.api.pairSync(link)).toMatchObject({ people: 1, status: { state: 'ready' } })
    expect([...phone.backups.keys()]).toEqual([expect.stringMatching(/^vor-einrichten-/)])
    expect(await phone.api.getSettings()).toMatchObject({ pageSize: 50, treeMode: 'near' })
    expect((await client.call('access:list')).map(({ name }: { name: string }) => name)).toEqual(['Laptop', 'Pixel', 'Tablet'])
    await phone.add('Vom Tablet')
    await phone.sync()
    expect(await serverNames()).toEqual(['Anna', 'Vom Tablet'])
    await laptop.sync()
    expect(laptop.names()).toEqual(['Anna', 'Vom Tablet'])
    // Nach einem Neustart läuft es mit dem aufbewahrten Schlüssel weiter; das Kennwort öffnet denselben Abgleich.
    phone.start()
    expect(await phone.sync()).toMatchObject({ state: 'ready' })
    phone.keyStoreWorks = false
    phone.start()
    expect(await phone.sync()).toMatchObject({ state: 'locked' })
    expect(await phone.api.unlockSync(password)).toMatchObject({ state: 'ready' })
  })

  it('gilt nur einmal und lässt den Stammbaum sonst in Ruhe', async () => {
    await pairWithLaptop()
    const link = await linkFor('Tablet')
    await new Phone().api.pairSync(link)
    const other = new Phone()
    await other.add('Eigene')
    await expect(other.api.pairSync(link)).rejects.toThrow('gilt nicht mehr')
    await expect(other.api.pairSync(`https://baum.example/einladung/${'a'.repeat(43)}`)).rejects.toThrow('kein QR-Code')
    line.trouble = 'offline'
    await expect(other.api.pairSync(link)).rejects.toThrow('im selben Netz')
    expect(await other.names()).toEqual(['Eigene'])
    expect(await other.api.checkSync()).toMatchObject({ state: 'off' })
  })

  it('erneuert einen widerrufenen Zugang', async () => {
    const { phone } = await pairWithLaptop()
    for (const { id, name } of await client.call('access:list')) if (name === 'Pixel') await client.call('access:remove', id)
    expect(await phone.sync()).toMatchObject({ state: 'unreachable' })
    await phone.add('Inzwischen')
    expect(await phone.api.renewSyncAccess(await linkFor('Pixel'))).toMatchObject({ state: 'ready' })
    expect(await serverNames()).toEqual(['Anna', 'Inzwischen'])
  })

  it('entsteht erst, wenn der Server am Abgleich teilnimmt, und gibt sonst nichts preis', async () => {
    await expect(client.call('access:pair', 'Pixel')).rejects.toThrow('zuerst den Geräteabgleich')
    await expect(client.call('access:pair', ' ')).rejects.toThrow()
    const page = await fetch(`${server.origin}/verbinden`)
    expect(await page.text()).toContain('QR-Code scannen')
    const answer = await fetch(`${server.origin}/abgleich/einrichten`, { method: 'POST', headers: { Authorization: `Bearer ${'a'.repeat(43)}` } })
    expect([answer.status, Object.keys(await answer.json())]).toEqual([403, ['error']])
    expect((await fetch(`${server.origin}/abgleich/einrichten`)).status).toBe(405)
  })
})

describe('Bilder auf dem Handy', () => {
  const png = Buffer.from('89504e470d0a1a0a00000000', 'hex')
  const url = `data:image/png;base64,${png.toString('base64')}`
  const pictureRequests = (phone: Phone): number => phone.requests.filter((request) => request.includes('/bilder/')).length

  /** Ein Handy, das die Angaben zu diesen Dateien schon hat. */
  async function phoneWith(files: string[], timeoutMs = 1500): Promise<{ phone: Phone; ids: string[] }> {
    const { phone } = await pairWithLaptop(new Phone(timeoutMs))
    const ids: string[] = []
    for (const file of files) ids.push((await client.call('media:save', { id: '', title: file, file })).id)
    await client.call('sync:check')
    await phone.sync()
    return { phone, ids }
  }

  it('kommen vom Server und sind danach auch unterwegs zu sehen', async () => {
    writeFileSync(join(mediaDir, 'a.png'), png)
    writeFileSync(join(mediaDir, 'b.png'), png)
    const { phone, ids: [seen, unseen] } = await phoneWith(['a.png', 'b.png'])
    expect(await phone.api.getOfflinePictures()).toMatchObject({ stored: 0, bytes: 0, missing: expect.arrayContaining([seen, unseen]) })
    expect(await phone.api.previewMedia(seen)).toEqual({ url })

    line.trouble = 'offline'
    phone.start()
    expect(await phone.api.previewMedia(seen)).toEqual({ url })
    expect(await phone.api.previewMedia(unseen)).toEqual({ problem: 'Der Server antwortet nicht.' })
    const asked = pictureRequests(phone)
    expect(await phone.api.previewMedia(unseen)).toEqual({ problem: 'Der Server antwortet nicht.' })
    expect(pictureRequests(phone)).toBe(asked)

    // Der ausdrückliche Wunsch wartet nicht, bis die Pause um ist.
    line.trouble = 'none'
    expect(await phone.api.keepPicture(unseen)).toEqual({})
    expect(await phone.api.getOfflinePictures()).toEqual({ stored: 2, bytes: 2 * png.length, missing: [], waiting: 0 })
    await phone.api.clearOfflinePictures()
    expect(await phone.api.getOfflinePictures()).toMatchObject({ stored: 0 })
  })

  it('halten die App nicht auf, solange der Server schweigt', async () => {
    const { phone, ids: [id] } = await phoneWith(['a.png'])
    line.trouble = 'silent'
    let done = false
    const loading = phone.api.previewMedia(id).finally(() => { done = true })
    expect(await phone.names()).toEqual(['Anna'])
    expect(done).toBe(false)
    expect(await loading).toEqual({ problem: 'Der Server antwortet nicht.' })
  })

  it('nennen den Grund, wenn es keines gibt, und merken sich nur echte Bilder', async () => {
    writeFileSync(join(mediaDir, 'text.png'), 'kein Bild')
    const { phone, ids: [text, missing] } = await phoneWith(['text.png', 'fehlt.png'])
    expect(await phone.api.previewMedia(text)).toEqual({ problem: 'Für diese Datei gibt es keine Vorschau.' })
    expect(await phone.api.keepPicture(missing)).toEqual({ problem: 'Die Datei wurde nicht gefunden.' })
    const own = await phone.api.saveMedia({ id: '', title: 'Neu', file: 'neu.png' })
    expect(await phone.api.previewMedia(own.id)).toEqual({ problem: 'Der Server kennt dieses Medium noch nicht.' })
    expect(await phone.api.getOfflinePictures()).toMatchObject({ stored: 0 })
    const alone = new Phone()
    const { id } = await alone.api.saveMedia({ id: '', title: 'Neu', file: 'neu.png' })
    expect(await alone.api.previewMedia(id)).toEqual({ problem: expect.stringContaining('mit Ihrem Server verbunden ist') })
  })

  it('kommen bis 20 MB an und brauchen den Schlüssel des Abgleichs', async () => {
    const limit = 20 * 1024 * 1024
    for (const [name, size] of [['gross.png', limit], ['zu-gross.png', limit + 1]] as const) {
      writeFileSync(join(mediaDir, name), Buffer.concat([png, Buffer.alloc(size - png.length)]))
    }
    const { phone, ids: [large, tooLarge] } = await phoneWith(['gross.png', 'zu-gross.png'], 20_000)
    expect(await phone.api.keepPicture(large)).toEqual({})
    expect(await phone.api.getOfflinePictures()).toMatchObject({ stored: 1, bytes: limit })
    expect(await phone.api.keepPicture(tooLarge)).toEqual({ problem: expect.stringContaining('zu groß') })
    phone.keyStoreWorks = false
    phone.start()
    expect(await phone.api.previewMedia(tooLarge)).toEqual({ problem: expect.stringContaining('Kennwort des Abgleichs') })
  })

  it('verschwinden mit ihrem Medium und gelten nicht für eine andere Datei', async () => {
    writeFileSync(join(mediaDir, 'a.png'), png)
    const { phone, ids: [id] } = await phoneWith(['a.png'])
    await phone.api.previewMedia(id)
    const [name] = await phone.store.pictures.names()
    // Ein abgebrochener Schreibvorgang hinterlässt eine zu kurze Datei.
    await phone.store.pictures.write(name, png.subarray(0, 4))
    expect(await phone.api.previewMedia(id)).toEqual({ url })
    await phone.api.saveMedia({ id, title: 'a', file: 'andere.png' })
    rmSync(join(mediaDir, 'a.png'))
    expect(await phone.api.previewMedia(id)).toEqual({ problem: 'Die Datei wurde nicht gefunden.' })
    expect(await phone.api.getOfflinePictures()).toMatchObject({ stored: 0, missing: [id] })
    expect(await phone.store.pictures.names()).toEqual([])
  })

  it('gehen nur an eigene Geräte und nie unverschlüsselt', async () => {
    writeFileSync(join(mediaDir, 'a.png'), png)
    const { ids: [id] } = await phoneWith(['a.png'])
    const { access } = parseConnectionCode(await client.call('access:create', 'Nur Zugang'))
    const ask = (path: string, init: RequestInit = {}, token = access): Promise<Response> =>
      fetch(`${server.origin}/abgleich/bilder/${path}`, { ...init, headers: { Authorization: `Bearer ${token}` } })
    expect((await ask(id, {}, 'x'.repeat(43))).status).toBe(401)
    expect((await client.get(`/abgleich/bilder/${id}`)).status).toBe(401)
    const sealed = Buffer.from(await (await ask(id)).arrayBuffer())
    expect(sealed.includes(png)).toBe(false)
    expect(sealed.subarray(0, 4).toString()).toBe('ABG1')
    for (const method of ['PUT', 'DELETE']) expect((await ask(id, { method })).status).toBe(405)
    for (const path of ['', 'a.png', '..%2fa.png', `${id}/x`]) expect((await ask(path)).status, path).toBeOneOf([200, 404])
    expect(await (await ask('')).text()).not.toContain('png')
    // Ein Server von Version 2.2 kennt den Pfad nicht; daran erkennt ihn das Handy.
    expect(await answerExchange({ path: tempFolder(), shared: false }, 'GET', `bilder/${id}`, async () => png)).toEqual({ status: 404, body: '' })
  })
})

describe('Neue Fotos vom Handy', () => {
  const jpeg = tinyJpeg(3000)
  const url = `data:image/jpeg;base64,${jpeg.toString('base64')}`
  const medium = { id: '', title: 'Hochzeit', file: '' }
  const photoDir = (): string => join(dataDir, 'fotos')
  const stored = (): string[] => existsSync(photoDir()) ? readdirSync(photoDir()) : []

  /** Das Neuzeichnen kann nur ein Browser; hier liefert es immer dasselbe Foto. */
  beforeEach(() => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 40, height: 30, close: () => undefined }))
    vi.stubGlobal('OffscreenCanvas', class {
      getContext = () => ({ fillRect: () => undefined, drawImage: () => undefined })
      convertToBlob = async () => new Blob([jpeg], { type: 'image/jpeg' })
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const connected = async (timeoutMs = 1500): Promise<Phone> => {
    const { phone } = await pairWithLaptop(new Phone(timeoutMs))
    return phone
  }
  const add = (phone: Phone) => phone.api.addPhoto(medium, new Uint8Array([1, 2, 3]))
  const sent = (phone: Phone) => vi.waitFor(async () => expect((await phone.api.getOfflinePictures()).waiting).toBe(0), 5000)

  it('kommen auf den Server und sind dort im Browser zu sehen', async () => {
    const phone = await connected()
    const { id, file } = await add(phone)
    await sent(phone)
    expect(readFileSync(join(photoDir(), file))).toEqual(jpeg)
    expect(stored()).toEqual([file])
    expect(readdirSync(mediaDir)).toEqual([])
    await phone.sync()
    await client.call('sync:check')
    expect(await client.call('media:preview', id)).toEqual({ url })
    // Auf dem Handy bleibt es auch ohne Verbindung, und nach dem Leeren kommt es vom Server.
    line.trouble = 'offline'
    expect(await phone.api.previewMedia(id)).toEqual({ url })
    line.trouble = 'none'
    await phone.api.clearOfflinePictures()
    expect(await phone.api.keepPicture(id)).toEqual({})
    expect(await phone.api.previewMedia(id)).toEqual({ url })
  })

  it('warten ohne Verbindung, auch über einen Neustart und das Leeren der Bilder', async () => {
    const phone = await connected()
    line.trouble = 'offline'
    const { id } = await add(phone)
    await vi.waitFor(async () => expect(await phone.api.getOfflinePictures())
      .toMatchObject({ waiting: 1, waitingReason: 'Der Server antwortet nicht.' }), 5000)
    await phone.api.clearOfflinePictures()
    phone.start()
    expect(await phone.api.previewMedia(id)).toEqual({ url })
    line.trouble = 'none'
    await phone.sync()
    await sent(phone)
    expect(stored()).toHaveLength(1)
  })

  it('hinterlassen nach einem Abbruch nichts Halbes', async () => {
    const phone = await connected()
    line.trouble = 'cut-upload'
    await add(phone)
    await vi.waitFor(async () => expect((await phone.api.getOfflinePictures()).waitingReason).toBeTruthy(), 5000)
    expect(stored()).toEqual([])
    line.trouble = 'none'
    await phone.sync()
    await sent(phone)
    expect(stored()).toHaveLength(1)
  })

  it('bleiben nach dem Löschen des Mediums liegen und gehen nach dem Wiederherstellen hinaus', async () => {
    const phone = await connected()
    line.trouble = 'offline'
    const { id } = await add(phone)
    await vi.waitFor(async () => expect((await phone.api.getOfflinePictures()).waitingReason).toBeTruthy(), 5000)
    await phone.api.deleteMedia(id)
    line.trouble = 'none'
    await phone.sync()
    expect((await phone.api.getOfflinePictures()).waiting).toBe(0)
    expect(await phone.store.photos.names()).toHaveLength(1)
    expect(stored()).toEqual([])
    await phone.api.restoreRecord('media', id)
    await phone.sync()
    await vi.waitFor(() => expect(stored()).toHaveLength(1), 5000)
  })

  it('gelten auch ohne verbundenen Server als wartend', async () => {
    const phone = new Phone()
    await add(phone)
    await vi.waitFor(async () => expect(await phone.api.getOfflinePictures())
      .toMatchObject({ waiting: 1, waitingReason: expect.stringContaining('nicht mit Ihrem Server verbunden') }), 5000)
  })

  it('nimmt der Server nur geprüft an und ersetzt nie eines', async () => {
    const { laptop } = await pairWithLaptop()
    const access = parseConnectionCode(await client.call('access:create', 'Nur Zugang')).access!
    const syncKey = Buffer.from(await laptop.service.shareKey(), 'base64')
    const file = 'foto-00000000-0000-4000-8000-000000000001.jpg'
    const put = async (name: string, body: Buffer, token = access, method = 'PUT'): Promise<number> =>
      (await fetch(`${server.origin}/abgleich/fotos/${name}`, {
        method, headers: { Authorization: `Bearer ${token}` }, ...(method === 'PUT' ? { body: new Uint8Array(body) } : {})
      })).status
    const good = await sealPhoto(syncKey, file, jpeg)
    expect(await put(file, good, 'x'.repeat(43))).toBe(401)
    expect(await put(file, jpeg)).toBe(400)
    expect(await put(file, await sealPhoto(Buffer.alloc(32), file, jpeg))).toBe(400)
    expect(await put(file, await sealPhoto(syncKey, file.replace('1.jpg', '2.jpg'), jpeg))).toBe(400)
    expect(await put(file, await sealPhoto(syncKey, file, Buffer.from('<html>')))).toBe(400)
    const limit = 20 * 1024 * 1024
    expect(await put(file, Buffer.alloc(limit + 1025))).toBe(413)
    for (const name of ['', 'a.jpg', '..%2f..%2fa.jpg', `x/${file}`, `${file}/`, file.toUpperCase(), `${file}.unfertig`]) {
      expect(await put(name, good), name).toBeOneOf([404, 405])
    }
    expect(stored()).toEqual([])
    // Unregelmäßiger Inhalt, der sich nicht kleiner packen lässt.
    // „FF“ stünde in den Bilddaten für eine neue Marke.
    const noise = randomBytes(limit - tinyJpeg(0).length).map((byte) => byte === 0xff ? 0 : byte)
    const large = Buffer.concat([tinyJpeg(0).subarray(0, -2), noise, tinyJpeg(0).subarray(-2)])
    const largeFile = file.replace('1.jpg', '9.jpg')
    expect(await put(largeFile, await sealPhoto(syncKey, largeFile, large))).toBe(200)
    rmSync(join(photoDir(), largeFile))
    expect(await put(file, good)).toBe(200)
    // Ging nur die Antwort verloren, darf dasselbe noch einmal kommen.
    expect(await put(file, await sealPhoto(syncKey, file, jpeg))).toBe(200)
    expect(await put(file, await sealPhoto(syncKey, file, tinyJpeg(3001)))).toBe(409)
    // Kameraangaben nimmt der Server auch vom Handy nicht an.
    const other = file.replace('1.jpg', '3.jpg')
    const withExif = Buffer.concat([jpeg.subarray(0, 2), Buffer.from('ffe10008457869660000', 'hex'), jpeg.subarray(2)])
    expect(await put(other, await sealPhoto(syncKey, other, withExif))).toBe(400)
    for (const method of ['GET', 'DELETE']) expect(await put(file, good, access, method)).toBe(405)
    expect(readFileSync(join(photoDir(), file))).toEqual(jpeg)
    expect(stored()).toEqual([file])
    // Ein älterer Server kennt den Pfad nicht; daran erkennt ihn das Handy.
    expect(await answerExchange({ path: tempFolder(), shared: false }, 'PUT', `fotos/${file}`, async () => good)).toEqual({ status: 404, body: '' })
  })
})

describe('Bilder aus dem Browser in der Desktop-App', () => {
  it('holt der verbundene Computer vom Server, unverändert', async () => {
    const { laptop } = await pairWithLaptop()
    await client.call('people:list')
    const photo = tinyJpeg(3000)
    const body = new Uint8Array(Buffer.concat(
      [Buffer.from(`${JSON.stringify({ id: '', title: 'Taufschein', file: '' })}\n`), photo]))
    const { id } = await client.upload('media:add-photo', 'x', body) as { id: string }
    expect(laptop.service.usesServer()).toBe(true)
    await laptop.sync()
    expect(await laptop.service.loadPicture(id)).toEqual({ type: 'image/jpeg', bytes: photo })
  })

  it('gibt es ohne Verbindung mit dem Server nicht', async () => {
    const laptop = new Device('Ohne')
    expect(laptop.service.usesServer()).toBe(false)
    expect(await laptop.service.loadPicture('m')).toMatchObject({ problem: expect.stringContaining('direkt mit Ihrem Server') })
  })
})
