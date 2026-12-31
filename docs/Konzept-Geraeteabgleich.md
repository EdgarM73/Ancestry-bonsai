# Konzept: Geräteabgleich

**Status: Konzept vom 23.12.2026 für Version 2. Die Etappen 1 und 2 sind seit dem 24.12.2026 umgesetzt. Der Abgleich zwischen Windows und Mac über OneDrive hat laut Auftraggeber funktioniert (25.12.2026).**

Ziel: Derselbe Stammbaum lässt sich auf mehreren eigenen Computern bearbeiten, kostenlos und ohne Fachwissen. Änderungen gehen dabei nicht verloren, auch wenn zwei Geräte gleichzeitig oder ohne Internet benutzt wurden.

- [Kurzfassung](#kurzfassung)
- [Entscheidungen](#entscheidungen)
- [Bedienung](#bedienung)
- [Änderungen auf beiden Geräten](#änderungen-auf-beiden-geräten)
- [Übertragungsweg](#übertragungsweg)
- [Technischer Aufbau](#technischer-aufbau)
- [Datenschutz und Sicherheit](#datenschutz-und-sicherheit)
- [Etappen](#etappen)
- [Offene Punkte](#offene-punkte)

## Kurzfassung

Jedes Gerät behält seine eigene, vollständige Datenbank. Die App legt nur ihre **Änderungen** als kleine verschlüsselte Dateien in einem gemeinsamen Ordner ab, zum Beispiel in Google Drive. Die anderen Geräte lesen diese Dateien und übernehmen die Änderungen.

- Verschiedene Änderungen werden automatisch zusammengeführt.
- Haben zwei Geräte **dieselbe Angabe** verschieden geändert, zeigt die App beide Fassungen und fragt nach.
- Ohne Internet arbeitet jedes Gerät normal weiter.

Die Datenbankdatei selbst kommt nie in den gemeinsamen Ordner. Cloud-Dienste kennen ihren Aufbau nicht: Sie kann beschädigt werden, und bei zwei Fassungen gewinnt eine ganz.

## Entscheidungen

> **Ergänzt am 26.12.2026 für Version 2.1:** Auch der Server mit Docker nimmt als Gerät teil. Seine Dateien liegen in seinem Datenordner oder in einer Freigabe, und er stellt sie zusätzlich über seine Webadresse bereit. Frage 1 gilt damit weiter für die Desktop-Geräte; über den Server können mehrere Personen beitragen, die dort alle dasselbe dürfen. Der Server übernimmt fremde Änderungen ohne Rückfrage, weil dort niemand sitzt. Seinen Schlüssel speichert er im Datenordner, einen geschützten Speicher gibt es im Container nicht. Jedes Gerät hat weiterhin genau einen Abgleich-Ort. Einzelheiten: [Docker](Docker.md#abgleich-mit-desktop-apps).

| Nr. | Frage | Entscheidung | Verworfen oder später |
|---|---|---|---|
| 1 | Wer gleicht ab? | **nur eigene Geräte einer Person** | mehrere Verwandte am selben Stammbaum: verworfen; bräuchte Rechte, die Anzeige, wer was geändert hat, und Regeln für private Personen |
| 2 | Welche Geräte zuerst? | **Windows, macOS und Linux** | auch Browser und Handy: erst mit direktem Zugriff auf Google Drive oder eigenem Server möglich |
| 3 | Welcher Weg? | **gemeinsamer Ordner**, den Google Drive für Desktop oder ein anderer Dienst überträgt | direkter Zugriff auf Google Drive; eigener Server mit Docker |
| 4 | Verschlüsselung? | **immer**, mit eigenem Abgleich-Kennwort | unverschlüsselt: einfacher, aber Angaben über lebende Menschen lägen lesbar in der Cloud |
| 5 | Bilder? | **zuerst nicht**; der Medienordner kann selbst im Cloud-Ordner liegen | Bilder mit übertragen: größerer Speicherbedarf, eigene Etappe |

Frage 1 wurde am 23.12.2026 entschieden, die Fragen 2 bis 5 am 24.12.2026 wie empfohlen.

## Bedienung

**Erstes Gerät:** Unter **Einstellungen → Geräteabgleich** einen Ordner wählen, ein Kennwort festlegen und **Einrichten** drücken. Dieser Stammbaum ist die Grundlage.

**Weiteres Gerät:** Denselben Ordner wählen und das Kennwort eingeben. Die App übernimmt den Stammbaum aus dem Ordner. Liegt auf dem Gerät schon einer, sagt sie das deutlich, legt eine Sicherung an und ersetzt ihn erst nach Bestätigung.

> **Wichtig vor dem Einrichten:** Zwei getrennt importierte Stammbäume lassen sich nicht zusammenführen. Die App vergibt bei jedem Import neue Kennungen und hielte dieselbe Person sonst für zwei. Wurden bisher beide Geräte bearbeitet, muss vorher feststehen, welcher Bestand gilt. Fehlende Angaben des anderen trägt man danach von Hand nach.

**Im Alltag:** Eigene Änderungen legt die App beim Start, kurz nach dem Speichern und beim Beenden ohne Rückfrage ab. Alle 60 Sekunden sucht sie nach Änderungen anderer Geräte und fragt, ob sie diese übernehmen soll. Nach **Später** fragt sie erst bei weiteren Änderungen wieder; übernehmen lassen sie sich trotzdem jederzeit. **Jetzt abgleichen** gilt als Zustimmung. Oben steht einer dieser Hinweise:

| Hinweis | Bedeutung |
|---|---|
| Änderungen gelesen und abgelegt um 14:05 | Der Ordner enthält alle Änderungen dieses Geräts. Ob der Cloud-Dienst sie schon hochgeladen hat, kann die App nicht wissen. |
| Änderungen anderer Geräte sind noch nicht übernommen | Die Rückfrage ist noch offen. Solange ein Formular offen ist, lässt sich nichts übernehmen. |
| Abgleich angehalten | Der Bestand wurde ausgetauscht, ein anderes Gerät hat seinen Stand für alle festgelegt, oder dieses Gerät wurde entfernt; unter **Einstellungen** entscheiden. |
| 2 Angaben prüfen | Es gibt Widersprüche; ein Klick öffnet sie. |
| Ordner nicht erreichbar | Weiterarbeiten ist möglich, der Abgleich folgt später. |
| Bitte die App aktualisieren | Ein anderes Gerät nutzt eine neuere Version. |

## Änderungen auf beiden Geräten

Verglichen wird je **Angabe**, nicht je Person. Eine Angabe ist, was fachlich zusammengehört: Name, Geburt, Tod, Notizen, Heirat, ein einzelnes Ereignis oder ein einzelner Beleg. So entsteht kein Todesdatum an einer Person, die nicht als verstorben gilt.

„Gleichzeitig“ heißt: Keines der Geräte kannte beim Ändern die Änderung des anderen. Das erkennt die App an fortlaufenden Nummern, nicht an der Uhrzeit.

| Fall | Ergebnis | Rückfrage |
|---|---|---|
| Verschiedene Personen oder verschiedene Angaben derselben Person geändert | beide Änderungen gelten | nein |
| Dieselbe Angabe gleich geändert | gilt einmal | nein |
| Dieselbe Angabe verschieden geändert | vorläufig gilt auf allen Geräten dieselbe Fassung; die andere bleibt gespeichert | **ja**, beide Fassungen nebeneinander |
| Notizen verschieden geändert | wie oben; zusätzlich lassen sich beide Texte untereinander übernehmen | **ja** |
| Auf einem Gerät gelöscht, auf dem anderen geändert | der Datensatz bleibt erhalten | **ja**, behalten oder löschen |
| Person gelöscht, auf dem anderen Gerät Kind, Quelle oder Bild zugeordnet | die Person bleibt mit der neuen Zuordnung erhalten | **ja** |
| Auf beiden Geräten gelöscht | gelöscht, weiter wiederherstellbar | nein |
| Dieselbe Beziehung auf beiden Geräten angelegt | wird zu einer; Ereignisse, Belege und Bilder beider bleiben | nur bei verschiedenen Angaben |
| Dieselbe Person auf beiden Geräten neu angelegt | beide bleiben | Hinweis „möglicherweise doppelt“; beide lassen sich von dort aus zusammenführen |
| Dieselben Personen auf beiden Geräten zusammengeführt | wird zu einem Eintrag; doppelt erscheinen können nur Angaben einer Partnerschaft, die ein Gerät schon selbst nachgetragen hatte | nur bei verschieden gewählten Angaben |
| Person zusammengeführt, auf dem anderen Gerät der entfernte Eintrag geändert | beide Einträge bleiben sichtbar | **ja**, noch einmal zusammenführen oder den Eintrag löschen |
| Zwei Beziehungen ergeben zusammen einen Kreis, jemand wäre sein eigener Vorfahr | eine der beiden wird zurückgestellt, auf allen Geräten dieselbe | **ja**, welche stimmt |
| Dieselbe GEDCOM-Datei auf beiden Geräten importiert | Doppelte Personen sind möglich | Hinweis nach dem Abgleich; davor hilft die Regel, Importe nur auf einem Gerät zu machen |
| Alte Sicherung auf einem Gerät wiederhergestellt | der Abgleich hält an | **ja**, siehe unten |

Eine Entscheidung gilt für alle Geräte und wird mit abgeglichen. Entscheiden zwei Geräte verschieden, ist das ein neuer Widerspruch. Bis zur Entscheidung kann man normal weiterarbeiten.

**Sicherung wiederhergestellt oder anderen Datenordner geöffnet:** Ohne Rückfrage würde der Abgleich die alte Sicherung sofort wieder auf den neuesten Stand bringen oder sie den anderen Geräten aufdrängen. Die App bietet deshalb an:

1. **Neuere Änderungen wieder holen:** Danach gleicht das Gerät den anderen.
2. **Diesen Stand für alle übernehmen:** Alle Geräte sichern ihren Bestand und übernehmen ihn nach Bestätigung.
3. **Abgleich auf diesem Gerät beenden.**

## Übertragungsweg

| | Gemeinsamer Ordner | Direkter Zugriff auf Google Drive | Eigener Server (Docker) |
|---|---|---|---|
| Einrichten | Drive für Desktop installieren, Ordner wählen | in der App bei Google anmelden | Server betreiben |
| Windows, macOS | ja | ja | ja |
| Linux | mit anderem Dienst oder Netzordner; Google bietet dort kein Programm an | ja | ja |
| Browser, Handy | nein | voraussichtlich, nicht geprüft | ja |
| Anderer Dienst möglich | ja, auch OneDrive, Nextcloud, NAS oder USB-Stick | nein | – |
| Zugangsdaten in der App | keine | Google-Zugangsschlüssel | eigene Anmeldung |
| Voraussetzung | keine | Google-Cloud-Projekt des Herausgebers | Schutz- und Zugriffskonzept (EV-05) |

**Empfehlung: gemeinsamer Ordner.** Er braucht kein Google-Projekt und keine Anmeldung in der App und legt nicht auf einen Anbieter fest. Das Dateiformat hängt nicht vom Weg ab. Direkter Zugriff oder Docker können später dieselben Dateien übertragen.

Zum direkten Zugriff, nach den [Quellen](#quellen) vom 23.12.2026:

- Die passenden eingeschränkten Rechte `drive.file` und `drive.appdata` stuft Google als nicht sensibel ein.
- Im Testbetrieb eines Google-Projekts läuft die Anmeldung nach sieben Tagen ab. Für den Alltag müsste das Projekt veröffentlicht sein.
- Desktop-Programme können kein Geheimnis bewahren; Google empfiehlt dafür das Verfahren PKCE.
- **Nicht geklärt:** ob dafür eine Prüfung durch Google nötig ist und ob Desktop- und Browser-Variante dieselben Dateien sehen. Beides wäre vor dieser Etappe auszuprobieren.

## Technischer Aufbau

### Dateien im Ordner

```text
Ancestry Bonsai Abgleich/
  abgleich.json                     Format, Kennung des Stammbaums, Salz und Prüfwert für das Kennwort
  <stammbaum>/<gerät>/000001.bin    Änderungspakete, fortlaufend nummeriert
  <stammbaum>/<gerät>/stand-000001.bin  Gesamtstand, der ältere Pakete ersetzt
  <stammbaum>/<gerät>/geraet.bin    Name des Geräts, bis wohin es die anderen kennt, abgemeldete Geräte
```

Jedes Gerät schreibt nur in sein eigenes Verzeichnis; nur Dateien entfernter Geräte dürfen auch die anderen löschen. Fertige Pakete ändert es nie. Damit entstehen keine Konfliktkopien des Cloud-Dienstes. Nur das Einrichten schreibt außerhalb. Jede Datei ist an Stammbaum, Gerät und Nummer gebunden; eine vertauschte oder umbenannte wird nicht angenommen. Neue Geräte lesen den Gesamtstand und alle späteren Pakete, vor dem ersten Aufräumen alle Pakete.

Legt ein Gerät seinen Stand für alle fest, entsteht ein neuer Stammbaum-Ordner und `abgleich.json` nennt dessen Kennung. Die anderen Geräte erkennen das und fragen nach. Der alte Ordner bleibt liegen.

**Angaben dieses Geräts:** Ordner, Kennungen, geschützter Schlüssel und der zuletzt abgeglichene Paketstand stehen in `geraeteabgleich.json` im Benutzerprofil, bei der portablen Version neben der Datenbank. Sie wandern nicht mit Sicherungen. Ist die geöffnete Datenbank älter oder eine andere, hält der Abgleich an.

### Änderungen festhalten

Die vorhandenen Zeitstempel reichen nicht: `person_names`, `media_links` und die Importtabellen haben kein `updated_at`, und die Uhren zweier Geräte können abweichen. Deshalb gibt es seit Schema 10 eigene Tabellen:

- **`sync_state`:** Kennung des Stammbaums und dieses Geräts
- **`sync_packages`:** Pakete mit Gerät, laufender Nummer und den Paketen anderer Geräte, die dabei bekannt waren
- **`sync_versions`:** alle Fassungen je Angabe, die noch nicht ersetzt sind; mehr als eine bedeutet einen Widerspruch

Der Bestand wird allein aus diesen Fassungen errechnet. **Was in der Datenbank davon abweicht, wurde auf diesem Gerät geändert.** So findet die App ihre eigenen Änderungen beim nächsten Abgleich, immer bevor sie fremde übernimmt. Weder die Speicherfunktionen noch Datenbank-Trigger müssen etwas melden, und auch nach einem Absturz fehlt nichts. Mehrere Bearbeitungen zwischen zwei Abgleichen ergeben ein Paket mit dem letzten Stand. Ein Test prüft jede Spalte jeder Tabelle; neue Spalten lassen ihn fehlschlagen, bis über ihren Abgleich entschieden ist.

Die vorläufige Fassung bestimmt ein Zähler in den Paketen, bei Gleichstand die Gerätekennung. Eine gewöhnliche Bearbeitung ersetzt nur die angezeigte Fassung; der Widerspruch bleibt bis zur Entscheidung.

### Nachtrag bei einer neuen Datenbankversion

Seit Schema 12 (Version 2.10.0) füllt eine Aktualisierung neue Tabellen aus den Originaldateien früherer Importe. Das tut jedes Gerät für sich. Damit daraus weder doppelte Einträge noch Widersprüche entstehen, gilt:

- Vor dem Nachtrag hält die App ihre eigenen Änderungen fest.
- Kennungen ergeben sich aus Import und Fundstelle. Zwei Geräte erzeugen deshalb dieselben Datensätze.
- Der Nachtrag steht in einem eigenen Paket mit dem Kennzeichen `backfill`. Er weicht jeder Bearbeitung und jeder Löschung, egal was zuerst ankommt, und hebt nie eine Löschung auf.
- Trifft später ein Import von einem Gerät mit Schema 11 ein, wird er beim Übernehmen nachgetragen.

### Übernehmen

1. Neue Pakete lesen. Fehlt eine Nummer oder ist eine Datei unvollständig, wartet die App; der Cloud-Dienst liefert nicht immer in Reihenfolge.
2. Entschlüsseln, Format und Werte prüfen.
3. Vor der ersten Übernahme eines Tages eine örtliche Sicherung anlegen.
4. Alle Änderungen in einer Transaktion anwenden und den Gesamtbestand prüfen: Kreise, doppelte Beziehungen, genau ein Hauptname, keine Zuordnung zu fehlenden Datensätzen.
5. Bei einem Fehler alles zurückrollen und melden.

Alle Geräte müssen aus denselben Paketen denselben Bestand errechnen, egal in welcher Reihenfolge sie eintreffen. Das ist die wichtigste Eigenschaft und wird mit zufällig erzeugten Abläufen getestet.

### Was abgeglichen wird

| Bereich | Abgleich |
|---|---|
| Personen, Namen, Beziehungen, Ereignisse, Quellen, Belege, Medienangaben | ja, einschließlich gelöschter Datensätze |
| Beteiligte, Archive, Ortsangaben, Porträts, Aufgaben (Schema 12) | ja, ebenso; das kleine Porträtbild reist im Paket mit |
| GEDCOM-Import | als eine Einheit mit Originaldatei und Zuordnung; sonst verlöre ein Export auf dem anderen Gerät Inhalte |
| Bilddateien | zuerst nicht; die App findet sie über den Medienordner jedes Geräts auch anhand des Dateinamens |
| Einstellungen, Medien-, Sicherungs- und Datenordner, Protokoll | nein, gelten je Gerät |

### Weitere Regeln

- **Verschiedene Programmversionen:** Pakete nennen ihre Schemaversion. Eine ältere App übernimmt nichts Neueres, sondern bittet um Aktualisierung. Eigene Änderungen gehen nicht verloren.
- **Kopierte Datenbank:** Auf einem anderen Computer ist sie nicht verbunden und erhält beim Verbinden eine neue Kennung. Liegt im Ordner ein eigenes Paket, das nicht aus diesem Bestand stammt, hält der Abgleich an.
- **Aufräumen:** Haben alle Geräte mindestens 50 Pakete übernommen, schreibt eines einen Gesamtstand und liest ihn zur Kontrolle zurück. Frühestens beim nächsten Durchlauf löscht jedes Gerät seine enthaltenen Pakete, einen alten Gesamtstand erst, wenn ein neuer ihn ersetzt. Vor dem Löschen vermerkt es in `geraet.bin`, bis wohin Pakete fehlen können; daran erkennt ein neues Gerät einen unvollständigen Ordner. Der Gesamtstand enthält alle gültigen Fassungen, die Angaben zu allen Paketen und die Originaldateien der Importe. Geht er verloren, schreibt ein Gerät ihn neu. Geräte mit 2.0.0-beta.1 melden nicht, was sie übernommen haben, und verhindern das Löschen.
- **Gerät entfernen:** Es hält das Aufräumen nicht mehr auf. Seine Änderungen bleiben erhalten. Kommt es zurück, legt es noch fehlende Änderungen ab, hält an und holt sich den neuesten Stand unter einer neuen Kennung. Beim Beenden des Abgleichs und beim erneuten Verbinden meldet ein Gerät seine alte Kennung selbst ab. Das Kennwort bleibt gültig: Entfernen sperrt niemanden aus.
- **Alte Stammbaum-Ordner:** Legt ein Gerät seinen Stand für alle fest, bleibt der frühere Ordner liegen. Ihn zu löschen wäre gefährlich, solange ein Cloud-Dienst den Wechsel noch nicht überall übertragen hat.

### Vorgaben aus Etappe 1 und ihre Umsetzung

- **Offene Formulare:** Beim Speichern ersetzt ein Formular alle Angaben der Person. Übernimmt die App währenddessen fremde Änderungen, gingen diese verloren. Sie darf deshalb nichts übernehmen, solange ein Formular offen ist, und muss die Ansicht danach neu laden. *Umgesetzt; während des Übernehmens ist die Oberfläche gesperrt.*
- **Dauer:** Bei 5000 Personen dauert ein Durchlauf ohne Änderungen 0,7 Sekunden, das Einrichten 1,3 Sekunden. In dieser Zeit reagiert die App nicht. *Umgesetzt: Ist nichts zu tun, dauert ein Durchlauf wenige Millisekunden. Nach dem Speichern steht die App bei 5000 Personen einmal etwa 0,4 Sekunden, beim Übernehmen 0,6 Sekunden still.*
- **Größe:** Nach dem Einrichten ist die Datenbank etwa viermal so groß (Messung: 27 statt 7 MB). Eigene Pakete lassen sich entfernen, sobald sie im Ordner liegen und ein vollständiger Stand vorhanden ist. *Offen; sie bleiben, damit das Gerät verlorene Dateien im Ordner ersetzen kann.*
- **Neue Programmversionen:** Ändern sich die Regeln zum Zusammenführen oder trägt eine Migration Daten nach, muss die App vorher ihre eigenen Änderungen festhalten. Sonst hielte sie den Unterschied für eine Bearbeitung. *Gilt für jede künftige Schemaänderung.*
- **Einrichten:** Die Regeln zum Zusammenführen gelten schon für den ersten Bestand. Ältere Unstimmigkeiten, etwa eine doppelte Zuordnung, würden dabei bereinigt. Vorher ist eine Sicherung anzulegen und eine Änderung zu melden. *Umgesetzt.*
- **Doppelte Personen und Sicherungen:** *Umgesetzt. Der Hinweis erscheint bei gleichem Vor- und Nachnamen, verschiedenen Geräten und Geburtsdaten, die sich nicht widersprechen. „Nicht doppelt“ gilt nur auf dem Gerät, auf dem man es wählt.*

## Datenschutz und Sicherheit

- Der Abgleich ist aus, bis man ihn einrichtet. Beim Einrichten nennt die App klar, dass Daten den Computer verlassen, sobald der Ordner zu einem Cloud-Dienst gehört.
- Pakete und Stand sind verschlüsselt und gegen Veränderung geschützt (AES-256-GCM, Schlüssel aus dem Kennwort mit scrypt abgeleitet; beides bietet Node.js bereits). Der Anbieter sieht weiterhin Dateigrößen, Zeitpunkte und die Zahl der Geräte.
- Der Schlüssel liegt je Gerät im geschützten Speicher des Betriebssystems. Fehlt dieser, etwa unter manchen Linux-Systemen, fragt die App nach jedem Start.
- **Kennwort vergessen:** Die Daten sind nicht verloren, jedes Gerät hat den vollständigen Bestand. Der Abgleich wird dann neu eingerichtet.
- Private Personen werden mit abgeglichen, weil es eigene Geräte sind. Bei mehreren Beteiligten wäre das neu zu regeln.
- Dateien aus dem Ordner gelten als fremde Eingaben: Größe, Aufbau und Werte werden geprüft, das Protokoll nennt keine Inhalte.
- Der Abgleich **ersetzt keine Sicherung**. Ein Löschen wird ebenfalls übertragen.

### Änderungen an den Anforderungen (am 24.12.2026 übernommen)

| Stelle in [Requirement.md](../Requirement.md) | Bisher | Nötig |
|---|---|---|
| Datenschutz | keine automatische Übertragung an externe Dienste | Ausnahme für den ausdrücklich eingerichteten, verschlüsselten Abgleich. Die App schreibt zwar nur in einen Ordner, die Folge ist aber eine Übertragung. |
| 10.8 Konfiguration | Kennwörter, Zugangsdaten und Cloud-Tokens dürfen nicht gespeichert werden | Ausnahme für den Schlüssel im geschützten Speicher des Betriebssystems. Cloud-Tokens bleiben beim gemeinsamen Ordner verboten. |
| 2.2 Nicht enthalten | gilt für Release 1 | neuer Abschnitt für Version 2 |

## Etappen

| Etappe | Inhalt | Fertig, wenn |
|---|---|---|
| 1 Grundlage (umgesetzt am 24.12.2026) | Änderungsliste, Zusammenführen, Widersprüche; noch ohne Ordner und Oberfläche | zufällige Abläufe mit drei Geräten enden immer im selben, gültigen Bestand |
| 2 Abgleich über Ordner (umgesetzt am 24.12.2026; Windows und Mac über OneDrive am 25.12.2026 vom Auftraggeber bestätigt, Arbeit ohne Internet dabei nicht gesondert bestätigt) | Einrichten, Verschlüsselung, Statusanzeige, Entscheidungsseite, Umgang mit Sicherungen | Windows und Mac gleichen über einen Cloud-Dienst wie Google Drive oder OneDrive ab, auch nach Arbeit ohne Internet; Abbruch und beschädigte Dateien ändern nichts |
| 3 Bilder | Bilddateien übertragen | bei Bedarf |
| 4 Browser und Handy | direkter Zugriff oder eigener Server mit Docker | eigenes Konzept |

Nach Etappe 2 sollte der Abgleich zuerst mit einer Kopie des Stammbaums laufen, bevor der echte Bestand umgestellt wird.

**Bis dahin:** nur auf einem Gerät bearbeiten und den Stand per Sicherung übertragen, siehe [Installationsanleitung](Installation.md).

## Offene Punkte

- Unterscheiden sich die Bestände auf Windows und Mac schon? Davon hängt ab, wie viel vor dem Einrichten nachzutragen ist.
- Verhalten von Google Drive für Desktop mit vielen kleinen Dateien, auch wenn Dateien nur online liegen: noch auszuprobieren

## Quellen

Abgerufen am 23.12.2026:

- [Google Drive: Rechte auswählen](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Google Drive: anwendungsspezifische Daten](https://developers.google.com/workspace/drive/api/guides/appdata)
- [Google: OAuth für Desktop-Programme](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Google Cloud: Zielgruppe und Testbetrieb](https://support.google.com/cloud/answer/15549945)
- [Google Drive für Desktop: Systemanforderungen](https://support.google.com/drive/answer/2375082?hl=en&co=GENIE.Platform%3DDesktop)
