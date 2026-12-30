import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative } from 'node:path'
import { createBackup } from './backup-service'
import { LocalFiles } from './sync-files'
import { readHeader, syncFolderName, type SyncHeader } from './sync-folder'
import type { SyncServiceOptions } from './sync-service'

const backupFolderName = 'sicherungen-abgleich'
const keptDailyBackups = 7

/** Findet den Abgleich im gewählten Ordner selbst oder in seinem Unterordner. */
export async function locateFolder(selected: string): Promise<{ folder: string; header?: SyncHeader }> {
  const header = await readHeader(new LocalFiles(selected))
  if (header) return { folder: selected, header }
  const folder = join(selected, syncFolderName)
  try {
    return { folder, header: await readHeader(new LocalFiles(folder)) }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { folder }
    throw error
  }
}

/** Was der Abgleich in Dateien ablegt und welche Ordner er kennt; für Desktop-App und Server. */
export function desktopSync(
  { databasePath, configPath }: { databasePath: () => string; configPath: () => string }
): Pick<SyncServiceOptions, 'store' | 'folders'> {
  const backupFolder = (): string => join(dirname(databasePath()), backupFolderName)
  return {
    store: {
      readConfig() {
        const path = configPath()
        return existsSync(path) ? readFileSync(path, 'utf8') : undefined
      },
      writeConfig(text) {
        const path = configPath()
        const temporary = `${path}.${randomUUID()}.tmp`
        mkdirSync(dirname(path), { recursive: true })
        try {
          writeFileSync(temporary, text, { flag: 'wx', mode: 0o600 })
          renameSync(temporary, path)
        } finally {
          rmSync(temporary, { force: true })
        }
      },
      removeConfig: () => rmSync(configPath(), { force: true }),
      async backUpDaily(database: Database.Database) {
        const daily = /^taeglich-\d{4}-\d{2}-\d{2}\.abk$/
        const path = join(backupFolder(), `taeglich-${new Date().toISOString().slice(0, 10)}.abk`)
        if (existsSync(path)) return () => undefined
        await mkdir(backupFolder(), { recursive: true })
        await createBackup(database, path)
        return () => {
          const old = readdirSync(backupFolder()).filter((name) => daily.test(name)).sort().slice(0, -keptDailyBackups)
          for (const name of old) rmSync(join(backupFolder(), name), { force: true })
        }
      },
      async backUpBefore(database: Database.Database) {
        await mkdir(backupFolder(), { recursive: true })
        const path = join(backupFolder(), `vor-einrichten-${new Date().toISOString().replace(/[:.]/g, '-')}.abk`)
        await createBackup(database, path)
        return path
      }
    },
    folders: {
      isFolder: isAbsolute,
      open: (folder, shared) => new LocalFiles(folder, shared),
      locate: locateFolder,
      holdsDatabase(selected) {
        const inside = relative(dirname(databasePath()), selected)
        return inside === '' || (!inside.startsWith('..') && !isAbsolute(inside))
      }
    }
  }
}
