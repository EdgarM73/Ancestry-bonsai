# Testdokumentation Version 1

Stand: 23.12.2026, Programmversion 1.0.0, Schema 9. Die Prüfungen vor den [Nachweisen für Version 1.0.0](#nachweise-für-version-100) liefen mit Version 0.1.0. Das Ergebnis der Abnahme steht im [Abnahmeprotokoll](Abnahmeprotokoll.md).

- [Testumgebung](#testumgebung)
- [Automatisierte Tests](#automatisierte-tests)
- [Nachweise je Anforderung](#nachweise-je-anforderung)
- [Import, Export und Sicherung mit dem Testbestand](#import-export-und-sicherung-mit-dem-testbestand)
- [Geschwindigkeit](#geschwindigkeit)
- [Barrierefreiheit](#barrierefreiheit)
- [Pakete](#pakete)
- [Vorprüfung macOS](#vorprüfung-macos)
- [Nachprüfung zu A-12 und A-13](#nachprüfung-zu-a-12-und-a-13)
- [Nachweise für Version 1.0.0](#nachweise-für-version-100)
- [Geräteabgleich, Etappe 1](#geräteabgleich-etappe-1)
- [Ubuntu-Desktop](#ubuntu-desktop)
- [Umstieg von Version 1.0.0](#umstieg-von-version-100)
- [Pakete 2.0.0](#pakete-200)
- [Pakete 2.1.0](#pakete-210)
- [Pakete 2.13.0](#pakete-2130)
- [Pakete 2.12.0](#pakete-2120)
- [Pakete 2.11.0](#pakete-2110)
- [Pakete 2.10.0](#pakete-2100)
- [Pakete 2.9.0](#pakete-290)
- [Pakete 2.8.0](#pakete-280)
- [Pakete 2.7.0](#pakete-270)
- [Pakete 2.6.0](#pakete-260)
- [Pakete 2.5.0](#pakete-250)
- [Pakete 2.3.0](#pakete-230)
- [Pakete 2.2.0](#pakete-220)
- [Einstellungen als Übersicht](#einstellungen-als-übersicht)
- [Listen und Familienblatt](#listen-und-familienblatt)
- [Lebenslauf und Statistik](#lebenslauf-und-statistik)
- [Fächerdiagramm](#fächerdiagramm)
- [Bessere Filter](#bessere-filter)
- [Ortsverzeichnis](#ortsverzeichnis)
- [Fremde Kalender](#fremde-kalender)
- [Offene Prüfungen](#offene-prüfungen)

## Testumgebung

| | |
|---|---|
| Rechner | Intel Core i5-10500T, 16 GB Arbeitsspeicher |
| Windows | Windows 11 Pro |
| Linux | Ubuntu 24.04 in der Linux-Umgebung von Windows (WSL) |
| macOS | MacBook Pro mit Apple M1 Pro, 16 GB Arbeitsspeicher, macOS 27.0.1, Node.js 24.24.0; [Vorprüfung](#vorprüfung-macos) des Stands `caea1c9` |

Oberflächentests liefen in der echten App mit eigenen, leeren Datenordnern. Dateidialoge wurden dabei durch feste Antworten ersetzt.

## Automatisierte Tests

Für Version 2.0.0 liefen am 26.12.2026 unter Windows 463 Tests in 53 Dateien, alle bestanden, ebenso die Typprüfungen in `npm run build`. Unter Linux (WSL) bestanden 441 Tests; dort entfallen vier Tests für Windows, die Tests mit den Dateien in `test/import` und die Tests der [Beispielstammbäume](../test/beispiele), die erst nach diesem Stand hinzukamen. Unter macOS liefen zuletzt die 314 Tests der Version 1.0.0; alle bestanden.

Tests mit dem echten Testbestand laufen mit jeder `.ged`-Datei, die in `test/import` liegt. Sie enthalten persönliche Daten und gehören nicht ins Repository.

Die Testabdeckung erfüllt die Vorgaben aus Requirement.md, Abschnitt 11.1 ([Messung](#nachweise-für-version-100)).

## Nachweise je Anforderung

*Test* steht für automatisierte Tests, *App* für einen Durchlauf in der echten Oberfläche.

| Anforderung | Nachweis | Ergebnis |
|---|---|---|
| M-001 bis M-004 Personen anlegen, ändern, löschen | Test `gedcom.test.ts`, `person-name.test.ts`; App per Tastatur | bestanden |
| M-005 bis M-008 Beziehungen | Test `relationships.test.ts`, `relationship.test.ts`, `kinship.test.ts`; App | bestanden |
| M-009 Stammbaum | Test `tree-layout.test.ts`; App | bestanden |
| M-010 große Datenmengen | [Messung](#geschwindigkeit) | bestanden, siehe Hinweis zum Ausschnitt |
| M-011 dauerhafte Speicherung | Test `database.test.ts`, `gedcom.test.ts`; App mit Neustart | bestanden |
| M-012, M-013 Import und Importprobleme | Test `gedcom-import.test.ts`, `gedcom-validation.test.ts`, `gedcom-dedup.test.ts`; App | bestanden |
| M-014, M-015 Export und Erhalt der Inhalte | Test `gedcom-export.test.ts`, `gedcom-preserve.test.ts`; App | erneuter Import bestanden; Lesbarkeit in einem anderen Programm offen |
| M-016 Sicherung | Test `backup-service.test.ts`; App in leerer Installation | bestanden |
| M-017 Windows | [Pakete](#pakete) | startet; nicht signiert |
| M-018 Linux | [Pakete](#pakete) | startet in WSL und in Docker ([Starttest](#starttest-unter-linux)); 2.0.0-beta.4 im [Ubuntu-Desktop](#ubuntu-desktop) einer virtuellen Maschine geprüft |
| M-019 macOS | [Vorprüfung macOS](#vorprüfung-macos) | startet, Abnahmeschritte 1 bis 9 bestanden; nicht signiert |
| M-020 Docker (Version 2.1) | [Prüfung des Servers](#docker-version-21) | Server bestanden; Image und Container offen |
| M-021 erweiterte Angaben | Test `details.test.ts`, `life-events.test.ts`, `notes.test.ts`; App | bestanden |
| M-022 Zugänglichkeit | [Prüfung](#barrierefreiheit) | bestanden, Prüfung mit Vorleseprogramm offen |
| M-023 Schutz des Bestands | Test `gedcom-import.test.ts`, `backup-service.test.ts`, `database.test.ts` | bestanden |
| S-001 Suche und Filter | Test `person-search.test.ts`; Messung | bestanden |
| S-002, S-003 Ansichten und Zweige | Test `tree-layout.test.ts`, `kinship.test.ts` | bestanden |
| S-004 Sicherung im laufenden Betrieb | App | vollständige Sicherung bestanden; inkrementell nicht vorhanden |
| S-005 Namensformen | Test `details.test.ts`, `media.test.ts` | bestanden |
| S-006 Genauigkeit | Test `place-accuracy.test.ts`; App | Orte bestanden; Datum nur als freier Text |
| S-007 Dubletten | Test `gedcom-dedup.test.ts` | gleiche Namen; ähnliche Schreibweisen werden nicht erkannt |
| S-008 Anleitungen | [Installationsanleitung](Installation.md) | vorhanden, Freigabe offen |
| S-009 Protokollierung | Test `event-log.test.ts` | bestanden |

## Import, Export und Sicherung mit dem Testbestand

Der Testbestand nach Requirement.md, Abschnitt 7.1, wurde am 23.12.2026 lokal in vier leeren Installationen geprüft: importiert, aus einer Sicherung wiederhergestellt und nach dem Export in beiden Versionen erneut importiert.

| Anzahl | Import | nach Sicherung | nach Export 7.0 | nach Export 5.5.1 |
|---|---:|---:|---:|---:|
| Personen | 233 | 233 | 233 | 233 |
| Familien (Importprüfung) | 79 | – | 79 | 79 |
| mit Geschlecht | 233 | 233 | 233 | 233 |
| mit Geburtsdatum | 180 | 180 | 180 | 180 |
| mit Geburtsort | 107 | 107 | 107 | 107 |
| verstorben | 85 | 85 | 85 | 85 |
| mit Sterbedatum | 73 | 73 | 73 | 73 |
| Eltern-Kind-Beziehungen | 291 | 291 | 291 | 291 |
| Partnerschaften | 74 | 74 | 74 | 74 |
| Heiraten / Scheidungen | 17 / 5 | 17 / 5 | 17 / 5 | 17 / 5 |
| weitere Namen / Ereignisse | 76 / 25 | 76 / 25 | 76 / 25 | 76 / 25 |
| Quellen / Belege | 18 / 196 | 18 / 196 | 18 / 196 | 18 / 196 |
| Medien | 31 | 31 | 31 | 31 |

Hier sind Anzahlen verglichen. Den Vergleich der Inhalte übernehmen die Rundlauftests in `gedcom-export.test.ts`. Die Importprüfung nennt für die Originaldatei 32 Medieneinträge, übernommen werden 31: Zwei Einträge verweisen auf dieselbe Datei und werden zusammengefasst.

## Geschwindigkeit

Gemessen im Entwicklungsstand der App unter Windows mit erfundenen Stammbäumen. Je Vorgang gab es fünf Durchläufe, beim Start drei (bei 20 MB einen); angegeben ist der langsamste.

| Vorgang | Vorgabe | 233 Personen | 1.000 Personen | 30.000 Personen (20 MB) |
|---|---:|---:|---:|---:|
| Start bis alle Daten geladen sind | 3 s | 0,63 s | 0,82 s | 2,96 s |
| Personenliste öffnen | 2 s | 0,03 s | 0,04 s | 0,08 s |
| Suche | 2 s | 0,02 s | 0,02 s | 0,04 s |
| Person im Baum auswählen | 1 s | 0,02 s | 0,11 s | 0,13 s |
| Stammbaum anzeigen | 5 s | 0,10 s | 0,15 s | 0,16 s |
| Import prüfen und übernehmen | 30 s | 0,21 s | 0,52 s | 20,9 s |

Der Start der fertigen Windows-Pakete wurde mit 233 Personen eigens gemessen:

| Paket | Vorgabe | langsamster von drei Starts |
|---|---:|---:|
| installierbare Version (Programm aus `win-unpacked`) | 3 s | 0,61 s |
| portable Version | 3 s | **9,7 s, Vorgabe nicht erfüllt** |

Die portable Datei entpackt sich bei jedem Start. Danach ist sie so schnell wie die installierte Version. Der allererste Start dauerte 10,5 Sekunden.

**Hinweis zum Ausschnitt:** Ab 500 Personen zeigt der Baum nur die 500 Personen, die der ausgewählten am nächsten stehen. Die Zeiten für 1.000 und 30.000 Personen gelten für diesen Ausschnitt.

Die Messung deckte zwei Schwächen auf, die behoben sind: Ein 20-MB-Import dauerte vorher länger als 50 Sekunden, weil die App bei jeder Beziehung alle vorhandenen neu las und Datenbankbefehle ständig neu vorbereitete. Je nach Auslastung des Rechners dauert er jetzt 13 bis 21 Sekunden.

## Sicherheit und Datenschutz

| Prüfung | Nachweis | Ergebnis |
|---|---|---|
| Fremde Seiten und Dateien lassen sich nicht im App-Fenster öffnen | Test `window-security.test.ts` | bestanden |
| Medien öffnen keine fremden Rechner und keine Orte außerhalb des Medienordners | Test `media.test.ts` | bestanden |
| Eingaben erzeugen keine zusätzlichen GEDCOM-Zeilen | Test `gedcom-export.test.ts` | bestanden |
| Private Personen gelangen nicht in den Export | Test `gedcom-preserve.test.ts`, `sources.test.ts`, `notes.test.ts`, `media.test.ts` | bestanden |
| Protokoll enthält keine Namen, Pfade oder Kennungen | Test `event-log.test.ts` | bestanden |
| Beschädigte oder zu neue Sicherungen ändern nichts | Test `backup-service.test.ts` | bestanden |
| Eigene Prüfung auf SQL-Injection und XSS, Messung des Netzwerkverkehrs | Tests `sql-injection.test.ts`, `pages.test.tsx` und [Prüfung in der App](#nachweise-für-version-100) | bestanden (Netzwerkverkehr nur unter macOS) |
| Electron-Fuses | `npx @electron/fuses read` | macOS: bestanden ([Nachprüfung](#nachprüfung-zu-a-12-und-a-13)); Linux: bestanden ([Starttest](#starttest-unter-linux)); Windows: [gesetzt](#schutzeinstellungen-für-windows-und-linux), die portable Version [startet](#starttest-unter-windows), Sperren dort noch nicht geprüft (Abweichung A-12) |

## Barrierefreiheit

| Prüfung | Verfahren | Ergebnis |
|---|---|---|
| Tastatur | 13 Aufgaben nur mit Tastendrücken: Person anlegen und ändern, Kind anlegen, suchen, löschen und zurückholen, Import, Export, Stammbaum, Quelle, Sicherung, Einstellung, Hilfe, Menü überspringen | alle gelungen |
| Sichtbarer Fokus | bei jedem angesprungenen Element geprüft | überall sichtbar, nie verdeckt |
| Kontrast | Text mindestens 4,5:1, große Schrift und Feldränder 3:1, auf 12 Seiten und Formularen | erfüllt |
| Beschriftungen, Überschriften, Verweise | eigenes Prüfskript auf denselben Seiten | keine Befunde |
| Zoom | 200 Prozent und 320 Pixel Breite | nichts läuft seitlich über; der Stammbaum hat einen eigenen verschiebbaren Bereich |

Behoben wurden dabei zu schwache Feldränder (2,5 bis 2,7:1) und der verlorene Fokus nach einem Seitenwechsel. Neu ist der Sprung **Zum Inhalt springen**.

Bekannt ist: Nach **Rückgängig** und nach dem Speichern einer Quelle liegt der Fokus auf keinem Element. Der nächste Druck auf die Tabulatortaste macht an derselben Stelle der Seite weiter. Ein Vorleseprogramm könnte die Stelle verlieren.

Das Prüfskript ersetzt kein vollständiges WCAG-Gutachten. Nicht geprüft sind Vorleseprogramme.

## Pakete

Gebaut am 23.12.2026 aus dem Programmstand `0a22fa8`. Jede geprüfte Variante lief mit erfundenen Daten in einem eigenen Datenordner: Import, Bilder, Sicherung und Neustart, unter Windows zusätzlich die Wiederherstellung in einem leeren Bestand.

| Paket | Ergebnis |
|---|---|
| Windows, installierbar (`Ancestry Bonsai Setup 0.1.0.exe`) | Das enthaltene Programm läuft. Die Installation selbst wurde mit diesem Stand nicht ausgeführt, um die vorhandene Installation nicht zu verändern. |
| Windows, portabel (`Ancestry Bonsai 0.1.0.exe`) | läuft, Daten liegen neben der Programmdatei |
| Linux, AppImage | läuft in WSL |
| Linux, deb | Das enthaltene Programm läuft in WSL, alle Abhängigkeiten sind verfügbar. Nicht installiert. |
| macOS, App und DMG für Apple-Prozessoren | Stand `caea1c9` auf einem Mac gebaut. Die App aus `dist/mac-arm64` läuft, siehe [Vorprüfung macOS](#vorprüfung-macos). Die DMG-Datei wurde nicht installiert. |

In der Linux-Umgebung bestanden mit diesem Stand 218 Tests. Zehn wurden übersprungen, weil sie den lokalen Testbestand brauchten.

## Vorprüfung macOS

Am 23.12.2026 auf dem Mac aus der [Testumgebung](#testumgebung) mit dem Stand `caea1c9`: `npm ci`, `npm test` und `npm run package:mac`. Danach liefen die Schritte 1 bis 9 des [Abnahmeprotokolls](Abnahmeprotokoll.md) mit der gebauten App `dist/mac-arm64/Ancestry Bonsai.app`.

**Vorgehen:** Die App lief bei jedem Schritt mit `--user-data-dir` in einem neuen, leeren Ordner. Ein Vergleich der Dateiangaben vorher und nachher zeigt: Im Datenordner der installierten App änderte sich nur ein Grafik-Zwischenspeicher, den die gleichzeitig laufende installierte App selbst schreibt. Datenbank und alle anderen Dateien blieben unverändert. Gesteuert wurde die echte Oberfläche über die Entwicklerschnittstelle von Electron (`--remote-debugging-port`, `--inspect`). Datei-Dialoge lieferten feste Antworten. Rückfragen wurden mit Ja beantwortet, ihr Text festgehalten. Die Tastatur wurde mit echten Tastendrücken geprüft. Testbestand war `gramps-web-export-20261223124704.ged` (GEDCOM 7.0).

**Automatisierte Tests:** 218 bestanden, 10 übersprungen. Die übersprungenen Tests erwarten die Dateien `gramps-web-export-20261222095747.ged` und `gramps-web-export-20261222100125.ged`. In `test/import` lag nur die neuere Datei. Der Rundlauf mit dem echten Testbestand ist unter macOS daher nur über die Oberfläche geprüft.

**Paketbau:** Bau ohne Fehler. Die App ist ad hoc signiert und nicht notarisiert (Abweichung A-01). `npm ci` meldet 13 bekannte Schwachstellen in Abhängigkeiten (8 mittel, 5 hoch); sie wurden nicht einzeln bewertet.

| Nr. | Schritt | Ergebnis |
|---:|---|---|
| 1 | Start ohne Daten | Hinweis „Noch kein Stammbaum vorhanden“; die Datenbank liegt im angegebenen leeren Ordner |
| 2 | Import | ohne Fehlermeldung und ohne nicht auflösbare Referenzen; 233 Personen neu angelegt |
| 3 | Importprüfung | 233 Personen, 79 Familien, 18 Quellen, 32 Medieneinträge |
| 4 | Fünf Personen | per Skript mit der Originaldatei verglichen: Name, Geschlecht, Geburt und Tod mit Datum und Ort, Eltern, Partner, Kinder, Heirat. Alle fünf stimmen in allen Angaben überein; vier davon sind verstorben, drei haben eine Heirat. |
| 5 | Person anlegen, ändern, löschen | Änderungen sofort sichtbar; Löschen fragt nach und lässt sich rückgängig machen |
| 6 | Elternteil, Partner, Kind | über „Neue Person anlegen“ im Beziehungsformular angelegt; nach Beenden und Neustart alle drei Beziehungen vorhanden |
| 7 | Sicherung | in einer zweiten leeren Installation wiederhergestellt; alle Anzahlen der folgenden Tabelle gleich |
| 8 | Export | GEDCOM 7.0 und 5.5.1 in je einer leeren Installation importiert; je 237 Personen und 82 Familien, alle Anzahlen gleich |
| 9 | Geschwindigkeit, Tastatur, Fehlermeldungen | siehe unten |

Zu Schritt 7 und 8 enthielt der Bestand die 233 importierten und 4 in Schritt 5 und 6 angelegte Personen. Die 3 zusätzlichen Familien gehören zu diesen Testpersonen.

| Anzahl | Import | Bestand vor Sicherung und Export | nach Sicherung | nach Export 7.0 | nach Export 5.5.1 |
|---|---:|---:|---:|---:|---:|
| Personen | 233 | 237 | 237 | 237 | 237 |
| mit Geschlecht männlich oder weiblich | 224 | 224 | 224 | 224 | 224 |
| mit Geburtsdatum / Geburtsort | 180 / 107 | 180 / 107 | 180 / 107 | 180 / 107 | 180 / 107 |
| verstorben / mit Sterbedatum | 85 / 73 | 85 / 73 | 85 / 73 | 85 / 73 | 85 / 73 |
| Eltern-Kind-Beziehungen | 291 | 293 | 293 | 293 | 293 |
| Partnerschaften | 74 | 75 | 75 | 75 | 75 |
| Heiraten / Scheidungen | 17 / 5 | 17 / 5 | 17 / 5 | 17 / 5 | 17 / 5 |
| weitere Namen / Ereignisse | 76 / 25 | 76 / 25 | 76 / 25 | 76 / 25 | 76 / 25 |
| Quellen / Belege / Medien | 18 / 196 / 31 | 18 / 196 / 31 | 18 / 196 / 31 | 18 / 196 / 31 | 18 / 196 / 31 |

Die Zahlen des Imports stimmen mit der Prüfung unter Windows überein. Die dort genannten 233 Personen „mit Geschlecht“ schließen 9 Personen mit der Angabe „unbekannt“ ein.

Vor dem Export meldet die App, was nicht übertragen wird: bei 7.0 eine gemeinsame Notiz (`SNOTE`, Abweichung A-13). Bei 5.5.1 kommen hinzu: 1 Art der Abstammung, 23 Erläuterungen im Wortlaut zu Datum und Abstammung, 2 Zeugen.

**Geschwindigkeit** (Zeit vom Start des Programms, bis die Statuszeile „Bereit“ zeigt; bei den Vorgängen je fünf Durchläufe, angegeben ist der langsamste):

| Vorgang | Vorgabe | gemessen |
|---|---:|---:|
| erster Start nach dem Bau, leerer Ordner | 3 s | **3,47 s, Vorgabe nicht erfüllt** (einmal gemessen, A-11) |
| Start, leerer Ordner (drei neue Ordner) | 3 s | 0,43 s |
| Start mit 233 Personen (drei Starts) | 3 s | 0,40 s |
| Start mit 237 Personen nach Schritt 6 | 3 s | 0,72 s |
| Import übernehmen, 233 Personen | 30 s | 0,05 s |
| Personenliste öffnen | 2 s | 0,03 s |
| Suche | 2 s | 0,01 s |
| Stammbaum anzeigen | 5 s | 0,22 s |
| Person im Baum auswählen | 1 s | 0,03 s |

**Tastatur:** Der erste Tabulatorschritt erreicht „Zum Inhalt springen“, danach die Navigation, die Suche und den Inhalt. Eine Person ließ sich nur mit der Tastatur anlegen und speichern. Der Fokus war bei jedem angesprungenen Element sichtbar. Nach dem Speichern liegt er auf dem Inhaltsbereich, und der nächste Tabulatorschritt geht dort weiter.

**Fehlermeldungen:**

| Fall | Meldung | Daten |
|---|---|---|
| Person ohne Namen speichern | „Bitte mindestens einen Vor- oder Nachnamen angeben.“ am Feld, Fokus im Feld Vorname | nichts gespeichert |
| Textdatei als GEDCOM importieren | „Prüfung fehlgeschlagen: Ungültige GEDCOM-Zeile 1.“ | keine Importprüfung, nichts übernommen |
| Beschädigte Sicherung wiederherstellen | „Wiederherstellung fehlgeschlagen: Die Datei ist kein lesbares Sicherungsarchiv.“ | Bestand unverändert |

Nicht geprüft wurden die Installation aus der DMG-Datei, der Start über den Finder mit der Warnung für nicht signierte Apps und Schritt 10.

## Nachprüfung zu A-12 und A-13

Am 23.12.2026 auf demselben Mac, nach der Vorprüfung, mit dem Stand `caea1c9` und den Korrekturen auf dem Branch `fix/a12-a13`. Wiederholt wurden nur die betroffenen Punkte, nicht die Schritte 1 bis 9. Jeder Start lief mit `--user-data-dir` in einem neuen, leeren Ordner.

**A-12, gebaute App aus `dist/mac-arm64`:**

| Prüfung | Ergebnis |
|---|---|
| `npx @electron/fuses read` | `RunAsNode`, `EnableNodeOptionsEnvironmentVariable` und `EnableNodeCliInspectArguments` aus; `EnableEmbeddedAsarIntegrityValidation` und `OnlyLoadAppFromAsar` ein |
| eigener Code über `ELECTRON_RUN_AS_NODE` oder `NODE_OPTIONS` | wird nicht ausgeführt |
| Start mit `--inspect` | öffnet keine Schnittstelle |
| Kopie der App mit verändertem Archiv, neu signiert | bricht beim Start ab |
| Signatur und normaler Start | gültig; die App startet und zeigt den Hinweis auf den leeren Stammbaum |

Weiter möglich ist `--remote-debugging-port`; damit wurde auch hier der Start gemessen. Die Schutzeinstellungen galten zu diesem Zeitpunkt nur für das Mac-Paket.

**A-13, Oberfläche aus demselben Programmstand mit Electron aus `node_modules`, Dateidialoge mit festen Antworten:** Die Importprüfung nennt 1 Notiz ohne Bezug. Der Export enthält sie in 7.0 und 5.5.1 mit unverändertem Text. Beide Dateien ließen sich in je einer leeren Installation wieder importieren: 233 Personen, 79 Familien, 1 Notiz ohne Bezug. Beim Export nach 7.0 fehlt nichts mehr. Beim Export eines Zweigs wird die Notiz weggelassen und gemeldet; für private Personen prüft das ein automatisierter Test.

### Erster Start aus der DMG-Datei

Am 23.12.2026 auf demselben Mac mit dem Paket aus dem Programmstand `c24b762`. Die App wurde aus der DMG-Datei in einen Testordner kopiert, nicht nach „Programme“, damit die vorhandene Installation unverändert bleibt. Gemessen wurde vom Start des Programms, bis die Statuszeile „Bereit“ zeigt, jeweils mit `--user-data-dir` in einem neuen, leeren Ordner.

| Vorgang | Vorgabe | gemessen |
|---|---:|---:|
| erster Start der kopierten App | 3 s | **6,6 s, Vorgabe nicht erfüllt** (einmal gemessen, A-11) |
| drei weitere Starts | 3 s | 0,58 s |
| erster Start nach zwei Paketbauten, App aus `dist/mac-arm64` | 3 s | 2,4 s und 2,2 s |

Die DMG-Datei wurde auf demselben Mac gebaut. Die Warnung von macOS für heruntergeladene Apps und der Start über den Finder sind damit nicht geprüft.

## Nachweise für Version 1.0.0

Am 23.12.2026 auf dem Mac aus der [Testumgebung](#testumgebung) mit dem Stand `7fd6a0a`. Der Programmcode ist derselbe wie im Stand `c24b762`; neu sind Tests und Versionsnummer. Alle Läufe in der App nutzten erfundene Daten und `--user-data-dir` mit einem neuen Ordner. Die Schritte 1 bis 9 des Abnahmeprotokolls wurden nicht wiederholt.

**Testabdeckung** (`npm run test:coverage`; der Befehl schlägt fehl, wenn eine Vorgabe verfehlt wird):

| Bereich | Vorgabe | gemessen |
|---|---:|---:|
| Import, Export, Datenbank und Beziehungen, Zweige | 90 % | 94,5 % |
| gesamter Code, Anweisungen | 70 % | 74,0 % |

Welche Dateien zum ersten Bereich zählen, steht in `vitest.config.mts`. Ohne den Testbestand in `test/import` sind es 94,4 % und 74,0 %. `src/main/index.ts` mit den Aufrufen zwischen Oberfläche und Datenbank wird von keinem automatisierten Test ausgeführt.

**SQL-Injection:** Fünf Angriffstexte in Namen, Notizen, Kennungen und Importdateien werden als Text gespeichert; Tabellen und vorhandene Personen bleiben unverändert (`sql-injection.test.ts`).

**XSS:** Schadcode in den Textfeldern erscheint nur als Text. Automatisiert geprüft sind 14 Ansichten (`pages.test.tsx`), in der gebauten App 13 Ansichten einschließlich Personenformular und entfernter Personen. Nichts wurde ausgeführt, es entstanden keine fremden Elemente. Auch absichtlich gestartete Versuche blieben gesperrt: Netzabruf, fremdes Bild, eingefügtes Skript, `eval`, neues Fenster und Wechsel auf eine fremde Seite.

**Netzwerkverkehr:** In einem Lauf durch alle Seiten mit eingetragenen Netzadressen als Mediendatei öffnete die gebaute App keine Verbindung außer der Schnittstelle, über die sie für die Prüfung gesteuert wurde. Grundlage sind das Netzprotokoll von Electron, die im Abstand von 0,7 Sekunden abgefragten offenen Verbindungen und ein eigener Testserver, bei dem kein Aufruf ankam. Import, Export und Sicherung liefen dabei nicht.

**Speichermangel und Abbruch** (App aus demselben Programmstand mit Electron aus `node_modules`, Dateidialoge mit festen Antworten; dazu `write-failures.test.ts` und `damaged-data.test.ts`):

| Fall | Ergebnis |
|---|---|
| Datenträger voll, Import von 20.000 Personen | Import abgelehnt, die 5 vorhandenen Personen bleiben, Datenbank unbeschädigt |
| Datenträger voll, Sicherung und Export über vorhandene Dateien | abgelehnt, die alten Dateien bleiben erhalten, keine Reste |
| danach wieder Platz | Import, Sicherung und Export gelingen |
| App während des Imports hart beendet (`kill -9`, dreimal zu verschiedenen Zeitpunkten) | nach dem Neustart 5 Personen wie zuvor, Datenbank unbeschädigt, erneuter Import gelingt |

**Meldung bei vollem Datenträger (A-14):** Sie war englisch und technisch und wurde danach korrigiert (`2ebc38f`). Mit diesem Stand über die Schaltflächen der Oberfläche geprüft: Sicherung, Export und Import melden „… fehlgeschlagen: Der Datenträger ist voll. Bitte geben Sie Speicherplatz frei und versuchen Sie es erneut.“ Alle Tests und die Vorgaben zur Testabdeckung sind auch damit erfüllt.

**Paket:** `npm run package:mac` ohne Fehler, Signatur gültig, Version 1.0.0, Fremdcode über `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` und `--inspect` gesperrt. Der erste Start nach dem Bau dauerte **3,4 s, Vorgabe von 3 s nicht erfüllt** (A-11), zwei weitere Starts je 0,4 s. Das Paket mit der Korrektur zu A-14 (`2ebc38f`) besteht dieselben Prüfungen; sein erster Start dauerte 3,8 s, weitere Starts 0,4 s.

### Schutzeinstellungen für Windows und Linux

Am 23.12.2026 mit dem Stand `20ce245`. Die Programme für Windows und Linux (x64) wurden auf dem Mac gebaut (`electron-builder --dir`) und nur untersucht, **nicht gestartet**. Installationspakete entstanden dabei nicht.

| Prüfung | Windows | Linux |
|---|---|---|
| `RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, `EnableNodeCliInspectArguments` | aus | aus |
| `OnlyLoadAppFromAsar` | ein | ein |
| `EnableEmbeddedAsarIntegrityValidation` | ein; die eingetragene Prüfsumme stimmt mit dem Programmarchiv überein | aus, weil Electron das Archiv dort nicht prüfen kann |

Die Mac-App aus demselben Stand hat unveränderte Einstellungen, eine gültige Signatur und startet; Fremdcode bleibt gesperrt. Ihr erster Start dauerte 3,3 s (A-11), weitere 0,4 s. Alle 314 Tests bestehen.

### Starttest unter Linux

Am 23.12.2026 in Docker auf dem Mac, mit x64-Emulation, virtuellem Bildschirm und erfundenen Daten in neuen, leeren Ordnern. Zeiten sind wegen der Emulation nur Anhaltspunkte. Das `.deb` wurde auf dem Mac mit gz statt xz gepackt, weil dort `xz` fehlt; das endgültige Paket entsteht unter Linux.

**Stand `e4c3c4d`, Ubuntu 24.04:**

| Prüfung | Ergebnis |
|---|---|
| `.deb` auf einem System ohne Audiobibliothek installieren | **App startet nicht** (`undefined symbol: snd_device_name_get_hint`): `apt` wählte `liboss4-salsa-asound2` für `libasound2` (Abweichung A-15) |
| `.deb` mit `libasound2t64` | startet in 3,5 s mit leerem Stammbaum; eine angelegte Person ist nach dem Neustart noch da |
| AppImage | Inhalt startet und speichert; dafür entpackt und mit `--no-sandbox` gestartet, nicht als fertige Datei |
| `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, `--inspect` (A-12) | gesperrt; in einer Kopie ohne die Schutzeinstellungen lief fremder Code über `ELECTRON_RUN_AS_NODE`, auch mit `NODE_OPTIONS`, und `--inspect` war offen |

**Stand `f7639e7` mit korrigierter Abhängigkeit**, `.deb` jeweils auf einem frischen System installiert, gestartet, Person angelegt und neu gestartet:

| System | Audiobibliothek | Ergebnis |
|---|---|---|
| Ubuntu 24.04 | `libasound2t64` | bestanden |
| Ubuntu 22.04 | `libasound2` | bestanden |
| Debian 12 | `libasound2` | bestanden |

Nicht geprüft sind das Anwendungsmenü, die Bedienung auf einem echten Desktop und `npm test` unter Linux mit diesem Stand.

### Starttest unter Windows

Am 23.12.2026 mit dem Stand `34652af`. Der Auftraggeber hat die portable Version `Ancestry Bonsai 1.0.0.exe` unter Windows gestartet: **Sie startet.** Damit läuft die App dort auch mit eingeschalteter Prüfung des Programmarchivs. Startzeit, Windows-Version und weitere Schritte wurden nicht festgehalten.

Die Datei wurde auf dem Mac gebaut, mit NSIS 3.12 (`-c.toolsets.nsis=1.2.1`, in electron-builder noch Beta), weil das übliche NSIS dort nicht läuft. Portable Version und Installationsdatei enthalten genau das gebaute Programm und keine Stammbaumdaten; die Prüfsumme passt zum Programmarchiv.

Nicht geprüft sind die Installationsdatei, die Sperren für fremden Code und das Verhalten bei verändertem Programmarchiv.

### Endgültige Pakete für Windows und Linux

Gebaut am 23.12.2026 aus dem Stand `f6683ff`: Windows auf dem Windows-Rechner aus der [Testumgebung](#testumgebung), Linux in WSL (Ubuntu 24.04). Alle Läufe nutzten erfundene Daten in neuen, leeren Ordnern.

**Automatisierte Tests:** 320 von 320 bestehen unter Windows, einschließlich der Tests mit dem echten Testbestand. In WSL ohne Testbestand bestehen 308 von 308.

| Prüfung | Windows, Programm | Windows, portabel | Linux, deb | Linux, AppImage |
|---|---|---|---|---|
| Start, Person anlegen, zwei Neustarts | bestanden | bestanden | bestanden | bestanden |
| langsamster von drei Starts (Vorgabe 3 s) | 1,5 s | **10,4 s** (A-09) | 0,7 s | 1,7 s |
| Import, Bilder, Sicherung, Neustart (Kopie) | bestanden | nicht wiederholt | bestanden | bestanden |
| Wiederherstellung in leerem Bestand (Kopie) | bestanden | nicht wiederholt | nicht geprüft | nicht geprüft |

„Kopie“ heißt: dasselbe Programm mit geöffneten Schutzeinstellungen, weil sich die Dateidialoge sonst nicht steuern lassen. Das deb-Paket wurde in WSL entpackt, nicht installiert; seine Abhängigkeiten sind verfügbar.

**Schutzeinstellungen (A-12), Windows und Linux:** `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` und `--inspect` bewirken nichts. In der entsperrten Kopie lief fremder Code über `ELECTRON_RUN_AS_NODE`, und `--inspect` war offen; `NODE_OPTIONS` allein wirkte auch dort nicht. Unter Windows bricht der Start mit einem veränderten Programmarchiv ab („ASAR Integrity Violation“).

**Setup:** Die Installationsdatei enthält genau das geprüfte Programm (Dateivergleich). Sie wurde nicht ausgeführt, um die vorhandene Installation nicht zu verändern.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai Setup 1.0.0.exe` | `186768a23503a5f8cef9b52a08c4a606013a779c1449ae37e9beb568d73f11f1` |
| `Ancestry Bonsai 1.0.0.exe` | `42cbd51c20f6c412cf0efff1256c08a0b7044b54f5e808138703386385c9d09d` |
| `Ancestry Bonsai-1.0.0.AppImage` | `cdffc41f24fdc0e11def03be935f29c1b9098bac9cc77bd4cc335ccd163e5f53` |
| `ancestry-bonsai_1.0.0_amd64.deb` | `54e97d2c98b9953fcf498d48cb61b0f68c370c12b9ffc412b0ee7a8e261ed712` |

## Geräteabgleich, Etappe 1

Stand: 24.12.2026, Entwicklungsstand nach Version 1.0.0 mit Schema 10, unter Windows. Bis auf die Testdateien aus `test/import` sind alle Daten erfunden. Oberfläche, Ordner und Pakete der App waren nicht Teil der Prüfung.

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 361 von 361 Tests bestehen |
| Zufällige Abläufe mit drei Geräten: 440 Abläufe mit je 70 Schritten, Pakete unvollständig, vertauscht und doppelt zugestellt | alle Geräte enden im selben gültigen Bestand, auch ein später hinzugekommenes viertes; alle Widersprüche lassen sich entscheiden |
| Sechs absichtlich eingebaute Fehler, zum Beispiel Vorrang nach Eintreffen statt nach Zähler | alle fallen in den Tests auf |
| Einrichten mit den beiden GEDCOM-Dateien aus `test/import`, je 233 Personen, nur im Arbeitsspeicher | Bestand unverändert, ein zweites Gerät erhält denselben |
| Testabdeckung mit `npm run test:coverage` | Vorgaben erfüllt: 95,3 % der Zweige bei Import, Export, Datenbank und Beziehungen (Vorgabe 90 %), 77,3 % der Anweisungen insgesamt (Vorgabe 70 %). Die vier neuen Dateien für den Abgleich liegen zwischen 95,1 % und 100 % der Zweige |

`npm test` führt jedes Mal 40 dieser Abläufe aus. Meldet er einen gescheiterten Ablauf, wiederholt `SYNC_SEED=<Nummer>` genau diesen; `SYNC_RUNS` erhöht die Anzahl.

## Geräteabgleich, Etappe 2

Stand: 24.12.2026, unter Windows, nur erfundene Daten.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests mit `npm run test:coverage` | 401 von 401 bestehen, Vorgaben zur Testabdeckung erfüllt |
| Mehrere Geräte mit echten Dateien in einem örtlichen Ordner | Arbeit ohne Verbindung, fehlende, halbe, vertauschte und umbenannte Dateien, falsches Kennwort, neuere Programmversion, kopierte Datenbank und wiederhergestellte Sicherung sind geprüft; der Bestand bleibt gültig |
| Gebaute App zweimal gleichzeitig, über die Oberfläche bedient | Einrichten, Verbinden, Übernehmen, Warten bei offenem Formular, Widerspruch entscheiden, Ablegen beim Beenden, Neustart ohne Kennwort, Sicherung wiederherstellen, Stand für alle festlegen und Abgleich beenden gelingen |
| App hart beendet, bei 5000 Personen: fünfmal beim Verbinden, viermal beim Übernehmen von 3000 weiteren | Bestand jedes Mal unverändert und Datenbank unbeschädigt; danach gelingt der Abgleich vollständig. Wird die App kurz nach dem Verbinden abgebrochen, fragt sie erneut nach dem Kennwort |
| Sicherung mit Schema 9, wie Version 1.0.0 sie anlegt | lässt sich in einem neuen Datenordner wiederherstellen und als Grundlage einrichten |
| Automatische Prüfung der Einstellungsseite auf Kontrast, Beschriftungen und Umbruch (1180, 590 und 320 Pixel) | keine Auffälligkeiten |
| Portables Windows-Paket 2.0.0-beta.1 (25.12.2026) | startet, legt Daten neben der Programmdatei ab, behält sie nach dem Neustart; zwei Kopien des gepackten Programms gleichen über einen Ordner ab. SHA-256 `c7396ba3f8cfdf6a558e940f0c8a050eb3482bda254838c695312cc05342b88c` |
| Dauer bei 5000 Personen | Einrichten 2,1 s, Verbinden 1,6 s, Durchlauf ohne Änderung unter 10 ms, nach dem Speichern 0,4 s, Übernehmen 0,8 s |

**Praxistest des Auftraggebers (gemeldet am 25.12.2026):** Der Abgleich zwischen Windows und Mac über OneDrive hat funktioniert. Einzelne Schritte und Versionen der Betriebssysteme wurden nicht festgehalten.

**Nicht geprüft:** Google Drive, längere Arbeit ohne Internet über einen Cloud-Dienst, Dateien, die nur online liegen, Linux einschließlich seines Schlüsselspeichers, der Schlüsselspeicher von macOS im Einzelnen, ein Installationspaket mit dem Abgleich, Vorleseprogramm.

### Aufräumen, Geräte entfernen und Rückfrage

Stand: 25.12.2026, unter Windows, nur erfundene Daten, örtlicher Ordner.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests mit `npm run test:coverage` | 425 von 425 bestehen, Vorgaben zur Testabdeckung erfüllt |
| Zufällige Abläufe mit bis zu vier Geräten, Aufräumen, Entfernen, Neustarts und neuen Geräten | 52 Abläufe enden auf allen Geräten und auf einem neu verbundenen gleich; keine Änderung fehlt |
| Zufällige Abläufe, bei denen jedes Gerät eine eigene Ordnerkopie hat und Dateien verspätet und ungeordnet ankommen, wie bei einem Cloud-Dienst | 40 Abläufe enden gleich; keine Person fehlt |
| Abbruch an jeder einzelnen Schreib- und Löschstelle des Aufräumens | ein neues Gerät erhält danach jedes Mal den vollständigen Bestand |
| Neun absichtlich eingebaute Fehler | sieben fielen sofort auf; für die beiden übrigen wurden Tests ergänzt |
| App hart beendet: viermal rund um das Schreiben des Gesamtstands bei 5101 Personen, viermal mitten im Löschen | Bestand unbeschädigt, das Aufräumen wird beim nächsten Start beendet, ein neues Gerät erhält alles |
| Rückfrage in der gebauten App | erscheint von selbst, auch bei minimiertem Fenster (57 s nach der Änderung); „Später“, erneute Rückfrage, offenes Formular und Übernehmen gelingen |
| Gerät über die Oberfläche entfernt und wieder verbunden | seine letzte Änderung bleibt erhalten |
| Version 2.0.0-beta.1 an einem aufgeräumten Ordner | verbindet sich nicht, meldet einen unvollständigen Ordner und ändert nichts |
| Umstieg eines verbundenen Paars von 2.0.0-beta.1 auf beta.2 | Daten und Abgleich laufen weiter; solange ein Gerät beta.1 benutzt, wird nichts gelöscht; danach haben beide alle 119 Personen |
| Portables Windows-Paket 2.0.0-beta.2 (26.12.2026) | startet, legt Daten neben der Programmdatei ab, behält sie nach dem Neustart und beendet sich sauber; zwei Kopien des gepackten Programms gleichen über einen lokalen Ordner ab, die Rückfrage erscheint nach 58 s von selbst und übernimmt erst nach **Übernehmen**. SHA-256 `609feb32e57391615c1afd36ed50091dc748687c1cd2a629619b68ad0a690505` |
| Dauer bei 5101 Personen | Gesamtstand schreiben oder prüfen etwa 0,4 s, Verbinden damit 5,2 s, Durchlauf ohne Änderung unter 10 ms |

**Praxistest des Auftraggebers (gemeldet am 26.12.2026):** Version 2.0.0-beta.2 ließ sich auf dem Mac bauen und starten. Die Rückfrage und das Übernehmen zwischen Windows und Mac haben funktioniert. Der verwendete Cloud-Dienst und die Versionen der Betriebssysteme wurden dabei nicht festgehalten.

**Nicht geprüft:** Aufräumen über OneDrive oder einen anderen Cloud-Dienst, Aufräumen und Entfernen von Geräten auf dem Mac, Linux mit diesem Stand, Installationspakete.

### Doppelte Personen zusammenführen

Stand: 26.12.2026, unter Windows, nur erfundene Daten, örtlicher Ordner.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests mit `npm run test:coverage` | 450 von 450 bestehen, Vorgaben zur Testabdeckung erfüllt |
| Zusammenführen und Rückgängigmachen | alle Angaben beider Einträge bleiben erhalten, Gleiches erscheint einmal; danach ist der frühere Stand genau wiederhergestellt; spätere Änderungen bleiben |
| Zwei Geräte: gleiches Paar zusammengeführt, entfernter Eintrag geändert, verbleibender Eintrag gelöscht | beide Geräte enden im selben Bestand, nichts geht unbemerkt verloren |
| Zufällige Abläufe auf drei Geräten, auch mit Zusammenführen und Trennen | ein Ablauf blieb zunächst beim Abgleich stehen, wenn eine Partnerschaft auf beiden Geräten verschieden eingetragen war; behoben und mit einem Test abgesichert, danach enden 230 Abläufe auf allen Geräten gleich |
| GEDCOM-Export und erneuter Import | Zusatzangaben beider Einträge stehen in der Datei; beide werden beim erneuten Import erkannt |
| Acht absichtlich eingebaute Fehler | fünf fielen sofort auf; für die drei übrigen wurden Tests ergänzt |
| Bedienung in der gebauten App | Auswahl, Vergleich, Rückgängig, Trennen, Ablehnung bei Vater und Kind, Nachfrage beim Verlassen; kein seitliches Verschieben bis 320 Pixel Breite |
| Umstieg eines verbundenen Paars von 2.0.0-beta.2 | Daten und Abgleich laufen weiter; das Gerät mit beta.2 meldet, dass es die neue Fassung braucht, und behält seinen Stand; danach kommt das Zusammenführen an und lässt sich dort trennen |
| Portables Windows-Paket 2.0.0-beta.3 (26.12.2026) | öffnet im selben Ordner die Daten von beta.2 und legt vorher eine Sicherung an; Zusammenführen bleibt nach dem Neustart erhalten und lässt sich trennen; die App beendet sich sauber. Mit dem entpackten Programm desselben Baus gelingen Umstieg eines beta.2-Paars, Zusammenführen über die Oberfläche, Abgleich über einen örtlichen Ordner und Übernehmen über die Rückfrage. SHA-256 `ef5f539df3f8ee8e6788f850e161d6b3ae47ded896a8013af8941d2ebeaabd3e` |

**Bekannte Grenze:** Hatte ein Gerät die Partnerschaft der entfernten Person schon selbst bei der verbleibenden eingetragen und führen dann beide Geräte dasselbe Paar vor dem nächsten Abgleich zusammen, stehen Ereignisse und Belege dieser Partnerschaft danach doppelt da. Verloren geht nichts; das Überzählige lässt sich löschen.

**Gefundener Mangel, behoben mit 2.0.0-beta.4:** Wurde dieselbe portable Windows-Datei ein zweites Mal gestartet, während sie schon lief, löschte ihr Starter Programmdateien der laufenden App aus dem temporären Ordner. Der Stammbaum liegt an anderer Stelle und war nicht betroffen. Beobachtet mit 2.0.0-beta.2; Version 1.0.0 und die übrigen älteren portablen Fassungen sind genauso gebaut. Jetzt entpackt sich jeder Start in einen eigenen Ordner, und ein zweiter Start zeigt nur das offene Fenster.

| Prüfung am portablen Paket 2.0.0-beta.4 (26.12.2026) | Ergebnis |
|---|---|
| Alle Tests mit `npm run test:coverage` | 456 von 456 bestehen, Vorgaben zur Testabdeckung erfüllt |
| Zwei weitere Starts bei minimiertem Fenster | beide beenden sich, das offene Fenster kommt nach vorn, alle 47 Programmdateien bleiben, die App arbeitet weiter |
| Kopie in einem anderen Ordner | läuft daneben mit eigenem Stammbaum |
| Schließen und sofort neu öffnen | die App startet und zeigt alle Personen |
| Nach dem Beenden | keine Reste im temporären Ordner |
| Umstieg von 2.0.0-beta.2, Zusammenführen, Neustart, Trennen | gelingt |

SHA-256 `f51d18bfdc98f9d607bfa790b6cf8b46b064e4bbafcbf52733b7b5daf11012df`. **Grenze:** Eine ältere Fassung erkennt den zweiten Start nicht; sie muss geschlossen sein, bevor die neue im selben Ordner startet. **Nicht geprüft:** zweiter Start der installierten Windows-Version sowie auf macOS und Linux.

**Nicht geprüft:** erneutes Zusammenführen über die Oberfläche nach einer gleichzeitigen Änderung (nur per Test), macOS, Linux, Installationspakete, Abgleich über einen Cloud-Dienst.

### Ubuntu-Desktop

Stand: 26.12.2026. Ubuntu 24.04.5 mit GNOME und Wayland, neu installiert in einer virtuellen Maschine ohne Grafikbeschleunigung, bedient über den Bildschirm, nur erfundene Daten. Geprüft mit den Linux-Paketen 2.0.0-beta.4.

| Prüfung | Ergebnis |
|---|---|
| `.deb` mit `apt` installieren | gelingt ohne zusätzliche Pakete; das AppArmor-Profil der App ist geladen |
| Start aus dem Anwendungsmenü | die App läuft; der Prozessschutz von Chromium ist aktiv |
| GEDCOM-Import, Export und Sicherung über die Dateidialoge | gelingen, Umlaute bleiben erhalten |
| Geräteabgleich zwischen `.deb` und AppImage in getrennten Datenordnern | Einrichten und Verbinden gelingen; die Rückfrage erscheint von selbst, nach **Übernehmen** ist die neue Person da |
| Schließen und neu starten | keine Prozesse bleiben zurück; alle Personen sind da, der Abgleich läuft ohne neue Kennworteingabe weiter |
| Zweiter Start | beendet sich nach 0,3 s, es bleibt bei einem Hauptprozess |
| AppImage | startet ohne zusätzliche Pakete, wegen einer Einstellung von Ubuntu aber mit `--no-sandbox`; deshalb wird das `.deb` empfohlen |

**Gefunden und mit 2.0.0-beta.5 behoben:** Im Menü und in der Leiste stand ein Zahnrad statt des Symbols der App, weil das Paket es nur mit 1024 Pixeln enthielt. Mit 512 Pixeln erschien es in derselben Maschine richtig; die Pakete enthalten jetzt acht Größen von 16 bis 512. Außerdem fehlte im Text der Importprüfung ein Leerzeichen. Mit diesem Stand bestehen 457 Tests unter Windows und 441 unter Linux; dort entfallen vier Tests für Windows und die Tests mit den örtlichen GEDCOM-Dateien.

| Linux-Paket 2.0.0-beta.5 | SHA-256 |
|---|---|
| `.deb` | `46002f2bf5c8df27dfbddeb010e266522bbae09c28c77567fdf7e7c393486df0` |
| AppImage | `84ad8813f06c4055767e2d9b932fc53ca3d2f624b3d2b46246abd01c20a84867` |

**Nicht geprüft:** die Pakete 2.0.0-beta.5 im Desktop, Aktualisieren und Entfernen des `.deb`, Wiederherstellen einer Sicherung im Desktop, Abgleich mit Windows oder Mac, echte Grafikkarte, andere Distributionen.

### Umstieg von Version 1.0.0

Stand: 26.12.2026, unter Windows, nur erfundene Daten: 20 Personen, 17 Beziehungen, Quellen, Belege, Medien, eine private und eine gelöschte Person, geänderte Einstellungen. Geprüft mit den entpackten Programmen der veröffentlichten Version 1.0.0 und von 2.0.0-beta.4 (dasselbe Datenformat wie beta.5); Dateidialoge bekamen feste Antworten.

| Prüfung | Ergebnis |
|---|---|
| Datenbank von 1.0.0 in der neuen Version öffnen | alle Angaben und Einstellungen sind gleich; vorher entsteht genau eine Sicherung `vor-migration-schema-9-….abk` |
| Export mit GEDCOM 7.0 und 5.5.1 vor und nach dem Umstieg | gleicher Inhalt, abgesehen von Zeitpunkt und Programmversion |
| Eigener Datenordner; portabler Datenordner neben der Programmdatei | werden gefunden, die Daten sind gleich |
| Abgleich nach dem Umstieg | ist aus und lässt sich einrichten |
| Version 1.0.0 mit der neuen Datenbank starten | sie meldet einen Fehler (Datenbank aus einer neueren Programmversion) und lässt die Datei unverändert |
| Rückweg wie in der [Installationsanleitung](Installation.md#zurück-zu-version-100) mit der automatisch erstellten Sicherung | Stand von vor dem Umstieg ist vollständig wieder da |
| Rückweg bei selbst gewähltem Datenordner | Version 1.0.0 meldet, dass der Stammbaum fehlt; mit **Standardordner verwenden** startet sie leer. Das Wiederherstellen wurde in diesem Fall nicht wiederholt |
| Danach erneut umsteigen | gelingt; ein vorher eingerichteter Abgleich hält an und fragt nach |
| Sicherung aus 1.0.0 in einer frischen neuen Version wiederherstellen | alle Angaben sind gleich |
| Sicherung aus der neuen Version in 1.0.0 | wird abgelehnt |

**Nicht geprüft:** das Setup über eine installierte Version 1.0.0 und zurück, Umstieg mit der gepackten portablen Datei, macOS und Linux. Das folgt mit den endgültigen Paketen.

### Pakete 2.0.0

Stand: 26.12.2026, gebaut aus `d5c7bf2`, nur erfundene Daten.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests unter Windows mit `--coverage` und unter Linux | bestanden, Vorgaben zur Testabdeckung erfüllt |
| Portable Windows-Datei ersetzt die gepackte Version 1.0.0 im selben Ordner | Daten und Einstellungen gleich, Sicherung vorher angelegt; Start 9,7 s |
| Zusammenführen, Neustart, Trennen | gelingt |
| Zwei weitere Starts bei minimiertem Fenster | beide beenden sich, das Fenster erscheint wieder, alle 47 Programmdateien bleiben; nach dem Beenden keine Reste |
| Verbundenes Paar von 2.0.0-beta.4 auf 2.0.0, örtlicher Ordner | gleicht ohne neues Einrichten weiter ab; Rückfrage nach 59 s |
| Dieselbe Angabe auf beiden Geräten verschieden geändert | **1 Angabe prüfen** erscheint; nach der Entscheidung sind beide Geräte gleich |
| Windows-Setup | nicht ausgeführt; entpackt stimmt jede Datei mit dem geprüften Programm überein |
| `.deb` (entpackt) und AppImage in WSL | starten, legen Daten an und behalten sie; Import, Bilder und Sicherung gelingen; Fremdcode bleibt gesperrt |
| Umstieg von 1.0.0 mit dem Programm aus dem `.deb` in WSL | Daten gleich, Sicherung vorher angelegt |

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.0.0.exe` | `883b4cbaf68553447ae3bbce2588718e52ba9758645ffd4e516a9a810db9ea1b` |
| `Ancestry Bonsai Setup 2.0.0.exe` | `e80242232804bcb5e4b7c78636f37a466fb19f075b798c2774008085dbcff842` |
| `ancestry-bonsai_2.0.0_amd64.deb` | `c7bd30988c3faa42da96284a4140fd10efaa28af346b8ad213332ce23709f9bf` |
| `Ancestry Bonsai-2.0.0.AppImage` | `495d3ff993d54902b07df3a9c75b1df5a6e96ed3c99d6873f65135fe913b49eb` |
| `Ancestry Bonsai-2.0.0-arm64.dmg`, vom Auftraggeber auf dem Mac gebaut | `d87b98d07c88f75db38d677f6845a73d8b7b8e34c05c571047cb816c0f70faf1` |

**Praxistest des Auftraggebers (gemeldet am 26.12.2026):** Zusammenführen und Trennen, Arbeit ohne Internet mit verschieden geänderten Angaben und der Alltag über OneDrive haben geklappt. Einzelergebnisse und die verwendeten Testversionen wurden nicht festgehalten. Version 2.0.0 ließ sich auf dem Mac bauen und startet.

### Pakete 2.14.0

Gebaut am 01.01.2027 aus `15efc75` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten und Wegwerf-Ordnern. Die Tests bestanden: 1973 unter Windows (einer entfällt), 1958 unter Linux (vier entfallen) und 940 für die Android-App (vier entfallen). Unter Linux fehlen zusätzlich zwölf Tests, die Beispieldateien außerhalb des Projekts lesen. Die Datenbank bleibt bei Schema 12.

| Prüfung | Windows | Linux |
|---|---|---|
| Porträt wählen (Quadrat mit simulierter Maus aufziehen), beim Namen und im Stammbaum sehen, nach Neustart noch da, entfernen; Anlegen und Entfernen kommen bei einem Server auf demselben Rechner an | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Im Porträtdialog sind Abbrechen und Speichern im Fenster in Startgröße ohne Scrollen ganz zu sehen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Danach 2.13.0 mit denselben Daten: öffnet den Bestand, behält das Porträt, zeigt es nicht; nach **Zuordnung entfernen** dort bleibt das Porträt und steht in 2.14.0 weiter | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Bestand aus 2.13.0 öffnen, KI-Zugang, Abgleich in beide Richtungen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt, `.deb` und AppImage |
| Bilder vom Server unter Medien, an Person und Beleg, auch nach dem Beenden des Servers | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Lebenslauf, Statistik, Filter, Orte, Fächer, Aufgaben; danach 2.13.0 und wieder 2.14.0 | bestanden, entpackt | bestanden, `.deb` |

Unter Linux muss man nach dem Neustart wieder das Kennwort des Abgleichs eingeben (wie bei 2.13.0). Im ersten Durchlauf tat die Prüfung das nicht, deshalb kam das Entfernen des Porträts nicht beim Server an; mit Kennwort bestanden beide Pakete.

**Android:** Die Testausgabe 2.14.0 auf dem Pixel 7a (**Bonsai Test**, Daten der früheren Prüfung, ohne erreichbaren Server). Ein vorhandenes Bild wurde dafür über die Schnittstelle der App einer Person zugeordnet. Der Porträtdialog passt auf den Bildschirm, **Abbrechen** und **Speichern** ohne Scrollen. Der Auftraggeber hat mit dem Finger ein Quadrat um ein Wort im Bild aufgezogen und gespeichert; der Ausschnitt traf das Wort, beim Namen und auf der Karte im Stammbaum. Der Schalter **Porträts** blendet das Bild aus und wieder ein, nach einem Neustart der App ist es noch da, **Porträt entfernen** nahm es nach der Rückfrage weg, das Bild selbst blieb. Danach wurde die Zuordnung wieder entfernt. Die installierte App blieb unverändert auf 2.13.0.

**Nicht geprüft:** Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die signierte Android-App wurde nur untersucht, nicht gestartet: Version 2.14.0 (21400), dasselbe Zertifikat wie 2.13.0, **Als Porträt verwenden** ist enthalten. Der Abgleich eines Porträts vom Handy aus wurde nicht versucht. Druck und Bildersicherung mit Porträts wurden mit den Paketen nicht wiederholt.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.14.0.exe` | `87b8a55210e6ab0865c8909b6e8eb9e35ada7cee9c84fa8e3263dfa119a7c968` |
| `Ancestry Bonsai Setup 2.14.0.exe` | `6a060bfb9e0992113f75a1f74e89c9513151ab5c5df9074f8c0cc806655d8dc2` |
| `ancestry-bonsai_2.14.0_amd64.deb` | `c97fbc2a281a4039eaad7f879e1e6b5c5fdf187409ecced222c596b7ae715a66` |
| `Ancestry Bonsai-2.14.0.AppImage` | `d125f429a9059190f390a1dea960f5ca6f23cdb159fcaa36acb85628b67f4538` |
| `Ancestry Bonsai-2.14.0.apk` | `30e6b22f65cbd27dfe8940504ed42a523d78b11cdfff0531896ec7387334b178` |

**Veröffentlicht am 01.01.2027:** Die fünf Dateien lassen sich bei GitHub ohne Anmeldung abrufen und haben dieselben Prüfsummen. Vor dem Veröffentlichen ergab die Suche im neuen Quelltext keine vollen Namen aus dem echten Stammbaum und keine Zugangsdaten. Server, Demos und Geräte wurden nicht angefasst.

**Server des Auftraggebers auf 2.14.0,** 01.01.2027, 23:17 Uhr, Stand `fba50d5`: Vorher gesichert (Datenbanken, übrige Dateien, Bilder, bisheriges Image). Danach sind alle Tabellen beider Datenbanken gleich wie vorher; darunter ist ein Eintrag für ein bereits wieder entferntes Porträt. Sie sind unbeschädigt und die Datenbank steht weiter auf Schema 12. Die 31 Bilder und die zwei Fotos sind gleich, der Container ist gesund und meldet keine Fehler. Die Oberfläche enthält **Als Porträt verwenden**. Im Heimnetz antwortet die Lese-API ohne Schlüssel mit 401, öffentlich mit 404. Dort wurde nicht angemeldet.

**Demos auf 2.14.0:** Die Demo auf dem NAS ist gesund, ohne Fehler im Protokoll. Die Demo bei Render wurde über das Dashboard neu ausgerollt: 2.14.0, 257 Personen, keine Fehler in der Konsole. Sie enthält keine Bilder, Porträts ließen sich dort deshalb nicht ansehen. Geräte wurden nicht angefasst.

**Android-App 2.14.0 auf dem Pixel 7a,** 01.01.2027, 23:26 Uhr: Die signierte Ausgabe ließ sich über 2.13.0 installieren und startet. Vorher nachgesehen: Das Handy hatte seinen Stand um 23:24 Uhr beim Server abgelegt, die Seite **Sicherung** meldete keine wartenden Fotos, und der Server wurde danach frisch gesichert. Danach nur gelesen: Version 2.14.0 (21400), 233 Personen, der Abgleich erreicht den Server, zwei andere Geräte, kein Angebot zum Übernehmen. Unter **Medien** sind alle Bilder auf dem Handy (32, keins fehlt).

- **Nicht geprüft:** ob ein Porträt vom Server erscheint. Auf dem Server gibt es zurzeit keins: Das beim Servertest gewählte wurde dort wieder entfernt. Auf dem Handy steht entsprechend kein Schalter **Porträts** über dem Baum.

**Porträt auf echten Geräten und Windows-PC, vom Auftraggeber gemeldet am 01.01.2027:** Auf dem Server wurde ein Porträt gewählt und auf dem Pixel übernommen, der Windows-PC ist auf 2.14.0 umgestellt. Auf beiden erscheint das Porträt beim Namen und im Stammbaum. Nicht selbst nachgesehen. Damit ist die Verteilung von 2.14.0 abgeschlossen: Server, beide Demos, Pixel und Windows-PC.

### Pakete 2.13.0

Gebaut am 01.01.2027 aus `110316d` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten und Wegwerf-Ordnern. Die Tests bestanden: 1943 unter Windows (einer entfällt), 1928 unter Linux (vier entfallen) und 940 für die Android-App (vier entfallen). Die Datenbank bleibt bei Schema 12.

| Prüfung | Windows | Linux |
|---|---|---|
| Im fertigen Paket mit einem Server auf demselben Rechner verbinden; dort im Browser-Weg hochgeladene Bilder erscheinen unter **Medien**, an der Person und am Beleg | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Kopien liegen in `Bilder vom Server`; nach dem Beenden des Servers und Neustart erscheinen die Bilder weiter | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| KI-Zugang, Abgleich in beide Richtungen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Bestand aus 2.12.0 öffnen | bestanden, entpackt und portabel | bestanden, `.deb` |
| Lebenslauf, Statistik, Filter, Orte, Fächer, Aufgaben; danach 2.12.0 und wieder 2.13.0 | bestanden, entpackt | bestanden, `.deb` |

Die Bilder wurden für die Prüfung an die Schnittstelle des Servers geschickt, nicht im Browser ausgewählt. Unter Linux fragt die App in dieser Umgebung, vermutlich mangels Schlüsselbund, nach dem Neustart wieder nach dem Kennwort des Abgleichs; erst danach holt sie noch fehlende Bilder. Bereits geholte erscheinen auch ohne Kennwort.

**Android:** Die Testausgabe 2.13.0 auf dem Pixel 7a (**Bonsai Test**, Daten der früheren Prüfung, Wegwerf-Server über das USB-Kabel): **Foto aufnehmen** und **Speichern**, Auslösen und Bestätigen durch den Auftraggeber. Das Foto kam auf dem Server an: 4624 × 3472 Bildpunkte, 4,1 MB, ohne Exif. Die installierte App blieb unverändert.

**Nicht geprüft:** Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die signierte Android-App wurde nur untersucht, nicht gestartet: Version 2.13.0 (21300), dasselbe Zertifikat wie 2.12.0. Ein Server älterer Version wurde nicht versucht. Medien anlegen und Personen markieren wurden mit diesen Paketen nicht wiederholt.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.13.0.exe` | `b450ce78d668eda8870725f0d329659e3a6c78a2446d42d74bf2ea9de1f73f2c` |
| `Ancestry Bonsai Setup 2.13.0.exe` | `8f408690ffa416b364cbd9f586887aa7d14354fdf4cb141babc9a3af19f6b4ae` |
| `ancestry-bonsai_2.13.0_amd64.deb` | `6281a85e18288cf7e4ee8c9a78e04a7b5568c0ac7a4a3c00854ce054806e0fed` |
| `Ancestry Bonsai-2.13.0.AppImage` | `d999ef50fbbf804791d5ff775b0ea1c2ca41125235095e2bef90d0707b832c5c` |
| `Ancestry Bonsai-2.13.0.apk` | `2c5afd1bcaf135770aa73d832cb7bed5893fea80aea7da6c7c962705e72dc08e` |

**Veröffentlicht am 01.01.2027:** Die fünf Dateien lassen sich bei GitHub ohne Anmeldung abrufen und haben dieselben Prüfsummen. Vor dem Veröffentlichen ergab die Suche im neuen Quelltext keine vollen Namen aus dem echten Stammbaum und keine Zugangsdaten.

**Server des Auftraggebers auf 2.13.0,** 01.01.2027, 21:13 Uhr, Stand `fdfc60d`: Vorher gesichert (Datenbanken, übrige Dateien, Bilder, bisheriges Image). Danach sind alle Tabellen beider Datenbanken gleich wie vorher, sie sind unbeschädigt und die Datenbank steht weiter auf Schema 12. Die 31 Bilder und die zwei Fotos sind gleich, der Container ist gesund und meldet keine Fehler. Die Oberfläche enthält **Bild auswählen**. Im Heimnetz antwortet die Lese-API ohne Schlüssel mit 401, öffentlich mit 404. Dort wurde nicht angemeldet.

**Demos auf 2.13.0:** Die Demo auf dem NAS ist gesund, ohne Fehler im Protokoll. Die Demo bei Render wurde über das Dashboard neu ausgerollt: 2.13.0, 257 Personen, **Medium anlegen** öffnet sich ohne **Bild auswählen**, keine Fehler in der Konsole. Geräte wurden nicht angefasst.

**Android-App 2.13.0 auf dem Pixel 7a,** 01.01.2027, 21:20 Uhr: Die signierte Ausgabe ließ sich über 2.12.0 installieren und startet. Vorher nachgesehen: Das Handy hatte seinen Stand um 21:19 Uhr beim Server abgelegt, ohne wartende Dateien, und der Server wurde danach frisch gesichert. Danach nur gelesen: Version 2.13.0 (21300), 233 Personen, der Abgleich erreicht den Server und bietet Änderungen eines anderen Geräts an. Diese wurden nicht übernommen. Unter **Medien** stehen 32 Einträge, alle drei Seiten zeigten zu jedem eine Vorschau (12, 12 und 8), keine Meldung über ein fehlendes Bild. Auf dem Handy gespeichert waren dabei 16 Bilder, 16 nicht.

- **Nicht geprüft:** das Übernehmen, **Fehlende Bilder herunterladen**, die Bilder ohne Verbindung und ein Kamerafoto in der signierten Ausgabe.

**Windows-PC und Übernehmen auf dem Pixel, vom Auftraggeber gemeldet am 01.01.2027:** Der Windows-PC ist auf 2.13.0 umgestellt, die angebotenen Änderungen sind auf dem Pixel übernommen, Abgleich und Bilder sehen auf beiden gut aus, auch die Bilder, die nur auf dem Server liegen. Nicht selbst nachgesehen. Damit ist die Verteilung von 2.13.0 abgeschlossen: Server, beide Demos, Pixel und Windows-PC.

### Pakete 2.12.0

Gebaut am 01.01.2027 aus `892c48a` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten in Wegwerf-Ordnern. Die Tests bestanden: 1904 unter Windows (einer entfällt), 1889 unter Linux (vier entfallen) und 921 für die Android-App (vier entfallen). Unter Linux fehlen zusätzlich zwölf Tests, die Beispieldateien außerhalb des Projekts lesen. Die Datenbank bleibt bei Schema 12.

| Prüfung | Windows | Linux |
|---|---|---|
| Bestand aus 2.11.0 öffnen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Medium an Taufe, Beleg und Quelle anlegen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Am Bild der Quelle eine Person mit der Maus markieren, neu starten | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Danach 2.11.0 mit denselben Daten starten: öffnet den Bestand, Markierung und Bild an der Quelle bleiben | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Dort das Bild der Taufe bei der Person entfernen: es fehlt auch an der Taufe, wie in den Versionshinweisen beschrieben | bestätigt | bestätigt |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern, neu starten | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen; Bilder an Quelle und Beleg sind beim Server zugeordnet (ohne Bilddateien) | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Lebenslauf, Ahnenliste, Statistik, Filter, Ort umbenennen und rückgängig machen, Fächer | bestanden, entpackt | bestanden, `.deb` |
| Aufgaben anlegen, abhaken, löschen, **Rückgängig**, **Als Aufgabe merken**, neu starten; danach 2.11.0 und wieder 2.12.0 | bestanden, entpackt | bestanden, `.deb` |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt, `.deb` und AppImage |

Unter Windows liefen die Testfenster mit erzwungenem Zeichnen. Liegt ein Fenster im Hintergrund, zeichnet Windows es sonst nicht, und die kleinen Bilder, die erst beim Erscheinen geladen werden, bleiben bis dahin leer.

**Nicht geprüft:** Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die signierte Android-App wurde nur untersucht, nicht gestartet: Version 2.12.0 (21200), dasselbe Zertifikat wie 2.11.0, **Person markieren** ist enthalten. Bildersicherung und GEDCOM-Export wurden mit den Paketen nicht wiederholt. Das Entfernen in 2.11.0 wurde nur mit dem Bild am Ereignis versucht, nicht am Beleg.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.12.0.exe` | `205440a03522e2006fc2997203732d1fcfb19a124760f19b4a036779668d3f61` |
| `Ancestry Bonsai Setup 2.12.0.exe` | `cb8e28b5e62707275c3cd397c1bad23ae3b9bcd26df57e608c4c23074a72642f` |
| `ancestry-bonsai_2.12.0_amd64.deb` | `1cac472882bc8bd95659902886e0b37b12f0218a741fc975b8d55257e859a622` |
| `Ancestry Bonsai-2.12.0.AppImage` | `015731c106043073823377f32f6706fa579950391aff7ec1cd0c270508cb4d5b` |
| `Ancestry Bonsai-2.12.0.apk` | `f181ae81d4b60a8b9cc92a298d34e7c744321c4e618415a7a747ac67a766652c` |

**Medien und Markieren auf dem Pixel 7a,** 01.01.2027, Testausgabe 2.12.0 neben der installierten App, erfundene Daten, Abgleich ohne erreichbaren Server:

- Über die Knöpfe an Taufe, Beleg und Quelle ließ sich je ein Bild anlegen. Nach einem Neustart der App waren alle da.
- Beim Bild der Quelle ließ sich ein Rechteck aufziehen und durch erneutes Ziehen ersetzen, ohne dass die Seite dabei rollte oder zoomte. Die App empfing Berührungen, keine Mausereignisse. Nach dem Speichern und einem Neustart stand dasselbe Rechteck mit dem Namen da.
- **Grenzen:** Gezogen hat die Eingabe des Rechners über `adb`, nicht ein Finger. Statt Kamera und Galerie lieferte ein Ersatz in der Testausgabe das erfundene Bild; die Auswahl selbst wurde nicht geprüft. Markiert wurde nur am Bild der Quelle.

**Veröffentlicht am 01.01.2027:** Die fünf Dateien lassen sich bei GitHub ohne Anmeldung abrufen und haben dieselben Prüfsummen. Vor dem Veröffentlichen ergab die Suche im neuen Quelltext keine vollen Namen aus dem echten Stammbaum und keine Zugangsdaten.

**Server des Auftraggebers auf 2.12.0,** 01.01.2027, 17:40 Uhr: Vorher gesichert (Datenbanken, übrige Dateien, Bilder, bisheriges Image). Danach sind alle Tabellen beider Datenbanken gleich wie vorher, sie sind unbeschädigt und die Datenbank steht weiter auf Schema 12. Die 31 Bilddateien sind gleich, der Container ist gesund und meldet keine Fehler. Die Lese-API antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404. Angemeldet wurde dort nicht.

**Demos auf 2.12.0,** 01.01.2027: Die Demo beim Auftraggeber und die bei Render, dort vom Auftraggeber neu ausgerollt, zeigen bei den 6 Quellen **Medium hinzufügen**. Die Demo bei Render zeigt 257 Personen. Bilder enthalten die Demos nicht; Anlegen und Markieren wurden dort nicht versucht.

**Android-App 2.12.0 auf dem Pixel 7a,** 01.01.2027, 17:50 Uhr: Die signierte Ausgabe ließ sich über 2.11.0 installieren und startet. Vorher nachgesehen: Das Handy hatte seinen Stand um 17:49 Uhr beim Server abgelegt, ohne wartende Dateien, und der Server wurde danach frisch gesichert. Danach nur gelesen: Version 2.12.0 (21200), 233 Personen, 18 Quellen, jede mit **Medium hinzufügen**, der Abgleich erreicht den Server und bietet Änderungen eines anderen Geräts an. Diese wurden nicht übernommen.

- **Nicht geprüft:** das Übernehmen, Anlegen und Markieren im echten Stammbaum, Beleg und Ereignis.

**Windows-PC und Übernehmen auf dem Pixel, vom Auftraggeber gemeldet am 01.01.2027:** Der Windows-PC ist auf 2.12.0 umgestellt, die angebotenen Änderungen sind auf dem Pixel übernommen, Abgleich und Bilder sehen auf beiden gut aus. Nicht selbst nachgesehen. Damit ist die Verteilung von 2.12.0 abgeschlossen: Server, beide Demos, Pixel und Windows-PC.

### Pakete 2.11.0

Gebaut am 01.01.2027 aus `4273477` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten in Wegwerf-Ordnern. Die Tests bestanden: 1886 unter Windows (einer entfällt), 1871 unter Linux (vier entfallen) und 916 für die Android-App (vier entfallen). Unter Linux fehlen zusätzlich zwölf Tests, die Beispieldateien außerhalb des Projekts lesen. Die Datenbank bleibt bei Schema 12.

| Prüfung | Windows | Linux |
|---|---|---|
| Bestand aus 2.10.0 öffnen | bestanden, entpackt und portabel | bestanden, `.deb` |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern, neu starten | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Lebenslauf, Ahnenliste, Statistik, Filter, Ort umbenennen und rückgängig machen, Fächer | bestanden, entpackt | bestanden, `.deb` |
| Aufgaben bei Person, Partnerschaft und auf der Seite anlegen, abhaken, löschen, **Rückgängig**, **Als Aufgabe merken**, neu starten | bestanden, entpackt | bestanden, `.deb` |
| Danach 2.10.0 mit denselben Daten starten, dort eine Person anlegen und wieder 2.11.0: die Aufgaben bleiben | bestanden, entpackt | bestanden, `.deb` |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt, `.deb` und AppImage |

**Nicht geprüft:** Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die signierte Android-App wurde nur untersucht, nicht gestartet: Version 2.11.0 (21100), dasselbe Zertifikat wie 2.10.0, die neue Beschriftung **Als Aufgabe merken** ist enthalten.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.11.0.exe` | `7b0668dd549761f26a8c8881498b83b650ab20ada6db01b85916acad32928d29` |
| `Ancestry Bonsai Setup 2.11.0.exe` | `308072d999ff842de3f3ec7087a0b06c93cfbec19209f039613ec608a714334c` |
| `ancestry-bonsai_2.11.0_amd64.deb` | `b6fd98bcfd062f4c71c86a1575f01f9cd1967e5f5cdc7f36a2b5be757427d93b` |
| `Ancestry Bonsai-2.11.0.AppImage` | `b665640525a7974749cee427e5a1c419888d9fa59f5050127f1be6b77bbd692d` |
| `Ancestry Bonsai-2.11.0.apk` | `ab745e1314a737f677318d9b6008b92aa52c5be434bf7b472c5355e46d9757f7` |

**Große Schrift auf dem Pixel 7a,** 01.01.2027, Testausgabe 2.11.0 neben der installierten App, Schriftgröße 130 %, Wegwerf-Server auf dem PC:

- Im Hinweis auf neue Änderungen stehen **Übernehmen** und **Später** unter dem Text und ganz im Kasten, auch mit einem langen, erfundenen Servernamen, der dafür nur in der Anzeige eingesetzt wurde. Nach dem Tippen auf **Übernehmen** war die neue Person da.
- Das Suchfeld der Seite **Personen** ist ohne Filter etwa 287 und mit einem gesetzten Filter 207 Pixel breit, auch bei zugeklapptem Filter. Nichts lässt sich seitlich verschieben.
- **Nicht geprüft:** andere Hinweise mit Knöpfen, andere Schriftgrößen.

**Veröffentlicht am 01.01.2027:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen. Vor dem Veröffentlichen ergab die Suche im neuen Quelltext keine Namen aus dem echten Stammbaum und keine Zugangsdaten.

**Server des Auftraggebers auf 2.11.0,** 01.01.2027, 13:24 Uhr: Vorher gesichert (Datenbanken, übrige Dateien, Bilder, bisheriges Image). Danach sind alle Tabellen beider Datenbanken gleich wie vorher, sie sind unbeschädigt und die Datenbank steht weiter auf Schema 12. Die 31 Bilddateien sind gleich, der Container ist gesund und meldet keine Fehler. Die Lese-API antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404. Angemeldet wurde dort nicht.

**Demos auf 2.11.0,** 01.01.2027: Die Demo beim Auftraggeber und die bei Render, dort vom Auftraggeber neu ausgerollt, zeigen 257 Personen und die Seite **Aufgaben**; eine Aufgabe ließ sich anlegen, bei Render auch abhaken. Löschen wurde nicht geprüft, weil der eingebaute Browser die Rückfrage verneint.

**Android-App 2.11.0 auf dem Pixel 7a,** 01.01.2027, 15:19 Uhr: Die signierte Ausgabe ließ sich über 2.10.0 installieren und startet. Vorher nachgesehen: Das Handy hatte nichts Unübertragenes, und die Sicherung des Servers von 13:22 Uhr entsprach dessen Stand. Danach nur gelesen: Version 2.11.0 (21100), 233 Personen im Stammbaum, der Abgleich erreicht den Server und bietet einen geänderten Eintrag an, die Seite **Aufgaben** ist da. Sie ist noch leer, weil die auf dem Server angelegte Aufgabe nicht übernommen wurde.

- **Nicht geprüft:** das Übernehmen, Eintragen, die Aufgaben mit echtem Inhalt.

**Windows-PC und Übernehmen auf dem Pixel, vom Auftraggeber gemeldet am 01.01.2027:** Der Windows-PC ist auf 2.11.0 umgestellt, die offene Änderung ist auf dem Pixel übernommen, Abgleich und Aufgaben sehen auf beiden gut aus. Nicht selbst nachgesehen. Damit ist die Verteilung von 2.11.0 abgeschlossen: Server, beide Demos, Pixel und Windows-PC.

### Pakete 2.10.0

Gebaut am 31.12.2026 aus `897fa63` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten. Vor dem Bau bestanden alle Tests: 1871 unter Windows (einer entfällt), 1856 unter Linux (vier entfallen) und 913 für die Android-App (vier entfallen). Unter Linux fehlen zusätzlich zwölf Tests, die Beispieldateien außerhalb des Projekts lesen. Für macOS gibt es kein Paket.

Diese Version stellt die Datenbank auf Schema 12 um. Der erfundene Bestand dafür stammt aus 2.9.0 und hat 260 Personen.

| Prüfung | Windows | Linux |
|---|---|---|
| Bestand aus 2.9.0 öffnen: alte Angaben unverändert, Beteiligte, Archiv und Koordinaten nachgetragen, Sicherung von vorher liegt daneben | bestanden, entpackt; portabel ohne Vergleich der einzelnen Angaben | bestanden, `.deb` |
| Beteiligte und Ortsangaben eintragen, Archiv ansehen, neu starten | bestanden, entpackt und portabel | bestanden, `.deb` |
| Danach 2.9.0 mit denselben Daten starten: Datenbank bleibt Byte für Byte unverändert. Die Meldung selbst wurde hier nicht abgelesen, sondern bei der [Desktop-Prüfung](#schema-12-in-der-desktop-app) | bestanden, entpackt | bestanden, `.deb` |
| Zurück zu 2.9.0 mit der Sicherung von vor der Umstellung, wie in der Anleitung | bestanden, 2.9.0 lief dabei nicht als fertiges Paket | nicht geprüft |
| Zwei verbundene Geräte nacheinander von 2.9.0 umstellen: das alte meldet, dass es ein Update braucht; seine Änderung kommt danach an, alles gleich | bestanden, entpackt; 2.9.0 lief dabei nicht als fertiges Paket | nicht geprüft |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Lebenslauf, Ahnenliste, Statistik, Fächer, Filter, Ort umbenennen und rückgängig machen | bestanden, entpackt | bestanden, `.deb` |
| Portable Datei ein zweites Mal starten | der zweite Start beendet sich, die offene App arbeitet weiter | – |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt, `.deb` und AppImage |

**Nicht geprüft:** Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die signierte Android-App trägt dasselbe Zertifikat wie die bisherigen Ausgaben, die Version 2.10.0 (21000) und die neuen Seiten; auf dem Handy wurde sie erst nach dieser Prüfung gestartet, siehe unten.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.10.0.exe` | `65bed5e5ddf98194db9e831e37af3fc0ce6347eff117792fe9040c65db732885` |
| `Ancestry Bonsai Setup 2.10.0.exe` | `3e600573bebb86b460829d0ab3916a46ed0c063d829fe050df2bef68cc47f222` |
| `ancestry-bonsai_2.10.0_amd64.deb` | `ed263c089e6e0d4a23964395842f07ed15253bfac9d0a4c5beb828b3a781ae62` |
| `Ancestry Bonsai-2.10.0.AppImage` | `63e04f152d0fe0227a5098e649f5d31fdb4be0742c5afdf7ade9d2b42b7e9aff` |
| `Ancestry Bonsai-2.10.0.apk` | `de01ba786b8a8ee10668ff2c2191c4c4d798df3a173256c62082fc66f5bb5ecf` |
| `Ancestry Bonsai-2.10.0-arm64.dmg`, vom Auftraggeber auf dem Mac gebaut | `f10706bd97cc7798b40925213fcec3cec99a244ab9def5226c6705ecbe86e12d` |

**Server des Auftraggebers auf 2.10.0,** 31.12.2026, 19:38 Uhr: Vorher gesichert (Datenbanken, Abgleichordner, Bilder, Image `vor-2.10.0`) und die Sicherung zur Probe geöffnet. Danach steht die Datenbank auf Schema 12 und ist unbeschädigt. In allen Tabellen beider Datenbanken sind die bisherigen Spalten gleich, bis auf die Schemanummer und die Aufzeichnungen des Abgleichs. Aus dem früheren Import kamen zwei Beteiligte hinzu. Die Sicherung `vor-migration-schema-11-….abk` liegt im Datenordner, alle 32 Bilddateien sind vorhanden, der Container ist gesund und meldet keine Fehler. `/lesen/v1/jahrestage` antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404. Angemeldet wurde dort nicht.

**Android-App 2.10.0 auf dem Pixel 7a,** 31.12.2026, 19:43 Uhr: Die signierte Ausgabe ließ sich über 2.9.0 installieren und startet. Alle Personen sind da, und sie zeigt an, dass sie mit dem umgestellten Server abgleicht. Der bot zwei geänderte Einträge an; nach dem Übernehmen stehen die beiden ergänzten Beteiligten bei ihren Ereignissen, auf dem Server ist nichts doppelt. Neues eingetragen wurde dort nicht.

Dabei aufgefallen, mit Schriftgröße 130 %: Im Hinweis auf neue Änderungen ragt **Übernehmen** etwas über den Rand des Kastens, wenn der Name des Servers lang ist. Ist auf der Seite **Personen** ein Filter gesetzt, wird das Suchfeld sehr schmal. Beides lässt sich bedienen.

**Nachtrag dazu, 31.12.2026,** nach 2.10.0, seit 2.11.0 enthalten: In allen Hinweisen dieser Art rücken die Knöpfe unter den Text, wenn sie nicht daneben passen, auch am PC; lange Namen brechen um. Neben dem Suchfeld steht nur noch, was ihm genug Platz lässt. Vorher an der Demo mit 2.10.0 nachgestellt: Bei 411 Pixeln Breite und 130 % war das Suchfeld mit gesetztem Filter 36 Pixel breit, danach 265.

- Geprüft im eingebauten Browser an einer Demo auf diesem PC, mit nachgebauten Hinweisen: Breiten 360, 411, 800 und 1100 Pixel, Schrift 100, 130 und 200 %. Kein Hinweis ist breiter als sein Kasten. Bei 360 Pixeln und 200 % reicht der Knopf **Übernehmen** noch in den Innenabstand.
- Tests: 1871 unter Windows (einer entfällt) und 913 für die Android-App (vier entfallen).
- **Nicht geprüft:** auf dem Pixel und mit einem echten Hinweis des Abgleichs. Nachtrag: Beides ist mit 2.11.0 nachgeholt, siehe [Pakete 2.11.0](#pakete-2110).

**Veröffentlicht am 31.12.2026:** Die fünf Dateien für Windows, Linux und Android lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen.

**Mac-Paket nachgereicht am 31.12.2026,** 21:59 Uhr: Die Prüfsumme, die der Auftraggeber genannt hat, stimmt mit der bei GitHub überein. Ob die App auf dem Mac startet und läuft, wurde hier nicht geprüft.

### Pakete 2.9.0

Gebaut am 31.12.2026 aus `e8758a7` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten. Vor dem Bau bestanden alle Tests: 1627 unter Windows (einer entfällt), 1612 unter Linux (vier entfallen) und 767 für die Android-App (vier entfallen). Unter Linux fehlen zusätzlich zwölf Tests, die Beispieldateien außerhalb des Projekts lesen. Für macOS gibt es kein Paket.

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.8.0: Bestand bleibt; bei der portablen Fassung im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden | bestanden |
| Neustart, Beenden, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |
| Lebenslauf, Ahnenliste in der Vorschau, Statistik, Fächer | bestanden, entpackt | bestanden, `.deb` |
| Filter „Lebte im Jahr“, speichern, nach Neustart noch da | bestanden, entpackt | bestanden, `.deb` |
| Ort umbenennen und rückgängig machen | bestanden, entpackt | bestanden, `.deb` |
| Danach öffnet 2.8.0 die Daten wieder | bestanden, entpackt | bestanden, `.deb` |

**Nicht geprüft:** Listen und Fächer aus den Paketen drucken oder als PDF speichern. Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die Android-App trägt dasselbe Zertifikat wie die bisherigen Ausgaben, die Version 2.9.0 (20900) und die neuen Seiten; auf einem Handy gestartet wurde sie noch nicht.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.9.0.exe` | `e39c0e566b14eaed4d6bbf9737f1fbd79defe59d9cfa00f16b5715138126e1da` |
| `Ancestry Bonsai Setup 2.9.0.exe` | `8ac7dc06413878fb2c0c881f633cb04b8ab8adeaf5135fd803f0c227761bdef2` |
| `ancestry-bonsai_2.9.0_amd64.deb` | `d9295034068835dbeeeace166c710d64d72c54fb46d32cba3dc5863528d1a1a2` |
| `Ancestry Bonsai-2.9.0.AppImage` | `9e1bea342728b4c84f8e383b4d3117d73eba9ead6deccf2cc426f4a5c3a77a52` |
| `Ancestry Bonsai-2.9.0.apk` | `3755ef05516fab1e27bd9475b0f7fe2d51749b9f62fcbe3adc14494d1433a2c7` |

**Veröffentlicht am 31.12.2026:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen.

**Server des Auftraggebers auf 2.9.0,** 31.12.2026, 10:54 Uhr: Vorher gesichert (Datenbanken, Bilder, Image `vor-2.9.0`). Danach sind alle Tabellen beider Datenbanken gleich, 32 Bilddateien vorhanden, der Container ist gesund und meldet keine Fehler. `/lesen/v1/jahrestage` antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404. Angemeldet wurde dort nicht.

**Demos auf 2.9.0,** 31.12.2026, auf dem NAS (10:55 Uhr) und bei Render (10:56 Uhr): Beide nennen in den Einstellungen 2.9.0, zeigen Statistik und Ortsverzeichnis und bieten **Liste drucken** an, ohne Konsolenfehler. Der Lebenslauf erschien bei Render; auf dem NAS hatte keine der zwölf geöffneten Personen genug datierte Einträge. Fächer, Filter und Umbenennen wurden dort nicht ausprobiert.

**Android-App 2.9.0 auf dem Pixel 7a,** 31.12.2026, 11:00 Uhr: Das Update über 2.8.0 behielt den Bestand, der Abgleich mit dem echten Server lief danach von selbst. Orte, Statistik, Fächer und Lebenslauf wurden geöffnet und angesehen, ohne Fehler im Protokoll. Nicht ausprobiert: Listen, Filter, Umbenennen von Orten und die Vorschläge im Ortsfeld.

**Drucken und PDF,** 31.12.2026: Der Auftraggeber hat bestätigt, dass Drucken und PDF klappen. Gerät, Seiten, Einstellungen und Papier sind nicht festgehalten.

### Pakete 2.8.0

Gebaut am 30.12.2026 aus `8589bd6` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten. Vor dem Bau bestanden alle Tests: 1438 unter Windows (einer entfällt), 1423 unter Linux (vier entfallen) und 735 für die Android-App (vier entfallen). Unter Linux fehlen zusätzlich zwölf Tests, die Beispieldateien außerhalb des Projekts lesen. Für macOS gibt es kein Paket.

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.7.0: Bestand bleibt; bei der portablen Fassung im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden | bestanden |
| Neustart, Beenden, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |
| Verwandtschaft berechnen: Cousine, getauscht, ohne Verbindung | bestanden, entpackt | bestanden, `.deb` |
| Danach öffnet 2.7.0 die Daten wieder | bestanden, entpackt | bestanden, `.deb` |

Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die Android-App trägt dasselbe Zertifikat wie die bisherigen Ausgaben, die Version 2.8.0 (20800) und die neue Seite; auf einem Handy gestartet wurde sie noch nicht.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.8.0.exe` | `fc9ff38ddffe41b3f2e801e4dd7b600edfaf199274499b4d897298b711e6ef35` |
| `Ancestry Bonsai Setup 2.8.0.exe` | `405018e4f0366976edc86b61731d6238aa56b17776a85225b48195bb71a8a4cd` |
| `ancestry-bonsai_2.8.0_amd64.deb` | `2e964e50f3f81dda16fb741236744c2eb092e555c725d1b7814bf8ba18abb225` |
| `Ancestry Bonsai-2.8.0.AppImage` | `0805f2accf3c9736528ddfefe15cb0867d20945df70c3a7e32d65d23b96141c1` |
| `Ancestry Bonsai-2.8.0.apk` | `7a945437892abed1374ade48b25e43203562f85720d947050a8772e9310f40de` |

**Veröffentlicht am 30.12.2026:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen.

**Server des Auftraggebers auf 2.8.0,** 30.12.2026, 23:04 Uhr: Gegenüber dem Stand `60fb5cf` ändern sich nur Versionsnummer und Dokumentation. Vorher gesichert (Datenbanken, Bilder, Image `vor-2.8.0`). Danach sind alle Tabellen beider Datenbanken gleich, 32 Bilddateien vorhanden, der Container ist gesund und meldet keine Fehler. `/lesen/v1/jahrestage` antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404.

**Demos auf 2.8.0,** 30.12.2026, 23:05 Uhr, bei Render und auf dem NAS: Beide nennen in den Einstellungen 2.8.0 und bieten **Verwandtschaft berechnen** an. Gerechnet wurde dort am selben Abend mit dem Stand davor, siehe [Verwandtschaft berechnen](#verwandtschaft-berechnen).

### Pakete 2.7.0

Gebaut am 30.12.2026 aus `7c5a0b2` unter Windows und Ubuntu (WSL), geprüft nur mit erfundenen Daten. Vor dem Bau bestanden alle Tests: 1379 unter Windows (einer entfällt), 1364 unter Linux (vier entfallen) und 735 für die Android-App (vier entfallen). Für macOS gibt es kein Paket.

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.6.0: Bestand bleibt; bei der portablen Fassung im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden | bestanden |
| Neustart, Beenden, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |
| Mehrere als privat kennzeichnen: 29 von 30 auswählen, Rückfrage abbrechen und bestätigen, **Rückgängig** | bestanden, entpackt | nicht geprüft |
| Private Personen nach einem Neustart noch privat; danach öffnet 2.6.0 die Daten wieder | bestanden, entpackt | nicht geprüft |

Die Rückfrage war dabei nachgestellt. Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die Android-App trägt dasselbe Zertifikat wie die bisherigen Ausgaben, die Version 2.7.0 (20700) und die neue Auswahl. Am 30.12.2026 über 2.6.0 auf dem Pixel 7a installiert: startet ohne Absturz, zeigt alle 233 Personen, gleicht mit dem Server ab und bietet **Mehrere als privat kennzeichnen** an. Ausgewählt oder gekennzeichnet wurde dort niemand.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.7.0.exe` | `373bbc29e0e868d0527f051ef15dd7d58e3cf99a6c0f9cb3070ed1f77942561e` |
| `Ancestry Bonsai Setup 2.7.0.exe` | `d4d49e690214ff860160ee0e102326da6e773070c119f5a7d469a961d41811e0` |
| `ancestry-bonsai_2.7.0_amd64.deb` | `1dfb4375c84952c3fb4141bceef81f346b40797185953efd020a5894688f029c` |
| `Ancestry Bonsai-2.7.0.AppImage` | `48772552b56a68effa112ac4dbfd18a75db0d327fc1012f3d01b4f6a34b6c2c3` |
| `Ancestry Bonsai-2.7.0.apk` | `38095af90b1b16278f4e2a1831253683c54a7ae1d2c0bbb2ef65e5683531e619` |

**Veröffentlicht am 30.12.2026:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen. Der veröffentlichte Quelltext bestand als frische Kopie unter Windows 1367 Tests (einer entfällt) und 723 für die Android-App (vier entfallen); App und Server ließen sich daraus bauen.

**Öffentliche Demo auf 2.7.0,** 30.12.2026, 21:15 Uhr, bei Render aus dem veröffentlichten Stand gebaut: In einer eigenen Besucherkopie über die Schnittstelle drei Personen gekennzeichnet und zurückgenommen, bestanden.

**Server des Auftraggebers auf 2.7.0,** 30.12.2026, 21:05 Uhr: Gegenüber dem Stand `871ad51` ändern sich nur Versionsnummer und Dokumentation. Vorher gesichert (Datenbanken, Bilder, Image `vor-2.7.0`). Danach sind alle Tabellen beider Datenbanken gleich, 32 Bilddateien vorhanden, der Container ist gesund und meldet keine Fehler. `/lesen/v1/jahrestage` antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404.

### Pakete 2.6.0

Gebaut am 30.12.2026, unter Ubuntu (WSL) aus `8633324`, unter Windows samt Android-App aus `53e87f5`; dazwischen änderten sich nur Texte in `docs` und `README.md`. Geprüft nur mit erfundenen Daten. Vor dem Bau bestanden alle Tests: 1342 unter Windows (einer entfällt), 1327 unter Linux (vier entfallen) und 722 für die Android-App (vier entfallen). Für macOS gibt es kein Paket.

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.5.0: Bestand bleibt; bei der portablen Fassung im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden | bestanden |
| Neustart, Beenden, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |
| „Bestand prüfen“ mit Daten aus 2.5.0; danach öffnet 2.5.0 die Daten wieder | bestanden, entpackt | nicht geprüft |

Das Windows-Setup stimmt entpackt Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die Android-App trägt dasselbe Zertifikat wie die bisherigen Ausgaben, die Version 2.6.0 (20600) und die neuen Funktionen. Am 30.12.2026 über 2.5.0 auf dem Pixel 7a installiert: startet ohne Absturz und zeigt den Stammbaum; Bestand nicht nachgezählt, neue Funktionen dort nicht bedient.

**Mit dem echten Stammbaum,** 30.12.2026, vom Auftraggeber ausgeführt und als erfolgreich gemeldet, danach an Protokoll und Dateien geprüft:

| Prüfung | Ergebnis |
|---|---|
| Setup über 2.5.0 ausgeführt | installiertes Programm gleich dem geprüften, startet fehlerfrei |
| Sicherung mit Bildern in der installierten App | 233 Personen, 16 Bilder; alle 16 Kopien stimmen mit Prüfsumme und Original überein; 16 weitere Dateien fand die App auf dem PC nicht |
| Portable App vom USB-Stick, Sicherung dort wiederhergestellt | 233 Personen, kein Bild fehlt; zurückholen musste sie keines, weil die Originale auf demselben PC liegen |

Die Sicherung lag dabei auf der Festplatte, nicht auf dem Stick.

**Sicherung mit Bildern direkt auf einen USB-Stick,** 01.01.2027, mit der portablen App 2.10.0 unter Windows und dem echten Stammbaum: vom Auftraggeber erstellt und in der App wiederhergestellt, danach lesend geprüft. Der Stick hat das Dateisystem FAT32.

| Prüfung | Ergebnis |
|---|---|
| Stammbaum in der Sicherung | 233 Personen, 365 Beziehungen; Personen, Namen, Beziehungen, Ereignisse, Quellen, Belege, Medien und Beteiligte gleich dem Bestand der App nach dem Wiederherstellen |
| Bilder auf dem Stick | alle 16 aus der Liste vorhanden, jede Prüfsumme stimmt |
| Wiederherstellen in einen leeren Ordner, mit dem Programmcode der App, ohne ihre Oberfläche | 233 Personen, Datenbank fehlerfrei, alle 16 Bilder zurückgeholt und unverändert |
| Medien ohne Datei auf diesem PC | 16 von 32, nicht auf dem Stick; Dateien mit diesen Namen liegen auf dem Server |

Nicht geprüft: Zurückholen der Bilder über die Oberfläche auf einem anderen Computer.

**Tägliche Sicherung des Servers mit Bildern,** 30.12.2026, im Docker-Container mit Stand `036e153`: 233 Personen, alle 32 Bilder, jedes gleich dem Original. Das Zurückholen steht unten bei den nachgeholten Prüfungen.

**Veröffentlicht am 30.12.2026:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen. Der veröffentlichte Quelltext bestand als frische Kopie unter Windows 1330 Tests (einer entfällt) und 710 für die Android-App (vier entfallen); App und Server ließen sich daraus bauen.

**Server des Auftraggebers auf 2.6.0,** 30.12.2026, 18:31 Uhr: Gegenüber dem Stand `036e153` ändern sich nur Versionsnummer und Dokumentation. Vorher gesichert (Datenbanken, Bilder, Image `vor-2.6.0`). Danach sind alle Tabellen beider Datenbanken gleich, 32 Bilddateien vorhanden, der Container ist gesund und meldet keine Fehler. `/lesen/v1/jahrestage` antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404. Danach riefen das iPhone (18:36 Uhr) und Home Assistant (18:46 Uhr, von Hand ausgelöst) den Kalender mit je 162 Terminen ab.

**Nachgeholte Prüfungen mit 2.6.0 und Kopien des echten Stammbaums,** 30.12.2026, in getrennten Umgebungen, danach abgebaut:

| Prüfung | Ergebnis |
|---|---|
| Docker-Container ohne Netz, leerer Datenordner, Tagessicherung des Servers wiederhergestellt | 233 Personen, alle Tabellen des Stammbaums gleich dem Original; alle 32 Bilder zurück, jedes gleich dem Original |
| Container nach 18 von 32 Bildern hart beendet und neu gestartet | holt den Rest von selbst, danach alle 32 gleich |
| Linux (WSL) als zweiter Computer, Bau der veröffentlichten Pakete in Electron, Dateidialoge nachgestellt: Sicherung vom PC und vom Server | 16 und 32 Bilder zurück, jedes gleich; auch nach einem Neustart sichtbar |
| Dort Sicherung mit Bildern erstellt | 32 Bilder kopiert |
| Dort als PDF gespeichert | 25 Blätter A4 und ein großes Blatt, Seitenzahl wie angezeigt; Aussehen nicht geprüft |
| „Bestand prüfen“ | 101 vielleicht noch lebende, nicht private Personen und 59 Lücken, gleich einer eigenen Gegenrechnung |
| Je Nachname ein Buchstabe ausgelassen oder verdoppelt oder zwei vertauscht, 47 Namen | alle gefunden bis auf zwei mit ausgelassenem Buchstaben |
| KI-Verbindung von Claude mit dem echten Server nach mehr als fünf Stunden Pause | erneuert sich ohne neues Anmelden, Suche antwortet |

Befunde:

- **Ähnliche Namen:** Entstand durch den Tippfehler „ae“, „oe“ oder „ue“, etwa „Loenz“ statt „Lorenz“, las die Suche es als Umlaut und fand den Namen nicht. Nach 2.6.0 behoben, mit Tests.
- **Wiederherstellen auf dem Server:** Konten, verbundene Geräte, Lesezugänge, der Lesezugang mit Passwort und KI-Verbindungen stehen nicht in der `.abk`-Datei und müssen neu eingerichtet werden. [Docker.md](Docker.md#daten-und-updates) nennt das jetzt.

Mit beiden Korrekturen bestehen alle Tests: 1345 unter Windows (einer entfällt) und 722 für die Android-App (vier entfallen).

**2.6.0 auf dem Pixel 7a mit dem echten Stammbaum,** 30.12.2026, im Querformat, ohne etwas zu ändern:

- Die App gleicht sich beim Öffnen mit dem Server ab und zeigt 233 Personen.
- „Bestand prüfen“ nennt 101 und 59 Hinweise, wie auf dem Server. Blättern, Aufklappen, Person öffnen und zurück gehen; die Liste steht danach an derselben Stelle.
- **Person finden** zeigt zu zwei vertippten Namen die richtigen Personen unter „Ähnlich geschrieben“, zu einem sinnlosen Wort niemanden. Ein Treffer öffnet die richtige Person.
- **Befund:** Im Querformat verdeckt die Tastatur die Treffer. Erst wenn sie eingeklappt ist, sind sie zu sehen und anzutippen. Nach 2.6.0 behoben: Bei höchstens 300 Pixel Höhe stehen die Treffer neben dem Suchfeld. In Edge mit nachgebautem Aufbau in sechs Größen gemessen; auf dem Pixel noch nicht geprüft.
- **Hochformat:** gleiche Zahlen, nichts ragt über den Rand, Blättern geht. Die ähnlichen Treffer stehen über der offenen Tastatur; ein Treffer wählt die richtige Person im Baum aus.
- **„Ist in Ordnung“** wurde dabei versehentlich angetippt: Der Hinweis verschwand (100 statt 101). **Wieder zeigen** holte ihn zurück. Das steht nur in den Einstellungen der App, nicht im Stammbaum.
- Nicht geprüft: im Hochformat eine Person aus „Bestand prüfen“ öffnen, und die Korrektur der Suche, die in 2.6.0 noch fehlt.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.6.0.exe` | `4e9a0da743969359e9139d367f69efc3a1ee81e74bde4049d20e49056ad0c645` |
| `Ancestry Bonsai Setup 2.6.0.exe` | `920cb090873ccc40c65146b88799e6a9a42b9bb43bba2c69a67832c1a83c4595` |
| `ancestry-bonsai_2.6.0_amd64.deb` | `b5e00d2bc028a170f1dcfc2eae9db573114fb8d5d94c6baf2d92c40d9262d681` |
| `Ancestry Bonsai-2.6.0.AppImage` | `ce75641983a68a9f7e83ce47aa5b7c2c869a666a1e6c27a46563269f9605eeef` |
| `Ancestry Bonsai-2.6.0.apk` | `a02aa8c94bc4cb6f2e0aa115424f0c010ed191b8ca4b3952c35a8e96c340eea7` |

### Pakete 2.5.0

Gebaut am 30.12.2026 aus `4e73208` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Danach änderten sich nur Texte in `docs` und `README.md`. Vor dem Bau bestanden alle Tests: 1079 unter Windows (einer entfällt), 1064 unter Linux (vier entfallen) und 617 für die Android-App (vier entfallen). Für macOS gibt es kein Paket.

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.3.0: Bestand bleibt; bei der portablen Fassung im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden | bestanden |
| Neustart, Beenden, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |

Das Windows-Setup stimmt entpackt Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert, das Drucken in den Linux-Paketen nicht geprüft. Die Android-App trägt dasselbe Zertifikat wie die bisherigen Ausgaben.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.5.0.exe` | `64c2db65d7c1f826c0e39ad038a22d7608f4bfcbbfaaab516d4821b4b7c543f1` |
| `Ancestry Bonsai Setup 2.5.0.exe` | `8ccf8478c1028633cda43487b6d44ad102703926388d07a65742ad100b9aa567` |
| `ancestry-bonsai_2.5.0_amd64.deb` | `92d0c0e9dff34113eeeca6554e05b8a1789c42ee30621425cc4a6cb329732382` |
| `Ancestry Bonsai-2.5.0.AppImage` | `c40df833210de9d8c01d13c499bd1f8a1404b24e4e96af1011032a757a870595` |
| `Ancestry Bonsai-2.5.0.apk` | `fcf5b202ceb9c23ce70d77dd33219ef005856dc1e111833f870ae194a6d8c50f` |

**Am 30.12.2026 überall auf 2.5.0 aktualisiert:**

| Wo | Ergebnis |
|---|---|
| Server, nach Sicherung | startet fehlerfrei; Zeilenzahl und Prüfsumme jeder Tabelle unverändert |
| Demo | startet fehlerfrei, 257 Figuren und Druckseite vorhanden |
| Windows-PC, Setup über 2.4.0 ausgeführt | installiertes Programm gleich dem geprüften; Zahl der Personen, Beziehungen, Medien und Quellen unverändert, Datenbank fehlerfrei |
| Pixel 7a, dieselbe APK über 2.4.0 | startet ohne Absturz und zeigt den Stammbaum; Bestand nicht nachgezählt |
| Abgleich nach den Updates | vom Auftraggeber bestätigt |

**Veröffentlicht am 30.12.2026:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen. Der veröffentlichte Quelltext bestand als frische Kopie unter Windows 1067 Tests (einer entfällt) und 605 für die Android-App (vier entfallen); App und Server ließen sich daraus bauen.

### Pakete 2.3.0

Gebaut am 30.12.2026 aus `e8f7ad8` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Danach änderten sich nur Texte in `docs`. Vor dem Bau bestanden alle Tests: 1009 unter Windows (einer entfällt), 994 unter Linux (vier entfallen) und 615 für die Android-App (vier entfallen). Für macOS gibt es kein Paket; der Auftraggeber hat entschieden, dass es dort beim Selbstbauen bleibt.

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.2.0: Bestand bleibt; bei der portablen Fassung im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse, Änderungen in beide Richtungen | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern, über die neue Übersicht der Einstellungen | bestanden | bestanden |
| Neustart, Beenden, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |

Das Windows-Setup wurde vor der Veröffentlichung nicht ausgeführt; entpackt stimmt jede Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert. Die Android-App ist mit demselben Zertifikat unterschrieben wie die bisherigen Ausgaben auf dem Pixel 7a (SHA-256 `53f61d5e…3026c8`).

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.3.0.exe` | `c98d051b70fa8ab605418b52019f1f5886024d0d44ce4653e0d460dcc2634123` |
| `Ancestry Bonsai Setup 2.3.0.exe` | `f71781bcd0ccda6665381d2b0752fb3f8f5a438d0b4b11605cde5e8cc05574bd` |
| `ancestry-bonsai_2.3.0_amd64.deb` | `c836714ce72e049eb87ec17e53ba1525a2b1e296e0896c8912d5ac32297febd4` |
| `Ancestry Bonsai-2.3.0.AppImage` | `ccfa928c29ab71037158c6461298abbd6ccde02bf26952d54edb198a95ef9771` |
| `Ancestry Bonsai-2.3.0.apk` | `f43d889d3300af7d8b6517c970aff47d968ca9d2102591cb43a65e86357dffd5` |

**Veröffentlicht am 30.12.2026:** Die fünf Dateien lassen sich ohne Anmeldung abrufen und haben dieselben Prüfsummen. Der veröffentlichte Quelltext bestand als frische Kopie unter Windows 997 Tests (einer entfällt) und 603 für die Android-App (vier entfallen); App und Server ließen sich daraus bauen.

**Am 30.12.2026 überall auf 2.3.0 aktualisiert:**

| Wo | Ergebnis |
|---|---|
| Server, nach Sicherung | startet fehlerfrei; Zeilenzahl und Prüfsumme jeder Tabelle unverändert; von außen sind Lesezugang und KI-Zugang erreichbar, die Seite zum Erlauben bleibt gesperrt (404) |
| Demo | startet fehlerfrei, Mittelerde geladen; Lesezugang, Einladungen und KI-Zugang gibt es dort nicht (404) |
| Windows-PC, Setup über 2.3.0-beta.3 ausgeführt | installiertes Programm gleich dem geprüften; Zahl der Personen, Beziehungen, Medien und Quellen unverändert, Datenbank fehlerfrei |
| Pixel 7a, Update von 2.2.0 | startet ohne Absturz; Bestand nicht nachgezählt |
| Abgleich nach den Updates | vom Auftraggeber bestätigt |

### Pakete 2.2.0

Gebaut am 27.12.2026 aus `af41a12` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Vor dem Bau bestanden alle Tests: 626 unter Windows (einer entfällt), Vorgaben zur Testabdeckung erfüllt, und 611 unter Linux (vier entfallen). Für macOS gibt es kein Paket: Der Auftraggeber hat am 27.12.2026 entschieden, dass es dort bei 2.1.0 bleibt. Die Neuerungen betreffen den Server; ihre Prüfungen stehen unter [Rollen, Etappe 1](#rollen-etappe-1) und [Etappe 2](#rollen-etappe-2-und-lesezugang-mit-passwort).

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.1.0: Bestand bleibt; die portable Datei ersetzt 2.1.0 im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse: Bestand übernehmen, Änderungen in beide Richtungen, danach beide Seiten gleich | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern | bestanden | bestanden |
| Neustart, Beenden ohne Reste, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |

Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt jede Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert; geprüft ist das mit [2.1.0-beta.3](#testpakete-210-beta3).

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.2.0.exe` | `08cb4107fa4863746a77b5ce85f529f932ca43b0527682039c77c3307e8a979f` |
| `Ancestry Bonsai Setup 2.2.0.exe` | `7c70e027297c1e442852c9cefc3a4028310b88cc41eddbb867bb20f0e9c9a0f5` |
| `ancestry-bonsai_2.2.0_amd64.deb` | `4aacc692f0dd2d7a409c81774b171e07ee50857be5e0376a833fdee54fa1ac50` |
| `Ancestry Bonsai-2.2.0.AppImage` | `6c586424bfdff9443def73f39c187e6f28c0bd504e3b40b7dddea610706635c5` |

**Veröffentlicht am 27.12.2026:** Die vier Dateien haben im Release dieselben Prüfsummen und lassen sich ohne Anmeldung abrufen. Der veröffentlichte Quelltext bestand als frische Kopie unter Windows 614 Tests (einer entfällt); App und Server ließen sich daraus bauen.

**Server und Demo am 27.12.2026 auf 2.2.0 aktualisiert**, nach geprüfter Sicherung: Beide laufen fehlerfrei, die Zahl der Personen, Beziehungen, Medien und Quellen auf dem Server ist unverändert, ebenso Rollen und Lesezugang. Über die Besucheradresse ist `/ansehen` erreichbar, die Anmeldung mit Konto bleibt dort gesperrt (404).

### Pakete 2.1.0

Gebaut am 27.12.2026 aus `5a7aa0d` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Vor dem Bau bestanden alle Tests: 587 unter Windows mit `--coverage` (einer entfällt), Vorgaben zur Testabdeckung erfüllt, und 572 unter Linux (vier entfallen).

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Umstieg von 2.0.0: Bestand bleibt, der KI-Zugang ist aus; die portable Datei ersetzt 2.0.0 im selben Ordner | bestanden | bestanden, `.deb` |
| Abgleich mit einem Server auf demselben Rechner über die Webadresse: Bestand übernehmen, Änderungen in beide Richtungen, danach beide Seiten gleich | bestanden | bestanden |
| KI-Zugang mit und ohne Erlaubnis zum direkten Ändern, dieselben Prüfungen wie bei beta.3 | bestanden | bestanden |
| Neustart, Beenden ohne Reste, keine Konsolenfehler | bestanden | bestanden |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |

Das Windows-Setup wurde mit dieser Version nicht ausgeführt; entpackt stimmt jede Datei mit dem geprüften Programm überein. Installieren, Aktualisieren und Entfernen sind mit [2.1.0-beta.3](#testpakete-210-beta3) geprüft. Seitdem änderten sich nur Texte und die Versionsnummer.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.1.0.exe` | `4aa9f540d206ebdd1073a212dcd9ac7e4585ec12505c971c95fec7bf082cf798` |
| `Ancestry Bonsai Setup 2.1.0.exe` | `78a75c52c298e96de1a8a57b5203963a13302e6e344be3656d0c4169f73c9451` |
| `ancestry-bonsai_2.1.0_amd64.deb` | `230495fb5f6ad76c3f55614b62d56863686460b1a4f73edd9903cbeb21754b28` |
| `Ancestry Bonsai-2.1.0.AppImage` | `30586db2df1f7b383d38dff9e9d3801afa0524b8441262a81ece1f282055201c` |
| `Ancestry Bonsai-2.1.0-arm64.dmg`, vom Auftraggeber auf dem Mac gebaut | `baf1a49b932582c8cd37b3c41ed0cc1c1fd2a4b94f8b78d3263bae9fa0de8903` |

Unter macOS hat der Auftraggeber das Paket gebaut und gestartet; die App läuft. Weitere Prüfungen mit dieser Version wurden dort nicht gemeldet.

### Testpakete 2.1.0-beta.3

Ersetzt durch 2.1.0.

Gebaut am 27.12.2026 aus `0ea9c4f` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Neu gegenüber beta.2 ist das direkte Ändern über den KI-Zugang. Vor dem Bau bestanden alle Tests: 587 unter Windows (einer entfällt) und 572 unter Linux (vier entfallen).

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| KI-Zugang ab Werk aus; eingeschaltet drei Werkzeuge, Anlegen ohne Erlaubnis abgelehnt | bestanden | bestanden |
| Mit Erlaubnis elf Werkzeuge: Personen anlegen, ändern, löschen und wiederherstellen, Beziehung anlegen und löschen; nicht genannte Angaben bleiben, die Anzeige lädt von selbst nach | bestanden | bestanden |
| Ein Vorschlag wartet trotz Erlaubnis auf die Bestätigung; bei offenem Formular wird eine Änderung abgelehnt | bestanden | bestanden |
| Falscher Schlüssel, Aufruf von einer Webseite, Löschen einer privaten Person | abgewiesen | abgewiesen |
| Neustart mit gleicher Adresse, gleichem Schlüssel und gleicher Erlaubnis; Ausschalten beendet auch die Erlaubnis; der Schlüssel ist nicht gespeichert | bestanden | bestanden |
| Umstieg von beta.2: Bestand und Schlüssel bleiben, direktes Ändern ist aus | bestanden, entpackt | bestanden, `.deb` |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt |

Als Gegenstelle diente der MCP-Client des offiziellen SDK. Der Abgleich ist seit beta.2 unverändert und lief hier nur in den automatischen Tests.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.1.0-beta.3.exe` (portabel) | `49a6f8b50da51c871f516a29c527fffdf8ee6be2d0509035fe68b6dc2410ab04` |
| `Ancestry Bonsai Setup 2.1.0-beta.3.exe` | `83a411f7b3690b32e42d6a498b40136a0a2078ba50ad2afd6b22f1347c72b365` |
| `ancestry-bonsai_2.1.0-beta.3_amd64.deb` | `3d3345c353e563e6a8d932eeba6e4788c82e6d98398cf4c4714751beee1fe83a` |
| `Ancestry Bonsai-2.1.0-beta.3.AppImage` | `8ead334abd0f994fb3445991919993ca87df43d0c9d1cbeac20cee6ce04def83` |
| `Ancestry Bonsai-2.1.0-beta.3-arm64.dmg`, vom Auftraggeber auf dem Mac gebaut | `df5d2fcfcd87b6c813d55b7a008ed85f6db86142fb650d4d44ce7f58eff9f6ce` |

**Praxistest des Auftraggebers (gemeldet am 27.12.2026):** Auf dem Mac startet die App mit dem bisherigen Bestand, der Abgleich läuft nach einem Neustart weiter, und der KI-Zugang lässt sich einschalten. Mit einem echten KI-Programm haben Suchen, Vorschlagen und direktes Ändern funktioniert. Programm, Modell, Betriebssystem und Ort des Abgleichs wurden nicht festgehalten.

**Installiertes `.deb` (27.12.2026):** in der virtuellen Maschine mit [Ubuntu-Desktop](#ubuntu-desktop), nur mit erfundenen Daten.

| Prüfung | Ergebnis |
|---|---|
| Mit `apt` von 2.0.0-beta.4 auf 2.0.0 und weiter auf 2.1.0-beta.3 aktualisieren | gelingt ohne zusätzliche Pakete; eine in 2.0.0 angelegte Person bleibt erhalten |
| Prozessschutz von Chromium und AppArmor-Profil in 2.1.0-beta.3 | aktiv, ohne `--no-sandbox` |
| KI-Zugang | nach dem Aktualisieren aus; Einschalten, direktes Ändern erlauben und Ausschalten gelingen |
| Mit `apt` entfernen | Programm, Menüeintrag, Symbol und AppArmor-Profil sind weg, der Stammbaum bleibt |
| Neu installieren | die Daten sind wieder da |
| Start aus dem Anwendungsmenü, Symbol, bisheriger Bestand | bestanden, durch den Auftraggeber |

**Windows-Setup (gemeldet am 27.12.2026):** Installation und Start haben beim Auftraggeber funktioniert. Einzelergebnisse und die vorher installierte Version wurden nicht festgehalten.

**Nicht geprüft:** Abgleich der fertigen Windows- und Linux-Pakete mit einem Server.

### Testpakete 2.1.0-beta.2

Ersetzt durch beta.3.

Gebaut am 26.12.2026 aus `515b2ae` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Neu gegenüber beta.1 ist der KI-Zugang. Vor dem Bau bestanden alle Tests: 561 unter Windows (einer entfällt) und 546 unter Linux (vier entfallen).

| Prüfung | Windows, entpackt und portabel | Linux, `.deb` entpackt und AppImage |
|---|---|---|
| Abgleich mit einem Server auf demselben Rechner wie bei beta.1, 303 Personen auf beiden Seiten | bestanden | bestanden, nach dem Neustart mit Kennwort |
| KI-Zugang: ab Werk aus, in den Einstellungen einschalten, genau drei Werkzeuge, suchen und lesen; private Personen fehlen | bestanden | bestanden |
| Vorschlag in der App prüfen und bestätigen; vorher ändert sich nichts, danach kommt er über den Abgleich auf dem Server an | bestanden | bestanden |
| Ohne oder mit falschem Schlüssel, unter fremdem Namen, von Webseiten | abgewiesen | abgewiesen |
| Neustart mit gleicher Adresse und gleichem Schlüssel, Schlüssel erneuern, ausschalten; der Schlüssel ist nicht gespeichert | bestanden | bestanden |
| Datenbestand aus 2.0.0 öffnen | bestanden, entpackt | bestanden, `.deb` |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt, `.deb` |

Als Gegenstelle des KI-Zugangs diente der MCP-Client des offiziellen SDK.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.1.0-beta.2.exe` (portabel) | `fe389625a623e72cb2d5779db9688cb1b2140bc9ad38c96950db42d104914bfe` |
| `Ancestry Bonsai Setup 2.1.0-beta.2.exe` | `ba692dd98a81b06cd70ffafb78ed32ad5629c582bf52b1df6e578ef704d0e485` |
| `ancestry-bonsai_2.1.0-beta.2_amd64.deb` | `f3bef64fc938847d7bbf3507226a58c6812dfcfdccecc0bf670b2f19c4a31acc` |
| `Ancestry Bonsai-2.1.0-beta.2.AppImage` | `6746b565e7a1564a6450857af2982a00d67d4b1e397bd97db1a5fddd53e232aa` |

Unter macOS hat der Auftraggeber das Paket auf dem MacBook gebaut und gestartet; die App läuft. In einem eigenen Datenordner hat er sie über HTTPS mit dem Server auf dem NAS verbunden, mit Mittelerde. Je eine Änderung vom Mac und aus dem Browser kam auf der anderen Seite an: bestanden, im Datenbestand des Servers nachgesehen, ohne Fehler im Protokoll.

**Nicht geprüft:** das Windows-Setup und das installierte `.deb`, unter macOS der KI-Zugang und der Abgleich nach einem Neustart der App, ein echtes KI-Programm.

### Testpakete 2.1.0-beta.1

Ersetzt durch beta.2.

Gebaut am 26.12.2026 aus `d920890` unter Windows und Ubuntu (WSL), nur mit erfundenen Daten geprüft. Der Server lief dafür auf demselben Rechner.

| Prüfung | Windows | Linux |
|---|---|---|
| Mit einem Verbindungscode über die Oberfläche verbinden, Mittelerde übernehmen, Änderungen in beide Richtungen (303 Personen auf beiden Seiten) | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Neustart der App | Abgleich läuft weiter | ohne Schlüsselbund fragt die App nach dem Kennwort; ein falsches lehnt sie ab |
| Zugang widerrufen und erneuern; er ist nicht im Klartext gespeichert | bestanden | bestanden |
| Datenbestand aus 2.0.0 öffnen | bestanden, entpackt | bestanden, `.deb` |
| Fremden Code über das Programm ausführen | gesperrt | gesperrt |
| Server auf dem NAS über HTTPS mit ungültigem Code ansprechen | erreicht und abgewiesen | nicht geprüft |

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.1.0-beta.1.exe` (portabel) | `e4989d703f02f2d7193bb87613dcf558c5cab282a06e2ad69c4fee1a40a6d667` |
| `Ancestry Bonsai Setup 2.1.0-beta.1.exe` | `04a1e1746c60e6186b07861f546b58a130b002b8a81b928cc576009378466c29` |
| `ancestry-bonsai_2.1.0-beta.1_amd64.deb` | `2a3d5b42cb854c85c16ac3264e81c978c3b3c6851483f4e6a2e9c19c6a3c8998` |
| `Ancestry Bonsai-2.1.0-beta.1.AppImage` | `554545134ac1936f6e7f0574ba2ec4a9a5fe9138e1ec5bb3bba06438398ae6b9` |

Abgleich der portablen Windows-Fassung mit dem Server auf dem NAS über HTTPS, mit Mittelerde und Änderungen in beide Richtungen: bestanden, durch den Auftraggeber. Im Protokoll des Servers steht kein Fehler.

**Nicht geprüft:** das Windows-Setup und das installierte `.deb`, macOS.

## Docker, Version 2.1

Am 26.12.2026 mit den Beispielstammbäumen `star-wars.ged` (45 Personen, 16 Familien) und `mittelerde.ged` (257 Personen, 135 Familien). Das Image und die Demo liefen am selben Tag erstmals als Container auf dem NAS. Die Anmeldung lief in den automatischen Tests gegen einen nachgebauten Dienst, im Heimnetz mit Pocket ID 2.19.1. Unter Windows bestanden alle 492 Tests in 55 Dateien, unter Linux (WSL) 475; vier entfallen dort.

| Prüfung | Ergebnis |
|---|---|
| Beide Stammbäume hochladen, importieren, Server neu starten: alle Personen und Beziehungen vorhanden | bestanden (`server.test.ts`) |
| Export als GEDCOM 7.0 und 5.5.1, die Datei erneut prüfen: gleiche Zahl an Personen und Familien | bestanden |
| Sicherung herunterladen, Person löschen, wiederherstellen: Personen genau wie vorher, Anmeldung bleibt | bestanden |
| Erste Anmeldung legt ein Konto an, zweite erkennt es; Neustart und Abmelden | bestanden |
| Token mit falschem Aussteller, Empfänger, Ablauf, Nonce oder ohne Kennung; Rückkehr in fremdem Browser oder doppelt | abgelehnt |
| Anfragen ohne Anmeldung oder von fremden Seiten, Zugriff auf Dateien außerhalb der Oberfläche und des Medienordners | abgelehnt |
| Änderung auf veraltetem Stand | einmal abgelehnt, zweiter Versuch übernommen |
| Sicherung aus einer Desktop-App mit Geräteabgleich auf dem Server wiederherstellen, dort ändern und zurückholen; das zweite Gerät erhält die Änderungen | bestanden (`desktop-backup.test.ts`) |
| Tägliche Sicherung: nur eine je Tag, die letzten 14, fremde Dateien bleiben | bestanden |
| Demo im Browser (Windows): 257 Personen, Person anlegen, fremde Änderung dazwischen, Import und Export, Sicherung und Wiederherstellung | bestanden |
| Star Wars im Browser (Windows): 45 Personen, Beziehungen, Quellen und Baum | bestanden |
| Demo: Neustart stellt den Anfangsstand her, Datenordner bleibt unberührt | bestanden |
| Linux (WSL, Node.js 24, ohne Docker): bauen aus genau den Dateien, die Docker erhält, Demo starten, geordnet beenden; ohne Anmeldedaten kein Start | bestanden |
| Image im Homelab über Komodo bauen und die Demo hinter SWAG starten: 268 MB, ohne Root, schreibgeschützt, ohne eigenen Port | bestanden |
| Demo-Container neu starten: nach 2,6 Sekunden wieder bereit, eine angelegte Person ist danach weg, 257 Personen wie am Anfang | bestanden |
| Adresse der Demo von außen, vor der Freigabe: nur die Standardseite des öffentlichen SWAG | bestanden |
| Demo für fremde Besucher: eigene Kopie je Besucher, Grenzen für Besucher, Dateien und Datenbank, keine Sicherungen, keine Serverdateien als Bild | bestanden |
| Demo über Rathole und den öffentlichen SWAG: Seite, eigene Kopie, Anlegen, gesperrte Sicherungen, zu große Datei; 375 Pixel Breite ohne Konsolenfehler | bestanden |
| Begrenzung am öffentlichen SWAG: 150 schnelle Anfragen, 83 davon mit 429 abgewiesen, kurz darauf wieder normal erreichbar | bestanden |
| Echter Stammbaum von außen: weiterhin nur die Standardseite des öffentlichen SWAG | bestanden |
| Demo unter Last (Windows): 25 Besucher gleichzeitig, der 26. wird vertröstet; eine Datei mit 1 MB hält andere höchstens rund 1 Sekunde auf | bestanden |
| Server mit Anmeldung und eingebundenen Ordnern auf dem NAS (Probelauf mit Platzhaltern): Neustart und Ersetzen des Containers erhalten die Daten, tägliche Sicherung wird angelegt | bestanden |
| Derselbe Probelauf: Seite leitet zu Pocket ID weiter, mit der richtigen Rückkehradresse; Daten gibt es ohne Anmeldung nicht | bestanden |
| Erste echte Anmeldung mit Pocket ID über SWAG: ohne erlaubte Gruppe abgewiesen, mit Gruppe angemeldet und Konto automatisch angelegt | bestanden, durch den Auftraggeber |
| Server-Oberfläche bei 375 Pixeln Breite: alle neun Seiten ohne seitliches Scrollen, Person anlegen | bestanden; getrennte Überschrift „Gestorben“ behoben |
| Desktop-App nach dem Umbau der gemeinsamen Datenlogik: Personen, Beziehungen, Löschen, Einstellungen, Exportprüfung | bestanden |

### Abgleich zwischen Server und Desktop-App

Geprüft am 26.12.2026 unter Windows, mit `server-sync.test.ts` und der echten Desktop-App gegen den gebauten Server.

| Prüfung | Ergebnis |
|---|---|
| Über einen Ordner, über die Webadresse und über die Webadresse in eine Freigabe: Anlegen, Ändern und Löschen in beiden Richtungen, danach auf beiden Seiten derselbe Bestand | bestanden |
| Dieselbe Angabe verschieden geändert: auf dem Server entschieden, gilt auf dem Gerät | bestanden |
| Aufräumen alter Dateien, danach ein weiteres Gerät verbinden | bestanden |
| Fremde Änderung übernommen, während ein Browser einen älteren Stand zeigt: Speichern einmal abgelehnt | bestanden |
| Dieselbe Person ist im Browser offen, während eine Änderung vom Laptop ankommt: Beide Änderungen bleiben (`server-drafts.test.ts`) | zuerst ging die vom Laptop verloren, behoben |
| Wechsel von einem Cloud-Ordner zum Server | bestanden |
| Neustart des Servers, Umzug des Ordners, wiederhergestellte Sicherung, falsches Kennwort, fehlender Ordner | bestanden |
| Zugriff ohne oder mit falschem Zugang, mit der Anmeldung des Browsers, auf andere Dateien des Servers | abgelehnt |
| Zugang widerrufen und mit neuem Code erneuern; Server zeitweise aus: keine Änderung verloren | bestanden |
| Echte Desktop-App: über die Oberfläche mit Mittelerde verbinden (257 Personen), Änderung zum Server, Star Wars vom Server zur App (304 Personen auf beiden Seiten), Neustart der App | bestanden |
| Abgleich-Code der veröffentlichten Version 2.0.0 über den Ordner, mit Aufräumen | bestanden |
| Installation auf dem NAS von der Fassung ohne Abgleich aktualisiert: Konto und Datenbank erhalten | bestanden |
| Installation auf dem NAS am 27.12.2026 auf 2.1.0 aktualisiert: Start, Anmeldeschutz, Konto und Testdaten erhalten (Bestand vom Auftraggeber bestätigt) | bestanden |
| Demo auf dem NAS auf 2.1.0 aktualisiert: im Heimnetz und öffentlich erreichbar, Mittelerde geladen | bestanden |
| Bilderordner auf dem NAS eingebunden (`compose.swag.yaml`, nach 2.1.0 ergänzt): im Container lesbar, Schreiben abgelehnt, Bestand nach dem Neustart erhalten | bestanden; Anzeige eines Bildes dort noch nicht geprüft |
| Abgleich-Adresse über den SWAG im Heimnetz, ohne Zugang: Lesen, Schreiben (60 MB) und Löschen erreichen den Server und werden dort abgewiesen; von außen nicht erreichbar | bestanden |
| Alle Tests unter Linux (WSL) | bestanden, 512 Tests |
| Seiten auf dem Server bei 375 Pixeln Breite | bestanden; dabei fehlten die Abgleich-Karten zuerst ganz, behoben |

### Rollen, Etappe 1

Geprüft am 27.12.2026 unter Windows, mit `server-roles.test.ts` und dem gebauten Server im Browser. Der Anmeldedienst war nachgebaut.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests | bestanden, 608 Tests, 1 übersprungen |
| Rechtetabelle nennt genau die Anfragen, die der Server kennt | bestanden |
| Beide Rollen mit allen Anfragen: Bearbeiten wird bei Import, Export, Sicherung, Abgleich und Zugängen mit 403 abgewiesen | bestanden |
| Keine, falsch geschriebene oder unbrauchbare Gruppe | kein Zugang, mit Meldung; kein Konto angelegt |
| Rolle eingeschaltet, geändert oder entzogen; Kontendatei aus 2.1 | alte Anmeldung ungültig, Bestand und Einstellungen erhalten |
| Ohne eingestellte Gruppen | wie bisher, bestehende Anmeldungen gelten weiter |
| Browser: Menü, Einstellungen und Hilfe je Rolle; Person als Bearbeiter angelegt | bestanden |
| Installation auf dem NAS am 27.12.2026 auf diesen Stand (ad62083) aktualisiert, ohne eingestellte Gruppen: Start, Anmeldeschutz, Bestand, Konto und bestehende Anmeldungen erhalten | bestanden |
| Echte Anmeldung über Pocket ID am 27.12.2026, Rollen eingeschaltet: Verwalten und Bearbeiten mit dem jeweils richtigen Menü | bestanden, durch den Auftraggeber |
| Echte Anmeldung, solange die eingestellten Gruppennamen nicht zu denen in Pocket ID passten | abgewiesen; im Protokoll `no-role`, ohne Namen |

### Rollen, Etappe 2, und Lesezugang mit Passwort

Geprüft am 27.12.2026 unter Windows, mit `server-viewer.test.ts`, `server-roles.test.ts` und dem gebauten Server im Browser, nur mit erfundenen Daten. Der Anmeldedienst war nachgebaut.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests | bestanden, 621 Tests, 1 übersprungen |
| Private Personen, ihre Beziehungen, Belege, Quellen und Bilder in den Antworten auf alle Anfragen, außer Sicherung und Abgleich, die beim Ansehen abgewiesen werden | nicht enthalten, mit Konto und mit Passwort |
| Bildvorschau über die Kennung eines verborgenen Bildes | abgewiesen wie bei einer unbekannten Kennung |
| Alle Rollen und Besucher mit allen Anfragen | beim Ansehen nur die vorgesehenen erlaubt |
| Passwort falsch, zu kurz, von einer fremden Seite gesendet; zu viele Versuche, auch gleichzeitig | abgewiesen; Passwort weder im Protokoll noch in der Datenbank |
| Passwort geändert oder Zugang ausgeschaltet | Besucher sofort abgemeldet, Konten nicht |
| Browser: Passwort festlegen, falsches und richtiges Passwort, alle Seiten beim Ansehen, Abmelden; Rolle Ansehen mit Konto | bestanden; „Nicht bekannt“ bei fehlenden Angehörigen in „Keine Angabe“ geändert |
| `/ansehen` im selben Browser wie die Anmeldung mit Konto | ersetzte zuerst die Anmeldung, sodass Einstellungen im offenen Tab abgelehnt wurden (vom Auftraggeber gefunden); behoben, das Konto bleibt angemeldet |
| Browser: Demo und Server ohne eingestellte Rollen | wie bisher; in der Demo gibt es keinen Lesezugang |
| Installation auf dem NAS am 27.12.2026 auf diesen Stand (0a99c27) aktualisiert: Start, Anmeldeschutz, Bestand, Rollen und bestehende Anmeldung erhalten; `/ansehen` meldet über den SWAG, dass der Zugang ausgeschaltet ist | bestanden |
| Lesezugang auf dem NAS mit Passwort, private Personen verborgen | vom Auftraggeber am 27.12.2026 bestätigt |
| Zweite Adresse nur für Besucher (`GUEST_ORIGIN`), mit Tests und im Browser gegen den gebauten Server: Passwortseite ohne Kontoanmeldung, Ansehen, Änderungen und Geräteabgleich gesperrt, Anmeldung mit Konto dort nicht anerkannt | bestanden, 626 Tests, 1 übersprungen |
| Installation auf dem NAS am 27.12.2026 auf diesen Stand (b1dfc6d) aktualisiert, mit zweiter Adresse, im Container geprüft: dort nur das Ansehen mit Passwort; Bestand, Einstellungen und Anmeldungen erhalten | bestanden |
| Zweite Adresse am 27.12.2026 aus dem Internet freigeschaltet, über zwei Reverse Proxys und einen Tunnel: Passwortseite, Sperre aller anderen Seiten und Anfragen, Bremse für Passwortversuche, Zertifikat, Kopfzeilen | bestanden |
| Anmeldung mit dem echten Passwort auf einem Handy ohne WLAN | vom Auftraggeber am 27.12.2026 bestätigt |
| Zugang ausgeschaltet, während ein Besucher die Seite offen hat | Seite wechselt zur Passwortseite und fragt nicht weiter; mit offenem Formular bleibt sie stehen |
| Echte Anmeldung über Pocket ID mit der Rolle Ansehen | noch offen |

### KI-Zugang (MCP)

Geprüft am 26.12.2026 unter Windows, mit `ai-access.test.ts` und der gebauten Desktop-App. Als Gegenstelle diente der MCP-Client des offiziellen SDK, kein echtes KI-Programm.

| Prüfung | Ergebnis |
|---|---|
| Ab Werk aus; eingeschaltet genau drei Werkzeuge; nach dem Ausschalten nicht mehr erreichbar | bestanden |
| Ohne oder mit falschem Schlüssel, von Webseiten, unter fremdem Namen, übergroße Anfragen | abgelehnt |
| Private Personen in Suche, Angehörigen und Vorschlägen | nicht enthalten |
| Vorschlag mit neuen und vorhandenen Personen, Adoption, Pflege, Heirat, Beleg: vor der Bestätigung unverändert, danach vollständig | bestanden |
| Zwei Eltern ohne genannte Partnerschaft werden kein Paar; gleichnamige Personen entscheidet der Benutzer | bestanden |
| Fehlerhafte Vorschläge, etwa Kreise, unbekannte Kennungen oder Felder | mit Begründung abgelehnt |
| Echte App: einschalten, suchen, vorschlagen, prüfen, bestätigen, Neustart mit demselben Schlüssel, ausschalten | bestanden, ohne Konsolenfehler |
| Eintrag für Claude Code aus der gebauten App als `.mcp.json` gespeichert, mit Claude Code 2.1.358 und eigenen Einstellungen (nach beta.2 ergänzt) | verbindet sich nach der Erlaubnis; nur die Verbindung geprüft, kein Gespräch |
| Direktes Ändern (nach beta.2 ergänzt), mit `ai-access.test.ts`: ohne Erlaubnis abgelehnt, auch nach einem Update; Personen und Beziehungen erstellen, ändern, löschen, Personen wiederherstellen; nicht genannte Angaben bleiben; private Personen unerreichbar | bestanden |
| Direktes Ändern in der gebauten App: Schalter, 3 statt 11 Werkzeuge ohne Erlaubnis, Person anlegen und löschen, Anzeige lädt von selbst neu, Ablehnung bei offenem Formular | bestanden, ohne Konsolenfehler |

### KI-Zugang des Servers, Etappe 1

Geprüft am 29. und 30.12.2026 unter Windows, mit `ai-grants.test.ts`, `ai-oauth.test.ts`, `ai-server.test.ts` und dem gebauten Server im Browser. Als Gegenstelle dienten ein kleines Testprogramm und der OAuth- und MCP-Client des offiziellen SDK, kein echtes KI-Programm. Der Anmeldedienst war nachgestellt, die Personen waren erfunden.

| Prüfung | Ergebnis |
|---|---|
| Ab Werk aus; ausgeschaltet antworten alle Pfade mit 404 | bestanden |
| Eigene Adresse, Besucheradresse und Hauptadresse: jede nur mit ihren Pfaden, auch bei anderer Schreibweise oder fremdem Port | bestanden |
| Fremde Rückkehradressen, falsche Verfahren, falscher Prüfwert, doppelt oder zu spät eingelöster Code | abgelehnt, ohne Weiterleitung an Unbekannte |
| Bestätigen aus fremdem Browser, mit anderem Konto, von fremder Seite, doppelt oder nach Stunden | abgelehnt, mit verständlicher Meldung |
| Programmname mit HTML oder Steuerzeichen | erscheint nur als Text |
| Alle drei Rollen: genau zwei Werkzeuge, keine privaten Personen; bei **Ansehen** auch kein Hinweis darauf | bestanden |
| Erneuern, auch gleichzeitig mit demselben Wert; Wiederholung nach der Frist trennt, danach verbindet sich das Programm neu | bestanden |
| Andere Rolle, entzogene Rolle, 30 Tage ohne Anmeldung, entferntes Konto, Trennen, Ausschalten, Neustart, eingespielte Sicherung | bestanden |
| Zugang der KI öffnet weder Browserzugang noch Geräteabgleich, das Cookie des Browsers nicht `/mcp` | bestanden |
| Protokoll und Kontendatei | keine Zugänge im Klartext; im Protokoll auch keine Namen und Suchtexte |
| Kontendatei einer älteren Version, auch nach einem Rückschritt | wird ergänzt |
| Im Browser: einschalten, abgemeldet beginnen, anmelden, mit der Tastatur erlauben, suchen, trennen; am PC und in Handybreite; nach der Durchsicht Erlauben und Suchen wiederholt | bestanden, ohne Konsolenfehler |
| Gebauter Server nur mit `better-sqlite3`, ohne Entwicklungspakete | startet; nicht als Container geprüft |
| Unabhängige Durchsicht | sechs Funde: fünf behoben und mit Tests abgesichert, einer als Hinweis in [Docker.md](Docker.md#ki-zugang) |

**Abnahme auf dem echten Server,** 30.12.2026, Stand `1bbdf25`, als Container hinter zwei Reverse Proxys und mit echter Anmeldung über Pocket ID. „Gemeldet“ heißt: vom Auftraggeber beobachtet.

| Prüfung | Ergebnis |
|---|---|
| Aktualisieren und `AI_ORIGIN` setzen | Bestand gleich, Zugang bleibt aus |
| Von außen nur die sechs Pfade der KI; Bestätigungsseite auch bei anderer Schreibweise nicht | bestanden; gefälschter `Host` nur in Testcontainern geprüft |
| Ohne oder mit falschem Zugang | 401, ohne Daten; zählt nicht für fail2ban |
| Claude im Web verbinden, im Heimnetz erlauben | bestanden, im Protokoll belegt |
| Person suchen, Einzelheiten und Angehörige lesen | bestanden, im Protokoll belegt |
| Nach einer privaten Person fragen | nicht gefunden, gemeldet |
| Frage in der Claude-App auf dem Handy ohne WLAN | bestanden, gemeldet; am Protokoll nicht vom Web zu unterscheiden |

Beim Einschalten war der Zugang etwa eine Minute früher öffentlich als vorgesehen: Der äußere Proxy leitete alle Pfade weiter, und die Regel am inneren war schon eingespielt. Das Protokoll zeigt in dieser Zeit nur eigene Prüfaufrufe.

### Personenabgleich in der App

Geprüft am 28.12.2026 unter Windows, mit `match-service.test.ts` und zwei gleichzeitig laufenden Kopien der gepackten App. Jede hatte einen eigenen, leeren Datenordner und einen der gemischten [Beispielstammbäume](../test/beispiele). Beide Dienste liefen dafür auf demselben Rechner.

| Prüfung | Ergebnis |
|---|---|
| Einladungen annehmen, vorbereiten, hochladen, Hinweis, Treffer ansehen, Kontakt nach beidseitiger Zustimmung, Teilnahme beenden | bestanden, ohne Fehler in den Fenstern |
| Gefundene Personen | 7 wahrscheinlich und 5 möglich, mit schwächeren Treffern 7 möglich |
| Längste Wartezeit der App während der Berechnung | 85 ms |
| Private, möglicherweise lebende und während der Berechnung privat gewordene Personen | werden nicht hochgeladen |
| Anhalten, Ausfall des Austauschservers, erschöpftes Kontingent, falsche Einladungen, anderer Schlüssel, unlesbare Datei | bestanden |
| Derselbe Ablauf mit Stand `0fb93ec` gegen die Dienste auf dem NAS, über SWAG und https, mit zwei Testzugängen | bestanden, gleiche Treffer; längste Wartezeit 98 ms |
| Erfundener Zugang zu den Diensten auf dem NAS | wird abgelehnt |
| Ansicht der gesendeten Daten: stimmt mit der abgefangenen Übertragung überein, vor der Teilnahme wird nichts übertragen | bestanden |
| Dieselbe Ansicht in der gepackten App 2.3.0-beta.2, vor und nach dem Hochladen | bestanden, ohne Fehler in den Fenstern |

### Verwaltungsseiten des Personenabgleichs

Geprüft am 28.12.2026 unter Windows, mit `admin.test.ts` und im Browser gegen beide gebauten Dienste. Der Anmeldedienst war nachgestellt.

| Prüfung | Ergebnis |
|---|---|
| Anmelden, einladen, Einladung beim Dienst benutzen, entfernen, abmelden | bestanden |
| Konten ohne die Gruppe der Betreiber, Anfragen ohne Anmeldung oder von fremden Seiten | abgelehnt |
| Neuladen nach dem Einladen | legt keinen zweiten Zugang an |
| Schadhafter Text als Name | wird nur als Text angezeigt |
| Verwaltung über die Adresse des Dienstes oder einen fremden Hostnamen | nicht erreichbar |
| Darstellung am PC und in Handybreite | lesbar, ohne Konsolenfehler |
| Auf dem NAS, Stand `1bcc568`: Seiten im Heimnetz erreichbar, aus dem Netz von Docker (Weg von Rathole) mit 403 abgewiesen | bestanden |
| Auf dem NAS: Weiterleitung zu Pocket ID, Pocket ID erkennt beide Clients und lehnt ein falsches Geheimnis ab | bestanden |

### QR-Code und Einladungen

Geprüft am 29.12.2026 unter Windows, mit `server-invitations.test.ts`, `server-phone.test.ts` und `qr.test.tsx`. Der Anmeldedienst war nachgestellt, die Handy-App lief dabei ohne Handy; die letzte Zeile ist auf einem echten geprüft.

| Prüfung | Ergebnis |
|---|---|
| Einladung gibt genau die gewählte Rolle, private Personen fehlen beim Ansehen | bestanden |
| Vorschau verbraucht nichts, zweites Annehmen und abgelaufene Einladung | abgelehnt, wie vorgesehen |
| Entfernen, neue Einladung fürs selbe Konto, Neustart, geänderte Gruppen | bestanden |
| Zweite Adresse: nur Einladungen zum Ansehen | bestanden |
| Handy per QR-Code einrichten, abgleichen, neu starten, Zugang erneuern | bestanden |
| QR-Code ein zweites Mal, nach zehn Minuten oder von einer anderen Seite | abgelehnt |
| Kontendatei aus Version 2.2 wird ergänzt | bestanden |
| Pixel 7a mit Android 17: QR-Code mit der Kamera vom Bildschirm lesen, einrichten, abgleichen ([Einzelheiten](Konzept-Android.md#ergebnis-von-etappe-4)) | bestanden, Testversion über USB |

## Einstellungen als Übersicht

Stand: 30.12.2026, Branch `einstellungen-uebersicht`. Die echte Oberfläche lief im Browser auf einer Testseite außerhalb des Projekts, mit erfundenen Antworten statt Server und Datenbank.

| Prüfung | Ergebnis |
|---|---|
| Bereiche je Ort und Rolle: Desktop, Server mit den drei Rollen, Besucheradresse, Android-App, Demo | bestanden |
| Jede Zeile öffnet ihre Seite, der Fokus liegt im Inhalt, **Zurück** führt an dieselbe Stelle | bestanden, nachdem die Zeile „KI-Zugang“ beim erneuten Öffnen sofort dasteht; Zustände werden immer neu abgefragt |
| Links aus Hilfe, Hinweisen und zwischen den Bereichen, jeweils mit **Zurück** | bestanden |
| Eine gescheiterte Abfrage | nur diese Zeile zeigt „Zustand nicht verfügbar“ |
| Höhe für „Verwalten“ auf dem Server | 858 statt etwa 3.300 Pixel bei 1280 Pixel Breite, 1.138 statt etwa 5.350 bei 375 |
| Rückweg von Treffern, gesendeten Daten und „Diese Personen anzeigen“ | führt zum jeweiligen Bereich |
| Langsame Antwort nach „Zurück“ | der Zustand bleibt leer, nichts Veraltetes |
| Volle Testläufe und Builds | 997 Tests bestanden, 1 übersprungen; mit den mobilen Einstellungen 603 bestanden, 4 übersprungen; Desktop und Server bauen fehlerfrei |

## Stammbaum drucken

Stand: 30.12.2026, Branch `stammbaum-drucken`, nur mit dem Demo-Stammbaum und erfundenen Personen. Die Seite wurde ferngesteuert, der Text der PDFs ausgelesen.

| Prüfung | Ergebnis |
|---|---|
| Demo-Server mit den echten Sicherheitsregeln: Gesamt, Nahe Familie und Ahnen, je A4 und A3, ein Blatt und mehrere | Seitenzahl gleich der Anzeige, richtige Papiergröße, keine leere Seite, kein Verstoß gegen die Sicherheitsregeln |
| Desktop-App mit eigenem Datenordner: großes Blatt mit 257 Personen | eine Seite, alle Namen vorhanden |
| Private Person gewählt: weglassen, ersetzen, zeigen | Text und innerer Titel des PDFs enthalten genau das Gewählte |
| Wechsel von „Mit allen Angaben“ zu „Weglassen“ nach geändertem Titel | nach Korrektur bestanden, der Titel wird zurückgesetzt |
| Person mit drei Partnern | nach Korrektur bestanden; vorher fehlte die Linie unter der letzten Reihe |
| Große Schrift am Bildschirm | der Ausdruck bleibt gleich |
| 500 von 520 Personen auf rund 75 Blättern | Wechsel der Größe unter 0,2 Sekunden |
| Abbruch und Fehler beim Drucken, Abbruch beim Speichern | richtige Meldung, mit nachgestelltem Druckdialog |
| Echter Ausdruck aus dem Browser auf Papier, 30.12.2026 | vom Auftraggeber geprüft und bestätigt |
| Druckdialog der Desktop-App 2.5.0 unter Windows, 30.12.2026 | vom Auftraggeber geprüft und bestätigt |
| Unabhängige Prüfung | 6 Befunde, alle behoben |
| Volle Testläufe und Builds | 1067 bestanden, 1 übersprungen; mit den mobilen Einstellungen 605 bestanden, 4 übersprungen; Desktop und Server bauen fehlerfrei |

## Demo mit drei Stammbäumen

Stand: 30.12.2026, Branch `demo-auswahl`, Windows. Seit diesem Tag läuft die öffentliche Demo bei Render ([Aufbau](Docker.md#demo-bei-render)).

| Prüfung | Ergebnis |
|---|---|
| Automatische Tests: Auswahl je Besucher, Rückfrage bei Änderungen, gemerkte Wahl nach einem Neustart, unbekannte Namen, fremde Herkunft, außerhalb der Demo nicht vorhanden | bestanden |
| Ganze Testreihe | bestanden; sieben Tests liefen unter der Last dreier gleichzeitiger Läufe in die Zeitgrenze und bestanden bei der Wiederholung |
| Browser: von Mittelerde zu Star Wars und zu Game of Thrones, Rückfrage ablehnen und annehmen, 375 Pixel Breite | bestanden, keine Konsolenfehler |
| Render: Aufwachen nach 17 Minuten Ruhe | 13 Sekunden, davor eine Wartseite von Render |

## Bilder sichern, ähnliche Namen, Bestand prüfen

Stand: 30.12.2026, Branch `bilder-suche-pruefung`, Windows, nur mit erfundenen Daten und den drei Beispielstammbäumen. Die gebaute Desktop-App lief mit eigenem Datenordner und wurde ferngesteuert; die Dateidialoge waren nachgestellt.

| Prüfung | Ergebnis |
|---|---|
| Desktop-App: zwei gleichnamige Bilder, ein PDF und ein fehlendes Bild sichern | drei Dateien im Ordner, das fehlende genannt |
| Wiederherstellen in einen leeren Datenordner, Originale umbenannt | beide Bilder mit demselben Inhalt beim richtigen Medium, das PDF zurückgeholt |
| Danach den Datenordner wechseln | Bilder ziehen mit um |
| Ordner mit den Bildern fehlt neben der Sicherung: abbrechen, ohne Bilder, Ordner zeigen | nichts geändert, nur der Stammbaum, alles zurückgeholt |
| Neue Sicherung mit den Quelltexten von 2.5.0 und Sicherung aus 2.5.0 mit der neuen Fassung | beide angenommen, Personenzahl gleich |
| Gebauter Server mit `BACKUP_DIR` und `MEDIA_DIR`: tägliche Sicherung, Foto gelöscht, wiederhergestellt | Foto wieder da |
| Suche „Beutiln“, „Skaiwalker“ und „Targarien“ | Beutlin, Skywalker und Targaryen unter „Ähnlich geschrieben“ |
| „Bestand prüfen“ in Mittelerde | keine unmöglichen, 18 unwahrscheinliche Angaben; fünf an den Daten nachgerechnet, alle richtig |
| „Bestand prüfen“ in Star Wars und Game of Thrones | nur Lücken |
| Hinweise mit der Tastatur ausblenden, Person öffnen und zurück, App neu laden | Fokus geht zum nächsten Hinweis, Gruppen und Ausgeblendetes bleiben |
| 375 Pixel Breite | nichts ragt heraus |
| Unabhängige Prüfung | 9 Befunde; die 4 wichtigen behoben: unbrauchbare Liste bei sehr langen Dateinamen, unvollständige Liste nach einem Schreibfehler, falsche Hinweise bei vierstelligen Jahren vor Christus, bearbeitete Bilder beim Wechsel des Datenordners |
| Volle Testläufe und Builds nach den Korrekturen | 1204 bestanden, 1 übersprungen; mit den mobilen Einstellungen 659 bestanden, 4 übersprungen; Desktop und Server bauen fehlerfrei |

**Testpakete 2.6.0-beta.1 für Windows (30.12.2026), nur zum Ausprobieren, nicht veröffentlicht:**

| Datei | SHA-256 |
|---|---|
| `Ancestry Bonsai Setup 2.6.0-beta.1.exe` | `118cbcdd196f8911c8ec358004d77aff6098a6df50489b7695d515c5444f371a` |
| `Ancestry Bonsai 2.6.0-beta.1.exe` (portabel) | `508017824aa49f42e7f7072abfe5505cd637abc1e917db3233e6b409f1220c3f` |

Beide übernehmen erfundene Daten aus 2.5.0, und „Bestand prüfen“ läuft in beiden. 2.5.0 öffnet die Daten danach wieder. Die portable Datei behält ihre Daten nach dem Neustart. Das Setup wurde nicht ausgeführt, nur entpackt und mit dem geprüften Programm verglichen.

**Die kleineren Befunde der unabhängigen Prüfung, behoben am 30.12.2026 nach 2.6.0-beta.1:**

| Befund | Geprüft durch |
|---|---|
| „Ohne Beziehung“ bei Personen, deren Verwandte alle ausgeblendet sind | automatischer Test |
| Bestattete Personen ohne eingetragenen Tod galten als vielleicht noch lebend | automatischer Test |
| Zwei Fenster überschrieben sich Einstellungen und ausgeblendete Hinweise | automatischer Test, Desktop-App |
| Bilderliste der Tagessicherung nach einem Wiederherstellen während des Kopierens | automatischer Test am Server |
| Zurückholen der Bilder endete mit einem Neustart des Servers | automatischer Test am Server |
| Handy: Knopf neben statt unter dem Hinweis, Name schwer zu treffen; Abstand über „Ähnlich geschrieben“; Meldung beim Wiederherstellen | Desktop-App, auch bei 375 Pixel Breite |

Volle Testläufe danach: 1213 bestanden, 1 übersprungen; mit den mobilen Einstellungen 661 bestanden, 4 übersprungen. Desktop und Server bauen fehlerfrei.

**Testpakete 2.6.0-beta.2 für Windows (30.12.2026), mit diesen Korrekturen, nicht veröffentlicht:**

| Datei | SHA-256 |
|---|---|
| `Ancestry Bonsai Setup 2.6.0-beta.2.exe` | `db751012c1da849081b1d99850a0b06b1c0ce9d37d1d467f78974aa5e628d17d` |
| `Ancestry Bonsai 2.6.0-beta.2.exe` (portabel) | `5c40a614a0e25f191f7d1c71fe9ac39c8f237c29cb2f13fd8a63def158f91df0` |

Geprüft wie beta.1, mit demselben Ergebnis. Das Setup wurde nicht ausgeführt, nur entpackt und verglichen.

## Lesezugänge für Programme

Geprüft am 30.12.2026 unter Windows 11 auf dem Branch `lese-api`, mit erfundenen Personen und einem erfundenen Anmeldedienst.

**Automatische Tests:** Hauptprojekt in zwei gleichzeitigen Hälften, 1328 bestanden, 1 übersprungen, 1 gescheitert: `ai-oauth.test.ts` fand seinen Port belegt (`EADDRINUSE`), weil beide Hälften zugleich Server starteten. Allein bestand die Datei danach dreimal. Android-Projekt: 709 bestanden, 4 übersprungen. Typprüfung und beide Builds ohne Fehler.

**Gebauter Server unter Node, ohne Docker:**

| Prüfung | Ergebnis |
|---|---|
| Jahrestage über den Jahreswechsel, heute, morgen, 29. Februar | richtig |
| Todestag, Hochzeitstag, Gedenktage; keine Hochzeit nach Scheidung | richtig |
| Private Person nur mit eigener Erlaubnis; Liste nennt die fehlenden | bestanden |
| Kalender mit acht Terminen | `text/calendar`, bestanden |
| Rolle „Verwalten“ entzogen und nach neuer Anmeldung zurück | 403, danach 200 |
| Dieselben Daten mit der vorigen Fassung öffnen und zurück | Stammbaum lesbar, Adressen dort 404; danach gelten die Zugänge wieder |
| Zugang entfernt | Programm 401, Kalender 404 |
| Protokoll | keine Schlüssel, keine Namen von Personen, keine Orte |

**Einstellungsseite im Browser:** bei 1280 × 800 und 375 × 800 ohne waagerechtes Scrollen; Name, Verwendung und Kästchen mit der Tastatur bedient; Kalenderzugang angelegt, Adresse abgerufen, Zugang entfernt.

`docker compose config` nimmt `compose.swag.yaml` an. Der Container selbst und nginx liefen dabei nicht; das folgte im Homelab, siehe unten.

**Unabhängige Schlussprüfung:** nichts Schwerwiegendes, sieben kleinere Befunde, alle behoben:

| Befund | Jetzt |
|---|---|
| Beim Entfernen eines anderen Zugangs verschwand der gerade gezeigte Schlüssel | Er bleibt stehen; ein weiterer Zugang geht erst nach „Fertig“. Im Browser geprüft |
| nginx konnte die Kalenderadresse ins Fehlerprotokoll schreiben | Auch das ist für diese Adressen aus; im Homelab bestätigt |
| Ein Fehler beim Lesen des Stammbaums kam als 400 und fehlte im Protokoll | 500 und ein Eintrag im Protokoll |
| Bei `tage=366` fehlte ein erster Geburtstag am letzten Tag | erscheint |
| „ruht“ nannte nach geänderten Gruppen einen falschen Grund | neuer Text, auch in der Docker-Anleitung |
| 404, wenn der Reverse Proxy einen eigenen Port weglässt | in der Docker-Anleitung erklärt |
| Ein Vorleseprogramm erfuhr nichts vom neuen Schlüssel | Meldung nach dem Anlegen; am 30.12.2026 vom Auftraggeber mit einem Vorleseprogramm geprüft und als erfolgreich gemeldet |

Danach: Servertests 257 bestanden, 1 übersprungen; übrige Tests des Hauptprojekts 1073 bestanden; Typprüfung und Server-Build ohne Fehler.

**Im Homelab hinter SWAG,** 30.12.2026, Stand `9f66891` in einem eigenen Container mit eigenen Daten und erfundenem Anmeldedienst, danach abgebaut:

| Prüfung | Ergebnis |
|---|---|
| Image bauen, Container mit `compose.swag.yaml` starten, SWAG übernimmt die Regel | bestanden |
| Liste und Kalender über `https://` mit gültigem Zertifikat, Umlaute, heutiger Tag | bestanden |
| Private Person und Orte | nicht enthalten |
| Rolle entzogen, zurück, Neustart, Zugang entfernt | 403, 200, 200, dann 401 und 404 |
| Schlüssel im Zugriffs- und Fehlerprotokoll von nginx, auch bei gestopptem Container | nicht enthalten; Kontrollaufrufe standen darin |
| Kalenderadresse über `http://` | **Schlüssel im Zugriffsprotokoll,** denn SWAG leitet erst danach um; seitdem in der Docker-Anleitung erklärt |
| Aufruf über das Gateway aus dem Internet | nur die Startseite von SWAG |

**Mit Home Assistant,** 30.12.2026, Stand `8ffe665`: ein getrenntes Home Assistant 2026.12.4 aus dem offiziellen Image, erfundene Personen, Abfrage über SWAG, danach abgebaut. Das Home Assistant des Auftraggebers blieb unverändert.

| Prüfung | Sensor (`rest:`) | Externer Kalender |
|---|---|---|
| Server läuft | nächster Jahrestag, Liste als Attribut | sechs ganztägige Termine, auch über den Jahreswechsel |
| keine Jahrestage im Zeitraum | „keiner“ | nicht geprüft |
| Server gestoppt | nicht verfügbar | nicht verfügbar |
| Server wieder da | mit der alten Fassung des Beispiels geprüft: Werte zurück | Termine zurück |
| Zugang entfernt | nicht verfügbar | nicht verfügbar |

**Auf dem Server des Auftraggebers,** 30.12.2026, Stand `5a1806d`: Personen, Beziehungen, Konten und Bilder unverändert, einzige neue Tabelle `read_access`. SWAG hat die Regel übernommen; `/lesen/` antwortet im Heimnetz ohne Schlüssel mit 401 und unter der öffentlichen Adresse mit 404. Befund: Der Container lief in Weltzeit, denn Komodo setzt `TZ` für sich selbst und verdrängte die Vorgabe. `compose.swag.yaml` liest deshalb jetzt `APP_TZ`. Mit Stand `036e153` auf dem Server bestätigt: Der Container rechnet in deutscher Zeit, der Bestand ist gleich.

Die erste Fassung des Beispiels zeigte bei entferntem Zugang fälschlich „keiner“ und meldete bei gestopptem Server einen Fehler in der Vorlage. Seitdem steht `availability` in der Anleitung.

**Im Home Assistant des Auftraggebers,** 30.12.2026, Server-Stand `036e153`, Home Assistant 2026.12.4, vom Auftraggeber selbst als Externer Kalender eingetragen:

| Prüfung | Ergebnis |
|---|---|
| Abruf | fehlerfrei, 162 Termine für zwölf Monate |
| Termine bis Ende Januar | 16, ganztägig, Sonderzeichen richtig, auch über den Jahreswechsel |
| Schlüssel im Zugriffsprotokoll von SWAG | kommt nicht vor |
| Adresse eines Zugangs für Programme statt der Kalenderadresse | Home Assistant meldet eine fehlgeschlagene Verbindung, der Server antwortet mit 401 |

Der Sensor (`rest:`) ist dort nicht eingerichtet; geprüft ist er nur im getrennten Home Assistant.

**Kalender auf dem iPhone,** 30.12.2026: vom Auftraggeber mit eigenem Zugang abonniert und als erfolgreich gemeldet. Der Server beantwortete drei Abrufe mit je 162 Terminen. Ein Kalender unter Android ist nicht geprüft.

## Verwandtschaft berechnen

Stand 30.12.2026, seit 2.8.0 enthalten. Grundlage: [Konzept-Verwandtschaft.md](Konzept-Verwandtschaft.md) und [Plan-Verwandtschaft.md](Plan-Verwandtschaft.md).

**Automatische Tests:** 1438 bestanden, 1 übersprungen; Fassung für das Handy 735 bestanden, 4 übersprungen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen. Das langsamste geprüfte Paar aus Game of Thrones bleibt unter 200 ms.

**Im eingebauten Browser der Claude-App** gegen einen lokalen Demo-Server mit Mittelerde:

| Geprüft | Ergebnis |
|---|---|
| Frodo und Bilbo Beutlin | Adoptivvater, Onkel 2. Grades, Onkel 3. Grades; vertauscht Adoptivsohn |
| Frodo Beutlin und Samweis Gamdschie | Kette über neun Personen |
| Frodo Beutlin und Sauron | „keine Verbindung … erfasst“ |
| Name öffnen, zweimal **Zurück** | erst das Ergebnis, dann die Ausgangsperson |
| Zweite Person ändern und tauschen, nur mit der Tastatur | bestanden |
| 1280 × 800, 375 × 800 und 870 × 360 | nichts ragt über den Rand, Linien auf dem Handy untereinander |

**Dabei gefunden und behoben:** Adoptiveltern hießen in der Erklärung „Vater“ und „Mutter“, eine Mutter erschien zusätzlich als „Partnerin“ eines Verwandten, und der Text zur Kette sprach fälschlich von mehreren Partnerschaften.

**In den Demos,** 30.12.2026, Stand `60fb5cf`: Leia Organa und Luke Skywalker sind Schwester und Bruder (NAS), Daenerys Targaryen ist Partnerin und Tante von Jon Schnee (Render). Keine Konsolenfehler.

**Nicht geprüft:** echter Stammbaum, Android-App am Gerät, Vorleseprogramm. Die gepackte Desktop-App ist unter [Pakete 2.8.0](#pakete-280) geprüft.

## Listen und Familienblatt

Stand 31.12.2026, seit 2.9.0 enthalten. Grundlage: [Plan-Listen.md](Plan-Listen.md). Geprüft nur mit den Beispielstammbäumen und erfundenen Personen.

| Prüfung | Ergebnis |
|---|---|
| Von jeder Person der drei Beispielstammbäume aus: Vorfahren und Nachkommen je genau einmal ausführlich, jeder Verweis führt zu einer vorhandenen Nummer | bestanden; dritte Elternteile stehen unter „Weitere Eltern“ |
| Von Hand gerechnete Nummern, Ahnenschwund, Kreis in den Daten, 60 Generationen | bestanden |
| Alle drei Formen als PDF aus Electron, Demo-Server mit den echten Sicherheitsregeln | A4, Seitenzahlen vorhanden, keine Meldung in der Konsole |
| Private Mutter mit Geburt, Beleg und Heirat: weglassen, ersetzen, zeigen, je Form mit Notizen und Belegen | Text und Titel der PDFs enthalten genau das Gewählte |
| Mehrere Familien, eine davon mit privatem Partner | nach Korrektur bestanden; vorher war diese Familie nicht erreichbar |
| Reihenfolge ohne Geburtsjahr und Geschlecht | nach Korrektur fest nach der Eintragung; vorher legte die Abfrage keine fest |
| Breite 375, 900 und 1280 Pixel, alle drei Formen, Nachkommen von Finwë in allen Generationen | kein waagerechtes Scrollen |
| Aussehen des PDFs | nach Korrektur bestanden; vorher standen Trennlinien dazwischen und die Nummern über den Namen |

**Nicht geprüft:** echter Ausdruck, Speicherdialog und Druckdialog der gebauten Desktop-App (mit einer Liste und erneut mit dem Baum, denn beide benutzen jetzt denselben Code), Firefox und Safari, Android-App auf dem Handy. Ahnenliste in der Vorschau der gepackten Desktop-App: [Pakete 2.9.0](#pakete-290). Nachtrag vom 31.12.2026: Drucken und PDF hat der Auftraggeber allgemein bestätigt, siehe [Pakete 2.9.0](#pakete-290).

## Lebenslauf und Statistik

Stand 31.12.2026, seit 2.9.0 enthalten. Grundlage: [Plan-Lebenslauf-Statistik.md](Plan-Lebenslauf-Statistik.md). Geprüft nur mit den Beispielstammbäumen und einer erfundenen Familie mit 45 Personen.

| Prüfung | Ergebnis |
|---|---|
| Personen, Partnerschaften, Quellen, Geburten und Todesfälle je Jahrzehnt gegen eine Zählung mit Suchmustern direkt in den drei Beispieldateien | gleich, als automatischer Test |
| Alle 18 Verweise der Statistik im Browser angeklickt | 17 Listen mit genau der genannten Zahl; „Musterdorf“ findet wie vorgesehen auch „Neu-Musterdorf“ |
| Drei private Personen ausgeblendet | fehlen in Personen, Jahrzehnten und Namen |
| Breite 375, 900 und 1280 Pixel | kein waagerechtes Scrollen, keine Meldung in der Konsole |
| Lebensläufe aus „Game of Thrones“ und „Mittelerde“ durchgelesen | Reihenfolge und Alter stimmen; Jahre vor 1000 haben kein Alter |

Dabei gefunden und behoben: „BET 1810 AND 1814“ galt als eigene Zeitrechnung, „n. A. E.“ und „v. A. E.“ dagegen nicht; auf dem Handy stand nach einem umbrochenen Namen ein einzelnes Komma. Die Durchsicht am Ende fand eine Zeile „NaN. Jahrhundert“ bei Angaben in fremden Kalendern und eine falsche Reihenfolge bei genauen Tagen im selben Jahr; beides hat jetzt Tests.

**Grenze:** Bei „Star Wars“ erscheint kein Lebenslauf und nur eine Geburt je Jahrzehnt, weil Jahre wie „19 VSY“ nur zwei Ziffern haben; bei „Game of Thrones“ fehlt jedes Alter, weil die Jahre dreistellig sind.

**Nicht geprüft:** Vorleseprogramm, Android-App auf dem Handy. Die gepackte Desktop-App ist unter [Pakete 2.9.0](#pakete-290) kurz geprüft.

## Fächerdiagramm

Stand 31.12.2026, seit 2.9.0 enthalten. Grundlage: [Plan-Faecher.md](Plan-Faecher.md). Geprüft mit einer erfundenen Ahnentafel aus 189 Personen in sieben Generationen, mit sehr langen Namen, Lücken, einer Adoption und einer privaten Person.

| Prüfung | Ergebnis |
|---|---|
| Jede Ecke jedes Textkastens liegt im eigenen Feld, bei 3 bis 7 Generationen | bestanden, als automatischer Test |
| Auswählen, **Zur Mitte machen**, Doppelklick mit der Maus im Browser | bestanden |
| Ziehen an Name oder Farbfläche einer nicht ausgewählten Person | verschiebt nur, wählt nicht aus |
| Zoomen mit zwei Fingern, nachgestellt bei 375 Pixel Breite | bestanden |
| Breite 375, 900 und 1280 Pixel | kein waagerechtes Scrollen der Seite, keine Meldung in der Konsole |
| Baum nach dem Umbau: Start bei der ausgewählten Person, Ziehen, Tasten +, − und 0, Strg + Mausrad | wie vorher; ohne Strg zoomt das Mausrad nicht |
| Mehrfache Vorfahren in jedem Feld hervorgehoben, unbekannte Ansicht aus anderer Version wird **Gesamt** | bestanden, als automatischer Test |
| PDF aus Electron: 3, 5 und 6 Generationen auf A4, 7 auf A3 | je genau eine Seite, alle angesehen, lange Namen gekürzt |
| Private Person weggelassen, ersetzt, mit allen Angaben | Angaben nur im dritten Fall im Blatt |

Dabei gefunden und behoben: Ein Doppelklick auf eine noch nicht ausgewählte Person öffnete sie nicht; auf dem Handy verschob die erste Auswahl den Fächer nach unten.

**Nicht geprüft:** echter Ausdruck, Vorleseprogramm, Drucken und PDF in der Desktop-App, Android-App auf dem Handy, Firefox und Safari. Die Ansicht in der gepackten Desktop-App ist unter [Pakete 2.9.0](#pakete-290) kurz geprüft. Nachtrag vom 31.12.2026: Drucken und PDF hat der Auftraggeber allgemein bestätigt, siehe [Pakete 2.9.0](#pakete-290).

## Bessere Filter

Stand 31.12.2026, seit 2.9.0 enthalten. Grundlage: [Plan-Filter.md](Plan-Filter.md). Geprüft mit zwei erfundenen Familien, 4 und 45 Personen.

| Prüfung | Ergebnis |
|---|---|
| Jede Bedingung einzeln und drei Verbindungen | bestanden, als automatischer Test |
| „Lebte im Jahr“ bei fehlenden, ungenauen, widersprüchlichen und fremden Angaben | bestanden, als automatischer Test |
| 5.000 Personen mit fünf Bedingungen zugleich | 48 ms auf dem Entwicklungsrechner; der automatische Test erlaubt 500 ms |
| Unbekannte Werte und Filter aus zwei Fenstern | bestanden, als automatischer Test der Berechnung |
| Speichern, Neuladen, Auswählen, Umbenennen und Löschen im Browser | bestanden |
| Gespeicherter Filter mit Markup im Namen | bleibt Text |
| Person eines Filters entfernt | die Seite nennt den Grund, als automatischer Test |
| Breite 375 und 900 Pixel | kein waagerechtes Scrollen der Seite |
| Breite 1280 Pixel | angesehen |

Dabei gefunden und behoben: Nach dem Speichern eines Filters galt die Eingabe weiter als nicht gespeichert, und die App fragte beim Verlassen nach.

Nur als automatischer Test, nicht im Browser: **Ereignis ist: Nicht vorhanden** und ein Zeitraum mit **Lebte bis Jahr**.

**Nicht geprüft:** Android-App auf dem Handy, Vorleseprogramm, zwei echte Fenster gleichzeitig, Firefox und Safari. Die gepackte Desktop-App ist unter [Pakete 2.9.0](#pakete-290) kurz geprüft.

## Ortsverzeichnis

Stand 31.12.2026, seit 2.9.0 enthalten. Grundlage: [Plan-Ortsverzeichnis.md](Plan-Ortsverzeichnis.md). Im Browser geprüft mit einer erfundenen Familie von 5 Personen und 8 Orten.

| Prüfung | Ergebnis |
|---|---|
| Alle Arten von Ereignissen ändern, alles andere bleibt gleich | bestanden, als automatischer Test |
| Zurücknehmen stellt den alten Stand genau her, auch Leerzeichen am Rand | bestanden, als automatischer Test |
| GEDCOM-Export nach dem Ändern | enthält nur die neue Schreibweise, als automatischer Test |
| Inzwischen geänderte, entfernte und unbekannte Einträge | bleiben unverändert, als automatischer Test |
| Fehler mitten im Ändern | nichts geändert, als automatischer Test |
| Abgleich mit zwei Beständen: Ort und Name gleichzeitig | beides gilt, ohne Rückfrage, als automatischer Test |
| Abgleich mit zwei Beständen: Ort und Datum desselben Ereignisses gleichzeitig | Rückfrage auf beiden, als automatischer Test |
| Rolle **Ansehen** | abgelehnt, als automatischer Test |
| Veralteter Stand im Browser | abgelehnt, nichts geändert, als automatischer Test |
| 3.000 Orte auf ähnliche Schreibweisen prüfen | 50 bis 100 ms auf dem Entwicklungsrechner; der automatische Test erlaubt 2 Sekunden |
| Vereinheitlichen mit einem ausgenommenen Eintrag, Rückfrage abbrechen, Rückgängig im Browser | bestanden |
| Personenseite, Filter und Formular nach dem Ändern | zeigen die neue Schreibweise |
| Breite 375, 900 und 1280 Pixel | kein waagerechtes Scrollen der Seite |

Nur als automatischer Test, nicht im Browser: der Satz zum Geräteabgleich in der Rückfrage und die Meldung, wenn einzelne Einträge inzwischen anders lauten. Der Druck liest denselben gespeicherten Text und wurde dafür nicht eigens geprüft.

**Nicht geprüft:** Android-App auf dem Handy, Vorleseprogramm, Abgleich zwischen echten Geräten, Firefox und Safari. Die gepackte Desktop-App ist unter [Pakete 2.9.0](#pakete-290) kurz geprüft.

## Fremde Kalender

Stand 31.12.2026, seit 2.9.0 enthalten. Grundlage: [Konzept-Forschung.md, F1](Konzept-Forschung.md#f1-weitere-kalender), Etappe 1.

**Automatische Tests:** `foreign-calendar.test.ts` prüft Jahr, Alter, Sortierung und Hinweise, `gedcom-export.test.ts` und `gedcom-roundtrip.test.ts` die Ausgabe jüdischer und republikanischer Daten in GEDCOM 5.5.1 und 7.0 aus Dateien beider Versionen.

**Nicht geprüft:** eine echte Datei mit solchen Daten aus einem anderen Programm.

## Gemeinsame Datenbankversion, Fundament

Stand 31.12.2026, seit 2.10.0 enthalten. Grundlage: [Plan-Datenbankversion.md](Plan-Datenbankversion.md), Aufgaben 1 bis 6. Geprüft nur unter Windows und mit erfundenen Daten.

| Prüfung | Ergebnis |
|---|---|
| Alle Tests | 1753 bestanden, einer entfällt |
| Tests für die Android-App | 889 bestanden, vier entfallen, einer gescheitert; seine Datei besteht allein |
| Einzelne Fehler, wenn beide Reihen gleichzeitig laufen | Im ersten Durchgang scheiterte in beiden Reihen ein Test zu Fotos vom Handy („nicht erreichbar“), im zweiten einer zu Bildern in Sicherungen („address already in use“). Beide Reihen suchen sich freie Ports und können sie einander wegnehmen; beim ersten Fehler ist das nur vermutet. Beide Dateien bestehen allein. |
| Typprüfung, Bau der Desktop-App und des Servers | bestanden |
| Datenbank, Pakete und Gesamtstand aus 2.9.0 (`test/datenbank`) | lassen sich umstellen und übernehmen |
| Lese-API, Kalender und KI-Zugang vor und nach neuen Einträgen | dieselben Antworten |
| Bild nur an einer Quelle | in Bildersicherung und Bildern für unterwegs enthalten, für **Ansehen** gesperrt |
| Export früherer Importe gegen den Export aus 2.9.0 | in 7.0 gleich, bis auf ein Archiv, das in beiden Dateien stand und jetzt einmal erscheint; bei zusammengeführten Personen kommen Beteiligte und Koordinaten hinzu, die bisher verloren gingen |

Dauer mit 5.000 Personen, 10.000 Beteiligten und einem Import, je einmal gemessen:

| Vorgang | 2.9.0 | Schema 12 |
|---|---|---|
| Erstes Öffnen mit Umstellung | – | 3,7 s |
| Öffnen danach | unter 0,1 s | unter 0,1 s |
| Durchlauf ohne Änderung | 1,2 s | 1,4 s |
| Eine Änderung festhalten | 1,6 s | 1,9 s |
| Eine Änderung übernehmen | 1,9 s | 1,7 s |
| Alles auf einem neuen Gerät übernehmen | 1,5 s | 4,5 s |
| Export prüfen | 1,1 s | 1,6 s |

Ein neues Gerät braucht länger, weil es zuerst den Bestand mit Schema 11 übernimmt und dabei den Nachtrag noch einmal errechnet, auch wenn er schon im Ordner liegt. Auf dem Handy dauern Umstellung und Übernahme voraussichtlich deutlich länger; gemessen ist das nicht.

**Nicht geprüft:** Umstellung eines echten Bestands, echte Geräte, Umstellung auf dem Handy außerhalb der Tests, Linux. Nachtrag: Linux ist unter [Pakete 2.10.0](#pakete-2100) geprüft, das Handy unter [Pixel 7a](#pixel-7a).

## Beteiligte an Ereignissen

Stand 31.12.2026, seit 2.10.0 enthalten. Grundlage: [Plan-Beteiligte.md](Plan-Beteiligte.md). Geprüft nur unter Windows und mit erfundenen Daten.

**Automatische Tests:** 1782 bestanden, einer entfällt; Fassung für die Android-App 891 bestanden, vier entfallen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Im Browser** gegen einen lokalen Server mit einem erfundenen Stammbaum aus einer GEDCOM-7.0-Datei:

| Geprüft | Ergebnis |
|---|---|
| Übernommene Paten, Hebamme, Trauzeugin und Pfarrer | stehen bei Taufe, Geburt und Heirat, mit Rolle nach Geschlecht oder im Wortlaut der Datei |
| Person über die Suche und mit der Eingabetaste wählen, nur einen Namen eintragen, leer speichern | bestanden, leer erscheint eine Meldung im Formular |
| Seite mit offenem Formular verlassen | die App fragt nach |
| Entfernen und **Rückgängig** | Eintrag samt Notiz wieder da |
| Taufe im Formular löschen und unter **Gelöschte Ereignisse** zurückholen | die Taufe kehrt mit ihren Paten zurück |
| Rückverweis | „1901 Patin bei der Taufe von Karl Beispiel“, nach Jahren geordnet |
| Private Personen ausgeblendet | der private Zeuge fehlt ohne Hinweis |
| Familienblatt mit **Beteiligte**, Private weglassen | private fehlen, das Auswahlfeld nennt ihre Zahl |
| Personenseite bei 375, 900 und 1280 Pixeln, **Beziehungen** bei 375 und 1280, **Liste drucken** bei 375 und 900, Personenliste und Gelöschtes bei 375 | nichts ragt über den Rand |
| Oberfläche ohne Bearbeitungsrecht | keine Knöpfe, keine Scheidung ohne Beteiligte |

Was die Rolle **Ansehen** vom Server bekommt, prüfen automatische Tests. Im Browser war dafür nur die Oberfläche nachgestellt.

**Dabei gefunden und behoben:** Formulare am Eintrag, auch das für Belege, ragten in den schmalen Spalten einer Personenseite 20 Pixel über ihren Rahmen. Das Formular an einer Heirat war auf dem Handy nur 152 Pixel breit. Wer eine Heirat mit Trauzeugen entfernte, konnte die Art der Beziehung nicht mehr ändern, weil der unsichtbare Eintrag noch zählte.

**Bekannt:** Nach dem Öffnen, Abbrechen oder Entfernen steht die Tastatur auf keinem Feld mehr, wie schon bei den Belegen.

**Nicht geprüft:** Desktop-App und Android-App selbst, ein ganzer Durchgang nur mit der Tastatur, Ausdruck auf Papier, Vorleseprogramm, echter Bestand, Firefox, Safari, Linux.

## Archive und Signaturen

Stand 31.12.2026, seit 2.10.0 enthalten. Grundlage: [Plan-Archive.md](Plan-Archive.md). Geprüft nur unter Windows und mit erfundenen Daten.

**Automatische Tests:** 1821 bestanden, einer entfällt; Fassung für die Android-App 898 bestanden, vier entfallen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Im Browser** gegen einen lokalen Server mit einem erfundenen Stammbaum aus einer GEDCOM-7.0-Datei:

| Geprüft | Ergebnis |
|---|---|
| Übernommene Archive mit Anschrift, Webadresse und Notiz | stehen bei der Quelle, in der Übersicht und auf ihrer Seite |
| Zwei Archive mit gleichem Namen | in der Auswahl durch die Anschrift zu unterscheiden |
| Neues Archiv im Formular der Quelle | angelegt und zugeordnet; ohne Titel der Quelle entsteht keines |
| Verbindung bricht nach dem Anlegen des Archivs ab, dann noch einmal speichern | ein Archiv, nicht zwei |
| Archiv löschen, Autor der Quelle ändern, Archiv zurückholen | die Quelle nennt es wieder |
| Archiv löschen, dann **Rückgängig** | die Quelle nennt es ohne Neuladen wieder |
| **Kein Archiv** | Zuordnung weg, Signatur bleibt |
| 375, 900 und 1280 Pixel, mit langem Namen und langer Webadresse | nichts ragt über den Rand |
| Oberfläche ohne Bearbeitungsrecht | keine Knöpfe, keine Notizen |

Hin- und Rückweg in GEDCOM 7.0 und 5.5.1, gefährliche Webadressen und was die Rolle **Ansehen** vom Server bekommt, prüfen automatische Tests. Im Browser war für **Ansehen** nur die Oberfläche nachgestellt.

**Dabei gefunden und behoben:**

- Der Server gab der Rolle **Ansehen** die Notizen zu Archiven und Orten. Das betraf nur diesen Branch.
- Änderte jemand anders gleichzeitig dasselbe Archiv oder denselben Beteiligten, überschrieb ein zweiter Versuch dessen Angaben. Auch das nur auf diesem Branch.
- Eine Signatur ohne Archiv ging beim erneuten Import verloren.

**Bekannt:** Ein sehr langer Archivname steht in der Liste der Quellen auf einer eigenen Zeile.

**Nicht geprüft:** Desktop-App und Android-App selbst, dort vor allem, ob eine Webadresse im Browser des Geräts aufgeht; Vorleseprogramm, echter Bestand, Firefox, Safari, Linux.

## Ortsangaben

Stand 31.12.2026, seit 2.10.0 enthalten. Grundlage: [Plan-Ortsangaben.md](Plan-Ortsangaben.md). Geprüft nur unter Windows und mit erfundenen Daten.

**Automatische Tests:** 1870 bestanden, einer entfällt; Fassung für die Android-App 912 bestanden, vier entfallen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Im Browser** gegen einen lokalen Server mit einem erfundenen Stammbaum aus einer GEDCOM-7.0-Datei:

| Geprüft | Ergebnis |
|---|---|
| Koordinaten aus der Datei | stehen auf der Seite des Orts |
| Stadtteil, Stadt, Land und Staat nacheinander eingetragen | die Kette stimmt auf jeder Seite; Orte ohne Ereignis stehen in der Liste und lassen sich bearbeiten |
| Die Stadt in ihren eigenen Stadtteil gelegt | abgelehnt, mit Grund im Formular |
| Eine einzelne Zahl als Koordinaten, Zeitraum ohne Namen | gemeldet, nichts gespeichert |
| Koordinaten mit Dezimalkomma | gelesen und mit Punkt angezeigt |
| Ort in seinen übergeordneten umbenannt, dann **Rückgängig** | kein Ort liegt in sich selbst, danach alles wie vorher |
| Speichern | Fokus zurück auf **Angaben bearbeiten** |
| 375, 900 und 1280 Pixel | nichts ragt über den Rand |
| Oberfläche ohne Bearbeitungsrecht | keine Knöpfe, keine Notizen |

Entfernte Koordinaten nach einem zweiten Import, gleichzeitige Änderungen und was die Rolle **Ansehen** vom Server bekommt, prüfen automatische Tests. Im Browser war für **Ansehen** nur die Oberfläche nachgestellt.

**Dabei gefunden und behoben:**

- Ein sehr langer Ortsname ohne Leerzeichen ragte auf dem Handy über den Rand. Das betrifft auch 2.9.0.
- Die Rolle **Ansehen** hätte den Ort einer gelöschten privaten Person als übergeordneten Ort sehen können. Das betraf nur diesen Branch.
- Die Importprüfung nannte Archive und Zeugen noch als nicht angezeigt. Das betraf nur diesen Branch.

**Bekannt:** Wird ein übergeordneter Ort umbenannt, nennen die darin liegenden Orte weiter den alten Namen.

**Nicht geprüft:** Desktop-App und Android-App selbst, Abgleich zwischen echten Geräten, Vorleseprogramm, echter Bestand, Firefox, Safari, Linux.

## Schema 12 in der Desktop-App

Am 31.12.2026 unter Windows mit dem Stand `8d7af67` (Branch `datenbankversion`). Das gebaute Programm lief in Electron mit eigenen Wegwerf-Ordnern, nicht als fertiges Paket. Den alten Bestand erzeugte der Programmcode aus 2.9.0: der Mittelerde-Stammbaum und eine kleine erfundene Datei mit Paten, Zeugin, Archiv und Koordinaten, zusammen 260 Personen. Dateidialoge bekamen feste Antworten.

| Geprüft | Ergebnis |
|---|---|
| Bestand aus 2.9.0 öffnen | umgestellt auf Schema 12; in neun verglichenen Tabellen alle alten Spalten unverändert; Sicherung `vor-migration-schema-11-….abk` liegt daneben |
| Nachtrag aus früheren Importen | Pate, Zeugin, Archiv, Signatur und Koordinaten sind da |
| Beteiligte, Archiv und Ortsangaben im Fenster eintragen, App neu starten | alles gespeichert |
| Webadresse eines Archivs | wird an den Browser des Computers übergeben |
| Sicherung erstellen, Angaben löschen, wiederherstellen | Stand wie vorher |
| Sicherung von vor der Umstellung wiederherstellen | wird erneut umgestellt und ergänzt |
| Export in 7.0 und 5.5.1, Import der 7.0-Datei in eine leere App | Beteiligte, Archiv und Koordinaten kommen wieder an |
| 2.9.0 öffnet Schema 12 | lehnt mit Hinweis ab, Daten unverändert |
| Zwei Geräte auf 2.9.0 mit gemeinsamem Ordner, eines zuerst aktualisiert | das alte übernimmt nichts mehr und meldet, dass es ein Update braucht; seine eigene Änderung kommt nach dem Update beim anderen an; danach alle Einträge gleich |
| Beide Geräte tragen je eine Hälfte eines Kreises ein | die Seite des Orts weist darauf hin, nichts hängt |

**Dabei gefunden, behoben und in der App nachgeprüft:**

- Wurde ein Ort schon in 2.9.0 umbenannt, standen seine Koordinaten nach der Umstellung nur bei der alten Schreibweise und waren nicht zu sehen. Eine ähnliche Schreibweise bekommt sie jetzt auch.
- Nach dem Speichern oder Abbrechen bei Beteiligten sprang der Fokus nicht auf den benutzten Knopf zurück.

Danach bestanden 1871 automatische Tests, einer entfällt; Fassung für die Android-App 913 bestanden, vier entfallen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Bekannt:** Ist die neue Schreibweise nicht ähnlich, etwa „Danzig“ und „Gdańsk“, bleiben die Koordinaten bei der alten und müssen von Hand eingetragen werden.

### Windows-Testversion 2.10.0-beta.1

Am 31.12.2026 aus `29abcab` gebaut, nicht veröffentlicht. Die Nummer wurde nur für den Bau gesetzt, `package.json` bleibt bei 2.9.0. Geprüft mit demselben erfundenen Bestand aus 2.9.0 in Wegwerf-Ordnern.

| Geprüft | Ergebnis |
|---|---|
| Portable Datei neben einem Bestand aus 2.9.0 starten | umgestellt und ergänzt, Sicherung von vorher liegt daneben, die Daten bleiben neben der Programmdatei |
| Beteiligte und Ortsangaben eintragen, Archiv und Stammbaum ansehen, neu starten | gespeichert, keine Fehlermeldung |
| Portable Datei ein zweites Mal starten | der zweite Start beendet sich, die offene App arbeitet weiter |
| Nach dem Beenden | keine Reste im temporären Ordner |
| Entpacktes Programm mit eigenem Datenordner | dieselben Prüfungen bestanden |
| Installationsdatei | enthält genau dieses Programm; nur entpackt und verglichen, nicht ausgeführt |
| Zwei verbundene Geräte von 2.9.0 nacheinander auf das entpackte Programm desselben Baus umstellen | das alte meldet, dass es ein Update braucht; seine eigene Änderung kommt danach an, alle Einträge sind gleich |
| Datenbanken nach der Prüfung | unbeschädigt |

SHA-256 der portablen Datei `24dd6dea3569af454196019a65a80120e9a16633314a189ed5f60d936e641856`, der Installationsdatei `bd3e8f210100db7a8e490aee341402c2887563a3ed339e3ae46e4d9de21139e1`.

### Server im Container

Am 31.12.2026 im Homelab mit dem Stand `6a4f3a7`, danach abgebaut: zwei eigene Container hinter SWAG mit eigenen Datenträgern, erfundenem Anmeldedienst und dem erfundenen Bestand von oben. Der alte Stand war dasselbe Image wie auf dem Server des Auftraggebers (2.9.0); dessen Container und die Demo blieben unberührt. Der Desktop war das entpackte Programm von 2.10.0-beta.1.

| Geprüft | Ergebnis |
|---|---|
| Server zuerst aktualisieren | Sicherung von vorher angelegt, alle alten Angaben unverändert, Beteiligte, Archiv und Koordinaten ergänzt, die Anmeldung gilt weiter |
| Desktop mit 2.9.0 am neuen Server | meldet, dass er ein Update braucht; seine eigene Änderung kommt nach dem Update an |
| Desktop zuerst aktualisieren | der Server mit 2.9.0 meldet, dass er ein Update braucht, und arbeitet weiter; eine dort inzwischen angelegte Person kommt nach dem Update an |
| Abgleich nach beiden Updates und nach Eingaben am Server | alle Einträge auf Server und Desktop gleich, auch nach einem Neustart |
| Rolle **Ansehen** | Speichern von Beteiligten, Archiven und Ortsangaben abgelehnt (403) |
| Beteiligte und Ortsangaben im Browser eintragen, Archive ansehen | gelingt; die Archivseite passt auch auf 375 Pixel Breite |
| Sicherung am Server erstellen | gelingt |
| 2.9.0 mit umgestellten Daten starten | startet nicht und nennt den Grund, die Datenbank bleibt unverändert |
| Demo aus demselben Image | startet mit 257 Personen |
| Aufruf über das Gateway aus dem Internet | nur die Startseite von SWAG |

**Nicht geprüft:** Installation, Start und Entfernen der installierten App, auch über einer vorhandenen Version, Dateidialoge im fertigen Paket, Wiederherstellen einer Sicherung im Container, Start über Komodo, Abgleich zwischen verschiedenen Computern, macOS, Linux.

### Pixel 7a

Am 31.12.2026 mit dem Stand `feceeb5`, Android 17, WebView 159, Schriftgröße 130 %. Eine eigene Test-App neben der echten, zuerst mit dem Stand 2.9.0, dann als Update; dazu wieder ein Server im Homelab und ein Desktop, alle mit demselben erfundenen Bestand. Test-App und Server sind entfernt, die anderen Apps auf dem Gerät blieben unverändert.

| Geprüft | Ergebnis |
|---|---|
| Update über eine App mit 260 Personen | alle alten Angaben unverändert, Beteiligte, Archiv und Koordinaten ergänzt; Installation und Start zusammen unter 4 Sekunden |
| Pixel zuerst aktualisieren | Server und Desktop mit 2.9.0 melden, dass sie ein Update brauchen; danach alle drei gleich |
| Pixel zuletzt aktualisieren | es meldet, dass es ein Update braucht; seine eigene Änderung kommt nach dem Update an, danach alle drei gleich |
| Neue Eingaben auf allen Seiten, App neu starten | alle drei gleich |
| Beteiligte eintragen, mit Berührung und Bildschirmtastatur | gelingt, **Speichern** bleibt über der Tastatur sichtbar, nichts ragt über den Rand |
| Ortsangaben ändern, Archiv ansehen | gelingt |
| Webadresse eines Archivs antippen | öffnet Chrome, **Zurück** führt in die App |

**Nicht geprüft:** signierte Ausgabe, Inhalt der Sicherung, die die App vor der Umstellung in ihrem eigenen Bereich anlegt, Umstellung mit sehr großem Bestand, Vorleseprogramm.

## Mehrere Personen als privat kennzeichnen

Stand 30.12.2026, auf `main` (`871ad51`), seit 2.7.0 enthalten. Grundlage: [Konzept-Privat-kennzeichnen.md](Konzept-Privat-kennzeichnen.md) und [Plan-Privat-kennzeichnen.md](Plan-Privat-kennzeichnen.md).

**Automatische Tests:** 1367 bestanden, 1 übersprungen; Fassung für das Handy 723 bestanden, 4 übersprungen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Im Browser:** Edge ohne sichtbares Fenster, mit echten Maus- und Tastatureingaben gegen einen lokalen Server mit erfundenen Personen.

| Geprüft | Ergebnis |
|---|---|
| 30 auf zwei Seiten auswählen, zwei ausnehmen, eine Person öffnen und zurück | Auswahl und Seite bleiben, danach sind genau 28 privat |
| Rückfrage abbrechen | nichts geändert, Auswahl bleibt |
| **Rückgängig** | alle wieder sichtbar, auch bei ausgeblendeten privaten Personen |
| Rolle **Ansehen** und Lesezugang mit Passwort | die Gekennzeichneten fehlen sofort, nach **Rückgängig** sieht die Rolle **Ansehen** sie wieder |
| Stammbaum inzwischen anderswo geändert | gemeldet, niemand gekennzeichnet, Auswahl bleibt, der zweite Versuch gelingt |
| Nur mit der Tastatur | bestanden |
| 375 × 800 und 870 × 360 | Zeile mit Zahl und Knopf sichtbar und nicht verdeckt, Kästchen mindestens 44 × 44 Pixel, nichts ragt über den Rand |

KI-Zugang, Kalender, Abgleich zweier Geräte, Abbruch mitten im Speichern und die Ablehnung für die Rolle **Ansehen** prüfen automatische Tests.

**Dabei gefunden und behoben:** Nach dem Kennzeichnen stand die Tastatur auf dem falschen Knopf, und der Hinweis mit **Rückgängig** lag außerhalb des Bildes.

**Ungeklärt:** Zwei frühe Läufe blieben beim Warten auf ein neu gezeichnetes Bild stehen. Danach liefen zwölf in Folge durch, mit einer Zeitgrenze an dieser Stelle, die nie griff. Ob es an Edge ohne Fenster oder an der App lag, ist nicht belegt.

**Auf dem Server des Auftraggebers,** 30.12.2026, 20:20 Uhr, Stand `871ad51`: Vorher gesichert (Datenbanken, Bilder, Image `vor-privat`). Danach sind alle Tabellen beider Datenbanken gleich und 32 Bilddateien vorhanden, der Container ist gesund und meldet keine Fehler. Die neue Funktion ist enthalten, wurde dort aber nicht ausgelöst. `/lesen/v1/jahrestage` antwortet im Heimnetz ohne Schlüssel mit 401 und öffentlich mit 404.

**Auf dem Pixel 7a in Chrome,** 30.12.2026, hochkant (411 × 788) und quer (869 × 302), gegen einen Testserver mit erfundenen Personen: Alle auswählen, einzelne abwählen, über zwei Seiten, Rückfrage abbrechen und bestätigen sowie **Rückgängig** bestanden. Danach waren genau die 28 ausgewählten Personen privat, nach **Rückgängig** keine mehr. Hochkant blieben nach dem Öffnen einer Person und „← Zurück“ Auswahl und Stelle erhalten. Die Zeile mit Zahl und Knopf bleibt sichtbar, die Kästchen messen quer 44 × 44 Pixel. Der Knopf ist quer 42 Pixel hoch, wie fast alle Knöpfe der App in dieser Breite.

**Ansage der Auswahl,** nach 2.7.0 geändert, seit 2.8.0 enthalten: Ein Vorleseprogramm hätte beim Auswählen nur die geänderte Zahl ansagen können. Jetzt ist der Text als Statusmeldung gekennzeichnet, wie die übrigen Meldungen der App. Edge gibt „28 ausgewählt“ damit als Ganzes weiter; mit einem Vorleseprogramm selbst nicht geprüft. Alle Tests bestehen: 1379 unter Windows (einer entfällt) und 735 für die Android-App (vier entfallen). Die Browserprüfung bestand einmal vollständig; zwei weitere Läufe brachen beim Bildschirmfoto ab, weil Edge ohne sichtbares Fenster nicht mehr zeichnete, ohne fehlgeschlagene Prüfung davor. Die Ursache ist ungeklärt.

**Nicht geprüft:** die Android-App auf dem Pixel, iPhone, Vorleseprogramm und der echte Stammbaum. Die gepackte Desktop-App ist unter [Pakete 2.7.0](#pakete-270) geprüft.

## Sicherheitsprüfung vom 31.12.2026

Die Korrekturen sind seit 2.10.0 enthalten.

| Prüfung | Ergebnis |
|---|---|
| Sicherung mit fremdem Netzwerkordner wiederherstellen | die App fragt; ohne Zustimmung gilt der bisherige Ordner weiter (Test `foreign-folders.test.ts`) |
| Bisheriger Netzwerkordner, lokale Ordner | werden ohne Rückfrage übernommen |
| Medium verweist auf eine Datei außerhalb des Medienordners, Bilder mitsichern | die App fragt einmal je Datei; abgelehnte Dateien kopiert sie nicht (Test `outside-files.test.ts`) |

Beide Rückfragen liefen auch in der gebauten, nicht gepackten Desktop-App unter Windows, mit eigenem Datenordner und vorgegebenen Antworten. Nicht geprüft: das Aussehen der Rückfragen, die Rückfrage beim Wechsel des Datenordners, die Rechte der temporären Ordner unter Linux, `ELECTRON_RENDERER_URL` in der gepackten App und `/einladung/` hinter SWAG.

**Nachtrag, 31.12.2026, seit 2.11.0 enthalten:** Der Code einer Einladung stand auch als Herkunft (`Referer`) in den Protokollen eines Reverse Proxys, weil der Browser die Adresse der Einladung beim Laden der nächsten Seiten mitschickt. Die Einladungsseite antwortet jetzt mit `Referrer-Policy: strict-origin`.

- Geprüft im eingebauten Browser mit dem echten Server und erfundenen Daten, hinter einem Proxy, der Aufruf und Herkunft mitschreibt: Annehmen klappt über beide Adressen. Mit der alten Kopfzeile stand der Code in drei Zeilen als Herkunft, mit der neuen in keiner.
- Test: `server-invitations.test.ts`.
- Geprüft auf dem Server des Auftraggebers hinter SWAG, 31.12.2026, 22:32 Uhr, mit erfundenen Einladungen: Weder beim Aufruf über beide Adressen noch im Browser über die öffentliche Adresse kam der Code in ein Protokoll von nginx, auch nicht als Herkunft. Eine andere Adresse zur Gegenprobe stand darin. Der Eintrag für die öffentliche Adresse brauchte dafür `access_log off;` und `error_log /dev/null crit;` wie in [Docker.md](Docker.md#einladungen).
- Eine echte Einladung zum Ansehen hat der Auftraggeber dort am selben Tag um 22:42 Uhr am Handy ohne WLAN angenommen: bestanden. Der Server verzeichnet das Annehmen, der Code steht in keinem Protokoll. Als Herkunft erscheint nur die Adresse der Website.
- **Nicht geprüft:** Firefox und Safari gezielt; der Browser auf dem Handy wurde nicht festgehalten.

## Aufgaben

Stand 01.01.2027, seit 2.11.0 enthalten. Grundlage: [Plan-Aufgaben.md](Plan-Aufgaben.md). Entwickelt und geprüft unter Windows mit erfundenen Daten; der eigene Server ist unten beschrieben.

**Automatische Tests:** 1874 bestanden, einer entfällt; Fassung für die Android-App 904 bestanden, vier entfallen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Im Browser** gegen einen lokalen Wegwerf-Server, Breiten 375, 900 und 1280 Pixel:

| Geprüft | Ergebnis |
|---|---|
| Abhaken, wieder öffnen | Zahl stimmt, die Tastatur bleibt in der Liste |
| Veraltetes Abhaken, während jemand den Text geändert hat (automatischer Test gegen den Server) | abgelehnt, nach dem Neuladen gilt der neue Text |
| Text einer Aufgabe mit Person ändern | Person bleibt |
| Aufgabe mit Person anlegen, löschen, **Rückgängig**, **Gelöschte Aufgaben** | bestanden |
| **Als Aufgabe merken** zweimal schnell | eine Aufgabe, danach **Als Aufgabe gemerkt** |
| Private Personen ausgeblendet | ihre Aufgaben fehlen in Liste und Zahl |
| Anmeldung mit der Rolle Ansehen | keine Zahl, kein Knopf, keine Anfrage `tasks:list` |
| 375 Pixel | zuerst zerquetschte Zeilen; behoben, die Knöpfe rücken unter den Text |

**In der Desktop-App** unter Windows mit dem Stand `9c268b9`: das gebaute Programm in Electron mit eigenem Wegwerf-Ordner, nicht als fertiges Paket, mit erfundenen Personen. Dateidialoge bekamen feste Antworten, Rückfragen wurden über die Fernsteuerung bestätigt.

| Geprüft | Ergebnis |
|---|---|
| Anlegen bei Person, Partnerschaft und auf der Seite, auch ohne Person; leerer Text | gespeichert; leerer Text abgelehnt |
| Abhaken mit der Leertaste, wieder öffnen, ändern, löschen, **Rückgängig**, **Gelöschte Aufgaben** | bestanden |
| **Als Aufgabe merken** mit echtem Doppelklick und zweimal Enter | je eine Aufgabe |
| Private Personen ausgeblendet | ihre Aufgaben fehlen in Liste und Zahl |
| App schließen und neu öffnen | alle Aufgaben unverändert |
| Sicherung erstellen, Aufgabe löschen, wiederherstellen | Stand wie vorher |
| Export als GEDCOM 7.0 | ohne Bestätigung abgelehnt; nennt die Zahl der Aufgaben; kein Aufgabentext in der Datei |

Zwei Klicks, die ein Skript ohne Pause nacheinander auslöst, legen zwei Aufgaben an; mit Maus und Tastatur ist das nicht gelungen.

**Nicht geprüft** (Stand der Prüfungen im Browser und am Desktop): fertiges Windows-Paket, Eingeben nach der Rückfrage von Windows selbst, Abgleich zwischen echten Geräten, ein ganzer Durchgang nur mit der Tastatur, Vorleseprogramm, Ändern, Abhaken und Löschen im echten Bestand, Firefox, Safari, Linux.

**Auf dem eigenen Server** am 01.01.2027 mit dem Stand `f56d7cc` eingespielt, ohne neue Version. Vorher Datenbanken, Bilder und das bisherige Image gesichert.

| Geprüft | Ergebnis |
|---|---|
| Bestand vor und nach dem Einspielen (Zeilenzahlen und Prüfsummen je Tabelle) | gleich; Schema 12 wie zuvor, noch keine Aufgabe |
| Server nach dem Neustart | gesund, keine Fehler im Protokoll |
| Ausgeliefertes Programm | enthält die Bedienelemente der Aufgaben, auch über den Reverse Proxy abgerufen |
| Seite **Aufgaben** angemeldet angesehen und eine Aufgabe zum Testen angelegt (vom Betreiber) | funktioniert |

**In der Android-App** am 01.01.2027 auf einem Pixel 7a (Schrift 130 %): Testausgabe aus `main` (Programmstand `f56d7cc`) mit eigener Kennung neben der installierten App, Wegwerf-Server auf dem Computer über USB, erfundene Personen. Bedient über die Fernsteuerung der App-Oberfläche; die Rückfragen beim Löschen bestätigte ein ferngesteuertes Antippen.

| Geprüft | Ergebnis |
|---|---|
| Mit Verbindungscode einrichten | die Aufgaben vom Server kommen mit |
| Ohne Verbindung: bei Person, Partnerschaft und auf der Seite anlegen, abhaken, ändern, löschen, **Rückgängig**, **Gelöschte Aufgaben**, **Als Aufgabe merken** | bestanden; leerer Text abgelehnt |
| Wieder verbunden: Änderungen beider Seiten | alle auf beiden Seiten; auf dem Handy abgehakt und auf dem Server umbenannt ergibt beides ohne Rückfrage |
| Derselbe Text auf beiden Seiten geändert | unter **Angaben prüfen** zur Wahl; die gewählte Fassung kommt auf dem Server an |
| Private Personen ausgeblendet | ihre Aufgaben fehlen in Liste und Zahl |
| App beenden und neu öffnen | Aufgaben noch da |
| Seite **Aufgaben** bei großer Schrift | kein seitliches Scrollen |

Beim ersten Einrichten blieb die App bei **Bitte warten …**, während Android nach dem Zugriff auf Geräte in der Nähe fragte. Nach dem Erlauben wurde sie neu gestartet und mit einem neuen Code eingerichtet; ob der erste Versuch noch durchgelaufen wäre, ist offen.

**Auf Android nicht geprüft:** Eingaben mit der Bildschirmtastatur, Tippen mit dem Finger, erledigte Aufgaben wieder öffnen, doppeltes Tippen auf **Als Aufgabe merken**, ein Löschen über den Abgleich, die anderen Seiten mit Aufgaben bei großer Schrift, Abgleich über WLAN, signierte Ausgabe, Vorleseprogramm.

## Offene Prüfungen

- Bilder vom Server in der Desktop-App: Server älterer Version
- Bilder im Browser hochladen: Firefox, Vorleseprogramm
- Lesezugänge: mit einem Kalender unter Android
- Bilder sichern: unter macOS; vom USB-Stick auf einem anderen Computer zurückholen
- „Bestand prüfen“ und ähnliche Namen: mit einem Vorleseprogramm
- Beteiligte: nur mit der Tastatur, Vorleseprogramm, Ausdruck, Firefox, Safari
- Medien an Belegen: Finger, Vorleseprogramm, Abgleich zwischen echten Geräten, Firefox, Safari
- Archive: Vorleseprogramm, Firefox, Safari
- Landkarte: zwei echte Finger, flüssiges Ziehen, bei abgeschaltetem Netz, Vorleseprogramm, Firefox, Safari
- Porträts: Ausdruck auf Papier, Safari, flüssiges Schieben bei 500 Personen
- Kontenliste: Handy, Vorleseprogramm, Firefox, Safari
- Schema 12: Installationsdatei für Windows ausführen, auch über einer vorhandenen Version
- Ortsangaben: Abgleich zwischen echten Geräten, Vorleseprogramm, Firefox, Safari
- Listen und Familienblatt: Ausdruck mit bekannten Einstellungen, Pixel 7a
- Lebenslauf und Statistik: Vorleseprogramm, Desktop-App, Pixel 7a
- Ortsverzeichnis: Desktop-App, Pixel 7a (auch die Vorschläge im Ortsfeld), Vorleseprogramm, Abgleich zwischen echten Geräten, Firefox, Safari
- Bessere Filter: Desktop-App, Pixel 7a, Vorleseprogramm, zwei Fenster gleichzeitig, Firefox, Safari
- Fächerdiagramm: Ausdruck auf A4 mit fünf Generationen, Vorleseprogramm, Zoom mit zwei Fingern auf dem Pixel 7a, Firefox, Safari
- Drucken: Firefox, Safari, macOS; unter Linux der Druckdialog und das Aussehen
- Einstellungen als Übersicht: auf dem echten Server mit einem Konto und mit einem Vorleseprogramm; Desktop-App und Pixel 7a sind geprüft
- Personenabgleich in der App: Pakete für macOS und Linux, echte Daten
- Verwaltungsseiten des Personenabgleichs: vollständige Anmeldung über Pocket ID mit einem echten Konto
- KI-Zugang des Servers: Claude Code mit der fertigen Fassung, Verbinden in der Handy-App mit und ohne Heimnetz
- KI-Zugang mit einem lokalen Modell; ein echtes KI-Programm hat der Auftraggeber mit 2.1.0-beta.3 erprobt
- Abgleich mit dem Server: mit einer echten Freigabe, unter macOS nach einem Neustart der App, unter Linux gegen das NAS
- Rolle Ansehen mit echter Anmeldung über Pocket ID
- Docker: Installation mit Anmeldung hinter Rathole, Bedienung auf einem echten Handy

Der Auftraggeber hat am 23.12.2026 mitgeteilt, dass alles getestet ist, und die Version abgenommen. Einzelergebnisse zu den folgenden Punkten liegen nicht vor.

| Prüfung | Wer |
|---|---|
| `.deb` im Ubuntu-Desktop aktualisieren und entfernen | mit [2.1.0-beta.3](#testpakete-210-beta3) bestanden |
| Mac-App aus einer heruntergeladenen DMG-Datei nach „Programme“ installieren und über den Finder starten (Warnung von macOS) | Auftraggeber |
| Bedienung auf einem Linux-Rechner mit echter Grafikkarte; in einer virtuellen Maschine geprüft ([Ubuntu-Desktop](#ubuntu-desktop)) | Auftraggeber |
| Exportierte Datei in einem anderen Stammbaumprogramm öffnen | Auftraggeber |
| Aufgaben mit mindestens fünf technisch wenig versierten Personen (Requirement.md, Abschnitt 11) | Auftraggeber |
| Bedienung mit einem Vorleseprogramm | offen |
| Setup der Version 1.0.0 unter Windows ausführen und mit 2.0.0 aktualisieren | Auftraggeber |

## Medien an Belegen und Ereignissen

Stand 01.01.2027, seit 2.12.0 enthalten. Grundlage: [Plan-Medienbelege.md](Plan-Medienbelege.md). Entwickelt und geprüft unter Windows mit erfundenen Daten.

**Automatische Tests:** 1892 bestanden, einer entfällt; Fassung für die Android-App 909 bestanden, vier entfallen. Beide Typprüfungen sowie der Bau von Desktop und Server gelingen.

**Im Browser** gegen einen lokalen Wegwerf-Server mit selbst erzeugten Bildern. Personenseite, Quellen und Rechteck bei 375, 900 und 1280 Pixeln, **Ansehen** bei 375 und in der Breite des Fensters:

| Geprüft | Ergebnis |
|---|---|
| Kleine Bilder an Beleg, Quelle, Taufe und Heirat; PDF als Knopf mit Titel | bestanden |
| Markieren mit der Maus und mit der Tastatur | gespeichert, Fokus zurück auf **Person markieren** |
| Rechteck mit simuliertem Finger (künstliche Zeigerereignisse) | gezogen und gespeichert |
| **Abbrechen** beim Markieren | Fokus auf **Person markieren**, die große Ansicht bleibt |
| **Person vom Bild entfernen** | Rechteck und Name weg; die Rückfrage war im Skript bestätigt |
| Schließen mit Escape | Fokus zurück auf dem kleinen Bild |
| Rechteck auf einem Hochformat bei 375, 900 und 1280 Pixeln | dieselben Anteile, kein seitliches Rollen |
| Vorhandenes Bild an die Taufe hängen, am Beleg entfernen | Zuordnung an der Taufe und bei der Person bleibt |
| **Markierung entfernen** | Rechteck weg; die Rückfrage war dafür im Skript bestätigt |
| **Ansehen** | Namen und Bilder, keine Knöpfe; das Bild der privaten Person und das nur an der Quelle fehlen |
| Neues Medium an einer Quelle anlegen (Datei im Medienordner) | steht an der Quelle, Fokus zurück auf **Medium hinzufügen**; **Ansehen** sieht es nicht |
| Darauf eine Person markieren | Hinweis auf **Ansehen** steht vor dem Speichern; danach sieht **Ansehen** das Bild |

Private Personen über Quelle und Ereignis prüft ein automatischer Test gegen den Server.

**Export, Sicherung, unterwegs** (automatische Tests): ein Bild, das nur an Quelle oder Beleg hängt, steht in der Liste für Handy und Bildersicherung und in beiden GEDCOM-Fassungen.

**Nicht geprüft:** ein echter Finger, Vorleseprogramm, Firefox, Safari, Android-App, Abgleich zwischen echten Geräten. Die Desktop-App steht darunter.

**In der Desktop-App** unter Windows mit dem Stand `e4fdfe9`: das gebaute Programm in Electron 45.8.2 mit eigenem Wegwerf-Ordner, nicht als fertiges Paket, mit erfundenen Personen und selbst erzeugten Bildern. Dateidialoge bekamen feste Antworten, gesteuert wurde über die Fernsteuerung.

| Geprüft | Ergebnis |
|---|---|
| Neues Medium an Taufe, Beleg und Quelle, Datei über **Datei auswählen** | steht an der Stelle, Fokus zurück auf **Medium hinzufügen** |
| Person auf dem Bild an der Quelle mit der Maus markieren | Rechteck und Name stehen; Hinweis auf **Ansehen** vor dem Speichern |
| Sicherung mit **Bilder und Dokumente mitsichern** | alle drei Dateien im Bilderordner, Prüfsummen gleich |
| Alle Zuordnungen lösen, Sicherung wiederherstellen | alle vier Zuordnungen samt Ausschnitt wie vorher |
| GEDCOM-Export 7.0 und 5.5.1 | alle drei Dateien an Taufe, Beleg und Quelle; der Ausschnitt wird vorher als Verlust genannt und fehlt in der Datei |

**Nicht geprüft in der Desktop-App:** das fertige Paket, die echten Dateidialoge, Markieren mit Tastatur oder Finger.

**Auf dem eigenen Server** am 01.01.2027 mit dem Stand `c19848d` eingespielt, ohne neue Version.

| Geprüft | Ergebnis |
|---|---|
| Vorher gesichert: beide Datenbanken, übrige Dateien, Bilder und das bisherige Programm | Kopien stimmen mit den Prüfsummen überein |
| Bestand und Konten vorher und nachher | alle Tabellen gleich, Schema 12, Datenbankprüfung ohne Befund |
| Bilder vorher und nachher | gleich |
| Start nach dem Einspielen | gesund, keine Fehler im Protokoll |
| Ausgelieferte Oberfläche, ohne Anmeldung gelesen | enthält **Medium hinzufügen**, **Person markieren** und **vom Bild entfernen** |

**Nach der Anmeldung** hat der Auftraggeber am 01.01.2027 angesehen: **Medium hinzufügen** erscheint bei Quellen und Ereignissen. Nicht geprüft auf dem Server: ein Bild dort zuordnen und eine Person markieren.

## Bilder im Browser hochladen

Stand 01.01.2027, seit 2.13.0 enthalten. Aufgaben 1 bis 3 aus [Plan-Bilder-Hochladen.md](Plan-Bilder-Hochladen.md). Geprüft vor dem Zusammenführen, nur mit erfundenen Daten und Wegwerf-Ordnern.

Nach dem Zusammenführen auf `main`: 1939 Tests bestanden, einer entfällt, auch die mit dem lokalen Testbestand; Fassung für das Handy 940, vier entfallen. Beide Typprüfungen und die Builds gelingen.

| Prüfung | Ergebnis |
|---|---|
| Tests, beide Typprüfungen, Builds für Desktop (samt Fassung für das Handy) und Server | 1914 bestanden, einer entfällt; Fassung für das Handy 916, vier entfallen. Die Tests mit dem lokalen Testbestand fehlen im Arbeitsordner des Branches und liefen nicht. |
| Bild mit erfundenem Standort an Ereignis, Beleg, Person und Quelle, Chromium | gespeichert; die Dateien auf dem Server enthalten nur JFIF-Kopf und Farbprofil, kein Exif |
| Hochkant gedrehtes Foto | richtig herum |
| 8000 × 6000 Bildpunkte | auf 4500 × 6000 verkleinert gespeichert |
| Datei, die kein Bild ist | Meldung, Formular bleibt offen, nichts gespeichert |
| Breiten 1280, 900 und 375 | nichts läuft über den Rand |
| Rolle **Ansehen** | keine Knöpfe; die Anfrage selbst wird abgelehnt |
| Tägliche Sicherung nach einem Neustart | enthält alle hochgeladenen Bilder |
| Demo | lehnt ab (automatischer Test) |

**Grenzen:**

- Die Dateiauswahl wurde in der Seite nachgestellt; der Dialog des Betriebssystems ist nicht geprüft.
- Die Bilder waren einfarbig und höchstens etwa 200 KB groß. Eine Anfrage mit mehreren Megabyte und das stärkere Packen liefen in keinem Browser.
- Firefox und Safari sind ungeprüft, also auch das iPhone: welche Abschnitte ihr JPEG enthält, ob die Drehung stimmt und ob es die Zeichenfläche dort gibt.
- Vom Handy kam nur ein nachgebautes Foto (automatischer Test), keines aus der App.
- Bei einer Datei, die kein Bild ist, steht bis zum **Speichern** ein leeres Vorschaubild.

### Bilder vom Server in der Desktop-App

Stand 01.01.2027, Aufgaben 4 und 5, vor dem Zusammenführen. Gebaute App des Branches unter Windows mit eigenem Datenordner gegen einen Wegwerf-Server auf demselben Rechner, erfundene Daten und einfarbige Testbilder.

| Prüfung | Ergebnis |
|---|---|
| Tests, beide Typprüfungen, Builds | 1927 bestanden, einer entfällt; Fassung für das Handy 928, vier entfallen. Die Tests mit dem lokalen Testbestand liefen nicht. |
| Nach dem Beitreten: Bilder, die nur auf dem Server liegen, unter **Medien** | angezeigt und im Ordner `Bilder vom Server` behalten |
| App neu gestartet, Server erreichbar: ein noch nie angesehenes Bild | wird geholt, ohne erneutes Kennwort |
| Server beendet, App neu gestartet | geholtes Bild erscheint weiter; ein nie angesehenes meldet **Der Server antwortet nicht.** |
| Auf dem Server gelöschtes Medium, danach Abgleich und Neustart | Kopie entfernt |
| Medium, dessen Datei nirgends liegt | Meldung des Servers |
| **Bilder und Dokumente mitsichern** | Bilder vom Server kommen nicht mit und werden als nicht gefunden genannt |
| GEDCOM-Export mit solchen Bildern | läuft durch; die Datei selbst wurde nicht untersucht |
| Handy-Fassung nach dem Verschieben des Zwischenspeichers | Tests und Bau bestehen, ohne Desktop-Teile; auf keinem Gerät geprüft |

Fremde Dateien im Ordner `Bilder vom Server` bleiben liegen (automatischer Test).

### Android-App aus dem Branch auf dem Pixel 7a

01.01.2027, Testausgabe aus dem Branch `bilder-hochladen` neben der installierten App, Wegwerf-Server auf dem PC über das USB-Kabel, erfundene Daten außer dem einen Kamerafoto. Der bisherige Bestand der Testausgabe wurde vorher auf den PC gesichert und beim Verbinden ersetzt. Die installierte App blieb unverändert.

| Prüfung | Ergebnis |
|---|---|
| Im Browser hochgeladene Bilder unter **Medien** | angezeigt |
| **Fehlende Bilder herunterladen**, dann App neu gestartet ohne Verbindung zum Server | alle 8 Bilder erscheinen |
| **Foto aufnehmen** und **Speichern** | auf dem Server angekommen: 3472 × 4624 Bildpunkte, 4,3 MB, ohne Exif |
| **Aus der Galerie**, erfundenes Bild mit erfundenem Standort und Drehung | auf dem Server angekommen, richtig gedreht, ohne Exif |

Damit nimmt der neue Server Fotos der App an. Erlaubnis zur Kamera, Auslösen und Bestätigen hat der Auftraggeber selbst getippt. Das Hochladen im Browser geschah ohne den Dateidialog. Nicht geprüft: Fotos, die ohne Verbindung warten, die signierte Ausgabe, **Bilder vom Handy entfernen** und das Verkleinern großer Bilder vom Server (alle waren unter 300 KB).

**Server des Auftraggebers mit dem Hochladen von Bildern,** 01.01.2027, 19:34 Uhr, Stand `dbd66cf`, weiter Version 2.12.0: Vorher gesichert (Datenbanken, übrige Dateien, Bilder, bisheriges Image). Danach sind alle Tabellen beider Datenbanken gleich wie vorher, sie sind unbeschädigt und die Datenbank steht weiter auf Schema 12. Die 31 Bilder und die neuen Fotos sind gleich, der Container ist gesund und meldet keine Fehler. Die ausgelieferte Oberfläche enthält **Bild auswählen**, ohne Anmeldung gelesen. Angemeldet und hochgeladen wurde dort nicht; offen ist das Hochladen in Safari auf einem iPhone.

**Safari auf einem iPhone, vom Auftraggeber geprüft am 01.01.2027 um 19:41 Uhr:** Der Server lehnte das Bild ab („der Abschnitt APP1“), gespeichert wurde nichts. Safari schreibt beim Neuzeichnen offenbar selbst einen APP1-Abschnitt, vermutlich Exif. Behoben: Die App entfernt nach dem Neuzeichnen alles, was nicht zum Bild gehört. Nachgestellt in Chromium mit einem so ergänzten Bild: angenommen, ohne Exif. **Noch offen:** der Stand auf dem Server und die Wiederholung auf dem iPhone.

**Server des Auftraggebers mit der Behebung für Safari,** 01.01.2027, 19:56 Uhr, Stand `75a4d8e`: Vorher gesichert. Der gescheiterte Versuch hatte nichts hinterlassen (weiter 32 Medieneinträge und nur das eine Foto aus der Android-App). Danach sind alle Tabellen beider Datenbanken, die 31 Bilder und das Foto gleich wie vorher, der Container ist gesund und meldet keine Fehler. Die neue Oberfläche wird ausgeliefert, ohne Anmeldung gelesen. **Noch offen:** die Wiederholung auf dem iPhone.

**Safari auf dem iPhone, Wiederholung am 01.01.2027 um 20:20 Uhr:** Der Auftraggeber hat ein Bild hochgeladen und wieder gelöscht. Auf dem Server nur lesend geprüft: Die neueste Datei im Ordner der Fotos gehört zu diesem Eintrag (angelegt 20:20:02, gelöscht 20:20:15). Sie ist im Hochformat (3024 × 4032) und enthält weder Exif noch XMP noch eine Angabe zum Gerät. Damit funktioniert das Hochladen in Safari. Den Bildinhalt habe ich nicht angesehen. Die Datei bleibt nach Entscheidung des Auftraggebers mit Absicht auf dem Server.

## Porträts im Stammbaum

Stand 01.01.2027. Auf dem Branch `portraets` gebaut und geprüft, seit demselben Tag in `main`. Nach dem Zusammenführen dort: 1973 Tests bestanden, einer übersprungen, mit dem lokalen Testbestand; Handy-Fassung 940, vier übersprungen; beide Typprüfungen und die Builds der App und des Servers ohne Fehler.

Gebaute Server-Fassung unter Windows mit eigenem Datenordner und erfundenem Anmeldedienst, erfundene Personen und gezeichnete Testbilder.

| Prüfung | Ergebnis |
|---|---|
| Porträt wählen bei rund 1040 Pixeln mit dem Zeiger (Querformat) und bei 375 Pixeln mit der Tastatur (Hochformat) | Vorschau und gespeicherter Ausschnitt stimmen überein |
| Baum bei 375, 900 und 1280 Pixeln | Karten mit Porträt 206 Punkte breit, alle gleich; der Schalter saß schmal ohne Rand und wurde berichtigt |
| **Porträts** aus | Karten 150 Punkte, keine Bilder |
| Druckvorschau, private Person mit **Weglassen** und **Ersetzen** | weder ihr Porträt noch das aus dem Gruppenbild, auf dem sie ist |
| Druckvorschau mit allen Angaben | alle Porträts |
| **Porträt entfernen**, **Zuordnung entfernen**, **Person vom Bild entfernen** | mit Rückfrage, das Porträt ist danach weg |
| Rolle **Ansehen** | keine Knöpfe, private Person fehlt, kein Porträt aus dem Gruppenbild |
| 500 Personen, davon 497 mit Porträt | Schalter reagiert in rund 0,1 s, Druckvorschau mit 117 Blättern nach rund 0,4 s |
| Fokus nach **Abbrechen** und **Speichern** | zurück auf **Als Porträt verwenden** |
| Druckseite bei 375, 900 und 1280 Pixeln; Karte auf einer Blattgrenze in der Vorschau | nichts ragt hinaus; die Karte steht anteilig auf dem einen und ganz auf dem nächsten Blatt |
| Porträt aus einem Gruppenbild mit privater Person | die Druckseite nennt das fehlende Porträt |
| JPEG mit Exif-Drehung (Chromium) | Anzeige und Ausschnitt rechnen mit denselben gedrehten Maßen |
| Abgleich eines Porträts zwischen zwei Ständen | durch automatische Tests abgedeckt |
| Bildersicherung | ihr Code ist nicht geändert |

### Desktop-App unter Windows

Stand 01.01.2027, gebaute Desktop-Fassung des Branches (`npm run build`, kein Installationspaket) mit Wegwerf-Ordner, 31 erfundenen Personen und vier gezeichneten Bildern. Ein Prüfskript hat das Fenster bedient; die Dateidialoge und die Rückfragen hat es selbst beantwortet.

| Prüfung | Ergebnis |
|---|---|
| Porträt wählen (Querformat, Hochformat, Gruppenbild, Foto mit Exif-Drehung), Quadrat mit der Maus aufgezogen | gespeichert, Ausschnitt trifft die gezeichnete Figur, beim gedrehten Foto so gedreht wie in der Anzeige; Fokus zurück auf **Als Porträt verwenden** |
| Porträt ersetzen | ein Porträt je Person, das neue |
| **Porträt entfernen** und **Zuordnung entfernen** | Rückfrage gestellt, bei der Zuordnung mit dem Hinweis auf das Porträt; das Porträt ist weg |
| Baum mit 29 Porträts, Schalter an und aus | Karten 206 und 150 Punkte, 29 und keine Bilder; der Schalter ist nach einem Seitenwechsel noch aus |
| **Als PDF speichern**, private Person **Weglassen** und **Ersetzen** | je 6 Blätter; ohne ihr Porträt und ohne das aus dem Gruppenbild, auf dem sie ist; die Druckseite nennt ein fehlendes Porträt |
| **Als PDF speichern** mit allen Angaben | 6 Blätter mit allen Porträts |
| PDF mit **Porträts** aus | 5 Blätter, keine Bilder |
| Karten auf einer Blattgrenze im PDF | Bild und Name verteilen sich auf zwei Blätter und passen aneinander |
| Sicherung mit **Bilder und Dokumente mitsichern**, Wiederherstellen in einem zweiten, leeren Datenordner ohne die Ursprungsbilder | 31 Personen und 4 Bilder zurück, die Bilder Byte für Byte gleich im Ordner **Wiederhergestellte Bilder**, alle 29 Porträts Zeichen für Zeichen gleich |

Beobachtet und danach behoben: Im Fenster in seiner Startgröße ragten **Abbrechen** und **Speichern** des Porträtdialogs unten halb heraus. Das Bild ist jetzt niedriger und die Vorschau steht neben den Knöpfen. Nachgemessen mit Hoch-, Quer- und Gruppenbild im Desktop-Fenster (1184 × 735) und im Browser (375 × 667, 375 × 812, 900 × 700, 1280 × 720): beide Knöpfe ohne Scrollen ganz zu sehen, Rahmen so groß wie das Bild, Ausschnitt quadratisch. Bei 375 Pixeln stehen die Knöpfe untereinander. In sehr niedrigen Fenstern, etwa einem Handy im Querformat, wird weiter gescrollt; das ist nicht gemessen.

Nicht geprüft: Safari (auch die Exif-Drehung), Schieben und Zoomen bei 500 Personen auf Flüssigkeit, die Android-App auf dem Pixel (auch das Aufziehen mit dem Finger), ein Ausdruck auf Papier, die Windows-eigenen Datei- und Druckdialoge, das Installationspaket, der Server des Betreibers und echte Geräte.

### Echter Server

Stand 01.01.2027 abends, `main` (`5759bad`), ohne Version.

| Prüfung | Ergebnis |
|---|---|
| Sicherung vor dem Einspielen | Datenbanken, übrige Dateien, Bilder und Image |
| Bestand vorher und nachher | alle Tabellen beider Datenbanken gleich (233 Personen, 365 Beziehungen, 33 Medien, noch kein Porträt), Schema 12, Integrität in Ordnung, Bilder gleich |
| Container | gesund, keine Fehlermeldung im Protokoll |
| Auslieferung | nur lesend: die ausgelieferten Dateien im Container enthalten **Als Porträt verwenden** und den Porträtdialog |

Der Auftraggeber hat danach am 01.01.2027 auf diesem Server mit angemeldetem Konto ein Porträt gewählt, im Stammbaum gesehen und wieder entfernt; das hat geklappt.

## Kontenliste auf dem Server

Stand 01.01.2027. Auf dem Branch `kontenliste` gebaut und geprüft, seit demselben Tag in `main`, noch in keiner Version. Nach dem Zusammenführen dort: 1987 Tests bestanden, einer entfällt, auch die mit dem lokalen Testbestand; Handy-Fassung 952, vier entfallen; beide Typprüfungen und die Builds für Desktop und Server gelingen. Grundlage: [Plan-Kontenliste.md](Plan-Kontenliste.md). Nur erfundene Konten und Wegwerf-Ordner.

**Automatische Tests auf dem Branch:** 1975 bestanden, einer entfällt; Fassung für das Handy 940, vier entfallen. Die Tests mit dem lokalen Testbestand fehlen im Arbeitsordner des Branches und liefen nicht. Beide Typprüfungen und die Builds für Desktop und Server gelingen.

**Im Browser** gegen die gebaute Server-Fassung mit erfundenem Anmeldedienst; Rückfragen hat ein Skript beantwortet.

| Prüfung | Ergebnis |
|---|---|
| Liste bei 375, 900 und 1280 Pixeln, auch mit langem Namen | nichts läuft über den Rand |
| Übersicht der Einstellungen | **Konten: 4** |
| **Überall abmelden**, erste Rückfrage abgebrochen | nichts geändert |
| Konto vom Anmeldedienst und eigenes Konto abgemeldet | die anderen Anmeldungen werden abgelehnt (401), der benutzte Browser bleibt angemeldet |
| Eingeladenes Konto abgemeldet | Rückfrage und Meldung wie vorgesehen; dass die Anmeldung danach nicht mehr gilt, prüft der automatische Test |
| Eigenes Konto mit Gerät, zweite Rückfrage abgebrochen, dann bestätigt | zuerst bleibt das Gerät, dann ist es getrennt; der Lesezugang bleibt gezählt |
| **Entfernen** und **Neue Einladung** | wie bisher |
| Verweis auf **Lesezugang mit Passwort** | öffnet den Bereich |
| Konsole | keine Fehler |

Durch automatische Tests abgedeckt: alle Rollen, zweite Adresse und Demo gegen beide Anfragen; eine vor dem Abmelden erteilte KI-Bestätigung ergibt keine Verbindung mehr.

**Nicht geprüft:** echte Anmeldung über Pocket ID, der Server des Auftraggebers, Handy, Vorleseprogramm, Firefox, Safari.

### Auf dem Server (01.01.2027)

Stand `23f389b` aus `main`, keine neue Version. Vorher gesichert, das bisherige Image behalten.

| Prüfung | Ergebnis |
|---|---|
| Start | Container gesund, keine Fehler im Protokoll |
| Stammbaum, alle 19 Tabellen | vorher und nachher gleich, Schema 12 |
| Konten, alle 11 Tabellen samt Anmeldungen und Geräten | vorher und nachher gleich |
| Bilder und Fotos | unverändert |
| Seite **Konten** | Überschrift **Alle Konten**, **Überall abmelden** und beide neuen Anfragen sind in der ausgelieferten Fassung; nur im Programm gelesen, nicht angemeldet angesehen |

Niemand wurde abgemeldet.

**Beim Prüfen gefundener Fehler:** `account:list` und `account:sign-out` fehlen in der Liste der Anfragen, die nichts am Stammbaum ändern. Nach dem Öffnen der Einstellungen hält die Oberfläche ihren Stand deshalb für unbekannt. Wer dann speichert, bevor sie nachgeladen hat, bekommt einmal die falsche Meldung „Der Stammbaum wurde inzwischen an anderer Stelle geändert“. Auf einem Wegwerf-Server nachgestellt; der zweite Versuch speichert. Behoben, siehe unten.

### Behebung auf dem Server (02.01.2027)

Stand `0ce250b` aus `main`, keine neue Version. Die beiden Anfragen stehen jetzt in der Liste; die nicht mehr vorhandene `invite:list` ist daraus entfernt. Ein Test zu diesem Ablauf scheiterte vorher und besteht jetzt.

Auf `main`: 1988 Tests bestanden, einer entfällt; Handy-Fassung 952, vier entfallen; beide Typprüfungen und die Builds für Desktop und Server gelingen.

Auf dem Server, vorher gesichert: Container gesund, keine Fehler im Protokoll; Stammbaum (19 Tabellen, Schema 12), Konten (11 Tabellen), Bilder und Fotos vorher und nachher gleich. Die geänderte Liste ist in der ausgelieferten Fassung. Der Auftraggeber hat am 02.01.2027 auf dem Server geprüft und beides als bestanden gemeldet: Speichern nach dem Öffnen der Einstellungen und **Überall abmelden**.

### Quelltext auf GitHub (02.01.2027)

Der Stand aus `main` (`af57752`) ist als Quelltext auf GitHub (`e8c1a4b`), ohne Tag, Release und neue Versionsnummer. Das neueste Release bleibt 2.14.0.

**Namenssuche davor:** keine vollen Namen aus dem Export des echten Stammbaums in den 550 Dateien, keine einzelnen Namensteile und keine Verweise auf das Heimnetz in den neuen Zeilen.

**Frische Kopie des Commits**, vor dem Pushen: 1976 Tests bestanden, einer entfällt (die Tests mit dem lokalen Testbestand fehlen dort); Handy-Fassung 940, vier entfallen; beide Typprüfungen und die Builds für Desktop und Server gelingen.

Server, Demos und Geräte wurden nicht angefasst.

## Zurückholen aus der Kopie außer Haus

02.01.2027, mit dem echten Stammbaum des Auftraggebers. Der Ordner des Servers wurde aus dem neuesten verschlüsselten Stand der Kopie außer Haus (01.01.2027) in einen Wegwerf-Ordner geholt und in einem Container ohne Netz über die normale Wiederherstellung der App eingespielt, aus der neuesten täglichen Sicherung (01.01.2027, 1:31 Uhr). Anmeldung: eine Schein-Anmeldung im Container.

| Prüfung | Ergebnis |
|---|---|
| Geholte Sicherungsdateien und Bilder | alle 40 Dateien der Sicherungen und alle 31 Bilder des Bilderordners gleich den Originalen |
| Wiederherstellen | 233 Personen, Datenbank in Ordnung, keine verletzten Verweise |
| Wiederhergestellter Bestand gegen den Inhalt der Sicherungsdatei | alle 19 Tabellen gleich |
| Bilder | 32 zurückgeholt, jedes gleich einem Original auf dem Server |
| Datenbanken, wie sie als Dateien in der Kopie liegen, auch die der Konten | Prüfung der Datenbank bestanden |

Gegenüber dem Server zum Zeitpunkt der Prüfung fehlt nur, was neuer ist als die Sicherungsdatei: ein Foto, zwei Porträts, eine Aufgabe und Abgleichdaten. Wer zurückholt, verliert also höchstens das seit der letzten täglichen Sicherung Eingetragene.

Nicht geprüft: Konten und Zugänge in eine laufende App zurückbringen (sie stehen nicht in der Sicherungsdatei), ein Wiederaufbau ohne den vorhandenen Rechner samt Kennwort von anderer Stelle.

Danach wurde alles Wegwerfbare gelöscht. Der laufende Server wurde nur gelesen.

## Landkarte, Etappe 1 (02.01.2027, Branch `landkarte`)

Geprüft mit erfundenen Daten auf einem Wegwerf-Server unter Windows, im eingebauten Browser.

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 1993 bestanden, 1 übersprungen; Mobil 940 bestanden, 4 übersprungen |
| Builds für Desktop und Server, beide Typprüfungen | bestanden; Kartendatei liegt in der Web-App im Vorrat für den Betrieb ohne Netz |
| Netzwerk beim Ansehen der Karte | keine fremde Adresse |
| Punkte, gemeinsame Marke, Auswahl mit Personen | wie geplant |
| Tasten `+`, Pfeil, `0`, Strg und Mausrad, Ziehen, **Alle Orte** | wie geplant |
| 506 Marken | Rechenzeit je Tastenschritt 8 bis 21 ms; Bildfolge beim Ziehen nicht gemessen |
| Schmale Ansicht (375 Pixel) | bedienbar; ein am rechten Rand abgeschnittener Name steht jetzt links vom Punkt |
| Rolle **Ansehen** | Ort einer privaten Person erscheint weder als Punkt noch im Text |

**In der Desktop-App** unter Windows mit dem Stand `6dc47cb`: das gebaute Programm in Electron 45.8.2 mit eigenem Wegwerf-Ordner, nicht als fertiges Paket, mit sieben erfundenen Personen, gesteuert über die Fernsteuerung.

| Prüfung | Ergebnis |
|---|---|
| Fünf Marken, gemeinsame Marke mit ungefährem Ort, unsicherer Ort als Ring | wie geplant |
| Klick auf eine Marke, Ziehen, **Alle Orte**, Strg und Mausrad, Tasten `0` und Pfeil | wie geplant |
| Netzwerk beim Öffnen der Karte | nur Dateien der App selbst, auch die Kartendatei; die Testprozesse hatten keine Verbindung nach außen (einmal abgefragt, offen war nur der Anschluss der Fernsteuerung) |
| **In OpenStreetMap öffnen** | Adresse `…/?mlat=51.3&mlon=9.4#map=12/51.3/9.4`; Edge öffnete OpenStreetMap, das App-Fenster blieb auf der Seite des Orts |

Die offenen Punkte stehen unter [Offene Prüfungen](#offene-prüfungen).

### Auf dem echten Server (02.01.2027)

Die Landkarte läuft seit dem 02.01.2027 auf dem echten Server (`main`, `eeb4f27`), ohne Version.

| Prüfung | Ergebnis |
|---|---|
| Bestand vor und nach dem Einspielen | gleich |
| Karte angemeldet angesehen | vom Auftraggeber, noch ohne Ortskoordinaten |
| Ortskoordinaten, nur lesend auf dem Server geprüft | 27 von 29 Orten eingetragen, jeder Wert wie vorgesehen; zwei Orte ohne Treffer bei OpenStreetMap |
| Übriger Bestand nach dem Eintragen | unverändert; geändert nur Ortsangaben und Abgleichsdaten |

Die Koordinaten wurden zunächst nur als Werte geprüft. Am 02.01.2027 hat der Auftraggeber die Karte mit den Punkten angesehen und bestätigt, dass sie passen.

## Pakete 2.15.0 (02.01.2027)

Testpaket für Windows aus dem Stand `dd5d2ce`, portabel, in `dist/test-2.15.0`. Nicht veröffentlicht, ohne Tag. Setup, Linux-Pakete und Android-APK wurden nicht gebaut.

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 2005 bestanden, 1 übersprungen; Mobil 952 bestanden, 4 übersprungen. Im ersten Lauf scheiterte ein Mobil-Test an einem schon belegten Netzwerkanschluss (`EADDRINUSE`); einzeln fünfmal und danach als ganze Suite bestanden |
| Builds für Desktop, Server und Abgleichdienst | bestanden |
| Entpacktes Programm, Wegwerf-Datenordner, eine erfundene Person mit Ort | startet als 2.15.0, **Orte → Karte** zeigt den Punkt, keine Adresse im Netz geladen |
| Portable Programmdatei | vom Auftraggeber ausprobiert: „es passt“ |

| Datei | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.15.0.exe` | `0b6d3799c77e8dfa609d9e34c02c5be58da490060140e8ec4ec8fa743217cf94` |

### Pakete zur Veröffentlichung

Gebaut am 02.01.2027 aus `cc6eb18` unter Windows und Ubuntu (WSL), in `dist/release-2.15.0`, geprüft nur mit erfundenen Daten und Wegwerf-Ordnern. Die Tests bestanden: 2005 unter Windows (einer entfällt), 1990 unter Linux (vier entfallen) und 952 für die Android-App (vier entfallen). Die Datenbank bleibt bei Schema 12. Nicht veröffentlicht, ohne Tag.

| Prüfung | Windows | Linux |
|---|---|---|
| **Orte → Karte**: zwei Punkte, einer als hohler Ring, Vergrößern, Klick nennt Ort und Person, Verweis zu OpenStreetMap mit den Koordinaten (nicht angeklickt), keine Adresse im Netz geladen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Koordinaten aus 2.14.0 erscheinen in 2.15.0 und stehen danach in 2.14.0 unverändert | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Bestand aus 2.14.0 öffnen, KI-Zugang, Abgleich in beide Richtungen | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Bilder vom Server unter Medien, an Person und Beleg | bestanden, entpackt und portabel | bestanden, `.deb` und AppImage |
| Fremden Code über das Programm ausführen | gesperrt, entpackt | gesperrt, `.deb` und AppImage |
| Lebenslauf, Statistik, Filter, Orte, Fächer, Aufgaben; danach 2.14.0 und wieder 2.15.0 | bestanden, entpackt | bestanden, `.deb` |

Das Windows-Setup wurde nicht ausgeführt; entpackt stimmt es Datei für Datei mit dem geprüften Programm überein. Das `.deb`-Paket wurde nicht mit `apt` installiert.

**Android:** Die Testausgabe 2.15.0 auf dem Pixel 7a (**Bonsai Test**), mit drei erfundenen Orten. Bestanden: drei Punkte, einer als hohler Ring; Antippen nennt Ort und Person; Ziehen mit einem Finger verschiebt die Karte, ohne die Seite zu bewegen; **+**, **−** und **Alle Orte**; Auseinander- und Zusammenziehen mit zwei Fingern, über die Entwicklerschnittstelle nachgestellt. Für die Prüfung ohne Netz wurde das Netz nur im Fenster der App abgeschaltet, nicht am Gerät; die Kartendaten luden aus der App, eine Adresse außerhalb wurde nicht angefragt. Die erfundenen Personen wurden danach gelöscht. Die echte App blieb unverändert auf 2.14.0. Die signierte APK wurde nur untersucht, nicht gestartet: Version 2.15.0 (21500), dasselbe Zertifikat wie 2.14.0.

**Befund:** Auf dem Handy bricht in der Liste unter der Karte der Ortsname mitten im Wort um („Ferna/u“). Danach am 02.01.2027 behoben: Die Einträge sind jetzt wie in den anderen Listen aufgebaut. Im Browser in Handybreite (375 Pixel) und mit der Testausgabe auf dem Pixel 7a steht der Name in einer Zeile; die Tests und die Builds für Desktop, Server und Abgleichdienst bestehen. Die fünf Pakete wurden danach aus `cc6eb18` neu gebaut und enthalten die Behebung; die Prüfungen in der Tabelle sind mit ihnen wiederholt. Die neue APK wurde nur untersucht.

| Paket | SHA-256 |
|---|---|
| `Ancestry Bonsai 2.15.0.exe` | `7ae3182df8f6ab9acebd38ec68349aef6491aa0397f87c2d34c2dc5f6a9798cc` |
| `Ancestry Bonsai Setup 2.15.0.exe` | `40c0b5fd716fed52366653064ae0f3fb701c98953e1fd4abf18ef92935be419a` |
| `ancestry-bonsai_2.15.0_amd64.deb` | `6ac3e63fcdecd3b1cb86c54b9c6f6969623be95e898ede8880949546426d59dc` |
| `Ancestry Bonsai-2.15.0.AppImage` | `9c468f3314fdce4efc8fef835513eb126d6d072775c787f39d637b04afc94ede` |
| `Ancestry Bonsai-2.15.0.apk` | `b1a9553398a2ca3eeca4bd7a7baebae96f6e668b96ea6d37de9bbd6de5ce6ec1` |
