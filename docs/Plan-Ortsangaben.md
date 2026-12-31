# Ortsangaben: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 31.12.2026 gebaut, seit 2.10.0 enthalten. Nachweise: [Testdokumentation](Testdokumentation.md#ortsangaben).**

**Ziel:** Zu einem Ort lassen sich übergeordneter Ort, frühere Namen, Koordinaten und Notizen festhalten.

**Aufbau:** Speichern, Abgleich, Import und Export der Koordinaten stehen seit dem [Fundament](Plan-Datenbankversion.md). Hier entstehen das Formular und die Anzeige auf der Seite eines Orts, die Regeln für übergeordnete Orte und der Schutz bei gleichzeitigen Änderungen.

**Technik:** React 19, TypeScript 7, Vitest 5

**Entwurf:** [Konzept-Alltag.md](Konzept-Alltag.md#etappe-2-angaben-zum-ort), A4, Etappe 2. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Keine neue Tabelle, keine neue Abhängigkeit, kein neuer Kanal.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und einem Wegwerf-Ordner.
- Kein Push, keine Version, nichts auf echten Geräten.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Orte ohne Ereignis | stehen in der Liste, wenn ein gezeigter Ort in ihnen liegt, auch über mehrere Stufen | Sonst ließe sich „Kreis Ulm“ nicht öffnen und kein Land dazu eintragen. |
| Alte Schreibweisen | Ihre Angaben bleiben gespeichert, erscheinen aber nirgends. | So bleibt **Rückgängig** möglich, ohne dass umbenannte Orte wieder auftauchen. |
| Umbenennen eines übergeordneten Orts | ändert nur Ereignisse. Orte, die darin liegen, nennen weiter den alten Namen. | Der Verweis ist Text wie am Ereignis; umhängen geht am einzelnen Ort. |
| Ort liegt in sich selbst | Speichern lehnt das ab, auch über Umwege. Entsteht es durch zwei Geräte, endet die Anzeige vor der Wiederholung, und die Seite weist darauf hin. | Zwei Geräte können je eine Hälfte speichern. |
| Umbenennen in den eigenen übergeordneten Ort | Die Kopie der Angaben kommt ohne übergeordneten Ort an. | Sie läge sonst in sich selbst. |
| Koordinaten | ein Feld für ein kopiertes Paar wie `48.4011, 9.9876`, auch mit Dezimalkomma; gezeigt wird es in derselben Form | Entwurf A5; so lässt es sich wieder kopieren. |
| Suche in der Übersicht | findet auch frühere Namen und übergeordnete Orte | „Württemberg“ soll seine Dörfer zeigen. |
| Rolle **Ansehen** | keine Notizen; ein übergeordneter Ort fehlt, wenn er nur bei privaten Personen vorkommt | Regel 3 des Entwurfs |
| Private Personen in der App ausgeblendet | Ortsangaben bleiben sichtbar, auch der Name eines übergeordneten Orts. | Wer die App bearbeitet, würde beim Speichern sonst unbemerkt einen ausgeblendeten Verweis löschen. |
| Papierkorb für Ortsangaben | gibt es nicht; leere Felder entfernen sie | wie bei Angaben an einer Person |
| Karte und **In OpenStreetMap öffnen** | nicht hier | gehört zu A5 |

**Lücken, die mit geschlossen werden**

| Lücke | Folge |
|---|---|
| `Drafts` kennt Ortsangaben nicht; sie haben keine Kennung, sondern nur den Namen. | Ein zweiter Versuch nach einer fremden Änderung überschriebe deren Angaben. Breite und Länge zählen dabei als eine Angabe. |
| Die Importprüfung nennt Archive und Zeugen noch als nicht angezeigt. | Das stimmt seit den Etappen 3 und 4 nicht mehr. |

## Muster der Oberfläche

| Stelle | So wird sie gebaut | Vorbild |
|---|---|---|
| Knöpfe der Seite | **Angaben bearbeiten** und **Schreibweise ändern** in `person-actions` | Seite eines Orts |
| Formular | `inline-form` mit `form-grid`, `useSave`, `FormActions`, `NotesField` | Archiv |
| Übergeordneter Ort | `PlaceInput` mit Vorschlägen | jedes Ortsfeld |
| Frühere Namen | `detail-list` mit **Namen hinzufügen** und **Namen entfernen** | Weitere Namen einer Person |
| Verweis auf einen Ort | `link-button in-text` | Verweise mitten im Text |
| Fokus nach dem Schließen | zurück auf den benutzten Knopf | Seite eines Orts |
| Bezeichnungen | **Übergeordneter Ort**, **Frühere Namen**, **Koordinaten (Breitengrad, Längengrad)** | Widersprüche im Abgleich |

## Worauf die Prüfung am Ende achten soll

1. Dorf, Kreis und Land lassen sich nacheinander eintragen, auch wenn Kreis und Land kein Ereignis haben (Aufgabe 3).
2. Kein Kreis über Umwege: beim Speichern, beim Umbenennen und nach einem Abgleich (Aufgaben 1 und 2).
3. **Ansehen** erfährt keinen Ort, der nur bei privaten Personen steht, auch nicht als übergeordneten (Aufgabe 2).
4. Unlesbare Koordinaten werden gemeldet und löschen nie die gespeicherten (Aufgaben 1 und 3).
5. Entfernte Koordinaten kommen durch eine weitere Datei mit demselben Ort nicht zurück (Aufgabe 2).

---

### Aufgabe 1: Regeln

**Dateien:** neu `src/shared/place-details.ts`, `place-details.test.ts`

```ts
type Parents = ReadonlyMap<string, string | undefined>
export function parentsOf(details: PlaceDetails[]): Parents
/** Die übergeordneten Orte, der nächste zuerst; endet vor einer Wiederholung. */
export function parentChain(name: string, parents: Parents): string[]
export function isInsideItself(name: string, parents: Parents): boolean
/** Ergänzt übergeordnete Orte, an denen selbst nichts geschah. */
export function withParents(places: KnownPlace[], details: PlaceDetails[]): KnownPlace[]
/** Ohne Orte, die nur bei privaten Personen vorkommen, auch als übergeordnete. */
export function publicPlaceDetails(details: PlaceDetails[], shown: ReadonlySet<string>, ofPrivate: ReadonlySet<string>): PlaceDetails[]
/** Wirft bei unlesbarem Text; undefined bei leerem. */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | undefined
export function formatCoordinates(details: Pick<PlaceDetails, 'latitude' | 'longitude'>): string
```

- [x] **Schritt 1: Tests**, danach umsetzen.

### Aufgabe 2: Speichern, Ansehen und gleichzeitige Änderungen

**Dateien:** `src/main/research-db.ts`, `research-db.test.ts`, `gedcom-research-export.test.ts`; `src/server/public-view.ts`, `server-viewer.test.ts`; `src/renderer/src/server-drafts.ts`, `src/server/server-drafts.test.ts`

- [x] **Schritt 1: Tests:** Kreis direkt und über Umwege; Umbenennen in den übergeordneten Ort; entfernte Koordinaten und zweite Datei; **Ansehen** mit privatem und mit unbenutztem übergeordneten Ort; zweiter Versuch bei vorhandenen und bei neu angelegten Angaben.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 3: Seite, Formular und Übersicht

**Dateien:** neu `src/renderer/src/PlaceDetailsForm.tsx`; `PlacesPage.tsx`, `App.tsx`, `ImportPanel.tsx`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** Kette, darin liegende Orte, frühere Namen, Koordinaten und Notizen auf der Seite; übergeordneter Ort ohne Ereignis; Hinweis bei einem Kreis; Suche; keine Knöpfe bei **Ansehen**; gefährlicher Text bleibt Text.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 4: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln, auch mit nachgestellter Oberfläche für **Ansehen**.
- [x] **Schritt 2:** alle Tests, beide Typprüfungen, beide Builds.
- [x] **Schritt 3:** Bedienungsanleitung, Hilfe, Testdokumentation, README, Status in Konzept und Plänen.
