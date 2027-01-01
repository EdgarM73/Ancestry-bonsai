import type { AnniversaryKind } from './anniversaries'
import type { PersonFilter } from './person-filter'
import type { Fact, FactKind } from './person-match'

/** Wie verlässlich ein Ort ist; ohne Angabe gilt er als genau oder nicht beurteilt. */
export type PlaceAccuracy = 'approximate' | 'uncertain'

/** Das Vorhandensein sagt aus, dass das Ereignis stattfand; Datum und Ort können unbekannt sein. */
export interface LifeEvent {
  date?: string
  place?: string
  placeAccuracy?: PlaceAccuracy
  /** Freie Angabe zum Ereignis, etwa eine Todesart oder ein Hinweis auf die Verlässlichkeit. */
  description?: string
}

/** Weiterer Name einer Person, etwa ein Geburts- oder Ehename. */
export interface PersonName {
  id: string
  firstName: string
  lastName: string
  nickname?: string
  /** Der im Alltag benutzte Vorname. */
  callName?: string
  /** Bekannte Arten stehen in nameTypeLabels; andere Texte sind erlaubt. */
  type?: string
}

/** Ereignis oder Merkmal neben Geburt, Tod, Heirat und Scheidung. */
export interface FurtherEvent {
  id: string
  /** GEDCOM-Kürzel, zum Beispiel BURI oder OCCU. */
  type: string
  /** Inhalt eines Merkmals, etwa die Berufsbezeichnung. */
  value?: string
  date?: string
  place?: string
  placeAccuracy?: PlaceAccuracy
  description?: string
  notes?: string
}

export interface Person {
  id: string
  firstName: string
  lastName: string
  birthDate?: string
  birthPlace?: string
  birthPlaceAccuracy?: PlaceAccuracy
  birthDescription?: string
  death?: LifeEvent
  /** Darf mehrere Zeilen enthalten. */
  notes?: string
  nickname?: string
  /** Der im Alltag benutzte Vorname. */
  callName?: string
  /** Art des Hauptnamens. */
  nameType?: string
  /** Beim Ändern bedeutet undefined „unverändert“, eine leere Liste entfernt alle. */
  names?: PersonName[]
  /** Beim Ändern bedeutet undefined „unverändert“, eine leere Liste entfernt alle. */
  events?: FurtherEvent[]
  sex?: string
  private?: boolean
}

/** Aus dem Stammbaum entfernt, aber wiederherstellbar. */
export interface DeletedPerson extends Person {
  deletedAt: string
  /** Mit dieser Person zusammengeführt; das Wiederherstellen nimmt diesen Schritt zurück. */
  mergedInto?: string
}

/** Angaben, bei denen zwei Einträge derselben Person einander widersprechen können. */
export type MergeField =
  | 'name' | 'nickname' | 'callName' | 'sex' | 'birthDate' | 'birthPlace' | 'birthDescription'
  | 'deathDate' | 'deathPlace' | 'deathDescription'

/** Welche der beiden Personen bei einem Widerspruch recht hat. */
export type MergeChoices = Partial<Record<MergeField, 'first' | 'second'>>

export interface MergeResult {
  personId: string
  removedId: string
}

/** Alles, was sich außer Personen und Beziehungen löschen und zurückholen lässt. */
export interface DeletedRecord {
  kind: 'source' | 'citation' | 'media' | 'event' | 'participant' | 'repository' | 'task'
  id: string
  title: string
  detail?: string
  /** Personen und Partnerschaften, zu denen der Eintrag nach dem Wiederherstellen gehört. */
  owners: string[]
  deletedAt: string
}

export interface AppSettings {
  treeMode: 'all' | 'near' | 'ancestors' | 'descendants' | 'fan'
  pageSize: number
  /** Blendet private Personen in der App aus; am Export ändert das nichts. */
  hidePrivate: boolean
  exportVersion: GedcomExportVersion
  exportPrivatePeople: GedcomExportOptions['privatePeople']
  logLevel: 'all' | 'errors' | 'off'
  /** Auf der Seite „Bestand prüfen“ für richtig befunden; Kennungen aus „people-check“. */
  checkedHints: string[]
  savedFilters: SavedFilter[]
}

/** Der Name ist eindeutig. */
export interface SavedFilter {
  name: string
  filter: PersonFilter
}

/** Nur in der Desktop-Anwendung. */
export interface StorageInfo {
  databasePath: string
  portable: boolean
  /** Ob in den Einstellungen ein eigener Datenordner gewählt wurde. */
  customFolder: boolean
  backupFolder?: string
}

export type SyncStateName =
  /** Nicht eingerichtet. */
  | 'off'
  | 'ready'
  /** Das Kennwort wird gebraucht, weil das Betriebssystem den Schlüssel nicht aufbewahrt. */
  | 'locked'
  | 'unreachable'
  /** Ein anderes Gerät nutzt eine neuere Programmversion. */
  | 'update'
  /** Der geöffnete Bestand ist nicht der zuletzt abgeglichene, etwa nach dem Wiederherstellen einer Sicherung. */
  | 'diverged'
  /** Ein anderes Gerät hat seinen Stand für alle festgelegt. */
  | 'replaced'
  /** Aus der Geräteliste entfernt oder so lange nicht dabei, dass ältere Änderungen schon gelöscht sind. */
  | 'outdated'
  | 'error'

export interface SyncDevice {
  id: string
  name: string
  /** Tag des letzten Abgleichs; fehlt bei älteren Programmversionen. */
  seenAt?: string
}

export interface SyncStatus {
  state: SyncStateName
  folder?: string
  /** Zeitpunkt des letzten vollständigen Durchlaufs. */
  checkedAt?: string
  /** Gelesene Änderungen anderer Geräte, die sich jetzt übernehmen lassen. */
  incoming: number
  /** Dieselben Änderungen für die Rückfrage: von welchen Geräten, wie viele Einträge und woran man sie erkennt. */
  offer?: { devices: string[]; records: number; id: string }
  /** Änderungen, denen noch eine Datei fehlt. */
  waiting: number
  /** Widersprüche und möglicherweise doppelte Personen. */
  open: number
  /** Die anderen Geräte, die noch abgleichen. */
  otherDevices: SyncDevice[]
  /** Bei „off“: Dieser Bestand wurde schon einmal abgeglichen. */
  wasSynced?: boolean
  message?: string
}

/** Ein Gerät, das den Abgleich-Ordner eines Servers über dessen Webadresse benutzen darf. */
export interface DeviceAccess {
  id: string
  name: string
  /** Name des Kontos, das den Zugang angelegt hat. */
  account: string
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
}

export type ReadAccessUse = 'programm' | 'kalender'

export interface ReadAccessInput {
  name: string
  use: ReadAccessUse
  kinds: AnniversaryKind[]
  includePrivate: boolean
  hideAge: boolean
}

/** Zugang eines Programms, das Jahrestage vom Server liest. */
export interface ReadAccess extends ReadAccessInput {
  id: string
  /** Name des Kontos, das den Zugang angelegt hat. */
  account: string
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
  /** Das Konto hat die Rolle „Verwalten“ nicht mehr. */
  dormant?: boolean
  /** So viele Jahrestage der nächsten zwölf Monate fehlen, weil sie private Personen betreffen. */
  hidden?: number
}

/** Der Lesezugang mit gemeinsamem Passwort auf dem Server. */
/** Verbindung eines KI-Programms mit einem Konto auf dem Server. */
export interface AiConnection {
  id: string
  program: string
  /** Wem sie gehört; nur für „Verwalten“. */
  account?: string
  own: boolean
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
  /** Wartet auf eine neue Anmeldung des Kontos. */
  dormant?: boolean
}

export interface ServerAiStatus {
  enabled: boolean
  url: string
  connections: AiConnection[]
}

export interface GuestAccessStatus {
  enabled: boolean
  /** Adresse zum Weitergeben. */
  url: string
  /** Seit wann das jetzige Passwort gilt. */
  changedAt?: string
}

export interface SyncSelection {
  folder: string
  /** Ob in diesem Ordner bereits ein Abgleich liegt. */
  exists: boolean
}

export interface SyncSetupResult {
  status: SyncStatus
  people: number
  /** Einträge, die beim Einrichten bereinigt wurden. */
  adjusted: number
  backupPath?: string
}

export interface ConflictLine {
  label: string
  text: string
}

export interface ConflictChoice {
  /** Der unveränderte Wert, mit dem sich diese Fassung wählen lässt. */
  value: Array<string | number | null>
  device: string
  changedAt?: string
  lines: ConflictLine[]
}

export interface OpenConflict {
  kind: 'value' | 'deleted' | 'cycle' | 'partner'
  table: string
  id: string
  /** Fehlt bei „deleted“ und „cycle“. */
  group?: string
  title: string
  people: Array<{ id: string; name: string }>
  /** Nur bei „deleted“: Name der Person, mit der diese auf einem Gerät zusammengeführt wurde. */
  mergedInto?: string
  private: boolean
  /** Bei „value“ zuerst die vorläufig geltende Fassung; bei „partner“ nur die geltende. */
  choices: ConflictChoice[]
  /** Texte lassen sich auch untereinander übernehmen. */
  isText: boolean
}

export interface PossibleDuplicate {
  key: string
  private: boolean
  people: Array<{ id: string; name: string; detail: string }>
}

export interface OpenConflicts {
  conflicts: OpenConflict[]
  duplicates: PossibleDuplicate[]
}

export type ConflictDecision =
  | { kind: 'value'; table: string; id: string; group: string; value: Array<string | number | null> }
  | { kind: 'deletion'; table: string; id: string; keep: boolean }
  | { kind: 'not-duplicate'; key: string }

export interface DataFolderChange {
  databasePath: string
  people: number
  /** Kopie des bisherigen Bestands; fehlt, wenn ein vorhandener Stammbaum geöffnet wurde. */
  keptPath?: string
}

export interface GedcomImportSummary {
  version: string
  people: number
  families: number
  sources: number
  media: number
  /** Notizen, die in der Datei mit nichts verknüpft sind; die App kann sie nicht anzeigen. */
  looseNotes: number
  unsupportedTags: string[]
}

export interface GedcomImportPreview {
  filePath: string
  fileName: string
  fileSize: number
  summary: GedcomImportSummary
  referenceIssues: GedcomReferenceIssue[]
  duplicateCandidates: GedcomDuplicateCandidate[]
  /** Nur beim Vorschlag einer KI: alles, was übernommen würde. */
  proposal?: AiProposalDetails
}

/** Der Inhalt eines Vorschlags zum Nachlesen vor der Übernahme. */
export interface AiProposalDetails {
  title: string
  source: string
  people: Array<{ id: string; name: string; lines: string[] }>
  relationships: string[]
}

export interface AiProposalSummary {
  id: string
  title: string
  receivedAt: string
  people: number
  relationships: number
}

/** Der Zugang für KI-Programme; nur in der Desktop-Anwendung. */
export interface AiAccessStatus {
  enabled: boolean
  /** Fehlt, solange der Zugang nicht läuft. */
  url?: string
  problem?: string
  /** KI-Programme dürfen den Stammbaum ohne Importprüfung ändern. */
  canWrite?: boolean
  /** Zahl der Änderungen durch KI-Programme seit dem Start; fehlt, solange es keine gab. */
  changes?: number
  proposals: AiProposalSummary[]
}

/** Der Schlüssel ist nur direkt nach dem Anlegen bekannt. */
export interface AiAccessChange {
  status: AiAccessStatus
  key?: string
}

/** Der Personenabgleich mit fremden Stammbäumen; nur in der Desktop-Anwendung. */
export interface MatchStatus {
  /** „locked“: Die Einladungen sind nicht mehr lesbar. „broken“: Die Datei mit den Angaben ist unbrauchbar. */
  state: 'off' | 'locked' | 'broken' | 'ready'
  keyHost?: string
  exchangeHost?: string
  /** Fehlt, solange nichts hochgeladen ist. */
  uploadedAt?: string
  uploadedPeople?: number
  /** Hochgeladene Personen, die inzwischen privat oder gelöscht sind oder als vielleicht lebend gelten. */
  withdrawn?: number
  /** Das letzte Hochladen kam vielleicht nicht an. */
  unsent?: boolean
  /** Nur während des Hochladens; „sending“, sobald alle Kennzeichen da sind. */
  progress?: { done: number; total: number; sending: boolean }
  problem?: string
  matches: number
  /** Noch nicht angesehene Treffer und Kontaktangaben. */
  news: number
}

export interface MatchPreview {
  people: number
  participants: number
  /** Merkmale, für die noch ein Kennzeichen fehlt; jedes zählt zum Kontingent. */
  missing: number
  free: number
}

/** Was der Austauschserver bekommt oder bekommen hat. */
export interface MatchData {
  /** „unconfirmed“: gesendet, aber ohne Bestätigung. „planned“: ginge beim nächsten Hochladen hinaus. */
  kind: 'sent' | 'unconfirmed' | 'planned'
  sentAt?: string
  bytes: number
  /** Wie viele der Kennzeichen einer Person aus ihren Angaben stammen. */
  people: Array<{ personId: string; meaningful: number }>
}

export interface MatchDataEntry {
  /** Fehlt, solange die Person nie vorbereitet wurde; die Zufallskennung entsteht erst beim Hochladen. */
  id?: string
  /** Aus Angaben der Person; ohne „token“ ist das Kennzeichen noch nicht berechnet. */
  tokens: Array<{ token?: string; facts: Fact[] }>
  /** Zufallswerte zum Auffüllen, soweit sie schon feststehen. */
  padding: string[]
}

export interface MatchHint {
  id: string
  personId: string
  level: 'possible' | 'likely'
  facts: FactKind[]
  foundAt: string
}

/** Ein anderer Stammbaum; wer dahintersteht, zeigen erst die Kontaktangaben. */
export interface MatchPartner {
  code: string
  number: number
  allowed: boolean
  contact?: string
  matches: MatchHint[]
}

export interface GedcomDuplicateCandidate {
  sourceId: string
  sourceName: string
  candidates: Person[]
  /** Aus einem früheren Import derselben Quelle bekannte Person; dient als Vorauswahl. */
  suggestedPersonId?: string
}

export interface GedcomReferenceIssue {
  recordId: string
  tag: string
  targetId: string
  lineNumber: number
}

export interface GedcomImportReport extends GedcomImportSummary {
  fileName: string
  importedPeople: number
  replacedPeople: number
  skippedFamilies: number
  referenceIssues: number
  linkedPeople: number
  skippedRelationships: number
}

export type GedcomExportVersion = '7.0' | '5.5.1'

/** Bestimmt Fenstertitel und Dateiname des PDFs. */
export type PrintKind = 'tree' | 'list'

export interface GedcomExportOptions {
  version: GedcomExportVersion
  privatePeople: 'exclude' | 'replace' | 'include'
  /** Fehlt beim Export des ganzen Stammbaums. */
  branch?: { personId: string; direction: 'ancestors' | 'descendants' }
}

/** Angaben, die sich nicht in die neue Datei übertragen lassen. */
export interface ExportLoss {
  label: string
  /** Fundstelle in GEDCOM-Kürzeln, zum Beispiel INDI.BIRT.ASSO. */
  path: string
  count: number
}

export interface GedcomExportCheck {
  people: number
  families: number
  protectedPeople: number
  losses: ExportLoss[]
}

export interface GedcomExportReport extends GedcomExportCheck {
  filePath: string
}

export interface BackupReport {
  fileName: string
  people: number
  createdAt: string
  sha256: string
  /** Fehlt bei Sicherungen ohne Bilder; „missing“ nennt die Titel der Medien, deren Datei nicht zu finden war. */
  pictures?: {
    saved: number
    missing: string[]
    problem?: string
    /** Medien, deren Datei außerhalb des Medienordners liegt und auf Wunsch nicht dabei ist. */
    leftOut?: number
  }
}

export interface RestoreReport {
  people: number
  createdAt: string
  /** Fehlt, wenn keine Bilder zur Sicherung gehören; „skipped“ heißt: der Benutzer hat darauf verzichtet. */
  pictures?: { restored: number; missing: number } | 'skipped' | 'failed'
}

export interface Relationship {
  id: string
  type: 'parent_child' | 'partner' | 'adoptive_parent_child' | 'foster_parent_child'
  fromPersonId: string
  toPersonId: string
  status: 'active' | 'ended' | 'unknown'
  /** Nur bei Partnerschaften. */
  marriage?: LifeEvent
  /** Nur bei Partnerschaften. */
  divorce?: LifeEvent
  /** Nur bei Partnerschaften; darf mehrere Zeilen enthalten. */
  notes?: string
  /** Nur bei Partnerschaften; undefined bedeutet beim Ändern „unverändert“. */
  events?: FurtherEvent[]
}

export interface Source {
  id: string
  title: string
  author?: string
  publication?: string
  abbreviation?: string
  text?: string
  notes?: string
  repositoryId?: string
  /** Signatur, unter der das Archiv die Quelle führt. */
  callNumber?: string
}

/** Rolle eines Beteiligten; „other“ trägt ihren Wortlaut selbst. */
export type ParticipantRole = 'godparent' | 'best_man' | 'witness' | 'clergy' | 'informant' | 'neighbor' | 'other'

/** „event“ meint ein weiteres Ereignis, das „detailId“ nennt. */
export type EventFact = 'birth' | 'death' | 'marriage' | 'divorce' | 'event'

/** Pate, Zeuge oder andere beteiligte Person an einem Ereignis, mit eigenem Eintrag oder nur mit Namen. */
export interface Participant {
  id: string
  personId?: string
  relationshipId?: string
  fact: EventFact
  detailId?: string
  participantId?: string
  name?: string
  role: ParticipantRole
  /** Bei „other“ die Rolle selbst, sonst ein abweichender Wortlaut. */
  roleText?: string
  notes?: string
}

/** Ein Archiv oder eine Bibliothek. */
export interface Repository {
  id: string
  name: string
  address?: string
  url?: string
  notes?: string
}

export interface FormerPlaceName {
  name: string
  period?: string
}

/** Angaben zu einem Ort; sie gelten für alle Ereignisse mit genau diesem Ortstext. */
export interface PlaceDetails {
  name: string
  otherNames?: FormerPlaceName[]
  parent?: string
  latitude?: number
  longitude?: number
  notes?: string
}

export interface Task {
  id: string
  personId?: string
  relationshipId?: string
  text: string
  description?: string
  /** Fehlt, solange die Aufgabe offen ist. */
  doneAt?: string
  createdAt: string
}

/** Ausschnitt eines Bilds in Anteilen von Breite und Höhe, von 0 bis 1. */
export interface MediaRegion {
  x: number
  y: number
  width: number
  height: number
}

/** Angabe, die ein Beleg stützt; "general" gilt für die Person oder Partnerschaft insgesamt. */
export type CitedFact = 'general' | 'name' | 'birth' | 'death' | 'marriage' | 'divorce' | 'event'

/** Verbindet eine Quelle mit genau einer Person oder einer Partnerschaft. */
export interface Citation {
  id: string
  sourceId: string
  personId?: string
  relationshipId?: string
  fact: CitedFact
  /** Der belegte weitere Name oder das belegte weitere Ereignis. */
  detailId?: string
  page?: string
  date?: string
  text?: string
  /** GEDCOM-Stufe von 0 (unzuverlässig) bis 3 (unmittelbarer Beleg). */
  quality?: number
  notes?: string
}

export interface SourceRecords {
  sources: Source[]
  citations: Citation[]
}

/** Verweis auf eine Bild- oder andere Datei; die Datei selbst bleibt an ihrem Ort. */
export interface Media {
  id: string
  title: string
  /** Pfad oder Dateiname, wie er in der GEDCOM-Datei stand oder ausgewählt wurde. */
  file: string
  /** MIME-Typ, soweit bekannt. */
  format?: string
  notes?: string
}

/**
 * Ordnet ein Medium genau einer Person, einer Partnerschaft oder einer Quelle zu. An einem Ereignis oder Beleg steht
 * zusätzlich, an welchem; die Person oder Partnerschaft bleibt dabei genannt.
 */
export interface MediaLink {
  id: string
  mediaId: string
  personId?: string
  relationshipId?: string
  sourceId?: string
  fact?: EventFact
  detailId?: string
  citationId?: string
  region?: MediaRegion
}

/** Zum Zuordnen; „region: null“ entfernt den Ausschnitt einer vorhandenen Zuordnung. */
export type LinkInput = Omit<MediaLink, 'id' | 'region'> & { region?: MediaRegion | null }

/** Kleines quadratisches Bild einer Person aus einem Medium; der Ausschnitt in Anteilen, „size“ von der kürzeren Seite. */
export interface Portrait {
  id: string
  personId: string
  mediaId: string
  x: number
  y: number
  size: number
  /** JPEG als Data-URL. */
  url: string
}

export type NewPortrait = Omit<Portrait, 'id'>

/** Was es seit Schema 12 zusätzlich zu Personen, Quellen und Medien gibt. */
export interface ResearchRecords {
  participants: Participant[]
  repositories: Repository[]
  places: PlaceDetails[]
  tasks: Task[]
  /** Nur zum Zählen, deshalb ohne Bild. */
  portraits: Array<Pick<Portrait, 'personId'>>
}

export interface MediaRecords {
  media: Media[]
  links: MediaLink[]
  /** Hier sucht die App Dateien, die unter ihrem eigenen Pfad nicht zu finden sind. */
  folder?: string
}

export type MediaPreview = { url: string } | { problem: string }

/** Neue Fotos, die der Server noch nicht hat. */
export interface WaitingPhotos {
  waiting: number
  /** Warum das letzte Senden scheiterte. */
  waitingReason?: string
}

/** Bilder, die auf dem Handy auch ohne Server zu sehen sind. */
export interface OfflinePictures extends WaitingPhotos {
  stored: number
  bytes: number
  /** Kennungen der Medien ohne gespeichertes Bild. */
  missing: string[]
}

export interface StoredPicture {
  /** Warum es dieses Bild nicht gibt. */
  problem?: string
}
