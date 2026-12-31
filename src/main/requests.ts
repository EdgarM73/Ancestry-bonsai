import type Database from 'better-sqlite3'
import { decodeGedcom, prepareImport, previewImport } from '../shared/gedcom-import'
import type { ExistingRecords } from '../shared/gedcom-import'
import { parseMedia } from '../shared/gedcom-media'
import { parseSources } from '../shared/gedcom-sources'
import type { PlaceChange } from '../shared/places'
import { normalizeSettings, parseSettings } from '../shared/settings'
import type {
  AppSettings, Citation, DeletedRecord, GedcomExportOptions, GedcomImportPreview, GedcomImportReport, Media, MediaLink, NewPortrait,
  Participant, PlaceDetails, Repository, Task,
  MergeChoices, Person, Relationship, Source
} from '../shared/types'
import { deleteCitation, deleteSource, listSourceRecords, saveCitation, saveSource } from './source-db'
import { listDeletedRecords, restoreRecord } from './deleted-records'
import type { EventLog } from './event-log'
import { findKnownPeople } from './gedcom-dedup'
import { assertExportOptions, checkGedcomExport } from './gedcom-export'
import { deleteMedia, linkMedia, listMedia, saveMedia, unlinkMedia } from './media-db'
import { findMergeProblem, mergePeople, undoMerge } from './merge-people'
import { readMetadata, saveMetadata } from './metadata'
import { renamePlaces } from './places-db'
import { deletePortrait, listPortraits, savePortrait } from './portraits-db'
import {
  deleteParticipant, deleteRepository, deleteTask, listParticipants, listPlaceDetails, listRepositories, listTasks,
  saveParticipant, savePlaceDetails, saveRepository, saveTask
} from './research-db'
import {
  addRelationship, createPerson, importGedcomRecords, listDeletedPeople, listPeople, listRelationships, markPrivate,
  removeRelationship, restorePerson, searchPeople, softDeletePerson, updatePerson, updateRelationship
} from './people-db'

export type Requests = Record<string, (...args: any[]) => unknown>

/** Anfragen, die nur die Datenbank brauchen; Desktop-App und Docker-Version beantworten sie gleich. */
export function databaseRequests(
  database: () => Database.Database, onSettings: (settings: AppSettings) => void = () => {}
): Requests {
  return {
    'people:list': () => listPeople(database()),
    'people:search': (query: string) => searchPeople(database(), query),
    'people:create': (person: Person) => createPerson(database(), person),
    'people:update': (person: Person) => updatePerson(database(), person),
    'people:mark-private': (personIds: string[], isPrivate: boolean) => markPrivate(database(), personIds, isPrivate),
    'places:rename': (changes: PlaceChange[]) => renamePlaces(database(), changes),
    'people:delete': (personId: string) => softDeletePerson(database(), personId),
    'people:restore': (personId: string) => {
      if (!undoMerge(database(), personId)) restorePerson(database(), personId)
    },
    'people:merge-problem': (firstId: string, secondId: string) => findMergeProblem(database(), firstId, secondId),
    'people:merge': (firstId: string, secondId: string, choices: MergeChoices) =>
      mergePeople(database(), firstId, secondId, choices),
    'people:list-deleted': () => listDeletedPeople(database()),
    'settings:get': () => parseSettings(readMetadata(database(), 'settings')),
    'settings:save': (input: unknown) => {
      const settings = normalizeSettings(input)
      saveMetadata(database(), 'settings', JSON.stringify(settings))
      onSettings(settings)
    },
    'deleted:list': () => listDeletedRecords(database()),
    'deleted:restore': (kind: DeletedRecord['kind'], id: string) => restoreRecord(database(), kind, id),
    'relationships:list': () => listRelationships(database()),
    'relationships:create': (relationship: Relationship, newPerson?: Person) =>
      addRelationship(database(), relationship, newPerson),
    'relationships:update': (relationship: Relationship) => updateRelationship(database(), relationship),
    'relationships:remove': (relationshipId: string) => removeRelationship(database(), relationshipId),
    'sources:list': () => listSourceRecords(database()),
    'sources:save': (source: Source) => saveSource(database(), source),
    'sources:delete': (sourceId: string) => deleteSource(database(), sourceId),
    'citations:save': (citation: Citation) => saveCitation(database(), citation),
    'citations:delete': (citationId: string) => deleteCitation(database(), citationId),
    'media:list': () => listMedia(database()),
    'media:save': (media: Media) => saveMedia(database(), media),
    'media:delete': (mediaId: string) => deleteMedia(database(), mediaId),
    'media:link': (link: Omit<MediaLink, 'id'>) => linkMedia(database(), link),
    'media:unlink': (linkId: string) => unlinkMedia(database(), linkId),
    'tasks:list': () => listTasks(database()),
    'tasks:save': (task: Task) => saveTask(database(), task),
    'tasks:delete': (taskId: string) => deleteTask(database(), taskId),
    'participants:list': () => listParticipants(database()),
    'participants:save': (participant: Participant) => saveParticipant(database(), participant),
    'participants:delete': (participantId: string) => deleteParticipant(database(), participantId),
    'repositories:list': () => listRepositories(database()),
    'repositories:save': (repository: Repository) => saveRepository(database(), repository),
    'repositories:delete': (repositoryId: string) => deleteRepository(database(), repositoryId),
    'places:list-details': () => listPlaceDetails(database()),
    'places:save-details': (details: PlaceDetails) => savePlaceDetails(database(), details),
    'portraits:list': (personIds: string[]) => listPortraits(database(), personIds),
    'portraits:save': (portrait: NewPortrait) => savePortrait(database(), portrait),
    'portraits:delete': (portraitId: string) => deletePortrait(database(), portraitId),
    'gedcom:check-export': (options: GedcomExportOptions) => {
      assertExportOptions(options)
      return checkGedcomExport(database(), options)
    }
  }
}

/** Eine geprüfte Datei, die auf die Bestätigung des Imports wartet. */
export interface PendingImport {
  filePath: string
  fileName: string
  text: string
  bytes: Buffer
  /** Nur beim Vorschlag einer KI: Kennungen im Text, die vorhandene Personen meinen. */
  linked?: Map<string, string>
}

/** Bei einem Vorschlag sind nur die ausdrücklich genannten Personen vorausgewählt, frühere Importe zählen nicht. */
function findKnown(database: Database.Database, linked: PendingImport['linked']): ExistingRecords['findKnown'] {
  return (people) => {
    if (!linked) return findKnownPeople(database, people)
    const existing = new Set(listPeople(database).map((person) => person.id))
    if ([...linked.values()].some((id) => !existing.has(id))) {
      throw new Error('Der Vorschlag bezieht sich auf eine Person, die es nicht mehr gibt.')
    }
    return new Map([...linked].map(([sourceId, personId]) => [sourceId, { personId, unchanged: true }]))
  }
}

export function checkImport(
  database: Database.Database, filePath: string, fileName: string, bytes: Buffer,
  linked?: PendingImport['linked']
): { preview: GedcomImportPreview; pending: PendingImport } {
  const text = decodeGedcom(bytes)
  const preview = previewImport({ filePath, fileName, fileSize: bytes.length }, text, {
    people: listPeople(database), findKnown: findKnown(database, linked)
  })
  return { preview, pending: { filePath, fileName, text, bytes, linked } }
}

export async function runImport(
  database: Database.Database, log: Pick<EventLog, 'run'>, pending: PendingImport | undefined, filePath: string,
  allowPartial: boolean, choices: Record<string, string>
): Promise<GedcomImportReport> {
  if (!pending || pending.filePath !== filePath) {
    throw new Error('Bitte die GEDCOM-Datei vor dem Import erneut auswählen und prüfen.')
  }
  const { fileName, text, bytes, linked } = pending
  const { people, relationships, mapping, report } = prepareImport(fileName, text, allowPartial, choices, {
    people: listPeople(database),
    relationships: listRelationships(database),
    findKnown: findKnown(database, linked)
  })
  await log.run('gedcom', 'import', () => importGedcomRecords(database, people, relationships, {
    fileName: report.fileName, version: report.version, bytes, mapping,
    sources: parseSources(text, true), media: parseMedia(text)
  }), () => ({ version: report.version, people: people.length, relationships: relationships.length }))
  return report
}
