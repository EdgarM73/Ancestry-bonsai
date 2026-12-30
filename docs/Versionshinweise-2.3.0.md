# Versionshinweise 2.3.0

Version 2.3.0 bringt den Stammbaum aufs Handy, lädt Verwandte per QR-Code ein und ordnet die Einstellungen neu.

## Neu: App für Android

- **Offline bearbeiten:** Der ganze Stammbaum liegt auf dem Handy und lässt sich auch ohne Verbindung ändern ([Installation](Installation.md#android)).
- **Abgleich mit dem eigenen Server:** Eingerichtet wird er mit einem QR-Code. Wie am Computer übernimmt die App fremde Änderungen erst nach Zustimmung.
- **Bilder und Fotos:** Die App zeigt die Bilder des Servers, auch unterwegs. Neue Fotos aus Kamera oder Galerie gehen ohne Standort und Kameradaten an den Server.

## Neu auf dem Server

- **Einladungen:** Verwandte und Bekannte ohne Konto beim Anmeldedienst bekommen per QR-Code oder Link ein eigenes Konto, zum Ansehen oder zum Bearbeiten ([Anleitung](Docker.md#einladungen)).
- **KI-Zugang:** Claude im Web, auf dem Handy und andere Programme können nach einer Bestätigung im Browser Personen suchen und lesen. Ändern können sie nichts, private Personen bekommen sie nie. Ab Werk ist der Zugang aus ([Anleitung](Docker.md#ki-zugang)).
- **Bequemer am Handy:** Die Seiten passen sich kleinen Bildschirmen an.

## Neu in allen Varianten

- **Übersicht in den Einstellungen:** Jeder Bereich hat eine eigene Seite, und die Übersicht zeigt seinen Zustand, etwa „Aktiv, andere Geräte: 2“. Hilfe und Hinweise führen direkt dorthin.
- **Lange Formulare:** **Speichern** und **Abbrechen** stehen auch oben.

## Neu in der Desktop-App: Personenabgleich im Probebetrieb

Er zeigt, ob in einem fremden Stammbaum wahrscheinlich dieselbe Person steht. **Teilnehmen kann nur, wer Einladungen eines Betreibers hat;** offene Dienste dafür gibt es nicht. Ohne Teilnahme wird nichts übertragen. Übertragen werden Kennzeichen, keine Namen. Betreibt dieselbe Person beide Dienste, könnte sie häufige Namen trotzdem durch Ausprobieren ermitteln ([Anleitung](Bedienungsanleitung.md#gemeinsame-personen-mit-anderen-finden)).

## Umsteigen

- Das Datenformat ist dasselbe wie in 2.2.0. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md).
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)). Für neue Fotos gibt es dort den Ordner `fotos`; die Sicherungen der Datenbank enthalten ihn nicht.
- Die Android-App und die Einrichtung per QR-Code brauchen einen Server ab 2.3.0.
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).

## Hinweise

- **Kennzeichnen Sie lebende Personen als privat, bevor Sie jemanden einladen oder eine KI verbinden.** Namen in Notizen anderer Personen und auf Bildern erkennt der Server nicht. Wer bearbeiten darf, sieht auch private Personen.
- Was eine KI liest, geht an ihren Anbieter.
- Die Android-App ist auf einem Pixel 7a geprüft, andere Handys nicht.
- Beim KI-Zugang des Servers sind Verbinden und Lesen mit Claude im Web geprüft. Noch nicht geprüft ist, ob eine Verbindung nach mehr als einer Stunde ohne neues Anmelden weiterläuft.
