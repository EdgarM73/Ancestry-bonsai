import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { AppSettings, DataFolderChange, StorageInfo } from '../../shared/types'

interface PreferencesProps {
  settings: AppSettings
  onChange: (settings: AppSettings) => void
}

export function ExportDefaultsPanel({ settings, onChange }: PreferencesProps) {
  const change = (changes: Partial<AppSettings>): void => onChange({ ...settings, ...changes })
  return (
    <section className="card" aria-labelledby="settings-section-title">
      <p className="hint">Änderungen gelten sofort.</p>
      <div className="form-grid">
        <label>
          GEDCOM-Version
          <select value={settings.exportVersion}
            onChange={(event) => change({ exportVersion: event.target.value as AppSettings['exportVersion'] })}>
            <option value="7.0">GEDCOM 7.0 (aktuell)</option>
            <option value="5.5.1">GEDCOM 5.5.1 (für ältere Programme)</option>
          </select>
        </label>
        <label>
          Private Personen
          <select value={settings.exportPrivatePeople} onChange={(event) =>
            change({ exportPrivatePeople: event.target.value as AppSettings['exportPrivatePeople'] })}>
            <option value="exclude">Weglassen</option>
            <option value="replace">Durch „Privat“ ersetzen</option>
            <option value="include">Mit allen Angaben exportieren</option>
          </select>
        </label>
      </div>
    </section>
  )
}

interface StoragePanelProps {
  onStatus: (status: string) => void
  /** Nach dem Wechsel des Datenordners sind alle Angaben neu zu laden. */
  onDataChanged: () => Promise<void>
}

/** Speicherorte wählt man nur in der Desktop-App. */
export function StoragePanel({ onStatus, onDataChanged }: StoragePanelProps) {
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [folderChange, setFolderChange] = useState<DataFolderChange | null>(null)
  const [movingData, setMovingData] = useState(false)

  useEffect(() => {
    window.api.getStorageInfo().then(setStorage).catch((error) => onStatus(errorMessage(error)))
  }, [])

  async function changeDataFolder(select: () => Promise<DataFolderChange | null>) {
    setMovingData(true)
    try {
      const result = await select()
      if (!result) return
      setFolderChange(result)
      setStorage(await window.api.getStorageInfo())
      await onDataChanged()
      onStatus(result.keptPath ? 'Datenordner geändert' : 'Vorhandener Stammbaum geöffnet')
    } catch (error) {
      onStatus(`Datenordner konnte nicht geändert werden: ${errorMessage(error)}`)
    } finally {
      setMovingData(false)
    }
  }

  async function chooseBackupFolder() {
    try {
      if (!await window.api.selectBackupFolder()) return
      setStorage(await window.api.getStorageInfo())
      onStatus('Ordner für Sicherungen geändert')
    } catch (error) {
      onStatus(`Ordner konnte nicht geändert werden: ${errorMessage(error)}`)
    }
  }

  return (
    <section className="card" aria-labelledby="settings-section-title">
      <p>Datenbank: <span className="path">{storage?.databasePath}</span></p>
      {storage?.portable && (
        <p className="hint">Portable Version: Dieser Ordner gehört zur Programmdatei und muss mitkopiert werden.</p>
      )}
      <div className="person-actions">
        <button type="button" onClick={() => {
          window.api.showDataFolder().catch((error) => onStatus(errorMessage(error)))
        }}>Datenordner öffnen</button>
        {storage && !storage.portable && (
          <button type="button" disabled={movingData}
            onClick={() => changeDataFolder(window.api.selectDataFolder)}>Datenordner ändern</button>
        )}
        {storage && !storage.portable && storage.customFolder && (
          <button type="button" disabled={movingData}
            onClick={() => changeDataFolder(window.api.resetDataFolder)}>Standardordner verwenden</button>
        )}
      </div>
      {storage && !storage.portable && (
        <p className="hint">
          Beim Ändern zieht der Stammbaum in den gewählten Ordner um. Ungeeignet sind Netzwerkordner und Ordner,
          die OneDrive, Google Drive oder ähnliche Dienste abgleichen: Der Stammbaum kann dort beschädigt werden.
        </p>
      )}
      {folderChange && (
        <p role="status">
          {folderChange.keptPath
            ? <>Der Stammbaum liegt jetzt im neuen Ordner. Der bisherige Stand bleibt als Kopie erhalten und kann
              gelöscht werden, sobald alles stimmt: <span className="path">{folderChange.keptPath}</span></>
            : `Der vorhandene Stammbaum mit ${folderChange.people} Personen ist geöffnet.`}
        </p>
      )}
      <p>Sicherungen: <span className="path">{storage?.backupFolder ?? 'kein fester Ordner'}</span></p>
      <button type="button" onClick={chooseBackupFolder}>Ordner für Sicherungen auswählen</button>
    </section>
  )
}

interface LogPanelProps extends PreferencesProps {
  onStatus: (status: string) => void
}

export function LogPanel({ settings, onChange, onStatus }: LogPanelProps) {
  const change = (changes: Partial<AppSettings>): void => onChange({ ...settings, ...changes })

  async function runLogAction(action: () => Promise<void>, done?: string) {
    try {
      await action()
      if (done) onStatus(done)
    } catch (error) {
      onStatus(`Protokoll: ${errorMessage(error)}`)
    }
  }

  return (
    <section className="card" aria-labelledby="settings-section-title">
      <p className="hint">Änderungen gelten sofort.</p>
      <div className="form-grid">
        <label>
          Festhalten
          <select value={settings.logLevel}
            onChange={(event) => change({ logLevel: event.target.value as AppSettings['logLevel'] })}>
            <option value="all">Fehler, Start, Import, Export und Sicherung</option>
            <option value="errors">Nur Fehler</option>
            <option value="off">Nichts</option>
          </select>
        </label>
      </div>
      <p className="hint">
        Die Datei hilft bei der Fehlersuche und bleibt auf diesem Computer. Namen, Notizen und Dateipfade stehen
        nicht darin.
      </p>
      <div className="person-actions">
        <button type="button" onClick={() => runLogAction(window.api.showLogFolder)}>Protokollordner öffnen</button>
        <button type="button" onClick={() => runLogAction(window.api.clearLog, 'Protokoll geleert')}>
          Protokoll leeren</button>
      </div>
    </section>
  )
}
