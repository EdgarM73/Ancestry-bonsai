import type {
  AiAccessChange, AiAccessStatus, AppSettings, BackupReport, Citation, ConflictDecision, DataFolderChange, DeletedPerson, DeletedRecord,
  GedcomExportCheck, GedcomExportOptions, GedcomExportReport, GedcomImportPreview, GedcomImportReport, Media, MediaLink,
  MediaPreview, MediaRecords, MergeChoices, MergeResult, OpenConflicts, Person, Relationship, Source, SourceRecords,
  StorageInfo, SyncSelection, SyncSetupResult, SyncStatus
} from './types'

export type Invoke = (channel: string, ...args: unknown[]) => Promise<any>

/** Die Schnittstelle der Oberfläche zu den Daten, in der Desktop-App über Electron, mit Docker über das Netzwerk. */
export function createApi(invoke: Invoke) {
  return {
    listPeople: (): Promise<Person[]> => invoke('people:list'),
    searchPeople: (query: string): Promise<Person[]> => invoke('people:search', query),
    createPerson: (person: Person): Promise<Person> => invoke('people:create', person),
    updatePerson: (person: Person): Promise<Person> => invoke('people:update', person),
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
    linkMedia: (link: Omit<MediaLink, 'id'>): Promise<MediaLink> => invoke('media:link', link),
    unlinkMedia: (linkId: string): Promise<void> => invoke('media:unlink', linkId),
    previewMedia: (mediaId: string): Promise<MediaPreview> => invoke('media:preview', mediaId),
    selectMediaFile: (): Promise<string | null> => invoke('media:select-file'),
    selectMediaFolder: (): Promise<string | null> => invoke('media:select-folder'),
    createRelationship: (relationship: Relationship, newPerson?: Person): Promise<Relationship> =>
      invoke('relationships:create', relationship, newPerson),
    updateRelationship: (relationship: Relationship): Promise<void> => invoke('relationships:update', relationship),
    removeRelationship: (relationshipId: string): Promise<void> => invoke('relationships:remove', relationshipId),
    createBackup: (): Promise<BackupReport | null> => invoke('backup:create'),
    restoreBackup: (): Promise<{ people: number; createdAt: string } | null> => invoke('backup:restore'),
    checkSync: (): Promise<SyncStatus> => invoke('sync:check'),
    applySync: (): Promise<SyncStatus> => invoke('sync:apply'),
    selectSyncFolder: (): Promise<SyncSelection | null> => invoke('sync:select-folder'),
    selectSyncServer: (code: string): Promise<SyncSelection> => invoke('sync:select-server', code),
    renewSyncAccess: (code: string): Promise<SyncStatus> => invoke('sync:renew-access', code),
    setUpSync: (password: string): Promise<SyncSetupResult> => invoke('sync:set-up', password),
    joinSync: (password?: string): Promise<SyncSetupResult> => invoke('sync:join', password),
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
    checkGedcomExport: (options: GedcomExportOptions): Promise<GedcomExportCheck> =>
      invoke('gedcom:check-export', options),
    exportGedcom: (options: GedcomExportOptions, acceptLosses: boolean): Promise<GedcomExportReport | null> =>
      invoke('gedcom:export', options, acceptLosses)
  }
}

export type Api = ReturnType<typeof createApi>

/** Anfragen an den Server, die nichts am Stammbaum ändern. Alles andere gilt dort als Änderung. */
export const readOnlyChannels = new Set([
  'people:list', 'people:search', 'people:merge-problem', 'people:list-deleted', 'settings:get', 'settings:save',
  'deleted:list', 'relationships:list', 'sources:list', 'media:list', 'media:preview', 'gedcom:check-export',
  'gedcom:select', 'gedcom:export', 'backup:create', 'tree:revision', 'session:info', 'session:end',
  'sync:check', 'sync:apply', 'sync:select-folder', 'sync:unlock', 'sync:leave', 'sync:remove-device', 'sync:list-open',
  'access:list', 'access:create', 'access:remove', 'guest:status', 'guest:set-password', 'guest:remove'
])
