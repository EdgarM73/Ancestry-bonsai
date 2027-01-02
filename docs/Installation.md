# Installationsanleitung

Diese Anleitung gilt für Windows, macOS, Linux und Android. Den Betrieb mit Docker gibt es ab Version 2.1; er steht in einer [eigenen Anleitung](Docker.md).

Die fertigen Pakete stehen auf der [Download-Seite](https://github.com/EdgarM73/Ancestry-bonsai/releases/latest). Selbst gebaute Pakete haben im Dateinamen Leerzeichen, wo dort Punkte stehen, zum Beispiel `Ancestry Bonsai 2.15.0.exe`. Für den Mac gibt es von dieser Version kein fertiges Paket.

- [Windows](#windows)
- [macOS](#macos)
- [Linux](#linux)
- [Android](#android)
- [Von Version 1.0.0 umsteigen](#von-version-100-umsteigen)
- [Datenordner ändern](#datenordner-ändern)
- [Stammbaum auf einen anderen Computer übernehmen](#stammbaum-auf-einen-anderen-computer-übernehmen)
- [App selbst bauen](#app-selbst-bauen)
- [Fehler beheben](#fehler-beheben)

## Windows

Voraussetzung ist Windows 10 oder neuer mit 64 Bit. Es gibt zwei Varianten:

| Variante | Datei | Geeignet für |
|---|---|---|
| Installation | `Ancestry.Bonsai.Setup.2.15.0.exe` | den festen Einsatz auf einem Computer |
| Portabel | `Ancestry.Bonsai.2.15.0.exe` | USB-Stick oder Nutzung ohne Installation |

Die Versionsnummer im Dateinamen kann abweichen.

### Installieren

1. Die Setup-Datei doppelklicken.
2. Meldet Windows „Der Computer wurde durch Windows geschützt“, auf **Weitere Informationen** und dann auf **Trotzdem ausführen** klicken. Die Meldung erscheint, weil das Paket nicht mit einem gekauften Zertifikat signiert ist. Bestätigen Sie sie nur, wenn Sie die Datei selbst gebaut oder aus vertrauenswürdiger Quelle erhalten haben.
3. Die App wird für das angemeldete Benutzerkonto installiert und danach gestartet. Später finden Sie sie im Startmenü unter **Ancestry Bonsai**.

Die Daten liegen in `%APPDATA%\ancestry-bonsai`.

### Portabel verwenden

1. Die Datei in einen eigenen Ordner legen, in dem Sie schreiben dürfen, zum Beispiel auf einen USB-Stick.
2. Die Datei doppelklicken. Für die Windows-Meldung gilt dasselbe wie oben.
3. Gibt es auf dem Computer schon einen Stammbaum der installierten Version, bietet die App an, ihn zu kopieren.

Der Start dauert etwa zehn Sekunden, weil sich die Datei jedes Mal entpackt. Die installierte Version startet deutlich schneller.

Die Daten liegen im Ordner `Ancestry Bonsai Daten` neben der Programmdatei. Kopieren Sie beide immer zusammen und nur bei geschlossener App.

### Aktualisieren und entfernen

- **Aktualisieren:** Zuerst unter **Sicherung** eine Sicherung erstellen und die App schließen. Dann das neue Setup ausführen oder die portable Programmdatei ersetzen. Den Ordner `Ancestry Bonsai Daten` dabei nicht löschen.
- **Entfernen:** In den Windows-Einstellungen unter **Apps** die Anwendung deinstallieren. Der Stammbaum in `%APPDATA%\ancestry-bonsai` bleibt erhalten. Löschen Sie diesen Ordner nur, wenn Sie die Daten nicht mehr brauchen.

## macOS

Für Version 2.15.0 gibt es kein fertiges Paket. Das letzte ist [Version 2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0) für Macs mit Apple-Chip, vom Auftraggeber auf dem Mac gebaut; Prüfungen damit auf dem Mac sind nicht festgehalten. Sie öffnet denselben Stammbaum, zeigt aber keine Aufgaben, keine Markierungen auf Bildern und keine Bilder an Belegen, Quellen und Ereignissen an. Porträts, die Landkarte und Bilder, die nur auf dem Server liegen, zeigt sie auch nicht. Die aktuelle Version lässt sich [selbst bauen](#app-selbst-bauen).

Voraussetzung ist macOS 13 (Ventura) oder neuer. Das Paket muss zum Chip des Macs passen. Welcher Chip eingebaut ist, steht im Apple-Menü unter **Über diesen Mac**.

| Mac | Datei |
|---|---|
| Apple-Chip (M1 oder neuer) | `Ancestry.Bonsai-2.10.0-arm64.dmg`, aus dem Release 2.10.0 |
| Intel-Prozessor | kein fertiges Paket; die App lässt sich auf dem Mac [selbst bauen](#app-selbst-bauen), geprüft ist das nicht |

### Installieren

1. Die `.dmg`-Datei öffnen.
2. **Ancestry Bonsai** in den Ordner **Programme** ziehen.
3. Das Installationsabbild auswerfen und die App aus dem Ordner **Programme** starten.

Auf dem Mac, auf dem die App gebaut wurde, erscheint in der Regel keine Warnung. Auf anderen Macs kann macOS den ersten Start blockieren, weil das Paket kein Apple-Zertifikat hat. Dann:

1. Den Hinweis schließen, ohne die App in den Papierkorb zu legen.
2. **Systemeinstellungen → Datenschutz & Sicherheit** öffnen und nach unten blättern.
3. Neben dem Hinweis zu Ancestry Bonsai auf **Dennoch öffnen** klicken und bestätigen.

Geben Sie die App nur frei, wenn Sie sie selbst gebaut oder aus vertrauenswürdiger Quelle erhalten haben.

Die Daten liegen in `~/Library/Application Support/ancestry-bonsai`. Den Ordner öffnen Sie im Finder über **Gehe zu → Gehe zum Ordner**.

### Aktualisieren und entfernen

- **Aktualisieren:** Zuerst unter **Sicherung** eine Sicherung erstellen und die App beenden. Dann die neue Version in den Ordner **Programme** ziehen und **Ersetzen** wählen.
- **Entfernen:** Die App aus dem Ordner **Programme** in den Papierkorb legen. Der Stammbaum bleibt im oben genannten Ordner erhalten.

## Linux

Voraussetzung ist ein 64-Bit-System (x86_64) mit grafischer Oberfläche. Geprüft ist die App unter Ubuntu 24.04. Es gibt zwei Varianten:

| Variante | Datei | Geeignet für |
|---|---|---|
| Paket | `ancestry-bonsai_2.15.0_amd64.deb` | Ubuntu, Debian und verwandte Systeme |
| AppImage | `Ancestry.Bonsai-2.15.0.AppImage` | andere Systeme oder Nutzung ohne Installation |

### Paket installieren

Im Ordner mit der Datei ein Terminal öffnen:

```sh
sudo apt install ./ancestry-bonsai_2.15.0_amd64.deb
```

`apt` richtet fehlende Systembibliotheken mit ein. Danach steht **Ancestry Bonsai** im Anwendungsmenü.

### AppImage verwenden

Die Datei ausführbar machen und starten:

```sh
chmod +x Ancestry.Bonsai-2.15.0.AppImage
./Ancestry.Bonsai-2.15.0.AppImage
```

Ein AppImage richtet keine Systembibliotheken ein. Auf Ubuntu 24.04 und neuer startet es wegen einer Sicherheitseinstellung des Systems außerdem ohne den Prozessschutz von Chromium (`--no-sandbox`). Verwenden Sie dort das `.deb`-Paket, damit der Schutz aktiv ist.

Beide Varianten speichern die Daten in `~/.config/ancestry-bonsai`.

### Aktualisieren und entfernen

- **Aktualisieren:** Zuerst unter **Sicherung** eine Sicherung erstellen und die App schließen. Dann das neue Paket wie oben installieren oder die AppImage-Datei ersetzen.
- **Entfernen:** `sudo apt remove ancestry-bonsai` ausführen oder die AppImage-Datei löschen. Der Stammbaum in `~/.config/ancestry-bonsai` bleibt erhalten.

## Android

Die App braucht Android 10 oder neuer und ist auf einem Pixel 7a mit Android 17 geprüft. Sie arbeitet auch ohne Verbindung. Mit anderen Geräten gleicht sie sich nur über einen [eigenen Server](Docker.md) ab Version 2.3.0 ab, nicht über einen gemeinsamen Ordner.

1. Auf dem Handy `Ancestry.Bonsai-2.15.0.apk` von der Download-Seite laden und öffnen.
2. Android fragt, ob der Browser Apps installieren darf. Das für diese Quelle erlauben und **Installieren** drücken. Die Erlaubnis können Sie danach wieder entziehen.
3. Die App öffnen. Für den Abgleich unter **Menü → Einstellungen → Geräteabgleich** den QR-Code des Servers scannen ([Anleitung](Bedienungsanleitung.md#auf-mehreren-computern-arbeiten)).

Die App steht nicht im Play Store und aktualisiert sich nicht von selbst.

- **Aktualisieren:** Die neue `.apk`-Datei laden und öffnen. Der Stammbaum bleibt erhalten. Android nimmt nur Ausgaben mit derselben Unterschrift an; eine selbst gebaute App lässt sich deshalb nicht über die veröffentlichte installieren.
- **Entfernen:** Mit der App werden auch der Stammbaum auf dem Handy und die automatischen Sicherungen gelöscht. Speichern Sie vorher unter **Sicherung** eine Sicherung außerhalb der App.

Wer die Unterschrift prüfen will: Das Zertifikat hat den SHA-256-Wert `53f61d5ee1c7f6b95f39dffd6735998356a00949ac3eaf0a5f0817e5013026c8`.

## Von 2.9.0 oder älter umsteigen

Ab Version 2.10.0 stellt die App beim ersten Start die Datenbank um. Alle Angaben bleiben erhalten. **2.9.0 und ältere Versionen können den Stammbaum danach nicht mehr öffnen.** Wer von 1.0.0 kommt, liest beim [nächsten Abschnitt](#von-version-100-umsteigen) weiter.

1. Wer mehrere Geräte oder einen Server benutzt, gleicht zuerst alle ab.
2. Auf jedem Gerät unter **Sicherung** eine Sicherung erstellen und an einem anderen Ort aufbewahren.
3. Alle Geräte und den [Server](Docker.md#daten-und-updates) am selben Tag aktualisieren, wie oben für Ihr System beschrieben. Die Reihenfolge ist egal.
4. Starten und unter **Personen** prüfen, ob alle da sind.

Geräte mit einer älteren Version melden bis zu ihrem Update, dass sie aktualisiert werden müssen, und übernehmen so lange nichts. Eigene Eintragungen von dort kommen nach dem Update bei den anderen an.

Vor der Umstellung legt die App zusätzlich selbst eine Sicherung an, auf Computer und Server neben dem Stammbaum. Sie heißt `vor-migration-schema-11-….abk`, bei älteren Versionen steht dort eine kleinere Zahl.

### Zurück zu 2.9.0

Was Sie erst in der neuen Version eingetragen haben, geht dabei nicht mit. Auf dem Computer:

1. Unter **Einstellungen → Speicherorte** den Datenordner öffnen und die App schließen.
2. Die Datei `ancestry-bonsai.sqlite` in einen anderen Ordner verschieben, nicht löschen. Gibt es Dateien mit demselben Namen und der Endung `-wal` oder `-shm`, diese mit verschieben.
3. Version 2.9.0 einsetzen und starten. Der Stammbaum ist zunächst leer.
4. Unter **Sicherung** auf **Sicherung wiederherstellen** klicken und die Sicherung von vor dem Umstieg wählen.

Mit dem bisherigen Abgleich kann dieses Gerät nicht weiterarbeiten, solange dort andere Geräte mit 2.10.0 oder neuer teilnehmen.

## Von Version 1.0.0 umsteigen

Version 2.15.0 übernimmt den vorhandenen Stammbaum mit allen Angaben und Einstellungen. Beim ersten Start stellt sie, wie alle Versionen ab 2.0.0, die Datenbank auf ein neues Format um. **Version 1.0.0 kann sie danach nicht mehr öffnen.**

1. In Version 1.0.0 unter **Sicherung** eine Sicherung erstellen und die Datei an einem anderen Ort aufbewahren.
2. Die App schließen.
3. Version 2.15.0 wie oben unter „Aktualisieren und entfernen“ für Ihr System einsetzen. Die portable Datei gehört in denselben Ordner wie die alte, neben `Ancestry Bonsai Daten`.
4. Starten und unter **Personen** prüfen, ob alle da sind.

Vor der Umstellung legt die App zusätzlich selbst eine Sicherung neben den Stammbaum. Sie heißt `vor-migration-schema-9-….abk`.

Der [Geräteabgleich](Bedienungsanleitung.md#auf-mehreren-computern-arbeiten) ist nach dem Umstieg ausgeschaltet. Richten Sie ihn erst ein, wenn alle Ihre Computer Version 2.0.0 oder neuer haben.

### Zurück zu Version 1.0.0

Änderungen, die Sie erst in der neuen Version gemacht haben, gehen dabei nicht mit.

1. In der neuen Version unter **Einstellungen → Speicherorte** den Datenordner öffnen und die App schließen.
2. Die Datei `ancestry-bonsai.sqlite` in einen anderen Ordner verschieben, nicht löschen. Gibt es Dateien mit demselben Namen und der Endung `-wal` oder `-shm`, diese mit verschieben.
3. Version 1.0.0 einsetzen und starten. Der Stammbaum ist zunächst leer. Hatten Sie einen eigenen Datenordner gewählt, meldet die App vorher, dass der Stammbaum nicht gefunden wurde. Wählen Sie dann **Standardordner verwenden**.
4. Unter **Sicherung** auf **Sicherung wiederherstellen** klicken und die Sicherung von vor dem Umstieg wählen.

Sicherungen aus Version 2.0.0 und neuer lassen sich in Version 1.0.0 nicht wiederherstellen.

### Von einer Testversion umsteigen

Wer 2.0.0-beta benutzt hat, gleicht zuerst alle Geräte ab, erstellt auf jedem eine Sicherung und stellt dann alle Geräte um. Die portable Datei kommt in denselben Ordner wie die Testversion. Der Abgleich läuft ohne neues Einrichten weiter.

Haben Sie mit einer Kopie des Stammbaums geübt, bleibt diese vom echten Stammbaum getrennt. Wählen Sie für den Abgleich des echten Stammbaums einen neuen, leeren Ordner.

Auf dem Mac startet dieser Befehl im Projektordner eine selbst gebaute App mit den Übungsdaten, ohne den echten Stammbaum zu berühren:

```sh
open -n dist/mac*/"Ancestry Bonsai.app" --args --user-data-dir="$HOME/Bonsai-Test"
```

## Datenordner ändern

Die oben genannten Datenorte sind der Standard. Unter **Einstellungen → Speicherorte** zieht der Stammbaum mit **Datenordner ändern** in einen anderen Ordner um, zum Beispiel auf ein zweites Laufwerk. **Standardordner verwenden** holt ihn zurück. Bei der portablen Version liegen die Daten immer neben der Programmdatei.

- Der bisherige Stand bleibt am alten Ort als `ancestry-bonsai-verschoben-….sqlite` erhalten. Löschen Sie diese Datei, sobald im neuen Ordner alles stimmt. Brauchen Sie den alten Stand doch, kopieren Sie die Datei bei geschlossener App in einen leeren Ordner, nennen sie dort `ancestry-bonsai.sqlite` und wählen diesen Ordner mit **Datenordner ändern**.
- Der Ordner `Wiederhergestellte Bilder` kommt als Kopie mit. Auch ihn können Sie am alten Ort danach löschen.
- Liegt im gewählten Ordner schon ein Stammbaum, fragt die App, ob sie ihn öffnen soll. Sie überschreibt ihn nicht.
- Netzwerkordner und Ordner, die OneDrive, Google Drive oder ähnliche Dienste abgleichen, sind ungeeignet: Der Stammbaum kann dort beschädigt werden. Um auf mehreren Computern zu arbeiten, gibt es den [Geräteabgleich](Bedienungsanleitung.md#auf-mehreren-computern-arbeiten); er verwendet einen eigenen Ordner.
- Fehlt der Ordner beim Start, etwa weil ein Laufwerk nicht angeschlossen ist, fragt die App nach und legt keinen leeren Stammbaum an.

## Stammbaum auf einen anderen Computer übernehmen

Soll der Stammbaum auf mehreren Computern aktuell bleiben, verwenden Sie den [Geräteabgleich](Bedienungsanleitung.md#auf-mehreren-computern-arbeiten). Für einen einmaligen Umzug genügt eine Sicherung:

1. Auf dem bisherigen Computer unter **Sicherung** auf **Sicherung erstellen** klicken.
2. Die `.abk`-Datei und den Ordner `Ancestry Bonsai Bilder` daneben auf den neuen Computer kopieren, beides an denselben Ort. Den Ordner gibt es, wenn **Bilder und Dokumente mitsichern** angekreuzt war.
3. Dort unter **Sicherung** auf **Sicherung wiederherstellen** klicken und die Datei auswählen. Das ersetzt einen dort schon vorhandenen Stammbaum vollständig.
4. Unter **Medien** nachsehen, ob die Bilder erscheinen. Fehlt der Ordner mit den Bildern, etwa bei einer Sicherung aus einer älteren Version, den bisherigen Bilderordner eigens kopieren und mit **Medienordner auswählen** angeben.

Ohne Geräteabgleich bleiben die Stammbäume auf beiden Computern getrennt. Bearbeiten Sie den Stammbaum dann nur auf einem der Geräte. Die Sicherung ist nicht verschlüsselt und enthält personenbezogene Daten.

## App selbst bauen

Windows-Pakete werden unter Windows gebaut, macOS-Pakete auf einem Mac und Linux-Pakete unter Linux. Dafür eignet sich auch Ubuntu im Windows-Subsystem für Linux (WSL).

### 1. Werkzeuge einrichten

**Git:** Unter Windows von [git-scm.com](https://git-scm.com) installieren, unter Ubuntu und Debian mit `sudo apt install git`. Auf dem Mac im Terminal:

```sh
xcode-select --install
```

**Node.js 24 oder neuer:** Den Installer von [nodejs.org](https://nodejs.org) verwenden. Danach das Terminal neu öffnen und die Version prüfen:

```sh
node -v
```

Ältere Versionen wie 20.12 reichen nicht aus. Unter Linux ist die Version aus der Paketverwaltung oft zu alt; dort eignet sich nvm. Wird für andere Projekte weiterhin eine ältere Version gebraucht, können mit [nvm](https://github.com/nvm-sh/nvm) mehrere nebeneinander bestehen:

```sh
nvm install 24
nvm use 24
```

### 2. Projekt holen

```sh
git clone https://github.com/EdgarM73/Ancestry-bonsai.git
cd Ancestry-bonsai
npm ci
```

Ist das Repository privat, fragt GitHub nach der Anmeldung. Statt des Passworts wird ein Zugriffstoken eingegeben.

### 3. Paket bauen

Unter Windows:

```powershell
npm run package:win
```

Auf dem Mac:

```sh
npm run package:mac
```

Unter Linux:

```sh
npm run package:linux
```

Beim ersten Mal wird Electron heruntergeladen, das dauert einige Minuten. Die fertigen Dateien liegen im Ordner `dist`. Auf dem Mac entsteht das Paket für den Chip, der dort eingebaut ist.

### Spätere Versionen bauen

```sh
git pull
npm ci
```

Danach Schritt 3 wiederholen.

## Fehler beheben

### `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` bei `npm ci` oder beim Bau

Node.js vertraut dem Zertifikat der Verbindung nicht. Häufige Ursache ist ein Virenscanner, eine Firmen-VPN oder ein Netzwerkfilter, der verschlüsselte Verbindungen prüft. Das Betriebssystem kennt dessen Zertifikat, Node.js zunächst nicht.

Auf dem Mac lässt sich der Aussteller anzeigen:

```sh
openssl s_client -connect registry.npmjs.org:443 -servername registry.npmjs.org </dev/null 2>/dev/null | openssl x509 -noout -issuer
```

Steht dort ein unbekannter Name, brechen Sie ab und klären Sie zuerst, woher er stammt. Ist der Aussteller bekannt und vertrauenswürdig, verwendet Node.js mit dieser Einstellung die Zertifikate des Betriebssystems. Sie gilt nur im geöffneten Terminal.

Auf dem Mac:

```sh
export NODE_OPTIONS=--use-system-ca
```

Unter Windows in PowerShell:

```powershell
$env:NODE_OPTIONS = '--use-system-ca'
```

Danach den fehlgeschlagenen Befehl wiederholen. Schalten Sie die Prüfung nicht mit `strict-ssl false` oder `NODE_TLS_REJECT_UNAUTHORIZED=0` ab, denn dann könnten unbemerkt veränderte Pakete installiert werden.

### Meldungen zu `deprecated` oder `vulnerabilities`

Diese Hinweise von `npm ci` halten den Bau nicht auf. Führen Sie nicht `npm audit fix --force` aus: Der Befehl ändert die Versionen der Bauwerkzeuge und kann den Bau unbrauchbar machen.

### `nvm: command not found`

nvm ist nicht installiert, oder das Terminal wurde nach der Installation nicht neu geöffnet. Ohne nvm genügt der Installer von nodejs.org.

### Die App startet nicht

- **Mac mit Apple-Chip:** Prüfen, ob das Paket signiert ist. Die Ausgabe muss `Signature=adhoc` enthalten:

  ```sh
  codesign -dv "/Applications/Ancestry Bonsai.app"
  ```

- **Portable Windows-Version:** Die Datei in einen Ordner verschieben, in dem Sie schreiben dürfen.
- **Angabe des Datenordners beschädigt:** Die in der Meldung genannte Datei `speicherort.json` löschen. Die App verwendet dann wieder den Standardordner; den bisherigen Ordner wählen Sie danach unter **Einstellungen → Speicherorte** erneut aus.
- **Fehlersuche:** Neben den Daten liegt im Ordner `protokoll` die Datei `ancestry-bonsai.log`. Sie enthält keine Namen, Notizen oder Dateipfade.
