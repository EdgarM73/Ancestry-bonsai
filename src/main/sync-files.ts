import { randomUUID } from 'node:crypto'
import { access, chmod, mkdir, open, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { maxFileBytes } from '../shared/sync-place'

/**
 * Die Dateien eines Abgleich-Orts. Pfade sind relativ und mit „/“ getrennt; was darin steht, ist immer verschlüsselt
 * oder die Datei „abgleich.json“.
 */
export interface SyncFiles {
  /** Wirft, wenn der Ort nicht erreichbar ist. */
  check(): Promise<void>
  /** Legt den Ort an, wenn es ihn noch nicht gibt. */
  prepare(): Promise<void>
  /** Namen im Verzeichnis; leer, wenn es fehlt. */
  list(path: string): Promise<string[]>
  /** Liefert undefined, wenn die Datei fehlt, und einen leeren Inhalt, wenn sie zu groß ist. */
  read(path: string, limit?: number): Promise<Buffer | undefined>
  /** Unter dem endgültigen Namen liegt nie eine halbe Datei. */
  write(path: string, content: Buffer): Promise<void>
  remove(path: string): Promise<void>
  /** Entfernt ein leeres Verzeichnis; liegt darin noch etwas, bleibt es stehen. */
  removeFolder(path: string): Promise<void>
}

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT'

export class LocalFiles implements SyncFiles {
  /** Mit „shared“ dürfen auch andere Benutzer des Rechners schreiben, etwa die einer Netzwerkfreigabe. */
  constructor(readonly root: string, private readonly shared = false) {}

  check(): Promise<void> {
    return access(this.root)
  }

  private async makeFolder(path: string): Promise<void> {
    const first = await mkdir(path, { recursive: true })
    // mkdir nennt nur das oberste neue Verzeichnis; alle darunter sind ebenfalls neu.
    for (let folder = path; this.shared && first && folder.length >= first.length; folder = dirname(folder)) {
      await this.open(folder, 0o777)
    }
  }

  private async open(path: string, mode: number): Promise<void> {
    // Manche Netzlaufwerke kennen keine Rechte; dann gelten ihre eigenen Regeln.
    if (this.shared) await chmod(path, mode).catch(() => undefined)
  }

  prepare(): Promise<void> {
    return this.makeFolder(this.root)
  }

  async list(path: string): Promise<string[]> {
    try {
      return await readdir(join(this.root, path))
    } catch (error) {
      if (isMissing(error)) return []
      throw error
    }
  }

  async read(path: string, limit = maxFileBytes): Promise<Buffer | undefined> {
    try {
      const file = await open(join(this.root, path), 'r')
      try {
        return (await file.stat()).size > limit ? Buffer.alloc(0) : await file.readFile()
      } finally {
        await file.close()
      }
    } catch (error) {
      if (isMissing(error)) return undefined
      throw error
    }
  }

  async write(path: string, content: Buffer): Promise<void> {
    const target = join(this.root, path)
    const temporary = join(dirname(target), `.${randomUUID()}.tmp`)
    await this.makeFolder(dirname(target))
    try {
      await writeFile(temporary, content, { flag: 'wx', flush: true })
      await this.open(temporary, 0o666)
      await rename(temporary, target)
    } finally {
      await rm(temporary, { force: true })
    }
  }

  remove(path: string): Promise<void> {
    return rm(join(this.root, path), { force: true })
  }

  async removeFolder(path: string): Promise<void> {
    await rmdir(join(this.root, path)).catch(() => undefined)
  }
}
