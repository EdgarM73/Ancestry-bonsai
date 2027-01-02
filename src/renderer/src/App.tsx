import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { BackupPanel } from './BackupPanel'
import { CheckPage } from './CheckPage'
import { ConflictsPage } from './ConflictsPage'
import { DeletedPage } from './DeletedPage'
import { DemoHint } from './DemoHint'
import { ExportPanel } from './ExportPanel'
import { HelpPage } from './HelpPage'
import { ImportPanel } from './ImportPanel'
import { KinshipPage } from './KinshipPage'
import { ListPage } from './ListPage'
import { MediaList, MediaOfOwner } from './Media'
import { initialPeopleList, PeoplePage } from './PeoplePage'
import { MatchNotice, MatchPanel } from './MatchPanel'
import { MatchDataPage } from './MatchDataPage'
import { MatchesPage } from './MatchesPage'
import { MergePage } from './MergePage'
import { groupByEvent, ParticipantsContext } from './Participants'
import { MediaContext } from './media-context'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { PersonSearch } from './PersonSearch'
import { PlaceNamesContext, PlaceSuggestions } from './PlaceInput'
import { initialPlaceList, PlacePage, PlacesPage } from './PlacesPage'
import { renamedMessage } from './place-texts'
import { mediaShowingPrivate } from '../../shared/private-people'
import { PrintPage } from './PrintPage'
import { RelationshipPanel } from './RelationshipPanel'
import { initialRelationshipList, RelationshipsPage } from './RelationshipsPage'
import { RepositoriesPage, RepositoryPage } from './Repositories'
import { SettingsPage } from './SettingsPage'
import { ExportDefaultsPanel, LogPanel, StoragePanel } from './SettingsPanels'
import { sectionGroups, sectionTitle, type SettingsSection } from './settings-sections'
import { Citations, SourceList } from './Sources'
import { DeviceAccessPanel } from './DeviceAccessPanel'
import { ServerAiPanel } from './ServerAiPanel'
import { ReadAccessPanel } from './ReadAccessPanel'
import { StatisticsPage } from './StatisticsPage'
import { OwnerTasks, partnerOf, TasksPage } from './Tasks'
import { describeState, SyncPanel, SyncQuestion } from './SyncPanel'
import { firstSteps } from './tree-layout'
import { initialTree, TreePage } from './TreePage'
import { GuestAccessPanel } from './GuestAccessPanel'
import { canEdit, canManage, canUpload, EditingContext, UploadContext } from './permissions'
import { inAndroidApp, place } from './runtime'
import { changedEvent } from './server-api'
import type { Session } from './server-api'
import { markedMessage } from './selection'
import { SessionPanel } from './SessionPanel'
import { useSync } from './useSync'
import { AccountsPanel } from './AccountsPanel'
import { AiAccessPanel, ProposalNotice } from './AiAccess'
import { useAiAccess } from './useAiAccess'
import { useMatching } from './useMatching'
import { citableDetails } from '../../shared/details'
import { errorMessage } from '../../shared/error-message'
import { formatLifeDates } from '../../shared/life-event'
import { tasksOfPerson, visibleTasks } from '../../shared/tasks'
import { displayName, listName } from '../../shared/person-name'
import { emptyFilter, findPeople } from '../../shared/person-filter'
import type { PersonFilter } from '../../shared/person-filter'
import { withParents } from '../../shared/place-details'
import { countHiddenAt, listPlaces, type PlaceChange } from '../../shared/places'
import { relationshipLabels, samePair } from '../../shared/relationship'
import { applyChanges, defaultSettings } from '../../shared/settings'
import type {
  AppSettings, Citation, DeletedPerson, DeletedRecord, MediaLink, MediaPreview, MediaRecords, MergeChoices, Participant, Person, PlaceDetails, Relationship,
  Repository, SavedFilter, SourceRecords, SyncStatus, Task
} from '../../shared/types'

type MenuPage =
  'tree' | 'people' | 'relationships' | 'sources' | 'media' | 'transfer' | 'backup' | 'settings' | 'help'

type DeletedList = 'people' | 'events' | 'sources' | 'repositories' | 'media' | 'tasks'

type View =
  | { page: Exclude<MenuPage, 'settings'> }
  /** Ohne Bereich die Übersicht. */
  | { page: 'settings'; section?: SettingsSection }
  | { page: 'print' }
  | { page: 'check' }
  | { page: 'tasks' }
  | { page: 'statistics' }
  | { page: 'places' }
  | { page: 'place'; name: string }
  | { page: 'repositories' }
  | { page: 'repository'; repositoryId: string }
  | { page: 'conflicts' }
  | { page: 'matches' }
  | { page: 'match-data'; planned: boolean }
  | { page: 'deleted'; of: DeletedList }
  | { page: 'person'; personId: string }
  /** Ohne Kennung zum Anlegen. */
  | { page: 'person-form'; personId?: string }
  | { page: 'kinship'; firstId?: string; secondId?: string }
  | { page: 'list'; personId?: string }
  | { page: 'merge'; personId: string; otherId?: string }
  | { page: 'relationship-form'; relationshipId?: string; initial?: Partial<Relationship> }

/** Die letzte Löschung, Zusammenführung, Kennzeichnung oder Änderung von Orten, solange der Hinweis dazu sichtbar ist. */
type Undo = {
  kind: DeletedRecord['kind'] | 'person'
  id: string
  message: string
  /** Meldung nach dem Rückgängigmachen. */
  done?: string
} | {
  kind: 'private'
  /** Nur Personen, die vorher nicht privat waren. */
  ids: string[]
  message: string
} | {
  kind: 'places'
  /** Die erfolgten Änderungen. */
  changes: PlaceChange[]
  message: string
}

const recordLabels: Record<DeletedRecord['kind'], string> = {
  event: 'Ereignis', participant: 'Beteiligte Person', repository: 'Archiv', task: 'Aufgabe',
  source: 'Quelle', citation: 'Beleg', media: 'Medium'
}

const isSourceRecord = (kind: DeletedRecord['kind']): boolean => kind === 'source' || kind === 'citation'
const isEventRecord = (kind: DeletedRecord['kind']): boolean => kind === 'event' || kind === 'participant'

const deletedTexts: Record<Exclude<DeletedList, 'people'>, {
  title: string; hint: string; includes: (kind: DeletedRecord['kind']) => boolean
}> = {
  events: {
    title: 'Gelöschte Ereignisse und Beteiligte', includes: isEventRecord,
    hint: 'Mit einem Ereignis kehren auch die Beteiligten zurück, die mit ihm gelöscht wurden.'
  },
  sources: {
    title: 'Gelöschte Quellen und Belege', includes: isSourceRecord,
    hint: 'Mit einer Quelle kehren auch die Belege zurück, die mit ihr gelöscht wurden.'
  },
  repositories: {
    title: 'Gelöschte Archive', includes: (kind) => kind === 'repository',
    hint: 'Nach dem Wiederherstellen nennen seine Quellen das Archiv wieder.'
  },
  tasks: {
    title: 'Gelöschte Aufgaben', includes: (kind) => kind === 'task',
    hint: 'Eine wiederhergestellte Aufgabe steht wieder bei ihrer Person oder Partnerschaft.'
  },
  media: {
    title: 'Gelöschte Medien', includes: (kind) => kind === 'media',
    hint: 'Beim Wiederherstellen kehren auch die Zuordnungen des Mediums zurück.'
  }
}

const menu: Array<{ page: MenuPage; label: string }> = [
  { page: 'tree', label: 'Stammbaum' },
  { page: 'people', label: 'Personen' },
  { page: 'relationships', label: 'Beziehungen' },
  { page: 'sources', label: 'Quellen' },
  { page: 'media', label: 'Medien' },
  { page: 'transfer', label: 'Import und Export' },
  { page: 'backup', label: 'Sicherung' },
  { page: 'settings', label: 'Einstellungen' },
  { page: 'help', label: 'Hilfe' }
]

const managerPages: MenuPage[] = ['transfer', 'backup']

/** Auf dem Handy immer in der unteren Leiste; der Rest steht dort unter „Menü“. */
const mainTabs: MenuPage[] = ['tree', 'people', 'sources']

/** Nicht private Personen ohne erfassten Tod. */
const perhapsLiving: Partial<PersonFilter> = { life: 'living', privacy: 'public' }

const maxHistory = 50

interface AllRecords {
  people: Person[]
  relationships: Relationship[]
  sourceRecords: SourceRecords
  mediaRecords: MediaRecords
  participants: Participant[]
  repositories: Repository[]
  /** Auch mit ausgeblendeten privaten Personen vollständig: Ein Formular darf keinen unsichtbaren Verweis löschen. */
  placeDetails: PlaceDetails[]
  /** Nur für die, die bearbeiten dürfen; wer ansieht, bekommt keine. */
  tasks: Task[]
  deletedPeople: DeletedPerson[]
  deletedRecords: DeletedRecord[]
}

const noRecords: AllRecords = {
  people: [], relationships: [], participants: [], repositories: [], placeDetails: [], tasks: [],
  deletedPeople: [], deletedRecords: [],
  sourceRecords: { sources: [], citations: [] }, mediaRecords: { media: [], links: [] }
}

/** Lässt private Personen weg und alles, was nur zu ihnen gehört. */
function withoutPrivate(records: AllRecords): AllRecords {
  const people = records.people.filter((person) => !person.private)
  const ids = new Set(people.map((person) => person.id))
  const relationships = records.relationships.filter(({ fromPersonId, toPersonId }) =>
    ids.has(fromPersonId) && ids.has(toPersonId))
  for (const relationship of relationships) ids.add(relationship.id)
  const isShown = (entry: { personId?: string; relationshipId?: string }): boolean =>
    ids.has(entry.personId ?? entry.relationshipId ?? '')
  const { sourceRecords, mediaRecords } = records
  const citations = sourceRecords.citations.filter(isShown)
  const keep = <T extends { id: string }>(entries: T[], shown: string[], all: string[]): T[] => {
    const [shownIds, allIds] = [new Set(shown), new Set(all)]
    return entries.filter(({ id }) => shownIds.has(id) || !allIds.has(id))
  }
  const sources = keep(sourceRecords.sources, citations.map((entry) => entry.sourceId),
    sourceRecords.citations.map((entry) => entry.sourceId))
  // Ein Bild an einer Quelle bleibt nur, wenn es nicht zugleich allein zu privaten Personen gehört.
  const owned = new Set(mediaRecords.links.filter(({ sourceId }) => !sourceId).map(({ mediaId }) => mediaId))
  const shown = new Set(mediaRecords.links.filter(isShown).map(({ mediaId }) => mediaId))
  const shownSources = new Set(sources.map(({ id }) => id))
  const links = mediaRecords.links.filter((link) => link.sourceId
    ? shownSources.has(link.sourceId) && (shown.has(link.mediaId) || !owned.has(link.mediaId)) : isShown(link))
  return {
    people,
    relationships,
    participants: records.participants.filter((entry) => isShown(entry) && (!entry.participantId || ids.has(entry.participantId))),
    deletedPeople: records.deletedPeople.filter((person) => !person.private),
    // Der Titel eines Beteiligten nennt eine zweite Person.
    deletedRecords: records.deletedRecords.filter(({ kind, owners }) => kind === 'participant'
      ? owners.every((owner) => ids.has(owner)) : owners.length === 0 || owners.some((owner) => ids.has(owner))),
    sourceRecords: {
      sources,
      citations
    },
    repositories: keep(records.repositories, sources.flatMap(({ repositoryId }) => repositoryId ?? []),
      sourceRecords.sources.flatMap(({ repositoryId }) => repositoryId ?? [])),
    placeDetails: records.placeDetails,
    tasks: visibleTasks(records.tasks, ids),
    mediaRecords: {
      ...mediaRecords,
      media: keep(mediaRecords.media, links.map((entry) => entry.mediaId), mediaRecords.links.map((entry) => entry.mediaId)),
      links
    }
  }
}

function groupByOwner<T extends { personId?: string; relationshipId?: string }>(entries: T[]): Map<string, T[]> {
  const owners = new Map<string, T[]>()
  for (const entry of entries) {
    const owner = entry.personId ?? entry.relationshipId ?? ''
    owners.set(owner, [...owners.get(owner) ?? [], entry])
  }
  return owners
}

/** „session“ gibt es nur auf dem Server. */
export function App({ session }: { session?: Session }) {
  const [records, setRecords] = useState<AllRecords>(noRecords)
  const [settings, setSettings] = useState(defaultSettings)
  const {
    people, relationships, sourceRecords, mediaRecords, participants, repositories, placeDetails, tasks, deletedPeople, deletedRecords
  } = useMemo(
    () => settings.hidePrivate ? withoutPrivate(records) : records, [records, settings.hidePrivate])
  const hiddenCount = records.people.length - people.length
  // Aus dem ganzen Bestand: Ausgeblendete Personen stehen auf demselben Bild wie vorher.
  const privateMedia = useMemo(() => mediaShowingPrivate(records), [records])
  const [loading, setLoading] = useState(true)
  /** Allein im Browser: Die Datenbank ist nicht erreichbar, etwa weil sie ein anderes Fenster benutzt. */
  const [unavailable, setUnavailable] = useState('')
  const [status, setStatus] = useState('Daten werden geladen …')
  const [undo, setUndo] = useState<Undo | null>(null)
  /** Der letzte Eintrag ist die gezeigte Seite, davor stehen die Seiten für „Zurück“. */
  const [history, setHistory] = useState<Array<{ view: View; scroll: number }>>([{ view: { page: 'tree' }, scroll: 0 }])
  const [menuOpen, setMenuOpen] = useState(false)
  const [peopleList, setPeopleList] = useState(initialPeopleList)
  const [placeList, setPlaceList] = useState(initialPlaceList)
  const [relationshipList, setRelationshipList] = useState(initialRelationshipList)
  const [tree, setTree] = useState(initialTree)
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null)
  /** Ändert sich, wenn der Baum neu auf die ausgewählte Person ausgerichtet werden soll. */
  const [treeFocus, setTreeFocus] = useState(0)
  /** Das zuletzt geänderte Formular; ist es noch zu sehen, sind die Eingaben nicht gespeichert. */
  const changedForm = useRef<Element | null>(null)

  const { view, scroll } = history[history.length - 1]
  const content = useRef<HTMLElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const refreshCount = useRef(0)
  const isManager = canManage(session)
  const isEditor = canEdit(session)
  /** Die Demo hat keinen Abgleich, und wer nur ansieht, hat damit nichts zu tun. */
  const canSync = place === 'desktop' || inAndroidApp || (place === 'server' && isEditor && !session?.demo)
  const settingsGroups = sectionGroups({
    place, phone: inAndroidApp, isManager, hasAccount: session?.name !== undefined, demo: session?.demo ?? false
  })
  const sync = useSync({ enabled: canSync, onVisibility: inAndroidApp, root, onApplied: refresh, onStatus: setStatus })
  const ai = useAiAccess(place === 'desktop', (editing) => {
    refresh().then(() => setStatus(editing
      ? 'Eine KI hat gerade etwas geändert. Bitte das Formular schließen und neu öffnen, sonst überschreiben Sie das'
      : 'Eine KI hat den Stammbaum geändert')).catch((error) => setStatus(errorMessage(error)))
  })
  const matching = useMatching(place === 'desktop')
  const desktopPrinter = place === 'desktop' ? { print: window.api.printTree, savePdf: window.api.savePrintPdf } : undefined
  const [waitingPhotos, setWaitingPhotos] = useState(0)
  useEffect(() => {
    if (!inAndroidApp || view.page !== 'backup') return
    // Ohne diese Zahl bleibt die Seite benutzbar.
    window.api.getOfflinePictures().then(({ waiting }) => setWaitingPhotos(waiting)).catch(() => undefined)
  }, [view.page])
  const previousView = useRef(view)
  const activeMenu: MenuPage = ['person', 'person-form', 'merge', 'check', 'statistics', 'places', 'place', 'kinship', 'list', 'tasks'].includes(view.page) ? 'people'
    : view.page === 'print' ? 'tree'
    : view.page === 'deleted' ? view.of === 'events' || view.of === 'tasks' ? 'people' : view.of === 'repositories' ? 'sources' : view.of
    : ['repositories', 'repository'].includes(view.page) ? 'sources'
    : ['conflicts', 'matches', 'match-data'].includes(view.page) ? 'settings' : view.page === 'relationship-form' ? 'relationships' : view.page as MenuPage

  useEffect(() => {
    Promise.all([refresh(), loadSettings()]).then(() => setStatus('Bereit')).catch((error) => {
      setStatus(errorMessage(error))
      if (place === 'browser') setUnavailable(errorMessage(error))
    })
      .finally(() => setLoading(false))
  }, [])

  /** Android-App: Es gibt eigene Sicherungen, aber keinen Stammbaum, etwa nach einem Verlust der Datenbank. */
  const [backupsOnly, setBackupsOnly] = useState(false)
  useEffect(() => {
    const backup = window.phone?.autoBackup
    if (loading || unavailable || !backup) return
    const run = (): Promise<void> => backup.run()
      .catch((error) => setStatus(`Automatische Sicherung fehlgeschlagen: ${errorMessage(error)}`))
    void run().then(() => backup.list()).then((backups) => setBackupsOnly(backups.length > 0)).catch(() => undefined)
    const leaving = (): void => {
      if (document.hidden) void run()
    }
    document.addEventListener('visibilitychange', leaving)
    return () => document.removeEventListener('visibilitychange', leaving)
  }, [loading, unavailable])

  // Mit Docker können mehrere gleichzeitig arbeiten.
  useEffect(() => {
    if (place !== 'server') return
    const reload = (): void => void refresh().catch((error) => setStatus(errorMessage(error)))
    window.addEventListener(changedEvent, reload)
    return () => window.removeEventListener(changedEvent, reload)
  }, [])

  // Nach dem Start und kurz nach jedem Speichern.
  useEffect(() => {
    if (loading) return
    const timer = setTimeout(() => void sync.run(), sync.status ? sync.afterSaveMs : 0)
    return () => clearTimeout(timer)
  }, [loading, records, canSync])

  // Geschweifte Klammern, weil scrollTo in neuen Browsern ein Promise liefert und React darin eine Aufräumfunktion sähe.
  useLayoutEffect(() => {
    window.scrollTo(0, scroll)
    // Der angeklickte Knopf der vorigen Seite ist weg; ohne neuen Fokus begänne die Tabulatortaste wieder ganz oben.
    if (previousView.current !== view && document.activeElement === document.body) {
      content.current?.focus({ preventScroll: true })
    }
    previousView.current = view
  }, [view, scroll])

  // Ein eben geöffnetes Formular sofort melden, damit keine KI darunter etwas ändert.
  useEffect(() => void ai.reload().catch(() => {}), [view])

  const citationsByOwner = useMemo(() => groupByOwner<Citation>(sourceRecords.citations), [sourceRecords])
  const mediaByOwner = useMemo(() => groupByOwner<MediaLink>(mediaRecords.links), [mediaRecords])
  const participantsByEvent = useMemo(() => groupByEvent(participants), [participants])
  // Neu nach jeder Änderung und auf jeder anderen Seite, damit die Bilder nicht im Speicher bleiben.
  const readPreview = useMemo(() => {
    const read = new Map<string, Promise<MediaPreview>>()
    return (mediaId: string): Promise<MediaPreview> => {
      const known = read.get(mediaId) ?? window.api.previewMedia(mediaId)
      read.set(mediaId, known)
      known.catch(() => read.delete(mediaId))
      return known
    }
  }, [mediaRecords, view])

  const filterRecords = useMemo(() => ({
    citations: sourceRecords.citations, links: mediaRecords.links, media: mediaRecords.media, allRelationships: records.relationships
  }), [sourceRecords, mediaRecords, records.relationships])

  const needsPlaces = ['places', 'place', 'person-form', 'relationship-form'].includes(view.page)
  const places = useMemo(() => needsPlaces ? withParents(listPlaces(people, relationships), placeDetails) : [],
    [needsPlaces, people, relationships, placeDetails])
  const openPlace = view.page === 'place' ? view.name : undefined
  const hiddenAtPlace = useMemo(() => openPlace !== undefined && settings.hidePrivate
    ? countHiddenAt(openPlace, places, records.people, records.relationships) : 0, [openPlace, settings.hidePrivate, places, records])
  const placeNames = useMemo(() => places.map(({ name }) => name), [places])

  async function refresh() {
    const count = ++refreshCount.current
    const [
      people, relationships, sourceRecords, mediaRecords, participants, repositories, placeDetails, tasks, deletedPeople, deletedRecords
    ] = await Promise.all([
      window.api.listPeople(),
      window.api.listRelationships(),
      window.api.listSources(),
      window.api.listMedia(),
      window.api.listParticipants(),
      window.api.listRepositories(),
      window.api.listPlaceDetails(),
      isEditor ? window.api.listTasks() : [],
      isEditor ? window.api.listDeletedPeople() : [],
      isEditor ? window.api.listDeletedRecords() : []
    ])
    // Ein späterer Aufruf hat neuere Angaben, auch wenn er früher fertig war.
    if (count === refreshCount.current) {
      setRecords({
        people, relationships, sourceRecords, mediaRecords, participants, repositories, placeDetails, tasks, deletedPeople, deletedRecords
      })
    }
  }

  /** Übernimmt die gespeicherten Vorgaben auch in die gerade gezeigten Listen. */
  async function loadSettings() {
    applySettings(await window.api.getSettings())
  }

  function applySettings(next: AppSettings) {
    setSettings(next)
    if (next.treeMode !== settings.treeMode) {
      setTree({ ...initialTree, mode: next.treeMode, steps: firstSteps(next.treeMode) })
    }
    if (next.pageSize !== settings.pageSize) setPeopleList((list) => ({ ...list, size: next.pageSize, page: 1 }))
  }

  async function saveChanges(changed: AppSettings): Promise<AppSettings> {
    const next = applyChanges(await window.api.getSettings(), settings, changed)
    await window.api.saveSettings(next)
    applySettings(next)
    return next
  }

  async function changeCheckedHints(checkedHints: string[]) {
    try {
      await saveChanges({ ...settings, checkedHints })
      setStatus(checkedHints.length ? 'Hinweis ausgeblendet' : 'Ausgeblendete Hinweise werden wieder gezeigt')
    } catch (error) {
      setStatus(`Hinweis konnte nicht gespeichert werden: ${errorMessage(error)}`)
    }
  }

  async function changeSavedFilters(savedFilters: SavedFilter[], message: string): Promise<boolean> {
    try {
      await saveChanges({ ...settings, savedFilters })
      setStatus(message)
      return true
    } catch (error) {
      setStatus(`Filter konnte nicht gespeichert werden: ${errorMessage(error)}`)
      return false
    }
  }

  async function changeSettings(changed: AppSettings) {
    try {
      const next = await saveChanges(changed)
      if (next.hidePrivate && records.people.some((person) => person.private && person.id === selectedPersonId)) {
        setSelectedPersonId(null)
      }
      setStatus('Einstellung gespeichert')
    } catch (error) {
      setStatus(`Einstellung konnte nicht gespeichert werden: ${errorMessage(error)}`)
    }
  }

  async function sourcesChanged(message: string, deleted?: Pick<DeletedRecord, 'kind' | 'id'>) {
    const [sourceRecords, repositories, deletedRecords] = await Promise.all([
      window.api.listSources(), window.api.listRepositories(), window.api.listDeletedRecords()
    ])
    setRecords((current) => ({ ...current, sourceRecords, repositories, deletedRecords }))
    if (deleted) setUndo({ ...deleted, message })
    setStatus(message)
  }

  async function placesChanged(message: string) {
    const placeDetails = await window.api.listPlaceDetails()
    setRecords((current) => ({ ...current, placeDetails }))
    setStatus(message)
  }

  async function mediaChanged(message: string, deleted?: Pick<DeletedRecord, 'kind' | 'id'>) {
    const [mediaRecords, deletedRecords] = await Promise.all([window.api.listMedia(), window.api.listDeletedRecords()])
    setRecords((current) => ({ ...current, mediaRecords, deletedRecords }))
    if (deleted) setUndo({ ...deleted, message })
    setStatus(message)
  }

  async function tasksChanged(message: string, deleted?: Pick<DeletedRecord, 'kind' | 'id'>) {
    const [tasks, deletedRecords] = await Promise.all([window.api.listTasks(), window.api.listDeletedRecords()])
    setRecords((current) => ({ ...current, tasks, deletedRecords }))
    if (deleted) setUndo({ ...deleted, message })
    setStatus(message)
  }

  async function rememberHint(personId: string, text: string): Promise<boolean> {
    try {
      await window.api.saveTask({ id: '', personId, text })
      await tasksChanged('Als Aufgabe gemerkt')
      return true
    } catch (error) {
      setStatus(`Aufgabe konnte nicht gespeichert werden: ${errorMessage(error)}`)
      return false
    }
  }

  async function participantsChanged(message: string, deleted?: Pick<DeletedRecord, 'kind' | 'id'>) {
    const [participants, deletedRecords] = await Promise.all([window.api.listParticipants(), window.api.listDeletedRecords()])
    setRecords((current) => ({ ...current, participants, deletedRecords }))
    if (deleted) setUndo({ ...deleted, message })
    setStatus(message)
  }

  function rememberChange(event: SyntheticEvent) {
    const target = event.target as Element
    const form = target.closest('.person-form, .relationship-panel, .inline-form, .merge-form')
    if (form && (event.type !== 'click' || target.closest('.link-button'))) changedForm.current = form
  }

  /** Fragt nach, bevor nicht gespeicherte Eingaben verloren gehen. */
  function mayLeave(): boolean {
    if (changedForm.current?.isConnected
      && !window.confirm('Ihre Eingaben sind noch nicht gespeichert. Trotzdem verlassen und verwerfen?')) return false
    changedForm.current = null
    setStatus('Bereit')
    return true
  }

  // Beim Schließen und Neuladen fragt der Browser selbst, in der Desktop-App das Hauptprogramm.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent): void => {
      if (changedForm.current?.isConnected) event.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [])

  function open(next: View) {
    if (!mayLeave()) return
    const left = window.scrollY
    setMenuOpen(false)
    setHistory((entries) => [
      ...entries.slice(1 - maxHistory, -1), { ...entries[entries.length - 1], scroll: left }, { view: next, scroll: 0 }
    ])
  }

  /** Ändert die gezeigte Seite, ohne dass „Zurück“ die vorige Auswahl zeigt. */
  function replaceView(next: View) {
    const kept = window.scrollY
    setHistory((entries) => [...entries.slice(0, -1), { view: next, scroll: kept }])
  }

  function openMenu(page: MenuPage) {
    if (!mayLeave()) return
    setMenuOpen(false)
    setHistory([{ view: { page }, scroll: 0 }])
  }

  /** Verlässt die Seite nach dem Speichern oder auf „Zurück“. */
  function leave() {
    changedForm.current = null
    setHistory((entries) => entries.length > 1 ? entries.slice(0, -1) : [{ view: { page: activeMenu }, scroll: 0 }])
  }

  const goBack = (): void => {
    if (mayLeave()) leave()
  }

  /** Die Zurück-Taste von Android: erst das Menü, dann die Seiten, dann der Stammbaum, zuletzt die App. */
  const pressBack = useRef<() => void>(() => undefined)
  pressBack.current = () => {
    if (menuOpen) setMenuOpen(false)
    else if (history.length > 1) goBack()
    else if (view.page !== 'tree') openMenu('tree')
    else void window.phone?.leave()
  }
  useEffect(() => window.phone?.onBack(() => pressBack.current()), [])

  const openPerson = (personId: string): void => open({ page: 'person', personId })

  function showPeople(filter: Partial<PersonFilter>) {
    if (!mayLeave()) return
    setPeopleList({ ...peopleList, filter: { ...emptyFilter, ...filter }, page: 1, showPerhaps: false })
    open({ page: 'people' })
  }

  function showInTree(personId: string) {
    if (!mayLeave()) return
    setSelectedPersonId(personId)
    setTree({ ...tree, collapsedRootId: null, centerId: undefined })
    setTreeFocus(treeFocus + 1)
    if (view.page !== 'tree') open({ page: 'tree' })
  }

  async function savePerson(person: Person) {
    try {
      const saved = person.id ? await window.api.updatePerson(person) : await window.api.createPerson(person)
      await refresh()
      setStatus(person.id ? 'Person erfolgreich geändert' : 'Person erfolgreich angelegt')
      changedForm.current = null
      if (settings.hidePrivate && person.private) {
        setStatus('Person gespeichert. Sie ist privat und deshalb ausgeblendet.')
        setHistory([{ view: { page: 'people' }, scroll: 0 }])
      } else if (person.id) leave()
      else setHistory((entries) => [...entries.slice(0, -1), { view: { page: 'person', personId: saved.id }, scroll: 0 }])
    } catch (error) {
      setStatus(`Person konnte nicht gespeichert werden: ${errorMessage(error)}`)
    }
  }

  async function deletePerson(person: Person) {
    if (!window.confirm(`${displayName(person)} wirklich aus dem Stammbaum entfernen?`)) return
    try {
      await window.api.deletePerson(person.id)
      setUndo({ kind: 'person', id: person.id, message: 'Person entfernt' })
      setStatus(`${displayName(person)} wurde entfernt`)
      forgetPerson(person.id)
      await refresh()
    } catch (error) {
      setStatus(`Person konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  /** Nimmt eine entfernte Person aus Auswahl, Filter und „Zurück“. */
  function forgetPerson(personId: string) {
    if (selectedPersonId === personId) setSelectedPersonId(null)
    if (tree.collapsedRootId === personId) setTree({ ...tree, collapsedRootId: null })
    if (peopleList.filter.branch?.personId === personId) {
      setPeopleList({ ...peopleList, filter: { ...peopleList.filter, branch: undefined } })
    }
    changedForm.current = null
    setHistory((entries) => {
      const remaining = entries.filter((entry) => !('personId' in entry.view) || entry.view.personId !== personId)
      return remaining.length > 0 ? remaining : [{ view: { page: 'people' }, scroll: 0 }]
    })
  }

  async function deleteRepository({ id, name }: Repository) {
    // Die Zahl nennt auch Quellen ausgeblendeter Personen.
    const count = records.sourceRecords.sources.filter(({ repositoryId }) => repositoryId === id).length
    const consequence = count === 0 ? '' : ` ${count === 1 ? 'Seine Quelle bleibt erhalten, nennt'
      : `Seine ${count} Quellen bleiben erhalten, nennen`} es aber nicht mehr.`
    if (!window.confirm(`Archiv „${name}“ wirklich löschen?${consequence}`)) return
    try {
      await window.api.deleteRepository(id)
      setHistory((entries) => {
        const remaining = entries.filter(({ view }) => view.page !== 'repository' || view.repositoryId !== id)
        return remaining.length > 0 ? remaining : [{ view: { page: 'repositories' }, scroll: 0 }]
      })
      await sourcesChanged('Archiv gelöscht', { kind: 'repository', id })
    } catch (error) {
      setStatus(`Archiv konnte nicht gelöscht werden: ${errorMessage(error)}`)
    }
  }

  async function mergePeople(first: Person, second: Person, choices: MergeChoices) {
    try {
      const { personId, removedId } = await window.api.mergePeople(first.id, second.id, choices)
      await refresh()
      forgetPerson(removedId)
      const isHidden = settings.hidePrivate && (first.private || second.private)
      setHistory((entries) => {
        const remaining = entries.filter(({ view: { page, ...rest } }) =>
          page !== 'merge' && !(page === 'person' && 'personId' in rest && rest.personId === personId))
        const next: View = isHidden ? { page: 'people' } : { page: 'person', personId }
        return [...remaining, { view: next, scroll: 0 }]
      })
      setUndo({ kind: 'person', id: removedId, message: 'Einträge zusammengeführt', done: 'Zusammenführen wurde rückgängig gemacht' })
      setStatus('Beide Einträge wurden zusammengeführt')
    } catch (error) {
      setStatus(`Zusammenführen nicht möglich: ${errorMessage(error)}`)
    }
  }

  async function markPrivate(personIds: string[]): Promise<boolean> {
    try {
      const ids = await window.api.markPrivate(personIds, true)
      if (ids.length > 0) setUndo({ kind: 'private', ids, message: markedMessage(ids.length, false) })
      setStatus(markedMessage(ids.length, settings.hidePrivate))
      if (settings.hidePrivate && selectedPersonId && ids.includes(selectedPersonId)) setSelectedPersonId(null)
      await refresh()
      return true
    } catch (error) {
      setStatus(`Personen konnten nicht gekennzeichnet werden: ${errorMessage(error)}`)
      return false
    }
  }

  async function renamePlaces(changes: PlaceChange[], to: string): Promise<boolean> {
    try {
      const done = await window.api.renamePlaces(changes)
      const message = renamedMessage(changes.length, done.length)
      if (done.length > 0) setUndo({ kind: 'places', changes: done, message: renamedMessage(done.length, done.length) })
      await refresh()
      if (done.length > 0) replaceView({ page: 'place', name: to })
      setStatus(message)
      return done.length > 0
    } catch (error) {
      setStatus(`Schreibweise konnte nicht geändert werden: ${errorMessage(error)}`)
      return false
    }
  }

  async function undoPlaces(last: Extract<Undo, { kind: 'places' }>) {
    // Nur die Seite mit der neuen Schreibweise wechselt; überall sonst bleiben Seite und offene Eingaben.
    const isShown = view.page === 'place' && view.name === last.changes[0].to
    if (isShown && !mayLeave()) return
    try {
      const back = last.changes.map(({ from, to, ...entry }) => ({ ...entry, from: to, to: from }))
      const done = await window.api.renamePlaces(back)
      setUndo((current) => current === last ? null : current)
      await refresh()
      if (isShown && done.length > 0) replaceView({ page: 'place', name: done[0].to.trim() })
      setStatus(done.length === back.length ? 'Schreibweise wurde zurückgenommen' : renamedMessage(back.length, done.length))
    } catch (error) {
      setStatus(`Schreibweise konnte nicht zurückgenommen werden: ${errorMessage(error)}`)
    }
  }

  async function undoLast(last: Undo) {
    if (last.kind === 'places') return undoPlaces(last)
    if (last.kind !== 'private') return restore(last.kind, last.id, last.done ?? 'Löschung wurde rückgängig gemacht')
    try {
      await window.api.markPrivate(last.ids, false)
      setUndo((current) => current === last ? null : current)
      await refresh()
      setStatus('Kennzeichnung wurde zurückgenommen')
    } catch (error) {
      setStatus(`Kennzeichnung konnte nicht zurückgenommen werden: ${errorMessage(error)}`)
    }
  }

  async function restore(kind: DeletedRecord['kind'] | 'person', id: string, message: string) {
    try {
      if (kind === 'person') await window.api.restorePerson(id)
      else await window.api.restoreRecord(kind, id)
      if (undo && 'id' in undo && undo.id === id) setUndo(null)
      await refresh()
      setStatus(message)
    } catch (error) {
      setStatus(`Wiederherstellung fehlgeschlagen: ${errorMessage(error)}`)
    }
  }

  function renderDeleted(of: DeletedList) {
    if (of === 'people') {
      return (
        <DeletedPage key={of} title="Entfernte Personen"
          hint="Beim Wiederherstellen kehren auch die Beziehungen, Belege und Medien der Person zurück. Wird ein Zusammenführen getrennt, bleibt bei der anderen Person, was Sie dort seither geändert haben."
          items={deletedPeople.map((person) => {
            const target = person.mergedInto && [...people, ...deletedPeople].find(({ id }) => id === person.mergedInto)
            return {
              id: person.id, name: listName(person), deletedAt: person.deletedAt,
              detail: [
                formatLifeDates(person), person.birthPlace,
                person.mergedInto && `· zusammengeführt mit ${target ? displayName(target) : 'einer anderen Person'}`
              ].filter(Boolean).join(' '),
              ...(person.mergedInto ? { action: 'Wieder trennen' } : {}),
              onRestore: () => restore('person', person.id, `${displayName(person)} wurde ${
                person.mergedInto ? 'wieder getrennt' : 'wiederhergestellt'}`)
            }
          })} />
      )
    }
    const nameOf = (id: string): string | undefined => {
      const relationship = relationships.find((entry) => entry.id === id)
      const names = [id, relationship?.fromPersonId, relationship?.toPersonId]
        .flatMap((personId) => people.find((person) => person.id === personId) ?? []).map(displayName)
      return names.join(' und ') || undefined
    }
    return (
      <DeletedPage key={of} title={deletedTexts[of].title} hint={deletedTexts[of].hint}
        items={deletedRecords.filter(({ kind }) => deletedTexts[of].includes(kind)).map((record) => ({
          id: record.id, name: `${record.kind === 'citation' ? 'Beleg für ' : ''}${record.title}`,
          deletedAt: record.deletedAt,
          // Bei Beteiligten steht hinter dem Besitzer des Ereignisses noch die beteiligte Person selbst.
          detail: [record.detail, ...record.kind === 'source' ? []
            : (record.kind === 'participant' ? record.owners.slice(0, 1) : record.owners).map(nameOf)].filter(Boolean).join(' · '),
          onRestore: () => restore(record.kind, record.id, `${recordLabels[record.kind]} wiederhergestellt`)
        }))} />
    )
  }

  async function saveRelationship(relationship: Relationship, newPerson?: Person) {
    const others = relationships.filter((entry) => entry.id !== relationship.id
      && entry.type !== relationship.type && samePair(entry, relationship))
    if (others.length > 0 && !window.confirm('Zwischen diesen beiden Personen gibt es schon eine andere Beziehung: '
      + `${others.map(({ type }) => relationshipLabels[type]).join(', ')}. Trotzdem speichern?`)) return
    try {
      if (relationship.id) await window.api.updateRelationship(relationship)
      else await window.api.createRelationship(relationship, newPerson)
      await refresh()
      setStatus(relationship.id ? 'Beziehung erfolgreich geändert' : 'Beziehung erfolgreich gespeichert')
      leave()
    } catch (error) {
      setStatus(`Beziehung konnte nicht gespeichert werden: ${errorMessage(error)}`)
    }
  }

  async function removeRelationship(relationshipId: string) {
    if (!window.confirm('Diese Beziehung wirklich entfernen?')) return
    try {
      await window.api.removeRelationship(relationshipId)
      await refresh()
      setStatus('Beziehung entfernt')
    } catch (error) {
      setStatus(`Beziehung konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  /** Nach einer Wiederherstellung oder in einem anderen Datenordner kann es alle gezeigten Einträge nicht mehr geben. */
  async function databaseReplaced() {
    setSelectedPersonId(null)
    setUndo(null)
    setRelationshipList(initialRelationshipList)
    const restored = await window.api.getSettings()
    setSettings(restored)
    setTree({ ...initialTree, mode: restored.treeMode, steps: firstSteps(restored.treeMode) })
    setPeopleList({ ...initialPeopleList, size: restored.pageSize })
    await refresh()
  }

  async function replaceBySync<T extends { status: SyncStatus }>(action: () => Promise<T>): Promise<T> {
    return sync.locked(async () => {
      const result = await action()
      await databaseReplaced()
      sync.setStatus(result.status)
      return result
    })
  }

  function renderSyncNotice() {
    const { status: state } = sync
    if (!state || state.state === 'off' || view.page === 'conflicts') return null
    return (
      <p className="hint sync-notice">
        {describeState(state)}{' '}
        {state.offer && !sync.question && (
          <button type="button" className="link-button" onClick={() => void sync.run(true)}>Änderungen übernehmen</button>
        )}{' '}
        {state.open > 0 && (
          <button type="button" className="link-button" onClick={() => open({ page: 'conflicts' })}>
            {state.open === 1 ? '1 Angabe prüfen' : `${state.open} Angaben prüfen`}</button>
        )}{' '}
        {['locked', 'diverged', 'replaced', 'outdated', 'error'].includes(state.state) && (!isManager
          ? 'Bitte geben Sie das an die Person weiter, die den Server verwaltet.' : !(view.page === 'settings' && view.section === 'sync') && (
          <button type="button" className="link-button" onClick={() => open({ page: 'settings', section: 'sync' })}>Zum Geräteabgleich</button>
        ))}
      </p>
    )
  }

  function renderRecords(owner: { personId: string } | { relationshipId: string }, details: ReturnType<typeof citableDetails>) {
    const id = 'personId' in owner ? owner.personId : owner.relationshipId
    return (
      <>
        <Citations owner={owner} citations={citationsByOwner.get(id)} sources={sourceRecords.sources}
          details={details} onChanged={sourcesChanged} onError={setStatus} />
        <MediaOfOwner owner={owner} links={mediaByOwner.get(id)} records={mediaRecords}
          initiallyOpen={'personId' in owner} onChanged={mediaChanged} onError={setStatus} />
      </>
    )
  }

  function renderSection(section: SettingsSection) {
    switch (section) {
      case 'sync':
        return (
          <SyncPanel place={inAndroidApp ? 'phone' : place === 'server' ? 'server' : 'desktop'} status={sync.status}
            peopleCount={records.people.length} onRun={() => sync.run(true)} onStatusChange={sync.setStatus} onStatus={setStatus}
            onReplace={replaceBySync}
            onOpenAccess={place === 'server' ? () => open({ page: 'settings', section: 'access' }) : undefined} />
        )
      case 'access': return <DeviceAccessPanel onOpenAccounts={() => open({ page: 'settings', section: 'accounts' })} />
      case 'accounts': return <AccountsPanel onOpenSection={(section) => open({ page: 'settings', section })} />
      case 'guest':
        return (
          <GuestAccessPanel onShowLiving={() => showPeople(perhapsLiving)}
            livingCount={findPeople(records.people, [], { ...emptyFilter, ...perhapsLiving }).found.length} />
        )
      case 'match':
        return (
          <MatchPanel status={matching.status} onStatusChange={matching.setStatus} onOpenMatches={() => open({ page: 'matches' })}
            onShowData={(planned) => open({ page: 'match-data', planned })} />
        )
      case 'ai':
        return place === 'desktop' ? <AiAccessPanel status={ai.status} onStatusChange={ai.setStatus} />
          : <ServerAiPanel isManager={isManager} />
      case 'reader': return <ReadAccessPanel />
      case 'export': return <ExportDefaultsPanel settings={settings} onChange={changeSettings} />
      case 'storage': return <StoragePanel onStatus={setStatus} onDataChanged={databaseReplaced} />
      case 'log': return <LogPanel settings={settings} onChange={changeSettings} onStatus={setStatus} />
    }
  }

  function renderPage() {
    if (loading) return <p>Daten werden geladen …</p>
    // Sonst sähe es so aus, als wäre der Stammbaum leer.
    if (unavailable) {
      return (
        <section className="card">
          <p role="alert">{unavailable}</p>
          <p>Der gespeicherte Stammbaum wurde nicht verändert.</p>
          <button type="button" className="primary" onClick={() => window.location.reload()}>Erneut versuchen</button>
        </section>
      )
    }
    switch (view.page) {
      case 'tree':
        return (
          <TreePage key={treeFocus} people={people} relationships={relationships} selectedPersonId={selectedPersonId}
            state={tree} onState={setTree} onSelect={setSelectedPersonId} onOpen={openPerson}
            onCreate={() => open({ page: 'person-form' })}
            onImport={isManager ? () => openMenu('transfer') : undefined}
            onPrint={inAndroidApp ? undefined : () => open({ page: 'print' })} />
        )
      case 'print':
        return (
          <PrintPage people={people} relationships={relationships} tree={tree} selectedPersonId={selectedPersonId}
            settings={settings} onStatus={setStatus} privateMedia={privateMedia}
            desktop={desktopPrinter} />
        )
      case 'people':
        return (
          <PeoplePage people={people} relationships={relationships} records={filterRecords} state={peopleList} onState={setPeopleList}
            onOpen={openPerson} onCreate={() => open({ page: 'person-form' })}
            deletedCount={deletedPeople.length} onShowDeleted={() => open({ page: 'deleted', of: 'people' })}
            deletedEventCount={deletedRecords.filter(({ kind }) => isEventRecord(kind)).length}
            onShowDeletedEvents={() => open({ page: 'deleted', of: 'events' })}
            onCheck={() => open({ page: 'check' })} onStatistics={() => open({ page: 'statistics' })}
            onPlaces={() => open({ page: 'places' })}
            openTaskCount={tasks.filter((task) => !task.doneAt).length} onTasks={() => open({ page: 'tasks' })}
            savedFilters={settings.savedFilters} onSaveFilters={session?.guest ? undefined : changeSavedFilters} />
        )
      case 'conflicts':
        return (
          <ConflictsPage key={sync.revision} hidePrivate={settings.hidePrivate} onOpenPerson={openPerson}
            onMerge={(personId, otherId) => open({ page: 'merge', personId, otherId })}
            onDecided={refresh} onStatus={setStatus} />
        )
      case 'match-data':
        return <MatchDataPage people={people} planned={view.planned} onOpenPerson={openPerson} />
      case 'matches':
        return <MatchesPage people={people} onOpenPerson={openPerson} onSeen={matching.reload} onStatus={setStatus} />
      case 'deleted':
        return renderDeleted(view.of)
      case 'person': {
        const person = people.find(({ id }) => id === view.personId)
        if (!person) return <p>Diese Person ist nicht mehr vorhanden.</p>
        return (
          <PersonPage key={person.id} person={person} people={people} relationships={relationships} onOpen={openPerson}
            onEdit={() => open({ page: 'person-form', personId: person.id })}
            onDelete={() => deletePerson(person)}
            onMerge={() => open({ page: 'merge', personId: person.id })}
            onShowInTree={() => showInTree(person.id)}
            onShowKinship={() => open({ page: 'kinship', firstId: person.id })}
            tasks={
              <OwnerTasks tasks={tasksOfPerson(tasks, person.id, relationships)} owner={{ personId: person.id }} className="card"
                ownerOf={(task) => partnerOf(task, person.id, people, relationships)} onChanged={tasksChanged} onError={setStatus} />
            }
            onShowBranch={(direction) => showPeople({ branch: { personId: person.id, direction } })}
            onShowList={() => open({ page: 'list', personId: person.id })}
            onAddRelationship={(initial) => open({ page: 'relationship-form', initial })}
            onEditRelationship={(relationshipId) => open({ page: 'relationship-form', relationshipId })}>
            {(details) => renderRecords({ personId: person.id }, details)}
          </PersonPage>
        )
      }
      case 'person-form': {
        const person = people.find(({ id }) => id === view.personId)
        if (view.personId && !person) return <p>Diese Person ist nicht mehr vorhanden.</p>
        return <PersonForm key={view.personId ?? 'new'} person={person} onSave={savePerson} onClose={goBack} />
      }
      case 'check':
        return (
          <CheckPage people={people} relationships={relationships} allRelationships={records.relationships} checked={settings.checkedHints}
            tasks={tasks} onRemember={rememberHint}
            onChecked={changeCheckedHints} onMarkPrivate={markPrivate} onOpen={openPerson} />
        )
      case 'tasks':
        return (
          <TasksPage tasks={tasks} people={people} relationships={relationships}
            deletedCount={deletedRecords.filter(({ kind }) => kind === 'task').length}
            onShowDeleted={() => open({ page: 'deleted', of: 'tasks' })} onOpenPerson={openPerson} onChanged={tasksChanged}
            onError={setStatus} />
        )
      case 'statistics':
        return <StatisticsPage people={people} relationships={relationships} records={sourceRecords} onShowPeople={showPeople} />
      case 'places':
        return <PlacesPage places={places} details={placeDetails} state={placeList} onState={setPlaceList} onOpen={(name) => open({ page: 'place', name })} onOpenPerson={openPerson} />
      case 'place':
        return (
          <PlacePage key={view.name} name={view.name} places={places} details={placeDetails} hiddenCount={hiddenAtPlace}
            syncing={sync.status !== null && sync.status.state !== 'off'}
            onOpen={(name) => open({ page: 'place', name })} onOpenPerson={openPerson} onRename={renamePlaces} onChanged={placesChanged} />
        )
      case 'kinship':
        return (
          <KinshipPage people={people} relationships={relationships} firstId={view.firstId} secondId={view.secondId}
            onSelect={(firstId, secondId) => replaceView({ page: 'kinship', firstId, secondId })} onOpen={openPerson} />
        )
      case 'list':
        return (
          <ListPage people={people} relationships={relationships} records={sourceRecords} participants={participants} personId={view.personId}
            onSelect={(personId) => replaceView({ page: 'list', personId })} settings={settings} canPrint={!inAndroidApp}
            desktop={desktopPrinter} onStatus={setStatus} />
        )
      case 'merge': {
        const [person, other] = [view.personId, view.otherId].map((wanted) => people.find(({ id }) => id === wanted))
        if (!person || (view.otherId && !other)) return <p>Diese Person ist nicht mehr vorhanden.</p>
        return (
          <MergePage person={person} other={other} people={people} relationships={relationships}
            onSelect={(otherId) => open({ page: 'merge', personId: person.id, otherId })}
            onMerge={(choices) => mergePeople(person, other!, choices)} onClose={goBack} />
        )
      }
      case 'relationships':
        return (
          <RelationshipsPage people={people} relationships={relationships} state={relationshipList}
            onState={setRelationshipList} onOpenPerson={openPerson}
            onCreate={() => open({ page: 'relationship-form' })}
            onEdit={(relationshipId) => open({ page: 'relationship-form', relationshipId })}
            onRemove={removeRelationship}
            renderDetails={(relationship) => (
              <>
                <OwnerTasks tasks={tasks.filter((task) => task.relationshipId === relationship.id)}
                  owner={{ relationshipId: relationship.id }} onChanged={tasksChanged} onError={setStatus} />
                {renderRecords({ relationshipId: relationship.id }, citableDetails(relationship))}
              </>
            )} />
        )
      case 'relationship-form': {
        const relationship = relationships.find(({ id }) => id === view.relationshipId)
        if (view.relationshipId && !relationship) return <p>Diese Beziehung ist nicht mehr vorhanden.</p>
        return (
          <RelationshipPanel people={people} relationships={relationships} relationship={relationship} initial={view.initial}
            onSave={saveRelationship} onClose={goBack} />
        )
      }
      case 'sources':
        // Beim Löschen zählen auch die Belege ausgeblendeter Personen.
        return (
          <SourceList sources={sourceRecords.sources} citations={records.sourceRecords.citations}
            deletedCount={deletedRecords.filter(({ kind }) => isSourceRecord(kind)).length}
            onShowDeleted={() => open({ page: 'deleted', of: 'sources' })}
            repositories={repositories} onOpenRepository={(repositoryId) => open({ page: 'repository', repositoryId })}
            onShowRepositories={() => open({ page: 'repositories' })}
            onChanged={sourcesChanged} onError={setStatus} />
        )
      case 'repositories':
        return (
          <RepositoriesPage repositories={repositories} sources={sourceRecords.sources}
            deletedCount={deletedRecords.filter(({ kind }) => kind === 'repository').length}
            onShowDeleted={() => open({ page: 'deleted', of: 'repositories' })}
            onOpen={(repositoryId) => open({ page: 'repository', repositoryId })} onChanged={sourcesChanged} />
        )
      case 'repository': {
        const repository = repositories.find(({ id }) => id === view.repositoryId)
        if (!repository) return <p>Dieses Archiv ist nicht mehr vorhanden.</p>
        return (
          <RepositoryPage key={repository.id} repository={repository} sources={sourceRecords.sources}
            citations={records.sourceRecords.citations} onDelete={() => void deleteRepository(repository)} onChanged={sourcesChanged} />
        )
      }
      case 'media':
        return (
          <MediaList records={mediaRecords} people={people}
            deletedCount={deletedRecords.filter(({ kind }) => kind === 'media').length}
            onShowDeleted={() => open({ page: 'deleted', of: 'media' })} onChanged={mediaChanged} onError={setStatus}
            onOpenPerson={openPerson} />
        )
      case 'backup':
        return (
          <BackupPanel place={place} mediaCount={records.mediaRecords.media.length} waitingPhotos={waitingPhotos}
            onStatus={setStatus} onRestored={databaseReplaced} />
        )
      case 'settings': {
        const { section } = view
        if (!section || !settingsGroups.some(({ sections }) => sections.includes(section))) {
          return (
            <SettingsPage settings={settings} place={place} groups={settingsGroups} sync={sync.status} match={matching.status}
              ai={ai.status} onChange={changeSettings} onOpen={(section) => open({ page: 'settings', section })} />
          )
        }
        return (
          <div className="settings-page">
            <h2 id="settings-section-title">{sectionTitle(section, place)}</h2>
            {renderSection(section)}
          </div>
        )
      }
      case 'help':
        return <HelpPage place={place} canManage={isManager} sections={settingsGroups.flatMap(({ sections }) => sections)}
          onOpenSettings={(section) => open({ page: 'settings', section })} />
      case 'transfer':
        return null
    }
  }

  return (
    <EditingContext value={isEditor}><div className="app" ref={root}>
      <a className="skip-link" href="#main" onClick={(event) => {
        event.preventDefault()
        content.current?.focus()
      }}>Zum Inhalt springen</a>
      <aside className="sidebar">
        <h1><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" />Ancestry Bonsai</h1>
        <button type="button" className={`mobile-menu-button ${!mainTabs.includes(activeMenu) ? 'current' : ''}`}
          aria-expanded={menuOpen} aria-controls="main-navigation"
          onClick={() => setMenuOpen(!menuOpen)}>Menü</button>
        <nav id="main-navigation" className={menuOpen ? 'mobile-open' : ''} aria-label="Hauptnavigation">
          {menu.filter(({ page }) => (isManager || !managerPages.includes(page))
            && (page !== 'settings' || !session?.guest)).map(({ page, label }) => (
            <button key={page} type="button" className={mainTabs.includes(page) ? 'main-tab' : undefined}
              aria-current={activeMenu === page ? 'page' : undefined}
              onClick={() => openMenu(page)}>{label}</button>
          ))}
        </nav>
        {session && <SessionPanel session={session} mayLeave={mayLeave} onStatus={setStatus} />}
      </aside>
      <main ref={content} className={`page-${view.page}`} tabIndex={-1} onChange={rememberChange} onClick={rememberChange}>
        <header>
          {history.length > 1 && <button type="button" onClick={goBack}>← Zurück</button>}
          <PersonSearch people={people} onSelect={view.page === 'tree' ? showInTree : openPerson}
            onShowAll={(query) => showPeople({ query })} />
          <p role="status" className={status === 'Bereit' ? 'idle' : undefined}>{status}</p>
        </header>
        {session?.demo && <DemoHint session={session} mayLeave={mayLeave} onStatus={setStatus} />}
        {renderSyncNotice()}
        {sync.question && (
          <SyncQuestion offer={sync.question} onApply={() => void sync.run(true)} onPostpone={sync.postpone} />
        )}
        {ai.news && view.page !== 'transfer' && (
          <ProposalNotice proposal={ai.news} onOpen={() => openMenu('transfer')} onPostpone={ai.postpone} />
        )}
        {matching.news > 0 && view.page !== 'matches' && (
          <MatchNotice news={matching.news} onOpen={() => open({ page: 'matches' })} onPostpone={matching.postpone} />
        )}
        {backupsOnly && !loading && records.people.length === 0 && view.page !== 'backup' && (
          <p className="hint">
            Der Stammbaum ist leer, es gibt aber automatische Sicherungen.{' '}
            <button type="button" className="link-button" onClick={() => openMenu('backup')}>Sicherungen ansehen</button>
          </p>
        )}
        {undo && (
          <aside className="undo-notice" aria-label="Letzten Schritt rückgängig machen">
            {undo.message}.
            <div className="person-actions">
              <button type="button" onClick={() => undoLast(undo)}>Rückgängig</button>
              <button type="button" onClick={() => setUndo(null)}>Ausblenden</button>
            </div>
          </aside>
        )}
        {hiddenCount > 0 && ['tree', 'print', 'people', 'relationships', 'check', 'tasks', 'statistics', 'places', 'place', 'kinship', 'list'].includes(view.page) && (
          <p className="hint">
            Ausgeblendete private Personen: {hiddenCount}.{' '}
            <button type="button" className="link-button" onClick={() => open({ page: 'settings' })}>Einstellungen</button>
          </p>
        )}
        <PlaceNamesContext value={placeNames}>
          <PlaceSuggestions />
          <ParticipantsContext value={{
            participants, byEvent: participantsByEvent, people, relationships, onOpen: openPerson,
            onChanged: participantsChanged, onError: setStatus
          }}>
            <MediaContext value={{
              records: mediaRecords, people, relationships, onOpenPerson: openPerson, onChanged: mediaChanged, onError: setStatus,
              preview: readPreview
            }}><UploadContext value={canUpload(place, session)}>{renderPage()}</UploadContext></MediaContext>
          </ParticipantsContext>
        </PlaceNamesContext>
        {/* Bleibt bestehen, damit eine begonnene Importprüfung beim Seitenwechsel erhalten bleibt. */}
        {isManager && <div hidden={view.page !== 'transfer'}>
          <ImportPanel place={place} proposals={ai.status?.proposals} onStatus={setStatus} onImported={refresh}
            onProposalsChanged={ai.reload} />
          {!loading && (
            <ExportPanel key={`${settings.exportVersion} ${settings.exportPrivatePeople}`} people={records.people}
              settings={settings} onStatus={setStatus} />
          )}
        </div>}
        {place === 'browser' && (
          <p className="hint">
            {inAndroidApp
              ? 'Die Angaben liegen in dieser App. Wer die App oder ihre Daten löscht, löscht auch den Stammbaum auf diesem Handy.'
              : 'Die Angaben liegen allein in diesem Browser und gehen verloren, wenn dessen Websitedaten gelöscht werden.'}
            {' '}Erstellen Sie deshalb regelmäßig eine Sicherung.
          </p>
        )}
      </main>
    </div></EditingContext>
  )
}
