import type Database from 'better-sqlite3'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect } from 'vitest'
import type { Person } from '../shared/types'
import { validateAndRestore } from './backup-service'
import { openDatabase } from './database'
import { createPerson, listPeople } from './people-db'
import { LocalFiles } from './sync-files'
import { readHeader, syncFolderName } from './sync-folder'
import { desktopSync } from './sync-desktop'
import { SyncService, type KeyStore } from './sync-service'
import { snapshot } from './sync-test-devices'

/** Hilfen für die Tests des Abgleichs über einen Ordner: mehrere Computer mit eigenen Daten. */
export const password = 'Apfelbaum im Garten 7'
export let base: string
export let shared: string
let opened: Device[]

export const plainKeys: KeyStore = { protect: async (text) => text, reveal: async (text) => text }
export const noKeys: KeyStore = { protect: async () => undefined, reveal: async () => undefined }

/** Ein Computer mit eigener Datenbank, eigenen Einstellungen und dem Dienst dazu. */
export class Device {
  /** Zum Prüfen des Aufräumens deutlich kleiner als im Betrieb. */
  static cleanUpFrom = 50
  readonly folder: string
  readonly path: string
  readonly config: string
  database: Database.Database
  service: SyncService
  failures: unknown[] = []

  constructor(readonly name: string, private readonly keys: KeyStore = plainKeys) {
    this.folder = join(base, name)
    mkdirSync(this.folder)
    this.path = join(this.folder, 'ancestry-bonsai.sqlite')
    this.config = join(this.folder, 'profil', 'geraeteabgleich.json')
    this.database = openDatabase(this.path)
    this.service = this.start()
    opened.push(this)
  }

  /** Wie ein Neustart der App. */
  start(): SyncService {
    return this.service = new SyncService({
      database: () => this.database, ...desktopSync({ databasePath: () => this.path, configPath: () => this.config }),
      deviceName: this.name, keys: this.keys, cleanUpFrom: Device.cleanUpFrom, onFailure: (_action, error) => this.failures.push(error)
    })
  }

  person(firstName: string, more: Partial<Person> = {}): Person {
    return createPerson(this.database, { id: '', firstName, lastName: 'Muster', ...more })
  }

  find(firstName: string): Person {
    return listPeople(this.database).find((person) => person.firstName === firstName)!
  }

  names(): string[] {
    return listPeople(this.database).map((person) => person.firstName).sort()
  }

  /** Was die Oberfläche tut, wenn kein Formular offen ist. */
  async sync() {
    const status = await this.service.check()
    return status.incoming > 0 ? this.service.apply() : status
  }

  async join(folder = shared) {
    await this.service.selectFolder(folder)
    return this.service.join(password)
  }

  async restore(archive: string): Promise<void> {
    await this.service.serial(() => validateAndRestore(
      archive, this.path, () => this.database.close(), () => this.database = openDatabase(this.path)))
  }
}

export async function pair(): Promise<[Device, Device]> {
  const [first, second] = [new Device('Laptop'), new Device('Rechner')]
  first.person('Anna', { birthDate: '1900' })
  await first.service.selectFolder(shared)
  await first.service.setUp(password)
  await second.join()
  return [first, second]
}

/** Nach zwei Runden kennt jedes Gerät alles. */
export async function settle(...devices: Device[]): Promise<void> {
  for (const device of [...devices, ...devices]) await device.sync()
  for (const device of devices) expect(snapshot(device.database)).toEqual(snapshot(devices[0].database))
}

/** Beide Geräte ändern abwechselnd etwas; danach gibt es genug zum Aufräumen. */
export async function work(first: Device, second: Device, names: string[]): Promise<void> {
  for (const name of names) {
    first.person(name)
    await first.sync()
    await second.sync()
  }
  for (let round = 0; round < 4; round++) for (const device of [first, second]) await device.sync()
}

export async function newcomer(name = 'Neu'): Promise<Device> {
  const device = new Device(name)
  await device.join()
  return device
}

export const treeFolder = async (): Promise<string> =>
  join(shared, syncFolderName, (await readHeader(new LocalFiles(join(shared, syncFolderName))))!.tree)

/** Ordner des Geräts, das die Datei mit dieser Nummer zuletzt angelegt hat. */
export function packageFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((name) => /\d{6}\.bin$/.test(name)).sort()
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'ancestry-sync-'))
  shared = join(base, 'cloud')
  mkdirSync(shared)
  opened = []
  Device.cleanUpFrom = 50
})
afterEach(() => {
  for (const { database } of opened) database.close()
  rmSync(base, { recursive: true, force: true })
})

/** Einfacher Zufall mit Startwert, damit sich ein Fehler wiederholen lässt. */
export function randomFrom(seed: number): (count: number) => number {
  let value = seed
  return (count) => {
    value = (Math.imul(value, 1103515245) + 12345) & 0x7fffffff
    return (value >>> 8) % count
  }
}
