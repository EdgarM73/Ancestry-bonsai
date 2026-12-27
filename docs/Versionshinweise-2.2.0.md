# Versionshinweise 2.2.0

Version 2.2.0 regelt, wer auf dem Server was darf, und lässt Verwandte den Stammbaum ansehen, auch ohne eigenes Konto.

## Neu auf dem Server

- **Rollen:** Konten können **Verwalten**, **Bearbeiten** oder nur **Ansehen**. Welche Rolle jemand hat, bestimmt eine Gruppe beim Anmeldedienst, zum Beispiel in Pocket ID ([Anleitung](Docker.md#rollen)).
- **Private Personen bleiben verborgen:** Wer nur ansehen darf, bekommt sie gar nicht erst geschickt, ebenso wenig ihre Beziehungen, Belege und Bilder.
- **Lesezugang mit Passwort:** Verwandte ohne Konto öffnen eine Adresse, geben ein gemeinsames Passwort ein und können den Stammbaum ansehen. Der Zugang ist ab Werk ausgeschaltet ([Anleitung](Docker.md#lesezugang-mit-passwort)).
- **Eigene Adresse für Besucher:** Über eine zweite Adresse geht nur der Lesezugang. So kann er aus dem Internet erreichbar sein, während die Anmeldung mit Konto im Heimnetz bleibt.
- **Abgelaufene Anmeldung:** Eine offene Seite führt von selbst zur Anmeldung zurück. Mit offenem Formular bleibt sie stehen, damit keine Eingaben verloren gehen.
- **Bilderordner hinter SWAG:** Die mitgelieferte Einstellung bindet einen Ordner mit Bildern schreibgeschützt ein.

## Für die Desktop-App

Für sie bringt diese Version keine neuen Funktionen. Wer nur die Desktop-App benutzt, kann bei 2.1.0 bleiben. Datenformat und Geräteabgleich sind unverändert, beide Versionen arbeiten zusammen.

**Für den Mac gibt es kein neues Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0) aktuell.

## Server aktualisieren

- Neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)). Vorher eine Sicherung erstellen.
- **Ohne eingestellte Gruppen bleibt es wie bisher: Jedes Konto darf alles.**
- Wer Rollen einschaltet, sollte zuerst sich selbst in die Gruppe zum Verwalten aufnehmen. Danach müssen sich alle neu anmelden. Konten ohne passende Gruppe kommen nicht mehr hinein.
- Mit `compose.swag.yaml` muss der Ordner für die Bilder vorher bestehen, auch wenn er leer ist.

## Hinweise

- Verborgen ist nur, wer als privat gekennzeichnet ist. Namen in Notizen anderer Personen und auf Bildern erkennt der Server nicht. **Kennzeichnen Sie lebende Personen, bevor Sie jemanden ansehen lassen**, auch später hinzukommende.
- Das gemeinsame Passwort gilt für alle Besucher. Einzelne lassen sich nicht aussperren, und wer hineinsah, ist nicht erkennbar.
- Verbundene Desktop-Apps behalten ihren Zugang, auch wenn sich die Rolle ihres Kontos ändert. Zugänge widerruft, wer verwaltet, in den Einstellungen.
- Geprüft ist der Betrieb auf einem NAS mit Komodo, SWAG und Pocket ID. Aus dem Internet sind nur die Demo und der Lesezugang mit Passwort geprüft. Die Rolle **Ansehen** wurde noch nicht mit einer echten Anmeldung über Pocket ID geprüft, nur mit einem nachgebauten Anmeldedienst.
