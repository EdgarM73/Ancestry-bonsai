import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { currentSchemaVersion, hasTable, readSchemaVersion } from './schema'

export const databaseFileName = 'ancestry-bonsai.sqlite'
export const portableFolderName = 'Ancestry Bonsai Daten'
const stillOpenMessage = 'Der bisherige Stammbaum ist noch in einem anderen Programmfenster geöffnet.'
/** Liegt immer im Benutzerprofil, weil die Datenbank ihren eigenen Ort nicht nennen kann. */
const locationFileName = 'speicherort.json'

/**
 * Die portable Windows-Version kennt über portableDirectory den Ordner ihrer Programmdatei und
 * hält die Daten dort, damit sie auf einem USB-Stick mitreisen.
 */
export function resolveDatabasePath(userDataPath: string, portableDirectory: string | undefined): string {
  return portableDirectory
    ? join(portableDirectory, portableFolderName, databaseFileName)
    : join(userDataPath, databaseFileName)
}

export function prepareDataFolder(databasePath: string): void {
  try {
    mkdirSync(dirname(databasePath), { recursive: true })
  } catch {
    throw new Error(
      'Der Datenordner neben der Programmdatei kann nicht angelegt werden. '
      + 'Bitte die portable Version in einen beschreibbaren Ordner verschieben.'
    )
  }
}

/** Liefert die Personenzahl eines Bestands, der sich an einen noch leeren Ort übernehmen lässt. */
export function countTransferablePeople(sourcePath: string, targetPath: string): number {
  if (existsSync(targetPath) || !existsSync(sourcePath)) return 0
  const source = new Database(sourcePath, { readonly: true })
  try {
    if (!hasTable(source, 'people') || readSchemaVersion(source) > currentSchemaVersion) return 0
    return (source.prepare('SELECT COUNT(*) AS count FROM people WHERE deleted_at IS NULL')
      .get() as { count: number }).count
  } finally {
    source.close()
  }
}

/** Kopiert einen Bestand vollständig, auch wenn er gerade geöffnet ist; das Original bleibt unverändert. */
export function copyDatabase(sourcePath: string, targetPath: string): void {
  const temporaryPath = join(dirname(targetPath), `.ancestry-copy-${randomUUID()}.sqlite`)
  const source = new Database(sourcePath, { readonly: true })
  try {
    source.prepare('VACUUM INTO ?').run(temporaryPath)
    renameSync(temporaryPath, targetPath)
  } finally {
    source.close()
    rmSync(temporaryPath, { force: true })
  }
}

/**
 * Liefert den in den Einstellungen gewählten Ordner. Eine unlesbare Angabe ist ein Fehler, denn
 * sonst erschiene stillschweigend ein leerer Stammbaum.
 */
export function readDataFolder(userDataPath: string): string | undefined {
  const file = join(userDataPath, locationFileName)
  if (!existsSync(file)) return undefined
  try {
    const { folder } = JSON.parse(readFileSync(file, 'utf8')) as { folder?: unknown }
    if (typeof folder === 'string' && isAbsolute(folder)) return folder
  } catch {
    // Dieselbe Meldung wie bei einem unbrauchbaren Inhalt.
  }
  throw new Error(`Die Angabe des Datenordners ist beschädigt: ${file}\n`
    + 'Ohne diese Datei verwendet die App wieder den Standardordner.')
}

/** Ohne Ordner gilt wieder der übliche Ort im Benutzerprofil. */
export function saveDataFolder(userDataPath: string, folder: string | undefined): void {
  const file = join(userDataPath, locationFileName)
  if (!folder) {
    rmSync(file, { force: true })
    return
  }
  const temporaryFile = `${file}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporaryFile, JSON.stringify({ folder }), { flag: 'wx' })
    renameSync(temporaryFile, file)
  } finally {
    rmSync(temporaryFile, { force: true })
  }
}

/** Prüft einen Bestand, ohne ihn zu verändern, und liefert seine Personenzahl. */
export function inspectDatabase(path: string): number {
  let database: Database.Database | undefined
  try {
    database = new Database(path, { readonly: true, fileMustExist: true })
    if (database.pragma('integrity_check', { simple: true }) !== 'ok' || !hasTable(database, 'people')) throw new Error()
    const version = readSchemaVersion(database)
    if (version <= currentSchemaVersion) {
      return (database.prepare('SELECT COUNT(*) AS count FROM people WHERE deleted_at IS NULL')
        .get() as { count: number }).count
    }
  } catch {
    throw new Error('Der Stammbaum in diesem Ordner ist beschädigt oder nicht lesbar.')
  } finally {
    database?.close()
  }
  throw new Error('Der Stammbaum in diesem Ordner stammt aus einer neueren Programmversion.')
}

export function isSameFolder(first: string, second: string): boolean {
  try {
    return realpathSync.native(first) === realpathSync.native(second)
  } catch {
    return false
  }
}

/** Entfernt die Hilfsdateien einer geschlossenen Datenbank; SQLite wendete sie sonst auf eine spätere gleichen Namens an. */
function removeHelperFiles(path: string): void {
  for (const suffix of ['-wal', '-shm']) rmSync(`${path}${suffix}`, { force: true })
}

interface SwitchOptions {
  currentPath: string
  targetPath: string
  /** Öffnet den Bestand am Ziel, statt den bisherigen dorthin zu verschieben. */
  useExisting: boolean
  close: () => void
  open: (path: string) => void
  /** Merkt den neuen Ort für den nächsten Start. */
  remember: (path: string) => void
}

/**
 * Wechselt den Datenordner und liefert beim Verschieben den Pfad, unter dem der bisherige Bestand als
 * Kopie liegen bleibt. Scheitert ein Schritt, ist danach wieder der bisherige Bestand geöffnet.
 */
export function switchDatabase(
  { currentPath, targetPath, useExisting, close, open, remember }: SwitchOptions
): string | undefined {
  if (useExisting) inspectDatabase(targetPath)
  else if (existsSync(targetPath)) throw new Error('In diesem Ordner liegt bereits ein Stammbaum.')
  else if (statSync(`${targetPath}-wal`, { throwIfNoEntry: false })?.size) {
    throw new Error('In diesem Ordner liegen Reste eines anderen Stammbaums. Bitte einen anderen Ordner wählen.')
  }

  const keptPath = join(
    dirname(currentPath), `ancestry-bonsai-verschoben-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`)
  let copied = false
  close()
  try {
    if (!useExisting) {
      // Die letzte Verbindung entfernt diese Datei beim Schließen; sonst arbeitet noch ein anderes Fenster damit.
      if (existsSync(`${currentPath}-wal`)) throw new Error(stillOpenMessage)
      removeHelperFiles(targetPath)
      // Erst nach dem Schließen kopieren, damit keine Änderung zwischen Kopie und Wechsel verloren geht.
      try {
        copyDatabase(currentPath, targetPath)
      } catch {
        throw new Error('Der Stammbaum lässt sich nicht in diesen Ordner kopieren. Ist er beschreibbar und genug Platz frei?')
      }
      copied = true
      inspectDatabase(targetPath)
    }
    open(targetPath)
    remember(targetPath)
    if (useExisting) return undefined
    // Zuletzt, weil danach nichts mehr scheitern kann: Unter dem alten Namen hielte man ihn später für den aktuellen.
    try {
      renameSync(currentPath, keptPath)
    } catch {
      throw new Error(stillOpenMessage)
    }
    // Das lesende Kopieren hat sie leer neu angelegt.
    removeHelperFiles(currentPath)
    return keptPath
  } catch (error) {
    close()
    try {
      if (copied) {
        rmSync(targetPath, { force: true })
        removeHelperFiles(targetPath)
      }
    } finally {
      // Zuerst öffnen, damit auch dann weitergearbeitet werden kann, wenn das Merken erneut scheitert.
      open(currentPath)
      remember(currentPath)
    }
    throw error
  }
}
