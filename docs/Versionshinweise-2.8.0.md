# Versionshinweise 2.8.0

Mit Version 2.8.0 sagt Ihnen Ancestry Bonsai, wie zwei Personen miteinander verwandt sind.

## Neu: Verwandtschaft berechnen

- **So geht es:** Öffnen Sie eine Person und wählen Sie unter **Familie** den Knopf **Verwandtschaft berechnen**, dann die zweite Person. Es erscheint ein Satz wie „Bilbo Beutlin ist der Adoptivvater von Frodo Beutlin“, darunter die Linien bis zu den gemeinsamen Vorfahren ([Anleitung](Bedienungsanleitung.md#verwandtschaft-berechnen)).
- **Mehrere Wege:** Sind zwei Personen mehrfach verwandt, erscheinen bis zu fünf Wege, der engste zuerst.
- **Auch Angeheiratete, Adoptiv- und Pflegefamilien** werden berücksichtigt und so benannt.
- **Kein direkter Weg:** Dann zeigt die App die kürzeste Kette von Personen zwischen beiden, falls es eine gibt.
- Auf dem Server können das auch Besucher, die nur ansehen dürfen, aber nur mit Personen, die sie sehen.

## Verbessert

- **Vorleseprogramme** sagen beim Kennzeichnen mehrerer Personen als privat jetzt immer die ganze Anzahl an, zum Beispiel „29 ausgewählt“.

## Umsteigen

- Das Datenformat des Stammbaums ist dasselbe wie in 2.7.0. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md).
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).

## Hinweise

- „Keine Verbindung erfasst“ heißt nicht, dass zwei Personen nicht verwandt sind; es kann auch etwas fehlen.
- Ausgeblendete private Personen zählen nicht mit.
