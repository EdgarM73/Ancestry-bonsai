# Versionshinweise 2.13.0

Mit Version 2.13.0 kommt ein Foto auch im Browser auf den eigenen Server, und die Desktop-App zeigt Bilder, die nur dort liegen.

## Neu

- **Bilder im Browser hochladen:** Auf dem eigenen Server steht bei **Medium hinzufügen** jetzt **Bild auswählen**, auf dem Handy auch mit der Kamera. Der Browser entfernt vorher Standort und Kameradaten und verkleinert sehr große Bilder ([Anleitung](Bedienungsanleitung.md#bilder-und-dokumente)).
- **Bilder vom Server in der Desktop-App:** Ist die App direkt mit Ihrem Server verbunden, holt sie beim Ansehen Bilder, die auf dem Computer fehlen, und behält sie für unterwegs.

## Gut zu wissen

- **Wer hochladen darf:** die Rollen **Bearbeiten** und **Verwalten**. In der Rolle **Ansehen** und in der Demo gibt es den Knopf nicht. PDF-Dateien lassen sich nicht hochladen.
- **Desktop-App:** Sie selbst lädt weiterhin nichts hoch. Über einen Cloud-Ordner kommen keine Bilder vom Server.
- **Sicherung:** Die vom Server geholten Bilder kommen nicht in die Sicherung der Desktop-App. Die Originale liegen auf dem Server; sichern Sie sie dort ([Anleitung](Docker.md#daten-und-updates)).
- **Strengere Prüfung:** Der Server nimmt nur noch Fotos ohne Standort, Kameradaten und andere Zusätze an, und nur, wenn danach mindestens 500 MB frei bleiben.
- **Eigener Reverse Proxy:** Für Bilder muss er Anfragen bis 21 MB durchlassen, bei nginx mit `client_max_body_size 21m;`.

## Umsteigen

- **Von 2.10.0, 2.11.0 oder 2.12.0:** Das Datenformat bleibt gleich. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md). Die Geräte müssen nicht am selben Tag umgestellt werden.
- **Solange ein Gerät noch 2.10.0 oder 2.11.0 hat:** Es zeigt weder Markierungen noch Bilder an Belegen, Quellen und Ereignissen an der jeweiligen Stelle. **Entfernen Sie dort ein Bild bei einer Person, verschwindet es auch von ihren Belegen und Ereignissen.**
- **Von 2.9.0 oder älter:** Dabei wird die Datenbank umgestellt. **Lesen Sie vorher [Von 2.9.0 oder älter umsteigen](Installation.md#von-290-oder-älter-umsteigen).**
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)). Zum Hochladen im Browser braucht er Version 2.13.0.
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).
