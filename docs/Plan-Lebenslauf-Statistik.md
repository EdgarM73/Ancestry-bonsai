# Lebenslauf und Statistik: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Ziel:** Das Leben einer Person nach der Zeit geordnet lesen und den ganzen Bestand in Zahlen sehen.

**Aufbau:** Zwei reine Funktionen in `src/shared` rechnen, ein Abschnitt auf der Seite der Person und eine neue Seite zeigen das Ergebnis. Datenbank, Server und Abgleich bleiben unberührt.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`

**Entwurf:** [Konzept-Alltag.md, A2](Konzept-Alltag.md#a2-lebenslauf-und-statistik), freigegeben am 31.12.2026. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Gearbeitet wird direkt im Projektordner, ohne Unteragenten. Commit, Push und neue Version brauchen je ein eigenes Ja.
- Keine neue Abhängigkeit, keine neue Anfrage, kein neuer Aufbau der Datenbank.
- Texte auf Deutsch, Bezeichner auf Englisch. Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten.
- Tests zuerst; nach jeder Aufgabe bestehen sie und beide Typprüfungen.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Datum im Lebenslauf | gekürzt auf das Jahr, Zusätze wie „um“ bleiben | der genaue Tag steht bei den Angaben |
| Alter | aus zwei genauen Tagen in vollendeten Jahren, sonst Differenz der Jahre; nach dem Tod keines | |
| Andere Zeitrechnung | Jahre, die sich nicht mit dem Geburtsjahr vergleichen lassen, stehen am Ende mit ihrer Angabe | „62 V. Z.“ stünde sonst vor „2980 D. Z.“ |
| Angehörige | nur mit Jahr und nur während des eigenen Lebens; Geburten eigener Kinder immer | ein Kind ohne Datum sagt im Lebenslauf nichts |
| Unmögliche Alter | unter 0 und über 110 Jahre zählen nicht im Mittelwert | wie in **Bestand prüfen** |
| Jahrhundert | nach dem Geburtsjahr | gilt so für Tod und Heirat |
| Jahrzehnte | leere stehen dabei, solange es höchstens 40 Zeilen sind | Lücken sollen sichtbar sein |
| Verweise | Geburtsjahrzehnte, Nachnamen und Geburtsorte. Todesjahrzehnte und Vornamen nicht | dafür hat die Personenliste keinen Filter; das käme mit F2 |
| Vorname | der Rufname, sonst der erste Vorname | „Anna Maria“ zählt bei „Anna“ |
| Häufig | je die ersten zehn | |
| Diagramm | zwei Listen in einer Farbe, jede Zahl steht am Balken | keine Legende, keine Unterscheidung nur durch Farbe |
| Wer die Statistik sieht | alle, auch mit der Rolle **Ansehen** | sie zeigt nur, was ohnehin sichtbar ist |

## Worauf die Prüfung am Ende achten soll

1. Tod ohne Datum: Er steht unter „ohne Datum“, nicht vor der Geburt (Aufgabe 1).
2. Scheidung und Heirat im selben Jahr wie Geburt eines Kindes: feste, sinnvolle Reihenfolge (Aufgabe 1).
3. Eine Zahl öffnet eine Liste mit genau so vielen Personen; nur beim Geburtsort dürfen es mehr sein, denn der Filter findet auch „Neu-Ulm“ (Aufgabe 2).
4. Ein Kreis in beschädigten Daten: Die Zahl der Generationen wird trotzdem fertig (Aufgabe 2).
5. Leerer oder winziger Bestand: keine Division durch null, keine Mittelwerte (Aufgaben 2 und 3).

## Dateien

| Datei | Aufgabe |
|---|---|
| neu `src/shared/timeline.ts` mit Test | Lebenslauf |
| neu `src/shared/statistics.ts` mit Test, neu `src/main/statistics.test.ts` | Zahlen, Vergleich mit unabhängiger Zählung |
| neu `src/renderer/src/Timeline.tsx`, `StatisticsPage.tsx`; `PersonPage.tsx`, `PeoplePage.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx` | Anzeige |
| `HelpPage.tsx`, `docs/`, `README.md` | Unterlagen |

---

### Aufgabe 1: Lebenslauf

```ts
export interface TimelineEntry {
  key: string
  /** Gekürzte Angabe; fehlt ohne Datum. */
  when?: string
  age?: number
  /** Text vor und nach dem Namen des Angehörigen. */
  text: string
  person?: Person
  after?: string
  /** Betrifft einen Angehörigen, nicht die Person selbst. */
  kin: boolean
  /** Einzuordnen in die Zeitrechnung der Person. */
  dated: boolean
}
export function buildTimeline(person: Person, people: Person[], relationships: Relationship[]): TimelineEntry[]
```

- [x] **Schritt 1: Tests** für das Beispiel des Entwurfs, Reihenfolge im selben Jahr, Zeiträume ohne Alter, andere Zeitrechnung, Angehörige außerhalb des Lebens, Adoptivkinder, fehlendes Geschlecht.
- [x] **Schritt 2:** Umsetzen, Tests bestehen.

### Aufgabe 2: Statistik

```ts
export interface Count { label: string; count: number; filter?: Partial<PersonFilter> }
export interface Average { mean?: number; count: number; total: number }
export function buildStatistics(people: Person[], relationships: Relationship[], records: SourceRecords): Statistics
```

- [x] **Schritt 1: Tests:** Generationen samt Kreis, Mittelwert erst ab zehn, Zeiträume zählen beim Jahrzehnt und nicht beim Alter, jede Zahl mit Filter ergibt über `applyFilter` dieselbe Zahl, leerer Bestand. In `src/main` ein Vergleich mit einer Zählung direkt in den drei Beispieldateien.
- [x] **Schritt 2:** Umsetzen, Tests bestehen.

### Aufgabe 3: Anzeige

- [x] **Schritt 1: Tests** in `pages.test.tsx`: Abschnitt ab drei datierten Einträgen und vor den Notizen; Statistik mit Grundlage zu jeder Zahl; Schadcode-Tabelle; Knopf auch beim Ansehen.
- [x] **Schritt 2:** `Timeline`, `StatisticsPage` und Einbindung samt Hinweis auf ausgeblendete Private.

### Aufgabe 4: Prüfen und Unterlagen

- [x] **Schritt 1:** Alle Tests in Teilen, mobile Tests, beide Typprüfungen, Bau von Desktop und Server.
- [x] **Schritt 2:** Demo-Server im Browser bei 375, 900 und 1280 Pixel Breite, ohne waagerechtes Scrollen und ohne Fehler in der Konsole; Verweise anklicken.
- [x] **Schritt 3:** Anleitung, Hilfe, README, Entwurf und Testdokumentation.
