# Versionshinweise 2.11.0

Mit Version 2.11.0 halten Sie offene Fragen als Aufgaben fest, direkt bei der Person oder Partnerschaft, zu der sie gehören.

## Neu zum Forschen

- **Aufgaben:** Notieren Sie, was noch zu klären ist, auf der Seite einer Person oder bei einer Ehe oder Partnerschaft auf **Beziehungen**. **Aufgaben** über der Personenliste sammelt alle, auch solche ohne Person, etwa „Kirchenbuch Musterdorf bestellen“. Erledigtes haken Sie ab, Gelöschtes holen Sie zurück ([Anleitung](Bedienungsanleitung.md#aufgaben)).
- **Aus einem Hinweis eine Aufgabe machen:** In **Bestand prüfen** steht bei den Hinweisen **Als Aufgabe merken**.
- Aufgaben sehen nur Personen, die bearbeiten dürfen. Sie fehlen beim Nur-Ansehen, im Druck, im GEDCOM-Export und in der Lese-API.

## Verbessert

- **Große Schrift:** Knöpfe in Hinweisen und die Suche nach Personen bleiben benutzbar.

## Sicherer

- **Einladungen auf dem Server:** Der Code einer Einladung gelangt nicht mehr als Herkunft (`Referer`) in das Protokoll eines Reverse Proxys. Den Aufruf von `/einladung/` selbst soll der Proxy weiterhin [nicht protokollieren](Docker.md#einladungen).

## Umsteigen

- **Von 2.10.0:** Das Datenformat bleibt gleich. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md). Die Geräte müssen nicht am selben Tag umgestellt werden. Geräte mit 2.10.0 gleichen Aufgaben ab, zeigen sie aber nicht an.
- **Von 2.9.0 oder älter:** Dabei wird die Datenbank umgestellt. **Lesen Sie vorher [Von 2.9.0 oder älter umsteigen](Installation.md#von-290-oder-älter-umsteigen).**
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).
