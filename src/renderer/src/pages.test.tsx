import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { citableDetails, partnerEventLabels, personEventLabels } from '../../shared/details'
import { emptyFilter } from '../../shared/person-search'
import { defaultSettings } from '../../shared/settings'
import type { Citation, Media, MediaRecords, MatchPartner, MatchStatus, OpenConflict, Person, Relationship, ServerAiStatus, Source, SyncStatus } from '../../shared/types'
import { AiAccessPanel, ProposalContent, ProposalList, ProposalNotice, setupEntry } from './AiAccess'
import { App } from './App'
import { BackupPanel } from './BackupPanel'
import { ConflictList } from './ConflictsPage'
import { DeletedPage } from './DeletedPage'
import { ExportPanel } from './ExportPanel'
import { HelpPage } from './HelpPage'
import { ImportPanel } from './ImportPanel'
import { MatchNotice, MatchPanel, describeDuration } from './MatchPanel'
import { DemoHint } from './DemoHint'
import { MatchDataSummary, MatchEntryView } from './MatchDataPage'
import { PartnerCard } from './MatchesPage'
import { MediaList, MediaOfOwner } from './Media'
import { initialPeopleList, PeoplePage } from './PeoplePage'
import { MergePage } from './MergePage'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { PersonSearch } from './PersonSearch'
import { PrintPage } from './PrintPage'
import { RelationshipPanel } from './RelationshipPanel'
import { initialRelationshipList, RelationshipsPage } from './RelationshipsPage'
import { GuestAccessPanel } from './GuestAccessPanel'
import { ServerAiView } from './ServerAiPanel'
import { canEdit, canManage, EditingContext } from './permissions'
import { SectionRows, SettingsPage } from './SettingsPage'
import { ExportDefaultsPanel, LogPanel, StoragePanel } from './SettingsPanels'
import { sectionGroups, type SectionContext, type SectionGroup, type SectionSources, type SettingsSection } from './settings-sections'
import { Citations, SourceList } from './Sources'
import { DeviceAccessPanel } from './DeviceAccessPanel'
import { InvitationPanel } from './InvitationPanel'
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

const desktopPrinter = { print: async () => true, savePdf: async () => null }
const printPage = (more: Partial<ComponentProps<typeof PrintPage>> = {}): ReactNode => (
  <PrintPage people={people} relationships={relationships} tree={initialTree} selectedPersonId="a" settings={defaultSettings}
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

const serverAi = (isManager: boolean, status: Partial<ServerAiStatus> = {}) => (
  <ServerAiView isManager={isManager} busy={false} onEnable={none} onDisable={none} onRemove={none} onCopy={none}
    status={{ enabled: true, url: 'https://familie.example.org/mcp', connections: [], ...status }} />
)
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
  ['Beziehungsformular', <RelationshipPanel people={people} relationships={relationships} relationship={partner} onSave={none} onClose={none} />],
  ['Neue Beziehung', (
    <RelationshipPanel people={people} relationships={relationships} initial={{ type: 'parent_child', fromPersonId: 'a' }} onSave={none} onClose={none} />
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
  ['KI-Zugang des Servers', serverAi(true, { url: attack, connections: [{ ...connection, id: attack, account: attack, dormant: true }] })],
  ['Personenabgleich mit Fehler', matchPanel({ keyHost: attack, exchangeHost: attack, problem: attack })],
  ['Treffer aus dem Personenabgleich', partnerCard({ allowed: true, contact: attack })],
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
  it.each<[string, ReactNode]>([
    ['Person', <PersonForm person={people[0]} onSave={later} onClose={none} />],
    ['Beziehung', <RelationshipPanel people={people} relationships={relationships} onSave={none} onClose={none} />]
  ])('bietet Speichern und Abbrechen oben und unten: %s', (_, page) => {
    const html = renderToStaticMarkup(page)
    expect(html.match(/>Speichern</g)).toHaveLength(2)
    expect(html.match(/>Abbrechen</g)).toHaveLength(2)
    expect(html.indexOf('>Speichern<')).toBeLessThan(html.indexOf('form-grid'))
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
    ['Sicherung', <BackupPanel onStatus={none} onRestored={later} />, 'Sicherung'],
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
    ['Lesezugang', <GuestAccessPanel livingCount={3} onShowLiving={none} />, 'ohne erfassten Tod: 3'],
    ['Zugänge auf dem Server', <DeviceAccessPanel onOpenInvitations={none} />, 'QR-Code anlegen'],
    ['Einladungen', <InvitationPanel />, 'Einladung erstellen'],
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
    const help = renderToStaticMarkup(<EditingContext value={false}>{helpPage('server', [], false)}</EditingContext>)
    expect(help).toContain('aber nicht ändern')
    expect(help).not.toMatch(/Erste Schritte|Beziehungen ändern|Zusammenführen|Gelöschtes/)
  })
})

describe('Übersicht der Einstellungen', () => {
  const rows = (more: Partial<SectionSources>): string => renderToStaticMarkup(
    <SectionRows groups={sectionGroups(serverContext)} place="server" onOpen={none} sources={{
      settings: defaultSettings, match: null, ai: null, storage: undefined, access: 'failed', invited: [], guest: undefined,
      serverAi: null, sync: { ...syncStatus, otherDevices: [1, 2].map((id) => ({ id: `${id}`, name: 'Laptop' })) }, ...more
    }} />)

  it('nennt je Bereich Namen und Zustand, auch wenn eine Abfrage scheitert', () => {
    const html = rows({})
    const texts = [...html.matchAll(/<button[^]*?<\/button>/g)].map(([row]) => row.replace(/<[^>]*>/g, '').replace('›', '').trim())
    expect(texts).toEqual([
      'Geräteabgleich Aktiv, andere Geräte: 2', 'Geräte verbinden Zustand nicht verfügbar',
      'Verwandte und Bekannte einladen Noch niemand eingeladen', 'Lesezugang mit Passwort',
      'Vorgaben für den Export GEDCOM 7.0, private Personen weglassen'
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
    ['Geräte verbinden', <DeviceAccessPanel onOpenInvitations={none} />],
    ['Verwandte und Bekannte einladen', <InvitationPanel />],
    ['Lesezugang mit Passwort', <GuestAccessPanel livingCount={0} onShowLiving={none} />],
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
    expect(buttons(helpPage('server', ['sync', 'access', 'invite', 'guest', 'ai', 'export']))).toEqual([
      'Einstellungen → Geräteabgleich', 'Geräte verbinden', 'Verwandte und Bekannte einladen', 'Einstellungen'
    ])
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
    const page = <DeviceAccessPanel onOpenInvitations={none} />
    expect(text(page)).toContain('Verwandte und Bekannte laden Sie unter Verwandte und Bekannte einladen ein.')
    expect(buttons(page)).toContain('Verwandte und Bekannte einladen')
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
