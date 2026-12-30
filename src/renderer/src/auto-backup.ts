import type { Host } from '../../mobile/host'
import type { BackupReport } from '../../shared/types'

export interface StoredBackup {
  name: string
  size: number
  /** In Millisekunden seit 1970. */
  savedAt: number
}

/** Ein Ordner im geschützten Bereich der App, getrennt vom Speicher der Datenbank. */
export interface BackupFolder {
  list(): Promise<StoredBackup[]>
  read(name: string): Promise<Uint8Array>
  /** Ersetzt eine Datei gleichen Namens erst, wenn die neue vollständig ist. */
  write(name: string, content: Uint8Array): Promise<void>
  remove(name: string): Promise<void>
}

export interface AutoBackup {
  /** Sichert den Stammbaum, wenn er sich seit der letzten Sicherung geändert hat. */
  run(): Promise<void>
  /** Hält den Stand fest, den eine Wiederherstellung gleich ersetzt. */
  keepCurrent(): Promise<void>
  /** Neueste zuerst. */
  list(): Promise<StoredBackup[]>
}

const kinds = [
  { prefix: 'automatisch-', kept: 7 },
  { prefix: 'vor-wiederherstellung-', kept: 3, reason: 'vor einer Wiederherstellung' },
  { prefix: 'vor-abgleich-', kept: 7, reason: 'vor dem Übernehmen von Änderungen anderer Geräte' },
  { prefix: 'vor-einrichten-', kept: 3, reason: 'vor dem Einrichten des Geräteabgleichs' }
]
const [daily, beforeRestore] = kinds
const savedKey = 'ancestry-bonsai-zuletzt-gesichert'

/** Nach der Uhr des Handys, damit ein Tag für seinen Besitzer ein Tag ist. */
function localTime(date: Date): string {
  const two = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
    + `-${two(date.getHours())}-${two(date.getMinutes())}-${two(date.getSeconds())}`
}

/** Die Namen enden mit der Zeit und sortieren sich deshalb von selbst. */
export function expiredBackups(names: string[]): string[] {
  return kinds.flatMap(({ prefix, kept }) =>
    names.filter((name) => name.startsWith(prefix)).sort().reverse().slice(kept))
}

/** Wofür eine Sicherung entstand, sofern es nicht die tägliche ist. */
export const backupReason = (name: string): string | undefined => kinds.find(({ prefix }) => name.startsWith(prefix))?.reason

async function removeExpired(folder: BackupFolder, names: string[]): Promise<void> {
  for (const old of expiredBackups(names)) await folder.remove(old)
}

/**
 * Sicherungen, die der Geräteabgleich verlangt. Sie warten nicht auf die automatischen: Diese brauchen selbst die
 * Datenbank, und beide könnten sonst aufeinander warten.
 */
export function createSyncBackups(folder: BackupFolder, now: () => Date = () => new Date()): Pick<Host, 'hasDailyBackup' | 'keepBackup'> {
  const names = async (): Promise<string[]> => (await folder.list()).map(({ name }) => name)
  const dailyName = (): string => `vor-abgleich-${localTime(now()).slice(0, 10)}.abk`
  return {
    hasDailyBackup: async () => (await names()).includes(dailyName()),
    async keepBackup(kind, content) {
      await folder.write(kind === 'vor-abgleich-' ? dailyName() : `${kind}${localTime(now())}.abk`, content)
      // Das Aufräumen folgt sonst beim nächsten Mal; die neue Sicherung gilt trotzdem.
      await names().then((stored) => removeExpired(folder, stored)).catch(() => undefined)
    }
  }
}

export function createAutoBackup(
  pack: () => Promise<{ report: BackupReport; content: Uint8Array }>, folder: BackupFolder,
  memory: Pick<Storage, 'getItem' | 'setItem'>, now: () => Date = () => new Date()
): AutoBackup {
  let queue: Promise<void> = Promise.resolve()

  async function save(kind: typeof daily): Promise<void> {
    const { report, content } = await pack()
    // Ein leerer Bestand kann von einem Datenverlust kommen; er darf keine gute Sicherung verdrängen.
    if (report.people === 0) return
    const stored = await folder.list()
    if (kind === daily && memory.getItem(savedKey) === report.sha256
      && stored.some(({ name }) => name.startsWith(daily.prefix))) return
    // Je Tag bleibt eine automatische Sicherung, der letzte Stand dieses Tages.
    const time = localTime(now())
    const name = `${kind.prefix}${kind === daily ? time.slice(0, 10) : time}.abk`
    await folder.write(name, content)
    if (kind === daily) memory.setItem(savedKey, report.sha256)
    await removeExpired(folder, [...new Set([...stored.map((backup) => backup.name), name])])
  }

  /** Start und Verlassen der App können sich überschneiden. */
  function enqueue(kind: typeof daily): Promise<void> {
    const saving = queue.then(() => save(kind))
    queue = saving.catch(() => undefined)
    return saving
  }

  return {
    run: () => enqueue(daily),
    keepCurrent: () => enqueue(beforeRestore),
    list: async () => (await folder.list()).sort((a, b) => b.savedAt - a.savedAt)
  }
}
