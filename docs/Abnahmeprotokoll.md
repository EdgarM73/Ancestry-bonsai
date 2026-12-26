# Abnahmeprotokoll Version 1

**Status: abgenommen am 23.12.2026 (EA).** Die Spalte „Vorprüfung“ enthält Ergebnisse der Entwicklung. Die Abnahme trägt der Auftraggeber ein.

| | |
|---|---|
| Programmversion | 1.0.0; die Vorprüfungen der Schritte 1 bis 9 liefen mit 0.1.0 |
| Geprüfter Stand der Vorprüfung (Commit) | `0a22fa8` (Windows, Linux), `caea1c9` (macOS); [Nachweise](Testdokumentation.md#nachweise-für-version-100) mit `7fd6a0a` und `2ebc38f` (macOS), `e4c3c4d` und `f7639e7` (Linux in Docker), `34652af` (Windows, nur Start), `f6683ff` ([endgültige Pakete](Testdokumentation.md#endgültige-pakete-für-windows-und-linux) für Windows und Linux) |
| Datum der Abnahme | |
| Abnehmende Person | |
| Referenzsystem Windows | |
| Referenzsystem macOS | |
| Referenzsystem Linux | |

## Abnahmetest

Die Schritte folgen Requirement.md, Abschnitt 15.2. Verwenden Sie eine leere Installation oder die portable Version in einem neuen Ordner. Ihr eigener Stammbaum bleibt so unberührt.

| Nr. | Schritt | Erwartet | Vorprüfung vom 23.12.2026 | Vorprüfung macOS vom 23.12.2026 | Abnahme (ja/nein) |
|---:|---|---|---|---|---|
| 1 | App ohne vorhandene Daten starten | Hinweis auf leeren Stammbaum | bestanden (Windows) | bestanden | |
| 2 | Testbestand importieren | Import ohne Fehlermeldung | bestanden | bestanden | |
| 3 | Anzahlen in der Importprüfung ansehen | 233 Personen, 79 Familien | bestanden | bestanden | |
| 4 | Fünf Personen mit der Originalquelle vergleichen: Namen, Geschlecht, Ereignisse, Orte, Eltern, Partner | Angaben stimmen | nur automatisiert | bestanden, per Skript mit der Originaldatei verglichen | |
| 5 | Person anlegen, ändern, löschen | Änderungen sichtbar, Löschen mit Rückfrage | bestanden | bestanden | |
| 6 | Elternteil, Kind und Partner anlegen, App neu starten | Beziehungen sind noch da | bestanden | bestanden | |
| 7 | Sicherung erstellen und in einer zweiten leeren Installation wiederherstellen | gleiche Anzahl Personen und Beziehungen | bestanden | bestanden | |
| 8 | GEDCOM exportieren und in einer leeren Installation importieren | gleiche Anzahl Personen und Familien | bestanden (7.0 und 5.5.1) | bestanden (7.0 und 5.5.1) | |
| 9 | Geschwindigkeit, Tastaturbedienung und Fehlermeldungen beurteilen | siehe [Testdokumentation](Testdokumentation.md) | bestanden | bestanden; der erste Start nach dem Bau dauerte 3,5 s (A-11) | |
| 10 | Exportierte Datei in einem anderen Stammbaumprogramm öffnen | Personen und Familien sind lesbar | offen | nicht geprüft | |

Die Vorprüfung unter macOS lief mit der gebauten App aus `dist/mac-arm64`, jeweils in einem neuen, leeren Datenordner. Einzelheiten stehen in der [Testdokumentation](Testdokumentation.md#vorprüfung-macos).

## Start auf den Zielsystemen

| System | Vorprüfung | Abnahme (ja/nein) |
|---|---|---|
| Windows | portable Version und Programm gestartet, Installation offen ([Pakete](Testdokumentation.md#pakete)); endgültige Pakete 1.0.0 geprüft, Setup nicht ausgeführt ([Nachweis](Testdokumentation.md#endgültige-pakete-für-windows-und-linux)) | |
| macOS | Stand `caea1c9` gebaut und gestartet, Schritte 1 bis 9 bestanden; Version 1.0.0 (`2ebc38f`) gebaut und gestartet, Schritte 1 bis 9 damit nicht wiederholt; Installation nach „Programme“ nicht geprüft ([Vorprüfung macOS](Testdokumentation.md#vorprüfung-macos)) | |
| Linux | in WSL geprüft; Version 1.0.0 zusätzlich in Docker installiert und gestartet, endgültige Pakete in WSL geprüft, echter Desktop offen ([Starttest](Testdokumentation.md#starttest-unter-linux), [Pakete](Testdokumentation.md#endgültige-pakete-für-windows-und-linux)) | |

## Bekannte Abweichungen

| ID | Abweichung | Auswirkung | Vorschlag | Entscheidung |
|---|---|---|---|---|
| A-01 | Pakete für Windows und macOS sind nicht mit einem gekauften Zertifikat signiert (M-017, OP-15) | Warnung beim ersten Start | für privaten Gebrauch annehmen | |
| A-02 | Für Datumsangaben gibt es kein eigenes Genauigkeitsfeld (S-006) | Angabe als Text, zum Beispiel „um 1900“ | annehmen | |
| A-03 | Einzeln entfernte Beziehungen lassen sich nicht zurückholen | muss neu angelegt werden | annehmen | |
| A-04 | Der Baum zeigt höchstens 500 Personen gleichzeitig (M-010) | Ausschnitt wandert mit der Auswahl | annehmen | |
| A-05 | Sicherungen sind immer vollständig, nicht inkrementell (S-004) | größere Dateien | annehmen | |
| A-06 | Ähnlich geschriebene Namen gelten beim Import nicht als mögliche Dubletten (S-007) | Dubletten möglich | annehmen | |
| A-07 | Datenmodell weicht vom Entwurf ab | siehe [Datenmodell](Datenmodell.md#abweichungen-vom-entwurf) | annehmen | |
| A-08 | **Testabdeckung gemessen, Vorgaben erfüllt** ([Nachweis](Testdokumentation.md#nachweise-für-version-100)). Der Test mit fünf Personen und die Prüfung mit einem Vorleseprogramm fehlen weiterhin | Nachweis unvollständig | nachholen oder verzichten | |
| A-09 | Die portable Windows-Version startet in rund 10 statt 3 Sekunden, weil sie sich jedes Mal entpackt | Wartezeit beim Start | annehmen; für den täglichen Gebrauch die installierbare Version nutzen | |
| A-10 | **Nachgeholt.** Die Prüfungen auf SQL-Injection, XSS und Netzwerkverkehr fanden keinen Fehler ([Nachweis](Testdokumentation.md#nachweise-für-version-100)). Der Netzwerkverkehr ist nur unter macOS gemessen | keine bekannt | annehmen | |
| A-11 | Der erste Start der Mac-App kann länger als 3 Sekunden dauern: 6,6 Sekunden mit der App aus der DMG-Datei, 3,5, 2,4, 2,2, 3,4, 3,8, 3,3 und 3,5 Sekunden nach sieben Paketbauten. Alle weiteren Starts lagen unter 1 Sekunde. Vermutlich prüft macOS die neue App beim ersten Start; nachgewiesen ist das nicht ([Messung](Testdokumentation.md#erster-start-aus-der-dmg-datei)) | einmalige Wartezeit nach Installation oder Aktualisierung | annehmen | |
| A-12 | **Für macOS, Linux und Windows behoben und geprüft** ([endgültige Pakete](Testdokumentation.md#endgültige-pakete-für-windows-und-linux), [Einstellungen](Testdokumentation.md#schutzeinstellungen-für-windows-und-linux), [Linux](Testdokumentation.md#starttest-unter-linux), [Windows](Testdokumentation.md#starttest-unter-windows)). Die App ließ Ausführung als Node-Programm, `NODE_OPTIONS` und `--inspect` zu und prüfte ihr Programmarchiv nicht. Unter Linux kennt Electron keine Prüfung des Programmarchivs. Die Fernsteuerung der Oberfläche über `--remote-debugging-port` bleibt überall möglich, weil es dafür keine Electron-Fuse gibt | andere Programme des Benutzers können die Oberfläche der App fernsteuern, wenn sie die App selbst starten; die Daten liegen ohnehin unverschlüsselt im Benutzerordner | annehmen | |
| A-13 | **Behoben nach der Vorprüfung.** Notizen, die in der Originaldatei mit nichts verknüpft sind (im Testbestand 1 `SNOTE`), gingen beim Export verloren. Jetzt nennt sie schon die Importprüfung, und der Export gibt sie weiter. Werden private Personen weggelassen oder ersetzt oder nur ein Zweig exportiert, fehlen sie weiterhin und werden gemeldet, weil sie von ausgelassenen Personen handeln könnten | die Notizen sind in der App nicht sichtbar | annehmen | |
| A-14 | **Behoben.** Bei vollem Datenträger nannte die App den Grund nur englisch und technisch. Jetzt erscheint: „Der Datenträger ist voll. Bitte geben Sie Speicherplatz frei und versuchen Sie es erneut.“ ([Nachweis](Testdokumentation.md#nachweise-für-version-100)) | keine | annehmen | |
| A-15 | **Behoben.** Fehlte die Audiobibliothek ALSA, installierte `apt` unter Ubuntu 24.04 mit dem `.deb`-Paket einen unpassenden Ersatz (`liboss4-salsa-asound2`), und die App startete nicht. Das Paket verlangt jetzt zuerst `libasound2t64` ([Nachweis](Testdokumentation.md#starttest-unter-linux)) | keine; ist der Ersatz schon installiert, einmal `sudo apt install libasound2t64` ausführen | annehmen | |

## Unterlagen

| Unterlage | Freigabe (ja/nein) |
|---|---|
| [Installationsanleitung](Installation.md) | |
| [Bedienungsanleitung](Bedienungsanleitung.md) | |
| [Datenmodell](Datenmodell.md) | |
| [Testdokumentation](Testdokumentation.md) | |

## Ergebnis

- [x] abgenommen
- [x] mit den oben entschiedenen Abweichungen abgenommen
- [ ] nicht abgenommen

Bemerkungen:

Datum und Unterschrift:
EA 23.12.26
