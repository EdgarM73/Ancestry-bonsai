import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { LocalFiles, type SyncFiles } from '../main/sync-files'
import { headerName, syncFolderName } from '../main/sync-folder'

export interface SyncDirectory {
  path: string
  /** Eigens eingestellt, etwa eine Netzwerkfreigabe; dann muss er bestehen, und auch andere dürfen dort schreiben. */
  shared: boolean
}

/** Wie bei der Auswahl in der App: der Ordner selbst, wenn dort schon ein Abgleich liegt, sonst sein Unterordner. */
export const exchangeFolder = ({ path }: SyncDirectory): string =>
  existsSync(join(path, headerName)) ? path : join(path, syncFolderName)

const id = '[A-Za-z0-9][A-Za-z0-9-]{0,63}'
const filePattern = new RegExp(`^(?:abgleich\\.json|${id}/${id}/(?:(?:stand-)?\\d{6,15}\\.bin|geraet\\.bin))$`)
const folderPattern = new RegExp(`^(?:|${id}/|${id}/${id}/)$`)

export interface ExchangeAnswer {
  status: number
  body: Buffer | string
}

/**
 * Reicht die Dateien des Abgleichs an Geräte weiter, die den Ordner nicht selbst erreichen. Erlaubt sind nur die Namen,
 * die der Abgleich benutzt; ein anderer Pfad erreicht das Dateisystem nie.
 */
export async function answerExchange(
  directory: SyncDirectory, method: string, path: string, readBody: () => Promise<Buffer>
): Promise<ExchangeAnswer> {
  const isFolder = folderPattern.test(path)
  if (!isFolder && !filePattern.test(path)) return { status: 404, body: '' }
  if (directory.shared && !existsSync(directory.path)) throw new Error('Der eingestellte Abgleich-Ordner fehlt.')
  const files: SyncFiles = new LocalFiles(exchangeFolder(directory), directory.shared)
  if (method === 'GET') {
    if (isFolder) return { status: 200, body: JSON.stringify(await files.list(path)) }
    const body = await files.read(path)
    return body ? { status: 200, body } : { status: 404, body: '' }
  }
  if (method === 'PUT' && !isFolder) {
    await files.write(path, await readBody())
    return { status: 200, body: '' }
  }
  if (method === 'DELETE' && path.includes('/')) {
    if (!isFolder) await files.remove(path)
    else if (path.split('/').length === 3) await files.removeFolder(path)
    else return { status: 405, body: '' }
    return { status: 200, body: '' }
  }
  return { status: 405, body: '' }
}
