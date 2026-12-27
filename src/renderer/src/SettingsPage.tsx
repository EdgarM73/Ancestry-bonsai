import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { version } from '../../../package.json'
import { errorMessage } from '../../shared/error-message'
import { pageSizes } from '../../shared/settings'
import type { AppSettings, DataFolderChange, StorageInfo } from '../../shared/types'
import type { Place } from './runtime'
import { useEditing } from './permissions'

interface SettingsPageProps {
  settings: AppSettings
  /** Im Browser gibt es weder Export noch Sicherung; Speicherorte wählt man nur in der Desktop-App. */
  place: Place
  /** Ohne das Recht zum Export fehlen auch dessen Vorgaben. */
  canExport?: boolean
  onChange: (settings: AppSettings) => void
  onStatus: (status: string) => void
  /** Nach dem Wechsel des Datenordners sind alle Angaben neu zu laden. */
  onDataChanged: () => Promise<void>
  /** Der Geräteabgleich, sofern es ihn gibt. */
  children?: ReactNode
}

export function SettingsPage({
  settings, place, canExport = place !== 'browser', onChange, onStatus, onDataChanged, children
}: SettingsPageProps) {
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [folderChange, setFolderChange] = useState<DataFolderChange | null>(null)
  const editing = useEditing()
  const [movingData, setMovingData] = useState(false)
  const change = (changes: Partial<AppSettings>): void => onChange({ ...settings, ...changes })

  useEffect(() => {
    if (place === 'desktop') window.api.getStorageInfo().then(setStorage).catch((error) => onStatus(errorMessage(error)))
  }, [place])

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

  async function runLogAction(action: () => Promise<void>, done?: string) {
    try {
      await action()
      if (done) onStatus(done)
    } catch (error) {
      onStatus(`Protokoll: ${errorMessage(error)}`)
    }
  }

  return (
    <div className="settings-page">
      <h2>Einstellungen</h2>
      <p className="hint">Änderungen gelten sofort.</p>
      <section className="card" aria-labelledby="view-settings-title">
        <h3 id="view-settings-title">Darstellung</h3>
        <div className="form-grid">
          <label>
            Stammbaum beim Start
            <select value={settings.treeMode}
              onChange={(event) => change({ treeMode: event.target.value as AppSettings['treeMode'] })}>
              <option value="all">Gesamt</option>
              <option value="near">Nahe Familie</option>
              <option value="ancestors">Ahnen</option>
              <option value="descendants">Nachkommen</option>
            </select>
          </label>
          <label>
            Personen je Seite
            <select value={settings.pageSize} onChange={(event) => change({ pageSize: Number(event.target.value) })}>
              {pageSizes.map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
        </div>
      </section>
      {editing && <section className="card" aria-labelledby="privacy-settings-title">
        <h3 id="privacy-settings-title">Datenschutz</h3>
        <label className="checkbox-label">
          <input type="checkbox" checked={settings.hidePrivate}
            onChange={(event) => change({ hidePrivate: event.target.checked })} />
          Private Personen in der App ausblenden
        </label>
        <p className="hint">
          Das ist nützlich, wenn andere mit auf den Bildschirm sehen. Die Angaben bleiben gespeichert und sind
          nicht verschlüsselt{place === 'browser' ? '.' : '; Sicherungen enthalten sie weiterhin.'}
        </p>
      </section>}
      {canExport && (
        <>
          <section className="card" aria-labelledby="export-settings-title">
            <h3 id="export-settings-title">Vorgaben für den Export</h3>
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
        </>
      )}
      {place === 'desktop' && (
        <>
          <section className="card" aria-labelledby="storage-settings-title">
            <h3 id="storage-settings-title">Speicherorte</h3>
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
          {children}
          <section className="card" aria-labelledby="log-settings-title">
            <h3 id="log-settings-title">Protokoll</h3>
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
        </>
      )}
      {place === 'server' && children}
      <p className="hint">Ancestry Bonsai {version} · Sprache: Deutsch</p>
    </div>
  )
}
