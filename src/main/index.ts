import { app, BrowserWindow, dialog, ipcMain, net, safeStorage, shell } from 'electron'
import { existsSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import type Database from 'better-sqlite3'
import { errorMessage } from '../shared/error-message'
import type { BackupReport, ConflictDecision, DataFolderChange, GedcomExportOptions, RestoreReport, StorageInfo } from '../shared/types'
import { parseSettings } from '../shared/settings'
import { copyRestoredPictures, pictureFolderName, restoredFolderName, restorePictures, storePictures } from './media-backup'
import { findMedia, listStoredMedia, readMediaFolder, saveMediaFolder } from './media-db'
import { findMediaFile, type MediaPlaces } from './media-files'
import { createPictures } from './picture-cache'
import { folderStore, previewWithServer } from './picture-folder'
import { readMetadata, saveMetadata } from './metadata'
import { listPeople } from './people-db'
import { AiAccess } from './ai-access'
import { createBackup, readPictureList, validateAndRestore } from './backup-service'
import {
  copyDatabase, countTransferablePeople, databaseFileName, inspectDatabase, isSameFolder, prepareDataFolder,
  readDataFolder, resolveDatabasePath, saveDataFolder, switchDatabase
} from './data-location'
import { openDatabase } from './database'
import { EventLog } from './event-log'
import { checkImport, databaseRequests, runImport, type PendingImport } from './requests'
import { createKeyStore } from './key-store'
import { describeFolders, readFolders, saveFolders, withholdNetworkFolders, type Folders } from './foreign-folders'
import { MatchService } from './match-service'
import createMatchWorker from './match-worker?nodeWorker'
import { protectInWorker } from './match-worker-host'
import { confirmFiles, describeOutsideFiles, findOutsideFiles, readConfirmedFiles } from './outside-files'
import { desktopSync } from './sync-desktop'
import { SyncService } from './sync-service'
import { claimInstance, instanceChannel } from './single-instance'
import { protectWindow } from './window-security'
import { assertExportOptions, exportGedcomFile } from './gedcom-export-service'
import { finishPrint, pdfNames, printOptions } from './print'

let database: Database.Database
let databasePath = ''
/** Die portable Version nimmt auch diese Dateien mit; sonst bleiben sie bewusst auf dem Computer. */
const besideData = (fileName: string): string => join(
  process.env['PORTABLE_EXECUTABLE_DIR'] ? dirname(databasePath) : app.getPath('userData'), fileName)
const keys = createKeyStore(safeStorage)
let log = new EventLog(join(app.getPath('userData'), 'protokoll'))
const sync = new SyncService({
  database: () => database,
  ...desktopSync({ databasePath: () => databasePath, configPath: () => besideData('geraeteabgleich.json') }),
  deviceName: hostname(),
  keys,
  fetch: (url, init) => net.fetch(url, init),
  onSuccess: (action, details) => log.success('sync', action, details),
  onFailure: (action, error) => log.failure('sync', action, error)
})
/** Was die App vom Server geholt hat. Der Ordner gehört zum Stammbaum, kommt aber in keine Sicherung. */
const serverPictures = createPictures({
  database: () => database,
  load: (mediaId) => sync.loadPicture(mediaId),
  store: folderStore(() => join(dirname(databasePath), 'Bilder vom Server'))
})
const ai = new AiAccess({
  configPath: () => besideData('ki-zugang.json'),
  version: app.getVersion(),
  database: () => database,
  onSuccess: (action, details) => log.success('ai', action, details),
  onFailure: (action, error) => log.failure('ai', action, error)
})
const matching = new MatchService({
  path: () => besideData('personenabgleich.sqlite'),
  database: () => database,
  keys,
  fetch: (url, init) => net.fetch(url, init),
  protect: protectInWorker(() => createMatchWorker({})),
  onSuccess: (action, details) => log.success('match', action, details),
  onFailure: (action, error) => log.failure('match', action, error)
})
const proposalPrefix = 'ki-vorschlag:'
const pendingImports = new Map<number, PendingImport>()

/** Wie ipcMain.handle, hält aber Fehler im Protokoll fest. */
function handle(
  channel: string, listener: (event: Electron.IpcMainInvokeEvent, ...args: any[]) => unknown
): void {
  const [module, action] = channel.split(':')
  ipcMain.handle(channel, async (event, ...args) => {
    const started = performance.now()
    try {
      return await listener(event, ...args)
    } catch (error) {
      log.failure(module, action, error, started)
      throw error
    }
  })
}

/** Der übliche oder der in den Einstellungen gewählte Ort der installierten Version. */
function installedDatabasePath(): string {
  const userData = app.getPath('userData')
  const folder = readDataFolder(userData)
  return folder ? join(folder, databaseFileName) : resolveDatabasePath(userData, undefined)
}

/** Fragt nach, wenn der gewählte Datenordner fehlt, statt dort einen leeren Stammbaum anzulegen. */
function waitForDataFolder(): boolean {
  while (readDataFolder(app.getPath('userData')) && !existsSync(databasePath)) {
    const answer = dialog.showMessageBoxSync({
      type: 'warning',
      title: 'Ancestry Bonsai',
      message: 'Der Stammbaum wurde nicht gefunden.',
      detail: `Er sollte hier liegen:\n\n${databasePath}\n\n`
        + 'Schließen Sie das Laufwerk an oder stellen Sie die Verbindung her und versuchen Sie es erneut. '
        + 'Mit dem Standardordner beginnt die App mit dem Stand, der dort liegt; ist dort keiner, mit einem '
        + 'leeren Stammbaum. Eine Sicherung lässt sich danach wiederherstellen.',
      buttons: ['Erneut versuchen', 'Standardordner verwenden', 'Beenden'],
      defaultId: 0,
      cancelId: 2,
      noLink: true
    })
    if (answer === 2) return false
    if (answer === 1) {
      saveDataFolder(app.getPath('userData'), undefined)
      databasePath = installedDatabasePath()
    }
  }
  return true
}

function openLog(): void {
  log = new EventLog(join(dirname(databasePath), 'protokoll'))
}

/** Legt den Speicherort fest. Liefert false, wenn der Start abgebrochen werden soll. */
function chooseDatabase(): boolean {
  const portableDirectory = process.env['PORTABLE_EXECUTABLE_DIR']
  if (!portableDirectory) {
    databasePath = installedDatabasePath()
    const found = waitForDataFolder()
    if (found) openLog()
    return found
  }
  databasePath = resolveDatabasePath(app.getPath('userData'), portableDirectory)
  openLog()

  prepareDataFolder(databasePath)
  let installedPath: string
  try {
    installedPath = installedDatabasePath()
  } catch {
    // Die portable Version braucht diese Angabe nicht; ohne sie gibt es nur nichts zu übernehmen.
    return true
  }
  const people = countTransferablePeople(installedPath, databasePath)
  if (people === 0) return true
  const answer = dialog.showMessageBoxSync({
    type: 'question',
    title: 'Ancestry Bonsai',
    message: 'Vorhandenen Stammbaum übernehmen?',
    detail: `Auf diesem Computer gibt es bereits einen Stammbaum (Personen: ${people}). `
      + 'Die portable Version speichert ihre Daten in einem eigenen Ordner neben der Programmdatei:\n\n'
      + `${dirname(databasePath)}\n\n`
      + 'Beim Kopieren bleibt der bisherige Bestand unverändert. '
      + 'Spätere Änderungen werden nicht zwischen beiden abgeglichen.',
    buttons: ['Kopieren', 'Leer beginnen', 'Abbrechen'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  })
  if (answer === 2) return false
  if (answer === 0) copyDatabase(installedPath, databasePath)
  return true
}

function openAppDatabase(): Database.Database {
  const opened = openDatabase(databasePath)
  log.level = parseSettings(readMetadata(opened, 'settings')).logLevel
  return opened
}

function assertNotActiveDatabase(filePath: string): void {
  const normalize = (path: string): string =>
    process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path)
  if ([databasePath, `${databasePath}-wal`, `${databasePath}-shm`].some((path) =>
    normalize(path) === normalize(filePath))) {
    throw new Error('Die aktive Datenbank darf nicht überschrieben werden.')
  }
}

const mediaPlaces = (): MediaPlaces => (
  { folder: readMediaFolder(database), restored: join(dirname(databasePath), restoredFolderName) })

const confirmedFilesPath = (): string => besideData('bestaetigte-medien.json')

async function ask(sender: Electron.WebContents, options: Electron.MessageBoxOptions): Promise<number> {
  const window = BrowserWindow.fromWebContents(sender)
  const settings = { title: 'Ancestry Bonsai', noLink: true, ...options }
  return (window ? await dialog.showMessageBox(window, settings) : await dialog.showMessageBox(settings)).response
}

/** Fragt nach Dateien außerhalb des Medienordners; liefert die Medien, die nicht mit sollen, „null“ heißt: nicht sichern. */
async function askForOutsideFiles(sender: Electron.WebContents): Promise<Set<string> | null> {
  const files = await findOutsideFiles(listStoredMedia(database), mediaPlaces(), readConfirmedFiles(confirmedFilesPath()))
  if (files.length === 0) return new Set()
  const answer = await ask(sender, {
    type: 'question',
    message: 'Auch diese Dateien außerhalb des Medienordners mitsichern?',
    detail: `${describeOutsideFiles(files)}\n\nEin Verweis aus einer fremden GEDCOM-Datei kann auf jede Datei dieses Computers `
      + 'zeigen. Sichern Sie nur mit, was zu Ihrem Stammbaum gehört. Nach bestätigten Dateien fragt die App nicht noch einmal.',
    buttons: ['Mitsichern', 'Ohne diese Dateien sichern', 'Abbrechen'],
    defaultId: 2,
    cancelId: 2
  })
  if (answer === 1) return new Set(files.map(({ mediaId }) => mediaId))
  if (answer !== 0) return null
  confirmFiles(confirmedFilesPath(), files.map(({ path }) => path))
  return new Set()
}

/** Übernimmt Netzwerkordner aus einem anderen Bestand nur, wenn der Benutzer den Rechner kennt. */
async function askForNetworkFolders(sender: Electron.WebContents, withheld: Folders): Promise<void> {
  if (Object.keys(withheld).length === 0) return
  const answer = await ask(sender, {
    type: 'warning',
    message: 'Dieser Stammbaum bringt Ordner auf einem anderen Rechner im Netzwerk mit.',
    detail: `${describeFolders(withheld)}\n\nGreift die App darauf zu, kann Ihr Computer diesem Rechner Ihre Anmeldedaten anbieten. `
      + 'Verwenden Sie die Ordner nur, wenn Sie den Rechner kennen. Sonst bleibt es bei Ihren bisherigen Einstellungen.',
    buttons: ['Nicht verwenden', 'Verwenden'],
    defaultId: 0,
    cancelId: 0
  })
  if (answer === 1) saveFolders(database, withheld)
}

/** Legt die Bilder zuerst ab, damit die Sicherung nur nennt, was wirklich daneben liegt. */
async function backUp(archivePath: string, withPictures: boolean, leaveOut: Set<string>): Promise<BackupReport> {
  if (!withPictures) return createBackup(database, archivePath)
  const places = mediaPlaces()
  const media = listStoredMedia(database)
  const { list, missing, problem } = await storePictures(
    media.filter(({ id }) => !leaveOut.has(id)), (medium) => findMediaFile(medium, places), join(dirname(archivePath), pictureFolderName))
  const report = await createBackup(database, archivePath, list)
  return { ...report, pictures: { saved: list.pictures.length, missing, problem, leftOut: leaveOut.size } }
}

/** Fragt nach dem Ordner mit den Bildern, wenn er nicht neben der Sicherung liegt; „null“ heißt: nichts wiederherstellen. */
async function askForPictures(sender: Electron.WebContents, archivePath: string): Promise<string | 'skipped' | null> {
  const beside = join(dirname(archivePath), pictureFolderName)
  if (existsSync(beside)) return beside
  const options: Electron.MessageBoxOptions = {
    type: 'question',
    title: 'Ancestry Bonsai',
    message: 'Zu dieser Sicherung gehören Bilder.',
    detail: `Wo liegt der Ordner „${pictureFolderName}“? Ohne ihn stellt die App nur den Stammbaum wieder her.`,
    buttons: ['Ordner auswählen', 'Ohne Bilder fortfahren', 'Abbrechen'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  }
  const window = BrowserWindow.fromWebContents(sender)
  const { response } = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options)
  if (response === 1) return 'skipped'
  if (response !== 0) return null
  const folder = await selectPath(sender, { title: `Ordner „${pictureFolderName}“ auswählen`, properties: ['openDirectory'] })
  if (!folder) return null
  // Vielleicht hat jemand den Ordner darüber gewählt.
  const inside = join(folder, pictureFolderName)
  return existsSync(inside) ? inside : folder
}

/** Wechselt in einen anderen Datenordner; liegt dort schon ein Stammbaum, entscheidet der Benutzer. */
async function changeDataFolder(sender: Electron.WebContents, folder: string): Promise<DataFolderChange | null> {
  if (process.env['PORTABLE_EXECUTABLE_DIR']) {
    throw new Error('Bei der portablen Version gehört der Datenordner zur Programmdatei.')
  }
  if (/^[\\/]{2}/.test(folder)) {
    throw new Error('Netzwerkordner sind als Datenordner nicht geeignet, weil der Stammbaum dabei beschädigt werden kann.')
  }
  if (isSameFolder(folder, dirname(databasePath))) throw new Error('Dieser Ordner wird bereits verwendet.')
  const userData = app.getPath('userData')
  const targetPath = join(folder, databaseFileName)
  const useExisting = existsSync(targetPath)
  if (useExisting) {
    const people = inspectDatabase(targetPath)
    const options: Electron.MessageBoxOptions = {
      type: 'question',
      title: 'Ancestry Bonsai',
      message: 'In diesem Ordner liegt bereits ein Stammbaum.',
      detail: `Er enthält ${people} Personen. Die App kann ihn öffnen; der bisherige Stammbaum bleibt dann `
        + `unverändert an seinem Ort:\n\n${databasePath}\n\nZusammengeführt werden die beiden nicht. `
        + 'Stammt der vorhandene aus einer älteren Programmversion, wird er dabei gesichert und aktualisiert.',
      buttons: ['Vorhandenen öffnen', 'Abbrechen'],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    }
    const window = BrowserWindow.fromWebContents(sender)
    const { response } = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options)
    if (response !== 0) return null
  }
  if (!useExisting) await copyRestoredPictures(dirname(databasePath), folder)
  const previousFolders = readFolders(database)
  let withheld: Folders = {}
  const keptPath = await sync.serial(() => switchDatabase({
    currentPath: databasePath,
    targetPath,
    useExisting,
    close: () => database.close(),
    open: (path) => {
      databasePath = path
      openLog()
      database = openAppDatabase()
      withheld = withholdNetworkFolders(database, previousFolders)
    },
    remember: (path) => saveDataFolder(
      userData, path === resolveDatabasePath(userData, undefined) ? undefined : dirname(path))
  }))
  pendingImports.clear()
  ai.discardAll()
  log.success('storage', useExisting ? 'open-folder' : 'move-folder')
  await askForNetworkFolders(sender, withheld)
  return { databasePath, people: listPeople(database).length, keptPath }
}

async function selectPath(sender: Electron.WebContents, options: Electron.OpenDialogOptions): Promise<string | null> {
  const window = BrowserWindow.fromWebContents(sender)
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  return result.canceled ? null : result.filePaths[0] ?? null
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      // Sonst liefe die Prüfung auf Änderungen in einem verdeckten Fenster deutlich seltener als jede Minute.
      backgroundThrottling: false
    }
  })
  const senderId = window.webContents.id
  window.webContents.once('destroyed', () => pendingImports.delete(senderId))

  // Nur beim Entwickeln: Die fertige App zeigt nie eine Adresse aus der Umgebung.
  const appUrl = (app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL'])
    ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href
  protectWindow(window.webContents, appUrl, (url) =>
    void shell.openExternal(url).catch(() => log.failure('window', 'open-link', undefined)))
  window.webContents.on('render-process-gone', (_event, { reason, exitCode }) =>
    log.failure('window', `gone-${reason}-${exitCode}`, undefined))
  // Der Text einer Meldung kann Stammdaten enthalten, die Stelle im Programm nicht.
  window.webContents.on('console-message', ({ level, lineNumber, sourceId }) => {
    if (level === 'error') log.failure('window', `console-${basename(sourceId)}:${lineNumber}`, undefined)
  })
  // Ohne eigene Rückfrage bliebe das Fenster bei nicht gespeicherten Eingaben kommentarlos offen.
  window.webContents.on('will-prevent-unload', (event) => {
    const answer = dialog.showMessageBoxSync(window, {
      type: 'question',
      title: 'Ancestry Bonsai',
      message: 'Ihre Eingaben sind noch nicht gespeichert.',
      detail: 'Trotzdem verlassen und verwerfen?',
      buttons: ['Weiter bearbeiten', 'Verwerfen'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    if (answer === 1) event.preventDefault()
    else quitAfterClosing = false
  })
  window.loadURL(appUrl)
}

process.on('uncaughtExceptionMonitor', (error) => log.failure('app', 'uncaught', error))
process.on('unhandledRejection', (error) => log.failure('app', 'unhandled', error))
let readyToQuit = false
let quitting = false
/** „Beenden“ wartet, bis das Fenster zu ist. */
let quitAfterClosing = false

/** Holt das offene Fenster nach vorn. Liefert false, wenn die App gerade beendet wird. */
function showWindow(): boolean {
  if (quitting) return false
  const window = BrowserWindow.getAllWindows()[0]
  if (!window) {
    if (database && process.platform === 'darwin') createWindow()
    return true
  }
  if (window.isMinimized()) window.restore()
  window.show()
  // Windows lässt ein Fenster aus dem Hintergrund sonst nur in der Taskleiste blinken.
  window.setAlwaysOnTop(true)
  window.setAlwaysOnTop(false)
  window.focus()
  return true
}

/** Zwei gleichzeitig laufende Apps würden denselben Stammbaum ändern und doppelt abgleichen. */
async function isOnlyInstance(): Promise<boolean> {
  if (process.platform !== 'win32') {
    app.on('second-instance', showWindow)
    return app.requestSingleInstanceLock()
  }
  const folder = process.env['PORTABLE_EXECUTABLE_DIR'] ?? app.getPath('userData')
  const claim = await claimInstance(instanceChannel(folder), showWindow).catch((error) => {
    // Eine gestörte Sperre darf den Zugang zum Stammbaum nicht verhindern.
    log.failure('app', 'instance', error)
    return 'first' as const
  })
  if (claim === 'busy') {
    dialog.showErrorBox('Ancestry Bonsai ist schon geöffnet',
      'Die laufende App antwortet nicht. Vielleicht wartet dort ein Fenster auf Ihre Antwort. '
      + 'Schließen Sie die App und starten Sie sie danach erneut.')
  }
  return claim === 'first'
}

app.on('before-quit', (event) => {
  // Zuerst das Fenster: Es kann noch nach nicht gespeicherten Eingaben fragen, und dann muss alles weiterlaufen.
  const windows = BrowserWindow.getAllWindows()
  if (!readyToQuit && database && windows.length > 0) {
    event.preventDefault()
    quitAfterClosing = true
    for (const window of windows) window.close()
    return
  }
  quitting = true
  if (readyToQuit || !database) return
  event.preventDefault()
  matching.close()
  ai.close().then(() => sync.finish()).catch((error) => log.failure('sync', 'finish', error)).finally(() => {
    readyToQuit = true
    app.quit()
  })
})
app.on('will-quit', () => log.success('app', 'quit'))

app.whenReady().then(async () => {
  const started = performance.now()
  if (!await isOnlyInstance()) {
    app.exit()
    return
  }
  try {
    if (!chooseDatabase()) {
      app.quit()
      return
    }
    database = openAppDatabase()
    log.success('app', 'start', {
      version: app.getVersion(), platform: process.platform, portable: Boolean(process.env['PORTABLE_EXECUTABLE_DIR'])
    }, started)
  } catch (error) {
    log.failure('app', 'start', error, started)
    dialog.showErrorBox(
      'Datenbank konnte nicht geöffnet werden',
      `${errorMessage(error)}\n\nDie Daten wurden nicht verändert.\n${databasePath}`
    )
    app.quit()
    return
  }

  // Kopien zu gelöschten oder geänderten Medien. Gelingt es nicht, bleibt das ohne Folgen für die Anzeige.
  void serverPictures.tidy().catch((error) => log.failure('media', 'tidy', error))

  const requests = databaseRequests(() => database, (settings) => {
    log.level = settings.logLevel
  })
  for (const [channel, answer] of Object.entries(requests)) handle(channel, (_event, ...args) => answer(...args))
  handle('log:show', async () => {
    const problem = await shell.openPath(log.prepareFolder())
    if (problem) throw new Error('Der Ordner lässt sich nicht öffnen.')
  })
  handle('log:clear', () => log.clear())
  handle('storage:info', (): StorageInfo => ({
    databasePath,
    portable: Boolean(process.env['PORTABLE_EXECUTABLE_DIR']),
    customFolder: databasePath !== resolveDatabasePath(
      app.getPath('userData'), process.env['PORTABLE_EXECUTABLE_DIR']),
    backupFolder: readMetadata(database, 'backup_folder')
  }))
  handle('storage:show', () => shell.showItemInFolder(databasePath))
  handle('storage:select-data-folder', async (event) => {
    const folder = await selectPath(event.sender, {
      title: 'Datenordner auswählen', properties: ['openDirectory', 'createDirectory']
    })
    return folder && changeDataFolder(event.sender, folder)
  })
  handle('storage:reset-data-folder', (event) =>
    changeDataFolder(event.sender, dirname(resolveDatabasePath(app.getPath('userData'), undefined))))
  handle('storage:select-backup-folder', async (event) => {
    const folder = await selectPath(event.sender, {
      title: 'Ordner für Sicherungen auswählen', properties: ['openDirectory', 'createDirectory']
    })
    if (folder) saveMetadata(database, 'backup_folder', folder)
    return folder
  })
  // Die Oberfläche nennt nur das Medium; welche Datei gelesen wird, bestimmt der Hauptprozess.
  handle('media:preview', (_event, mediaId: string) =>
    previewWithServer(findMedia(database, mediaId), mediaPlaces(),
      {
      connected: () => sync.usesServer(), preview: serverPictures.preview,
      failed: (error) => log.failure('media', 'server-picture', error)
    }))
  handle('media:select-file', async (event) => {
    const file = await selectPath(event.sender, {
      title: 'Mediendatei auswählen',
      properties: ['openFile'],
      filters: [
        { name: 'Bilder', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tif', 'tiff'] },
        { name: 'Alle Dateien', extensions: ['*'] }
      ]
    })
    // Selbst ausgewählt: Beim Sichern braucht es dafür keine Rückfrage.
    if (file) confirmFiles(confirmedFilesPath(), [file])
    return file
  })
  handle('media:select-folder', async (event) => {
    const folder = await selectPath(event.sender, { title: 'Medienordner auswählen', properties: ['openDirectory'] })
    if (folder) saveMediaFolder(database, folder)
    return folder
  })
  handle('backup:create', async (event, withPictures: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const fileName = `ancestry-bonsai-${new Date().toISOString().slice(0, 10)}.abk`
    const folder = readMetadata(database, 'backup_folder')
    const defaultPath = folder && existsSync(folder) ? join(folder, fileName) : fileName
    const result = window
      ? await dialog.showSaveDialog(window, {
          title: 'Vollständige Sicherung erstellen',
          defaultPath,
          filters: [{ name: 'Ancestry Bonsai Sicherung', extensions: ['abk'] }]
        })
      : await dialog.showSaveDialog({
          title: 'Vollständige Sicherung erstellen',
          defaultPath,
          filters: [{ name: 'Ancestry Bonsai Sicherung', extensions: ['abk'] }]
        })
    if (result.canceled || !result.filePath) return null
    assertNotActiveDatabase(result.filePath)
    const leaveOut = withPictures === true ? await askForOutsideFiles(event.sender) : new Set<string>()
    if (!leaveOut) return null
    return log.run('backup', 'create', () => backUp(result.filePath, withPictures === true, leaveOut), ({ people, pictures }) => (
      { people, ...(pictures && { pictures: pictures.saved, missing: pictures.missing.length, complete: !pictures.problem }) }))
  })
  handle('backup:restore', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: 'Sicherung wiederherstellen',
          properties: ['openFile'],
          filters: [{ name: 'Ancestry Bonsai Sicherung', extensions: ['abk'] }]
        })
      : await dialog.showOpenDialog({
          title: 'Sicherung wiederherstellen',
          properties: ['openFile'],
          filters: [{ name: 'Ancestry Bonsai Sicherung', extensions: ['abk'] }]
        })
    if (result.canceled || result.filePaths.length === 0) return null
    // Vor dem Ersetzen: Eine unbrauchbare Liste oder ein Abbruch lässt den Bestand, wie er ist.
    const list = readPictureList(result.filePaths[0])
    const pictureFolder = list?.pictures.length ? await askForPictures(event.sender, result.filePaths[0]) : undefined
    if (pictureFolder === null) return null
    const previousFolders = readFolders(database)
    let withheld: Folders = {}
    const restored: RestoreReport = await log.run('backup', 'restore', () => sync.serial(() => validateAndRestore(
      result.filePaths[0],
      databasePath,
      () => database.close(),
      () => {
        database = openAppDatabase()
        withheld = withholdNetworkFolders(database, previousFolders)
        ai.discardAll()
        return database
      }
    )), ({ people }) => ({ people }))
    await askForNetworkFolders(event.sender, withheld)
    if (!list || !pictureFolder) return restored
    if (pictureFolder === 'skipped') return { ...restored, pictures: 'skipped' }
    const places = mediaPlaces()
    try {
      const pictures = await log.run('backup', 'restore-pictures', () => restorePictures(
        list, pictureFolder, places.restored!, (medium) => findMediaFile(medium, places)
      ), (counts) => ({ ...counts }))
      return { ...restored, pictures }
    } catch {
      return { ...restored, pictures: 'failed' }
    }
  })

  handle('sync:check', () => sync.check())
  handle('sync:apply', () => sync.apply())
  handle('sync:select-folder', async (event) => {
    const folder = await selectPath(event.sender, {
      title: 'Gemeinsamen Ordner auswählen', properties: ['openDirectory', 'createDirectory']
    })
    return folder && sync.selectFolder(folder)
  })
  handle('sync:select-server', (_event, code: unknown) => sync.selectServer(String(code)))
  handle('sync:renew-access', (_event, code: unknown) => sync.renewAccess(String(code)))
  handle('sync:set-up', (_event, password: unknown) => sync.setUp(String(password)))
  handle('sync:join', (_event, password: unknown) => sync.join(password ? String(password) : undefined))
  handle('sync:publish', (_event, password: unknown) => sync.publishForAll(password ? String(password) : undefined))
  handle('sync:unlock', (_event, password: unknown) => sync.unlock(String(password)))
  handle('sync:leave', () => sync.leave())
  handle('sync:remove-device', (_event, device: unknown) => sync.removeDevice(String(device)))
  handle('sync:list-open', () => sync.listOpen())
  handle('sync:decide', (_event, decision: ConflictDecision) => sync.decide(decision))

  handle('gedcom:select', async (event) => {
    pendingImports.delete(event.sender.id)
    const window = BrowserWindow.fromWebContents(event.sender)
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: 'GEDCOM-Datei importieren',
          buttonLabel: 'Prüfen',
          properties: ['openFile'],
          filters: [{ name: 'GEDCOM', extensions: ['ged', 'gedcom'] }]
        })
      : await dialog.showOpenDialog({
          title: 'GEDCOM-Datei importieren',
          buttonLabel: 'Prüfen',
          properties: ['openFile'],
          filters: [{ name: 'GEDCOM', extensions: ['ged', 'gedcom'] }]
        })

    if (result.canceled || result.filePaths.length === 0) return null

    const filePath = result.filePaths[0]
    const { preview, pending } = checkImport(database, filePath, basename(filePath), await readFile(filePath))
    pendingImports.set(event.sender.id, pending)
    return preview
  })

  handle('gedcom:import', async (
    event, filePath: string, allowPartial: boolean, choices: Record<string, string>
  ) => {
    const report = await runImport(
      database, log, pendingImports.get(event.sender.id), filePath, allowPartial, choices)
    pendingImports.delete(event.sender.id)
    if (filePath.startsWith(proposalPrefix)) ai.discard(filePath.slice(proposalPrefix.length))
    return report
  })

  handle('ai:status', (_event, editing: unknown) => {
    ai.setEditing(editing === true)
    return ai.status()
  })
  handle('ai:set-writing', (_event, write: unknown) => ai.setWriting(write === true))
  handle('ai:enable', () => ai.enable())
  handle('ai:disable', () => ai.disable())
  handle('ai:renew-key', () => ai.renewKey())
  handle('ai:check-proposal', (event, id: unknown) => {
    pendingImports.delete(event.sender.id)
    const { fileName, text, linked, details, id: known } = ai.proposal(String(id))
    const { preview, pending } = checkImport(
      database, `${proposalPrefix}${known}`, fileName, Buffer.from(text, 'utf8'), linked)
    pendingImports.set(event.sender.id, pending)
    return { ...preview, proposal: details }
  })
  handle('ai:discard-proposal', (event, id: unknown) => {
    ai.discard(String(id))
    if (pendingImports.get(event.sender.id)?.filePath === `${proposalPrefix}${id}`) pendingImports.delete(event.sender.id)
  })

  handle('match:status', () => matching.status())
  handle('match:accept', (_event, first: unknown, second: unknown) => matching.accept(String(first), String(second)))
  handle('match:preview', () => matching.preview())
  handle('match:data', (_event, planned: unknown) => matching.data(planned === true))
  handle('match:data-entry', (_event, personId: unknown) => matching.dataEntry(String(personId)))
  handle('match:upload', () => matching.startUpload())
  handle('match:cancel', () => matching.cancelUpload())
  handle('match:list', (_event, weak: unknown) => matching.list(weak === true))
  handle('match:set-contact', (_event, partner: unknown, contact: unknown) =>
    matching.setContact(String(partner), typeof contact === 'string' ? contact : undefined))
  handle('match:leave', (_event, localOnly: unknown) => matching.leave(localOnly === true))

  handle('gedcom:export', async (event, options: GedcomExportOptions, acceptLosses: boolean) => {
    assertExportOptions(options)
    const dialogOptions = {
      title: 'GEDCOM-Datei exportieren',
      defaultPath: `stammbaum-${new Date().toISOString().slice(0, 10)}.ged`,
      filters: [{ name: 'GEDCOM', extensions: ['ged'] }]
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    const result = window
      ? await dialog.showSaveDialog(window, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions)
    if (result.canceled || !result.filePath) return null
    assertNotActiveDatabase(result.filePath)
    return log.run('gedcom', 'export', () => exportGedcomFile(
      database, result.filePath, options, acceptLosses === true
    ), ({ people, families, losses }) => ({ version: options.version, people, families, losses: losses.length }))
  })

  handle('print:start', (event, paper: unknown, landscape: unknown) => {
    const options = printOptions(paper, landscape)
    return log.run('print', 'start', () => new Promise<boolean>((done, fail) => {
      event.sender.print(options, (success, reason) => {
        try {
          done(finishPrint(success, reason))
        } catch (error) {
          fail(error)
        }
      })
    }), (printed) => ({ printed }))
  })
  handle('print:pdf', async (event, kind: unknown) => {
    const { title, fileName } = pdfNames(kind)
    const dialogOptions = {
      title,
      defaultPath: `${fileName}-${new Date().toISOString().slice(0, 10)}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    const { canceled, filePath } = window
      ? await dialog.showSaveDialog(window, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions)
    if (canceled || !filePath) return null
    assertNotActiveDatabase(filePath)
    await log.run('print', 'pdf', async () =>
      writeFile(filePath, await event.sender.printToPDF({ preferCSSPageSize: true, printBackground: true })))
    return filePath
  })

  void ai.start()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' || quitAfterClosing) app.quit()
})
