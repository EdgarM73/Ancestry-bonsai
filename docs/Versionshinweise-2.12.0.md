# Versionshinweise 2.12.0

Mit Version 2.12.0 steht eine Urkunde bei dem, was sie belegt, und auf Gruppenfotos lässt sich festhalten, wer wo zu sehen ist.

## Neu bei Bildern und Dokumenten

- **An Beleg, Quelle und Ereignis:** **Medium hinzufügen** steht jetzt auch dort, etwa bei der Taufe, die eine Urkunde belegt. Ein kleines Bild zeigt sie an der Stelle ([Anleitung](Bedienungsanleitung.md#bilder-an-belegen-quellen-und-ereignissen)).
- **Personen markieren:** Öffnen Sie ein Bild groß und ziehen Sie mit Maus oder Finger ein Rechteck um eine Person; mit der Tastatur geht es auch. Der Name steht danach am Bild, ein Klick öffnet die Person ([Anleitung](Bedienungsanleitung.md#personen-auf-einem-bild-markieren)).

## Verbessert

- **Bilder groß ansehen:** Ein Klick auf ein Bild öffnet es in einer großen Ansicht über der Seite, statt es an Ort und Stelle zu vergrößern.

## Gut zu wissen

- **Nur ansehen auf dem Server:** Bilder mit einer privaten Person bleiben verborgen, auch wenn sie an einem Beleg, einer Quelle oder einem Ereignis stehen. Ein Bild, das nur an einer Quelle steht, ist dort nicht zu sehen, bis eine sichtbare Person darauf markiert oder ihm zugeordnet ist.
- **GEDCOM:** Die Dateien stehen an Beleg, Quelle und Ereignis im Export. Die Rechtecke gehen nicht mit; die App sagt das vor dem Export.

## Umsteigen

- **Von 2.10.0 oder 2.11.0:** Das Datenformat bleibt gleich. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md). Die Geräte müssen nicht am selben Tag umgestellt werden.
- **Solange ein Gerät noch 2.10.0 oder 2.11.0 hat:** Es gleicht die neuen Zuordnungen ab, zeigt aber weder Markierungen noch Bilder an Belegen, Quellen und Ereignissen an der jeweiligen Stelle. **Entfernen Sie dort ein Bild bei einer Person, verschwindet es auch von ihren Belegen und Ereignissen.**
- **Von 2.9.0 oder älter:** Dabei wird die Datenbank umgestellt. **Lesen Sie vorher [Von 2.9.0 oder älter umsteigen](Installation.md#von-290-oder-älter-umsteigen).**
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).
