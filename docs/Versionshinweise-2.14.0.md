# Versionshinweise 2.14.0

Mit Version 2.14.0 bekommen Personen ein Porträt: Es steht auf ihrer Seite, im Stammbaum und im Ausdruck.

## Neu

- **Porträt wählen:** Auf der Seite einer Person unter **Medien** beim Bild **Als Porträt verwenden**, dann ein Quadrat um das Gesicht aufziehen ([Anleitung](Bedienungsanleitung.md#porträts)).
- **Porträts im Stammbaum und im Ausdruck:** Die Karten zeigen das Bild neben dem Namen. Der Schalter **Porträts** über dem Baum und auf der Druckseite blendet die Bilder ein und aus; die Wahl gilt nur für dieses Gerät.

## Gut zu wissen

- **Wo keine erscheinen:** im Fächer, in Listen, im Familienblatt und im Lebenslauf. Auch ein GEDCOM-Export enthält sie nicht.
- **Private Personen:** Die Rolle **Ansehen** sieht kein Porträt einer privaten Person und keines aus einem Bild, das eine private Person zeigt. Im Ausdruck fehlen solche Porträts, wenn private Personen ersetzt oder weggelassen werden.
- **Entfernen:** **Porträt entfernen** lässt das Bild stehen. **Zuordnung entfernen** und **Person vom Bild entfernen** nehmen ein Porträt aus diesem Bild mit.

## Umsteigen

- **Von 2.10.0 bis 2.13.0:** Das Datenformat bleibt gleich. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md). Die Geräte müssen nicht am selben Tag umgestellt werden.
- **Solange ein Gerät noch 2.10.0 bis 2.13.0 hat:** Es gleicht Porträts ab, zeigt sie aber nicht. Entfernen Sie dort die Zuordnung eines Bildes, bleibt das Porträt stehen.
- **Solange ein Gerät noch 2.10.0 oder 2.11.0 hat:** Es zeigt weder Markierungen noch Bilder an Belegen, Quellen und Ereignissen an der jeweiligen Stelle. **Entfernen Sie dort ein Bild bei einer Person, verschwindet es auch von ihren Belegen und Ereignissen.**
- **Von 2.9.0 oder älter:** Dabei wird die Datenbank umgestellt. **Lesen Sie vorher [Von 2.9.0 oder älter umsteigen](Installation.md#von-290-oder-älter-umsteigen).**
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)). Ein eigener Reverse Proxy muss für Bilder Anfragen bis 21 MB durchlassen, bei nginx mit `client_max_body_size 21m;`.
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.10.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.10.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).
