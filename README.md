# Ancestry Bonsai

Ancestry Bonsai ist eine App für übersichtliche Stammbäume. Sie läuft auf Windows, Mac und Linux, die Daten bleiben auf dem eigenen Computer. Dazu gibt es eine Android-App und auf Wunsch einen eigenen Server, auf dem mehrere am selben Stammbaum arbeiten.

**[Herunterladen](https://github.com/EdgarM73/Ancestry-bonsai/releases/latest)** · [Demo ohne Anmeldung ausprobieren](https://ancestry-demo.akkaya.info) · [Bedienungsanleitung](docs/Bedienungsanleitung.md) · [Installationsanleitung](docs/Installation.md)

Aktuell ist Version 2.15.0. **Wer eine ältere Version als 2.10.0 benutzt:** Das Update stellt die Datenbank um, ältere Versionen können den Stammbaum danach nicht mehr öffnen. Was vorher zu tun ist, steht in den [Versionshinweisen](docs/Versionshinweise-2.15.0.md#umsteigen).

## Installieren

| System | Fertiges Paket | Anleitung |
|---|---|---|
| Windows 10 oder neuer, 64 Bit | Setup oder portable Datei | [Windows](docs/Installation.md#windows) |
| Mac mit Apple-Chip, macOS 13 oder neuer | `.dmg`, nur bis [2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0) | [macOS](docs/Installation.md#macos) |
| Mac mit Intel-Prozessor | keines | [selbst bauen](docs/Installation.md#app-selbst-bauen), nicht geprüft |
| Linux, 64 Bit | `.deb` oder AppImage | [Linux](docs/Installation.md#linux) |
| Android 10 oder neuer | `.apk` | [Android](docs/Installation.md#android) |
| Eigener Server | Docker | [Docker](docs/Docker.md) |

Die Pakete für Windows, Mac und Linux tragen kein Zertifikat eines Herstellers. Windows und macOS können deshalb beim ersten Start warnen.

## Funktionen

**Personen und Beziehungen**

- Personen, Quellen, Belege und Medien anlegen, bearbeiten, löschen und wiederherstellen
- Bilder an Belegen, Quellen und Ereignissen; Personen auf Fotos markieren
- Auf dem eigenen Server Bilder im Browser hochladen; die verbundene Desktop-App zeigt sie auch
- Eltern-Kind-, Partner-, Adoptiv- und Pflegebeziehungen
- Paten, Zeugen und andere Beteiligte an jedem Ereignis, mit Rückverweis bei der beteiligten Person
- Personenliste mit Sortierung und speicherbaren Filtern, auch nach Lücken und Belegen
- Suche nach Namen, Geburtsort und Geburtsdatum, auch bei ähnlicher Schreibweise
- doppelte Personen zusammenführen, auch wieder rückgängig

**Ansehen und drucken**

- Stammbaum für alle, die nahe Familie, Ahnen oder Nachkommen, begrenzbar auf wenige Generationen, und als Fächer der Ahnen
- Personen hervorheben, zoomen und Zweige vorübergehend ausblenden
- Porträts aus Bildern ausschneiden und im Baum und im Ausdruck zeigen
- Orte auf einer Landkarte, die ohne Netz läuft
- Lebenslauf je Person und Statistik über den ganzen Stammbaum
- Verwandtschaft zweier Personen berechnen, mit allen Wegen über gemeinsame Vorfahren
- Stammbaum, Ahnenliste, Nachkommenliste und Familienblatt drucken, in der Desktop-App auch als PDF; die Android-App druckt noch nicht und zeigt die Listen zum Lesen

**Forschen**

- Archive und Signaturen zu jeder Quelle, mit einer Seite je Archiv
- Aufgaben zu offenen Fragen, bei Person und Partnerschaft und gesammelt auf einer Seite
- Ortsverzeichnis, das ähnliche Schreibweisen zeigt und auf einmal vereinheitlicht, mit übergeordnetem Ort, früheren Namen, Koordinaten und Notizen
- Ortsangaben bei allen Ereignissen als „ungefähr“ oder „unsicher“ kennzeichnen
- den ganzen Bestand auf unmögliche, unwahrscheinliche und fehlende Angaben prüfen

**Import, Export und Sicherung**

- GEDCOM 7.0, 5.5.1 und 5.5 (UTF-8) importieren, mit Prüfung vorher und Bericht danach
- GEDCOM 7.0 und 5.5.1 exportieren, ganz oder als Familienzweig, mit Hinweis auf alles, was dabei verloren geht
- Sicherungen erstellen und wiederherstellen, in der Desktop-App und täglich auf dem Server, auch mit Bildern

**Mehrere Geräte und Server**

- Abgleich zwischen eigenen Computern über einen gemeinsamen Ordner, verschlüsselt und mit Rückfrage
- [Android-App](docs/Installation.md#android), die offline bearbeitet und sich mit dem eigenen Server abgleicht
- [eigener Server mit Docker](docs/Docker.md) und Anmeldung über Pocket ID, der sich auch mit Desktop-Apps abgleicht
- Geburtstage, Todestage und Hochzeitstage vom Server für Home Assistant, Skripte und Kalender ([Einrichtung](docs/Docker.md#lesezugänge-für-programme))

**KI-Zugang (MCP), ab Werk aus**

- Desktop-App: KI-Programme auf demselben Computer schlagen Personen aus Dokumenten vor. Gespeichert wird erst nach einer Prüfung, direktes Ändern braucht eine eigene Erlaubnis.
- Server: Claude im Web, auf dem Handy und andere Programme suchen und lesen nach einer Bestätigung im Browser ([Einrichtung](docs/Docker.md#ki-zugang)).

**Bedienung**

- alle Kernaufgaben mit der Tastatur
- frei wählbarer Datenordner (nicht bei der portablen Version)
- örtliches Protokoll für die Fehlersuche, ohne Namen, Notizen und Dateipfade

### Noch offen

- Die Pakete für Windows, Mac und Linux sind noch nicht mit einem Zertifikat signiert.
- Die Variante, die ganz im Browser läuft, ist noch nicht für die Veröffentlichung geeignet. Geräteabgleich und die Anzeige von Bildern fehlen dort, und die Angaben liegen nur im Speicher des Browsers. Hochgeladen wird nichts.

Die Landkarte unter **Orte** beruht auf gemeinfreien Daten von [Natural Earth](https://www.naturalearthdata.com/) und läuft ohne Netz. `node scripts/build-map.mjs <Ordner>` erzeugt sie aus den dort genannten GeoJSON-Dateien neu.

## Versionen

| Version | Neu |
|---|---|
| [2.15.0](docs/Versionshinweise-2.15.0.md) | Landkarte der Orte, Kontenliste auf dem Server |
| [2.14.0](docs/Versionshinweise-2.14.0.md) | Porträts auf der Seite der Person, im Stammbaum und im Ausdruck |
| [2.13.0](docs/Versionshinweise-2.13.0.md) | Bilder im Browser hochladen, Bilder vom Server in der Desktop-App |
| [2.12.0](docs/Versionshinweise-2.12.0.md) | Bilder an Belegen, Quellen und Ereignissen, Personen auf Fotos markieren |
| [2.11.0](docs/Versionshinweise-2.11.0.md) | Aufgaben zu offenen Fragen |
| [2.10.0](docs/Versionshinweise-2.10.0.md) | Paten, Zeugen und andere Beteiligte, Archive mit Signaturen, Angaben zu Orten |
| [2.9.0](docs/Versionshinweise-2.9.0.md) | Listen und Familienblatt zum Drucken, Fächer der Ahnen, Lebenslauf, Statistik, speicherbare Filter, Ortsverzeichnis |
| [2.8.0](docs/Versionshinweise-2.8.0.md) | Verwandtschaft zweier Personen berechnen |
| [2.7.0](docs/Versionshinweise-2.7.0.md) | mehrere Personen in einem Schritt als privat kennzeichnen |
| [2.6.0](docs/Versionshinweise-2.6.0.md) | Bilder in der Sicherung, Suche nach ähnlich geschriebenen Namen, Prüfung des ganzen Bestands, Jahrestage für Home Assistant und Kalender |
| [2.5.0](docs/Versionshinweise-2.5.0.md) | Stammbaum drucken, auch als PDF, Hilfen beim Eintragen |
| [2.3.0](docs/Versionshinweise-2.3.0.md) | Android-App, Einladungen per QR-Code, KI-Zugang auf dem Server, Übersicht in den Einstellungen |
| [2.2.0](docs/Versionshinweise-2.2.0.md) | Rollen auf dem Server, Lesezugang mit Passwort für Verwandte ohne Konto |
| [2.1.0](docs/Versionshinweise-2.1.0.md) | eigener Server mit Docker, KI-Zugang |
| [2.0.0](docs/Versionshinweise-2.0.0.md) | Geräteabgleich, doppelte Personen zusammenführen |
| 1.0.0 | erste Version, abgenommen am 23.12.2026; bekannte Abweichungen im [Abnahmeprotokoll](docs/Abnahmeprotokoll.md) |

## Dokumentation

**Benutzen:** [Bedienungsanleitung](docs/Bedienungsanleitung.md) · [Installationsanleitung](docs/Installation.md) · [Docker](docs/Docker.md)

**Entwickeln:** [Anforderungen](Requirement.md) · [Datenmodell](docs/Datenmodell.md) · [Testdokumentation](docs/Testdokumentation.md) · [Abnahmeprotokoll](docs/Abnahmeprotokoll.md) · [Android-App bauen](docs/Android-App.md)

**Konzepte:**

- [Geräteabgleich](docs/Konzept-Geraeteabgleich.md): technischer Aufbau; zwischen Windows und Mac über OneDrive erprobt
- [Personenabgleich](docs/Konzept-Personenabgleich.md): Vergleich mit fremden Stammbäumen; [Dienste](docs/Personenabgleich-Betrieb.md) im Probebetrieb, Bedienung in der Desktop-App
- [Android-App](docs/Konzept-Android.md): offline bearbeiten und abgleichen
- [Rollen und Rechte](docs/Konzept-Rollen.md): umgesetzt, mit Kontenliste und Einladungen für Verwandte

Das Projekt basiert auf Electron, React, TypeScript und SQLite. Alles ab hier richtet sich vor allem an Entwickler und beschreibt Einzelheiten.

## Voraussetzungen

- Node.js 24 oder neuer
- npm 11 oder neuer
- Windows, Linux oder macOS

## Installation

Wie die fertige App auf Windows, macOS und Linux eingerichtet und wie sie dort gebaut wird, steht in der
[Installationsanleitung](docs/Installation.md). Für die Entwicklung genügt:

```powershell
npm ci
```

Ein C++-Compiler ist nicht nötig: `better-sqlite3` bringt fertige Bausteine mit. Deshalb sind Installationsskripte in `package.json` unter `allowScripts` gesperrt und `npmRebuild` ist ausgeschaltet.

## Entwicklung

```powershell
npm run dev
npm test
npm run build
npm start
```

`npm run dev` startet die Anwendung mit Hot Reload. `npm start` startet die gebaute Vorschau.

## Datenordner

Ein in den Einstellungen gewählter Datenordner steht in `speicherort.json` im Benutzerprofil der App, nicht in der Datenbank. Fehlt die Datei, gilt der Standardordner. Beim Umzug bleibt der bisherige Bestand als `ancestry-bonsai-verschoben-….sqlite` am alten Ort erhalten.

## GEDCOM importieren

1. Die Anwendung starten.
2. **GEDCOM-Datei importieren** auswählen.
3. Eine `.ged`- oder `.gedcom`-Datei auswählen.
4. Die Importprüfung kontrollieren:
   - GEDCOM-Version
   - Anzahl Personen
   - Anzahl Familien
   - Dateigröße
   - weitere erkannte Tags und Hinweise zum unterstützten Umfang
5. Den Import mit **Import bestätigen** übernehmen.

Der Import übernimmt alle Namen einer Person mit Art, Spitz- und Rufnamen, Geschlecht, Geburt, Tod,
Heirat und Scheidung, weitere Ereignisse und Merkmale wie Bestattung, Beruf oder Wohnort
(jeweils Datum, Ort und Beschreibung), Notizen sowie Familienbeziehungen. Paten, Zeugen und andere
Beteiligte erscheinen bei ihrem Ereignis. Namenszusätze wie „von“ zeigt die App nicht an, gibt sie beim Export aber weiter.
Mehrere Notizen einer Person werden zu einem Text zusammengefasst; Notizen zu Orten
werden nicht übernommen. Quellen erscheinen in einer eigenen Liste, ihre Belege mit Fundstelle
und Verlässlichkeit bei der jeweiligen Person oder Partnerschaft. Beides lässt
sich dort anlegen, ändern und löschen; eine umbenannte Quelle wird beim erneuten Import
wiedererkannt. Von Medien werden Titel, Notiz und Dateipfad übernommen, die Dateien selbst bleiben an ihrem
Ort. Von mehreren Archiven einer Quelle zeigt die App das erste an. Der bestätigte
Originalinhalt wird zusätzlich unverändert in SQLite gespeichert; beim Export ergänzt die App daraus,
was sie selbst nicht kennt. Sterbedaten, Heirat,
Scheidung, weitere Namen und Ereignisse, Beschreibungen, Notizen, Quellen, Medien und Rufnamen aus früheren Importen trägt die Anwendung beim ersten Start nach der
Aktualisierung aus diesen Originaldateien nach. Bitte Originaldateien zusätzlich separat
aufbewahren. Bei nicht auflösbaren Referenzen ist ein Teilimport erst nach
ausdrücklicher Bestätigung möglich; Beziehungen betroffener Familien werden
dabei ausgelassen. Bei gleichem Vor- und Nachnamen bereits vorhandener Personen
ist vor dem Import eine Entscheidung erforderlich: neu anlegen oder mit einer
vorhandenen Person verknüpfen. Vorhandene Angaben werden nicht überschrieben.
Die Dublettensuche erkennt derzeit keine ähnlichen Schreibweisen. Bereits
gespeicherte doppelte Personen lassen sich in der Desktop-App auf der Seite einer
Person **zusammenführen** und später wieder trennen.

Wird dieselbe Quelle erneut importiert, erkennt die Anwendung die Personen anhand
der gespeicherten Zuordnung wieder, auch ohne vollständigen Namen, und wählt sie
vor. Die Vorauswahl lässt sich in der Importprüfung ändern. In der Anwendung
gelöschte Personen werden bei einem erneuten Import wieder angelegt.

## GEDCOM exportieren

Über **GEDCOM exportieren** Version und Umgang mit privaten Personen wählen, danach den Speicherort. Private Personen werden standardmäßig weggelassen; alternativ erscheinen sie als „Privat“ ohne weitere Angaben oder vollständig. Exportiert werden alle Namen, Geschlecht, Geburt, Tod, Heirat, Scheidung sowie weitere Ereignisse und Merkmale mit Beschreibung, Notizen, Quellen mit Belegen sowie Partner-, Eltern-, Adoptiv- und Pflegebeziehungen. Notizen und Quellen werden unverändert ausgegeben und können Angaben über private Personen enthalten; Quellen, die nur bei geschützten Personen vorkommen, werden weggelassen. Für Medien gilt dasselbe; von ihnen stehen nur Titel, Notiz und Dateipfad in der Datei, und der Pfad kann den Benutzernamen verraten. Freie Datumsangaben wie „um 1900“ werden in das GEDCOM-Format übersetzt oder als Text mitgegeben.

Statt des ganzen Stammbaums lässt sich ein Zweig exportieren: eine Person mit ihren Vorfahren oder mit ihren Nachkommen, deren Partnern und den anderen Elternteilen der Kinder.

Angaben aus importierten Dateien, die die App nicht anzeigt, etwa Namenszusätze, weitere Archive einer Quelle oder eigene Kürzel anderer Programme, werden an die zugehörige Person, Familie, Quelle oder das Ereignis angehängt, solange es diese in der App noch gibt. Verweise werden auf die neuen Kennungen umgeschrieben; Verweise auf nicht enthaltene oder geschützte Personen entfallen samt ihrem Text. Kopfdaten und Änderungszeitpunkte des anderen Programms werden nicht übernommen. Zwischen GEDCOM 7.0 und 5.5.1 lässt sich nicht alles übersetzen. Was fehlen würde, auch der Beziehungsstatus „Beendet“ ohne Scheidung, zeigt die App vorher an und exportiert erst nach einer Bestätigung. Ohne eigene Meldung entfällt nur der Status „Aktiv“.

Die Datei enthält personenbezogene Daten unverschlüsselt. Für eine vollständige Sicherung die Funktion **Sicherung** verwenden.

## Stammbäume und Beziehungen

In der Ansicht **Stammbaum** können Gesamt-, Ahnen- und Nachkommensichten gewählt werden. Personen können per Auswahl hervorgehoben, Zweige temporär ausgeblendet und die Darstellung gezoomt werden.

Generationen stehen untereinander, Paare nebeneinander. Die Ansicht lässt sich durch Ziehen, Bildlauf oder Pfeiltasten verschieben und mit den Schaltflächen, Strg + Mausrad oder den Tasten `+` und `-` zoomen; `0` zeigt den ganzen Baum. Bei mehr als 500 Personen erscheint ein Ausschnitt rund um die ausgewählte Person.

Unter **Beziehung erfassen** lassen sich Eltern-Kind-, Partner-, Adoptiv- und Pflegebeziehungen erstellen. Duplikate und Vorfahr-/Nachfahrenkreise werden vor dem Speichern geprüft. Von der Seite einer Person aus lassen sich Eltern, Partner und Kinder hinzufügen und dabei auch neu anlegen. Über **Bearbeiten** lassen sich Heirat und Scheidung ergänzen, die Art ändern sowie Elternteil und Kind tauschen; andere Personen lassen sich nicht einsetzen. Trägt eine Partnerschaft noch Angaben wie Heirat, Belege oder Medien, müssen diese vor dem Wechsel zu einer anderen Art entfernt werden. Ein Ereignis kann auch ohne bekanntes Datum erfasst werden.

## Medien

Bilder erscheinen bei der Person oder Partnerschaft, sobald **Medien** aufgeklappt wird, und klein an dem Beleg, der Quelle oder dem Ereignis, zu dem sie gehören. Die App liest die Datei am
genannten Pfad. Ist sie dort nicht, etwa nach einem Export aus Gramps Web, sucht sie den Dateinamen im
**Medienordner**, der sich unter **Medien** auswählen lässt. Netzwerkpfade und Internetadressen aus Dateien werden aus
Sicherheitsgründen nicht geöffnet; ein Medienordner im Netzwerk ist dagegen möglich. Sicherungen enthalten die
Verweise; die Dateien legt die Desktop-App auf Wunsch in den Ordner `Ancestry Bonsai Bilder` daneben.

## Sicherung

Über **Sicherung** kann in der Desktop-App ein `.abk`-Archiv erstellt oder
wiederhergestellt werden. Das Archiv enthält die SQLite-Datenbank einschließlich
gespeicherter GEDCOM-Originale und ein Manifest mit Version, Personenanzahl
und SHA-256-Prüfsumme. Die Wiederherstellung prüft diese Angaben und die
SQLite-Integrität vor dem Austausch. Ein vollständiger Abnahmenachweis für alle
Fehlerszenarien steht noch aus.

## Einstellungen

Unter **Einstellungen** lassen sich die Startansicht des Stammbaums, die Länge der Personenliste, Vorgaben für den Export und ein Ordner für Sicherungen festlegen sowie private Personen in der App ausblenden. Die Einstellungen stehen in der Datenbank und sind deshalb in Sicherungen enthalten; die Webvariante speichert sie im Browser.

### Protokoll

Neben der Datenbank liegt im Ordner `protokoll` die Datei `ancestry-bonsai.log` mit einem JSON-Eintrag je Zeile: Zeitpunkt (UTC), Bereich, Ereignis, Kennung des Eintrags, Ergebnis und Dauer. Festgehalten werden Start, Import, Export, Sicherung und Fehler. Fehlermeldungen werden vor dem ersten Zitat oder Pfad abgeschnitten, damit keine Stammdaten hineingelangen. Ab 1 MB beginnt eine neue Datei, die vorige bleibt als `ancestry-bonsai.1.log` erhalten. Umfang, Öffnen und Leeren stehen unter **Einstellungen**. Die Webvariante führt kein Protokoll.

## Datenbankschema

Das Schema steht als nummerierte Migrationen in `src/main/schema.ts`. Änderungen immer als neuen Eintrag anhängen, vorhandene nie anpassen. Beim Start wird eine ältere Datenbank automatisch aktualisiert; vorher entsteht neben der Datenbank eine Sicherung `vor-migration-schema-….abk`, die sich über **Sicherung** wiederherstellen lässt. Schlägt eine Migration fehl, bleibt der bisherige Stand erhalten.

## Tests

```powershell
npm test
npm run test:watch
npm run test:coverage
```

Die Tests prüfen unter anderem die Erkennung beider GEDCOM-Versionen, das Auslesen von Personen und das Wiederladen aus einer SQLite-Datenbank. `npm test` führt die Tests der Datenbank ein zweites Mal mit SQLite als WebAssembly aus, wie es die Browser-Variante benutzt (`npm run test:mobile`). `npm run test:coverage` misst zusätzlich die Testabdeckung und schlägt fehl, wenn sie unter den Vorgaben aus Requirement.md, Abschnitt 11.1, liegt. Lokale GEDCOM-Dateien unter `test/import` werden, falls vorhanden, mitgeprüft, aber nicht in das Repository aufgenommen.

Zum Ausprobieren und Testen liegen drei Stammbäume mit erfundenen Figuren unter `test/beispiele`: `star-wars.ged` (GEDCOM 7.0, 45 Personen), `mittelerde.ged` (GEDCOM 5.5.1, 257 Personen) und `game-of-thrones.ged` (GEDCOM 7.0, 174 Personen). Sie gehören zum Repository und enthalten keine Daten echter Familien.

## Pakete erstellen

```powershell
npm run package:win
npm run package:linux
npm run package:mac
```

Die erzeugten Installationspakete werden in `dist/` abgelegt. macOS-Pakete lassen sich mit `npm run package:mac` nur auf einem Mac bauen. Sie sind ohne Apple-Zertifikat signiert (`"identity": "-"` in `package.json`); ohne diese Einstellung würde ein Paket ohne Zertifikat gar nicht signiert und auf Macs mit Apple-Chip nicht starten. Die einzelnen Schritte stehen in der [Installationsanleitung](docs/Installation.md).

Die portable Windows-Version speichert ihre Daten im Ordner `Ancestry Bonsai Daten` neben der Programmdatei. Programmdatei und Ordner gehören zusammen und müssen gemeinsam kopiert werden, etwa auf einen USB-Stick. Gibt es auf dem Computer schon einen Stammbaum der installierten Version, bietet sie beim ersten Start an, ihn zu kopieren. Die installierte Version nutzt weiterhin `%APPDATA%\ancestry-bonsai`.

## Datenschutz

GEDCOM-Dateien und die lokale SQLite-Datenbank enthalten personenbezogene Daten. Diese werden standardmäßig lokal gespeichert und nicht automatisch übermittelt. Nur wenn Sie den Geräteabgleich einrichten, legt die App Änderungen verschlüsselt in dem Ordner ab, den Sie dafür wählen. Der Personenabgleich überträgt erst nach Annahme von Einladungen und nur auf Knopfdruck Kennzeichen, keine Namen oder Daten; seine [Grenzen](docs/Konzept-Personenabgleich.md) sollten Sie vorher kennen. Die Datei `personenabgleich.sqlite` im Benutzerprofil (portable Version: im Datenordner) enthält dann Angaben aus dem Stammbaum im Klartext; Sicherungen nehmen sie nicht mit.

Der KI-Zugang der Desktop-App ist ab Werk aus. Eingeschaltet nimmt er nur Anfragen von diesem Computer mit gültigem Schlüssel an und liefert keine privaten Personen. Anlegen, ändern und löschen dürfen KI-Programme nur, wenn das eigens erlaubt ist; auch das ist ab Werk aus. Was das KI-Programm mit den übrigen Angaben macht, liegt außerhalb der App. In `ki-zugang.json` im Benutzerprofil (portable Version: im Datenordner) stehen Zustand, Erlaubnis zum Ändern, Port und die Prüfsumme des Schlüssels.

Das Verzeichnis `test/import` ist durch `.gitignore` von Git ausgeschlossen. Importdateien dürfen ohne gesonderte Freigabe nicht veröffentlicht oder weitergegeben werden.

## Projektstruktur

- `src/main` - Electron-Hauptprozess und SQLite-Zugriff
- `src/preload` - kontrollierte IPC-Schnittstelle zum Renderer
- `src/renderer` - React-Benutzeroberfläche
- `src/shared` - gemeinsame Typen, GEDCOM-Analyse und Tests