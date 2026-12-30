import { createApi, type Api } from '../../shared/api'
import { parseSettings } from '../../shared/settings'
import type { BackupReport, GedcomExportReport, GedcomImportPreview } from '../../shared/types'
import { answerWorker, type Host, type HostCall } from '../../mobile/host'
import type { WorkerAnswer, WorkerRequest } from '../../mobile/serve'
import { createAutoBackup } from './auto-backup'
import { chooseFile } from './choose-file'
import type { Phone, PhoneFiles } from './phone'
import { save } from './save-file'

/** Hier lagen die Einstellungen, bevor sie wie überall in der Datenbank standen. */
const formerSettingsKey = 'ancestry-bonsai-settings'

type Waiting = [resolve: (result: any) => void, reject: (error: Error) => void]

export type Invoke = (channel: string, ...args: unknown[]) => Promise<any>

/** Datenbank und Regeln laufen in einem eigenen Worker auf diesem Gerät. Was er von Android braucht, erledigt „host“. */
export function connectWorker(worker: Pick<Worker, 'postMessage' | 'addEventListener'>, host?: Host): Invoke {
  const waiting = new Map<number, Waiting>()
  let last = 0
  worker.addEventListener('message', ({ data }: MessageEvent<WorkerAnswer | HostCall>) => {
    if ('call' in data) {
      void answerWorker(host, data).then((answer) => worker.postMessage(answer))
      return
    }
    const [resolve, reject] = waiting.get(data.id)!
    waiting.delete(data.id)
    if ('error' in data) reject(new Error(data.error))
    else resolve(data.result)
  })
  worker.addEventListener('error', () => {
    for (const [, reject] of waiting.values()) reject(new Error('Die Datenbank der App ist ausgefallen. Bitte die App neu starten.'))
    waiting.clear()
  })
  return (channel, ...args) => new Promise((resolve, reject) => {
    waiting.set(++last, [resolve, reject])
    worker.postMessage({ id: last, channel, args } satisfies WorkerRequest)
  })
}

/** Worin sich Browser und Android-App unterscheiden. */
interface Device {
  /** Falsch, wenn die Auswahl des Speicherorts abgebrochen wurde. */
  save(fileName: string, content: Uint8Array): Promise<boolean>
  beforeRestore(): Promise<void>
}

const browser: Device = {
  save: async (fileName, content) => {
    save(fileName, content)
    return true
  },
  beforeRestore: async () => undefined
}

export function createMobileApi(invoke: Invoke, device: Device = browser): Api {
  const send = async (channel: string, file: File): Promise<any> =>
    invoke(channel, file.name, new Uint8Array(await file.arrayBuffer()))
  /** Bittet den Browser, die Angaben bei knappem Speicher nicht von selbst zu löschen. */
  const persist = (): void => void navigator.storage?.persist?.().catch(() => false)

  const api = createApi(invoke)
  return {
    ...api,
    async getSettings() {
      const former = localStorage.getItem(formerSettingsKey)
      if (former) {
        await api.saveSettings(parseSettings(former))
        localStorage.removeItem(formerSettingsKey)
      }
      return api.getSettings()
    },
    async selectGedcom(): Promise<GedcomImportPreview | null> {
      const file = await chooseFile()
      return file && send('gedcom:select', file)
    },
    async importGedcom(...args) {
      const report = await api.importGedcom(...args)
      persist()
      return report
    },
    async exportGedcom(options, acceptLosses): Promise<GedcomExportReport | null> {
      const { report, content } = await invoke('gedcom:export', options, acceptLosses)
      return await device.save(report.filePath, content) ? report : null
    },
    async createBackup(): Promise<BackupReport | null> {
      const { report, content } = await invoke('backup:create')
      return await device.save(report.fileName, content) ? report : null
    },
    async restoreBackup() {
      const file = await chooseFile()
      if (!file || !window.confirm(`Den ganzen Stammbaum auf diesem Gerät durch „${file.name}“ ersetzen?`)) return null
      await device.beforeRestore()
      const result = await send('backup:restore', file)
      persist()
      return result
    }
  }
}

export function createPhone(invoke: Invoke, files: PhoneFiles): { api: Api; phone: Phone } {
  const pack = (): Promise<{ report: BackupReport; content: Uint8Array }> => invoke('backup:create')
  const autoBackup = createAutoBackup(pack, files.backups, localStorage)
  const api = createMobileApi(invoke, { save: files.save, beforeRestore: autoBackup.keepCurrent })
  /** Gefragt wird erst, wenn jemand den Server angibt; dann ist klar, wofür. */
  const inHomeNetwork = <T>(connect: (code: string) => Promise<T>) => async (code: string): Promise<T> => {
    await files.allowHomeNetwork()
    return connect(code)
  }
  // Falls Android die App beendet hat, während die Kamera offen war.
  void files.clearCaptured().catch(() => undefined)
  return {
    api: {
      ...api, selectSyncServer: inHomeNetwork(api.selectSyncServer), renewSyncAccess: inHomeNetwork(api.renewSyncAccess),
      pairSync: inHomeNetwork(api.pairSync)
    },
    phone: {
      autoBackup,
      async restore({ name }) {
        const content = await files.backups.read(name)
        await autoBackup.keepCurrent()
        return invoke('backup:restore', name, content)
      },
      async shareBackup() {
        const { report, content } = await pack()
        await files.share(report.fileName, content)
      },
      async choosePhoto(from) {
        try {
          const file = await chooseFile(from)
          return file && new Uint8Array(await file.arrayBuffer())
        } finally {
          await files.clearCaptured().catch(() => undefined)
        }
      },
      onBack: files.onBack,
      leave: files.leave
    }
  }
}
