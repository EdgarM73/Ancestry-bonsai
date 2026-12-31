import type Database from 'better-sqlite3'
import { isNetworkPath } from './media-files'
import { deleteMetadata, readMetadata, saveMetadata } from './metadata'

const folderLabels = { media_folder: 'Medienordner', backup_folder: 'Ordner für Sicherungen' } as const
const folderKeys = Object.keys(folderLabels) as Array<keyof typeof folderLabels>
export type Folders = Partial<Record<keyof typeof folderLabels, string>>

export const readFolders = (database: Database.Database): Folders =>
  Object.fromEntries(folderKeys.flatMap((key) => {
    const folder = readMetadata(database, key)
    return folder ? [[key, folder]] : []
  }))

export function saveFolders(database: Database.Database, folders: Folders): void {
  for (const key of folderKeys) if (folders[key]) saveMetadata(database, key, folders[key])
}

/**
 * Die Ordner stehen in der Datenbank und kommen deshalb mit einer Sicherung mit, vielleicht einer fremden. Schon der
 * Zugriff auf einen Netzwerkordner bietet dem Rechner dort Anmeldedaten an. Bis der Benutzer zustimmt, gelten
 * stattdessen die bisherigen Ordner; das Ergebnis nennt die zurückgehaltenen.
 */
export function withholdNetworkFolders(database: Database.Database, previous: Folders): Folders {
  const withheld: Folders = {}
  database.transaction(() => {
    for (const key of folderKeys) {
      const folder = readMetadata(database, key)
      if (!folder || !isNetworkPath(folder) || folder === previous[key]) continue
      withheld[key] = folder
      if (previous[key]) saveMetadata(database, key, previous[key])
      else deleteMetadata(database, key)
    }
  })()
  return withheld
}

/** Ohne Steuerzeichen, denn der Text stammt vielleicht aus einer fremden Datei und steht in einer Rückfrage. */
export const showPath = (path: string): string => {
  const clean = path.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '\uFFFD')
  return clean.length > 160 ? `${clean.slice(0, 60)} … ${clean.slice(-90)}` : clean
}

export const describeFolders = (folders: Folders): string =>
  folderKeys.flatMap((key) => folders[key] ? [`${folderLabels[key]}: ${showPath(folders[key])}`] : []).join('\n')
