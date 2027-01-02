import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { citableDetails, partnerEventLabels, personEventLabels } from '../../shared/details'
import { emptyFilter, type PersonFilter } from '../../shared/person-filter'
import { checkPeople } from '../../shared/people-check'
import { withParents } from '../../shared/place-details'
import { listPlaces } from '../../shared/places'
import { defaultSettings } from '../../shared/settings'
import type { Citation, Task, Media, MediaLink, MediaRecords, MatchPartner, MatchStatus, OpenConflict, Participant, Person, PlaceDetails, ReadAccess, ReadAccessInput, Relationship, Repository, ServerAiStatus, Source, SyncStatus } from '../../shared/types'
import { AccountList, AccountsPanel, describeAccount, devicesQuestion, signOutQuestion } from './AccountsPanel'
import { AiAccessPanel, ProposalContent, ProposalList, ProposalNotice, setupEntry } from './AiAccess'
import { App } from './App'
import { BackupPanel, BackupResult, describeRestored } from './BackupPanel'
import { CheckPage } from './CheckPage'
import { ConflictList } from './ConflictsPage'
import { DeletedPage } from './DeletedPage'
import { ExportPanel } from './ExportPanel'
import { HelpPage } from './HelpPage'
import { ImportPanel } from './ImportPanel'
import { KinshipPage } from './KinshipPage'
import { ListPage } from './ListPage'
import { MatchNotice, MatchPanel, describeDuration } from './MatchPanel'
import { DemoHint } from './DemoHint'
import { MatchDataSummary, MatchEntryView } from './MatchDataPage'
import { PartnerCard } from './MatchesPage'
import { MediaForm, MediaList, MediaOfOwner } from './Media'
import { MediaContext } from './media-context'
import { MediaViewer } from './MediaViewer'
import { initialPeopleList, PeoplePage } from './PeoplePage'
import { SavedFilters } from './SavedFilters'
import { MergeHits, MergePage } from './MergePage'
import { PersonForm } from './PersonForm'
import { PlaceNamesContext, PlaceSuggestions } from './PlaceInput'
import { hiddenEntries, renamedMessage, renameQuestion } from './place-texts'
import { initialPlaceList, PlacePage, PlacesPage } from './PlacesPage'
import { groupByEvent, ParticipantForm, ParticipantsContext } from './Participants'
import { PersonPage } from './PersonPage'
import { PersonSearch } from './PersonSearch'
import { SearchHits } from './SearchHits'
import type { Selection } from './selection'
import { PrintPage } from './PrintPage'
import { RepositoriesPage, RepositoryPage, repositoryLabel } from './Repositories'
import { RelationshipPanel } from './RelationshipPanel'
import { initialRelationshipList, RelationshipsPage } from './RelationshipsPage'
import { GuestAccessPanel } from './GuestAccessPanel'
import { ServerAiView } from './ServerAiPanel'
import { newReader, ReadAccessPanel, ReadAccessView } from './ReadAccessPanel'
import type { Place } from './runtime'
import { canEdit, canManage, canUpload, EditingContext, UploadContext } from './permissions'
import { SectionRows, SettingsPage } from './SettingsPage'
import { ExportDefaultsPanel, LogPanel, StoragePanel } from './SettingsPanels'
import { sectionGroups, type SectionContext, type SectionGroup, type SectionSources, type SettingsSection } from './settings-sections'
import { Citations, SourceList } from './Sources'
import { DeviceAccessPanel } from './DeviceAccessPanel'
import { SyncPanel, SyncQuestion } from './SyncPanel'
import { StatisticsPage } from './StatisticsPage'
import { initialTree, TreePage } from './TreePage'
import { matchTasks, OwnerTasks, partnerOf, TasksPage } from './Tasks'

/** Bricht aus Text, Attributen und Skripten aus, falls etwas davon ungeschützt in die Seite gelangt. */
const attack = `"'><img src=x onerror=alert(1)><script>alert(2)</script>`
const event = { date: attack, place: attack, placeAccuracy: 'uncertain' as const, description: attack }
const further = (types: Record<string, string>) => Object.keys(types).map((type) =>
  ({ id: `${attack}${type}`, type, value: attack, ...event, notes: attack }))

const person = (id: string, more: Partial<Person> = {}): Person => ({
  id, firstName: attack, lastName: attack, birthDate: `1900 ${attack}`, birthPlace: attack, birthPlaceAccuracy: 'approximate',
  birthDescription: attack, death: event, notes: attack, nickname: attack, callName: attack, nameType: attack, sex: attack,
  names: [{ id: 'n', firstName: attack, lastName: attack, nickname: attack, callName: attack, type: attack }],
  events: further(personEventLabels), ...more
})
const people = [person('a'), person('b', { sex: 'F' }), person('c', { sex: 'M', private: true }), person(attack, { death: undefined })]
const partner: Relationship = {
  id: 'p', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'ended', marriage: event, divorce: event, notes: attack,
  events: further(partnerEventLabels)
}
const relationships: Relationship[] = [
  partner,
  { id: 'k1', type: 'parent_child', fromPersonId: 'a', toPersonId: 'c', status: 'active' },
  { id: 'k2', type: 'adoptive_parent_child', fromPersonId: 'b', toPersonId: 'c', status: 'unknown' },
  { id: attack, type: 'foster_parent_child', fromPersonId: 'c', toPersonId: attack, status: 'unknown' }
]
const sources: Source[] = [
  { id: 's', title: attack, author: attack, publication: attack, abbreviation: attack, text: attack, notes: attack,
    repositoryId: 'r', callNumber: attack }
]
const repositories: Repository[] = [{ id: 'r', name: attack, address: attack, url: attack, notes: attack }]
const sourceList = (shown = sources, archives = repositories, deletedCount = 0): ReactNode => (
  <SourceList sources={shown} citations={citations} repositories={archives} onOpenRepository={none} onShowRepositories={none}
    deletedCount={deletedCount} onShowDeleted={none} onChanged={later} onError={none} />
)
const repositoriesPage = (deletedCount = 0, archives = repositories): ReactNode => (
  <RepositoriesPage repositories={archives} sources={sources} deletedCount={deletedCount} onOpen={none} onShowDeleted={none} onChanged={later} />
)
const repositoryPage = (repository = repositories[0], shown = sources): ReactNode => (
  <RepositoryPage repository={repository} sources={shown} citations={citations} onDelete={none} onChanged={later} />
)
const citations: Citation[] = [
  { id: 'z', sourceId: 's', personId: 'a', fact: 'birth', page: attack, date: attack, text: attack, quality: 3, notes: attack }
]
const media: Media[] = [{ id: 'm', title: attack, file: attack, format: attack, notes: attack }]
const mediaRecords: MediaRecords = {
  media, links: [{ id: 'l', mediaId: 'm', personId: 'a' }, { id: 'l2', mediaId: 'm', relationshipId: 'p' }], folder: attack
}
const none = (): void => {}
const later = async (): Promise<void> => {}
const searchHits = (hits: Person[], similar: Person[], query = attack) => (
  <SearchHits query={query} hits={hits} similar={similar} describe={({ birthPlace }) => birthPlace ?? ''} onSelect={none}
    more={(count) => <p>{count} weitere</p>} />
)
const named = (firstName: string, lastName: string, more: Partial<Person> = {}): Person => (
  { id: firstName + lastName, firstName, lastName, birthDate: '', birthPlace: '', private: false, ...more } as Person)
const checkPage = (people: Person[], checked: string[] = [], relationships: Relationship[] = [], selection?: Selection) => (
  <CheckPage people={people} relationships={relationships} allRelationships={relationships} checked={checked} onChecked={later}
    onMarkPrivate={async () => true} onOpen={none} initialSelection={selection} tasks={[]} onRemember={async () => true} />
)
const backupPanel = (place: Place, mediaCount: number, waitingPhotos?: number) => (
  <BackupPanel place={place} mediaCount={mediaCount} waitingPhotos={waitingPhotos} onStatus={none} onRestored={later} />
)
const backupReport = { fileName: 'x.abk', people: 2, createdAt: '2026-12-30T10:00:00.000Z', sha256: 'a' }

const personPage = (shown: Person, more: Partial<ComponentProps<typeof PersonPage>> = {}): ReactNode => (
  <PersonPage person={shown} people={people} relationships={relationships} onOpen={none} onEdit={none} onDelete={none}
    onShowInTree={none} onShowKinship={none} onShowBranch={none} onShowList={none}
    onAddRelationship={none} onEditRelationship={none} {...more}>
    {(details) => (
      <>
        <Citations owner={{ personId: 'a' }} citations={citations} sources={sources} details={details}
          onChanged={later} onError={none} />
        <MediaOfOwner owner={{ personId: 'a' }} links={mediaRecords.links} records={mediaRecords} initiallyOpen
          onChanged={later} onError={none} />
      </>
    )}
  </PersonPage>
)
const peoplePage = (state = initialPeopleList): ReactNode => (
  <PeoplePage people={people} relationships={relationships} state={state} onState={none} onOpen={none}
    onCreate={none} deletedCount={1} onShowDeleted={none} onStatistics={none} onPlaces={none} />
)
const attackDetails: PlaceDetails[] = [
  { name: attack, parent: `${attack}!`, otherNames: [{ name: attack, period: attack }], latitude: 1, longitude: 2, notes: attack },
  { name: `${attack}!`, parent: attack }
]
const placesPage = (people: Person[], state = initialPlaceList, details: PlaceDetails[] = []): ReactNode => (
  <PlacesPage places={withParents(listPlaces(people, relationships), details)} details={details} state={state} onState={none} onOpen={none} onOpenPerson={none} />
)
const placePage = (people: Person[], name: string, more: Partial<ComponentProps<typeof PlacePage>> = {}): ReactNode => (
  <PlacePage name={name} places={withParents(listPlaces(people, relationships), more.details ?? [])} details={[]} hiddenCount={0}
    syncing={false} onOpen={none} onOpenPerson={none} onRename={async () => true} onChanged={later} {...more} />
)
const treePage = (state = initialTree, selected: string | null = 'a'): ReactNode => (
  <TreePage people={people} relationships={relationships} selectedPersonId={selected} state={state} onState={none}
    onSelect={none} onOpen={none} onCreate={none} onImport={none} />
)

const desktopPrinter = { print: async () => true, savePdf: async () => null }
const printPage = (more: Partial<ComponentProps<typeof PrintPage>> = {}): ReactNode => (
  <PrintPage people={people} relationships={relationships} tree={initialTree} selectedPersonId="a" settings={defaultSettings} privateMedia={new Set()}
    onStatus={none} {...more} />
)

const syncStatus: SyncStatus = {
  state: 'ready', folder: attack, checkedAt: '2026-12-24T10:00:00.000Z', incoming: 1, waiting: 1, open: 1,
  otherDevices: [{ id: attack, name: attack, seenAt: '2026-12-25' }], message: attack
}
const syncPanel = (status: Partial<SyncStatus>, place: 'desktop' | 'server' | 'phone' = 'desktop'): ReactNode => (
  <SyncPanel place={place} status={{ ...syncStatus, ...status }} peopleCount={3} onRun={later} onStatusChange={none} onStatus={none}
    onReplace={(action) => action()} />
)
const conflicts: OpenConflict[] = (['value', 'deleted', 'cycle', 'partner'] as const).map((kind) => ({
  kind, table: 'people', id: attack, group: 'notes', title: attack, people: [{ id: 'a', name: attack }], private: kind === 'cycle',
  isText: kind === 'value', ...(kind === 'deleted' ? { mergedInto: attack } : {}), choices: ['x', 'y'].map((part) => ({
    value: [attack + part], device: attack, changedAt: '2026-12-24T10:00:00.000Z', lines: [{ label: 'Notizen', text: attack + part }]
  }))
}))
const conflictList = (hidePrivate: boolean): ReactNode => (
  <ConflictList conflicts={conflicts} hidePrivate={hidePrivate} busy={false} onDecide={none} onOpenPerson={none}
    onMerge={none} duplicates={[{ key: attack, private: false, people: [1, 2].map((id) => ({ id: `${id}`, name: attack, detail: attack })) }]} />
)

const mergePage = (other?: Person): ReactNode => (
  <MergePage person={people[0]} other={other} people={people} relationships={relationships} onSelect={none}
    onMerge={later} onClose={none} />
)

const kinshipPage = (firstId?: string, secondId?: string, more: Partial<ComponentProps<typeof KinshipPage>> = {}): ReactNode => (
  <KinshipPage people={people} relationships={relationships} firstId={firstId} secondId={secondId} onSelect={none}
    onOpen={none} {...more} />
)

const listPage = (more: Partial<ComponentProps<typeof ListPage>> = {}): ReactNode => (
  <ListPage people={people} relationships={relationships} records={{ sources, citations }} participants={[]} personId="c" onSelect={none}
    settings={{ ...defaultSettings, exportPrivatePeople: 'include' }} canPrint desktop={desktopPrinter} onStatus={none} {...more} />
)
const everything = { events: true, notes: true, citations: true }

const serverAi = (isManager: boolean, status: Partial<ServerAiStatus> = {}) => (
  <ServerAiView isManager={isManager} busy={false} onEnable={none} onDisable={none} onRemove={none} onCopy={none}
    status={{ enabled: true, url: 'https://familie.example.org/mcp', connections: [], ...status }} />
)
const readers = (more: Partial<ComponentProps<typeof ReadAccessView>> = {}): ReactNode => (
  <ReadAccessView entries={[]} form={newReader} created={null} busy={false} onForm={none} onCreate={none} onCopy={none} onDone={none}
    onRemove={none} {...more} />
)
const reader: ReadAccess = {
  ...newReader, id: 'r', name: 'Anzeige', account: 'Frodo', createdAt: '2026-12-29T10:00:00.000Z'
}
const connection = { id: 'k', program: attack, own: true, createdAt: '2026-12-29T10:00:00.000Z' }
const proposal = { id: 'k', title: attack, receivedAt: '2026-12-26T10:00:00.000Z', people: 1, relationships: 1 }

const matchPanel = (status: Partial<MatchStatus> | null): ReactNode => (
  <MatchPanel status={status && { state: 'ready', matches: 0, news: 0, ...status }} onStatusChange={none} onOpenMatches={none}
    onShowData={none} />
)
const partnerCard = (more: Partial<MatchPartner>): ReactNode => (
  <PartnerCard busy={false} people={people} onOpenPerson={none} onContact={none} partner={{
    code: attack, number: 1, allowed: false, ...more,
    matches: [{ id: attack, personId: 'a', level: 'likely', facts: ['birthDay'], foundAt: attack }]
  }} />
)

const helpPage = (place: 'desktop' | 'server' | 'browser', sections: SettingsSection[] = [], canManage = true): ReactNode => (
  <HelpPage place={place} canManage={canManage} sections={sections} onOpenSettings={none} />
)
const serverContext: SectionContext = { place: 'server', phone: false, isManager: true, hasAccount: true, demo: false }
const settingsPage = (groups: SectionGroup[]): ReactNode => (
  <SettingsPage settings={defaultSettings} place={groups.some(({ sections }) => sections.includes('storage')) ? 'desktop' : 'server'}
    groups={groups} sync={null} match={null} ai={null} onChange={none} onOpen={none} />
)

const pages: Array<[string, ReactNode]> = [
  ['Stammbaum drucken', printPage({ settings: { ...defaultSettings, exportPrivatePeople: 'include' }, desktop: desktopPrinter,
    tree: { ...initialTree, mode: 'near', steps: 2 } })],
  ['Stammbaum', treePage()],
  ['Stammbaum mit Vorfahren', treePage({ ...initialTree, mode: 'ancestors' }, 'c')],
  ['Stammbaum mit ausgeblendetem Zweig', treePage({ ...initialTree, collapsedRootId: 'a' })],
  ['Fächer', treePage({ ...initialTree, mode: 'fan', steps: 3 }, 'c')],
  ['Fächer drucken', printPage({ settings: { ...defaultSettings, exportPrivatePeople: 'include' }, tree: { ...initialTree, mode: 'fan', steps: 3 }, selectedPersonId: 'c' })],
  ['Personenliste', peoplePage()],
  ['Personenliste mit Filtern', peoplePage({
    ...initialPeopleList, showFilters: true,
    filter: { ...emptyFilter, lastName: attack, birthPlace: attack, branch: { personId: 'a', direction: 'descendants' } }
  })],
  ['Gespeicherte Filter', <SavedFilters saved={[{ name: attack, filter: { ...emptyFilter, query: attack } }]} filter={{ ...emptyFilter, query: attack }}
    limited onChoose={none} onSave={async () => true} />],
  ['Person', personPage(people[0])],
  ['Person mit Eltern', personPage(people[2])],
  ['Zweite Person auswählen', mergePage()],
  ['Personen vergleichen', mergePage(person('b', { firstName: `${attack}2`, birthDate: `1901 ${attack}` }))],
  ['Verwandtschaft', kinshipPage('a', 'c')],
  ['Ahnenliste', listPage({ initial: everything })],
  ['Nachkommenliste', listPage({ personId: 'a', initial: { ...everything, form: 'descendants' } })],
  ['Familienblatt', listPage({ personId: 'a', initial: { ...everything, form: 'family' } })],
  ['Personenformular', <PersonForm person={people[0]} onSave={later} onClose={none} />],
  ['Beziehungen', (
    <RelationshipsPage people={people} relationships={relationships} state={initialRelationshipList} onState={none}
      onOpenPerson={none} onCreate={none} onEdit={none} onRemove={none} renderDetails={(relationship) => (
        <Citations owner={{ relationshipId: relationship.id }} citations={citations} sources={sources}
          details={citableDetails(relationship)} onChanged={later} onError={none} />
      )} />
  )],
  ['Beziehungsformular', <RelationshipPanel people={people} relationships={relationships} relationship={partner} onSave={none} onClose={none} />],
  ['Neue Beziehung', (
    <RelationshipPanel people={people} relationships={relationships} initial={{ type: 'parent_child', fromPersonId: 'a' }} onSave={none} onClose={none} />
  )],
  ['Quellen', sourceList(sources, repositories, 1)],
  ['Archive', repositoriesPage(1)],
  ['Archiv', repositoryPage()],
  ['Medien', (
    <MediaList records={mediaRecords} people={people} deletedCount={1} onShowDeleted={none} onChanged={later}
      onError={none} onOpenPerson={none} />
  )],
  ['Angaben prüfen', conflictList(false)],
  ...(['ready', 'unreachable', 'update', 'error', 'locked', 'diverged', 'replaced', 'outdated'] as const).map((state): [string, ReactNode] =>
    [`Geräteabgleich, ${state}`, syncPanel({ state })]),
  ['Rückfrage zum Übernehmen', (
    <SyncQuestion offer={{ devices: [attack], records: 3, id: 'a:1' }} onApply={none} onPostpone={none} />
  )],
  ['KI-Zugang des Servers', serverAi(true, { url: attack, connections: [{ ...connection, id: attack, account: attack, dormant: true }] })],
  ['Lesezugänge für Programme', readers({
    entries: [{ ...reader, name: attack, account: attack }], created: { id: 'r1', name: attack, use: 'programm', url: attack, key: attack }
  })],
  ['Personenabgleich mit Fehler', matchPanel({ keyHost: attack, exchangeHost: attack, problem: attack })],
  ['Treffer aus dem Personenabgleich', partnerCard({ allowed: true, contact: attack })],
  ['Hinweis auf einen KI-Vorschlag', <ProposalNotice proposal={proposal} onOpen={none} onPostpone={none} />],
  ['KI-Vorschläge', <ProposalList proposals={[proposal]} disabled={false} onCheck={none} onDiscard={none} />],
  ['Inhalt eines KI-Vorschlags', (
    <ProposalContent proposal={{
      title: attack, source: attack, people: [{ id: attack, name: attack, lines: [attack] }], relationships: [attack]
    }} />
  )],
  ['Statistik', <StatisticsPage people={people} relationships={relationships} records={{ sources, citations }} onShowPeople={none} />],
  ['Orte', placesPage(people, initialPlaceList, attackDetails)],
  ['Ort', placePage(people, attack, { details: attackDetails })],
  ['Schreibweise ändern', placePage(people, attack, { details: attackDetails, initialForm: 'rename' })],
  ['Angaben zum Ort', placePage(people, attack, { details: attackDetails, initialForm: 'details' })],
  ['Vorschläge für Orte', <PlaceNamesContext value={[attack]}><PlaceSuggestions /></PlaceNamesContext>],
  ['Gelöschte Einträge', (
    <DeletedPage title="Gelöscht" hint="Hinweis" items={[
      { id: attack, name: attack, detail: attack, deletedAt: '2026-12-23T10:00:00.000Z', onRestore: none }
    ]} />
  )]
]

describe('Seiten mit Schadcode in allen Angaben', () => {
  it.each(pages)('%s zeigt ihn nur als Text', (_name, page) => {
    const html = renderToStaticMarkup(page)
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toMatch(/<img|<script|<iframe/i)
    // Ohne den maskierten Text darf kein Attribut für Ereignisse und keine Skriptadresse übrig bleiben.
    const markup = html.replaceAll(renderToStaticMarkup(<>{attack}</>), '')
    expect(markup).not.toMatch(/<[^>]*\son\w+=|javascript:/i)
  })
})

describe('Übrige Seiten', () => {
  it.each<[string, ReactNode]>([
    ['Person', <PersonForm person={people[0]} onSave={later} onClose={none} />],
    ['Beziehung', <RelationshipPanel people={people} relationships={relationships} onSave={none} onClose={none} />]
  ])('bietet Speichern und Abbrechen oben und unten: %s', (_, page) => {
    const html = renderToStaticMarkup(page)
    expect(html.match(/>Speichern</g)).toHaveLength(2)
    expect(html.match(/>Abbrechen</g)).toHaveLength(2)
    expect(html.indexOf('>Speichern<')).toBeLessThan(html.indexOf('form-grid'))
  })

  it('listet Auffälliges nach Gruppen und nimmt Geprüftes heraus', () => {
    const wrong = [
      named('Anna', 'Falsch', { birthDate: '31.02.1850', death: {} }), named('Berta', 'Alt', { birthDate: '1700', death: { date: '1900' } }),
      named('Carl', 'Jung', { birthDate: String(new Date().getFullYear() - 40) })
    ]
    const html = renderToStaticMarkup(checkPage(wrong))
    expect(html).toContain('Bestand prüfen (3)')
    const titles = ['Unmögliche Angaben (1)', 'Unwahrscheinliche Angaben (1)', 'Vielleicht noch lebend und nicht privat (1)', 'Lücken (3)']
    const places = titles.map((title) => html.indexOf(title))
    expect(places.every((place) => place >= 0)).toBe(true)
    expect([...places].sort((left, right) => left - right)).toEqual(places)
    expect(html.match(/<details[^>]*>/g)!.map((tag) => tag.includes('open'))).toEqual([true, true, true, false])
    expect(html).toContain('aria-label="Anna Falsch: Ist in Ordnung"')
    expect(html).toContain('Geburt: Den 31.02.1850 gibt es nicht.')
    expect(html).toContain('Kennzeichnen Sie lebende Personen als privat, bevor Sie den Stammbaum freigeben.')
    expect(html).not.toContain('ausgeblendet')

    const first = checkPeople(wrong, [], new Date().getFullYear()).find(({ group }) => group === 'impossible')!
    const checked = renderToStaticMarkup(checkPage(wrong, [first.key, 'gibt-es-nicht-mehr']))
    expect(checked).toContain('Bestand prüfen (2)')
    expect(checked).toContain('1 Hinweis ausgeblendet.')
    expect(checked).toContain('>Wieder zeigen<')
    expect(checked).not.toContain('Unmögliche Angaben')
  })

  it('nennt niemanden ohne Beziehung, dessen Verwandte ausgeblendet sind', () => {
    const fine = named('Anna', 'Gut', { birthDate: '1800', death: {} })
    const hidden: Relationship = { id: 'k', type: 'parent_child', fromPersonId: fine.id, toPersonId: 'privat', status: 'active' }
    expect(renderToStaticMarkup(
      <CheckPage people={[fine]} relationships={[]} allRelationships={[hidden]} checked={[]} onChecked={later} tasks={[]} onRemember={async () => true}
        onMarkPrivate={async () => true} onOpen={none} />
    )).not.toContain('Lücken')
  })

  it('sagt, wenn nichts auffällt', () => {
    const fine = named('Anna', 'Gut', { birthDate: '1800', death: {} })
    const html = renderToStaticMarkup(checkPage([fine]))
    expect(html).toContain('Bestand prüfen (0)')
    expect(html).toContain('Keine Auffälligkeiten gefunden.')
    expect(html).toContain('Lücken (1)')
    expect(html).not.toContain('Kennzeichnen Sie')
  })

  describe('beim Kennzeichnen mehrerer', () => {
    const lively = Array.from({ length: 30 }, (_, index) => named(`Kind${String(index).padStart(2, '0')}`, 'Lebend', { birthDate: '1990' }))
    const unclear = named('Ohne', 'Jahr')
    const wrong = named('Anna', 'Falsch', { birthDate: '31.02.1850', death: {} })
    const everyone = [...lively, unclear, wrong]
    const card = (html: string, title: string): string =>
      html.split('<details').find((part) => part.includes(`<summary>${title} (`)) ?? ''
    const living = 'Vielleicht noch lebend und nicht privat'
    const select = (ids: string[], checked: string[] = []): string =>
      renderToStaticMarkup(checkPage(everyone, checked, [], { group: 'living', ids: new Set(ids) }))

    it('bietet es nur bei vielleicht Lebenden an', () => {
      const html = renderToStaticMarkup(checkPage(everyone))
      expect(html).not.toContain('type="checkbox"')
      const offer = '>Mehrere als privat kennzeichnen<'
      expect(card(html, living)).toContain(offer)
      expect(card(html, 'Unklar, ob noch lebend')).toContain(offer)
      expect(html.split(offer)).toHaveLength(3)
    })

    it('zeigt „Unklar“ zugeklappt vor den Lücken und zählt es nicht mit', () => {
      const html = renderToStaticMarkup(checkPage([unclear]))
      expect(html).toContain('Bestand prüfen (0)')
      expect(html).toContain('Keine Auffälligkeiten gefunden.')
      expect(html.indexOf('Unklar, ob noch lebend (1)')).toBeGreaterThan(0)
      expect(html.indexOf('Unklar, ob noch lebend (1)')).toBeLessThan(html.indexOf('Lücken ('))
      expect(html).not.toMatch(/<details[^>]* open/)
      expect(html).toContain('Darunter sind oft Vorfahren, die sichtbar bleiben können.')
    })

    it('zeigt Kästchen statt „Ist in Ordnung“, nur in dieser Gruppe', () => {
      const html = select([lively[0].id, lively[29].id, 'gibt-es-nicht-mehr'])
      const own = card(html, living)
      expect(own.match(/type="checkbox"/g)).toHaveLength(25)
      expect(own.match(/checked=""/g)).toHaveLength(1)
      expect(own).toContain('aria-label="Kind00 Lebend auswählen"')
      expect(own).not.toContain('Ist in Ordnung')
      for (const text of ['Alle 30 auswählen', 'Auswahl aufheben', 'Abbrechen', '2 ausgewählt', 'Als privat kennzeichnen …']) {
        expect(own).toContain(text)
      }
      expect(own).not.toContain('Mehrere als privat kennzeichnen')
      expect(html.replace(own, '')).not.toContain('type="checkbox"')
      expect(html.replace(own, '')).toContain('Ist in Ordnung')
      expect(own).not.toMatch(/disabled=""[^>]*>Als privat/)
    })

    it('sperrt das Kennzeichnen ohne Auswahl und zählt Ausgeblendete nicht mit', () => {
      const own = card(select(['gibt-es-nicht-mehr']), living)
      expect(own).toContain('0 ausgewählt')
      // „status“ sagt den ganzen Text an, nicht nur die geänderte Zahl.
      expect(own).toContain('<span role="status">0 ausgewählt</span>')
      expect(own).toMatch(/disabled=""[^>]*>Als privat kennzeichnen/)
      const accepted = checkPeople(everyone, [], new Date().getFullYear()).find(({ group }) => group === 'living')!
      const fewer = card(select([accepted.personId], [accepted.key]), living)
      expect(fewer).toContain('Alle 29 auswählen')
      expect(fewer).toContain('0 ausgewählt')
    })
  })

  it('bietet die Prüfung nur zum Bearbeiten und nur mit Personen an', () => {
    const list = (shown: Person[], onCheck?: () => void) => (
      <PeoplePage people={shown} relationships={[]} state={initialPeopleList} onState={none} onOpen={none} onCreate={none}
        deletedCount={0} onShowDeleted={none} onStatistics={none} onPlaces={none} onCheck={onCheck} />
    )
    expect(renderToStaticMarkup(list(people, none))).toContain('>Bestand prüfen<')
    expect(renderToStaticMarkup(list([], none))).not.toContain('Bestand prüfen')
    expect(renderToStaticMarkup(list(people))).not.toContain('Bestand prüfen')
    expect(renderToStaticMarkup(<EditingContext value={false}>{list(people, none)}</EditingContext>)).not.toContain('Bestand prüfen')
  })

  it('trennt die Sätze über die Sicherung', () => {
    expect(renderToStaticMarkup(backupPanel('desktop', 0))).toContain('Prüfsumme. Ist der Geräteabgleich')
  })

  it('erklärt den Bilderordner in der Hilfe nur dort, wo es ihn gibt', () => {
    expect(renderToStaticMarkup(helpPage('desktop'))).toContain('Ancestry Bonsai Bilder')
    for (const place of ['server', 'browser'] as const) {
      const html = renderToStaticMarkup(helpPage(place))
      expect(html).not.toContain('Ancestry Bonsai Bilder')
      expect(html).toContain('Bilddateien sind darin nicht enthalten')
    }
  })

  it('zeigt ähnliche Schreibweisen unter den genauen Treffern', () => {
    const numbered = (name: string, count: number): Person[] =>
      Array.from({ length: count }, (_, index) => named(`Nr${index + 1}`, name))
    const html = (hits: Person[], similar: Person[]) => renderToStaticMarkup(searchHits(hits, similar, 'Maier'))
    const both = html(numbered('Maier', 2), numbered('Meyer', 9))
    expect(both.lastIndexOf('Maier')).toBeLessThan(both.indexOf('Ähnlich geschrieben'))
    expect(both.indexOf('Ähnlich geschrieben')).toBeLessThan(both.indexOf('Meyer'))
    // Zusammen höchstens acht, davon mindestens drei ähnliche.
    const count = (text: string, name: string): number => text.split(` ${name}</strong>`).length - 1
    expect([count(both, 'Maier'), count(both, 'Meyer')]).toEqual([2, 6])
    const many = html(numbered('Maier', 20), numbered('Meyer', 9))
    expect([count(many, 'Maier'), count(many, 'Meyer')]).toEqual([5, 3])
    expect(many).toContain('15 weitere')
    expect(count(html(numbered('Maier', 20), []), 'Maier')).toBe(8)
    expect(html([], numbered('Meyer', 1))).toContain('Keine genauen Treffer für „Maier“.')
    expect(html([], [])).toContain('Keine Treffer für „Maier“.')
    expect(html([], [])).not.toContain('Ähnlich')
  })

  it('zeigt ähnliche Schreibweisen in der Personenliste, auch mit weiteren Filtern', () => {
    const list = (filter: Partial<typeof emptyFilter>) => renderToStaticMarkup(
      <PeoplePage people={[named('Anna', 'Maier', { sex: 'F' }), named('Berta', 'Meyer', { sex: 'F' }), named('Carl', 'Mayr', { sex: 'M' })]}
        relationships={[]} state={{ ...initialPeopleList, filter: { ...emptyFilter, ...filter } }} onState={none} onOpen={none}
        onCreate={none} deletedCount={0} onShowDeleted={none} onStatistics={none} onPlaces={none} />)
    const found = list({ query: 'Maier' })
    expect(found).toContain('Personen (1 von 3)')
    expect(found).toMatch(/Maier, Anna.*Ähnlich geschrieben.*Meyer, Berta/s)
    expect(found).toContain('Mayr, Carl')
    const women = list({ query: 'Maier', sex: 'F' })
    expect(women).toContain('Meyer, Berta')
    expect(women).not.toContain('Mayr, Carl')
    const nobody = list({ query: 'Maihr' })
    expect(nobody).toContain('Keine Person passt genau zu Suche und Filtern.')
    expect(nobody).toContain('Maier, Anna')
    expect(list({ query: 'Xyz' })).toContain('Keine Person passt zu Suche und Filtern.')
    expect(list({})).not.toContain('Ähnlich geschrieben')
  })

  it('zeigt ähnliche Schreibweisen beim Zusammenführen', () => {
    const hits = (query: string, found: Person[], similar: Person[]) =>
      renderToStaticMarkup(<MergeHits query={query} found={found} similar={similar} onSelect={none} />)
    expect(hits('Maier', [], [named('Berta', 'Meyer')])).toMatch(/Kein Eintrag passt genau\..*Ähnlich geschrieben.*Mit Berta Meyer vergleichen/s)
    expect(hits('Maier', [], [])).toContain('Nichts passt zur Suche.')
    expect(hits('', [named('Berta', 'Meyer')], [])).not.toContain('Ähnlich')
  })

  it('bietet Bilder nur in der Desktop-App zum Mitsichern an, wenn es welche gibt', () => {
    const [desktop, empty, server, phone] = [
      backupPanel('desktop', 3), backupPanel('desktop', 0), backupPanel('server', 3), backupPanel('browser', 3, 2)
    ].map((page) => renderToStaticMarkup(page))
    expect(desktop).toMatch(/<input type="checkbox" checked=""\/> Bilder und Dokumente mitsichern/)
    for (const html of [empty, server, phone]) expect(html).not.toContain('mitsichern')
    expect(desktop).not.toContain('Bilddateien sind nicht enthalten')
    for (const html of [server, phone]) expect(html).toContain('Bilddateien sind nicht enthalten')
    expect(phone).toContain('2 neue Fotos hat Ihr Server noch nicht. Sie stehen in keiner Sicherung.')
    expect(renderToStaticMarkup(backupPanel('browser', 3, 1))).toContain('1 neues Foto hat Ihr Server noch nicht. Es steht in keiner Sicherung.')
    expect(renderToStaticMarkup(backupPanel('browser', 3, 0))).not.toContain('Ihr Server noch nicht')
  })

  it('nennt nach der Sicherung, wie viele Bilder dabei sind und welche fehlen', () => {
    const result = (pictures?: ComponentProps<typeof BackupResult>['report']['pictures']) =>
      renderToStaticMarkup(<BackupResult report={{ ...backupReport, pictures }} />)
    expect(result()).not.toContain('Bilder')
    expect(result({ saved: 3, missing: [] })).toContain('3 Bilder und Dokumente gesichert.')
    expect(result({ saved: 1, missing: [] })).toContain('1 Bild oder Dokument gesichert.')
    const many = result({ saved: 0, missing: Array.from({ length: 25 }, (_, index) => `Bild ${index + 1}.`) })
    expect(many).toContain('25 nicht gefunden:')
    expect(many).toContain('Bild 20.')
    expect(many).not.toContain('Bild 21.')
    expect(many).toContain('und 5 weitere')
    expect(result({ saved: 1, missing: [], problem: 'Kein Platz' })).toMatch(/field-error[^>]*>Kein Platz/)
  })

  it('sagt nach dem Wiederherstellen, was aus den Bildern wurde', () => {
    const text = (pictures?: Parameters<typeof describeRestored>[0]['pictures']) =>
      describeRestored({ people: 5, createdAt: '', pictures })
    const start = 'Sicherung wiederhergestellt: 5 Personen'
    expect(text()).toBe(start)
    expect(text({ restored: 3, missing: 0 })).toBe(`${start}, 3 Bilder zurückgeholt`)
    expect(text({ restored: 0, missing: 1 })).toBe(`${start}, 1 Bild fehlt`)
    expect(text({ restored: 1, missing: 2 })).toBe(`${start}, 1 Bild zurückgeholt, 2 Bilder fehlen`)
    expect(text({ restored: 0, missing: 0 })).toBe(start)
    expect(text('skipped')).toBe(`${start}, ohne Bilder`)
    expect(text('failed')).toBe(`${start}, aber die Bilder konnten nicht zurückgeholt werden`)
  })

  it('zeigt am Datum ein Beispiel und bei unmöglichen Angaben stattdessen einen Hinweis', () => {
    const form = (birthDate?: string, death?: string) => renderToStaticMarkup(
      <PersonForm person={person('a', { birthDate, death: { date: death }, events: [] })} onSave={later} onClose={none} />)
    expect(form().match(/Zum Beispiel 12\.3\.1900/g)).toHaveLength(2)
    expect(form('31.02.1950')).toContain('Den 31.02.1950 gibt es nicht.')
    expect(form('1950', '1900')).toContain('Der Tod läge vor der Geburt.')
  })

  it('bietet beim Hinzufügen Suche und neue Person an und beim Bearbeiten keine andere Auswahl', () => {
    const add = renderToStaticMarkup(<RelationshipPanel people={people} relationships={relationships}
      initial={{ type: 'parent_child', fromPersonId: 'a' }} onSave={none} onClose={none} />)
    expect(add).toContain('aria-label="Kind suchen"')
    expect(add).toContain('>Neue Person<')
    expect(add).toContain('aria-label="Elternteil ändern"')
    const edit = renderToStaticMarkup(<RelationshipPanel people={people} relationships={relationships}
      relationship={relationships[1]} onSave={none} onClose={none} />)
    expect(edit).not.toMatch(/ suchen"| ändern"|>Neue Person</)
  })

  it.each<[string, ReactNode, string]>([
    ['Leerer Stammbaum', (
      <TreePage people={[]} relationships={[]} selectedPersonId={null} state={initialTree} onState={none} onSelect={none}
        onOpen={none} onCreate={none} onImport={none} />
    ), 'Noch kein Stammbaum vorhanden'],
    ['Leerer Stammbaum ohne Recht zum Import', (
      <TreePage people={[]} relationships={[]} selectedPersonId={null} state={initialTree} onState={none} onSelect={none}
        onOpen={none} onCreate={none} />
    ), 'Legen Sie eine Person an.'],
    ['Neue Person', <PersonForm onSave={later} onClose={none} />, 'Speichern'],
    ['Suche', <PersonSearch people={people} onSelect={none} onShowAll={none} />, 'search'],
    ['Bestand prüfen', checkPage([
      person('a', { birthDate: `31.02.1850 ${attack}` }), person('b', { sex: 'F', birthDate: '1700' })
    ], [], [{ id: 'k', type: 'parent_child', fromPersonId: 'b', toPersonId: 'a', status: 'active' }]), 'Unmögliche Angaben'],
    ['Bestand prüfen mit Auswahl', checkPage([person('a', { birthDate: '1990', death: undefined, events: [] })], [], [], { group: 'living', ids: new Set(['a']) }),
      '1 ausgewählt'],
    ['Suchtreffer', searchHits([people[0]], [people[1]]), 'Ähnlich geschrieben'],
    ['Treffer beim Zusammenführen', <MergeHits query={attack} found={[people[0]]} similar={[people[1]]} onSelect={none} />, 'Ähnlich geschrieben'],
    ['Sicherung', backupPanel('desktop', 3), 'Bilder und Dokumente mitsichern'],
    ['Ergebnis der Sicherung', (
      <BackupResult report={{ ...backupReport, pictures: { saved: 1, missing: [attack], problem: attack } }} />
    ), '1 nicht gefunden'],
    ['Import', <ImportPanel place="desktop" onStatus={none} onImported={later} />, 'GEDCOM-Datei importieren'],
    ['Export', (
      <ExportPanel people={people} settings={{ ...defaultSettings, exportPrivatePeople: 'include' }} onStatus={none} />
    ), 'als privat gekennzeichnete Personen werden mit allen Angaben exportiert'],
    ['Einstellungen', (
      settingsPage(sectionGroups({ place: 'desktop', phone: false, isManager: true, hasAccount: false, demo: false }))
    ), 'KI-Zugang (MCP)'],
    ['Vorgaben für den Export', <ExportDefaultsPanel settings={defaultSettings} onChange={none} />, 'GEDCOM-Version'],
    ['Speicherorte', <StoragePanel onStatus={none} onDataChanged={later} />, 'Datenordner öffnen'],
    ['Protokoll', <LogPanel settings={defaultSettings} onChange={none} onStatus={none} />, 'Protokoll leeren'],
    ['Geräteabgleich beim Start', (
      <SyncPanel place="desktop" status={null} peopleCount={0} onRun={later} onStatusChange={none} onStatus={none}
        onReplace={(action) => action()} />
    ), 'wird geprüft'],
    ['Geräteabgleich vor dem Einrichten', syncPanel({ state: 'off', wasSynced: true }), 'aus einem früheren Abgleich'],
    ['Geräteabgleich mit einem Server', syncPanel({ state: 'off' }), 'Mit Server verbinden'],
    ['Geräteabgleich mit widerrufenem Zugang', syncPanel({ state: 'unreachable', folder: 'https://baum.example/abgleich/' }),
      'Verbindung erneuern'],
    ['Geräteabgleich auf dem Server', syncPanel({ state: 'off' }, 'server'), 'übernimmt der Server von selbst'],
    ['Geräteabgleich in der Android-App', syncPanel({ state: 'off' }, 'phone'), 'verlassen das Handy verschlüsselt'],
    ['KI-Zugang mit direktem Ändern', <AiAccessPanel status={{ enabled: true, canWrite: true, proposals: [] }} onStatusChange={none} />, 'checked=""'],
    ['KI-Zugang, ausgeschaltet', <AiAccessPanel status={{ enabled: false, proposals: [] }} onStatusChange={none} />, 'Einschalten'],
    ['KI-Zugang, eingeschaltet', (
      <AiAccessPanel status={{ enabled: true, url: 'http://127.0.0.1:47821/mcp', proposals: [] }} onStatusChange={none} />
    ), 'Neuen Schlüssel anlegen'],
    ['KI-Zugang mit belegter Adresse', (
      <AiAccessPanel status={{ enabled: true, problem: 'Adresse belegt', proposals: [] }} onStatusChange={none} />
    ), 'Adresse belegt'],
    ['Personenabgleich beim Start', matchPanel(null), 'wird geprüft'],
    ['Personenabgleich vor der Teilnahme', matchPanel({ state: 'off' }), 'durch Ausprobieren ermitteln'],
    ['Personenabgleich ohne lesbare Einladungen', matchPanel({ state: 'locked' }), 'Nur auf diesem Computer löschen'],
    ['Personenabgleich vor dem Hochladen', matchPanel({}), 'Hochladen vorbereiten'],
    ['Personenabgleich beim Rechnen', matchPanel({ progress: { done: 256, total: 1000, sending: false } }), '256 von 1.000'],
    ['Personenabgleich beim Senden', matchPanel({ progress: { done: 9, total: 9, sending: true } }), 'werden gesendet'],
    ['Personenabgleich mit inzwischen privaten Personen', matchPanel({
      uploadedAt: '2026-12-28T10:00:00.000Z', uploadedPeople: 5, withdrawn: 2, unsent: true
    }), 'noch leben könnten: 2'],
    ['Neues vom Personenabgleich', <MatchNotice news={1} onOpen={none} onPostpone={none} />, 'Eine Neuigkeit'],
    ['Personenabgleich nach dem Hochladen', matchPanel({ uploadedAt: '2026-12-28T10:00:00.000Z' }), 'Gesendete Daten ansehen'],
    ['Daten ansehen schon vor der Teilnahme', matchPanel({ state: 'off' }), 'Ansehen, was gesendet würde'],
    ['Gesendete Daten', (
      <MatchDataSummary data={{ kind: 'sent', sentAt: '2026-12-28T10:00:00.000Z', bytes: 1_040_000, people: [] }} />
    ), '1 MB'],
    ['Gesendete Daten ohne Bestätigung', <MatchDataSummary data={{ kind: 'unconfirmed', bytes: 1040, people: [] }} />, 'nicht bestätigt'],
    ['Eintrag einer Person', (
      <MatchEntryView person={people[0]} onOpenPerson={none} entry={{
        id: attack, tokens: [{ token: attack, facts: [{ kind: 'birthPlace', value: attack }] }, { facts: [] }], padding: [attack]
      }} />
    ), 'noch nicht berechnet'],
    ['Treffer ohne Zustimmung', partnerCard({}), 'Kontakt erlauben'],
    ['KI-Zugang aus, für Verwalten', serverAi(true, { enabled: false }), 'Einschalten</button>'],
    ['KI-Zugang aus, für andere', serverAi(false, { enabled: false }), 'Einschalten kann ihn, wer den Server verwaltet.'],
    ['KI-Zugang mit Adresse', serverAi(false), 'https://familie.example.org/mcp'],
    ['KI-Zugang mit Hinweis auf den Anbieter', serverAi(false), 'an dessen Anbieter'],
    ['KI-Zugang mit Hinweis auf das Heimnetz', serverAi(false), 'müssen Sie zum Verbinden zu Hause sein'],
    ['KI-Verbindung', serverAi(false, { connections: [{ ...connection, usedAt: '2026-12-29' }] }), 'zuletzt benutzt am 29.12.2026'],
    ['KI-Verbindung ohne Benutzung', serverAi(false, { connections: [connection] }), 'noch nicht benutzt'],
    ['Ruhende KI-Verbindung', serverAi(false, { connections: [{ ...connection, dormant: true }] }), 'wartet auf eine neue Anmeldung'],
    ['KI-Verbindung eines anderen Kontos', serverAi(true, { connections: [{ ...connection, own: false, account: 'Bilbo' }] }), 'von Bilbo'],
    ['Lesezugänge, noch keine', readers(), 'placeholder="z. B. Home Assistant"'],
    ['Lesezugang mit Hinweis auf Privates', readers(), 'fehlen lebende Personen, die Sie als privat gekennzeichnet haben.'],
    ['Lesezugang als Kalender', readers({ form: { ...newReader, use: 'kalender' } }), 'Wer die Adresse kennt, sieht die Termine.'],
    ['Lesezugang ohne Benutzung', readers({ entries: [reader] }), 'Anzeige (Programm), angelegt von Frodo am 29.12.2026, noch nicht benutzt'],
    ['Lesezugang als Kalender in der Liste', readers({ entries: [{ ...reader, use: 'kalender', usedAt: '2026-12-30' }] }), 'zuletzt benutzt am 30.12.2026'],
    ['Ruhender Lesezugang', readers({ entries: [{ ...reader, dormant: true }] }), 'ruht, bis sich dieses Konto mit der Rolle „Verwalten“ neu anmeldet'],
    ['Lesezugang ohne private Personen', readers({ entries: [{ ...reader, hidden: 7 }] }), 'In den nächsten zwölf Monaten fehlen 7 Jahrestage privater Personen.'],
    ['Lesezugang ohne eine private Person', readers({ entries: [{ ...reader, hidden: 1 }] }), 'In den nächsten zwölf Monaten fehlt 1 Jahrestag privater Personen.'],
    ['Lesezugang', <GuestAccessPanel livingCount={3} onShowLiving={none} />, 'ohne erfassten Tod: 3'],
    ['Zugänge auf dem Server', <DeviceAccessPanel onOpenAccounts={none} />, 'QR-Code anlegen'],
    ['Konten', <AccountsPanel onOpenSection={none} />, 'Einladung erstellen'],
    ['Zusammenführen mit Widerspruch', mergePage(person('b', { birthDate: '1901' })), 'Noch zu wählen: Geburtsdatum'],
    ['Angaben prüfen ohne private Personen', conflictList(true), 'weil sie private Personen betreffen: 1'],
    ['Hilfe', helpPage('desktop'), 'Hilfe'],
    ['Hilfe im Browser', helpPage('browser'), 'Hilfe'],
    ['Hilfe auf dem Server', helpPage('server'), 'Hilfe'],
    ['App beim Start', <App />, 'Daten werden geladen']
  ])('%s', (_name, page, expected) => {
    expect(renderToStaticMarkup(page)).toContain(expected)
  })
})

describe('Verwandtschaft berechnen', () => {
  const named = (id: string, sex?: string): Person => ({ id, firstName: id, lastName: '', sex })
  const link = (fromPersonId: string, toPersonId: string, type: Relationship['type'] = 'parent_child'): Relationship =>
    ({ id: `${fromPersonId} ${toPersonId}`, type, fromPersonId, toPersonId, status: 'active' })
  const family = {
    people: [named('Opa', 'M'), named('Oma', 'F'), named('Karl', 'M'), named('Eva', 'F'), named('Paul', 'M'), named('Lisa', 'F'),
      named('Ute', 'F'), named('Uwe', 'M'), named('Max', 'M'), named('Mia', 'F'), named('Fremd')],
    relationships: [link('Opa', 'Karl'), link('Oma', 'Karl'), link('Opa', 'Eva'), link('Oma', 'Eva'), link('Karl', 'Paul'),
      link('Eva', 'Lisa'), link('Karl', 'Ute', 'partner'), link('Uwe', 'Ute'), link('Eva', 'Max', 'partner'), link('Mia', 'Max')]
  }
  const shown = (firstId?: string, secondId?: string, more = {}): string =>
    renderToStaticMarkup(kinshipPage(firstId, secondId, { ...family, ...more }))
  const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  it('beginnt mit der Suche nach der zweiten Person', () => {
    const html = shown('Paul')
    expect(html).toContain('aria-label="Verwandt mit suchen"')
    expect(html).not.toContain('aria-label="Person suchen"')
    expect(html).not.toContain('role="status"')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Personen tauschen/)
  })

  it('nennt Bezeichnung, Linien und gemeinsame Vorfahren', () => {
    const html = shown('Paul', 'Lisa')
    expect(text(html)).toContain('Lisa ist eine Cousine von Paul.')
    expect(text(html)).toMatch(/Paul .*Karl .*Lisa .*Eva .*Gemeinsame Vorfahren: Opa und Oma/)
    expect(html).not.toContain('weiteren Weg')
  })

  it('zeigt höchstens fünf Wege und nennt den Rest', () => {
    // Sechs Paare von Großeltern, die beide auf eigenen Linien teilen.
    const many = Array.from({ length: 7 }, (_, index) => [link(`p${index}`, 'Paul'), link(`l${index}`, 'Lisa'),
      link(`v${index}`, `p${index}`), link(`v${index}`, `l${index}`)]).flat()
    const ids = [...new Set(many.flatMap(({ fromPersonId, toPersonId }) => [fromPersonId, toPersonId]))]
    const html = shown('Paul', 'Lisa', { people: ids.map((id) => named(id)), relationships: many })
    expect(text(html)).toContain('Außerdem auf 6 weiteren Wegen verbunden')
    expect(html.match(/<details/g)).toHaveLength(4)
    expect(html.match(/<details[^>]* open/g)).toHaveLength(1)
    expect(text(html)).toContain('2 weitere Wege sind hier nicht aufgeführt.')
  })

  it('zeigt sonst die kürzeste Kette', () => {
    const html = text(shown('Uwe', 'Mia'))
    expect(html).toContain('Uwe und Mia sind über diese Personen verbunden:')
    expect(html).toMatch(/Uwe .*Ute .*Tochter von Uwe .*Karl .*Partner von Ute/)
  })

  it('behauptet nie, jemand sei nicht verwandt', () => {
    const html = text(shown('Paul', 'Fremd'))
    expect(html).toContain('In diesem Stammbaum ist keine Verbindung zwischen den beiden erfasst.')
    expect(html).not.toContain('nicht verwandt')
  })

  it('verkraftet inzwischen gelöschte Personen', () => {
    const html = shown('Paul', 'gelöscht')
    expect(html).toContain('aria-label="Verwandt mit suchen"')
    expect(html).not.toContain('role="status"')
  })

  it('steht auch beim Ansehen oben auf der Seite einer Person', () => {
    for (const editing of [true, false]) {
      const html = renderToStaticMarkup(<EditingContext value={editing}>{personPage(people[0])}</EditingContext>)
      expect(html.split('person-columns')[0]).toContain('Verwandtschaft berechnen')
      expect(html.match(/Verwandtschaft berechnen/g)).toHaveLength(1)
    }
  })
})

describe('Lebenslauf auf der Personenseite', () => {
  const [anna, karl]: Person[] = [
    { id: 'x', firstName: 'Anna', lastName: 'Zorn', birthDate: '1900', death: { date: '1980' }, notes: 'Lange Notiz' },
    { id: 'y', firstName: 'Karl', lastName: 'Zorn', birthDate: '1925', sex: 'M' }
  ]
  const child: Relationship = { id: 'r', type: 'parent_child', fromPersonId: 'x', toPersonId: 'y', status: 'unknown' }
  const html = (relationships: Relationship[]): string => renderToStaticMarkup(
    <PersonPage {...(personPage(anna) as { props: ComponentProps<typeof PersonPage> }).props} people={[anna, karl]} relationships={relationships} />)

  it('steht vor den Notizen, blasser bei Angehörigen, und fehlt bei weniger als drei datierten Einträgen', () => {
    const page = html([child])
    expect(page).toContain('<tr class="kin"><td>1925</td><td>25</td><td>Geburt des Sohnes <button')
    expect(page.indexOf('Lebenslauf')).toBeLessThan(page.indexOf('Lange Notiz'))
    expect(html([])).not.toContain('Lebenslauf')
  })
})

describe('Statistik', () => {
  const page = (people: Person[]): string => renderToStaticMarkup(
    <StatisticsPage people={people} relationships={[]} records={{ sources: [], citations: [] }} onShowPeople={none} />)
  const many = (count: number): Person[] => Array.from({ length: count }, (_, index) =>
    ({ id: `${index}`, firstName: 'Anna', lastName: 'Zorn', birthDate: '1900', death: { date: '1960' } }))

  it('nennt zu jeder Zahl die Grundlage und unter zehn Personen keinen Mittelwert', () => {
    expect(page(many(12))).toContain('60 Jahre, aus 12 von 12 Verstorbenen')
    expect(page(many(12))).toContain('Jahr bekannt bei 12 von 12 Personen')
    expect(page(many(9))).toContain('Kein Mittelwert, berechenbar nur bei 9 von 9 Verstorbenen.')
    expect(page([])).toContain('Noch keine Personen vorhanden.')
  })

  it('verweist von Nachnamen und Geburtsjahrzehnten auf die Liste, von Vornamen und Todesjahrzehnten nicht', () => {
    const html = page(many(12))
    for (const label of ['Zorn', '1900–1909']) expect(html).toContain(`class="name-button">${label}</button>`)
    for (const label of ['Anna', '1960–1969']) expect(html).toContain(`<span class="bar-label">${label}</span>`)
  })

  it('ist auch beim Ansehen erreichbar', () => {
    expect(renderToStaticMarkup(<EditingContext value={false}>{peoplePage()}</EditingContext>)).toContain('>Statistik</button>')
  })
})

describe('Seiten auf dem Server ohne die Rolle „Verwalten“', () => {
  it('schalten den KI-Zugang nicht um, trennen aber Verbindungen', () => {
    const page = renderToStaticMarkup(serverAi(false, { connections: [connection] }))
    expect(page).toContain('Trennen</button>')
    expect(page).not.toMatch(/(Ein|Aus)schalten<\/button>/)
    expect(renderToStaticMarkup(serverAi(false, { enabled: false }))).not.toMatch(/Einschalten<\/button>/)
  })

  it('zeigen nichts zu Import, Export, Sicherung und Verbindungscodes', () => {
    const help = (canManage: boolean): string => renderToStaticMarkup(helpPage('server', [], canManage))
    expect(help(true)).toMatch(/GEDCOM weitergeben[^]*Daten sichern/)
    expect(help(false)).not.toMatch(/GEDCOM weitergeben|Daten sichern|Verbindungscode/)
    const settings = (isManager: boolean): string => renderToStaticMarkup(settingsPage(sectionGroups({ ...serverContext, isManager })))
    expect(settings(true)).toContain('Vorgaben für den Export')
    expect(settings(false)).not.toContain('Export')
  })

  it('erkennen die Rolle, sobald die Anmeldung geladen ist', () => {
    const rights = (session?: Parameters<typeof canEdit>[0]): boolean[] => [canManage(session), canEdit(session)]
    expect(rights()).toEqual([true, true])
    expect(rights({ demo: true })).toEqual([true, true])
    expect(rights({ demo: false, name: 'A' })).toEqual([false, false])
    expect(rights({ demo: false, role: 'admin' })).toEqual([true, true])
    expect(rights({ demo: false, role: 'editor' })).toEqual([false, true])
    expect(rights({ demo: false, role: 'viewer', guest: true })).toEqual([false, false])
  })

  it('zeigen beim Ansehen keine Schaltfläche zum Ändern', () => {
    const changing = />\s*(?:[^<]*(?:bearbeiten|hinzufügen|anlegen|erfassen|entfernen|Zusammenführen|auswählen)|Bearbeiten|Löschen|Entfernen)\s*<\/button>/
    const shown: Array<[string, ReactNode]> = [
      ['Person', personPage(people[0])],
      ['Personen', <PeoplePage people={people} relationships={relationships} state={{ ...initialPeopleList, showFilters: true }}
        onState={none} onOpen={none} onCreate={none} deletedCount={0} onShowDeleted={none} onStatistics={none} onPlaces={none} />],
      ['Beziehungen', <RelationshipsPage people={people} relationships={relationships} state={initialRelationshipList}
        onState={none} onOpenPerson={none} onCreate={none} onEdit={none} onRemove={none} renderDetails={() => null} />],
      ['Quellen', sourceList()],
      ['Archive', repositoriesPage()],
      ['Archiv', repositoryPage()],
      ['Ort', placePage(people, attack, { details: attackDetails })],
      ['Medien', <MediaList records={mediaRecords} people={people} deletedCount={0} onShowDeleted={none} onChanged={later}
        onError={none} onOpenPerson={none} />],
      ['Leerer Stammbaum', <TreePage people={[]} relationships={[]} selectedPersonId={null} state={initialTree} onState={none}
        onSelect={none} onOpen={none} onCreate={none} />]
    ]
    for (const [name, page] of shown) {
      expect(renderToStaticMarkup(page), name).toMatch(changing)
      expect(renderToStaticMarkup(<EditingContext value={false}>{page}</EditingContext>), name).not.toMatch(changing)
    }
    const help = renderToStaticMarkup(<EditingContext value={false}>{helpPage('server', [], false)}</EditingContext>)
    expect(help).toContain('aber nicht ändern')
    expect(help).not.toMatch(/Erste Schritte|Beziehungen ändern|Zusammenführen|Gelöschtes/)
  })
})

describe('Lesezugänge für Programme', () => {
  const html = (...given: Parameters<typeof readers>): string => renderToStaticMarkup(readers(...given))

  it('beginnen mit den üblichen Arten und ohne private Personen', () => {
    const boxes = [...html().matchAll(/<input type="checkbox"([^>]*)\/>\s*([^<]*)/g)].map(([, more, label]) => [label.trim(), more.includes('checked')])
    expect(boxes).toEqual([
      ['Geburtstage lebender Personen', true], ['Todestage', true], ['Hochzeitstage', true],
      ['Gedenktage: Geburts- und Hochzeitstage Verstorbener', false], ['Weitere Tage, etwa Taufe, Konfirmation und Verlobung', false],
      ['Auch private Personen', false], ['Ohne Alter und Jahr', false]
    ])
    expect(html()).not.toContain('Wer die Adresse kennt')
  })

  it('lassen sich erst mit Namen und einer Art anlegen', () => {
    const blocked = (more: Partial<ReadAccessInput>): boolean =>
      /<button type="submit" disabled="">Zugang anlegen/.test(html({ form: { ...newReader, ...more } }))
    expect([blocked({}), blocked({ name: 'A', kinds: [] }), blocked({ name: 'A' })]).toEqual([true, true, false])
  })

  it('zeigen den Schlüssel nur nach dem Anlegen', () => {
    const program = html({ created: { id: 'r1', name: 'Anzeige', use: 'programm', url: 'https://a.example/lesen/v1/jahrestage', key: 'SCHLUESSEL' } })
    for (const part of ['Nur jetzt zu sehen.', 'value="SCHLUESSEL"', 'value="https://a.example/lesen/v1/jahrestage"', 'Schlüssel kopieren']) {
      expect(program).toContain(part)
    }
    const calendar = html({ created: { id: 'r2', name: 'Handy', use: 'kalender', url: 'https://a.example/k.ics' } })
    // Ein weiterer Zugang verdrängte sonst den Schlüssel, bevor er kopiert ist.
    expect(html({ form: { ...newReader, name: 'Zweiter' }, created: { id: 'r2', name: 'Handy', use: 'kalender', url: 'x' } }))
      .toContain('<button type="submit" disabled="">Zugang anlegen')
    expect(calendar).toContain('Adresse kopieren')
    expect(calendar).not.toContain('Schlüssel kopieren')
  })

  it('schweigen, wenn nichts fehlt', () => {
    expect(html({ entries: [{ ...reader, hidden: 0 }] })).not.toContain('zwölf Monaten')
  })
})

describe('Übersicht der Einstellungen', () => {
  const rows = (more: Partial<SectionSources>): string => renderToStaticMarkup(
    <SectionRows groups={sectionGroups(serverContext)} place="server" onOpen={none} sources={{
      settings: defaultSettings, match: null, ai: null, storage: undefined, access: 'failed', accounts: [], guest: undefined, readers: [],
      serverAi: null, sync: { ...syncStatus, otherDevices: [1, 2].map((id) => ({ id: `${id}`, name: 'Laptop' })) }, ...more
    }} />)

  it('nennt je Bereich Namen und Zustand, auch wenn eine Abfrage scheitert', () => {
    const html = rows({})
    const texts = [...html.matchAll(/<button[^]*?<\/button>/g)].map(([row]) => row.replace(/<[^>]*>/g, '').replace('›', '').trim())
    expect(texts).toEqual([
      'Geräteabgleich Aktiv, andere Geräte: 2', 'Geräte verbinden Zustand nicht verfügbar',
      'Konten Konten: 0', 'Lesezugang mit Passwort',
      'Lesezugänge für Programme Noch keine Zugänge', 'Vorgaben für den Export GEDCOM 7.0, private Personen weglassen'
    ])
  })

  it('hebt hervor, wo jemand eingreifen muss', () => {
    expect(rows({ sync: { ...syncStatus, state: 'error' } })).toMatch(/field-error">Angehalten</)
    expect(rows({})).not.toContain('field-error')
  })

  it('beginnt mit den einfachen Einstellungen', () => {
    const html = renderToStaticMarkup(settingsPage([]))
    for (const text of ['Darstellung', 'Datenschutz', 'Änderungen gelten sofort.', 'Sprache: Deutsch']) expect(html).toContain(text)
    expect(html).not.toContain('Daten</h3>')
    expect(renderToStaticMarkup(<EditingContext value={false}>{settingsPage([])}</EditingContext>)).not.toContain('Datenschutz')
  })
})

describe('Seiten der einzelnen Bereiche', () => {
  it.each<[string, ReactNode]>([
    ['Geräteabgleich', syncPanel({}, 'server')],
    ['Geräte verbinden', <DeviceAccessPanel onOpenAccounts={none} />],
    ['Konten', <AccountsPanel onOpenSection={none} />],
    ['Lesezugang mit Passwort', <GuestAccessPanel livingCount={0} onShowLiving={none} />],
    ['Lesezugänge für Programme', <ReadAccessPanel />],
    ['Personenabgleich', matchPanel({})],
    ['KI-Zugang (MCP)', <AiAccessPanel status={null} onStatusChange={none} />],
    ['Vorgaben für den Export', <ExportDefaultsPanel settings={defaultSettings} onChange={none} />],
    ['Speicherorte', <StoragePanel onStatus={none} onDataChanged={later} />],
    ['Protokoll', <LogPanel settings={defaultSettings} onChange={none} onStatus={none} />]
  ])('%s überlässt den Titel der Seite', (title, panel) => {
    const html = renderToStaticMarkup(panel)
    expect(html).toContain('aria-labelledby="settings-section-title"')
    expect(html).not.toContain(`${title}</h3>`)
    expect(html).not.toContain('<h4')
  })

  it('gliedern sich mit Überschriften direkt unter dem Titel', () => {
    expect(renderToStaticMarkup(syncPanel({}))).toContain('Andere Geräte</h3>')
    expect(renderToStaticMarkup(serverAi(true, { connections: [connection] }))).toContain('Verbindungen</h3>')
  })

  it('sagen, wo Änderungen sofort gelten', () => {
    for (const panel of [<ExportDefaultsPanel settings={defaultSettings} onChange={none} />,
      <LogPanel settings={defaultSettings} onChange={none} onStatus={none} />]) {
      expect(renderToStaticMarkup(panel)).toContain('Änderungen gelten sofort.')
    }
  })
})

describe('Wege zu den Einstellungen', () => {
  const buttons = (page: ReactNode): string[] =>
    [...renderToStaticMarkup(page).matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(([, label]) => label)
  const text = (page: ReactNode): string => renderToStaticMarkup(page).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ')

  it('sind in der Hilfe der Desktop-App Links, wenn sie dieses Gerät meinen', () => {
    const help = helpPage('desktop', ['sync', 'match', 'ai', 'export', 'storage', 'log'])
    expect(buttons(help)).toEqual([
      'Einstellungen → Geräteabgleich', 'Einstellungen → Geräteabgleich', 'Einstellungen → Personenabgleich',
      'Einstellungen → Speicherorte', 'Einstellungen'
    ])
    expect(text(help)).toContain('„Einstellungen → Geräte verbinden“')
  })

  it('führen in der Hilfe des Servers zu den Bereichen für „Verwalten“', () => {
    expect(buttons(helpPage('server', ['sync', 'access', 'accounts', 'guest', 'ai', 'reader', 'export']))).toEqual([
      'Einstellungen → Geräteabgleich', 'Geräte verbinden', 'Konten', 'Lesezugänge für Programme', 'Einstellungen'
    ])
    expect(text(helpPage('desktop'))).not.toContain('Lesezugänge')
    expect(text(helpPage('server', [], false))).not.toContain('Lesezugänge')
  })

  it('bleiben Text, wo es den Bereich nicht gibt, etwa in der Demo', () => {
    const help = helpPage('server', ['export'])
    expect(buttons(help)).toEqual(['Einstellungen'])
    expect(text(help)).toContain('„Einstellungen → Geräteabgleich“')
  })

  it('zeigen beim Geräteabgleich auf dem Server, wo man einen Zugang sperrt', () => {
    const panel = (place: 'desktop' | 'server'): ReactNode => (
      <SyncPanel place={place} status={syncStatus} peopleCount={3} onRun={later} onStatusChange={none} onStatus={none}
        onReplace={(action) => action()} onOpenAccess={place === 'server' ? none : undefined} />
    )
    expect(text(panel('server'))).toContain(
      'Entfernen sperrt den Zugang nicht. Ist ein Gerät verloren, widerrufen Sie ihn unter Geräte verbinden.')
    expect(buttons(panel('server'))).toContain('Geräte verbinden')
    expect(text(panel('desktop'))).not.toContain('sperrt den Zugang')
  })

  it('verweisen bei „Geräte verbinden“ auf die Einladungen', () => {
    const page = <DeviceAccessPanel onOpenAccounts={none} />
    expect(text(page)).toContain('Verwandte und Bekannte laden Sie unter Konten ein.')
    expect(buttons(page)).toContain('Konten')
    expect(text(page)).not.toContain('gibt es unten')
  })
})

describe('Dauer der Berechnung', () => {
  it.each([[100, 'weniger als eine Minute'], [5500, 'etwa eine Minute'], [90_000, 'etwa 16 Minuten']])('%i', (features, expected) => {
    expect(describeDuration(features)).toBe(expected)
  })
})

describe('Eintrag für das KI-Programm', () => {
  const server = { url: 'http://127.0.0.1:47821/mcp', headers: { Authorization: 'Bearer abc' } }

  it.each([['general' as const, server], ['claude-code' as const, { type: 'http', ...server }]])('%s', (program, expected) => {
    expect(JSON.parse(setupEntry(program, server.url, 'abc'))).toEqual({ mcpServers: { 'ancestry-bonsai': expected } })
  })
})

describe('Stammbaum drucken', () => {
  const anna: Person = { id: 'anna', firstName: 'Anna', lastName: 'Beispiel', birthDate: '1940' }
  const clara: Person = { id: 'clara', firstName: 'Clara', lastName: 'Beispiel', birthDate: '1970', private: true }
  const bert: Person = { id: 'bert', firstName: 'Bert', lastName: 'Beispiel', birthDate: '1999' }
  const child = (fromPersonId: string, toPersonId: string): Relationship =>
    ({ id: fromPersonId + toPersonId, type: 'parent_child', fromPersonId, toPersonId, status: 'unknown' })
  const render = (privatePeople: 'exclude' | 'replace' | 'include', more: Partial<ComponentProps<typeof PrintPage>> = {}): string =>
    renderToStaticMarkup(printPage({
      people: [anna, clara, bert], relationships: [child('anna', 'clara'), child('clara', 'bert')], selectedPersonId: null,
      settings: { ...defaultSettings, exportPrivatePeople: privatePeople }, ...more
    }))

  it('beginnt mit dem Knopf im Stammbaum, wenn es dort etwas zu drucken gibt', () => {
    const tree = (shown: Person[], onPrint?: () => void): string => renderToStaticMarkup(
      <TreePage people={shown} relationships={[]} selectedPersonId={null} state={initialTree} onState={none}
        onSelect={none} onOpen={none} onCreate={none} onPrint={onPrint} />)
    expect(tree([anna], none)).toContain('Drucken</button>')
    expect(tree([anna])).not.toContain('Drucken</button>')
    expect(tree([], none)).not.toContain('Drucken</button>')
  })

  it('steht in der Hilfe, passend zum Gerät', () => {
    const help = (place: 'desktop' | 'server'): string => renderToStaticMarkup(helpPage(place))
    expect(help('desktop')).toContain('„Als PDF speichern“ legt die Blätter als Datei ab')
    expect(help('server')).toContain('Im Druckdialog des Browsers')
    expect(help('server')).not.toContain('Ein großes Blatt')
  })

  it('nennt Ausschnitt, Personen und Blätter und zeigt sie', () => {
    const html = render('include', { tree: { ...initialTree, mode: 'ancestors', steps: 1 }, selectedPersonId: 'bert' })
    expect(html).toContain('Ahnen von Bert Beispiel, 1 Generation · 2 Personen')
    expect(html).toContain('1 Blatt A4')
    expect(html.match(/class="print-sheet"/g)).toHaveLength(1)
    expect(html).toContain('value="Ahnen von Bert Beispiel"')
  })

  it('schützt private Personen wie der Export', () => {
    expect(render('exclude')).not.toMatch(/Clara|1970/)
    const replaced = render('replace')
    expect(replaced).toContain('<strong>Privat</strong>')
    expect(replaced).not.toMatch(/Clara|1970/)
    const included = render('include')
    expect(included).toContain('Clara Beispiel')
    expect(included).toContain('role="alert"')
  })

  it.each(['exclude', 'replace'] as const)('verrät mit „%s“ auch die gewählte private Person nicht', (mode) => {
    const html = render(mode, { tree: { ...initialTree, mode: 'ancestors' }, selectedPersonId: 'clara' })
    expect(html).not.toContain('Clara')
    expect(html).toContain('value="Stammbaum"')
  })

  it('schneidet die Linie unter einer Reihe von Partnern nicht ab', () => {
    const partners = ['p1', 'p2', 'p3'].map((id): Person => ({ id, firstName: id, lastName: '' }))
    const html = render('include', { people: [anna, ...partners], relationships: partners.map(({ id }): Relationship =>
      ({ id, type: 'partner', fromPersonId: 'anna', toPersonId: id, status: 'unknown' })) })
    expect(html).toMatch(/d="M\d+ 72v14H/)
    expect(Number(html.match(/viewBox="0 0 [\d.]+ ([\d.]+)"><path/)![1])).toBeGreaterThanOrEqual(88)
  })

  it('bemerkt den Zerfall auch neben unverbundenen privaten Personen', () => {
    const alone: Person = { id: 'x', firstName: 'Xaver', lastName: '', private: true }
    expect(render('exclude', { people: [anna, clara, bert, alone] })).toContain('zerfällt der Baum in mehrere Teile')
  })

  it('druckt kein leeres Blatt', () => {
    const html = render('exclude', { people: [clara], relationships: [], desktop: desktopPrinter })
    expect(html).toContain('Im Ausschnitt bleibt niemand übrig.')
    expect(html).not.toContain('print-sheet"')
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(2)
  })

  it('warnt, wenn der Baum zerfällt', () => {
    expect(render('exclude')).toContain('zerfällt der Baum in mehrere Teile')
    expect(render('replace')).not.toContain('zerfällt')
    expect(render('exclude', { people: [anna, bert] })).not.toContain('Private Personen (')
  })

  it('bietet im Browser nur den Druckdialog an', () => {
    const desktop = render('include', { desktop: desktopPrinter })
    expect(desktop).toContain('Als PDF speichern</button>')
    expect(desktop).toContain('Ein großes Blatt (PDF)')
    const browser = render('include')
    expect(browser).not.toContain('Als PDF speichern</button>')
    expect(browser).not.toContain('Ein großes Blatt')
    expect(browser).toContain('Wählen Sie im Druckdialog dasselbe Papier und 100 %.')
  })

  it('bringt nichts vom Bildschirm auf das Papier', () => {
    const html = render('include', { selectedPersonId: 'clara' })
    const sheets = html.slice(html.indexOf('print-sheets'))
    expect(sheets).toContain('Clara')
    expect(sheets).not.toMatch(/selected|related|highlighted|<button/)
  })

  it('teilt breite Bäume auf und nennt die Lage', () => {
    const children = Array.from({ length: 12 }, (_, index): Person => ({ id: `k${index}`, firstName: `Kind ${index}`, lastName: '' }))
    const html = render('include', { people: [anna, ...children], relationships: children.map(({ id }) => child('anna', id)) })
    expect(html).toMatch(/[23] Blätter A4/)
    expect(html).toMatch(/Blatt 2 von [23] · Reihe 1, Spalte 2/)
  })
})

describe('Filter der Personenliste', () => {
  const [anna, bert] = [named('Anna', 'Muster', { birthDate: '1850', death: { date: '1920' } }), named('Bert', 'Muster')]
  const list = (filter: Partial<PersonFilter>, more: Partial<ComponentProps<typeof PeoplePage>> = {}, showPerhaps = false): string =>
    renderToStaticMarkup(<PeoplePage people={[anna, bert]} relationships={[]} state={{ ...initialPeopleList, showPerhaps, filter: { ...emptyFilter, ...filter } }}
      onState={none} onOpen={none} onCreate={none} deletedCount={0} onShowDeleted={none} onStatistics={none} onPlaces={none} {...more} />)
  const saving = { onSaveFilters: async () => true, savedFilters: [{ name: 'Lebte 1900', filter: { ...emptyFilter, livedFrom: '1900' } }] }

  it('trennt sichere von möglichen Treffern', () => {
    const sure = list({ livedFrom: '1900' })
    expect(sure).toContain('Personen (1 von 2)')
    expect(sure).toContain('Eine weitere Person lebte in dieser Zeit vielleicht')
    expect(sure).toContain('Muster, Anna')
    expect(sure).not.toContain('Muster, Bert')
    const open = list({ livedFrom: '1900' }, {}, true)
    expect(open).toContain('Personen (vielleicht 1 von 2)')
    expect(open).toContain('Muster, Bert')
    expect(open).not.toContain('Muster, Anna')
    expect(list({}, {}, true)).toContain('Personen (2)')
  })

  it('sagt, dass die Person eines Filters fehlt', () => {
    expect(list({ branch: { personId: 'weg', direction: 'ancestors' } })).toContain('einer Person, die es hier nicht mehr gibt oder die ausgeblendet ist')
  })

  it('bietet je nach Lage Speichern oder Umbenennen und Löschen an', () => {
    expect(list({}, saving)).not.toMatch(/>(?:Filter speichern|Umbenennen|Löschen)</)
    expect(list({ query: 'a' }, saving)).toContain('>Filter speichern<')
    expect(list({ livedFrom: '1900' }, saving)).toMatch(/selected="">Lebte 1900<[^]*>Umbenennen<[^]*>Löschen</)
    expect(list({ query: 'a' })).not.toContain('Filter speichern')
  })
})

describe('Orte', () => {
  const known = [
    named('Anna', 'Beispiel', { birthPlace: 'Ulm', birthDate: '1850', birthPlaceAccuracy: 'uncertain' }),
    named('Karl', 'Beispiel', { birthPlace: 'Ulm a. d. Donau' }), named('Otto', 'Probe', { birthPlace: 'Köln' })
  ]
  const names = (html: string): string[] => [...html.matchAll(/class="name-button">([^<]*)/g)].map(([, name]) => name)

  it('listet sie mit der Zahl ihrer Ereignisse und ähnlichen Schreibweisen', () => {
    const html = renderToStaticMarkup(placesPage(known))
    expect(names(html)).toEqual(['Köln', 'Ulm', 'Ulm a. d. Donau'])
    expect(html).toContain('Orte (3)')
    expect(html).toContain('1 Ereignis<')
    expect(html).toContain('Ähnliche Schreibweise: „Ulm a. d. Donau“')
    expect(names(renderToStaticMarkup(placesPage(known, { ...initialPlaceList, similarOnly: true })))).toEqual(['Ulm', 'Ulm a. d. Donau'])
    const searched = renderToStaticMarkup(placesPage(known, { ...initialPlaceList, query: 'kö ' }))
    expect(names(searched)).toEqual(['Köln'])
    expect(searched).toContain('Orte (1 von 3)')
    expect(renderToStaticMarkup(placesPage([]))).toContain('Noch keine Orte eingetragen.')
  })

  it('zeigt an einem Ort, was dort geschah', () => {
    const html = renderToStaticMarkup(placePage(known, 'Ulm', { hiddenCount: 2 }))
    expect(html).toContain('1850 · Geburt')
    expect(html).toContain('Ulm (unsicher)')
    expect(names(html)).toEqual(['Anna Beispiel'])
    expect(html).toContain('2 Einträge mit diesem Ort gehören zu ausgeblendeten privaten Personen')
    expect(html).toContain('Schreibweise ändern')
    expect(renderToStaticMarkup(<EditingContext value={false}>{placePage(known, 'Ulm')}</EditingContext>)).not.toContain('Schreibweise ändern')
    expect(renderToStaticMarkup(placePage(known, 'Bonn'))).toContain('Dieser Ort ist nirgends mehr eingetragen.')
    const hidden = renderToStaticMarkup(placePage(known, 'Bonn', { hiddenCount: 1 }))
    expect(hidden).toContain('1 Eintrag mit diesem Ort gehört')
    expect(hidden).not.toContain('nirgends')
  })

  const details: PlaceDetails[] = [
    {
      name: 'Ulm', parent: 'Kreis Ulm', otherNames: [{ name: 'Hulma', period: 'um 850' }, { name: 'Ulma' }],
      latitude: 48.4011, longitude: 9.9876, notes: 'Zwei\nZeilen'
    },
    { name: 'Kreis Ulm', parent: 'Württemberg' }, { name: 'Alt-Ulm', parent: 'Kreis Ulm' }
  ]

  it('zeigt die Angaben zu einem Ort, auch zu einem übergeordneten ohne Ereignis', () => {
    const html = renderToStaticMarkup(placePage(known, 'Ulm', { details }))
    expect(html).toMatch(/Liegt in: <button[^>]*>Kreis Ulm<\/button> › <button[^>]*>Württemberg<\/button>/)
    expect(html).toContain('Frühere Namen: Hulma (um 850), Ulma')
    expect(html).toContain('Koordinaten: 48.4011, 9.9876')
    expect(html).toContain('Zwei\nZeilen')
    expect(html).toContain('Angaben bearbeiten')
    const parent = renderToStaticMarkup(placePage(known, 'Kreis Ulm', { details }))
    // „Alt-Ulm“ ist eine frühere Schreibweise, bei der nichts mehr steht.
    expect(parent).toMatch(/Darin liegen: <button[^>]*>Ulm<\/button><\/p>/)
    expect(parent).toContain('kein Ereignis eingetragen')
    expect(parent).toContain('Angaben bearbeiten')
    expect(parent).not.toContain('Schreibweise ändern')
    const viewer = renderToStaticMarkup(<EditingContext value={false}>{placePage(known, 'Kreis Ulm', { details })}</EditingContext>)
    expect(viewer).toContain('Liegt in: ')
    expect(viewer).not.toContain('Angaben bearbeiten')
    expect(renderToStaticMarkup(placePage(known, 'Alt-Ulm', { details }))).toContain('nirgends mehr')
  })

  it('verweist mit Koordinaten auf die Karte von OpenStreetMap, ohne sie auf die Suche', () => {
    const viewer = (page: ReactNode): string => renderToStaticMarkup(<EditingContext value={false}>{page}</EditingContext>)
    const link = 'target="_blank" rel="noopener noreferrer"'
    const located = viewer(placePage(known, 'Ulm', { details }))
    expect(located).toContain(`<a class="link-button in-text" href="https://www.openstreetmap.org/?mlat=48.4011&amp;mlon=9.9876#map=12/48.4011/9.9876" ${link}>In OpenStreetMap öffnen</a>`)
    expect(located).toContain('Überträgt die Koordinaten an openstreetmap.org.')
    expect(located).not.toContain('In OpenStreetMap suchen')
    const unlocated = renderToStaticMarkup(placePage(known, 'Köln'))
    expect(unlocated).toContain(`<a class="link-button in-text" href="https://www.openstreetmap.org/search?query=K%C3%B6ln" ${link}>In OpenStreetMap suchen</a>`)
    expect(unlocated).toContain('Überträgt den Ortsnamen an openstreetmap.org.')
    // Die Hilfe zum Eintragen braucht nur, wer eintragen darf.
    expect(viewer(placePage(known, 'Köln'))).not.toContain('openstreetmap.org')
  })

  it('zeigt die Orte auch als Karte, mit Punkten, die sich bedienen lassen', () => {
    const map = { ...initialPlaceList, view: 'map' as const }
    expect(renderToStaticMarkup(placesPage(known, initialPlaceList, details))).toMatch(/Ansicht.*<option value="list" selected="">Liste<\/option><option value="map">Karte<\/option>/)
    const html = renderToStaticMarkup(<EditingContext value={false}>{placesPage(known, map, details)}</EditingContext>)
    expect(html).toContain('aria-label="Ulm, 1 Ereignis, unsicher"')
    expect(html).toContain('role="button"')
    expect(html).toContain('Die Karte zeigt heutige Grenzen.')
    // Köln, Kreis Ulm, Ulm a. d. Donau und Württemberg.
    expect(html).toContain('4 Orte haben noch keine Koordinaten.')
    expect(html).toContain('>Alle Orte</button>')
    expect(html).not.toContain('Frühere Namen')
    const searched = renderToStaticMarkup(placesPage(known, { ...map, query: 'köln' }, details))
    expect(searched).not.toContain('aria-label="Ulm,')
    expect(searched).toContain('1 Ort hat noch keine Koordinaten.')
    expect(renderToStaticMarkup(placesPage([], map))).toContain('Noch keine Orte eingetragen.')
  })

  it('weist auf einen Ort hin, der in sich selbst liegt', () => {
    const loop = [{ name: 'Ulm', parent: 'Köln' }, { name: 'Köln', parent: 'Ulm' }]
    const html = renderToStaticMarkup(placePage(known, 'Ulm', { details: loop }))
    expect(html).toMatch(/Liegt in: <button[^>]*>Köln<\/button><\/p>/)
    expect(html).toContain('in sich selbst')
    expect(renderToStaticMarkup(<EditingContext value={false}>{placePage(known, 'Ulm', { details: loop })}</EditingContext>)).not.toContain('in sich selbst')
  })

  it('findet Orte auch unter früheren Namen und über den übergeordneten', () => {
    const search = (query: string): string => renderToStaticMarkup(placesPage(known, { ...initialPlaceList, query }, details))
    expect(names(search(''))).toEqual(['Köln', 'Kreis Ulm', 'Ulm', 'Ulm a. d. Donau', 'Württemberg'])
    expect(search('')).toContain('Kein Ereignis')
    expect(search('')).toContain('Liegt in: Kreis Ulm › Württemberg')
    expect(names(search('hulma'))).toEqual(['Ulm'])
    expect(names(search('württemberg'))).toEqual(['Kreis Ulm', 'Ulm', 'Württemberg'])
  })

  it('füllt das Formular mit den vorhandenen Angaben', () => {
    const html = renderToStaticMarkup(placePage(known, 'Ulm', { details, initialForm: 'details' }))
    for (const value of ['Kreis Ulm', '48.4011, 9.9876', 'Hulma', 'um 850']) expect(html).toContain(`value="${value}"`)
    expect(html).toContain('>Zwei\nZeilen</textarea>')
    expect(html).not.toContain('Koordinaten: ')
    expect(html).not.toContain('Schreibweise ändern')
  })

  it('zeigt vor dem Ändern alle Einträge ausgewählt', () => {
    const html = renderToStaticMarkup(placePage(known, 'Ulm', { initialForm: 'rename' }))
    expect(html).toContain('1 von 1 ausgewählt')
    expect(html).toMatch(/type="checkbox"[^>]*aria-label="Geburt, Anna Beispiel auswählen"[^>]*checked=""/)
    expect(html).toContain('list="known-places"')
  })

  it('fragt mit allem, was dabei wichtig ist', () => {
    const question = { from: 'Ulm a. d. Donau', to: 'Ulm', count: 1, existing: 0, syncing: false }
    expect(renameQuestion(question)).toBe('„Ulm a. d. Donau“ bei 1 Eintrag in „Ulm“ ändern?')
    const full = renameQuestion({ ...question, count: 3, existing: 2, syncing: true })
    expect(full).toContain('bei 3 Einträgen')
    expect(full).toContain('„Ulm“ steht schon bei 2 Einträgen.')
    expect(full).toContain('Geräteabgleich')
    expect(renamedMessage(3, 3)).toBe('Schreibweise bei 3 Einträgen geändert')
    expect(renamedMessage(3, 2)).toBe('Schreibweise bei 2 Einträgen geändert. 1 Eintrag lautet inzwischen anders.')
    expect(renamedMessage(3, 0)).toContain('Kein Ort geändert')
    expect(hiddenEntries(1)).toContain('wird nicht geändert')
  })

  it('schlägt in jedem Ortsfeld vorhandene Orte vor', () => {
    const form = renderToStaticMarkup(<PersonForm person={{ ...people[0] }} onSave={later} onClose={none} />)
    // Geburt, Tod und jedes weitere Ereignis.
    expect(form.match(/list="known-places"/g)).toHaveLength(2 + Object.keys(personEventLabels).length)
    const list = renderToStaticMarkup(<PlaceNamesContext value={['Köln', 'Ulm']}><PlaceSuggestions /></PlaceNamesContext>)
    expect(list).toBe('<datalist id="known-places"><option value="Köln"></option><option value="Ulm"></option></datalist>')
    expect(renderToStaticMarkup(<PlaceSuggestions />)).toBe('')
  })
})

describe('Fächer', () => {
  const anna: Person = { id: 'anna', firstName: 'Anna', lastName: 'Ahn', sex: 'F', birthDate: '1910' }
  const clara: Person = { id: 'clara', firstName: 'Clara', lastName: 'Geheim', sex: 'F', birthDate: '1940', private: true }
  const bert: Person = { id: 'bert', firstName: 'Bert', lastName: 'Kind', birthDate: '1970' }
  const child = (fromPersonId: string, toPersonId: string): Relationship =>
    ({ id: fromPersonId + toPersonId, type: 'adoptive_parent_child', fromPersonId, toPersonId, status: 'unknown' })
  const family = { people: [anna, clara, bert], relationships: [child('anna', 'clara'), child('clara', 'bert')] }
  const fan = { ...initialTree, mode: 'fan' as const, steps: 3 }
  const view = (selectedPersonId: string | null, centerId?: string): string => renderToStaticMarkup(
    <TreePage {...family} selectedPersonId={selectedPersonId} state={{ ...fan, centerId }} onState={none} onSelect={none} onOpen={none} onCreate={none} />)
  const printed = (privatePeople: 'exclude' | 'replace' | 'include', centerId = 'bert'): string => renderToStaticMarkup(printPage({
    ...family, selectedPersonId: null, tree: { ...fan, centerId }, settings: { ...defaultSettings, exportPrivatePeople: privatePeople }
  }))

  it('behält die Mitte, wenn eine andere Person ausgewählt ist, und bietet diese dafür an', () => {
    const html = view('clara', 'bert')
    expect(html).toContain('2 von 14 Feldern belegt')
    expect(html).toContain('aria-label="Nr. 1, Bert Kind, * 1970"')
    expect(html).toMatch(/aria-pressed="true" aria-label="Nr\. 3, Clara Geheim, \* 1940, adoptiert"/)
    expect(html).toContain('aria-label="Eltern, 1 von 2 erfasst"')
    expect(html).toContain('<button type="button" class="fan-center">Zur Mitte machen</button>')
    expect(view('bert')).toContain('<button type="button" class="fan-center" disabled="">Zur Mitte machen</button>')
  })

  it('nimmt statt einer gelöschten Mitte die ausgewählte Person und ohne beide den Baum', () => {
    expect(view('clara', 'fehlt')).toContain('Nr. 1, Clara Geheim')
    expect(view(null, 'fehlt')).toContain('Bitte eine Person im Baum auswählen')
  })

  it('hebt mehrfache Vorfahren in jedem ihrer Felder hervor', () => {
    const person = (id: string, sex: 'F' | 'M'): Person => ({ id, firstName: id, lastName: 'Kreis', sex })
    const html = renderToStaticMarkup(<TreePage people={[person('Ahn', 'M'), person('Vater', 'M'), person('Mutter', 'F'), person('Kind', 'F')]}
      relationships={[child('Ahn', 'Vater'), child('Ahn', 'Mutter'), child('Vater', 'Kind'), child('Mutter', 'Kind')]}
      selectedPersonId="Ahn" state={{ ...fan, centerId: 'Kind' }} onState={none} onSelect={none} onOpen={none} onCreate={none} />)
    expect(html.match(/aria-pressed="true" aria-label="Nr\. [46], Ahn Kreis/g)).toHaveLength(2)
    expect(html.match(/class="fan-outline"/g)).toHaveLength(2)
  })

  it('druckt auf ein Blatt und lässt bei privaten Personen auch deren Ahnen weg', () => {
    const without = printed('exclude')
    expect(without).toContain('1 Blatt A4 quer')
    expect(without).toContain('Ahnen von Bert Kind')
    expect(without).toContain('leere Felder')
    expect(without).not.toMatch(/Clara|Geheim|Anna|Größe/)
    expect(printed('replace')).toMatch(/Privat<\/strong>[^]*Anna Ahn/)
    expect(printed('replace')).not.toMatch(/Clara|Geheim/)
    expect(printed('include')).toContain('Clara Geheim')
  })

  it('verrät eine private Person in der Mitte nicht', () => {
    expect(printed('exclude', 'clara')).toContain('Im Ausschnitt bleibt niemand übrig.')
    for (const mode of ['exclude', 'replace'] as const) expect(printed(mode, 'clara')).not.toMatch(/Clara|Geheim/)
  })
})

describe('Hinweis der Demo', () => {
  const hint = (more: object): string => renderToStaticMarkup(
    <DemoHint session={{ demo: true, ...more }} mayLeave={() => true} onStatus={() => undefined} />)

  it('bietet die Auswahl nur bei mehreren Stammbäumen an', () => {
    expect(hint({})).toContain('erfundenen Figuren')
    expect(hint({})).not.toContain('<select')
    const html = hint({ demoTrees: [{ id: 'a', name: 'Mittelerde' }, { id: 'b', name: 'Star Wars' }], demoTree: 'b' })
    expect(html).toContain('<option value="b" selected="">Star Wars</option>')
  })
})

describe('Archive', () => {
  const archive: Repository = {
    id: 'ulm', name: 'Stadtarchiv', address: 'Weinhof 12\nUlm', url: 'https://archiv.example.org/a', notes: 'Nur nach Anmeldung'
  }
  const taufbuch: Source = { id: '1', title: 'Taufbuch', author: 'Pfarramt', repositoryId: 'ulm', callNumber: 'KB 12' }
  const shown = (page: ReactNode, editing = true): string =>
    renderToStaticMarkup(<EditingContext value={editing}>{page}</EditingContext>)

  it('stehen mit Signatur bei der Quelle; gelöschte nicht', () => {
    const html = shown(sourceList([taufbuch], [archive]))
    expect(html).toMatch(/Archiv: <button[^>]*>Stadtarchiv<\/button> · Signatur: KB 12/)
    expect(html).toContain('Archive (1)')
    const gone = shown(sourceList([{ ...taufbuch, repositoryId: undefined }], []))
    expect(gone).toContain('>Signatur: KB 12<')
    expect(gone).not.toContain('Archiv:')
    expect(gone).toContain('Archive (0)')
    expect(shown(sourceList([taufbuch], []), false)).not.toContain('Archive (')
  })

  it('nennen in der Übersicht ihre Quellen und Gelöschte nur, wenn es sie gibt', () => {
    const html = shown(repositoriesPage(2, [archive, { ...repositories[0], id: 'r' }]))
    expect(html).toContain('Archive (2)')
    expect(html).toContain('Weinhof 12, Ulm')
    expect(html).toContain('0 Quellen')
    expect(html).toContain('1 Quelle<')
    expect(html).toContain('Gelöschte Archive (2)')
    expect(shown(repositoriesPage(0, []))).toContain('Noch keine Archive eingetragen.')
    expect(shown(repositoriesPage(0, []))).not.toContain('Gelöschte')
  })

  it('zeigen auf ihrer Seite alle Angaben und nur ihre eigenen Quellen', () => {
    const html = shown(repositoryPage(archive, [taufbuch, { id: '2', title: 'Adressbuch' }]))
    expect(html).toContain('Weinhof 12\nUlm')
    expect(html).toContain('<a class="link-button in-text" href="https://archiv.example.org/a" target="_blank" rel="noopener noreferrer">https://archiv.example.org/a</a>')
    expect(html).toContain('Nur nach Anmeldung')
    expect(html).toContain('Quellen (1)')
    expect(html).toContain('Signatur: KB 12 · Pfarramt · Belege: 0')
    expect(html).not.toContain('Adressbuch')
    expect(shown(repositoryPage(archive, []))).toContain('Keine Quelle nennt dieses Archiv.')
  })

  it.each(['www.example.org', 'javascript:alert(1)', 'data:text/html,x'])('machen %s nicht anklickbar', (url) => {
    const html = shown(repositoryPage({ ...archive, url }, []))
    expect(html).toContain(url)
    expect(html).not.toContain('<a ')
  })

  it('unterscheiden sich in der Auswahl bei gleichem Namen durch die Anschrift', () => {
    const other = { ...archive, id: 'bonn', address: 'Markt 1\nBonn' }
    expect(repositoryLabel(archive, [archive])).toBe('Stadtarchiv')
    expect([archive, other].map((entry) => repositoryLabel(entry, [archive, other]))).toEqual(['Stadtarchiv, Weinhof 12', 'Stadtarchiv, Markt 1'])
  })
})

describe('Beteiligte', () => {
  const karl = named('Karl', 'Beispiel', {
    birthDate: '1901', death: { date: '1970' },
    events: [{ id: 'taufe', type: 'BAPM', date: '1901' }, { id: 'beruf', type: 'OCCU', value: 'Tischler' }]
  })
  const anna = named('Anna', 'Muster', { sex: 'F', birthDate: '1880' })
  const rosa = named('Rosa', 'Beispiel')
  const family = [karl, anna, rosa]
  const marriage: Relationship = {
    id: 'ehe', type: 'partner', fromPersonId: karl.id, toPersonId: rosa.id, status: 'active',
    marriage: { date: '1925' }, events: [{ id: 'aufgebot', type: 'MARB' }]
  }
  const participants: Participant[] = [
    { id: '1', personId: karl.id, fact: 'event', detailId: 'taufe', participantId: anna.id, role: 'godparent', notes: 'Tante' },
    { id: '2', personId: karl.id, fact: 'birth', name: 'Berta Hebamme', role: 'other', roleText: 'Hebamme' },
    { id: '3', personId: karl.id, fact: 'death', name: 'Dr. Muster', role: 'informant' },
    { id: '4', relationshipId: 'ehe', fact: 'marriage', participantId: anna.id, role: 'best_man' },
    { id: '5', relationshipId: 'ehe', fact: 'event', detailId: 'aufgebot', name: 'Otto', role: 'witness' }
  ]
  const around = (page: ReactNode, editing = true, entries = participants): string => renderToStaticMarkup(
    <EditingContext value={editing}>
      <ParticipantsContext value={{
        participants: entries, byEvent: groupByEvent(entries), people: family, relationships: [marriage],
        onOpen: none, onChanged: later, onError: none
      }}>{page}</ParticipantsContext>
    </EditingContext>
  )
  const pageOf = (person: Person): ReactNode => (
    <PersonPage {...(personPage(person) as { props: ComponentProps<typeof PersonPage> }).props} people={family} relationships={[marriage]}>
      {() => null}
    </PersonPage>
  )
  const list = (
    <RelationshipsPage people={family} relationships={[marriage]} state={initialRelationshipList} onState={none} onOpenPerson={none}
      onCreate={none} onEdit={none} onRemove={none} renderDetails={() => null} />
  )
  const plain = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

  it('stehen bei Geburt, Taufe, Tod und Heirat', () => {
    const text = plain(around(pageOf(karl)))
    expect(text).toMatch(/Geburt: 1901 Beteiligte hinzufügen Hebamme: Berta Hebamme /)
    expect(text).toMatch(/Tod: 1970 Beteiligte hinzufügen Meldende Person: Dr\. Muster /)
    expect(text).toMatch(/Taufe: 1901 Beteiligte hinzufügen Patin: Anna Muster \* 1880 Bearbeiten Entfernen Tante /)
    expect(text).toMatch(/verheiratet \(1925\) Heirat Beteiligte hinzufügen Trauzeugin: Anna Muster /)
    expect(plain(around(list))).toMatch(/Heirat .*Trauzeugin: Anna Muster .*Aufgebot .*Zeuge oder Zeugin: Otto /)
  })

  it('verlinken nur Personen mit eigenem Eintrag', () => {
    const html = around(pageOf(karl))
    expect(html).toMatch(/<button[^>]*name-button[^>]*>Anna Muster<\/button>/)
    expect(html).not.toMatch(/<button[^>]*>Berta Hebamme<\/button>/)
  })

  it('haben Knöpfe nur beim Bearbeiten und nicht bei Merkmalen', () => {
    const html = around(pageOf(karl))
    expect(html).toContain('aria-label="Taufe: Beteiligte hinzufügen"')
    expect(html).not.toContain('aria-label="Beruf: Beteiligte hinzufügen"')
    expect(html).toContain('aria-label="Taufe, Anna Muster: Entfernen"')
    expect(around(pageOf(karl), false) + around(list, false)).not.toMatch(/Beteiligte hinzufügen|: Entfernen|: Bearbeiten/)
  })

  it('erscheinen auch an einer Geburt ohne Angaben', () => {
    const entry: Participant = { id: '9', personId: rosa.id, fact: 'birth', participantId: anna.id, role: 'witness' }
    expect(plain(around(pageOf(rosa), false, [entry]))).toMatch(/Angaben Geburt Zeugin: Anna Muster/)
    expect(plain(around(pageOf(rosa), false, []))).not.toContain('Geburt')
    expect(plain(around(pageOf(rosa), true, []))).toContain('Geburt Beteiligte hinzufügen')
  })

  it('lassen Heirat ohne Beteiligte beim Ansehen weg', () => {
    expect(plain(around(list, false, []))).not.toContain('Heirat ')
  })

  it('stehen als Rückverweis bei der beteiligten Person', () => {
    expect(plain(around(pageOf(anna), false))).toMatch(
      /Beteiligt an Ereignissen 1901 Patin bei der Taufe von Karl Beispiel Tante 1925 Trauzeugin bei der Heirat von Karl Beispiel und Rosa Beispiel/)
    expect(plain(around(pageOf(karl), false))).not.toContain('Beteiligt an Ereignissen')
  })

  it('lassen sich als Person oder nur mit Namen eintragen', () => {
    const form = (participant: Participant): string => renderToStaticMarkup(
      <ParticipantForm participant={participant} label="Taufe" onClose={none} data={{
        participants, byEvent: new Map(), people: family, relationships: [marriage], onOpen: none, onChanged: later, onError: none
      }} />)
    const empty = form({ id: '', personId: karl.id, fact: 'birth', role: 'godparent' })
    expect(empty).toMatch(/aria-label="Beteiligte Person suchen".*Oder nur ein Name/)
    expect(empty).toMatch(/<option value="godparent" selected="">/)
    expect(empty).not.toContain('Bezeichnung der Rolle')
    expect(form(participants[0])).not.toContain('Oder nur ein Name')
    expect(form(participants[1])).toMatch(/Bezeichnung der Rolle<input value="Hebamme"/)
    expect(form({ ...participants[0], roleText: 'Taufpatin' })).toMatch(/Bezeichnung der Rolle<input value="Taufpatin"/)
  })

  it('Gelöschtes ist über der Personenliste nur erreichbar, wenn es etwas gibt', () => {
    const { props } = peoplePage() as { props: ComponentProps<typeof PeoplePage> }
    expect(renderToStaticMarkup(<PeoplePage {...props} deletedEventCount={2} />)).toContain('Gelöschte Ereignisse (2)')
    expect(renderToStaticMarkup(<PeoplePage {...props} deletedEventCount={0} />)).not.toContain('Gelöschte Ereignisse')
  })
})

describe('Liste drucken', () => {
  const child = (fromPersonId: string, toPersonId: string): Relationship =>
    ({ id: fromPersonId + toPersonId, type: 'parent_child', fromPersonId, toPersonId, status: 'unknown' })
  const plain = (id: string, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: 'Muster', ...more })
  const family = [
    plain('Kind'), plain('Vater', { sex: 'M', birthDate: '1900', events: [{ id: 'e', type: 'OCCU', value: 'Tischler', notes: 'Meisterbrief' }] }),
    plain('Geheim', { sex: 'F', private: true, birthDate: '1902', notes: 'Verborgenes', birthPlace: 'Versteck' }),
    plain('Oma', { sex: 'F', notes: 'Kannte Lieder' })
  ]
  const links: Relationship[] = [
    child('Geheim', 'Kind'), child('Vater', 'Kind'), child('Oma', 'Geheim'),
    { id: 'ehe', type: 'partner', fromPersonId: 'Vater', toPersonId: 'Geheim', status: 'active', marriage: { date: '1925', place: 'Trauort' },
      notes: 'Ehenotiz', events: [{ id: 'v', type: 'ENGA', place: 'Verlobungsort' }] }
  ]
  const records = {
    sources: [{ id: 'q', title: 'Kirchenbuch' }, { id: 'g', title: 'Geheimakte' }, { id: 'h', title: 'Heiratsregister' }],
    citations: [
      { id: '1', sourceId: 'q', personId: 'Vater', fact: 'birth' as const }, { id: '2', sourceId: 'g', personId: 'Geheim', fact: 'birth' as const },
      { id: '3', sourceId: 'h', relationshipId: 'ehe', fact: 'marriage' as const }
    ]
  }
  const shown = (privatePeople: 'exclude' | 'replace' | 'include', more: Partial<ComponentProps<typeof ListPage>> = {}): string =>
    renderToStaticMarkup(listPage({
      people: family, relationships: links, records, personId: 'Kind', initial: everything,
      settings: { ...defaultSettings, exportPrivatePeople: privatePeople }, ...more
    }))
  /** Nur was auf das Papier kommt. */
  const paper = (html: string): string => html.slice(html.indexOf('<article')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const secrets = /Geheim|1902|Versteck|Verborgenes|1925|Trauort|Ehenotiz|Verlobungsort|Heiratsregister/

  it('zeigt die Ahnenliste mit Nummern, Generationen und allen gewählten Angaben', () => {
    const text = paper(shown('include'))
    expect(text).toMatch(/Ausgangsperson 1 Kind Muster .*Generation 1 – Eltern 2 Vater Muster \* 1900 Beruf: Tischler/)
    expect(text).toMatch(/oo Geheim Muster \* 1902, verheiratet \(1925, Trauort\)/)
    expect(text).toMatch(/3 Geheim Muster \* 1902, Versteck .*Generation 2 – Großeltern 7 Oma Muster Notizen: Kannte Lieder/)
    for (const part of ['Meisterbrief', 'Belege: Geburt: Kirchenbuch', 'Heiratsregister', 'Verlobungsort', 'Ehenotiz']) expect(text).toContain(part)
  })

  it('lässt Ereignisse, Notizen und Belege ohne Häkchen weg', () => {
    const text = paper(shown('include', { initial: { events: false } }))
    expect(text).toContain('verheiratet (1925, Trauort)')
    expect(text).not.toMatch(/Tischler|Meisterbrief|Lieder|Ehenotiz|Verlobungsort|Belege/)
    expect(paper(shown('include', { initial: {} }))).toMatch(/Tischler(?!.*Meisterbrief)/)
  })

  it.each(['ancestors', 'descendants', 'family'] as const)('verrät in der Form „%s“ nichts über Private, auch nicht über Ehe und Belege', (form) => {
    for (const personId of ['Kind', 'Vater', 'Oma']) {
      for (const mode of ['exclude', 'replace'] as const) {
        expect(paper(shown(mode, { personId, initial: { ...everything, form } }))).not.toMatch(secrets)
      }
    }
  })

  it('behält beim Ersetzen die Nummern und beendet beim Weglassen die Linie', () => {
    const replaced = paper(shown('replace'))
    expect(replaced).toMatch(/3 Privat .*7 Oma Muster/)
    const left = shown('exclude')
    expect(paper(left)).not.toMatch(/Privat|Oma/)
    expect(left).toContain('endet die Linie')
  })

  it('nennt eine private Ausgangsperson weder im Titel noch auf dem Papier', () => {
    const left = shown('exclude', { personId: 'Geheim' })
    expect(left).toContain('Die Ausgangsperson ist privat und wird weggelassen.')
    expect(left).not.toContain('<article')
    expect(shown('replace', { personId: 'Geheim' })).toContain('value="Ahnenliste"')
    expect(shown('include', { personId: 'Geheim' })).toContain('value="Ahnenliste von Geheim Muster"')
  })

  it('zeigt Familienblatt und Nachkommen', () => {
    const sheet = shown('include', { personId: 'Vater', initial: { form: 'family' } })
    expect(sheet).not.toContain('Generationen')
    expect(sheet).toContain('value="Familienblatt von Vater Muster und Geheim Muster"')
    expect(paper(sheet)).toMatch(/Eltern: Oma Muster .*oo verheiratet \(1925, Trauort\) .*Kinder 1 Kind Muster/)
    const descendants = shown('include', { personId: 'Oma', initial: { form: 'descendants' } })
    expect(descendants).toContain('<strong>4 Personen</strong>')
    expect(paper(descendants)).toMatch(/1 Oma Muster 1\.1 Geheim Muster .*oo Vater Muster.* 1\.1\.1 Kind Muster/)
  })

  it('macht auch die Familie mit einem privaten Partner erreichbar', () => {
    const more = {
      people: [plain('A'), plain('Offen'), plain('Geheim', { private: true })], personId: 'A', initial: { form: 'family' as const },
      relationships: ['Offen', 'Geheim'].map((id): Relationship =>
        ({ id, type: 'partner', fromPersonId: 'A', toPersonId: id, status: 'active' }))
    }
    const left = shown('exclude', more)
    expect(left).toContain('Private Personen (1)')
    expect(left).toContain('Private Personen fehlen auf dem Familienblatt.')
    expect(left).not.toMatch(/Geheim|mit Offen/)
    const replaced = shown('replace', more)
    expect(replaced).toContain('mit Offen Muster</option>')
    expect(replaced).toContain('mit Privat</option>')
    expect(replaced).not.toContain('fehlen auf dem Familienblatt')
  })

  it('warnt bei Notizen und Belegen vor Namen im Text', () => {
    const warning = 'können private Personen im Text nennen'
    expect(shown('exclude', { initial: {} })).not.toContain(warning)
    expect(shown('exclude', { initial: { notes: true } })).toContain(warning)
    expect(shown('exclude', { initial: { citations: true } })).toContain(warning)
  })

  describe('mit Beteiligten', () => {
    const baptism = { id: 'taufe', type: 'BAPM', date: '1900' }
    const guests = family.map((person) => person.id === 'Vater' ? { ...person, death: { date: '1960' }, events: [baptism] }
      : person.id === 'Geheim' ? { ...person, events: [{ ...baptism, id: 'geheimtaufe' }] } : person)
    const more = {
      people: [...guests, plain('Pate', { sex: 'M' }), plain('Tante', { sex: 'F', private: true })],
      participants: ([
        { personId: 'Vater', fact: 'event', detailId: 'taufe', participantId: 'Pate', role: 'godparent', notes: 'Onkel' },
        { personId: 'Vater', fact: 'event', detailId: 'taufe', participantId: 'Tante', role: 'godparent' },
        { personId: 'Vater', fact: 'birth', name: 'Berta', role: 'other', roleText: 'Hebamme' },
        { personId: 'Vater', fact: 'death', participantId: 'Oma', role: 'informant' },
        { personId: 'Oma', fact: 'birth', name: 'Frieda', role: 'witness' },
        { personId: 'Geheim', fact: 'birth', name: 'Verrat1', role: 'witness' },
        { personId: 'Geheim', fact: 'event', detailId: 'geheimtaufe', participantId: 'Pate', role: 'neighbor' },
        { relationshipId: 'ehe', fact: 'marriage', name: 'Verrat2', role: 'best_man' },
        { relationshipId: 'ehe', fact: 'event', detailId: 'v', name: 'Verrat3', role: 'clergy' }
      ] as Array<Omit<Participant, 'id'>>).map((entry, index): Participant => ({ ...entry, id: String(index) }))
    }
    const ticked = { ...everything, participants: true }

    it('fehlen ohne Häkchen', () => {
      const html = shown('include', { ...more, initial: everything })
      expect(html).toContain('Beteiligte</label>')
      expect(paper(html)).not.toMatch(/Beteiligte|Hebamme|Verrat/)
    })

    it.each(['ancestors', 'descendants', 'family'] as const)('stehen in der Form „%s“ bei ihren Ereignissen', (form) => {
      const text = paper(shown('include', { ...more, personId: 'Vater', initial: { ...ticked, form } }))
      expect(text).toMatch(/\* 1900 Beteiligte bei der Geburt: Berta \(Hebamme\)/)
      expect(text).toMatch(/† 1960 Beteiligte beim Tod: Oma Muster \(Meldende Person\)/)
      expect(text).toMatch(/Taufe: 1900 Beteiligte: Pate Muster \(Pate\), Onkel; Tante Muster \(Patin\)/)
      if (form === 'ancestors') return
      expect(text).toMatch(/verheiratet \(1925, Trauort\) Beteiligte bei der Heirat: Verrat2 \(Trauzeuge oder Trauzeugin\)/)
      expect(text).toMatch(/Verlobung: Verlobungsort Beteiligte: Verrat3 /)
      expect(text).toMatch(/Beteiligte bei der Geburt: Verrat1 /)
    })

    it('nennen Notizen nur mit deren Häkchen und Ereignisse nur, wenn sie gezeigt werden', () => {
      expect(paper(shown('include', { ...more, initial: { ...ticked, notes: false } }))).not.toContain('Onkel')
      const text = paper(shown('include', { ...more, initial: { ...ticked, events: false } }))
      expect(text).toContain('Hebamme')
      expect(text).not.toMatch(/Tante|Verrat3/)
    })

    it('zeigen eine Geburt ohne Angaben', () => {
      expect(paper(shown('include', { ...more, personId: 'Oma', initial: ticked }))).toMatch(/Oma Muster \* Beteiligte bei der Geburt: Frieda/)
    })

    it.each(['ancestors', 'descendants', 'family'] as const)('verraten in der Form „%s“ nichts über Private', (form) => {
      for (const personId of ['Kind', 'Vater', 'Oma']) {
        for (const mode of ['exclude', 'replace'] as const) {
          const text = paper(shown(mode, { ...more, personId, initial: { ...ticked, form } }))
          expect(text).not.toMatch(/Tante|Verrat|Nachbar/)
          expect(text).not.toMatch(secrets)
        }
      }
      expect(paper(shown('replace', { ...more, personId: 'Vater', initial: { ...ticked, form } }))).toContain('Pate Muster (Pate)')
    })

    it('zählen als private Personen, sobald sie auf das Papier kämen', () => {
      const alone = { ...more, people: more.people.map((person) => person.id === 'Geheim' ? { ...person, private: false } : person) }
      const count = 'Private Personen (1)'
      expect(shown('include', { ...alone, initial: ticked })).toContain(count)
      expect(shown('include', { ...alone, initial: everything })).not.toContain('Private Personen (')
      expect(shown('include', { ...alone, initial: { ...ticked, events: false } })).not.toContain('Private Personen (')
    })

    it('weisen auf Namen ohne eigenen Eintrag hin', () => {
      const hint = 'ohne eigenen Eintrag'
      expect(shown('exclude', { ...more, initial: ticked })).toContain(hint)
      expect(shown('exclude', { ...more, initial: everything })).not.toContain(hint)
      expect(shown('exclude', { ...more, participants: more.participants.slice(0, 2), initial: ticked })).not.toContain(hint)
    })
  })

  it('bietet Drucken und PDF nur an, wo es möglich ist', () => {
    expect(shown('include')).toMatch(/Drucken<\/button>.*Als PDF speichern/)
    const browser = shown('include', { desktop: undefined })
    expect(browser).toContain('Drucken</button>')
    expect(browser).not.toContain('Als PDF speichern</button>')
    const phone = shown('include', { desktop: undefined, canPrint: false })
    expect(phone).toContain('Liste anzeigen')
    expect(phone).not.toMatch(/Drucken<\/button>|PDF/)
  })

  it('ist von der Seite einer Person aus erreichbar', () => {
    expect(renderToStaticMarkup(personPage(people[0]))).toMatch(/Nachkommen auflisten<\/button><button[^>]*>\s*Liste drucken/)
  })
})

it('Ein Bild, das bei der Person und zugleich an einem Ereignis hängt, erscheint einmal', () => {
  const media: Media = { id: 'm', title: 'Hochzeitsbild', file: 'bild.png' }
  const links = [{ id: 'l1', mediaId: 'm', personId: 'p' }, { id: 'l2', mediaId: 'm', personId: 'p', fact: 'birth' as const }]
  const markup = renderToStaticMarkup(<MediaOfOwner owner={{ personId: 'p' }} links={links} records={{ media: [media], links }}
    initiallyOpen onChanged={async () => {}} onError={() => {}} />)
  expect(markup).toContain('Medien (1)')
  expect(markup.match(/<p>Hochzeitsbild/g)).toHaveLength(1)
})

describe('Aufgaben', () => {
  const created = '2026-01-01T00:00:00.000Z'
  const pair: Relationship = { id: 'r', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active' }
  const tasks: Task[] = [
    { id: '1', personId: 'a', text: attack, description: attack, createdAt: created },
    { id: '2', relationshipId: 'r', text: 'Trauzeugen suchen', createdAt: created },
    { id: '3', text: 'Kirchenbuch bestellen', doneAt: created, createdAt: created }
  ]
  const owners = [named('Anna', 'Muster', { id: 'a' }), named('Bert', 'Muster', { id: 'b' })]
  const page = (more: Partial<ComponentProps<typeof TasksPage>> = {}): string => renderToStaticMarkup(
    <TasksPage tasks={tasks} people={owners} relationships={[pair]} deletedCount={2} onOpenPerson={() => {}} onShowDeleted={() => {}}
      onChanged={later} onError={() => {}} {...more} />)

  it('zählt die offenen, nennt Person oder beide Partner und klappt Erledigte ein', () => {
    const html = page()
    expect(html).toContain('Aufgaben (2)')
    expect(html).toContain('Gelöschte Aufgaben (2)')
    expect(html).toContain('>Anna Muster</button>')
    expect(html).toContain('>Bert Muster</button>')
    expect(html).toMatch(/<details[^>]*><summary>Erledigt \(1\)<\/summary>.*Kirchenbuch bestellen/)
    expect(html).not.toMatch(/<details[^>]* open/)
    const withoutAttack = html.replaceAll(renderToStaticMarkup(<>{attack}</>), '')
    expect(withoutAttack).not.toContain('<img src=x')
    expect(page({ tasks: [] })).toContain('Noch keine Aufgaben.')
  })

  it('sucht in Text, Beschreibung und Namen', () => {
    const nameOf = (task: Task): string => task.relationshipId ? 'Anna und Bert' : ''
    expect(matchTasks(tasks, 'trauzeugen', nameOf).map(({ id }) => id)).toEqual(['2'])
    expect(matchTasks(tasks, 'bert', nameOf).map(({ id }) => id)).toEqual(['2'])
    expect(matchTasks(tasks, '', nameOf)).toHaveLength(3)
  })

  it('ist von Personen aus erreichbar, auch ohne Personen, aber nicht beim Ansehen', () => {
    const list = (shown: Person[]): ReactNode => (
      <PeoplePage people={shown} relationships={[]} records={{ citations: [], links: [], media: [], allRelationships: [] }} state={initialPeopleList} onState={() => {}} onOpen={() => {}}
        onCreate={() => {}} deletedCount={0} onShowDeleted={() => {}} onStatistics={() => {}} onPlaces={() => {}}
        openTaskCount={2} onTasks={() => {}} />
    )
    expect(renderToStaticMarkup(list(people))).toContain('>Aufgaben (2)</button>')
    expect(renderToStaticMarkup(list([]))).toContain('>Aufgaben (2)</button>')
    expect(renderToStaticMarkup(<EditingContext value={false}>{list(people)}</EditingContext>)).not.toContain('Aufgaben (')
  })

  it('zeigt bei der Person die Aufgaben mit „mit …“ für die Partnerschaft und beim Ansehen nichts', () => {
    const section = (
      <OwnerTasks tasks={tasks.slice(0, 2)} owner={{ personId: 'a' }} ownerOf={(task) => partnerOf(task, 'a', owners, [pair])}
        onChanged={later} onError={() => {}} />
    )
    const html = renderToStaticMarkup(section)
    expect(html).toContain('<h3>Aufgaben</h3>')
    expect(html).toContain('mit Bert Muster')
    expect(html).toContain('Aufgabe hinzufügen')
    const empty = renderToStaticMarkup(<OwnerTasks tasks={[]} owner={{ personId: 'a' }} onChanged={later} onError={() => {}} />)
    expect(empty).toContain('Aufgabe hinzufügen')
    expect(empty).not.toContain('<h3>')
    expect(renderToStaticMarkup(<EditingContext value={false}>{section}</EditingContext>)).toBe('')
  })

  it('stehen auf der Seite der Person über den Angaben', () => {
    const html = renderToStaticMarkup(personPage(people[0], { tasks: <p>HIER</p> }))
    expect(html.indexOf('HIER')).toBeGreaterThan(0)
    expect(html.indexOf('HIER')).toBeLessThan(html.indexOf('>Angaben<'))
  })
})

describe('Als Aufgabe merken', () => {
  const lone = [named('Anna', 'Muster', { id: 'a' })]
  const task = (more: Partial<Task> = {}): Task => ({ id: 't', personId: 'a', text: 'Ohne Geburtsjahr.', createdAt: '', ...more })
  const shown = (tasks: Task[]): ReactNode => (
    <CheckPage people={lone} relationships={[]} allRelationships={[]} checked={[]} tasks={tasks} onRemember={async () => true}
      onChecked={later} onMarkPrivate={async () => true} onOpen={none} />
  )

  it('steht an jedem Hinweis und nennt die Person', () => {
    const html = renderToStaticMarkup(shown([]))
    expect(html).toContain('aria-label="Anna Muster: Als Aufgabe merken"')
    expect(html.match(/>Als Aufgabe merken<\/button>/g)).toHaveLength(html.match(/>Ist in Ordnung<\/button>/g)!.length)
  })

  it('ersetzt den Knopf, solange eine gleiche Aufgabe offen ist', () => {
    const html = renderToStaticMarkup(shown([task()]))
    expect(html.match(/Als Aufgabe gemerkt/g)).toHaveLength(1)
    const done = renderToStaticMarkup(shown([task({ doneAt: '2026-01-01T00:00:00.000Z' })]))
    expect(done).not.toContain('Als Aufgabe gemerkt')
  })

  it('fehlt beim Ansehen', () => {
    expect(renderToStaticMarkup(<EditingContext value={false}>{shown([])}</EditingContext>)).not.toContain('Als Aufgabe')
  })
})

describe('Medien an Belegen und Quellen', () => {
  const deed: Media = { id: 'u', title: 'Taufurkunde', file: 'urkunde.png' }
  const links = [
    { id: 'l1', mediaId: 'u', personId: 'a', citationId: 'z' },
    { id: 'l2', mediaId: 'u', sourceId: 's' }
  ]
  const around = (page: ReactNode, editing = true): string => renderToStaticMarkup(
    <EditingContext value={editing}>
      <MediaContext value={{
        records: { media: [deed], links }, people: [], relationships: [], onOpenPerson: none, onChanged: later, onError: none
      }}>{page}</MediaContext>
    </EditingContext>
  )
  const cited = <Citations owner={{ personId: 'a' }} citations={citations} sources={[{ id: 's', title: 'Kirchenbuch' }]} details={[]}
    onChanged={later} onError={none} />
  const listed = sourceList([{ id: 's', title: 'Kirchenbuch' }], [])

  it('zeigen das Bild an seiner Stelle, mit Hinzufügen und Entfernen', () => {
    for (const page of [cited, listed]) {
      const markup = around(page)
      expect(markup).toContain('aria-label="Taufurkunde vergrößern"')
      expect(markup).toContain('aria-label="Kirchenbuch: Medium hinzufügen"')
      expect(markup).toContain('aria-label="Taufurkunde bei Kirchenbuch entfernen"')
    }
  })

  it('zeigen beim Ansehen nur das Bild', () => {
    for (const page of [cited, listed]) {
      const markup = around(page, false)
      expect(markup).toContain('aria-label="Taufurkunde vergrößern"')
      expect(markup).not.toMatch(/Medium hinzufügen|entfernen/)
    }
  })
})

describe('Medien an Ereignissen', () => {
  const deed: Media = { id: 'u', title: 'Urkunde', file: 'urkunde.png' }
  const eva = named('Eva', 'Muster', { events: [{ id: 'wohnt', type: 'RESI', place: 'Ulm' }] })
  const rosa = named('Rosa', 'Muster')
  const marriage: Relationship = { id: 'ehe', type: 'partner', fromPersonId: eva.id, toPersonId: rosa.id, status: 'active' }
  const at = (id: string, more: Partial<MediaLink>): MediaLink => ({ id, mediaId: 'u', ...more })
  const page = (links: MediaLink[], editing = true): string => renderToStaticMarkup(
    <EditingContext value={editing}>
      <ParticipantsContext value={{
        participants: [], byEvent: groupByEvent([]), people: [eva, rosa], relationships: [marriage],
        onOpen: none, onChanged: later, onError: none
      }}>
        <MediaContext value={{ records: { media: [deed], links }, people: [], relationships: [], onOpenPerson: none, onChanged: later, onError: none }}>
          <PersonPage {...(personPage(eva) as { props: ComponentProps<typeof PersonPage> }).props}
            people={[eva, rosa]} relationships={[marriage]}>{() => null}</PersonPage>
        </MediaContext>
      </ParticipantsContext>
    </EditingContext>
  )

  it('stehen an Geburt, Tod, weiterem Ereignis und Heirat, auch wenn es sonst keine Angabe gibt', () => {
    const markup = page([
      at('1', { personId: eva.id, fact: 'birth' }), at('2', { personId: eva.id, fact: 'death' }),
      at('3', { personId: eva.id, fact: 'event', detailId: 'wohnt' }), at('4', { relationshipId: 'ehe', fact: 'marriage' })
    ])
    expect(markup.match(/aria-label="Urkunde vergrößern"/g)).toHaveLength(4)
    for (const label of ['Geburt', 'Tod', 'Wohnort', 'Heirat']) {
      expect(markup).toContain(`aria-label="Urkunde bei ${label} entfernen"`)
    }
  })

  it('lassen sich auch an einem Ereignis ohne Beteiligte hinzufügen', () => {
    expect(page([])).toContain('aria-label="Wohnort: Medium hinzufügen"')
  })

  it('erscheinen beim Ansehen ohne Knöpfe und ohne leere Zeilen', () => {
    const markup = page([at('4', { relationshipId: 'ehe', fact: 'marriage' })], false)
    expect(markup).toContain('aria-label="Urkunde vergrößern"')
    expect(markup).toContain('Heirat')
    expect(markup).not.toMatch(/Medium hinzufügen|entfernen|Tod|Scheidung/)
  })
})

describe('Großes Bild', () => {
  const photo: Media = { id: 'f', title: 'Gruppenfoto', file: 'foto.png', notes: attack }
  const eva = named('Eva', 'Muster')
  const odd = named(attack, 'Muster', { id: 'x' })
  const region = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
  const links: MediaLink[] = [
    { id: '1', mediaId: 'f', personId: eva.id, region },
    { id: '2', mediaId: 'f', personId: odd.id, region },
    { id: '3', mediaId: 'f', personId: 'verborgen', region }
  ]
  const view = (more: Partial<ComponentProps<typeof MediaViewer>> = {}, editing = true): string => renderToStaticMarkup(
    <EditingContext value={editing}>
      <MediaContext value={{
        records: { media: [photo], links }, people: [eva, odd], relationships: [], onOpenPerson: none,
        onChanged: later, onError: none
      }}><MediaViewer media={photo} url="data:image/png;base64,x" onClose={none} {...more} /></MediaContext>
    </EditingContext>
  )

  it('zeigt die Markierten am Bild und als Liste; Ausgeblendete fehlen', () => {
    const markup = view()
    expect(markup).toContain('left:10%;top:20%;width:30%;height:40%')
    expect(markup.match(/>Eva Muster<\/button>/g)).toHaveLength(2)
    expect(markup.match(/class="mark-box"/g)).toHaveLength(2)
    expect(markup).toContain('Person markieren')
    expect(markup).toContain('aria-label="Markierung von Eva Muster entfernen"')
    expect(markup).toContain('aria-label="Eva Muster vom Bild entfernen"')
    expect(markup).not.toContain('<img src=x')
  })

  it('bietet beim Ansehen und ohne Bild nichts zum Ändern an', () => {
    expect(view({}, false)).not.toMatch(/Person markieren|entfernen/)
    const missing = view({ url: undefined, problem: 'Für diese Datei gibt es keine Vorschau.' })
    expect(missing).toContain('keine Vorschau')
    expect(missing).not.toMatch(/Person markieren|<img/)
  })
})

describe('Bild auswählen im Browser', () => {
  const form = (mayUpload: boolean, media: Media = { id: '', title: '', file: '' }, mayEdit = true): string => renderToStaticMarkup(
    <EditingContext value={mayEdit}><UploadContext value={mayUpload}>
      <MediaForm media={media} onChanged={later} onClose={none} />
    </UploadContext></EditingContext>)

  it('steht beim neuen Medium, wo hochgeladen werden darf', () => {
    expect(form(true)).toContain('Bild auswählen')
    expect(form(true)).toContain('beim Speichern')
    expect(form(false)).not.toContain('Bild auswählen')
  })

  it('gibt es nur auf dem Server, und dort nicht in der Demo', () => {
    expect(canUpload('server', { demo: false, role: 'editor' })).toBe(true)
    expect(canUpload('server', { demo: true })).toBe(false)
    expect(canUpload('desktop', undefined)).toBe(false)
    expect(canUpload('browser', undefined)).toBe(false)
  })

  it('steht in der Hilfe nur, wo hochgeladen werden darf', () => {
    const help = (mayUpload: boolean): string => renderToStaticMarkup(
      <UploadContext value={mayUpload}><HelpPage place="server" sections={[]} onOpenSettings={() => {}} /></UploadContext>)
    expect(help(true)).toContain('Bild auswählen')
    expect(help(false)).not.toContain('Bild auswählen')
  })

  it('fehlt bei einem vorhandenen Medium', () => {
    expect(form(true, { id: 'm', title: 'Urkunde', file: 'a.png' })).not.toContain('Bild auswählen')
  })
})

describe('Konten', () => {
  const account = { id: '1', name: 'Frodo', origin: 'oidc' as const, own: false, role: 'admin' as const, devices: [], aiConnections: 0, readers: 0 }
  const rosie = { ...account, id: '2', name: 'Rosie', origin: 'invited' as const, role: 'viewer' as const }
  const list = <AccountList accounts={[{ ...account, own: true }, rosie]} busy={false} onSignOut={none} onRenew={none} onRemove={none} />

  it('nennt Herkunft, Rolle und alles, was am Konto hängt', () => {
    expect(describeAccount({ ...account, own: true, signedInAt: '2027-01-01T12:00:00.000Z', devices: ['Pixel', 'Laptop'], aiConnections: 1, readers: 2 }))
      .toBe('Frodo (Sie), Anmeldedienst, Verwalten, angemeldet am 01.01.2027, Geräte: 2, KI-Verbindungen: 1, Lesezugänge: 2')
    expect(describeAccount({ ...rosie, usedAt: '2027-01-01' })).toBe('Rosie, Einladung, Ansehen, zuletzt benutzt am 01.01.2027')
    expect(describeAccount({ ...rosie, openUntil: '2027-01-08T12:00:00.000Z' })).toBe('Rosie, Einladung, Ansehen, offene Einladung bis 08.01.2027')
    expect(describeAccount(rosie)).toBe('Rosie, Einladung, Ansehen, Einladung nicht angenommen')
    expect(describeAccount({ ...account, role: undefined })).toBe('Frodo, Anmeldedienst, Rolle erst nach der nächsten Anmeldung bekannt')
  })

  it('bietet je Herkunft die passenden Knöpfe', () => {
    expect([...renderToStaticMarkup(list).matchAll(/aria-label="([^"]*)"/g)].map(([, label]) => label)).toEqual([
      'Frodo überall abmelden', 'Rosie überall abmelden', 'Neue Einladung für Rosie', 'Zugang von Rosie entfernen'
    ])
  })

  it('sagt vor dem Abmelden, was es je nach Konto bedeutet', () => {
    expect(signOutQuestion(account)).toContain('kann sich sofort neu anmelden')
    expect(signOutQuestion(account)).not.toContain('Lesezugänge')
    expect(signOutQuestion({ ...account, readers: 1 })).toContain('Lesezugänge für Programme bleiben bestehen.')
    expect(signOutQuestion({ ...account, own: true })).toContain('Dieser Browser bleibt angemeldet.')
    expect(signOutQuestion(rosie)).toContain('braucht es eine neue Einladung')
    expect(devicesQuestion(['Pixel', 'Laptop'])).toContain('„Pixel“, „Laptop“')
    expect(devicesQuestion(['Pixel'])).toContain('„Abbrechen“ lässt sie verbunden')
  })
})
