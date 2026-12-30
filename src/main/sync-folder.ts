import { randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { isDeviceId, NewerVersionError } from '../shared/sync-package'
import { readInfo, type DeviceInfo } from './sync-cleanup'
import type { SyncFiles } from './sync-files'

/**
 * Der gemeinsame Ordner des Geräteabgleichs. Alles darin gilt als fremde Eingabe: Ein Cloud-Dienst kann
 * Dateien unvollständig, verspätet oder umbenannt liefern, und andere können hineinschreiben.
 *
 *   abgleich.json                   Kennung des Stammbaums, Salz und Prüfwert für das Kennwort
 *   <stammbaum>/<gerät>/000001.bin  Änderungspakete; jedes Gerät schreibt nur in sein eigenes Verzeichnis
 *   <stammbaum>/<gerät>/stand-000001.bin  Gesamtstand, der ältere Pakete ersetzt
 *   <stammbaum>/<gerät>/geraet.bin  Name des Geräts und bis wohin es die anderen kennt
 */
export const syncFolderName = 'Ancestry Bonsai Abgleich'
export const headerName = 'abgleich.json'
const deviceFileName = 'geraet.bin'
const packageFileName = (seq: number): string => `${String(seq).padStart(6, '0')}.bin`
const standFileName = (number: number): string => `stand-${packageFileName(number)}`

export const minPasswordLength = 12
const maxContentBytes = 400 * 1024 * 1024
const magic = Buffer.from('ABG1')
const [nonceBytes, tagBytes] = [12, 16]

const compress = promisify(gzip)
const decompress = promisify(gunzip)

export interface SyncHeader {
  tree: string
  salt: Buffer
  check: Buffer
}

export const newSalt = (): Buffer => randomBytes(16)

/** Mit Absicht aufwendig, damit sich ein Kennwort nicht durch Ausprobieren finden lässt. */
export function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(
    password.normalize('NFKC'), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
    (error, key) => error ? reject(error) : resolve(key)
  ))
}

// WebCrypto gibt es in Node, Electron und im Browser; so entsteht das Dateiformat überall mit demselben Code.
const algorithm = (nonce: Buffer, place: string) => ({
  name: 'AES-GCM', iv: new Uint8Array(nonce), additionalData: new Uint8Array(Buffer.from(place)), tagLength: tagBytes * 8
})
const importKey = (key: Buffer, usage: 'encrypt' | 'decrypt') =>
  crypto.subtle.importKey('raw', new Uint8Array(key), 'AES-GCM', false, [usage])

/** Verschlüsselt; „place“ bindet den Inhalt an seinen Platz, damit eine vertauschte Datei auffällt. */
export async function seal(key: Buffer, place: string, content: Buffer): Promise<Buffer> {
  const nonce = randomBytes(nonceBytes)
  const sealed = Buffer.from(await crypto.subtle.encrypt(
    algorithm(nonce, place), await importKey(key, 'encrypt'), new Uint8Array(content)))
  // WebCrypto hängt den Prüfwert hinten an, in den Dateien steht er vor dem Inhalt.
  const end = sealed.length - tagBytes
  return Buffer.concat([magic, nonce, sealed.subarray(end), sealed.subarray(0, end)])
}

/** Liefert undefined, wenn der Inhalt unvollständig oder verändert ist oder der Schlüssel nicht passt. */
export async function unseal(key: Buffer, place: string, sealed: Buffer): Promise<Buffer | undefined> {
  const start = magic.length + nonceBytes + tagBytes
  if (sealed.length < start || !sealed.subarray(0, magic.length).equals(magic)) return undefined
  const nonce = sealed.subarray(magic.length, magic.length + nonceBytes)
  const content = new Uint8Array(sealed.length - start + tagBytes)
  content.set(sealed.subarray(start))
  content.set(sealed.subarray(magic.length + nonceBytes, start), sealed.length - start)
  try {
    return Buffer.from(await crypto.subtle.decrypt(algorithm(nonce, place), await importKey(key, 'decrypt'), content))
  } catch {
    return undefined
  }
}

const checkText = Buffer.from('Ancestry Bonsai')
export const isKeyFor = async (key: Buffer, { tree, check }: SyncHeader): Promise<boolean> =>
  (await unseal(key, tree, check))?.equals(checkText) ?? false

/** Liefert undefined, wenn der Ordner erreichbar ist, darin aber kein Abgleich liegt. */
export async function readHeader(files: SyncFiles): Promise<SyncHeader | undefined> {
  const content = await files.read(headerName, 10_000)
  if (!content) {
    await files.check()
    return undefined
  }
  let header: Record<string, unknown> | undefined
  try {
    header = JSON.parse(content.toString('utf8')) as Record<string, unknown>
  } catch {
    // Dieselbe Meldung wie bei einem unbrauchbaren Inhalt.
  }
  if (typeof header?.format === 'number' && header.format > 1) throw new NewerVersionError()
  if (header?.format !== 1 || !isDeviceId(header.tree) || typeof header.salt !== 'string' || typeof header.check !== 'string') {
    throw new Error('Die Datei „abgleich.json“ im gemeinsamen Ordner ist unvollständig oder beschädigt.')
  }
  return { tree: header.tree, salt: Buffer.from(header.salt, 'base64'), check: Buffer.from(header.check, 'base64') }
}

/** Legt fest, welcher Stammbaum in diesem Ordner gilt. Seine Dateien müssen dann schon vollständig sein. */
export async function writeHeader(files: SyncFiles, key: Buffer, tree: string, salt: Buffer): Promise<void> {
  await files.write(headerName, Buffer.from(`${JSON.stringify({
    format: 1, tree, salt: salt.toString('base64'), check: (await seal(key, tree, checkText)).toString('base64')
  }, null, 2)}\n`))
}

/** Zugriff auf die Dateien eines Stammbaums. */
export class SyncFolder {
  constructor(private readonly files: SyncFiles, readonly tree: string, private readonly key: Buffer) {}

  private path(device: string): string {
    return `${this.tree}/${device}`
  }

  async listDevices(): Promise<string[]> {
    return (await this.files.list(this.tree)).filter(isDeviceId).sort()
  }

  /** Umbenannte Konfliktkopien und Zwischendateien haben andere Namen und zählen nicht. */
  private async listNumbers(device: string, fileName: (number: number) => string): Promise<number[]> {
    return (await this.files.list(this.path(device))).flatMap((name) => {
      const number = Number(/\d+/.exec(name)?.[0])
      return number >= 1 && Number.isSafeInteger(number) && name === fileName(number) ? [number] : []
    }).sort((left, right) => left - right)
  }

  listPackages(device: string): Promise<number[]> {
    return this.listNumbers(device, packageFileName)
  }

  listStands(device: string): Promise<number[]> {
    return this.listNumbers(device, standFileName)
  }

  private async write(device: string, name: string, place: string, content: unknown): Promise<void> {
    await this.files.write(
      `${this.path(device)}/${name}`, await seal(this.key, place, await compress(JSON.stringify(content))))
  }

  /** Liefert undefined, solange die Datei fehlt oder noch nicht vollständig übertragen ist. */
  private async read(device: string, name: string, place: string): Promise<unknown> {
    const sealed = await this.files.read(`${this.path(device)}/${name}`)
    const content = sealed && await unseal(this.key, place, sealed)
    return content && JSON.parse((await decompress(content, { maxOutputLength: maxContentBytes })).toString('utf8'))
  }

  writePackage(device: string, seq: number, content: unknown): Promise<void> {
    return this.write(device, packageFileName(seq), `${this.tree}/${device}/${seq}`, content)
  }

  readPackage(device: string, seq: number): Promise<unknown> {
    return this.read(device, packageFileName(seq), `${this.tree}/${device}/${seq}`)
  }

  deletePackage(device: string, seq: number): Promise<void> {
    return this.files.remove(`${this.path(device)}/${packageFileName(seq)}`)
  }

  writeStand(device: string, number: number, content: unknown): Promise<void> {
    return this.write(device, standFileName(number), `${this.tree}/${device}/stand/${number}`, content)
  }

  readStand(device: string, number: number): Promise<unknown> {
    return this.read(device, standFileName(number), `${this.tree}/${device}/stand/${number}`)
  }

  deleteStand(device: string, number: number): Promise<void> {
    return this.files.remove(`${this.path(device)}/${standFileName(number)}`)
  }

  writeInfo(device: string, info: DeviceInfo): Promise<void> {
    return this.write(device, deviceFileName, `${this.tree}/${device}/geraet`, info)
  }

  async readInfo(device: string): Promise<DeviceInfo | undefined> {
    const content = await this.read(device, deviceFileName, `${this.tree}/${device}/geraet`)
    return content === undefined ? undefined : readInfo(content)
  }

  /** Entfernt ein Verzeichnis ohne Pakete. Liegt darin noch etwas Fremdes, bleibt es stehen. */
  async deleteDevice(device: string): Promise<void> {
    await this.files.remove(`${this.path(device)}/${deviceFileName}`)
    await this.files.removeFolder(this.path(device))
  }
}
