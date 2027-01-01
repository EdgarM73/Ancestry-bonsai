# Gemeinsame Datenbankversion: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 31.12.2026 freigegeben. Das Fundament (Aufgaben 1 bis 6) ist gebaut und seit 2.10.0 enthalten, siehe [Testdokumentation](Testdokumentation.md#gemeinsame-datenbankversion-fundament). Etappe 3 (Beteiligte) ebenfalls, siehe [Plan-Beteiligte.md](Plan-Beteiligte.md). Ebenso Etappe 4 (Archive), siehe [Plan-Archive.md](Plan-Archive.md), und Etappe 6 (Ortsangaben), siehe [Plan-Ortsangaben.md](Plan-Ortsangaben.md). Etappe 2 (Aufgaben) ist seit 2.11.0 enthalten, siehe [Plan-Aufgaben.md](Plan-Aufgaben.md). Etappe 5 (Medien an Belegen) ist seit 2.12.0 enthalten, siehe [Plan-Medienbelege.md](Plan-Medienbelege.md). Etappe 7 (Porträts) ist gebaut und in `main`, noch in keiner Version, siehe [Plan-Portraets.md](Plan-Portraets.md).**

**Ziel:** Ein einziger Umbau der Datenbank (Schema 12) trägt Aufgaben, Beteiligte, Archive, Medien an Belegen, Ortsangaben und Porträts.

**Aufbau:** Zuerst entsteht das Fundament: Tabellen, Abgleich, Nachtrag aus früheren Importen, GEDCOM, Papierkorb, Zusammenführen und Schutz privater Personen. Danach folgen sechs Oberflächen als eigene Etappen. Dieser Plan beschreibt das Fundament genau und die Etappen im Umriss; jede bekommt vor dem Bau einen kurzen eigenen Plan.

**Technik:** TypeScript 7, `better-sqlite3`, auf dem Handy SQLite als WebAssembly, React 19, Vitest 5

**Entwurf:** [Konzept-Forschung.md](Konzept-Forschung.md) (F3 bis F6), [Konzept-Alltag.md](Konzept-Alltag.md) (A4, Etappe 2) und [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md#5-porträts-im-stammbaum) (Nr. 5). Sie gelten, wo dieser Plan schweigt.

- [Regeln für alle Aufgaben](#regeln-für-alle-aufgaben)
- [Festlegungen dieses Plans](#festlegungen-dieses-plans)
- [Tabellen und Abgleich](#tabellen-und-abgleich)
- [Worauf die Prüfung am Ende achten soll](#worauf-die-prüfung-am-ende-achten-soll)
- [Fundament: Aufgaben 1 bis 6](#aufgabe-1-abgleich-vorbereiten)
- [Oberflächen: Etappen 2 bis 7](#oberflächen-etappen-2-bis-7)
- [Ausliefern und Rückweg](#ausliefern-und-rückweg)

## Regeln für alle Aufgaben

- **Schema 12 kommt erst auf echte Geräte, wenn das Fundament und die Etappen 3, 4 und 6 fertig sind.** Deren Tabellen füllt der Nachtrag, und ohne Oberfläche könnte niemand die Angaben sehen oder ändern. Die Etappen 2, 5 und 7 dürfen später folgen. Bis dahin laufen Server, PC und Pixel mit 2.9.0 weiter, und der Aufbau darf sich noch ändern. Danach ist er fest.
- Keine neue Abhängigkeit. `formatVersion` der Sicherung und `format` der Pakete bleiben 1.
- Bestehende Migrationen bleiben unverändert.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit Beispielstammbäumen und erfundenen Daten.
- Commit, Push und Version nur nach eigenem Auftrag.

## Festlegungen dieses Plans

### Abgleich

| Punkt | Festlegung | Grund |
|---|---|---|
| Bestehende Angabengruppen | werden nie erweitert; neue Spalten bilden neue Gruppen | Der Abgleich prüft die Zahl der Werte. Pakete und Gesamtstände von 2.9.0 würden sonst abgelehnt. |
| Reihenfolge der Migration | Tabellen anlegen, eigene Änderungen festhalten, nachtragen, Nachtrag als eigenes Paket festhalten; alles in einer Transaktion | Vor dem Anlegen kann der neue Code die Tabellen nicht lesen. |
| Nachtrag | Das Paket trägt das Kennzeichen `backfill`. Seine Fassungen gelten nur, solange es zu derselben Angabe keine andere gibt, und halten nichts Gelöschtes am Leben. | Ein Gerät, das eine Woche später aktualisiert, würde sonst neuere Bearbeitungen überstimmen und Gelöschtes zurückholen. |
| Kennungen im Nachtrag | aus Import, Eintrag und Position berechnet; auch `created_at` stammt vom Import | Jedes Gerät trägt für sich nach. Alle müssen dieselben Zeilen erzeugen. |
| Import von einem noch alten Gerät | Wer ihn übernimmt, trägt ihn sofort nach, gleich ob er aus einem Paket oder einem Gesamtstand kommt | Seine Zeugen und Archive fehlten sonst in App und Export. |
| Aufgabe auf zwei Geräten abgehakt | nie ein Widerspruch, die spätere Fassung gilt | Regel 5 zu F3 |
| Zwei Porträts für dieselbe Person | das spätere gilt, ohne Rückfrage | Die Auswahl ist schnell wiederholt. |

### Inhalt

| Punkt | Festlegung | Grund |
|---|---|---|
| Besitzer einer Aufgabe | änderbar; Zusammenführen hängt um, Trennen hängt zurück | Als Kopie wäre eine inzwischen abgehakte Aufgabe nach dem Trennen doppelt da. |
| Ort im Ereignis | `fact` und `detail_id` wie bei Belegen, auch für Medien | Geburt, Tod, Heirat und Scheidung haben keine eigene Zeile. |
| Medium an einem Beleg oder Ereignis | behält Person oder Partnerschaft als Besitzer; nur an einer Quelle hat es keinen | Schutz privater Personen und Zusammenführen greifen damit wie bisher. |
| Beleg oder Ereignis gelöscht | Das Medium bleibt bei der Person | so verhalten sich Belege heute, wenn ihr Ereignis fehlt |
| Medien aus früheren Importen | bleiben bei der Person, auch wenn sie in der Datei am Ereignis standen; neue Importe übernehmen die genaue Stelle | Sie sind heute sichtbar und werden ausgegeben, es fehlt nichts. |
| Bildausschnitte in GEDCOM | werden weder gelesen noch geschrieben, ihre Zahl steht im Bericht | GEDCOM 7.0 rechnet in Bildpunkten. Dazu müsste die Bilddatei beim Import und Export vorliegen. |
| Porträt | Das Bild wird getrennt übertragen, im Paket steht nur die Prüfsumme. Ein neues Porträt ist ein neuer Eintrag. Das Bild reist nur mit, wenn der Datensatz sein `origin` mitbringt, und bleibt auch bei gelöschten und abgelösten Porträts gespeichert. | Im Paket läge jedes Bild dreimal in der Datenbank: bei 1.000 Porträts rund 60 statt 15 MB. |
| Porträt für Besucher | fehlt auch, wenn das Medium für sie gesperrt ist | Der Ausschnitt kann eine private Person mitzeigen. |
| Notizen zu Ort und Archiv | sieht **Ansehen** nie | Sie können private Personen nennen. |
| Ort umbenennen | Hat die neue Schreibweise noch keine Angaben, bekommt sie eine Kopie. Die alten bleiben gespeichert. | So bleibt **Rückgängig** möglich. |
| Verschiedene Koordinaten zum selben Ortstext | Die ersten gelten für den Ort. Die abweichenden bleiben am Ereignis aufbewahrt und werden dort statt der Koordinaten des Orts ausgegeben. | Zwei gleichnamige Dörfer dürfen nicht verschmelzen. |
| Ort seit dem Import umbenannt | Nachgetragene Koordinaten gehören zum Text aus der Datei. Nach der Desktop-Prüfung am 31.12.2026 geändert: Eine neue Schreibweise bekommt sie auch, wenn die App sie als ähnlich erkennt, dort noch nichts steht und alle Ereignisse dieselben nennen. | Sonst fehlten sie nach **Schreibweise ändern** in 2.9.0. Bei „Berlin“ zu „Potsdam“ kann ein anderer Ort gemeint sein; dort trägt die App nichts ein. |
| Beteiligte an einem Tod oder einer Heirat, die es nicht mehr gibt | bleiben gespeichert und erscheinen erst wieder mit der Angabe | Es gibt keine Zeile, die sich löschen ließe. |
| Gelöschte Ereignisse | stehen neu im Papierkorb, ohne Kopien aus dem Zusammenführen | Regel 3 zu F4 verlangt gemeinsames Wiederherstellen; heute lassen sich gelöschte Ereignisse nicht zurückholen. |
| KI-Zugang und Lese-API | bekommen nichts von den neuen Angaben | nicht Teil der Konzepte |

## Tabellen und Abgleich

Neue Tabellen haben `id` und `deleted_at`, soweit nicht anders genannt auch `updated_at`.

| Tabelle | Gruppen im Abgleich | Bedingung |
|---|---|---|
| `tasks` | `origin`: `created_at` · `owner`: `person_id`, `relationship_id` · `task`: `text`, `description` · `done`: `done_at` | höchstens ein Besitzer |
| `participants` | `origin`: `person_id`, `relationship_id`, `created_at` · `participant`: `fact`, `detail_id`, `participant_id`, `name`, `role`, `role_text`, `notes` | genau ein Besitzer; Person oder Name |
| `repositories` | `origin`: `import_key` · `repository`: `name`, `address`, `url` · `notes`: `notes` | – |
| `sources` | neu `archive`: `repository_id`, `call_number` | – |
| `media_links` | neu `target`: `source_id`, `fact`, `detail_id`, `citation_id` · neu `region`: `region_x`, `region_y`, `region_width`, `region_height` | neu angelegt: genau eins von Person, Partnerschaft und Quelle; weiter ohne `updated_at` |
| `place_details` | `origin`: `name` · `names`: `other_names` · `parent`: `parent` · `coordinates`: `latitude`, `longitude` · `notes`: `notes` | `id` aus `name` berechnet |
| `portraits` | `origin`: `person_id`, `media_id`, `region_x`, `region_y`, `region_size`, `sha256`, `created_at` | `image` als BLOB außerhalb der Gruppen; ohne `updated_at` |
| `sync_packages` | neue Spalte `backfill`, selbst nicht abgeglichen | Vorgabe 0 |

- **Archive und Orte haben kein `created_at`.** Zwei Geräte können denselben Eintrag anlegen; ein abweichender Zeitpunkt in `origin` würde das ganze Paket scheitern lassen. Von Hand angelegte Archive haben eine zufällige `id` und keinen `import_key`.
- **Zahlen** (Spalten vom Typ `REAL`, in `isValidValue` je Spalte geprüft): `region_*` von 0 bis 1, Breite und Höhe größer als 0, `latitude` von −90 bis 90, `longitude` von −180 bis 180, höchstens sechs Nachkommastellen.
- **Rollen:** `godparent`, `best_man`, `witness`, `clergy`, `informant`, `neighbor`, `other`; bei `other` steht der Wortlaut in `role_text`.
- **`other_names`** ist JSON: `[{ "name": "…", "period": "…" }]`.

Verweise im Abgleich:

| Tabelle | `parentsOf` | Löscht und kehrt zurück mit (`dependentTables`) |
|---|---|---|
| `tasks` | Person oder Partnerschaft | – |
| `participants` | Besitzer, beteiligte Person, bei `fact = 'event'` das Ereignis | `events` über `detail_id` |
| `sources` | Archiv | – |
| `media_links` | zusätzlich Quelle, Beleg, Ereignis | wie bisher `media` |
| `portraits` | Person, Medium | `media` über `media_id` |

In `syncTables` steht `repositories` vor `sources`. Ein gelöschtes Archiv, eine gelöschte Quelle oder ein gelöschter Beleg darf offene Widersprüche der Einträge, die nur darauf verweisen, nicht verbergen; `project` nimmt davon heute nur Ereignisse und Namen aus.

## Worauf die Prüfung am Ende achten soll

1. Gerät A aktualisiert und ändert ein nachgetragenes Archiv, Gerät B aktualisiert eine Woche später: Die Änderung von A bleibt, ohne Widerspruch (Aufgaben 1 und 3).
2. Eine ältere Sicherung wird nach der Aktualisierung zurückgespielt. Ihr Nachtrag erhöht die Paketnummer, trotzdem muss der Abgleich den alten Bestand erkennen und anhalten (Aufgabe 3).
3. Der Zeuge gehört zu einer Person, die vor der Aktualisierung zusammengeführt wurde: Er steht am Ereignis der verbleibenden Person und verschwindet auch nach dem Trennen nicht (Aufgaben 3 und 5).
4. Ein Medium hängt nur an einer Quelle, die eine private Person nennt: **Ansehen** bekommt weder Bild noch Titel (Aufgabe 6).
5. Eine Datei mit fünf Zeugen, zwei Archiven und Koordinaten wird importiert und wieder ausgegeben: Alles steht genau einmal darin (Aufgabe 4).

---

### Aufgabe 1: Abgleich vorbereiten

**Dateien:** `src/shared/sync-fields.ts`, `sync-package.ts`, `sync-merge.ts`, `src/main/sync-db.ts`, `sync.test.ts`, `sync-random.test.ts`

```ts
// sync-merge.ts
export interface PackageInfo { device: string; seq: number; clock: number; known: Record<string, number>; backfill?: true }
export const dependentTables: Partial<Record<SyncTableName, Array<[table: SyncTableName, column: string]>>>
// sync-fields.ts: Pflichtangaben je Tabelle statt für alle; Tabellen mit getrennt übertragenem Inhalt
export const contentColumns: Partial<Record<SyncTableName, string>> // gedcom_import_sources: 'original_content'
// sync-db.ts
/** Hält erst die eigenen Änderungen fest, dann das Ergebnis von „apply“ als Nachtrag. Ohne Abgleich nur „apply“. */
export function captureBackfill(database: Database.Database, apply: () => void): void
```

`fact` und `source_id` sind heute überall Pflicht und wären bei `media_links` sonst nie leer; deshalb gilt die Liste künftig je Tabelle. Der Besitzer wird ebenfalls je Tabelle geprüft: genau einer, höchstens einer oder keiner.

- [x] **Schritt 1: Bestand sichern:** Mit dem Code von 2.9.0 ein Paket und einen Gesamtstand aus erfundenen Daten erzeugen und als Testdatei ablegen, mit Medien, Quellen und einem Import.
- [x] **Schritt 2: Tests:** Beide Dateien lassen sich weiter übernehmen. Nachtrag gegen Bearbeitung und gegen Löschung, in beiden Reihenfolgen: Bearbeitung und Löschung gelten, kein Widerspruch. Zwei gleiche Nachträge ergeben eine Zeile. Ein Gesamtstand bewahrt das Kennzeichen. Ein Porträt wird angelegt, ersetzt und gelöscht; danach gelingen erneutes Schreiben der eigenen Pakete, ein Gesamtstand und der Beitritt eines neuen Geräts (mit einer Tabelle nur für den Test, bis Aufgabe 2 die echte anlegt). Zufällige Abläufe enthalten Nachträge.
- [x] **Schritt 3:** umsetzen. `project` lässt je Datensatz und Gruppe Fassungen aus Nachträgen weg, sobald es eine andere gibt; `origin` ist ausgenommen. Als Änderung, die eine Löschung aufhebt, zählen sie nie.

### Aufgabe 2: Schema 12

**Dateien:** `src/main/schema.ts`, `migrate.ts`, `sync-fields.ts`, `sync-merge.ts`, `sync-conflicts.ts`, `src/shared/types.ts`, `database.test.ts`, `sync-fixtures.ts`

```ts
export interface Migration { version: number; up: (database: Database.Database) => void; backfill?: (database: Database.Database) => void }
```

`applyMigrations` führt erst alle fehlenden `up` aus, danach alle `backfill` in einem Aufruf von `captureBackfill`. So klappt auch später ein Sprung von 11 auf 13. Desktop, Server und Handy benutzen diese Funktion bereits, auch beim Wiederherstellen.

- [x] **Schritt 1: Tests:** Ein Bestand mit Schema 11 behält jede Zeile, die Reihenfolge der Medien und alle Verweise (`PRAGMA foreign_key_check`). Ein Sprung von Schema 1 gelingt. Ein Fehler im Nachtrag lässt die Datenbank unverändert. Jede Bedingung lehnt einen falschen Eintrag ab. Der vorhandene Test über alle Spalten kennt die neuen. Neue Widersprüche haben verständliche deutsche Bezeichnungen. Dasselbe mit dem SQLite des Handys.
- [x] **Schritt 2:** Tabellen, Gruppen, Verweise und Bezeichnungen nach den Übersichten oben anlegen. `media_links` wird neu angelegt und umkopiert. `settleLinks` vergleicht auch `target`; für Porträts gilt je Person nur das späteste.

### Aufgabe 3: GEDCOM lesen und nachtragen

**Dateien:** neu `src/shared/gedcom-research.ts`, `src/main/backfill-research.ts`, je mit Test; `gedcom-import.ts`, `gedcom-media.ts`, `gedcom-sources.ts`, `media-db.ts`, `source-db.ts`, `sync-db.ts`

```ts
/** Liefert undefined, wenn die App die Zeile nicht übernimmt; dann bleibt sie aufbewahrt. */
export function participantOf(record: GedcomRecord): ParsedParticipant | undefined
export function repositoryOf(record: GedcomRecord): ParsedRepository | undefined
export function coordinatesOf(place: GedcomRecord): { latitude: number; longitude: number } | undefined
export function parseResearch(text: string): { participants: ParsedParticipant[]; repositories: ParsedRepository[]; places: ParsedPlace[] }
/** Entscheidet über alle Dateien hinweg, die älteste zuerst, welche Zeilen übernommen sind; Schlüssel ist die Import-Kennung. */
export function takenLines(files: Array<{ importId: string; text: string }>): Map<string, Set<number>>
/** Ohne „importIds“ alle Importe. Vorhandene Zeilen bleiben unverändert, auch gelöschte. */
export function backfillResearch(database: Database.Database, importIds?: string[]): void
```

- **Übernommen wird** `ASSO` unter einem Ereignis, das erste `REPO` einer Quelle samt `CALN` und `MAP` unter `PLAC`. `ASSO` direkt an der Person nennt kein Ereignis und bleibt aufbewahrt.
- **Eine gemeinsame Entscheidung:** Erstes Archiv je Quelle, erste Koordinaten je Ortstext und Vorrang des ältesten Imports lassen sich nicht an einer einzelnen Zeile erkennen. Import, Nachtrag und Export fragen deshalb alle `takenLines`.
- **Rollen aus 7.0:** `GODP`, `CLERGY`, `NGHBR` und `WITN` werden zugeordnet, `WITN` mit dem Wortlaut „Trauzeuge“ zu `best_man`. Alle anderen werden `other` mit Wortlaut.
- **Zusammengeführte Personen:** Der Beteiligte steht beim ursprünglichen Ereignis und zusätzlich bei dessen Kopie, falls es eine gibt.
- **Ältere Nachträge** (Schema 5 bis 8) benutzen dieselben Funktionen. Neue Spalten werden deshalb in einem eigenen Schritt geschrieben, wie heute bei `saveCallNames`.

- [x] **Schritt 1: Tests:** beide GEDCOM-Versionen; Beteiligte an Geburt, Taufe, Heirat und in einer Familie mit nur einem Elternteil; `@VOID@` mit Wortlaut; dasselbe Archiv aus zwei Dateien; zwei verschiedene Koordinaten zum selben Ort; unbrauchbare Koordinaten; ein Ort, der vor der Aktualisierung umbenannt wurde; ein Zeuge bei einer Person, die vorher zusammengeführt wurde, auch nach dem Trennen. Ein alter Bestand und ein frischer Import ergeben denselben Inhalt.
- [x] **Schritt 2: Tests mit zwei Geräten:** Beide aktualisieren getrennt und gleichen in beiden Reihenfolgen ab: gleiche Tabellen, nichts doppelt, kein Widerspruch. Eine Bearbeitung von vor der Aktualisierung kommt an. Ein Import von einem Gerät mit Schema 11 wird beim Übernehmen nachgetragen, aus einem Paket und aus einem Gesamtstand. Eine zurückgespielte Sicherung mit Schema 11 führt zu `diverged`.
- [x] **Schritt 3:** umsetzen.

### Aufgabe 4: GEDCOM schreiben

**Dateien:** `src/shared/gedcom-export.ts`, `gedcom-preserve.ts`, `src/main/gedcom-export.ts`, `gedcom-roundtrip.test.ts`

| Angabe | 7.0 | 5.5.1 |
|---|---|---|
| Beteiligter mit Eintrag, Ereignis einer Person | `ASSO` am Ereignis | `ASSO` an der Person, `RELA` „Pate bei der Taufe“ |
| Beteiligter mit Eintrag, Ereignis eines Paars | `ASSO` am Ereignis | Notiz am Ereignis und Zeile im Bericht |
| Beteiligter nur mit Name | `ASSO @VOID@` mit `PHRASE` | Notiz am Ereignis und Zeile im Bericht |
| Archiv und Signatur | `REPO`, `CALN` | `REPO`, `CALN` |
| Koordinaten | `MAP` am Ort des Ereignisses | ebenso |
| Medium an Quelle, Beleg oder Ereignis | `OBJE` dort | ebenso |
| Aufgaben, Ausschnitte, Porträts, weitere Ortsangaben | nur ihre Zahl im Bericht | ebenso |

Aufbewahrte Zeilen fallen genau dann weg, wenn `takenLines` sie nennt. Hat ein Ereignis noch eine aufbewahrte `MAP`, schreibt der Export nur diese. Unterangaben, die die App nicht kennt, etwa Telefonnummern eines Archivs, bleiben erhalten oder stehen im Bericht.

- [x] **Schritt 1: Tests:** Der Export eines früheren Imports hat vor und nach der Migration denselben Inhalt; abweichen dürfen nur Reihenfolge und Satzkennungen, in 5.5.1 auch die Form der Beteiligten. Eine Taufe mit zwei Paten kommt in 7.0 unverändert zurück. Gelöschte Beteiligte erscheinen nicht wieder. Zwei gleichnamige Orte behalten je Ereignis genau ihre eigenen Koordinaten. Alle drei Einstellungen für private Personen verbergen auch private Beteiligte und ihre Zahl.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 5: Speichern, Papierkorb, Zusammenführen

**Dateien:** neu `src/main/research-db.ts`, `portraits-db.ts`, je mit Test; `details-db.ts`, `media-db.ts`, `source-db.ts`, `deleted-records.ts`, `src/shared/deleted-records.ts`, `merge-people.ts`, `places-db.ts`, `requests.ts`, `api.ts`, `roles.ts`, `sql-injection.test.ts`

| Anfragen | Rolle |
|---|---|
| `tasks:list`, `tasks:save`, `tasks:delete` | Bearbeiten |
| `participants:list`, `repositories:list`, `places:list-details`, `portraits:list` | Ansehen |
| `participants:save`, `participants:delete`, `repositories:save`, `repositories:delete`, `places:save-details`, `portraits:save`, `portraits:delete` | Bearbeiten |

- `portraits:list` nimmt Personenkennungen und liefert nur deren Bilder. `portraits:save` nimmt nur JPEG bis 15 KB an.
- `media:link` nimmt zusätzlich Ziel und Ausschnitt, `sources:save` Archiv und Signatur.
- `DeletedRecord['kind']` kennt neu `task`, `event`, `participant` und `repository`. Ein gelöschtes Archiv löst sich nicht von seinen Quellen; sie zeigen es erst nach dem Wiederherstellen wieder.
- **Zusammenführen:** Aufgaben werden umgehängt. Beteiligte, Porträt und die neuen Ziele der Medien werden kopiert wie Belege. Wo die entfernte Person selbst beteiligt war, steht danach die verbleibende. Ein vorhandenes Porträt der verbleibenden Person bleibt.

- [x] **Schritt 1: Tests:** Speichern, Ändern und Löschen jeder Art; ein Ereignis mit Beteiligten löschen und zurückholen; Medium löschen und zurückholen samt Porträt. Zusammenführen und Trennen ergeben wieder den Ausgangsstand, auch auf zwei Geräten gleichzeitig; eine dazwischen abgehakte Aufgabe bleibt abgehakt und einfach. Umbenennen eines Orts und **Rückgängig**.
- [x] **Schritt 2:** umsetzen. Wer Ereignisse löscht, löscht mit demselben Zeitpunkt ihre Beteiligten; das gilt auch für `saveEvents` und das Trennen.

### Aufgabe 6: Schutz privater Personen, Bilder und Fundament prüfen

**Dateien:** `src/server/public-view.ts`, `tree.ts`, `media-db.ts`, `server-viewer.test.ts`, `server-read.test.ts`, `ai-tools.test.ts`, `media-backup.test.ts`, `src/mobile/pictures.test.ts`

- [x] **Schritt 1: Tests für Ansehen und Lesezugang:** keine Aufgaben, auch nicht ihre Zahl; keine privaten und keine nur als Name eingetragenen Beteiligten; kein Rückverweis bei einem sichtbaren Paten, wenn das Ereignis einer privaten Person gehört; Archive nur über sichtbare Quellen; Ortsangaben nur zu sichtbaren Orten; kein Porträt privater Personen oder aus gesperrten Medien. Ein Bild fehlt, sobald eine private Person über Beleg, Quelle oder Ereignis damit verbunden ist. Ein Bild an einer Quelle erscheint nur, wenn es zugleich einer sichtbaren Person zugeordnet ist.
- [x] **Schritt 2: Tests für andere Ausgaben:** Lese-API und KI-Zugang liefern dasselbe wie vorher. Bildersicherung und Bilder für unterwegs enthalten auch Medien, die nur an einer Quelle hängen.
- [x] **Schritt 3:** umsetzen; `listMedia` und `mediaOfPrivatePeople` kennen heute nur Person und Partnerschaft.
- [x] **Schritt 4:** Alle Tests, die Fassung für das Handy, beide Builds. Dauer mit 5.000 Personen messen: Öffnen mit Migration, Abgleich ohne Änderung (bisher 0,7 Sekunden), Übernehmen (0,6 Sekunden).
- [x] **Schritt 5:** `docs/Datenmodell.md` und `docs/Konzept-Geraeteabgleich.md` ergänzen, dort vor allem das Nachtragspaket.

## Oberflächen: Etappen 2 bis 7

Jede Etappe beginnt mit einem kurzen Plan und einem Blick darauf, wie vergleichbare Seiten gebaut sind. Sie endet mit einer Prüfung bei 375, 900 und 1280 Pixeln, auch als **Ansehen**, und mit Anleitung und Hilfe.

| Etappe | Ergebnis | Besonders zu klären |
|---|---|---|
| 2. Aufgaben | Seite **Aufgaben**, Aufgaben bei Person und Partnerschaft, **Als Aufgabe merken** | Ein Hinweis darf nicht zweimal zur selben offenen Aufgabe werden. |
| 3. Beteiligte (gebaut) | **Beteiligte hinzufügen** an jedem Ereignis, Rückverweis bei der Person, Ausgabe in Listen und Familienblatt | Beim Drucken gilt die gewählte Behandlung privater Personen. |
| 4. Archive (gebaut) | Archiv und Signatur im Formular der Quelle, eigene Seite je Archiv | Anklickbar sind nur Adressen mit `https://` oder `http://`. |
| 5. Medien an Belegen (gebaut) | **Medium hinzufügen** an Beleg, Quelle und Ereignis, **Person markieren** | Aufziehen des Rechtecks mit Maus, Finger und Tastatur |
| 6. Ortsangaben (gebaut) | übergeordneter Ort, frühere Namen, Koordinaten und Notizen auf der Seite eines Orts | Ein Ort darf sich nicht über Umwege selbst übergeordnet sein. |
| 7. Porträts | **Als Porträt verwenden**, Bilder im Baum und im Druck, Schalter **Porträts** | Die Kartenbreite 150 steht fest in Baum, Druck und Seitenaufteilung und muss aus einer Einstellung kommen. |

Die Etappen 2 bis 6 hängen nicht voneinander ab. Etappe 7 nutzt das Rechteck aus Etappe 5 als Vorschlag.

## Ausliefern und Rückweg

**Vorher prüfen:** die Migration an einer Kopie des Mittelerde-Stammbaums auf dem Desktop, im Container und im Handy-Emulator, jeweils mit Abgleich.

**Reihenfolge:** Server, Pixel und PC am selben Tag. Sobald ein Gerät Schema 12 hat, übernehmen ältere nichts mehr von ihm und bitten um Aktualisierung. Ihre eigenen Änderungen gehen dabei nicht verloren. Das gehört in die Versionshinweise.

**Rückweg:** Eine ältere Version öffnet Schema 12 nicht. Zurück geht es nur mit der Sicherung, die jedes Gerät vor der Migration selbst anlegt. Was danach eingetragen wurde, fehlt dann, und der Abgleich muss auf allen Geräten neu eingerichtet werden. Auf dem Server kommt wie bisher eine Sicherung des Datenordners und das alte Image dazu.
