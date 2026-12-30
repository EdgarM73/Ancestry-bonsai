# Einstellungen als Übersicht mit Unterseiten: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Die Einstellungen beginnen mit einer kurzen Übersicht samt Zustand je Bereich, und jeder Bereich hat eine eigene Seite, auf die Hilfe und Hinweise verlinken.

**Aufbau:** Eine reine Datei legt fest, welche Bereiche es wo gibt und wie ihr Zustand heißt. Die Übersicht zeigt daraus Zeilen. Die Unterseiten sind Teil der vorhandenen `View` in `App.tsx` und zeigen die heutigen Bereiche.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`

**Entwurf:** [Konzept-Einstellungen.md](Konzept-Einstellungen.md). Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Eigener Branch `einstellungen-uebersicht` in einem eigenen Worktree neben dem Projektordner, denn dort arbeiten auch andere Sitzungen. Nur eigene Dateien namentlich committen. Kein Push, kein Merge ohne Auftrag.
- Keine neue Abhängigkeit. `src/server`, `src/main`, Rechte und gespeicherte Einstellungen bleiben unverändert.
- Die Bereiche behalten ihre Namen wörtlich, auf dem Desktop „KI-Zugang (MCP)“, auf dem Server „KI-Zugang“.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch. Farben, Abstände und Rahmen nur wie in den vorhandenen Regeln von `styles.css`.
- Erklärtexte werden nicht gekürzt, Exportvorgaben und Gerätelisten bleiben.
- Nach jeder Aufgabe müssen `npx vitest run src/renderer` und `npx tsc --noEmit -p tsconfig.web.json` fehlerfrei sein.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| KI-Zugang auf dem Server, solange die Antwort fehlt | Die Zeile erscheint erst mit der Antwort | Unter der Besucheradresse gibt es den Bereich nicht. Eingeladene sähen sonst kurz eine Zeile, die wieder verschwindet |
| Zustand von Geräteabgleich, Personenabgleich und KI-Zugang (MCP) nicht abrufbar | Der Platz bleibt leer, statt „Zustand nicht verfügbar“ | Diese drei kommen aus laufenden Abfragen der App, die es von selbst erneut versuchen und Fehler heute nicht weitergeben |
| Überschriften | Der Name steht einmal, als `h2` über der Karte. Zwischenüberschriften der Bereiche werden von `h4` zu `h3` | So machen es Hilfe, Treffer und „Angaben prüfen“; sonst stünde der Name doppelt |
| Link in der Hilfe zu einem Bereich, den es hier nicht gibt, etwa in der Demo | bleibt Text | Ein Link ins Leere hilft niemandem |
| Unterseite, die es hier nicht gibt | zeigt die Übersicht | kommt nur durch Programmfehler vor |
| Übersicht erneut geöffnet | Gemerkt wird nur, dass es den KI-Zugang des Servers gibt, nie ein Zustand | Sonst wäre die Übersicht nach „Zurück“ kurz niedriger und die Stelle verloren |
| Aufgeklappte Hilfethemen | bleiben offen, bis die App neu lädt | „Zurück“ nach einem Link führt so an dieselbe Stelle |

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/renderer/src/settings-sections.ts` (neu) | Bereiche, Gruppen, Sichtbarkeit, Zustandstexte; ohne React |
| `src/renderer/src/settings-sections.test.ts` (neu) | Tests dazu |
| `src/renderer/src/useSectionSources.ts` (neu) | fragt beim Öffnen der Übersicht die fehlenden Zustände ab |
| `src/renderer/src/SettingsPage.tsx` | nur noch Übersicht: Darstellung, Datenschutz, Zeilen, Version |
| `src/renderer/src/SettingsPanels.tsx` (neu) | Exportvorgaben, Speicherorte und Protokoll, unverändert aus `SettingsPage.tsx` |
| `SyncPanel`, `DeviceAccessPanel`, `InvitationPanel`, `GuestAccessPanel`, `ServerAiPanel`, `MatchPanel`, `AiAccess` | Überschriften, zwei Verweise |
| `App.tsx`, `HelpPage.tsx`, `styles.css`, `pages.test.tsx` | Unterseiten, Links, Aussehen, Tests |

## Muster, an die sich die Seiten halten

Gelesen am 30.12.2026. Vorbild ist die Hilfe, die nächste Seite aus Titel und Karten.

- [ ] Seite: `div` mit eigener Klasse, darin `h2`, dann Karten; wie Hilfe, Treffer und „Angaben prüfen“
- [ ] Karte: `section.card` mit `aria-labelledby`, höchstens 760 px breit über `.settings-page .card`
- [ ] Zurück: nur der vorhandene Knopf „← Zurück“ im Kopf, kein zweiter
- [ ] Liste: `ul` mit `li`, Trennlinie `#dbe5de`; Nebentext `#4a6358` wie `.hint`
- [ ] Dringender Zustand: Klasse `field-error`
- [ ] Link im Text: `button.link-button`
- [ ] Umbruch für das Handy bei 767 px, Zeilen mindestens 44 px hoch
- [ ] Nicht aus der Hilfe übernehmen: `details` und `summary`

## Worauf die Prüfung am Ende achten soll

1. Eine der vier Serverabfragen scheitert: Nur diese Zeile zeigt „Zustand nicht verfügbar“ (Aufgabe 2).
2. Eingeladene unter der Besucheradresse: keine Zeile „KI-Zugang“ und keine leere Gruppe (Aufgabe 1).
3. Demo: nur „Vorgaben für den Export“, und die Hilfe verlinkt keine fehlenden Bereiche (Aufgaben 1 und 4).
4. Während eines Hochladens beim Personenabgleich steht „Wird hochgeladen“ auch dann, wenn das vorige Hochladen offen blieb (Aufgabe 1).
5. Eine Vorleseausgabe trennt Name und Zustand, statt „GeräteabgleichAktiv“ zu lesen (Aufgabe 2).

---

### Aufgabe 1: Bereiche und Zustände festlegen

**Dateien:** neu `settings-sections.ts`, `settings-sections.test.ts`

**Liefert:**

```ts
export type SettingsSection = 'sync' | 'access' | 'invite' | 'guest' | 'match' | 'ai' | 'export' | 'storage' | 'log'
export interface SectionContext { place: Place; phone: boolean; isManager: boolean; hasAccount: boolean; demo: boolean }
export interface SectionGroup { title: string; sections: SettingsSection[] }
/** undefined: noch unterwegs. */
export type Loaded<T> = T | 'failed' | undefined
export interface SectionSources {
  settings: AppSettings
  sync: SyncStatus | null
  match: MatchStatus | null
  ai: AiAccessStatus | null
  storage: Loaded<StorageInfo>
  access: Loaded<DeviceAccess[]>
  invited: Loaded<InvitedAccount[]>
  guest: Loaded<GuestAccessStatus>
  /** null: Unter dieser Adresse gibt es den Bereich nicht. */
  serverAi: Loaded<ServerAiStatus | null>
}
export interface SectionState { text: string; urgent?: boolean }
export function sectionTitle(section: SettingsSection, place: Place): string
export function sectionGroups(context: SectionContext): SectionGroup[]
/** Lässt den KI-Zugang des Servers weg, bis feststeht, dass es ihn gibt. */
export function shownGroups(groups: SectionGroup[], place: Place, serverAi: SectionSources['serverAi']): SectionGroup[]
export function describeSection(section: SettingsSection, place: Place, sources: SectionSources): SectionState | undefined
```

`Place` nur als Typ einführen, damit der Test ohne Browser läuft.

- [ ] **Schritt 1: Test für die Sichtbarkeit schreiben.** `sections(context)` ist im Test `sectionGroups(context).map(({ title, sections }) => [title, ...sections])`; Vorgabe `{ place: 'server', phone: false, isManager: true, hasAccount: true, demo: false }`.

```ts
const own = 'Eigene Geräte', others = 'Personen und Programme', data = 'Daten'
it.each<[string, Partial<SectionContext>, string[][]]>([
  ['Desktop', { place: 'desktop', hasAccount: false }, [[own, 'sync'], [others, 'match', 'ai'], [data, 'export', 'storage', 'log']]],
  ['Server, Verwalten', {}, [[own, 'sync', 'access'], [others, 'invite', 'guest', 'ai'], [data, 'export']]],
  ['Server, Bearbeiten und Ansehen', { isManager: false }, [[others, 'ai']]],
  ['Android-App', { place: 'browser', phone: true, hasAccount: false }, [[own, 'sync'], [data, 'export']]],
  ['Browser', { place: 'browser', hasAccount: false }, [[data, 'export']]],
  ['Demo', { hasAccount: false, demo: true }, [[data, 'export']]]
])('%s', (_name, more, expected) => expect(sections({ ...base, ...more })).toEqual(expected))
```

- [ ] **Schritt 2: Test für `shownGroups` und `sectionTitle` schreiben.** Mit `[{ title: others, sections: ['ai'] }]` und `place: 'server'`: `null` und `undefined` ergeben `[]`; `'failed'` und ein Status lassen die Gruppe stehen. Mit `place: 'desktop'` bleibt sie auch bei `undefined`. `sectionTitle('ai', 'desktop')` ist „KI-Zugang (MCP)“, `sectionTitle('ai', 'server')` „KI-Zugang“.
- [ ] **Schritt 3: Test für die Zustände schreiben.** Als `it.each` über Bereich, Ort, Quellen und erwartetes Ergebnis:

| Bereich | Quelle | Erwartet (`!` = `urgent: true`) |
|---|---|---|
| sync | `null` | `undefined` |
| sync | `off` | „Nicht eingerichtet“ |
| sync | `ready`, 2 Geräte / keine | „Aktiv, andere Geräte: 2“ / „Aktiv, andere Geräte: 0“ |
| sync | `unreachable` | „Nicht erreichbar“ |
| sync | `locked` / `update` | „Kennwort nötig“ ! / „Aktualisierung nötig“ ! |
| sync | `diverged`, `replaced`, `outdated`, `error` | „Angehalten“ ! |
| access | 3 / 0 Einträge | „Zugänge: 3“ / „Noch keine Zugänge“ |
| invite | 3 / 0 Einträge | „Eingeladen: 3“ / „Noch niemand eingeladen“ |
| guest | an / aus | „Eingeschaltet“ / „Ausgeschaltet“ |
| match | `progress` gesetzt, auch mit `unsent` | „Wird hochgeladen“ |
| match | `locked`, `broken`, `unsent`, `withdrawn: 1` (`problem` allein nach der Prüfung am Ende gestrichen) | „Bitte prüfen“ ! |
| match | `off` / `ready` ohne `uploadedAt` / mit, 2 Treffer | „Keine Teilnahme“ / „Noch nichts hochgeladen“ / „Treffer: 2“ |
| ai, Desktop | `problem` | „Bitte prüfen“ ! |
| ai, Desktop | an / an mit `canWrite` / aus | „Eingeschaltet“ / „Eingeschaltet, darf direkt ändern“ / „Ausgeschaltet“ |
| ai, Server | an, 2 Verbindungen / aus | „Eingeschaltet, Verbindungen: 2“ / „Ausgeschaltet“ |
| export | 7.0 mit `exclude` / 5.5.1 mit `replace` / 7.0 mit `include` | „GEDCOM 7.0, private Personen weglassen“ / „GEDCOM 5.5.1, private Personen durch „Privat“ ersetzen“ / „GEDCOM 7.0, private Personen mit allen Angaben“ |
| storage | `portable` / `customFolder` / sonst | „Portable Version“ / „Eigener Ordner“ / „Standardordner“ |
| log | `all` / `errors` / `off` | „Ausführlich“ / „Nur Fehler“ / „Aus“ |
| access, invite, guest, storage, ai (Server) | `'failed'` | „Zustand nicht verfügbar“, nicht dringend |
| dieselben | `undefined` | `undefined` |

- [ ] **Schritt 4:** `npx vitest run src/renderer/src/settings-sections.test.ts` schlägt fehl, weil das Modul fehlt.
- [ ] **Schritt 5: Modul umsetzen.** Beim Personenabgleich gilt die Reihenfolge der Tabelle. Leere Gruppen entfallen in beiden Funktionen.
- [ ] **Schritt 6:** Derselbe Befehl besteht.
- [ ] **Schritt 7: Commit** `Describe the settings sections and their state`

### Aufgabe 2: Übersicht bauen

**Dateien:** neu `useSectionSources.ts`, `SettingsPanels.tsx`; geändert `SettingsPage.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx`

**Benutzt:** alles aus Aufgabe 1. **Liefert:**

```ts
// useSectionSources.ts
export type FetchedSources = Pick<SectionSources, 'storage' | 'access' | 'invited' | 'guest' | 'serverAi'>
export function useSectionSources(sections: SettingsSection[], place: Place): FetchedSources

// SettingsPage.tsx
export interface SectionRowsProps {
  groups: SectionGroup[]; place: Place; sources: SectionSources; onOpen: (section: SettingsSection) => void
}
export function SectionRows(props: SectionRowsProps): ReactNode
interface SettingsPageProps {
  settings: AppSettings; place: Place; groups: SectionGroup[]
  sync: SyncStatus | null; match: MatchStatus | null; ai: AiAccessStatus | null
  onChange: (settings: AppSettings) => void; onOpen: (section: SettingsSection) => void
}

// SettingsPanels.tsx
export function ExportDefaultsPanel(props: { settings: AppSettings; onChange: (settings: AppSettings) => void })
export function StoragePanel(props: { onStatus: (status: string) => void; onDataChanged: () => Promise<void> })
export function LogPanel(props: { settings: AppSettings; onChange: (settings: AppSettings) => void; onStatus: (status: string) => void })
```

- [ ] **Schritt 1: Tests in `pages.test.tsx` schreiben.**
  - `SectionRows` mit zwei Geräten, `access: 'failed'`, `guest: undefined`: Nach dem Entfernen aller Tags enthält der Text „Geräteabgleich Aktiv, andere Geräte: 2“ (mit Leerzeichen dazwischen) und „Geräte verbinden Zustand nicht verfügbar“. „Lesezugang mit Passwort“ steht ohne Zustand da. Je Bereich gibt es genau ein `<button`.
  - Mit `sync.state: 'error'` steht „Angehalten“ in einem Element mit `field-error`.
  - `SettingsPage` ohne Gruppen enthält „Darstellung“, „Änderungen gelten sofort.“ und „Sprache: Deutsch“, aber kein „Daten</h3>“.
  - Innerhalb von `EditingContext value={false}` fehlt „Datenschutz“.
  - Die heutigen Tests „Einstellungen“, „Einstellungen auf dem Server“ und die Prüfung mit `canExport` auf die neuen Eigenschaften umstellen. Letztere prüft „Vorgaben für den Export“ künftig über `sectionGroups` mit `isManager: true` und `false`.
- [ ] **Schritt 2:** `npx vitest run src/renderer/src/pages.test.tsx` schlägt fehl.
- [ ] **Schritt 3: `useSectionSources` umsetzen.** Fragt beim Einhängen nur ab, was `sections` enthält: `window.api.getStorageInfo`, `listAccess`, `listInvited`, `getGuestAccess`, auf dem Server `getServerAi`. Jede Abfrage setzt ihren Wert für sich; ein Fehler ergibt `'failed'`. Nach dem Aushängen wird nichts mehr gesetzt.
- [ ] **Schritt 4: `SettingsPanels.tsx` anlegen.** Die drei Karten samt ihrem Zustand und ihren Funktionen aus `SettingsPage.tsx` verschieben, ohne Texte zu ändern.
- [ ] **Schritt 5: `SettingsPage` und `SectionRows` umsetzen.** Reihenfolge: `h2`, „Änderungen gelten sofort.“, Darstellung, Datenschutz (nur mit `useEditing()`), Gruppen als `h3` mit `ul.settings-rows`, Versionszeile. Eine Zeile ist ein Knopf mit Name, Zustand und einem „›“ mit `aria-hidden`. `shownGroups` entscheidet über die Zeilen.
- [ ] **Schritt 6: Regeln in `styles.css` ergänzen.** `.settings-rows`: höchstens 760 px, weißer Grund, Rahmen `#c9d7ce`, Radius 8 px wie `.card`. Knopf darin: volle Breite, ohne eigenen Rahmen, mindestens 44 px, Name links, Zustand rechts. Bis 767 px steht der Zustand unter dem Namen, und seine Zeile behält auch leer ihre Höhe, damit beim Laden nichts springt.
- [ ] **Schritt 7: Unterseiten in `App.tsx` anschließen,** damit die App nach dieser Aufgabe vollständig bedienbar ist:
  - `View` bekommt statt `{ page: MenuPage }` die beiden Formen `{ page: Exclude<MenuPage, 'settings'> }` und `{ page: 'settings'; section?: SettingsSection }`.
  - `groups` entsteht aus `sectionGroups({ place, phone: inAndroidApp, isManager, hasAccount: session?.name !== undefined, demo: session?.demo ?? false })`.
  - Ohne `section` oder mit einem Bereich, der nicht in `groups` steht, erscheint `SettingsPage`; `onOpen` ruft `open({ page: 'settings', section })` auf.
  - Mit `section` erscheint `<div className="settings-page">` mit `<h2 id="settings-section-title">` aus `sectionTitle` und dem Bereich. Die heutigen Bedingungen um die Bereiche entfallen, ihre Eigenschaften bleiben.
- [ ] **Schritt 8:** Tests und Typprüfung bestehen.
- [ ] **Schritt 9: Commit** `Turn the settings into an overview with a page per section`

### Aufgabe 3: Überschriften der Bereiche anpassen

**Dateien:** die sieben Bereiche aus der Dateiliste, `SettingsPanels.tsx`, `styles.css`, `pages.test.tsx`

**Benutzt:** `id="settings-section-title"` aus Aufgabe 2.

- [ ] **Schritt 1: Test schreiben.** Für alle zehn Bereiche: `SyncPanel`, `DeviceAccessPanel`, `InvitationPanel`, `GuestAccessPanel`, `MatchPanel`, `AiAccessPanel`, `ExportDefaultsPanel`, `StoragePanel` und `LogPanel` enthalten `aria-labelledby="settings-section-title"`, kein `<h4` und ihren Namen nicht als `<h3`. `ServerAiView` mit einer Verbindung enthält „Verbindungen</h3>“. `ServerAiPanel` zeigt ohne Antwort nichts; seinen Rahmen prüft Aufgabe 6. Die Erwartung „Geräteabgleich</h3>“ entfällt.
- [ ] **Schritt 2:** Der Test schlägt fehl.
- [ ] **Schritt 3: Umsetzen.** In jedem Bereich das eigene `h3` entfernen, `aria-labelledby` umstellen, `h4` zu `h3` machen. `ExportDefaultsPanel` und `LogPanel` beginnen mit `<p className="hint">Änderungen gelten sofort.</p>`. In `styles.css` bekommt ein `h3` in einer Karte der Einstellungen, das nicht am Anfang steht, 1 rem Abstand nach oben wie bisher `h4`.
- [ ] **Schritt 4:** Tests und Typprüfung bestehen.
- [ ] **Schritt 5: Commit** `Title each settings section once`

### Aufgabe 4: Links ans Ziel führen

**Dateien:** `App.tsx`, `HelpPage.tsx`, `SyncPanel.tsx`, `DeviceAccessPanel.tsx`, `styles.css`, `pages.test.tsx`

**Liefert:**

```ts
// HelpPage: „sections“ sind die Bereiche, die es hier gibt; ohne Bereich öffnet sich die Übersicht.
{ place: Place; canManage?: boolean; sections: SettingsSection[]; onOpenSettings: (section?: SettingsSection) => void }
// SyncPanel, zusätzlich:     onOpenAccess?: () => void
// DeviceAccessPanel, neu:    onOpenInvitations: () => void
```

- [ ] **Schritt 1: Tests schreiben.**
  - Hilfe, Desktop, mit allen Desktop-Bereichen: Knöpfe „Einstellungen → Geräteabgleich“ (zweimal), „Einstellungen → Personenabgleich“, „Einstellungen → Speicherorte“ und „Einstellungen“. „Einstellungen → Geräte verbinden“ bleibt Text.
  - Hilfe, Server, Verwalten: Knöpfe für Geräteabgleich, „Geräte verbinden“ und „Verwandte und Bekannte einladen“.
  - Hilfe, Server, mit `sections: ['export']` wie in der Demo: kein Knopf mit „Geräteabgleich“, der Text ist noch da.
  - `SyncPanel` auf dem Server mit einem anderen Gerät und `onOpenAccess`: „Entfernen sperrt den Zugang nicht. Ist ein Gerät verloren, widerrufen Sie ihn unter“ und der Knopf „Geräte verbinden“. Auf dem Desktop fehlt der Satz.
  - `DeviceAccessPanel`: Der Hinweis lautet „Verwandte und Bekannte laden Sie unter [Verwandte und Bekannte einladen] ein.“; „gibt es unten“ kommt nicht mehr vor.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen.** Alle Zeilen der Tabelle „Linkziele“ im Entwurf. In `App.tsx`:
  - „Zum Geräteabgleich“ ruft `open({ page: 'settings', section: 'sync' })` auf und entfällt nur, wenn `view` genau diese Seite ist.
  - Der Hinweis auf ausgeblendete Personen ruft `open({ page: 'settings' })` auf.
  - Links im Fließtext brauchen in `styles.css` eine Ergänzung zu `.link-button`: Schriftgröße des Textes, kein Abstand, auch bis 767 px.
- [ ] **Schritt 4:** Tests und Typprüfung bestehen.
- [ ] **Schritt 5: Commit** `Link help and notices to the settings sections`

### Aufgabe 5: Unterlagen

**Dateien:** `docs/Bedienungsanleitung.md`

- [ ] **Schritt 1: Abschnitt „Einstellungen“ anpassen.** Ein Satz zur Übersicht mit Zustand und Unterseiten, nach Version 2.2.0. Die Tabelle folgt der Reihenfolge der Übersicht und bekommt „Geräte verbinden“, „Verwandte und Bekannte einladen“ und „Lesezugang mit Passwort“, jeweils mit Verweis auf den vorhandenen Abschnitt.
- [ ] **Schritt 2: Wege prüfen.** `grep -rnoE "Einstellungen → [^*“<]+" docs/Bedienungsanleitung.md docs/Docker.md docs/Installation.md src` nennt nur Namen aus `sectionTitle`. Über zwei Zeilen umbrochene Stellen von Hand ansehen.
- [ ] **Schritt 3: Commit** `Document the settings overview`

### Aufgabe 6: Im Ganzen prüfen

**Dateien:** `docs/Testdokumentation.md`, `docs/Konzept-Einstellungen.md`

- [ ] **Schritt 1:** `npm test`, `npm run build` und `npm run build:server` bestehen.
- [ ] **Schritt 2: Im Browser ansehen,** mit den echten Komponenten, erfundenen Antworten und einer Testseite außerhalb des Projekts, bei 1280 × 800 und 375 × 800. Nötig ist das, weil die Tests nicht klicken können. Zu prüfen:
  - jede Spalte der Sichtbarkeitstabelle, auch Android-App und Besucheradresse
  - jedes Linkziel, danach „← Zurück“: zur Übersicht an dieselbe Stelle oder dorthin, wo man herkam
  - von Treffern, gesendeten Daten und „Diese Personen anzeigen“ zurück auf die Unterseite
  - eine gescheiterte Abfrage lässt die übrigen Zeilen unberührt
  - Übersicht für „Verwalten“ höchstens 1.200 px hoch bei 1280 × 800
  - Bedienung nur mit der Tastatur; nach dem Wechsel liegt der Fokus im Inhalt
- [ ] **Schritt 3: Gegen die Liste der Muster prüfen,** durch jemanden, der die Seiten nicht geschrieben hat.
- [ ] **Schritt 4: Ergebnisse eintragen** in der Testdokumentation und im Status des Entwurfs. Was nicht geprüft wurde, etwa auf einem echten Handy, steht dort ausdrücklich.
- [ ] **Schritt 5: Commit** `Record the checks of the settings overview`

**Halt:** Merge nach `main`, Push zu Gitea, Server, Demo und Android-Ausgabe brauchen je ein eigenes Ja.

**Rückweg:** Es ändern sich nur Oberfläche und Unterlagen. Der vorige Stand läuft mit denselben Daten weiter.
