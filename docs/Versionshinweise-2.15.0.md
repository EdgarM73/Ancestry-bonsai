# Versionshinweise 2.15.0

Mit Version 2.15.0 erscheinen Orte auf einer Landkarte, die ohne Netz läuft. Auf einem Server sehen Verwaltende außerdem alle Konten.

## Neu

- **Landkarte:** Unter **Orte** bei **Ansicht** die **Karte** wählen. Jeder Ort mit Koordinaten ist ein Punkt, umso größer, je mehr dort geschah. Ein Klick nennt Orte und Personen ([Anleitung](Bedienungsanleitung.md#landkarte)).
- **Verweise zu OpenStreetMap:** Auf der Seite eines Orts öffnet **In OpenStreetMap öffnen** die Stelle im Browser. Fehlen Koordinaten, sucht **In OpenStreetMap suchen** nach dem Ortsnamen.
- **Konten auf dem Server:** **Einstellungen → Konten** listet alle Konten mit Rolle, letzter Anmeldung und verbundenen Geräten. **Überall abmelden** beendet die Anmeldungen eines Kontos ([Anleitung](Docker.md#konten)).

## Gut zu wissen

- **Die Karte ist anfangs oft leer:** Sie zeigt nur Orte mit Koordinaten. Diese tragen Sie beim Ort unter **Angaben bearbeiten** ein; aus importierten Dateien übernimmt die App sie selbst.
- **Genauigkeit:** Die Karte zeigt heutige Grenzen. Binnengrenzen und Städte enthält sie nur für Deutschland, die Türkei und Bosnien-Herzegowina.
- **Nach außen:** Die Karte selbst überträgt nichts. Erst ein Klick auf einen Verweis schickt Koordinaten oder Ortsnamen an openstreetmap.org, nie Namen von Personen.
- **Noch nicht dabei:** eine Karte auf der Seite einer Person mit dem Weg ihres Lebens.

## Umsteigen

- **Von 2.10.0 bis 2.14.0:** Das Datenformat bleibt gleich. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md). Die Geräte müssen nicht am selben Tag umgestellt werden.
- **Solange ein Gerät noch 2.10.0 bis 2.14.0 hat:** Es gleicht Koordinaten ab, zeigt aber keine Karte.
- **Von 2.9.0 oder älter:** Dabei wird die Datenbank umgestellt. **Lesen Sie vorher [Von 2.9.0 oder älter umsteigen](Installation.md#von-290-oder-älter-umsteigen).**
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).
