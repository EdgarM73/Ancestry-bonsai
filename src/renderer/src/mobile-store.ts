import { assertHasName } from '../../shared/person-name'
import { citableDetails, normalizeEvents, normalizeNames, partnerEventLabels, personEventLabels } from '../../shared/details'
import { listDeletedSources, recordOwners } from '../../shared/deleted-records'
import { filterPeople } from '../../shared/person-search'
import { assertRelationshipAllowed, assertRelationshipChange, withNewPerson } from '../../shared/relationship'
import { normalizeCitation, normalizeSource } from '../../shared/source'
import { normalizeSettings, parseSettings } from '../../shared/settings'
import type {
  AppSettings, Citation, DeletedPerson, DeletedRecord, GedcomImportPreview, GedcomImportReport, Person, Relationship, Source, SourceRecords
} from '../../shared/types'
import { deleteStore, putAll, putStore, readStore } from './mobile-db'
import { importGedcom, selectGedcom } from './mobile-import'
import type { StoredSource } from './mobile-import'

const settingsKey = 'ancestry-bonsai-settings'

async function readActive<T>(storeName: string): Promise<T[]> {
  return (await readStore<T & { deletedAt?: string }>(storeName)).filter((entry) => !entry.deletedAt)
}

function personWithPrivateFlag(person: Person): Person {
  return { ...person, private: Boolean(person.private) }
}

export function installMobileStore(): void {
  if (typeof window.api !== 'undefined') return

  Object.assign(window, {
    api: {
      async listPeople(): Promise<Person[]> {
        const people = await readStore<Person & { deletedAt?: string }>('people')
        return people
          .filter((person) => !person.deletedAt)
          .sort((left, right) =>
            `${left.lastName} ${left.firstName}`.localeCompare(`${right.lastName} ${right.firstName}`)
          )
          .map(personWithPrivateFlag)
      },
      async searchPeople(query: string): Promise<Person[]> {
        return filterPeople(await this.listPeople(), query)
      },
      async createPerson(person: Person): Promise<Person> {
        assertHasName(person)
        const stored = {
          ...person,
          id: person.id || crypto.randomUUID(),
          names: normalizeNames(person.names),
          events: normalizeEvents(person.events, personEventLabels),
          private: Boolean(person.private),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
        await putStore('people', stored)
        return personWithPrivateFlag(stored)
      },
      async updatePerson(person: Person): Promise<Person> {
        assertHasName(person)
        const people = await readStore<(Person & { deletedAt?: string; createdAt?: string })>('people')
        const existing = people.find((candidate) => candidate.id === person.id)
        if (!existing || existing.deletedAt) throw new Error('Person wurde nicht gefunden.')
        const stored = {
          ...existing,
          ...person,
          names: normalizeNames(person.names) ?? existing.names,
          events: normalizeEvents(person.events, personEventLabels) ?? existing.events,
          private: Boolean(person.private),
          updatedAt: new Date().toISOString()
        }
        await putStore('people', stored)
        return personWithPrivateFlag(stored)
      },
      async deletePerson(personId: string): Promise<void> {
        const people = await readStore<Person & { deletedAt?: string }>('people')
        const person = people.find((candidate) => candidate.id === personId)
        if (!person) throw new Error('Person wurde nicht gefunden.')
        await putStore('people', { ...person, deletedAt: new Date().toISOString() })
      },
      async restorePerson(personId: string): Promise<void> {
        const people = await readStore<Person & { deletedAt?: string }>('people')
        const person = people.find((candidate) => candidate.id === personId)
        if (!person?.deletedAt) throw new Error('Person kann nicht wiederhergestellt werden.')
        await putStore('people', { ...person, deletedAt: undefined })
      },
      async listDeletedPeople(): Promise<DeletedPerson[]> {
        const people = await readStore<Person & { deletedAt?: string }>('people')
        return people.filter((person): person is DeletedPerson => Boolean(person.deletedAt))
          .sort((left, right) => right.deletedAt.localeCompare(left.deletedAt))
      },
      async getSettings(): Promise<AppSettings> {
        return parseSettings(localStorage.getItem(settingsKey))
      },
      async saveSettings(settings: AppSettings): Promise<void> {
        localStorage.setItem(settingsKey, JSON.stringify(normalizeSettings(settings)))
      },
      async listRelationships(): Promise<Relationship[]> {
        const relationships = await readStore<Relationship & { deletedAt?: string }>('relationships')
        const personIds = new Set((await this.listPeople()).map((person) => person.id))
        return relationships.filter((relationship) => !relationship.deletedAt
          && personIds.has(relationship.fromPersonId) && personIds.has(relationship.toPersonId))
      },
      async listSources(): Promise<SourceRecords> {
        const [sources, allCitations, people, relationships] = await Promise.all([
          readActive<StoredSource>('sources'), readActive<Citation>('citations'), this.listPeople(),
          this.listRelationships()
        ])
        const owners = new Set([...people, ...relationships].map((owner) => owner.id))
        const details = new Set([
          ...people.flatMap((person) => [...person.names ?? [], ...person.events ?? []]),
          ...relationships.flatMap((relationship) => relationship.events ?? [])
        ].map((detail) => detail.id))
        // Wurde der belegte Eintrag entfernt, gilt der Beleg insgesamt.
        const citations = allCitations.filter((citation) =>
          owners.has(citation.personId ?? citation.relationshipId ?? ''))
          .map((citation): Citation => !citation.detailId || details.has(citation.detailId)
            ? citation : { ...citation, fact: 'general', detailId: undefined })
        // Quellen, die nur bei gelöschten Einträgen vorkommen, bleiben verborgen.
        const visible = new Set(citations.map((citation) => citation.sourceId))
        const cited = new Set(allCitations.map((citation) => citation.sourceId))
        return {
          sources: sources.filter((source) => visible.has(source.id) || !cited.has(source.id))
            .sort((left, right) => left.title.localeCompare(right.title))
            .map(({ importKey: _importKey, ...source }): Source => source),
          citations
        }
      },
      async saveSource(input: Source): Promise<Source> {
        const source = normalizeSource(input)
        const existing = (await readActive<StoredSource>('sources')).find((entry) => entry.id === source.id)
        if (source.id && !existing) throw new Error('Quelle wurde nicht gefunden.')
        const stored = { ...source, id: source.id || crypto.randomUUID() }
        await putStore('sources', { ...stored, importKey: existing?.importKey })
        return stored
      },
      async deleteSource(sourceId: string): Promise<void> {
        const source = (await readActive<StoredSource>('sources')).find((entry) => entry.id === sourceId)
        if (!source) throw new Error('Quelle wurde nicht gefunden.')
        const deletedAt = new Date().toISOString()
        const citations = (await readActive<Citation>('citations')).filter((entry) => entry.sourceId === sourceId)
        await putAll({
          sources: [{ ...source, deletedAt }], citations: citations.map((citation) => ({ ...citation, deletedAt }))
        })
      },
      async saveCitation(input: Citation): Promise<Citation> {
        const citation = normalizeCitation(input)
        const { sources, citations } = await this.listSources()
        if (!sources.some((source) => source.id === citation.sourceId)) throw new Error('Quelle wurde nicht gefunden.')
        if (citation.id && !citations.some((entry) => entry.id === citation.id)) {
          throw new Error('Beleg wurde nicht gefunden.')
        }
        const owner: Pick<Person, 'names' | 'events'> | undefined = citation.personId
          ? (await this.listPeople()).find((person) => person.id === citation.personId)
          : (await this.listRelationships()).find((entry) => entry.id === citation.relationshipId)
        if (!owner) throw new Error('Die belegte Person oder Partnerschaft wurde nicht gefunden.')
        if (citation.detailId && !citableDetails(owner).some((detail) =>
          detail.id === citation.detailId && detail.fact === citation.fact)) {
          throw new Error('Das belegte Ereignis oder der belegte Name wurde nicht gefunden.')
        }
        const stored = { ...citation, id: citation.id || crypto.randomUUID() }
        await putStore('citations', stored)
        return stored
      },
      async deleteCitation(citationId: string): Promise<void> {
        const citation = (await readActive<Citation>('citations')).find((entry) => entry.id === citationId)
        if (!citation) throw new Error('Beleg wurde nicht gefunden.')
        await putStore('citations', { ...citation, deletedAt: new Date().toISOString() })
      },
      async listDeletedRecords(): Promise<DeletedRecord[]> {
        const [sources, citations, people, relationships] = await Promise.all([
          readStore<StoredSource>('sources'), readStore<Citation & { deletedAt?: string }>('citations'),
          this.listPeople(), this.listRelationships()
        ])
        return listDeletedSources(sources, citations, recordOwners(people, relationships))
      },
      async restoreRecord(kind: DeletedRecord['kind'], id: string): Promise<void> {
        const [sources, allCitations, relationships] = await Promise.all([
          readStore<StoredSource>('sources'), readStore<Citation & { deletedAt?: string }>('citations'),
          readStore<Relationship>('relationships')
        ])
        // Inzwischen kann aus der Partnerschaft eine andere Beziehung geworden sein, die keine Belege trägt.
        const partners = new Set(relationships.filter(({ type }) => type === 'partner').map((entry) => entry.id))
        const citations = allCitations.filter(({ personId, relationshipId }) =>
          personId || partners.has(relationshipId ?? ''))
        const restored = <T,>(entry: T): T => ({ ...entry, deletedAt: undefined })
        const source = sources.find((entry) => entry.id === id)
        if (kind === 'source' && source?.deletedAt) {
          await putAll({
            sources: [restored(source)],
            citations: citations.filter((entry) => entry.sourceId === id && entry.deletedAt === source.deletedAt)
              .map(restored)
          })
          return
        }
        const citation = citations.find((entry) => entry.id === id)
        if (kind !== 'citation' || !citation?.deletedAt
          || !sources.some((entry) => entry.id === citation.sourceId && !entry.deletedAt)) {
          throw new Error('Der Eintrag kann nicht wiederhergestellt werden.')
        }
        await putStore('citations', restored(citation))
      },
      async createRelationship(input: Relationship, newPerson?: Person): Promise<Relationship> {
        const now = new Date().toISOString()
        if (newPerson) assertHasName(newPerson)
        const person = newPerson && {
          ...newPerson, id: crypto.randomUUID(), private: Boolean(newPerson.private), createdAt: now, updatedAt: now
        }
        const relationship = person ? withNewPerson(input, person.id) : input
        const ids = new Set((await this.listPeople()).map(({ id }) => id))
        if (person) ids.add(person.id)
        assertRelationshipAllowed(await readStore<Relationship>('relationships'), { ...relationship, id: '' })
        if (!ids.has(relationship.fromPersonId) || !ids.has(relationship.toPersonId)) {
          throw new Error('Eine beteiligte Person wurde nicht gefunden.')
        }
        const stored = {
          ...relationship,
          id: relationship.id || crypto.randomUUID(),
          events: relationship.type === 'partner'
            ? normalizeEvents(relationship.events, partnerEventLabels) : undefined
        }
        await putAll({ people: person ? [person] : [], relationships: [stored] })
        return stored
      },
      async updateRelationship(relationship: Relationship): Promise<void> {
        const existing = (await this.listRelationships()).find((entry) => entry.id === relationship.id)
        if (!existing) throw new Error('Beziehung wurde nicht gefunden.')
        const hasRecords = (await readActive<Citation>('citations')).some((entry) => entry.relationshipId === existing.id)
        assertRelationshipChange(await readStore<Relationship>('relationships'), existing, relationship, hasRecords)
        const isPartner = relationship.type === 'partner'
        await putStore('relationships', {
          ...existing,
          type: relationship.type,
          fromPersonId: relationship.fromPersonId,
          toPersonId: relationship.toPersonId,
          status: relationship.status,
          marriage: isPartner ? relationship.marriage : undefined,
          divorce: isPartner ? relationship.divorce : undefined,
          notes: isPartner ? relationship.notes : undefined,
          events: isPartner
            ? normalizeEvents(relationship.events, partnerEventLabels) ?? existing.events : undefined
        })
      },
      async removeRelationship(relationshipId: string): Promise<void> {
        await deleteStore('relationships', relationshipId)
      },
      selectGedcom(): Promise<GedcomImportPreview | null> {
        return selectGedcom(this)
      },
      importGedcom(
        filePath: string, allowPartial: boolean, choices: Record<string, string>
      ): Promise<GedcomImportReport> {
        return importGedcom(this, filePath, allowPartial, choices)
      }
    }
  })
}
