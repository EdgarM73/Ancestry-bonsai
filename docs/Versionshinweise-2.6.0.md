# Versionshinweise 2.6.0

Version 2.6.0 sichert Bilder mit, findet ähnlich geschriebene Namen und prüft den ganzen Bestand auf fragliche Angaben. Der Server nennt Programmen wie Home Assistant und Kalendern die nächsten Geburtstage.

## Neu in allen Varianten

- **Ähnlich geschriebene Namen:** Die Suche zeigt unter den genauen Treffern auch Namen, die gleich klingen oder sich in ein, zwei Buchstaben unterscheiden, etwa Meyer bei „Maier“.
- **Bestand prüfen** über der Personenliste nennt unmögliche und unwahrscheinliche Angaben, Lücken und Personen, die vielleicht noch leben und nicht privat sind. Geändert wird dabei nichts ([Anleitung](Bedienungsanleitung.md#bestand-prüfen)).

## Neu: Bilder in der Sicherung

- **Desktop-App:** **Bilder und Dokumente mitsichern** kopiert die Dateien Ihrer Medien in den Ordner `Ancestry Bonsai Bilder` neben der Sicherung. Beim Wiederherstellen holt die App fehlende Bilder zurück ([Anleitung](Bedienungsanleitung.md#sichern-und-wiederherstellen)).
- **Server:** Mit `BACKUP_DIR` enthält die tägliche Sicherung auch die Bilder ([Anleitung](Docker.md#daten-und-updates)).
- Der Browser und die Android-App sichern keine Bilder mit.

## Neu auf dem Server: Jahrestage für andere Programme

Home Assistant, eigene Skripte und Kalender zum Abonnieren zeigen die nächsten Geburtstage, Todestage und Hochzeitstage ([Einrichtung](Docker.md#lesezugänge-für-programme)).

- **Ab Werk aus.** Wer den Server verwaltet, legt für jedes Programm einen eigenen Zugang an und kann ihn einzeln entfernen. Ändern kann ein solcher Zugang nichts.
- **Private Personen** fehlen, solange der Zugang sie nicht ausdrücklich erlaubt.
- **Nur im Heimnetz oder über ein VPN.** Geben Sie die Adresse nicht ins Internet frei. Google Kalender geht deshalb nicht.

## Umsteigen

- Das Datenformat des Stammbaums ist dasselbe wie in 2.5.0. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md).
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)). Im Ordner aus `BACKUP_DIR` Platz für alle Bilder einplanen.
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).

## Hinweise

- **Die Sicherung ist nicht verschlüsselt,** auch die Bilder nicht. Bewahren Sie die `.abk`-Datei und den Bilderordner zusammen auf.
- Fehlt bei einer verstorbenen Person der Tod, steht sie bis 110 Jahre nach der Geburt in der Geburtstagsliste. **Bestand prüfen** findet solche Personen, soweit sie nicht als privat gekennzeichnet sind.
- Die Jahrestage sind mit Home Assistant 2026.12.4 und dem Kalender auf dem iPhone geprüft, unter Android noch nicht.
