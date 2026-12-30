import type Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { currentSchemaVersion, readSchemaVersion } from './schema'

/** Inhalt eines Sicherungsarchivs (.abk); wie das Archiv entsteht und wo es liegt, entscheidet die jeweilige App. */
export const [databaseEntryName, manifestEntryName] = ['ancestry-bonsai.sqlite', 'manifest.json']

export interface BackupManifest {
  application: string
  formatVersion: number
  databaseVersion: string
  createdAt: string
  sha256: string
  personCount: number
  fileName: string
}

const sha256 = (content: Uint8Array): string => createHash('sha256').update(content).digest('hex')

const countPeople = (database: Database.Database): number => (database.prepare(
  'SELECT COUNT(*) AS count FROM people WHERE deleted_at IS NULL'
).get() as { count: number }).count

/** Beschreibt eine abgeschlossene Kopie der Datenbank; „content“ sind die Bytes derselben Kopie. */
export function describeSnapshot(snapshot: Database.Database, content: Uint8Array): BackupManifest {
  return {
    application: 'Ancestry Bonsai',
    formatVersion: 1,
    databaseVersion: String(readSchemaVersion(snapshot)),
    createdAt: new Date().toISOString(),
    sha256: sha256(content),
    personCount: countPeople(snapshot),
    fileName: databaseEntryName
  }
}

export function assertManifest(input: unknown): asserts input is BackupManifest {
  const manifest = input as BackupManifest
  if (
    manifest.application !== 'Ancestry Bonsai'
    || manifest.formatVersion !== 1
    || !/^[1-9]\d*$/.test(manifest.databaseVersion)
    || Number(manifest.databaseVersion) > currentSchemaVersion
    || manifest.fileName !== databaseEntryName
    || typeof manifest.createdAt !== 'string'
    || !Number.isSafeInteger(manifest.personCount)
    || manifest.personCount < 0
    || typeof manifest.sha256 !== 'string'
  ) {
    throw new Error('Das Sicherungsformat ist mit dieser Anwendungsversion nicht kompatibel.')
  }
}

export function assertChecksum(manifest: BackupManifest, content: Uint8Array): void {
  if (sha256(content) !== manifest.sha256) throw new Error('Die Prüfsumme der Sicherung ist ungültig.')
}

/** Prüft die ausgepackte Datenbank, bevor sie den Bestand ersetzt; liefert die Zahl der Personen. */
export function assertRestorable(staged: Database.Database, manifest: BackupManifest): number {
  if (staged.pragma('integrity_check', { simple: true }) !== 'ok') {
    throw new Error('Die gesicherte Datenbank ist beschädigt.')
  }
  if (readSchemaVersion(staged) > currentSchemaVersion) {
    throw new Error('Die Sicherung stammt aus einer neueren Programmversion.')
  }
  const people = countPeople(staged)
  if (people !== manifest.personCount) {
    throw new Error('Die Personenanzahl entspricht nicht dem Sicherungsmanifest.')
  }
  return people
}
