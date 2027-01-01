import sqlite3InitModule, { type SAHPoolUtil, type Sqlite3Static } from '@sqlite.org/sqlite-wasm'
import { applyMigrations, pendingMigrations } from '../main/migrate'
import { hasTable, readSchemaVersion } from '../main/schema'
import { asMain, packBackup } from './backup'
import type { Store, SyncConfigFile } from './requests'
import type { PictureStore } from '../main/picture-cache'
import { copyDatabase, WasmDatabase } from './sqlite'

/** Die Datenbank im Speicher der App (Origin Private File System); nur in einem Worker möglich. */
const databaseFile = '/ancestry-bonsai.sqlite'
/** Eine eigene Datei und keine Tabelle daneben: Sie wandert nicht mit Sicherungen und übersteht eine Wiederherstellung. */
const syncFile = '/geraeteabgleich.sqlite'
const lockName = 'ancestry-bonsai-datenbank'
const [openMs, retryMs] = [10_000, 250]

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Zwei Fenster würden sich gegenseitig die Dateien sperren. Die Sperre endet von selbst mit dem Worker. */
function claim(): Promise<void> {
  return new Promise((resolve, reject) => {
    navigator.locks.request(lockName, { signal: AbortSignal.timeout(openMs) }, () => {
      resolve()
      return new Promise(() => undefined)
    }).catch(() => reject(new Error('Die App ist schon in einem anderen Fenster geöffnet. Bitte dort weiterarbeiten oder es schließen.')))
  })
}

/** Gleich nach einem Abbruch hält der vorherige Prozess die Dateien noch kurz fest. */
async function openPool(sqlite3: Sqlite3Static): Promise<SAHPoolUtil> {
  for (const end = Date.now() + openMs; ;) {
    try {
      // Ohne die zweite Angabe, die in den Typen fehlt, scheitert jeder weitere Versuch sofort.
      const options = { name: 'ancestry-bonsai', forceReinitIfPreviouslyFailed: true }
      return await sqlite3.installOpfsSAHPoolVfs(options)
    } catch (cause) {
      if (Date.now() > end) {
        throw new Error('Der Speicher der App lässt sich nicht öffnen. Bitte die App neu starten.', { cause })
      }
      await wait(retryMs)
    }
  }
}

/** Nur in Workern vorhanden und deshalb nicht in den Typen der Oberfläche. */
interface SyncFile {
  truncate(size: number): void
  write(content: Uint8Array): number
  flush(): void
  close(): void
}

const openFolder = async (name: string): Promise<FileSystemDirectoryHandle> =>
  (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true })

async function writeFile(folderName: string, name: string, content: Uint8Array): Promise<void> {
  const folder = await openFolder(folderName)
  const handle = await folder.getFileHandle(name, { create: true }) as unknown as { createSyncAccessHandle(): Promise<SyncFile> }
  const file = await handle.createSyncAccessHandle()
  try {
    file.truncate(0)
    if (file.write(content) !== content.length) throw new Error('Der Speicherplatz reicht nicht.')
    file.flush()
  } finally {
    file.close()
  }
}

const filesIn = (folderName: string): PictureStore => ({
  async names() {
    const folder = await openFolder(folderName) as unknown as { keys(): AsyncIterable<string> }
    const names: string[] = []
    for await (const name of folder.keys()) names.push(name)
    return names
  },
  async read(name) {
    try {
      const file = await (await (await openFolder(folderName)).getFileHandle(name)).getFile()
      return new Uint8Array(await file.arrayBuffer())
    } catch {
      return undefined
    }
  },
  write: (name, content) => writeFile(folderName, name, content),
  remove: async (name) => (await openFolder(folderName)).removeEntry(name)
})

/** Auch hier eine Datenbank, weil nur sie ohne Warten und so schreibt, dass ein Abbruch nichts Halbes hinterlässt. */
export function openSyncConfig(open: () => WasmDatabase): SyncConfigFile {
  let opened: WasmDatabase | undefined
  const database = (): WasmDatabase => {
    if (!opened) {
      const next = open()
      next.exec('CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY CHECK (id = 1), content TEXT NOT NULL)')
      opened = next
    }
    return opened
  }
  return {
    read: () => database().prepare('SELECT content FROM config').pluck().get() as string | undefined,
    write: (text) => void database().prepare('INSERT OR REPLACE INTO config (id, content) VALUES (1, ?)').run(text),
    remove: () => void database().prepare('DELETE FROM config').run()
  }
}

export async function openStore(): Promise<Store> {
  if (!('locks' in navigator) || !('createSyncAccessHandle' in (globalThis.FileSystemFileHandle?.prototype ?? {}))) {
    throw new Error('Dieser Browser ist zu alt für die App. Bitte aktualisieren Sie ihn, auf Android auch „Android System WebView“.')
  }
  await claim()
  const sqlite3 = await sqlite3InitModule()
  const pool = await openPool(sqlite3)
  const openFile = (path: string): WasmDatabase => new WasmDatabase(sqlite3, new pool.OpfsSAHPoolDb(path), path)
  const open = (): WasmDatabase => openFile(databaseFile)
  let database = open()
  const pending = pendingMigrations(asMain(database))
  if (pending.length > 0 && hasTable(asMain(database), 'people')) {
    // Scheitert die Sicherung, bleibt die Datenbank wie auf dem Desktop unverändert.
    const version = readSchemaVersion(asMain(database))
    const { archive } = await packBackup(sqlite3, database)
    await writeFile('sicherungen', `vor-migration-schema-${version}-${new Date().toISOString().replace(/[:.]/g, '-')}.abk`, archive)
  }
  applyMigrations(asMain(database), pending)
  return {
    sqlite3,
    syncConfig: openSyncConfig(() => openFile(syncFile)),
    pictures: filesIn('bilder'),
    photos: filesIn('fotos'),
    get database() {
      return database
    },
    replace(staged) {
      copyDatabase(staged, database)
      // Wie auf dem Desktop eine neue Verbindung; daran erkennt der Abgleich den ausgetauschten Bestand.
      database.close()
      database = open()
    }
  }
}
