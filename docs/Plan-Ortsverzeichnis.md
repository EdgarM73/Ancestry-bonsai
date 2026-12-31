# Ortsverzeichnis: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Eine Seite **Orte** zeigt, was an einem Ort geschah, und vereinheitlicht verschiedene Schreibweisen nach einer Vorschau.

**Aufbau:** Das Verzeichnis entsteht als reine Berechnung aus den geladenen Personen und Beziehungen. Nur das Ändern ist eine neue Anfrage; sie folgt dem Muster von `people:mark-private`.

**Technik:** React 19, TypeScript 7, Vitest 5, `better-sqlite3`

**Entwurf:** [Konzept-Alltag.md](Konzept-Alltag.md), A4, Etappe 1, freigegeben am 31.12.2026. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Keine neue Tabelle, keine neue Abhängigkeit, `formatVersion` bleibt gleich.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit Beispielstammbäumen und erfundenen Daten.
- Commit, Push und Version nur nach eigenem Auftrag.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Was ein Ort ist | der Text ohne Leerzeichen am Rand; Groß- und Kleinschreibung zählt | „ulm“ und „Ulm“ sollen sich ja vereinheitlichen lassen |
| Ganz oder gar nicht | Ein Fehler ändert nichts. Einträge, deren Ort inzwischen anders lautet, bleiben unverändert und werden gemeldet. | Regel 2 des Entwurfs |
| Rückgängig | dieselbe Anfrage rückwärts, nur für die wirklich geänderten Einträge | Zwei zusammengelegte Schreibweisen ließen sich sonst nicht mehr trennen |
| Genauigkeit | „ungefähr“ und „unsicher“ bleiben | Es ändert sich nur die Schreibweise |
| Leere Schreibweise | nicht möglich | Löschen vieler Orte ist nicht gemeint |
| Ausgeblendete private Personen | Ihre Einträge ändern sich nicht. Die Seite nennt deren Zahl. | Die Vorschau muss alles zeigen, was sich ändert |
| Entfernte Personen | behalten die alte Schreibweise | Sie stehen in keiner Vorschau |
| Ähnliche Schreibweise | gleicher Anfang bis Komma oder Klammer, auch wenn ein Text dort weitergeht, oder ein Tippfehler ab fünf Buchstaben. Widersprechen sich Zusätze oder Zahlen, gilt es nicht. | „Ulm“ und „Ulm a. d. Donau“ ja, „Neustadt, Holstein“ und „Neustadt, Sachsen“ nein |
| Rückfrage | nennt Zahl, alte und neue Schreibweise, ob es die neue schon gibt, und bei eingerichtetem Abgleich die Folge für gleichzeitige Änderungen | Regel 1 des Entwurfs |
| Nach dem Ändern | öffnet sich der Ort mit der neuen Schreibweise | Die alte gibt es oft nicht mehr |

## Worauf die Prüfung am Ende achten soll

1. Ein anderes Gerät ändert gleichzeitig das Datum desselben Ereignisses: Es entsteht ein Widerspruch, nichts geht verloren (Aufgabe 2).
2. „Ulm “ mit Leerzeichen aus einem Import: steht bei „Ulm“, und **Rückgängig** stellt genau den alten Text her (Aufgaben 1 und 2).
3. Private Personen sind ausgeblendet: Die Seite sagt, dass Einträge fehlen (Aufgabe 3).
4. **Ansehen** sieht keinen Knopf und keinen Ort, der nur bei privaten Personen steht (Aufgaben 2 und 3).
5. **Zurück** zu einem Ort, den es nach dem Umbenennen nicht mehr gibt (Aufgabe 3).

---

### Aufgabe 1: Orte sammeln

**Dateien:** neu `src/shared/places.ts`, `places.test.ts`; `src/shared/timeline.ts` (`dayInYear` ausführen)

```ts
export type PlaceKind = 'birth' | 'death' | 'marriage' | 'divorce' | 'event'
export interface PlaceEntry { kind: PlaceKind; id: string; place: string; label: string; date?: string; accuracy?: PlaceAccuracy; people: Person[] }
export interface Place { name: string; entries: PlaceEntry[] }
export interface PlaceChange { kind: PlaceKind; id: string; from: string; to: string }
export function listPlaces(people: Person[], relationships: Relationship[]): Place[]
export function similarPlaces(names: string[]): Map<string, string[]>
```

- [x] **Schritt 1: Tests:** alle fünf Arten; Leerzeichen am Rand; ohne Ort nichts; Reihenfolge nach Jahr wie im Lebenslauf, Undatiertes zuletzt; Ereignis einer Partnerschaft nennt beide Personen; Beispiele zur Ähnlichkeit aus der Tabelle; 3.000 Orte ohne spürbare Verzögerung.
- [x] **Schritt 2:** umsetzen, die Tests bestehen.

### Aufgabe 2: Schreibweise ändern

**Dateien:** neu `src/main/places-db.ts`, `places-db.test.ts`; `requests.ts`, `api.ts`, `roles.ts`, `server-viewer.test.ts`, `sql-injection.test.ts`

```ts
/** Liefert die wirklich geänderten Einträge. */
export function renamePlaces(database: Database.Database, changes: PlaceChange[]): PlaceChange[]
// 'places:rename': 'editor', nicht in readOnlyChannels
```

- [x] **Schritt 1: Tests:** jede Art; alles andere bleibt gleich; veralteter Ort, Entferntes und Unbekanntes bleiben aus; Rückweg stellt den alten Stand her; ungültige Eingaben und leere Schreibweise abgelehnt; Fehler mitten im Ändern ändert nichts; Abgleich mit zwei Geräten: gleicher Text, Name und Ort gleichzeitig, Datum und Ort gleichzeitig; **Ansehen** abgelehnt; veralteter Stand am Server abgelehnt.
- [x] **Schritt 2:** umsetzen mit fester Zuordnung von Art zu Tabelle und Spalte, eine Transaktion.

### Aufgabe 3: Seiten Orte und Ort

**Dateien:** neu `src/renderer/src/PlacesPage.tsx`; `App.tsx`, `PeoplePage.tsx`, `styles.css`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** Liste mit Zahl, Suche, **Nur mit ähnlicher Schreibweise**; Ort mit Einträgen und Verweisen; Vorschau mit Kästchen; kein Knopf ohne Recht; Hinweis auf ausgeblendete Einträge; Ort, den es nicht mehr gibt; Rückfragetext; Schadcode.
- [x] **Schritt 2:** Knopf **Orte** über der Personenliste, beide Seiten, Speichern und **Rückgängig**.

### Aufgabe 4: Vorschläge beim Eintragen

**Dateien:** neu `src/renderer/src/PlaceInput.tsx`; `PersonForm.tsx`, `LifeEventFields.tsx`, `DetailFields.tsx`, `RelationshipPanel.tsx`, `App.tsx`

- [x] **Schritt 1:** Test: Alle Ortsfelder verweisen auf dieselbe Vorschlagsliste.
- [x] **Schritt 2:** umsetzen; die Liste steht nur einmal auf der Seite.

### Aufgabe 5: Im Ganzen prüfen und Unterlagen

- [x] **Schritt 1:** Im Browser bei 375, 900 und 1280 Pixeln mit erfundenem Stammbaum: vereinheitlichen, einen Eintrag ausnehmen, **Rückgängig**, danach Personenseite und Filter. Den Export deckt ein automatischer Test ab.
- [x] **Schritt 2:** Anleitung, Hilfe, README, Konzept und Testdokumentation ergänzen.
- [x] **Schritt 3:** Alle Tests, die Fassung für das Handy und beide Builds.

**Rückweg:** Datenbank und Sicherungsformat bleiben gleich; der vorige Stand läuft mit denselben Daten weiter.
