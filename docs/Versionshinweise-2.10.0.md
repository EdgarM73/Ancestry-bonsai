# Versionshinweise 2.10.0

Version 2.10.0 hält fest, wer bei einem Ereignis dabei war, in welchem Archiv eine Quelle liegt und was Sie über einen Ort wissen. **Dafür stellt sie die Datenbank um. Lesen Sie vor dem Update den Abschnitt [Umsteigen](#umsteigen).**

## Neu zum Forschen

- **Paten, Zeugen und andere Beteiligte:** Tragen Sie bei jedem Ereignis ein, wer dabei war, als Person aus dem Stammbaum oder nur mit Namen. Bei der beteiligten Person steht der Rückverweis ([Anleitung](Bedienungsanleitung.md#paten-zeugen-und-andere-beteiligte)).
- **Archive und Signaturen:** Zu jeder Quelle steht, wo das Original liegt. Die Seite eines Archivs zeigt alle seine Quellen mit Signatur, zum Beispiel vor einem Besuch ([Anleitung](Bedienungsanleitung.md#archive-und-signaturen)).
- **Angaben zu Orten:** übergeordneter Ort, frühere Namen, Koordinaten und Notizen ([Anleitung](Bedienungsanleitung.md#orte)).
- **Aus früheren Importen:** Standen Beteiligte, Archive oder Koordinaten schon in Ihren GEDCOM-Dateien, trägt die App sie beim ersten Start nach. Sie müssen nichts neu importieren.

## Sicherer

- **Ordner im Netzwerk:** Bringt eine Sicherung oder ein fremder Stammbaum einen eigenen Netzwerkordner mit, fragt die Desktop-App, bevor sie ihn benutzt.
- **Bilder mitsichern:** Dateien außerhalb des Medienordners nennt die App vorher und kopiert sie nur mit Ihrer Zustimmung.

## Umsteigen

**2.9.0 und ältere Versionen können den Stammbaum danach nicht mehr öffnen.**

1. Alle Geräte abgleichen und auf jedem eine Sicherung erstellen.
2. Alle Geräte und den Server am selben Tag [aktualisieren](Installation.md#von-290-oder-älter-umsteigen). Ein Gerät mit einer älteren Version übernimmt bis dahin nichts Neues. Was Sie dort eintragen, geht nicht verloren und kommt nach dem Update bei den anderen an.
3. Unter **Personen** prüfen, ob alle da sind.

- Vor der Umstellung legt die App selbst eine Sicherung an. Zurück geht es nur mit einer Sicherung von vorher ([Anleitung](Installation.md#zurück-zu-290)).
- **Server:** Vor dem Update den Datenordner sichern, dann den neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Mac:** Für Macs mit Apple-Chip (M1 oder neuer) gibt es wieder ein fertiges Paket, vom Auftraggeber auf dem Mac gebaut. Für Macs mit Intel-Prozessor gibt es keines; dort können Sie [die App selbst bauen](Installation.md#app-selbst-bauen). Ein Mac mit 2.1.0 kann an einem Abgleich mit 2.10.0 nicht mehr teilnehmen.

## Hinweise

- **GEDCOM-Export:** Beteiligte kommen nur mit Häkchen in die Datei, von den Ortsangaben nur die Koordinaten. Die App weist vorher darauf hin.
- **Rolle „Ansehen“ auf dem Server:** Wer nur ansehen darf, sieht keine privaten Beteiligten, keine bloßen Namen und keine Notizen zu Archiven und Orten.
