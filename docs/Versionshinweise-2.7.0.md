# Versionshinweise 2.7.0

Mit Version 2.7.0 kennzeichnen Sie mehrere Personen in einem Schritt als privat, etwa bevor Sie den Stammbaum für andere freigeben.

## Neu: Mehrere als privat kennzeichnen

- **Auswählen statt einzeln öffnen:** Unter **Bestand prüfen** kreuzen Sie die Personen an oder wählen alle einer Gruppe aus und nehmen einzelne aus. Nach einer Rückfrage sind sie privat, andere Angaben ändern sich nicht ([Anleitung](Bedienungsanleitung.md#bestand-prüfen)).
- **Rückgängig** nimmt die Kennzeichnung bei genau diesen Personen zurück, bis zur nächsten Änderung dieser Art oder bis Sie die App schließen.
- **Neue Gruppe „Unklar, ob noch lebend“:** Sie nennt Personen ohne Geburtsjahr, Tod und Bestattung. Oft sind das Vorfahren, die sichtbar bleiben können.
- Auf dem Server können das alle, die bearbeiten dürfen. Wer nur ansehen darf, sieht private Personen nicht.

## Verbessert

- **Suche:** Sie findet Namen auch dann, wenn durch einen Tippfehler „ae“, „oe“ oder „ue“ entsteht, etwa „Lorenz“ bei „Loenz“.
- **Handy im Querformat:** Die Treffer von „Person finden“ bleiben über der Tastatur sichtbar.
- **Anleitung für den Server:** Sie nennt jetzt, welche Zugänge nicht in der Sicherung stehen ([Daten und Updates](Docker.md#daten-und-updates)).

## Umsteigen

- Das Datenformat des Stammbaums ist dasselbe wie in 2.6.0. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md).
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).

## Hinweise

- Sind viele Personen privat, kann der Baum für Besucher in mehrere Teile zerfallen.
- Der Name einer privaten Person in der Notiz einer anderen oder in einem Bildtitel bleibt sichtbar. Sehen Sie solche Texte vor dem Freigeben durch.
