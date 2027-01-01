import type { PlaceChange } from './places'
import type { Paper } from './print-layout'
import type {
  AiAccessChange, AiAccessStatus, AppSettings, BackupReport, Citation, ConflictDecision, DataFolderChange, DeletedPerson, DeletedRecord,
  GedcomExportCheck, GedcomExportOptions, GedcomExportReport, PrintKind, GedcomImportPreview, GedcomImportReport, MatchData, MatchDataEntry, MatchPartner, MatchPreview,
  MatchStatus, Media, LinkInput, MediaLink, MediaPreview, MediaRecords, MergeChoices, MergeResult, OfflinePictures, OpenConflicts, Person, Relationship, RestoreReport, Source, NewPortrait,
  Participant, PlaceDetails, Portrait, Repository, Task, SourceRecords,
  StorageInfo, StoredPicture, SyncSelection, SyncSetupResult, SyncStatus
} from './types'

export type Invoke = (channel: string, ...args: unknown[]) => Promise<any>

/** Die Schnittstelle der Oberfläche zu den Daten, in der Desktop-App über Electron, mit Docker über das Netzwerk. */
export function createApi(invoke: Invoke) {
  return {
    listPeople: (): Promise<Person[]> => invoke('people:list'),
    searchPeople: (query: string): Promise<Person[]> => invoke('people:search', query),
    createPerson: (person: Person): Promise<Person> => invoke('people:create', person),
    updatePerson: (person: Person): Promise<Person> => invoke('people:update', person),
    /** Liefert die Personen, bei denen sich die Kennzeichnung geändert hat. */
    markPrivate: (personIds: string[], isPrivate: boolean): Promise<string[]> => invoke('people:mark-private', personIds, isPrivate),
    /** Liefert die Änderungen, die wirklich erfolgt sind. */
    renamePlaces: (changes: PlaceChange[]): Promise<PlaceChange[]> => invoke('places:rename', changes),
    deletePerson: (personId: string): Promise<void> => invoke('people:delete', personId),
    restorePerson: (personId: string): Promise<void> => invoke('people:restore', personId),
    findMergeProblem: (firstId: string, secondId: string): Promise<string | null> =>
      invoke('people:merge-problem', firstId, secondId),
    mergePeople: (firstId: string, secondId: string, choices: MergeChoices): Promise<MergeResult> =>
      invoke('people:merge', firstId, secondId, choices),
    listDeletedPeople: (): Promise<DeletedPerson[]> => invoke('people:list-deleted'),
    listDeletedRecords: (): Promise<DeletedRecord[]> => invoke('deleted:list'),
    restoreRecord: (kind: DeletedRecord['kind'], id: string): Promise<void> => invoke('deleted:restore', kind, id),
    showLogFolder: (): Promise<void> => invoke('log:show'),
    clearLog: (): Promise<void> => invoke('log:clear'),
    getSettings: (): Promise<AppSettings> => invoke('settings:get'),
    saveSettings: (settings: AppSettings): Promise<void> => invoke('settings:save', settings),
    getStorageInfo: (): Promise<StorageInfo> => invoke('storage:info'),
    showDataFolder: (): Promise<void> => invoke('storage:show'),
    selectDataFolder: (): Promise<DataFolderChange | null> => invoke('storage:select-data-folder'),
    resetDataFolder: (): Promise<DataFolderChange | null> => invoke('storage:reset-data-folder'),
    selectBackupFolder: (): Promise<string | null> => invoke('storage:select-backup-folder'),
    listRelationships: (): Promise<Relationship[]> => invoke('relationships:list'),
    listSources: (): Promise<SourceRecords> => invoke('sources:list'),
    saveSource: (source: Source): Promise<Source> => invoke('sources:save', source),
    deleteSource: (sourceId: string): Promise<void> => invoke('sources:delete', sourceId),
    saveCitation: (citation: Citation): Promise<Citation> => invoke('citations:save', citation),
    deleteCitation: (citationId: string): Promise<void> => invoke('citations:delete', citationId),
    listMedia: (): Promise<MediaRecords> => invoke('media:list'),
    saveMedia: (media: Media): Promise<Media> => invoke('media:save', media),
    deleteMedia: (mediaId: string): Promise<void> => invoke('media:delete', mediaId),
    linkMedia: (link: LinkInput): Promise<MediaLink> => invoke('media:link', link),
    unlinkMedia: (linkId: string): Promise<void> => invoke('media:unlink', linkId),
    previewMedia: (mediaId: string): Promise<MediaPreview> => invoke('media:preview', mediaId),
    /** Nur in der Android-App: Bilder vom Server für unterwegs. */
    getOfflinePictures: (): Promise<OfflinePictures> => invoke('media:offline'),
    keepPicture: (mediaId: string): Promise<StoredPicture> => invoke('media:keep', mediaId),
    /** Legt ein Medium mit einem neuen Foto an; nur in der Android-App. */
    addPhoto: (media: Media, photo: Uint8Array): Promise<Media> => invoke('media:add-photo', media, photo),
    clearOfflinePictures: (): Promise<void> => invoke('media:clear-offline'),
    listTasks: (): Promise<Task[]> => invoke('tasks:list'),
    /** Ohne Kennung neu; „createdAt“ vergibt die Datenbank. */
    saveTask: (task: Omit<Task, 'createdAt'>): Promise<Task> => invoke('tasks:save', task),
    deleteTask: (taskId: string): Promise<void> => invoke('tasks:delete', taskId),
    listParticipants: (): Promise<Participant[]> => invoke('participants:list'),
    saveParticipant: (participant: Participant): Promise<Participant> => invoke('participants:save', participant),
    deleteParticipant: (participantId: string): Promise<void> => invoke('participants:delete', participantId),
    listRepositories: (): Promise<Repository[]> => invoke('repositories:list'),
    saveRepository: (repository: Repository): Promise<Repository> => invoke('repositories:save', repository),
    deleteRepository: (repositoryId: string): Promise<void> => invoke('repositories:delete', repositoryId),
    listPlaceDetails: (): Promise<PlaceDetails[]> => invoke('places:list-details'),
    savePlaceDetails: (details: PlaceDetails): Promise<PlaceDetails> => invoke('places:save-details', details),
    listPortraits: (personIds: string[]): Promise<Portrait[]> => invoke('portraits:list', personIds),
    savePortrait: (portrait: NewPortrait): Promise<Portrait> => invoke('portraits:save', portrait),
    deletePortrait: (portraitId: string): Promise<void> => invoke('portraits:delete', portraitId),
    selectMediaFile: (): Promise<string | null> => invoke('media:select-file'),
    selectMediaFolder: (): Promise<string | null> => invoke('media:select-folder'),
    createRelationship: (relationship: Relationship, newPerson?: Person): Promise<Relationship> =>
      invoke('relationships:create', relationship, newPerson),
    updateRelationship: (relationship: Relationship): Promise<void> => invoke('relationships:update', relationship),
    removeRelationship: (relationshipId: string): Promise<void> => invoke('relationships:remove', relationshipId),
    /** Bilder sichert nur die Desktop-App; Server und Handy übergehen die Angabe. */
    createBackup: (withPictures = false): Promise<BackupReport | null> => invoke('backup:create', withPictures),
    restoreBackup: (): Promise<RestoreReport | null> => invoke('backup:restore'),
    checkSync: (): Promise<SyncStatus> => invoke('sync:check'),
    applySync: (): Promise<SyncStatus> => invoke('sync:apply'),
    selectSyncFolder: (): Promise<SyncSelection | null> => invoke('sync:select-folder'),
    selectSyncServer: (code: string): Promise<SyncSelection> => invoke('sync:select-server', code),
    renewSyncAccess: (code: string): Promise<SyncStatus> => invoke('sync:renew-access', code),
    setUpSync: (password: string): Promise<SyncSetupResult> => invoke('sync:set-up', password),
    joinSync: (password?: string): Promise<SyncSetupResult> => invoke('sync:join', password),
    /** Richtet das Handy mit dem Inhalt eines QR-Codes ein, ohne Kennwort und samt den Einstellungen vom Server. */
    pairSync: (link: string): Promise<SyncSetupResult> => invoke('sync:pair', link),
    publishSync: (password?: string): Promise<SyncSetupResult> => invoke('sync:publish', password),
    unlockSync: (password: string): Promise<SyncStatus> => invoke('sync:unlock', password),
    leaveSync: (): Promise<SyncStatus> => invoke('sync:leave'),
    removeSyncDevice: (device: string): Promise<SyncStatus> => invoke('sync:remove-device', device),
    listOpenConflicts: (): Promise<OpenConflicts> => invoke('sync:list-open'),
    decideConflict: (decision: ConflictDecision): Promise<void> => invoke('sync:decide', decision),
    selectGedcom: (): Promise<GedcomImportPreview | null> => invoke('gedcom:select'),
    importGedcom: (
      filePath: string, allowPartial: boolean, choices: Record<string, string>
    ): Promise<GedcomImportReport> => invoke('gedcom:import', filePath, allowPartial, choices),
    /** „editing“ meldet ein offenes Formular; so lange ändert keine KI etwas. */
    getAiAccess: (editing: boolean): Promise<AiAccessStatus> => invoke('ai:status', editing),
    setAiWriting: (write: boolean): Promise<AiAccessChange> => invoke('ai:set-writing', write),
    enableAiAccess: (): Promise<AiAccessChange> => invoke('ai:enable'),
    disableAiAccess: (): Promise<AiAccessChange> => invoke('ai:disable'),
    renewAiKey: (): Promise<AiAccessChange> => invoke('ai:renew-key'),
    /** Danach übernimmt „importGedcom“ den Vorschlag wie eine Datei. */
    checkAiProposal: (id: string): Promise<GedcomImportPreview> => invoke('ai:check-proposal', id),
    discardAiProposal: (id: string): Promise<void> => invoke('ai:discard-proposal', id),
    getMatchStatus: (): Promise<MatchStatus> => invoke('match:status'),
    acceptMatchInvitations: (first: string, second: string): Promise<MatchStatus> => invoke('match:accept', first, second),
    previewMatchUpload: (): Promise<MatchPreview> => invoke('match:preview'),
    /** Zeigt, was gesendet wurde oder mit „planned“ gesendet würde; es wird dabei nichts übertragen. */
    getMatchData: (planned: boolean): Promise<MatchData> => invoke('match:data', planned),
    /** Eine Person aus der zuletzt geholten Übersicht. */
    getMatchDataEntry: (personId: string): Promise<MatchDataEntry> => invoke('match:data-entry', personId),
    /** Läuft im Hintergrund weiter; „getMatchStatus“ nennt den Stand. */
    startMatchUpload: (): Promise<MatchStatus> => invoke('match:upload'),
    cancelMatchUpload: (): Promise<MatchStatus> => invoke('match:cancel'),
    /** Mit „weak“ auch Treffer, die der Austauschserver nicht von sich aus meldet. */
    listMatches: (weak: boolean): Promise<MatchPartner[]> => invoke('match:list', weak),
    setMatchContact: (partner: string, contact?: string): Promise<void> => invoke('match:set-contact', partner, contact),
    /** „localOnly“ lässt die Kennzeichen auf dem Austauschserver liegen. */
    leaveMatching: (localOnly: boolean): Promise<MatchStatus> => invoke('match:leave', localOnly),
    checkGedcomExport: (options: GedcomExportOptions): Promise<GedcomExportCheck> =>
      invoke('gedcom:check-export', options),
    exportGedcom: (options: GedcomExportOptions, acceptLosses: boolean): Promise<GedcomExportReport | null> =>
      invoke('gedcom:export', options, acceptLosses),
    /** Nur Desktop: Druckt die gezeigten Blätter; false nach einem Abbruch. */
    printTree: (paper: Paper, landscape: boolean): Promise<boolean> => invoke('print:start', paper, landscape),
    /** Nur Desktop: Speichert die gezeigten Blätter und nennt die Datei; null nach einem Abbruch. */
    savePrintPdf: (kind: PrintKind): Promise<string | null> => invoke('print:pdf', kind)
  }
}

export type Api = ReturnType<typeof createApi>

/** Anfragen an den Server, die nichts am Stammbaum ändern. Alles andere gilt dort als Änderung. */
export const readOnlyChannels = new Set([
  'people:list', 'people:search', 'people:merge-problem', 'people:list-deleted', 'settings:get', 'settings:save',
  'tasks:list', 'participants:list', 'repositories:list', 'places:list-details', 'portraits:list',
  'deleted:list', 'relationships:list', 'sources:list', 'media:list', 'media:preview', 'gedcom:check-export',
  'gedcom:select', 'gedcom:export', 'backup:create', 'tree:revision', 'session:info', 'session:end',
  'sync:check', 'sync:apply', 'sync:select-folder', 'sync:unlock', 'sync:leave', 'sync:remove-device', 'sync:list-open',
  'access:list', 'access:create', 'access:pair', 'access:remove',
  'account:list', 'account:sign-out', 'invite:create', 'invite:renew', 'invite:remove', 'guest:status', 'guest:set-password', 'guest:remove',
  'ai:status', 'ai:enable', 'ai:disable', 'ai:remove', 'reader:list', 'reader:create', 'reader:remove'
])
