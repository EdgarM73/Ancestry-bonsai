# Android-App bauen

Die App besteht aus der Oberfläche in `out/renderer` und einer kleinen Hülle in `mobile-app` (Capacitor). Warum sie so gebaut ist, steht in [Konzept-Android.md](Konzept-Android.md).

**Stand: Etappe 3 am 29.12.2026 abgenommen, geprüft auf einem Pixel 7a über USB und über WLAN mit HTTPS.** Einrichten per QR-Code, Bilder, neue Fotos und die signierte Ausgabe sind dort ebenfalls geprüft. Fertig zum Herunterladen gibt es die App ab Version 2.3.0 ([Installation](Installation.md#android)).

## Bauen

Gebraucht werden ein JDK 21, das Android SDK (Plattform 37) und Node.js; `JAVA_HOME` und `ANDROID_HOME` müssen gesetzt sein.

```
npm install
cd mobile-app
npm install
sh build-debug.sh
```

Beim ersten Mal lädt Gradle seine Bibliotheken. Sind sie schon da, baut `sh build-debug.sh --offline` ohne Netz.

Die Testversion heißt auf dem Handy „Bonsai Test“ (`de.mw29.bonsai.test`). Sie steht als eigene App neben einer späteren echten und kommt nie an deren Daten.

## Ausgabe bauen

Android nimmt ein Update nur an, wenn es mit demselben Schlüssel unterschrieben ist. Den legt man **einmal** an, außerhalb des Projekts:

```
sh mobile-app/create-signing-key.sh ORDNER/bonsai-android.p12
```

Das Skript fragt nach einem neuen Kennwort. **Datei und Kennwort danach sofort sichern**, zum Beispiel in Vaultwarden. Geht eines davon verloren, lässt sich die App nie wieder aktualisieren, nur neu installieren.

```
BONSAI_KEYSTORE=ORDNER/bonsai-android.p12 sh mobile-app/build-release.sh
```

Das Kennwort fragt das Skript ab. Es steht in keiner Datei des Projekts. Die Versionsnummer kommt aus der `package.json`; für ein Update muss sie höher sein als die installierte.

## Was die Hülle ergänzt

| Aufgabe | Umsetzung |
|---|---|
| Sicherung und Export speichern | Auswahl des Speicherorts von Android |
| Sicherung teilen | Teilen-Menü von Android; weitergegeben wird nur eine Kopie |
| Automatische Sicherung | beim Öffnen und Verlassen, nur nach Änderungen und nie mit leerem Stammbaum; je Tag eine, sieben Stück. Dazu die letzten drei Stände vor einer Wiederherstellung und vor dem Einrichten des Abgleichs sowie je Tag der Stand vor dem ersten Übernehmen fremder Änderungen, sieben Stück |
| Geräteabgleich | nur über einen Server. Der Worker führt denselben Code aus wie die Desktop-App und fragt die Oberfläche nach Netz, Schlüsselspeicher und Sicherungen (`src/mobile/host.ts`) |
| Anfragen an den Server | über Android statt über den WebView, damit am Server keine Freigabe für fremde Seiten nötig ist; Umleitungen lehnt die App ab, eine Datei darf höchstens 32 MB groß sein |
| Zugriff auf das Heimnetz | ab Android 17 nur mit Erlaubnis (`ACCESS_LOCAL_NETWORK`); die App fragt beim Verbinden mit dem Server. Über `adb reverse` fällt eine fehlende Erlaubnis nicht auf |
| QR-Code lesen | Kamera über den WebView, Auswertung in der App; die Erlaubnis (`CAMERA`) fragt Android beim ersten Scannen ab. Ohne Kamera geht es mit einem Verbindungscode |
| Schlüssel des Abgleichs | mit einem Schlüssel aus dem Android Keystore verschlüsselt; geht er verloren, fragt die App nach dem Kennwort |
| Zurück-Taste | erst Menü, dann Seiten, dann Stammbaum, zuletzt App in den Hintergrund; bei offenen Eingaben fragt sie nach |

Die automatischen Sicherungen liegen im geschützten Bereich der App, getrennt vom Speicher der Datenbank. **Mit der App oder ihren Daten werden auch sie gelöscht.**

## Abgleich am eigenen Rechner prüfen

Android lässt nur verschlüsselte Verbindungen zu. Die Testversion erlaubt zusätzlich `http://localhost`, die echte nicht. Ein Testserver auf dem Entwicklungsrechner ist damit über das USB-Kabel erreichbar: Mit `adb reverse tcp:PORT tcp:PORT` führt `localhost` auf dem Handy zu ihm.

Feste Prüfdateien in `test/abgleich` zeigen bei jedem Testlauf, dass Desktop und App die Dateien des anderen lesen. Sie werden nicht neu erzeugt, solange das Dateiformat bleibt.

## Nie ändern

- `applicationId` in `mobile-app/android/app/build.gradle`: Unter einem anderen Namen wäre es eine neue App ohne die bisherigen Daten.
- Adresse der Oberfläche (`https://localhost`, Vorgabe von Capacitor): Die Datenbank hängt an ihr.
- Signaturschlüssel, siehe [Ausgabe bauen](#ausgabe-bauen).
