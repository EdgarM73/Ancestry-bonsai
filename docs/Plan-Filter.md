# Bessere Filter: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Lücken und Personen gezielt finden und einen eingestellten Filter wiederverwenden.

**Aufbau:** Die Bedingungen ziehen aus `person-search.ts` in eine eigene Datei `person-filter.ts` und wachsen dort. Alles rechnet in der Oberfläche mit den ohnehin geladenen Daten. Gespeicherte Filter sind eine weitere Einstellung. Datenbank, Server und Abgleich bleiben unberührt.

**Technik:** React 19, TypeScript 7, Vitest 5

**Entwurf:** [Konzept-Forschung.md, F2](Konzept-Forschung.md#f2-bessere-filter), freigegeben am 31.12.2026. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Gearbeitet wird direkt im Projektordner, ohne Unteragenten. Commit, Push und neue Version brauchen je ein eigenes Ja.
- Keine neue Abhängigkeit, keine neue Anfrage. Texte auf Deutsch, Bezeichner auf Englisch.
- Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Ort eines Ereignisses | Geburt, Tod, weitere Ereignisse sowie Heirat, Scheidung und Ereignisse der Partnerschaft | „je in Ulm“ |
| Lebte im Jahr | ein Jahr genügt, „bis Jahr“ macht daraus einen Zeitraum | häufigster Fall |
| sicher | vor oder in dem Zeitraum nachweislich geboren und danach oder darin noch am Leben, belegt durch Tod oder ein datiertes Ereignis | |
| vielleicht | nicht sicher, aber nach den Daten und höchstens 110 Jahren möglich; auch ohne jedes Datum und bei widersprüchlichen Daten | niemand fällt still heraus |
| Anzeige von „vielleicht“ | eine Zeile mit der Zahl über der Liste und ein Knopf, der die Liste umschaltet | bleibt auch bei tausend Treffern benutzbar |
| Ereignis | Art, vorhanden oder fehlend, Text; **Beliebig** mit Text sucht in allen Ereignissen | |
| Angabe fehlt | Geburtsdatum, Geburtsort, Eltern; Sterbedatum nur bei Verstorbenen | „kein Tod erfasst“ gibt es schon |
| Eltern fehlen | auch ausgeblendete private Eltern zählen als vorhanden | wie bei **Bestand prüfen** |
| Belege | nur Belege der Person selbst, nicht die ihrer Partnerschaft | wie in der Statistik |
| unzuverlässig | Stufe unzuverlässig oder zweifelhaft; ohne Einstufung zählt der Beleg nicht dazu | |
| Speichern | samt Suchtext, ohne Sortierung; der Name ist eindeutig, bis 50 Filter | |
| Gemeinsamer Lesezugang | kein Speichern | er hat kein eigenes Konto |

## Worauf die Prüfung am Ende achten soll

1. Ungenaue Angaben wie „vor 1890“ oder „zwischen 1880 und 1890“: Sie machen niemanden fälschlich sicher und schließen niemanden fälschlich aus (Aufgabe 1).
2. Beschädigte oder fremde Einstellungen: Unbekanntes wird übergangen, der Rest bleibt (Aufgabe 2).
3. Zwei Fenster speichern je einen Filter: Beide bleiben (Aufgabe 2).
4. Die Person eines gespeicherten Filters ist gelöscht oder ausgeblendet: Die Seite sagt es (Aufgabe 3).
5. Filtername mit Markup oder überlang (Aufgabe 2 und 3).

## Dateien

| Datei | Aufgabe |
|---|---|
| neu `src/shared/person-filter.ts` mit Test; `person-search.ts`, `statistics.ts`, `StatisticsPage.tsx` | 1 |
| `settings.ts`, `types.ts` mit Test | 2 |
| `PeoplePage.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx` | 3 |
| `HelpPage.tsx`, `docs/`, `README.md` | 4 |

---

### Aufgabe 1: Bedingungen

```ts
export interface FilterRecords { citations: Citation[]; links: MediaLink[]; media: Media[]; allRelationships: Relationship[] }
export interface FilterResult { found: Person[]; perhaps: Person[] }
export function findPeople(people: Person[], relationships: Relationship[], filter: PersonFilter, records?: Partial<FilterRecords>): FilterResult
export function livedBetween(person: Person, partnerships: Relationship[], from: number, to: number): 'yes' | 'perhaps' | 'no'
```

- [x] Tests: jede Bedingung einzeln, zwei Verbindungen, ungenaue Angaben, 5.000 Personen.
- [x] Umsetzen, Tests bestehen.

### Aufgabe 2: Speichern

`AppSettings.savedFilters: Array<{ name: string; filter: PersonFilter }>`

- [x] Tests: Unbekanntes und Überlanges, zwei Fenster, Löschen in einem davon.
- [x] Umsetzen, Tests bestehen.

### Aufgabe 3: Seite

- [x] Felder in drei Gruppen, Zeile zu „vielleicht“, Auswahl, **Filter speichern**, **Umbenennen**, **Löschen**, Hinweis bei fehlender Person.

### Aufgabe 4: Prüfen und Unterlagen

- [x] Browser bei 375, 900 und 1280 Pixel Breite.
- [x] Alle Tests, beide Typprüfungen, beide Bauten; Anleitung, Hilfe, README, Entwurf und Testdokumentation. In die nächsten Versionshinweise gehört: Speichert eine ältere Version im selben Datenordner Einstellungen, sind die gespeicherten Filter weg.
