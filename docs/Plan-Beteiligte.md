# Beteiligte: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 31.12.2026 gebaut, seit 2.10.0 enthalten, siehe [Testdokumentation](Testdokumentation.md#beteiligte-an-ereignissen).**

**Ziel:** Paten, Zeugen und andere Beteiligte lassen sich an jedem Ereignis sehen und eintragen. Bei der beteiligten Person steht, wo sie dabei war.

**Aufbau:** Speichern, Abgleich, Schutz und GEDCOM stehen seit dem [Fundament](Plan-Datenbankversion.md). Hier entsteht nur die Oberfläche. Ein React-Kontext gibt die Beteiligten an jede Stelle weiter, die ein Ereignis zeigt; die Formulierungen stehen in `src/shared` und gelten auch für den Export.

**Technik:** React 19, TypeScript 7, Vitest 5

**Entwurf:** [Konzept-Forschung.md](Konzept-Forschung.md#f4-paten-zeugen-und-andere-beteiligte), F4. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Keine neue Tabelle, keine neue Abhängigkeit, kein neuer Kanal.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit Beispielstammbäumen und erfundenen Daten.
- Kein Push, keine Version, nichts auf echten Geräten.

## Vorbild

Die **Belege** ([Sources.tsx](../src/renderer/src/Sources.tsx)) sind das Vorbild für Formular, Rückfrage, Meldung und **Rückgängig**: `inline-form`, `form-grid`, `useSave`, `FormActions`, `NotesField`, `link-button`. Personen wählt überall `PersonPicker`. Listen von Personen verlinken mit `name-button`.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Wo der Knopf steht | hinter jedem Ereignis, auch hinter Geburt, Tod, Heirat und Scheidung | Entwurf und Auftrag |
| Wo er fehlt | bei Merkmalen wie Beruf, Titel, Religion oder Besitz, nach eigener Liste; Wohnort, Volkszählung und eigene Ereignisse behalten ihn | Dabei gibt es keine Zeugen. Aus einer Datei übernommene Beteiligte erscheinen trotzdem. |
| Geburt ohne Angaben | Die Zeile **Geburt** erscheint auch dann, wenn jemand beteiligt ist oder man bearbeiten darf | Sonst blieben übernommene Beteiligte unsichtbar |
| Heirat und Scheidung | in der Beziehungsliste und auf der Seite beider Partner | Dort werden sie heute schon genannt. |
| Andere Ereignisse eines Paars | nur in der Beziehungsliste | wie die Ereignisse selbst |
| Person oder Name | Suche nach einer Person, darunter **Oder nur ein Name**, solange niemand gewählt ist | Eine neue Person legt man wie bisher über die Personenliste an. |
| Wer nicht wählbar ist | die Person oder die beiden Partner selbst | Sie sind ohnehin dabei. |
| Vorgeschlagene Rolle | Taufe und Konfirmation: Pate, Heirat: Trauzeuge, Geburt und Tod: meldende Person, sonst Zeuge | spart meist eine Auswahl |
| Wortlaut aus einer Datei | steht im Feld **Bezeichnung der Rolle** und bleibt, bis man die Rolle ändert | Sonst ginge er beim Ändern der Notiz verloren. |
| Männliche oder weibliche Form | nach dem Geschlecht der beteiligten Person, sonst beide | wie im Export |
| Rückverweis | Abschnitt **Beteiligt an**, nach Jahr geordnet, Undatiertes zuletzt | Der Lebenslauf bleibt unverändert: Er zählt Ereignisse der Familie. |
| Ausgeblendete private Personen | Es fehlt der Eintrag, wenn Beteiligter oder Besitzer privat ist, ohne Hinweis auf eine Zahl | Regel 1 des Entwurfs |
| Listen und Familienblatt | Häkchen **Beteiligte**, anfangs aus | wie Notizen und Belege: Es geht um dritte Personen. |
| Private Beteiligte beim Drucken | fehlen bei „weglassen“ und „ersetzen“; das Auswahlfeld erscheint auch ihretwegen | wie im Export. Ohne das Feld kämen sie bei „mitgeben“ unbemerkt aufs Papier. |
| Ereignisse privater Personen beim Drucken | Ihre Beteiligten fehlen ebenfalls, auch die an einer Ehe mit einer privaten Person | Der Pate verriete sonst die Taufe. |
| Nur als Name eingetragen | wird gedruckt, wie im Export; ein Hinweis nennt es | Ob jemand privat ist, lässt sich nicht erkennen. |
| Wendungen im Export | bleiben, wie sie sind; neue wie „bei der Heirat“ gelten nur in der Oberfläche | Dateien sollen sich durch diese Etappe nicht ändern. |
| Art einer Beziehung ändern | Beteiligte an einer Heirat, die es nicht mehr gibt, werden dabei gelöscht | Sonst sperrten unsichtbare Einträge den Wechsel, und der Abgleich machte ihn rückgängig. |
| Gelöschtes | Seite **Gelöschte Ereignisse und Beteiligte**, über der Personenliste erreichbar mit **Gelöschte Ereignisse** | Regel 3 des Entwurfs; Ereignisse waren bisher nicht zurückzuholen. |

## Muster der Oberfläche

Gezählt über die Dateien in `src/renderer/src`, die solche Stellen haben.

| Stelle | So wird sie gebaut | Was es entschieden hat |
|---|---|---|
| Knopf zum Hinzufügen und Ändern | `button.link-button`, nur mit `useEditing()` | Vorbild Belege; 14 Dateien |
| Formular am Eintrag | `div.inline-form` mit `role="group"` und `aria-label`, darin `form-grid` | 4 von 4 |
| Speichern, Abbrechen, Fehler | `useSave` und `FormActions` | gemeinsames Teil |
| Person wählen | `PersonPicker` | gemeinsames Teil, 3 von 3 |
| Notizen | `NotesField` | gemeinsames Teil |
| Name als Link | `button.name-button`, Lebensdaten daneben als `hint` | 8 Dateien |
| Entfernen | `window.confirm`, Meldung, **Rückgängig** | Vorbild Belege |
| Abschnitt auf der Karte | `h4` | Notizen und Lebenslauf auf derselben Seite |
| Gelöschtes | Seite `DeletedPage`, Knopf mit Zahl | 3 von 3 |
| Farben und Abstände | nur vorhandene Klassen und Werte aus `styles.css` | keine eigenen Farben |

## Worauf die Prüfung am Ende achten soll

1. Ein privater Pate bei eingeblendeten privaten Personen: Beim Drucken erscheint die Auswahl, und nach „weglassen“ steht er nirgends, auch nicht als Zahl (Aufgabe 4).
2. Ein Pate steht zweimal bei derselben Person, zum Beispiel als Pate und als Zeuge: Beide Rückverweise erscheinen (Aufgabe 1).
3. Wird ein Ereignis im Formular der Person entfernt, verschwinden seine Beteiligten sofort von beiden Seiten und kehren gemeinsam zurück (Aufgabe 3).
4. Ein geöffnetes Formular für Beteiligte wird nicht ohne Rückfrage verlassen (Aufgabe 2).
5. **Ansehen** sieht weder Knöpfe noch Namen ohne Eintrag (Aufgabe 2).
6. Ausprobiert wird nur mit einem Wegwerf-Ordner und den Beispielstammbäumen, nie mit dem Datenordner des Nutzers: Schon das Öffnen stellt eine Datenbank auf Schema 12 um.

---

### Aufgabe 1: Formulierungen und Rückverweise

**Dateien:** neu `src/shared/participants.ts`, `participants.test.ts`; `gedcom-export.ts` und `gedcom-preserve.ts` benutzen sie

```ts
export function roleName(entry: Pick<Participant, 'role' | 'roleText'>, sex: string | undefined): string
/** Wendungen, die auch der Export benutzt. */
export const gedcomOccasions: Record<string, string>
/** „bei der Taufe“ oder „bei „Umzug““. */
export function occasionOf(fact: EventFact, event?: FurtherEvent): string
export type EventRef = Pick<Participant, 'personId' | 'relationshipId' | 'fact' | 'detailId'>
export function eventKey(event: EventRef): string
export const takesParticipants: (eventType: string) => boolean
export function suggestedRole(fact: EventFact, eventType?: string): ParticipantRole
export interface Involvement { id: string; when?: string; text: string; owners: Person[]; notes?: string }
export function involvementsOf(personId: string, participants: Participant[], people: Person[], relationships: Relationship[]): Involvement[]
```

- [x] **Schritt 1: Tests:** Rollen nach Geschlecht, eigener Text, Wortlaut; „1901 Patin bei der Taufe von Karl Beispiel“; Heirat nennt beide Partner; eigenes Ereignis „bei „Umzug““; Ordnung nach Jahr, Undatiertes zuletzt; zwei Rollen am selben Ereignis; fehlt der Besitzer, fehlt der Verweis.
- [x] **Schritt 2:** umsetzen. Der Export behält seine Ausgabe für die Wendungen, die er schon kannte.

### Aufgabe 2: Anzeigen und Eintragen

**Dateien:** neu `src/renderer/src/Participants.tsx`; `DetailFields.tsx`, `PersonPage.tsx`, `RelationshipsPage.tsx`, `PersonPicker.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx`

```tsx
export const ParticipantsContext: Context<ParticipantsData | null>
/** Zeile eines Ereignisses mit seinen Beteiligten und dem Knopf. Ohne Kontext nur die Zeile. */
export function EventLine(props: { event: EventRef; className?: string; children: ReactNode }): JSX.Element
export function Involvements(props: { person: Person }): JSX.Element | null
```

`App` lädt `listParticipants` mit den übrigen Angaben, `withoutPrivate` filtert sie, `participantsChanged` meldet Änderungen und bietet **Rückgängig** an.

- [x] **Schritt 1: Tests:** Beteiligte stehen bei Geburt, Taufe, Tod und Heirat; Knöpfe nur beim Bearbeiten und nicht bei Merkmalen; Name ohne Eintrag ist kein Link; Rückverweis bei Patin und bei Trauzeuge; Formular schlägt die Rolle vor.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 3: Gelöschtes zurückholen

**Dateien:** `App.tsx`, `PeoplePage.tsx`, `pages.test.tsx`

- [x] **Schritt 1: Test:** Der Knopf erscheint nur, wenn es etwas gibt.
- [x] **Schritt 2:** Seite `deleted` mit `of: 'events'` für die Arten `event` und `participant`.

### Aufgabe 4: Listen und Familienblatt

**Dateien:** `ListPage.tsx`, `ListPaper.tsx`, `App.tsx`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** ohne Häkchen wie bisher; mit Häkchen bei Geburt, Taufe, Tod und Heirat in allen drei Formen; private Beteiligte bei allen drei Einstellungen; Auswahlfeld und Warnung.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 5: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln, auch mit nachgestellter Oberfläche für **Ansehen**. Ein ganzer Durchgang nur mit der Tastatur steht noch aus.
- [x] **Schritt 2:** alle Tests, beide Typprüfungen, beide Builds.
- [x] **Schritt 3:** Bedienungsanleitung, Hilfe, Testdokumentation, Status in Konzept und Plänen.
