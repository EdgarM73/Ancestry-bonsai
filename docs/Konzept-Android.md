# Konzept: Android-App

**Status: Konzept vom 29.12.2026, [Etappe 0](#ergebnis-von-etappe-0) ist auf einem Pixel 7a bestanden, [Etappe 1](#ergebnis-von-etappe-1) ist umgesetzt: Datenbank, Sicherung, Import und Export laufen im Browser mit demselben Code wie auf dem Desktop. [Etappe 2](#ergebnis-von-etappe-2), die App ohne Abgleich, ist auf dem Pixel 7a bestanden. [Etappe 3](#ergebnis-von-etappe-3), der Abgleich, ist am 29.12.2026 abgenommen. [Etappe 4](#ergebnis-von-etappe-4), die erste Ausgabe samt Einrichten per QR-Code, ist gebaut und auf dem Pixel 7a geprüft, auch die signierte Ausgabe samt Einrichten per QR-Code. [Etappe 5](#stand-von-etappe-5), Bilder anzeigen und Fotos aufnehmen, ist seit 2.3.0 enthalten.**

Ziel: Den Stammbaum auf dem Handy ansehen und bearbeiten, auch ohne Verbindung. Der Abgleich mit dem eigenen Server und den Computern geschieht später von selbst, ohne dass Änderungen verloren gehen.

- [Kurzfassung](#kurzfassung)
- [Entscheidungen](#entscheidungen)
- [Umfang](#umfang)
- [Bedienung](#bedienung)
- [Technischer Aufbau](#technischer-aufbau)
- [Abgleich](#abgleich)
- [Datenschutz und Sicherheit](#datenschutz-und-sicherheit)
- [Etappen](#etappen)
- [Weitergabe und Updates](#weitergabe-und-updates)
- [iPhone](#iphone)
- [Risiken](#risiken)
- [Offene Punkte](#offene-punkte)

## Kurzfassung

Die App besteht aus der vorhandenen Oberfläche in einer Android-Hülle (Capacitor) und einer vollständigen eigenen Datenbank auf dem Handy. Sie nimmt am [Geräteabgleich](Konzept-Geraeteabgleich.md) teil wie eine Desktop-App.

Datenbank, Zusammenführen, GEDCOM und Abgleich werden **nicht neu geschrieben**. Der vorhandene Programmcode läuft weiter, bekommt aber eine andere Unterlage: SQLite als WebAssembly statt `better-sqlite3` und Ersatz für die benutzten Teile von Node. So gibt es nur eine Fassung der Regeln, nach denen Änderungen zusammengeführt werden. Zwei verschiedene wären das größte Risiko für die Daten.

## Entscheidungen

| Nr. | Frage | Vorschlag | Alternative | Stand |
|---|---|---|---|---|
| 1 | Auf welchem Gerät wird geprüft und benutzt? | ein echtes Android-Handy ab Android 10 | iPhone, siehe [unten](#iphone) | entschieden am 29.12.2026: Android, geprüft auf einem Pixel 7a |
| 2 | Offline auch bearbeiten? | ja | nur ansehen | entschieden am 29.12.2026 |
| 3 | Von wo aus abgleichen? | zuerst nur im Heimnetz; bearbeiten geht überall | VPN oder Freigabe nach außen, siehe [Erreichbarkeit](#erreichbarkeit) | entschieden am 29.12.2026: zuerst nur im Heimnetz |
| 4 | Bilder? | in einer eigenen Etappe nach dem Abgleich | von Anfang an | eigene Etappe 5; Anzeigen gebaut, Aufnehmen offen |
| 5 | Weitergabe? | APK-Datei zum Herunterladen | Google Play | APK-Datei, seit Etappe 4 |
| 6 | Kennung der App? | vor der ersten Weitergabe festlegen; sie lässt sich später nicht ändern | | entschieden am 29.12.2026: `de.mw29.bonsai` |
| 7 | Einrichten per QR-Code? | ja, samt Schlüssel des Abgleichs und Einstellungen; nur für eigene Geräte | weiter nur Verbindungscode und Kennwort | entschieden am 29.12.2026 |
| 8 | Verwandte und Bekannte? | eigene [Einladungen](Konzept-Rollen.md#einladungen) für den Browser, ohne App | App mit Abgleich: Sie hätte alle privaten Personen und dürfte alles ändern | entschieden am 29.12.2026 |

## Umfang

| Bereich | In der App |
|---|---|
| Stammbaum, Personen, Beziehungen, Quellen, Belege | ja, ansehen und bearbeiten |
| Zusammenführen doppelter Personen, Gelöschtes zurückholen | ja |
| GEDCOM importieren und exportieren | ja |
| Sicherung erstellen und wiederherstellen (`.abk`) | ja, austauschbar mit Desktop und Server |
| Abgleich über den eigenen Server | ja |
| Abgleich über OneDrive oder Google Drive | nein; Android gibt der App dafür keinen gewöhnlichen Ordner |
| Angaben zu Bildern | ja |
| Bilder anzeigen, auch offline | ja, sobald App und Server den Stand von Etappe 5 haben |
| Fotos aufnehmen und zuordnen | ja, sobald App und Server diesen Stand haben |
| KI-Zugang, Personenabgleich, Wahl des Datenordners | nein |

## Bedienung

**Einrichten:** Auf dem Server unter **Geräte verbinden** einen QR-Code anlegen und in der App scannen. Sie übernimmt Stammbaum, Abgleich und Einstellungen. Ohne Kamera geht es weiter mit Verbindungscode und Kennwort.

**Im Alltag:** Die App startet sofort mit den Daten auf dem Handy. Sie gleicht ab, wenn sie geöffnet wird, kurz nach jeder Änderung und solange sie offen ist jede Minute. Ist der Server nicht erreichbar, arbeitet man weiter; die Änderungen warten in der Datenbank. Bei Widersprüchen fragt sie wie die Desktop-App nach.

Einen Abgleich im Hintergrund bei geschlossener App gibt es nicht.

**Android-Eigenheiten:** Die Zurück-Taste geht eine Seite zurück und fragt bei ungespeicherten Eingaben nach. Export und Sicherung öffnen den Dialog zum Speichern oder Teilen. Eine GEDCOM- oder Sicherungsdatei wird über den Dateidialog von Android gewählt.

## Technischer Aufbau

```
Oberfläche (React, unverändert)
   │  createApi(invoke)            wie bei Electron und Server
   ▼
Web Worker
   databaseRequests()              vorhandener Code aus src/main
   SyncService
   │              │                │
   ▼              ▼                ▼
SQLite als     Ersatz für       Brücke zu Android:
WebAssembly    Node (Krypto,    Dateien, Schlüsselspeicher,
im App-        gzip, Buffer)    HTTP, Zurück-Taste
Speicher
```

Die Naht dafür gibt es schon: Die Oberfläche spricht nur mit `createApi(invoke)`. Electron und Server sind zwei Wege dahinter, der Worker wird der dritte.

### Datenbank

Der Code in `src/main` ruft SQLite **synchron** auf: vorbereitete Befehle, Transaktionen, `pluck`, `iterate`. Die üblichen SQLite-Erweiterungen für Capacitor arbeiten asynchron. Mit ihnen müsste die ganze Datenbankschicht umgebaut oder doppelt gepflegt werden.

Deshalb: das offizielle SQLite-WebAssembly-Paket in einem Web Worker, dort sind synchrone Aufrufe möglich. Als Ablage dient `opfs-sahpool`, das laut SQLite ohne besondere HTTP-Kopfzeilen auskommt. Eine schmale Anpassung bildet die benutzten Funktionen von `better-sqlite3` nach.

| Heute | In der App |
|---|---|
| `journal_mode = WAL` | anderer Journalmodus; WAL wird nicht gebraucht, weil nur ein Prozess zugreift |
| `VACUUM INTO`, `backup()` | Datenbankinhalt als Bytes ausgeben |
| Sicherung vor einer Migration und vor dem Übernehmen fremder Änderungen | bleibt, als Datei im geschützten Bereich der App |
| Archiv mit `adm-zip` | ZIP-Bibliothek ohne Node; gleiches Format `.abk` |

**Ausweg**, falls der Versuch scheitert: eine native SQLite-Erweiterung mit asynchroner Schnittstelle. Dann wäre die Datenbankschicht umzuschreiben, und dieses Konzept ist neu zu bewerten.

### Ersatz für Node

| Benutzt | Ersatz |
|---|---|
| `randomUUID`, `randomBytes` | Zufallsfunktionen des Browsers |
| `createHash` | `@noble/hashes`; die Funktion des Browsers ist asynchron, `sync-db` rechnet synchron |
| `scrypt` mit N = 2^17 | `@noble/hashes` im Worker; braucht etwa 128 MB Arbeitsspeicher |
| AES-256-GCM | Reihenfolge beachten: Unser Format ist Kennung, Nonce, **Prüfwert**, Inhalt; andere Bibliotheken hängen den Prüfwert hinten an |
| gzip | mit derselben Obergrenze beim Entpacken wie bisher |
| Konfiguration des Abgleichs über `node:fs` | hinter eine kleine Schnittstelle, die Desktop und App verschieden füllen |

### Browser-Variante

Die frühere Variante mit IndexedDB war eine zweite Datenschicht ohne Abgleich, Export und Sicherung. Der Worker hat sie in Etappe 1 **ersetzt**; dort gespeicherte Angaben übernimmt er beim ersten Start, die alte Ablage bleibt stehen.

## Abgleich

Ablauf, Verschlüsselung und Dateiformat bleiben. Das Handy ist ein weiteres Gerät mit eigenem Zugang, den man auf dem Server einzeln widerrufen kann.

### HTTP

Die App hat eine andere Herkunft als der Server. Aus der Oberfläche heraus würde Android WebView vor jeder Anfrage um Erlaubnis fragen (CORS); der Server beantwortet das heute nicht. Die Anfragen laufen deshalb über das HTTP von Android, seit Etappe 3 mit einer eigenen kleinen Funktion der Hülle: Die von Capacitor liefert den Inhalt je nach Art der Antwort umgewandelt statt unverändert.

### Erreichbarkeit

Der Verbindungscode nennt die Hauptadresse des Servers. Diese ist zurzeit nur im Heimnetz erreichbar, und über die öffentliche Adresse für Besucher gibt es absichtlich keinen Abgleich.

| Weg | Folge |
|---|---|
| **Nur im Heimnetz (entschieden)** | Keine Änderung am Server. Unterwegs bearbeiten, zu Hause abgleichen. |
| VPN ins Heimnetz | Abgleich überall, solange das VPN läuft. Auch hier keine Freigabe. |
| Nur `/abgleich/` nach außen | Abgleich überall. Eine eigene Adresse, unter der es weder Anmeldung noch Oberfläche gibt. Die Dateien sind verschlüsselt, der Zugang je Gerät ist nötig. Braucht eine Änderung am Server und die ausdrückliche Zustimmung des Betreibers. |

### Einrichten per QR-Code

- Der QR-Code enthält eine Adresse des Servers und dahinter, nach `#`, einen Zufallswert. Diesen Teil schickt ein Browser nie mit, er steht also auch nicht in Protokollen.
- Die App tauscht ihn unter `/abgleich/einrichten` gegen einen eigenen Zugang, den Schlüssel des Abgleichs und die Einstellungen des Kontos. Übertragen wird nur über HTTPS.
- Er gilt **einmal und zehn Minuten**. Der Server merkt sich nur einen Prüfwert, und nur im Arbeitsspeicher.
- **Wer ihn in dieser Zeit fotografiert, kann damit den ganzen Stammbaum lesen und ändern.** Deshalb legt ihn nur **Verwalten** an, und die Seite warnt davor. Der neue Zugang erscheint in der Liste der Geräte und lässt sich dort widerrufen.
- Das Kamerabild wertet die App selbst aus (Bibliothek `qr`); es wird weder gespeichert noch übertragen.

### Versionen

Alle Geräte müssen denselben Stand der Datenbank verstehen. Bringt eine neue Version ein neues Schema, braucht auch das Handy eine neue APK; bis dahin meldet der Abgleich wie heute, dass eine neuere Version nötig ist. Das Update gehört dann auf alle Geräte.

## Datenschutz und Sicherheit

- Die Datenbank liegt im Bereich der App, auf den andere Apps nicht zugreifen. Sie ist wie auf dem Desktop nicht eigens verschlüsselt; Schutz bietet die Bildschirmsperre mit der Geräteverschlüsselung von Android.
- Der Schlüssel des Abgleichs wird mit dem **Android Keystore** geschützt. Ohne ihn fragt die App nach jedem Start nach dem Kennwort.
- Die automatische Sicherung von Android in die Google-Cloud wird **ausgeschaltet**. Sonst läge der Stammbaum lebender Personen unbemerkt dort.
- **Löschen der App oder ihrer Daten löscht auch den Stammbaum auf dem Handy.** Vor der ersten Nutzung ohne Abgleich weist die App darauf hin und empfiehlt eine Sicherung.
- Bei Verlust des Handys: Zugang auf dem Server widerrufen. Das verhindert weiteren Abgleich, löscht aber nichts auf dem Handy.
- Die App lädt keine fremden Inhalte; es gilt dieselbe strenge Content Security Policy.

## Etappen

Jede Etappe endet mit einer Prüfung. Bis zur Abnahme von Etappe 3 am 29.12.2026 wurde **nur mit Mittelerde** geprüft. Der echte Stammbaum kommt erst mit der Ausgabe aus Etappe 4 aufs Handy, nach einer Sicherung von Server und Desktop.

| Etappe | Inhalt | Fertig, wenn | Größe |
|---|---|---|---|
| **0 Versuch** | Kleine Wegwerf-App auf einem echten Gerät | siehe unten; bei einem Nein wird neu entschieden | klein |
| **1 Kern** | Anpassung für SQLite, Ersatz für Node, Worker; Browser-Variante umgestellt. Braucht noch kein Android. | Die Tests, die eine Datenbank öffnen, laufen mit beiden Unterlagen, soweit sie nicht reine Desktop-Funktionen prüfen; jede Ausnahme ist begründet. Desktop und Server sind unverändert. | groß |
| **2 App ohne Abgleich** | Android-Projekt, Dateien, Zurück-Taste, Sicherung, Import, Export | Anlegen, Ändern, Neustart, Sicherung vom Handy auf den Desktop und zurück ohne Verlust | mittel |
| **3 Abgleich** | Schlüsselspeicher, HTTP, Einrichten, Widersprüche | Abgleich Handy–Server–Desktop, auch nach gleichzeitigen Änderungen ohne Verbindung; Abbruch mitten in der Übertragung schadet nicht | mittel bis groß |
| **4 Erste Ausgabe** | Signatur, Symbol, Anleitung, Update über eine ältere Version | Update behält alle Daten; danach echter Stammbaum, vorher Sicherung von Server und Desktop | klein bis mittel |
| **5 Bilder** | Vorschau vom Server, auf Wunsch offline; Foto aufnehmen und zuordnen | eigener Entwurf, da der Abgleich bisher keine Bilddateien überträgt | mittel bis groß |

### Etappe 0 im Einzelnen

1. Die Datenbank übersteht Beenden durch das System, Neustart des Handys und ein Update der App. Was bei knappem Speicher geschieht, wird geprüft und festgehalten.
2. Das Kennwort lässt sich mit `scrypt` in erträglicher Zeit ableiten, ohne dass der Speicher ausgeht.
3. Eine verschlüsselte Datei lässt sich vom Test-Abgleich eines Servers mit Mittelerde lesen und schreiben.
4. Mittelerde und ein erfundener Baum mit 1.000 Personen lassen sich flüssig öffnen.

### Ergebnis von Etappe 0

Am 29.12.2026 auf einem Pixel 7a mit Android 17 und WebView 159, nur mit erfundenen Daten:

| Prüfung | Ergebnis |
|---|---|
| Schreiben zehnmal gewaltsam abgebrochen | jedes Mal fehlerfrei, keine halbe Transaktion, zuletzt 71.150 Einträge |
| Update der App, Neustart des Handys | alle Einträge erhalten |
| Speicher voll, nachgestellt über eine Speichergrenze nur für die App | Schreiben schlägt mit `SQLITE_IOERR` fehl, vorhandene Daten bleiben unversehrt |
| Abgleich über das HTTP von Android, dreimal | 1.321 Datensätze gelesen, Schreiben bytegleich; falscher Zugang, fehlende Datei, Umleitung und Zeitlimit richtig behandelt |
| `scrypt` | rund 0,4 Sekunden |
| Mittelerde und 1.000 Personen (davon 500 angezeigt) | nach etwa 1 Sekunde bereit; Wischen und Zoomen mit 60 Bildern je Sekunde, längste Pause 50 ms |

Grenzen: ein einziges, neueres Gerät. Der Abgleich lief über das USB-Kabel, nicht über WLAN und HTTPS. Die Bäume kamen von einem Demo-Server und nicht aus der Datenbank der App. Ein wirklich volles Handy wurde nicht geprüft.

Daraus folgt für die App:

- `navigator.storage.persist()` wird abgelehnt. Die Datenbank liegt zwar nicht im Cache der App, ein Schutz ist damit aber nicht zugesagt. Die tägliche Sicherung als gewöhnliche Datei ist deshalb Pflicht.
- Bei vollem Speicher braucht es eine verständliche Meldung; `SQLITE_IOERR` allein sagt den Grund nicht.
- Bei großer Schrift im System (hier 130 %) wird die zweite Namenszeile in den Karten des Baums abgeschnitten. Behoben am 29.12.2026: Karten und Abstände wachsen mit der Schrift, geprüft in Edge bis 200 %; auf dem Pixel 7a bei 130 % bestätigt.

### Ergebnis von Etappe 1

Umgesetzt am 29.12.2026, geprüft auf dem Entwicklungsrechner und nur mit erfundenen Daten. Der neue Code liegt in `src/mobile`; `src/main` ist so aufgeteilt, dass alles, was Dateien braucht, nur Desktop und Server laden.

| Prüfung | Ergebnis |
|---|---|
| Vorhandene Tests von Datenbank, Abgleich und Server mit SQLite als WebAssembly (`npm run test:mobile`) | 495 bestanden, 3 übersprungen, in 45 Dateien |
| Vergleich mit den Vorbildern: `better-sqlite3`, Node-Krypto, gzip, `adm-zip` | gleiche Ergebnisse und Fehler; Dateien in beide Richtungen lesbar |
| Abgleich eines Desktops mit einem Gerät auf WebAssembly im selben Ordner | beide Datenbanken danach Feld für Feld gleich |
| Gebaute Browser-Variante in Edge | Mittelerde importiert, Neuladen, Sicherung, Wiederherstellen einer Desktop-Sicherung, Export, Start ohne Netz; alle Seiten samt Medien und Zusammenführen geöffnet |
| Browser dreimal beim Schreiben gewaltsam beendet | jeder bestätigte Eintrag vorhanden, nach gut 1 Sekunde wieder offen |
| Angaben der früheren Browser-Variante | übernommen, samt Gelöschtem und Einstellungen |

Ausgenommen sind der Personenabgleich (nur Desktop; sein Test öffnet eine Datei zweimal gleichzeitig, was die Nachbildung für Tests nicht kann) und zwei einzelne Tests: das Sperren des Datenordners und das Kopieren einer offenen Datei mitten in einem Befehl. Die Gründe stehen in `vitest.mobile.config.mts` und an den Tests.

Noch offen für die nächsten Etappen:

- Der Worker bietet den Abgleich noch nicht an. Der Code dafür ist mit WebAssembly getestet und lässt sich ohne Node bündeln, ist aber noch nicht im Worker eines Browsers gelaufen.
- Die Content Security Policy steht als Angabe in der HTML-Seite und gilt deshalb nicht für den Worker. Das gilt auch in der Android-App. Als HTTP-Kopfzeile bräuchte sie voraussichtlich `'wasm-unsafe-eval'`.
- Die tägliche Sicherung gehört zu Etappe 2; im Browser muss man weiter selbst sichern.
- Die Umstellung einer älteren Datenbank im Browser samt Sicherung davor lässt sich erst mit dem nächsten Schema am echten Fall prüfen.
- Die App läuft nur in einem Fenster gleichzeitig; ein zweites meldet das.

### Ergebnis von Etappe 2

Gebaut und geprüft am 29.12.2026 auf einem Pixel 7a mit Android 17 und WebView 159, nur mit Mittelerde. Bau und Aufbau: [Android-App.md](Android-App.md).

| Prüfung | Ergebnis |
|---|---|
| Import über die Dateiauswahl von Android | 257 Personen übernommen |
| Sicherung und GEDCOM speichern, Auswahl abbrechen, Teilen-Menü öffnen | richtig gespeichert und gemeldet; eine gleichnamige Datei bleibt unberührt |
| Sicherung vom Handy auf den Desktop, dort ändern, zurück aufs Handy | Personen, Beziehungen, Quellen und Medien danach jeweils gleich |
| Update der App, vier harte Abbrüche mitten im Schreiben | alles Bestätigte vorhanden, App nach weniger als 1 Sekunde bereit |
| Datenbank der Test-App gelöscht | App weist auf die automatischen Sicherungen hin, Wiederherstellen klappt |
| Zurück-Taste, Rückfrage, Tastatur, Schrift 130 %, Systemleisten | in Ordnung; bei offener Tastatur weicht die untere Leiste dem Formular |

Grenzen: ein einziges, neueres Gerät. Das Handy selbst wurde diesmal nicht neu gestartet (in Etappe 0 bestanden), und beim Teilen wurde keine Datei an eine andere App übergeben. Die automatischen Sicherungen überstehen einen Verlust der Datenbank, nicht aber das Löschen der App oder ihrer Daten.

### Ergebnis von Etappe 3

**Vom Auftraggeber am 29.12.2026 abgenommen.**

Gebaut und geprüft am 29.12.2026 auf einem Pixel 7a mit Android 17, nur mit Mittelerde. Der Testserver mit dem echten Server-Code lief auf dem Entwicklungsrechner und war über das USB-Kabel erreichbar.

| Prüfung | Ergebnis |
|---|---|
| Update der App aus Etappe 2 | alle 261 Personen vorhanden |
| Einrichten, falsches Kennwort, vorhandener Bestand | fragt nach, sichert und ersetzt dann; etwa 2 Sekunden |
| Abgleich Handy–Server–Desktop in alle Richtungen | gleicher Stand |
| Dieselbe Angabe ohne Verbindung auf zwei Geräten geändert | Widerspruch vorgelegt; nach der Entscheidung überall gleich |
| Verbindung beim Senden und Empfangen abgerissen, App sechsmal hart beendet, während ein Abgleich lief | nichts verloren, danach vollständig nachgeholt |
| Neustart der App | gleicht ohne Kennwort weiter ab |
| Server schweigt | App bleibt benutzbar, nach 20 Sekunden meldet sie den Server als nicht erreichbar |
| Umleitung auf eine andere Adresse | abgelehnt, der Zugang des Geräts wird nicht weitergegeben |
| Zugang widerrufen, neuer Code | gemeldet und erneuert |
| Sicherung wiederhergestellt | Abgleich hält an und fragt, welcher Stand gilt |
| Dateien mit 10 und 31 MB | unverändert übertragen |

Am selben Tag folgte die Prüfung **über WLAN und HTTPS** mit einem eigenen Testserver im Heimnetz: Docker-Image der Version 2.2, davor ein Reverse Proxy mit gültigem Zertifikat. Die Anmeldung war erfunden, der Desktop glich über dieselbe Adresse ab.

| Prüfung | Ergebnis |
|---|---|
| Einrichten, Abgleich in alle Richtungen, Widerspruch | wie über USB; Einrichten in 2,7 Sekunden, eine Prüfung ohne Änderungen in etwa 0,2 bis 0,5 Sekunden |
| Neustart der App, Zugang widerrufen und erneuert | wie über USB |
| Dateien mit 10 und 31 MB | unverändert, höchstens 3,3 Sekunden je Richtung |
| Erlaubnis fürs Heimnetz verweigert | keine Verbindung, Bearbeiten geht weiter; nach dem Erlauben holt der Abgleich alles nach |

Ab Android 17 braucht die App für das Heimnetz eine Erlaubnis. Sie fragt beim Verbinden danach. **Ohne die Erlaubnis lehnt Android die Verbindung nicht ab, sondern lässt sie warten.** Die App nannte deshalb zuerst nur „Der Server antwortet nicht.“ Seit der Korrektur nennt sie nach 20 Sekunden den Grund; das ist auf dem Pixel geprüft.

Auf dem Handy nicht geprüft sind ein fehlender Schlüsselspeicher und ein Neustart des Handys nach dem Einrichten.

### Ergebnis von Etappe 4

Gebaut am 29.12.2026. Auf dem Entwicklungsrechner geprüft:

| Prüfung | Ergebnis |
|---|---|
| QR-Code aus der Seite zeichnen und wieder lesen, auch gedreht | bestanden, mit erzeugten Bildern statt einer Kamera |
| Einrichten, Abgleich, Neustart, widerrufener Zugang, benutzter und fremder QR-Code | bestanden, mit dem echten Server-Code |
| Signierte Ausgabe bauen | bestanden, mit einem Probeschlüssel |

Auf dem Pixel 7a mit Android 17, Testversion, Testserver mit Mittelerde über USB:

| Prüfung | Ergebnis |
|---|---|
| Kamera-Erlaubnis verweigern und danach erteilen | verständliche Meldung, danach läuft das Bild der Rückkamera; nach dem Abbrechen ist sie aus |
| QR-Code lesen und einrichten | 257 Personen und Einstellungen übernommen, mit einem eingespeisten Bild; danach las die Kamera den Code auch vom Bildschirm des PCs, vom Auftraggeber bestätigt |
| Abgleich in beide Richtungen, Neustart, benutzter Code, widerrufener Zugang per QR-Code erneuert | bestanden |
| Dieselbe Testversion noch einmal darüber installiert | alle Daten und der Abgleich bleiben |

Die signierte Ausgabe 2.2.0 läuft seit dem 29.12.2026 auf dem Pixel 7a neben der Testversion. Geprüft sind Anlegen, Ändern, Kaltstart, automatische Sicherung, die Abfrage der Kamera und die Systemdialoge zum Speichern und Teilen einer Sicherung. Am selben Tag wurde sie per QR-Code mit einem echten Server verbunden; dessen Stammbaum blieb dabei unverändert. Eine Änderung vom Handy kam nach wenigen Sekunden auf dem Server an, eine vom Server nach weniger als einer Minute auf dem Handy. Offen ist auf dem Handy ein Update auf eine höhere Version.

### Stand von Etappe 5

**Gebaut: Anzeigen und offline speichern.** Das Handy liest nur; am Bilderordner und an der Datenbank des Servers ändert sich nichts.

- **Weg:** `GET /abgleich/bilder/<Kennung des Mediums>` mit dem Zugang des Geräts. Den Dateinamen bestimmt der Server aus seinem eigenen Stammbaum, und er sucht nur im Medienordner.
- **Schutz:** Die Antwort ist mit dem Schlüssel des Abgleichs verschlüsselt und an das Medium gebunden. Der Zugang eines Geräts allein öffnet also weiterhin nichts.
- **Größe:** Der Server gibt Bilder bis 20 MB aus. Die App verkleinert Bilder ab 300 KB auf höchstens 1600 Pixel Kantenlänge.
- **Ablage:** eigener Ordner im Bereich der App. Die Bilder stehen in keiner Sicherung. Sie verschwinden, wenn ihr Medium gelöscht wird oder auf eine andere Datei zeigt.
- **Ohne Verbindung:** Nach einem Fehler fragt die Vorschau eine Minute lang nicht erneut. Bilder halten weder die Datenbank noch den Abgleich auf.
- **Reihenfolge der Updates:** beliebig. Mit einem älteren Server läuft der Abgleich weiter; statt der Bilder steht dort, dass der Server eine neuere Version braucht.

| Prüfung (Edge am PC, nachgestelltes Android, erzeugte Bilder) | Ergebnis |
| --- | --- |
| Foto mit 4000 × 3000 Pixeln und 4,6 MB | 1600 × 1200 Pixel, 619 KB, nach rund 1 Sekunde zu sehen |
| Dasselbe Foto mit Drehung in den Kameradaten | richtig herum |
| Neustart ohne Server | gespeicherte Bilder nach höchstens 60 ms geladen |

Am 29.12.2026 folgte die Prüfung auf dem Pixel 7a mit Android 17: Testversion, eigener Testserver im Heimnetz über WLAN und HTTPS, nur Mittelerde und erzeugte Bilder.

| Prüfung auf dem Pixel | Ergebnis |
| --- | --- |
| Foto mit 5,4 MB laden, auch mit Drehung in den Kameradaten | 2 Sekunden, richtig herum, gespeichert mit 400 KB |
| Foto mit 15 MB laden | 4,3 Sekunden, gespeichert mit 360 KB |
| Arbeitsspeicher der App | vorher 198 MB, gemessen höchstens 351 MB; kein Absturz |
| Kaltstart, danach Server ohne Antwort | gespeicherte Bilder nach höchstens 60 ms; Personenliste währenddessen nach 33 ms |
| Nicht gespeichertes Bild ohne Antwort des Servers | Meldung nach 20 Sekunden, beim zweiten Versuch sofort |
| Alle herunterladen, alle entfernen, Medium löschen | bestanden |
| Bei gesperrtem Handy | Android lässt die App nicht ins Netz; nach dem Entsperren geht es |

Am selben Tag wurde die signierte App über die vorhandene installiert (gleiche Versionsnummer, gleicher Schlüssel): Stammbaum und Verbindung blieben erhalten, der Abgleich lief weiter, und die Bilder kamen vom eigenen Server.

Grenzen:

- Wird eine Datei auf dem Server unter gleichem Namen ersetzt, zeigt das Handy die alte, bis die Bilder dort entfernt werden.
- Kleine Schrift in Scans kann durch das Verkleinern unleserlich werden.
- Nach dem Beenden des Abgleichs bleiben die Bilder wie der Stammbaum auf dem Handy; unter **Medien** lassen sie sich entfernen.

**Gebaut: Fotos aufnehmen.** Am 29.12.2026 entschieden: eigener Ordner auf dem Server, Standort immer entfernen, ohne Verbindung warten.

- **Bedienung:** Beim Anlegen eines Mediums, auch direkt bei einer Person, gibt es **Foto aufnehmen** und **Aus der Galerie**.
- **Bereinigen:** Die App zeichnet jedes Foto neu, bis 6000 Pixel Kantenlänge in voller Auflösung. Standort, Gerät und alle übrigen Kameradaten fallen weg. Gelingt das nicht, lehnt sie das Bild ab; das Original verlässt das Handy nie. Die Zwischendatei der Kamera löscht sie sofort.
- **Warten:** Das Foto liegt in einem eigenen Ordner der App, bis der Server es angenommen hat. Der nächste gelungene Abgleich sendet es. Lehnt der Server eines ab, ruht es zehn Minuten, und die übrigen gehen weiter. **Medien** nennt Zahl und Grund. Ist sein Medium gelöscht, bleibt es liegen und geht erst nach dem Wiederherstellen hinaus.
- **Weg:** `PUT /abgleich/fotos/<Name>` mit dem Zugang des Geräts, verschlüsselt mit dem Schlüssel des Abgleichs und an den Namen gebunden. Den Namen erzeugt die App zufällig; er steht als Datei beim Medium.
- **Server:** Er nimmt nur JPEG bis 20 MB und nur Namen dieser Form an, schreibt in `DATA_DIR/fotos` und ersetzt oder löscht dort nie etwas. `MEDIA_DIR` bleibt unberührt.

| Prüfung (Edge am PC, nachgestelltes Android, erzeugtes Foto mit GPS-Angaben und Drehung) | Ergebnis |
| --- | --- |
| 4000 × 3000 Pixel, 4,6 MB, ohne Verbindung gespeichert | nach 1,2 Sekunden, sofort zu sehen, wartet auch nach einem Neustart |
| Danach mit Verbindung | auf dem Server mit 3,5 MB, ohne Exif-Block, richtig herum |
| Unlesbare Datei | abgelehnt mit Hinweis |

Am 29.12.2026 folgte die Prüfung auf dem Pixel 7a: Testversion, eigener Testserver im Heimnetz über WLAN und HTTPS, nur Mittelerde.

| Prüfung auf dem Pixel | Ergebnis |
| --- | --- |
| Foto mit der Kamera, hochkant, bei einer Person | nach 2 Sekunden auf dem Server, 2,5 MB, richtig herum, ohne Exif-Block |
| Zwischendatei der Kamera | gelöscht |
| Foto aus der Galerie, während der Server nicht antwortet | gespeichert und sofort zu sehen; wartet auch nach einem Neustart der App |
| Server antwortet wieder | Foto ging von selbst hinaus, 3,8 MB, ohne Exif-Block |
| Erzeugtes Foto mit 16 Megapixeln und 15 MB | nach 3,7 Sekunden mit 10 MB auf dem Server |
| Arbeitsspeicher dabei | vorher 188 MB, gemessen höchstens 588 MB; kein Absturz |

Dabei fiel auf, dass „Speichern“ nach der Aufnahme außerhalb des Bildschirms lag. Seitdem steht es auch oben im Formular, und die App blättert nach der Aufnahme dorthin.

Grenzen:

- Wartende Fotos stehen in keiner Sicherung der App. Die Sicherungen der Datenbank auf dem Server enthalten Fotos ebenfalls nicht; der Ordner `DATA_DIR/fotos` ist mitzusichern.
- Die Desktop-App zeigt solche Fotos nicht, solange die Datei nicht in ihrem Medienordner liegt.
- Der Server muss zuerst aktualisiert werden. Mit einem älteren warten die Fotos mit einem Hinweis in der App.
- Wird ein Medium gelöscht, bleibt sein Foto auf dem Server liegen. War es noch nicht gesendet, belegt es weiter Platz in der App, ohne dort gezählt zu werden.

### Vorab geprüft

Am 29.12.2026 ohne Handy, in Node auf dem Entwicklungsrechner:

- `scrypt` und SHA-256 aus `@noble/hashes` liefern dieselben Bytes wie Node; `scrypt` brauchte dort 0,7 Sekunden.
- Ein vom vorhandenen Code verschlüsseltes Paket mit Mittelerde (1.321 Datensätze) ließ sich ohne die Kryptofunktionen von Node lesen. Schreiben und Zurücklesen über den Dateidienst des Servers ergab dieselben Bytes.
- SQLite als WebAssembly mit `opfs-sahpool` lief im Browser am PC (Chromium 156). Nach vier Abbrüchen mitten im Schreiben war die Datenbank jedes Mal fehlerfrei und ohne halbe Transaktion.
- **Beim sofortigen Neuöffnen nach einem Abbruch hält der alte Prozess die Dateien noch fest, im Browser am PC bis etwa 2 Sekunden.** Die App versucht das Öffnen deshalb mehrmals. Auf dem Handy klappte es nach jedem Abbruch sofort, nach dem Update beim zweiten Mal.
- Das HTTP von Capacitor kann laut Quelltext Binärdaten, Zeitlimit und das Ablehnen von Umleitungen.

### Verträglichkeit des Abgleichs

Feste Prüfdateien liegen in `test/abgleich`: vom Desktop geschrieben und von der App gelesen, und umgekehrt. Geprüft werden auch ein falsches Kennwort sowie veränderte, unvollständige und vertauschte Dateien. Diese Tests laufen bei jeder Änderung mit.

## Weitergabe und Updates

- **APK-Datei:** kostenlos, zum Beispiel neben den übrigen Paketen bei GitHub. Updates installiert man von Hand.
- **Signaturschlüssel:** Geht er verloren, sind keine Updates der installierten App mehr möglich. Er gehört mit Kennwort in Vaultwarden, nie ins Repository.
- **Registrierung bei Google:** Laut [Google](https://developer.android.com/developer-verification) müssen sich Entwickler auch außerhalb des Play Store registrieren. Das gilt seit dem 30.09.2026 in Brasilien, Indonesien, Singapur und Thailand und soll 2027 weltweit kommen; ein Datum für Deutschland steht dort nicht. Für kleine Kreise gibt es ein kostenloses Konto ohne Ausweis mit begrenzter Zahl an Geräten. Ohne Registrierung bleibt das Installieren über USB (`adb`) oder nach einer einmaligen, umständlicheren Freigabe auf dem Handy möglich.
- **Google Play:** möglich, aber für den Familienkreis nicht nötig.

JDK, Android SDK und Gradle liegen auf dem Entwicklungsrechner zurzeit nur im Ordner des Versuchs. Capacitor 9 unterstützt Android ab API 26 (Android 8) und baut mit API 37, Java 21 und Gradle 9.8.2; Android Studio selbst ist dafür nicht nötig. Vorgeschlagen wird Android 10 als Untergrenze, dazu WebView ab Version 109 für den Dateizugriff der Datenbank; ist sie älter, sagt die App das beim Start.

## iPhone

Der Kern aus Etappe 1 enthält nichts, was nur auf Android geht. Damit sind später zwei Wege möglich:

| Weg | Vorteil | Nachteil |
|---|---|---|
| **Offline-Webseite vom eigenen Server**, zum Home-Bildschirm hinzugefügt | kein App Store, keine Kosten, kein Mac nötig; gleiche Herkunft wie der Server, also kein CORS | Safari kann Daten von Webseiten eher löschen als die einer App; schwächerer Schutz des Schlüssels. Beides wäre in einem eigenen Versuch zu prüfen. |
| **iOS-App mit Capacitor** | verhält sich wie die Android-App | Mac mit Xcode nötig; dauerhaft nur mit Apple-Konto für 99 US-Dollar im Jahr, sonst nach 7 Tagen neu zu installieren |

Wird die App vor allem auf einem iPhone gebraucht, sollte der Versuch in Etappe 0 dort stattfinden und die Offline-Webseite an die Stelle der Etappe 2 treten.

## Risiken

| Risiko | Umgang |
|---|---|
| Der Speicher der WebView ist weniger dauerhaft als angenommen | Etappe 0 bestanden; trotzdem tägliche Sicherung als gewöhnliche Datei im Bereich der App |
| Anpassung verhält sich in Einzelheiten anders als `better-sqlite3` | dieselben Tests gegen beide Unterlagen |
| Ein Fehler der neuen App gelangt über den Abgleich auf alle Geräte | bis zur Abnahme von Etappe 3 nur Mittelerde; Sicherung vor jedem Übernehmen gibt es schon |
| Umbau stört Desktop und Server | Etappe 1 ändert dort nur Schnittstellen, kein Verhalten; alle vorhandenen Tests laufen mit |
| Mehr Pflege: eine weitere Plattform bei jeder Version | keine eigene Oberfläche, keine eigenen Regeln, keine zweite Datenschicht |

## Offene Punkte

- Entscheidungen 4, 5 und 6.
- Noch zu prüfen: Verhalten bei wirklich vollem Handy, ein Neustart des Handys nach dem Einrichten des Abgleichs, ein fehlender Schlüsselspeicher, ein älteres Gerät.
- `Requirement.md` nennt eine Mobilanwendung nur als nicht enthalten in Release 1. Nach der Freigabe dieses Konzepts kommt eine eigene Anforderung dazu.

Quellen, abgerufen am 29.12.2026: [SQLite: Persistent Storage Options](https://sqlite.org/wasm/doc/trunk/persistence.md), [MDN: createSyncAccessHandle](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createSyncAccessHandle), [Capacitor: Umgebung](https://capacitorjs.com/docs/getting-started/environment-setup), [Umstieg auf Capacitor 9](https://capacitorjs.com/docs/updating/9-0), Berichte zur Registrierung: [Gadget Hacks](https://android.gadgethacks.com/news/google-android-sideloading-changes-go-global-in-2027/), [Android Headlines](https://www.androidheadlines.com/2026/12/google-android-developer-verification-app-sideloading-24-hour-wait.html).
