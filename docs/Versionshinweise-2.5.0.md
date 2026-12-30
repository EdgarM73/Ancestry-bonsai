# Versionshinweise 2.5.0

Version 2.5.0 druckt den Stammbaum, hilft beim Eintragen von Personen und bringt wärmere Farben. Sie enthält auch die Änderungen der Zwischenversionen 2.3.1 und 2.4.0, die nicht einzeln veröffentlicht wurden.

## Neu: Stammbaum drucken und als PDF speichern

In der Desktop-App und im Browser, noch nicht in der Android-App ([Anleitung](Bedienungsanleitung.md#stammbaum-drucken)).

- **Gedruckt wird, was der Baum zeigt,** zum Beispiel nur die Ahnen oder die nahe Familie. Eine Vorschau zeigt vorher alle Blätter und ihre Zahl.
- **Auf ein Blatt oder zum Zusammenkleben,** auf A4 oder A3. Die Blätter überlappen um einen Zentimeter und haben Eckmarken und Nummern.
- **Ein großes Blatt als PDF,** bis 5,08 m lang, etwa für den Copyshop. Das gibt es nur in der Desktop-App.
- **Private Personen** werden weggelassen, durch „Privat“ ersetzt oder mitgedruckt, je nach Auswahl.

## Neu in allen Varianten

- **Personen suchen statt blättern:** Beim Hinzufügen von Angehörigen und Beziehungen genügt ein Teil des Namens, des Geburtsorts oder des Geburtsdatums. Lebensdaten und Angehörige unterscheiden Namensgleiche.
- **Hinweise zu unmöglichen Daten:** etwa beim 31.02.1950, beim Tod vor der Geburt oder wenn die Geburtsjahre von Elternteil und Kind nicht zusammenpassen. Speichern geht trotzdem.
- **Rückfrage bei nicht gespeicherten Angaben,** auch beim Schließen des Fensters und beim Neuladen im Browser.
- **Wärmere Farben,** und Knöpfe zum Löschen sind rot.

## Umsteigen

- Das Datenformat ist dasselbe wie in 2.2.0 und 2.3.0. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md).
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).

## Hinweise

- **Das PDF ist nicht verschlüsselt.**
- Im Druckdialog die Größe bei 100 % lassen, sonst passen die Blätter nicht aneinander.
- Das Drucken ist unter Windows geprüft, in der Desktop-App und mit einem echten Ausdruck aus dem Browser. Nicht geprüft sind Firefox, Safari, macOS und Linux.
