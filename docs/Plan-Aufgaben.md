# Aufgaben: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 01.01.2027 freigegeben und gebaut und in `main`, noch in keiner Version. Ergebnisse: [Testdokumentation](Testdokumentation.md#aufgaben).**

**Ziel:** Offene Fragen zum Stammbaum stehen als Aufgaben bei der Person oder Partnerschaft und gesammelt auf der Seite **Aufgaben**. Aus einem Hinweis in **Bestand prüfen** wird mit einem Klick eine Aufgabe.

**Aufbau:** Speichern, Abgleich, Papierkorb, Zusammenführen, Rollen und der Bericht beim Export stehen seit dem [Fundament](Plan-Datenbankversion.md). Hier entsteht die Oberfläche: eine Seite, ein Abschnitt bei Person und Partnerschaft, ein Knopf in **Bestand prüfen**. Geräte mit 2.10.0 gleichen Aufgaben schon ab, zeigen sie aber nicht.

**Technik:** React 19, TypeScript 7, Electron 45, Vitest 5

**Entwurf:** [Konzept-Forschung.md](Konzept-Forschung.md#f3-aufgaben), F3. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Keine neue Tabelle oder Spalte, keine neue Abhängigkeit, kein neuer Kanal.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und einem Wegwerf-Ordner, nie mit dem Datenordner des Nutzers.
- Commit, Push, Version und echte Geräte nur nach eigenem Auftrag.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Weg zur Seite | Knopf **Aufgaben (n)** in der Knopfreihe der Seite **Personen**, neben **Bestand prüfen**; n zählt die offenen. Auch ohne Personen da. | kein weiterer Punkt im Menü, wie Orte, Statistik und Archive |
| Wer sieht sie | nur **Verwalten** und **Bearbeiten**. **Ansehen** bekommt weder Aufgaben noch Zahl noch Knopf. | F3, Regel 2 |
| Person | Abschnitt **Aufgaben** unter der Überschrift, über **Angaben** und **Familie**: eigene und die ihrer Partnerschaften, diese mit „mit …“. **Aufgabe hinzufügen** legt eine für die Person an. | „oben auf der Seite“ |
| Partnerschaft | Derselbe Abschnitt beim Eintrag auf **Beziehungen**, wo auch Belege und Medien stehen; nur bei Partnern | Eine eigene Seite hat eine Partnerschaft nicht, und andere Beziehungen tragen keine Aufgaben. |
| Erledigen | Kästchen vor der Aufgabe; **Erledigt (n)** steht zugeklappt darunter, zuletzt Erledigtes oben | F3 |
| Person ändern | nur auf der Seite **Aufgaben**: auswählen oder entfernen. Bei Aufgaben einer Partnerschaft bleibt der Besitzer. | Alles andere bräuchte eine zweite Auswahl für Paare. |
| **Als Aufgabe merken** | Der Text des Hinweises wird zur Aufgabe der Person. Gibt es für sie schon eine offene mit genau diesem Text, steht dort **Als Aufgabe gemerkt** statt des Knopfs. Der Hinweis bleibt. | Ohne neue Spalte ist nur der Text auf allen Geräten gleich. |
| Löschen | Rückfrage, danach **Rückgängig** und **Gelöschte Aufgaben** | wie bei Archiven |
| Ausgeblendete private Personen | Ihre Aufgaben und die ihrer Partnerschaften fehlen; Aufgaben ohne Person bleiben | wie die übrigen Angaben |
| Fristen, Prioritäten, Zuständige | gibt es nicht | F3, Regel 1 |

**Grenzen, die damit bleiben**

- Wird der Text einer gemerkten Aufgabe geändert, lässt sich derselbe Hinweis erneut merken.
- Merken zwei Geräte denselben Hinweis vor dem Abgleich, entstehen zwei Aufgaben; eine davon löscht man.
- Lauten zwei Hinweise einer Person gleich, etwa bei zwei Ereignissen mit demselben Fehler im Datum, gibt es dafür eine Aufgabe.
- Nennt der Text einer Aufgabe ohne Person jemanden, der privat ist, blendet die App ihn nicht aus.

## Muster der Oberfläche

Vorbilder sind **Archive** ([Repositories.tsx](../src/renderer/src/Repositories.tsx)) für Seite, Formular und Liste und **Bestand prüfen** ([CheckPage.tsx](../src/renderer/src/CheckPage.tsx)) für Knöpfe in einer Zeile.

| Stelle | So wird sie gebaut | Was es entschieden hat |
|---|---|---|
| Seite | `h2` mit Zahl, `SearchField` in `list-tools`, `ul` mit `entry`, `Pager` | Archive, Orte, Quellen |
| Anlegen und Gelöschtes | `link-button` unter der Überschrift | Archive |
| Formular | `inline-form` mit `form-grid`, `TextField`, `NotesField` als **Beschreibung**, `useSave`, `FormActions` | gemeinsame Teile |
| Person wählen | `PersonPicker` | Beziehungsformular |
| Abschnitt bei der Person | `section.card` mit `h3` | **Angaben** und **Familie** |
| Erledigte | `details` mit `summary` | Hinweisgruppen |
| Löschen | `window.confirm`, Meldung, **Rückgängig** | Archive |
| Gelöschtes | `DeletedPage` | gemeinsames Teil |
| Kästchen | `label.select-box` mit `aria-label` | Bestand prüfen |

## Worauf die Prüfung am Ende achten soll

1. **Ansehen:** keine Anfrage `tasks:list` (sie würde abgelehnt, und die App lüde nicht), keine Zahl, kein Knopf (Aufgaben 1 bis 4).
2. Speichern und Abhaken lassen Person oder Partnerschaft stehen; wer auf dem Server eine veraltete Aufgabe abhakt, überschreibt nicht den neuen Text (Aufgaben 1 und 2).
3. Nach dem Abhaken wandert der Fokus zur nächsten offenen Aufgabe, nicht an den Seitenanfang (Aufgabe 2).
4. Ausgeblendete private Person: ihre Aufgaben fehlen auch in der Zahl und unter **Gelöschte Aufgaben** (Aufgaben 1 und 2).
5. Zweimal schnell **Als Aufgabe merken** ergibt eine Aufgabe (Aufgabe 4).

---

### Aufgabe 1: Regeln und Laden

**Dateien:** neu `src/shared/tasks.ts`, `tasks.test.ts`; `src/renderer/src/App.tsx`, `server-drafts.ts`, `src/server/server-drafts.test.ts`

```ts
/** Offene in Reihenfolge des Anlegens, erledigte mit der zuletzt erledigten zuerst. */
export function splitTasks(tasks: Task[]): { open: Task[]; done: Task[] }
/** Eigene und die der Partnerschaften dieser Person. */
export function tasksOfPerson(tasks: Task[], personId: string, relationships: Relationship[]): Task[]
export function hasOpenTask(tasks: Task[], personId: string, text: string): boolean
/** Ohne Besitzer immer; sonst nur, wenn er in „shownIds“ steht. */
export function visibleTasks(tasks: Task[], shownIds: ReadonlySet<string>): Task[]
```

- [x] **Schritt 1: Tests:** die vier Funktionen, auch mit Leerzeichen am Rand, erledigter Aufgabe gleichen Texts und Aufgabe ohne Besitzer; ein zweiter Versuch nach Ablehnung behält Text, Besitzer und Erledigt-Datum, die jemand anders geändert hat.
- [x] **Schritt 2:** umsetzen. `App` lädt `tasks` nur mit `isEditor`, `withoutPrivate` filtert sie; `tasksChanged(message, deleted?)` wie `participantsChanged`. `tasks:save` und `tasks:list` kommen in `Drafts`.

### Aufgabe 2: Seite Aufgaben und Gelöschtes

**Dateien:** neu `src/renderer/src/Tasks.tsx`; `App.tsx`, `PeoplePage.tsx`, `styles.css`, `pages.test.tsx`

```tsx
/** Liste mit Kästchen, Bearbeiten und Löschen; auch für die Abschnitte bei Person und Partnerschaft. */
export function TaskList({ tasks, ownerOf, pickPerson, onChanged, onError }): JSX.Element
export function TasksPage({ tasks, people, relationships, deletedCount, onOpenPerson, onShowDeleted, onChanged, onError }): JSX.Element
```

- [x] **Schritt 1: Tests:** Überschrift mit Zahl der offenen; Name der Person oder beider Partner; Erledigte zugeklappt; Suche in Text, Beschreibung und Namen; Knopf auf **Personen** auch ohne Personen und nicht bei **Ansehen**; gefährlicher Text bleibt Text.
- [x] **Schritt 2:** umsetzen, dazu die Ansicht `tasks`, `deleted` mit `of: 'tasks'`, der Menüpunkt **Personen** als aktiv und der Hinweis auf ausgeblendete Personen.

### Aufgabe 3: Person und Partnerschaft

**Dateien:** `Tasks.tsx`, `PersonPage.tsx`, `App.tsx`, `pages.test.tsx`

```tsx
/** „owner“ bekommt neue Aufgaben; ohne Aufgaben bleibt nur „Aufgabe hinzufügen“. */
export function OwnerTasks({ tasks, owner, ownerOf, onChanged, onError }): JSX.Element
```

- [x] **Schritt 1: Tests:** Abschnitt über **Angaben**, mit „mit …“ für Partnerschaften; bei Partnern auf **Beziehungen**, nicht bei Eltern und Kind; bei **Ansehen** nichts.
- [x] **Schritt 2:** umsetzen. `PersonPage` bekommt `tasks?: ReactNode`; auf **Beziehungen** kommt der Abschnitt über `renderDetails`.

### Aufgabe 4: Als Aufgabe merken

**Dateien:** `CheckPage.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx`

Neue Angaben an `CheckPage`: `tasks: Task[]`, `onRemember: (personId: string, text: string) => Promise<boolean>`.

- [x] **Schritt 1: Tests:** Knopf an jedem Hinweis mit dem Namen in der Beschriftung; **Als Aufgabe gemerkt** bei offener gleicher Aufgabe, der Knopf bei erledigter; beim Auswählen mehrerer und bei **Ansehen** keiner.
- [x] **Schritt 2:** umsetzen. Gesperrt, solange gespeichert wird; danach geht der Fokus zum nächsten Knopf wie bei **Ist in Ordnung**.

### Aufgabe 5: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln, auch als **Ansehen**: anlegen, abhaken, ändern, löschen, **Rückgängig**, merken, die fünf Punkte oben. Bei 375 Pixeln vor allem die zwei Knöpfe je Hinweis.
- [x] **Schritt 2:** alle Tests, beide Typprüfungen, beide Builds.
- [x] **Schritt 3:** Bedienungsanleitung, Hilfe, Testdokumentation, README, Status in Konzept und Plänen.
