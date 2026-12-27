import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { citableDetails, partnerEventLabels, personEventLabels } from '../../shared/details'
import { emptyFilter } from '../../shared/person-search'
import { defaultSettings } from '../../shared/settings'
import type { Citation, Media, MediaRecords, OpenConflict, Person, Relationship, Source, SyncStatus } from '../../shared/types'
import { AiAccessPanel, ProposalContent, ProposalList, ProposalNotice, setupEntry } from './AiAccess'
import { App } from './App'
import { BackupPanel } from './BackupPanel'
import { ConflictList } from './ConflictsPage'
import { DeletedPage } from './DeletedPage'
import { ExportPanel } from './ExportPanel'
import { HelpPage } from './HelpPage'
import { ImportPanel } from './ImportPanel'
import { MediaList, MediaOfOwner } from './Media'
import { initialPeopleList, PeoplePage } from './PeoplePage'
import { MergePage } from './MergePage'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { PersonSearch } from './PersonSearch'
import { RelationshipPanel } from './RelationshipPanel'
import { initialRelationshipList, RelationshipsPage } from './RelationshipsPage'
import { GuestAccessPanel } from './GuestAccessPanel'
import { canEdit, canManage, EditingContext } from './permissions'
import { SettingsPage } from './SettingsPage'
import { Citations, SourceList } from './Sources'
import { DeviceAccessPanel } from './DeviceAccessPanel'
import { SyncPanel, SyncQuestion } from './SyncPanel'
import { initialTree, TreePage } from './TreePage'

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
  { id: 's', title: attack, author: attack, publication: attack, abbreviation: attack, text: attack, notes: attack }
]
const citations: Citation[] = [
  { id: 'z', sourceId: 's', personId: 'a', fact: 'birth', page: attack, date: attack, text: attack, quality: 3, notes: attack }
]
const media: Media[] = [{ id: 'm', title: attack, file: attack, format: attack, notes: attack }]
const mediaRecords: MediaRecords = {
  media, links: [{ id: 'l', mediaId: 'm', personId: 'a' }, { id: 'l2', mediaId: 'm', relationshipId: 'p' }], folder: attack
}
const none = (): void => {}
const later = async (): Promise<void> => {}

const personPage = (shown: Person): ReactNode => (
  <PersonPage person={shown} people={people} relationships={relationships} onOpen={none} onEdit={none} onDelete={none}
    onShowInTree={none} onShowBranch={none} onAddRelationship={none} onEditRelationship={none}>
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
    onCreate={none} deletedCount={1} onShowDeleted={none} />
)
const treePage = (state = initialTree, selected: string | null = 'a'): ReactNode => (
  <TreePage people={people} relationships={relationships} selectedPersonId={selected} state={state} onState={none}
    onSelect={none} onOpen={none} onCreate={none} onImport={none} />
)

const syncStatus: SyncStatus = {
  state: 'ready', folder: attack, checkedAt: '2026-12-24T10:00:00.000Z', incoming: 1, waiting: 1, open: 1,
  otherDevices: [{ id: attack, name: attack, seenAt: '2026-12-25' }], message: attack
}
const syncPanel = (status: Partial<SyncStatus>, place: 'desktop' | 'server' = 'desktop'): ReactNode => (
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

const proposal = { id: 'k', title: attack, receivedAt: '2026-12-26T10:00:00.000Z', people: 1, relationships: 1 }

const pages: Array<[string, ReactNode]> = [
  ['Stammbaum', treePage()],
  ['Stammbaum mit Vorfahren', treePage({ ...initialTree, mode: 'ancestors' }, 'c')],
  ['Stammbaum mit ausgeblendetem Zweig', treePage({ ...initialTree, collapsedRootId: 'a' })],
  ['Personenliste', peoplePage()],
  ['Personenliste mit Filtern', peoplePage({
    ...initialPeopleList, showFilters: true,
    filter: { ...emptyFilter, lastName: attack, birthPlace: attack, branch: { personId: 'a', direction: 'descendants' } }
  })],
  ['Person', personPage(people[0])],
  ['Person mit Eltern', personPage(people[2])],
  ['Zweite Person auswählen', mergePage()],
  ['Personen vergleichen', mergePage(person('b', { firstName: `${attack}2`, birthDate: `1901 ${attack}` }))],
  ['Personenformular', <PersonForm person={people[0]} onSave={later} onClose={none} />],
  ['Beziehungen', (
    <RelationshipsPage people={people} relationships={relationships} state={initialRelationshipList} onState={none}
      onOpenPerson={none} onCreate={none} onEdit={none} onRemove={none} renderDetails={(relationship) => (
        <Citations owner={{ relationshipId: relationship.id }} citations={citations} sources={sources}
          details={citableDetails(relationship)} onChanged={later} onError={none} />
      )} />
  )],
  ['Beziehungsformular', <RelationshipPanel people={people} relationship={partner} onSave={none} onClose={none} />],
  ['Neue Beziehung', (
    <RelationshipPanel people={people} initial={{ type: 'parent_child', fromPersonId: 'a' }} onSave={none} onClose={none} />
  )],
  ['Quellen', (
    <SourceList sources={sources} citations={citations} deletedCount={1} onShowDeleted={none} onChanged={later} onError={none} />
  )],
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
  ['Hinweis auf einen KI-Vorschlag', <ProposalNotice proposal={proposal} onOpen={none} onPostpone={none} />],
  ['KI-Vorschläge', <ProposalList proposals={[proposal]} disabled={false} onCheck={none} onDiscard={none} />],
  ['Inhalt eines KI-Vorschlags', (
    <ProposalContent proposal={{
      title: attack, source: attack, people: [{ id: attack, name: attack, lines: [attack] }], relationships: [attack]
    }} />
  )],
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
    ['Sicherung', <BackupPanel onStatus={none} onRestored={later} />, 'Sicherung'],
    ['Import', <ImportPanel place="desktop" onStatus={none} onImported={later} />, 'GEDCOM-Datei importieren'],
    ['Export', (
      <ExportPanel people={people} settings={{ ...defaultSettings, exportPrivatePeople: 'include' }} onStatus={none} />
    ), 'als privat gekennzeichnete Personen werden mit allen Angaben exportiert'],
    ['Einstellungen', (
      <SettingsPage settings={defaultSettings} place="desktop" onChange={none} onStatus={none} onDataChanged={later} />
    ), 'Einstellungen'],
    ['Geräteabgleich beim Start', (
      <SyncPanel place="desktop" status={null} peopleCount={0} onRun={later} onStatusChange={none} onStatus={none}
        onReplace={(action) => action()} />
    ), 'wird geprüft'],
    ['Geräteabgleich vor dem Einrichten', syncPanel({ state: 'off', wasSynced: true }), 'aus einem früheren Abgleich'],
    ['Geräteabgleich mit einem Server', syncPanel({ state: 'off' }), 'Mit Server verbinden'],
    ['Geräteabgleich mit widerrufenem Zugang', syncPanel({ state: 'unreachable', folder: 'https://baum.example/abgleich/' }),
      'Verbindung erneuern'],
    ['Geräteabgleich auf dem Server', syncPanel({ state: 'off' }, 'server'), 'übernimmt der Server von selbst'],
    ['Einstellungen auf dem Server', (
      <SettingsPage settings={defaultSettings} place="server" onChange={none} onStatus={none} onDataChanged={later}>
        {syncPanel({ state: 'off' }, 'server')}
      </SettingsPage>
    ), 'Geräteabgleich</h3>'],
    ['KI-Zugang mit direktem Ändern', <AiAccessPanel status={{ enabled: true, canWrite: true, proposals: [] }} onStatusChange={none} />, 'checked=""'],
    ['KI-Zugang, ausgeschaltet', <AiAccessPanel status={{ enabled: false, proposals: [] }} onStatusChange={none} />, 'Einschalten'],
    ['KI-Zugang, eingeschaltet', (
      <AiAccessPanel status={{ enabled: true, url: 'http://127.0.0.1:47821/mcp', proposals: [] }} onStatusChange={none} />
    ), 'Neuen Schlüssel anlegen'],
    ['KI-Zugang mit belegter Adresse', (
      <AiAccessPanel status={{ enabled: true, problem: 'Adresse belegt', proposals: [] }} onStatusChange={none} />
    ), 'Adresse belegt'],
    ['Lesezugang', <GuestAccessPanel livingCount={3} onShowLiving={none} />, 'ohne erfassten Tod: 3'],
    ['Zugänge auf dem Server', <DeviceAccessPanel />, 'Verbindungscode anlegen'],
    ['Zusammenführen mit Widerspruch', mergePage(person('b', { birthDate: '1901' })), 'Noch zu wählen: Geburtsdatum'],
    ['Angaben prüfen ohne private Personen', conflictList(true), 'weil sie private Personen betreffen: 1'],
    ['Hilfe', <HelpPage place="desktop" />, 'Hilfe'],
    ['Hilfe im Browser', <HelpPage place="browser" />, 'Hilfe'],
    ['Hilfe auf dem Server', <HelpPage place="server" />, 'Hilfe'],
    ['App beim Start', <App />, 'Daten werden geladen']
  ])('%s', (_name, page, expected) => {
    expect(renderToStaticMarkup(page)).toContain(expected)
  })
})

describe('Seiten auf dem Server ohne die Rolle „Verwalten“', () => {
  it('zeigen nichts zu Import, Export, Sicherung und Verbindungscodes', () => {
    const help = (canManage: boolean): string => renderToStaticMarkup(<HelpPage place="server" canManage={canManage} />)
    expect(help(true)).toMatch(/GEDCOM weitergeben[^]*Daten sichern/)
    expect(help(false)).not.toMatch(/GEDCOM weitergeben|Daten sichern|Verbindungscode/)
    const settings = (canExport: boolean): string => renderToStaticMarkup(
      <SettingsPage settings={defaultSettings} place="server" canExport={canExport} onChange={none} onStatus={none}
        onDataChanged={later} />)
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
        onState={none} onOpen={none} onCreate={none} deletedCount={0} onShowDeleted={none} />],
      ['Beziehungen', <RelationshipsPage people={people} relationships={relationships} state={initialRelationshipList}
        onState={none} onOpenPerson={none} onCreate={none} onEdit={none} onRemove={none} renderDetails={() => null} />],
      ['Quellen', <SourceList sources={sources} citations={citations} deletedCount={0} onShowDeleted={none}
        onChanged={later} onError={none} />],
      ['Medien', <MediaList records={mediaRecords} people={people} deletedCount={0} onShowDeleted={none} onChanged={later}
        onError={none} onOpenPerson={none} />],
      ['Leerer Stammbaum', <TreePage people={[]} relationships={[]} selectedPersonId={null} state={initialTree} onState={none}
        onSelect={none} onOpen={none} onCreate={none} />]
    ]
    for (const [name, page] of shown) {
      expect(renderToStaticMarkup(page), name).toMatch(changing)
      expect(renderToStaticMarkup(<EditingContext value={false}>{page}</EditingContext>), name).not.toMatch(changing)
    }
    const help = renderToStaticMarkup(<EditingContext value={false}><HelpPage place="server" canManage={false} /></EditingContext>)
    expect(help).toContain('aber nicht ändern')
    expect(help).not.toMatch(/Erste Schritte|Beziehungen ändern|Zusammenführen|Gelöschtes/)
  })
})

describe('Eintrag für das KI-Programm', () => {
  const server = { url: 'http://127.0.0.1:47821/mcp', headers: { Authorization: 'Bearer abc' } }

  it.each([['general' as const, server], ['claude-code' as const, { type: 'http', ...server }]])('%s', (program, expected) => {
    expect(JSON.parse(setupEntry(program, server.url, 'abc'))).toEqual({ mcpServers: { 'ancestry-bonsai': expected } })
  })
})
