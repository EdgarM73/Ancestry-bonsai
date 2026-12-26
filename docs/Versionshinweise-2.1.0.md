# Versionshinweise 2.1.0

**Noch nicht veröffentlicht.** Version 2.1.0 bringt Ancestry Bonsai auf den eigenen Server: Mehrere Personen arbeiten im Browser am selben Stammbaum.

## Neu

- **Betrieb mit Docker:** Der Server läuft als Container, auch hinter einem Reverse Proxy wie SWAG. Eine Anleitung steht in `docs/Docker.md`.
- **Anmeldung:** Sie läuft über Pocket ID oder einen anderen Dienst mit OpenID Connect. Konten entstehen bei der ersten Anmeldung von selbst.
- **Gemeinsam arbeiten:** Änderungen der anderen erscheinen nach spätestens einer Minute. Wer auf einem veralteten Stand speichert, wird darauf hingewiesen.
- **Umzug in beide Richtungen:** Eine Sicherung aus der Desktop-App ab 2.0.0 lässt sich auf dem Server wiederherstellen und umgekehrt.
- **Tägliche Sicherung:** Der Server legt auf Wunsch jeden Tag eine Sicherung ab und behält die letzten 14.
- **Abgleich zwischen Server und Desktop-App:** Der Server nimmt am Geräteabgleich teil. Die verschlüsselten Dateien liegen im Container oder in einer Freigabe, zum Beispiel auf dem NAS.
- **Demo:** Ein eigener Container zeigt einen erfundenen Stammbaum aus Mittelerde, ohne Anmeldung. Jeder Besucher arbeitet auf seiner eigenen Kopie, die nach einer Stunde ohne Nutzung verschwindet.

## Für die Desktop-App

Neu ist unter **Einstellungen → Geräteabgleich** die Verbindung mit einem eigenen Server über dessen Webadresse. Wer nur über einen Ordner abgleicht, kann bei 2.0.0 bleiben; das Datenformat ist dasselbe.

Ebenfalls neu ist der **KI-Zugang (MCP)**: Ein KI-Programm auf demselben Computer kann Personen suchen und lesen und aus einem Dokument neue vorschlagen. Gespeichert wird ein Vorschlag erst nach Ihrer Prüfung. Wer möchte, kann zusätzlich das direkte Anlegen, Ändern und Löschen erlauben (nach beta.2 ergänzt). Die App zeigt fertige Einträge für LM Studio und für Claude Code. Der Zugang ist ab Werk ausgeschaltet ([Anleitung](Bedienungsanleitung.md#personen-von-einer-ki-übernehmen)).

## Hinweise

- **Jedes Konto darf alles sehen und ändern**, auch private Personen. Rollen gibt es noch nicht. Legen Sie beim Anmeldedienst fest, wer hineindarf.
- Alle Geräte eines Abgleichs benutzen denselben Ort. Einen Ordner in OneDrive oder Google Drive kann der Server nicht selbst öffnen.
- Wer den Stammbaum auf dem Server ändert, ändert ihn auch auf den verbundenen Desktop-Apps.
- Bilder zeigt der Server nur aus einem eingebundenen Ordner. Hochladen geht noch nicht.
- Soll die Demo ins Internet, begrenzen Sie die Anfragen am Proxy ([Anleitung](Docker.md#demo-im-internet)).
- Geprüft ist der Betrieb im Heimnetz auf einem NAS mit Intel- oder AMD-Prozessor, mit Komodo, SWAG und Pocket ID. Aus dem Internet ist nur die Demo geprüft. Der Zugang zum echten Stammbaum von dort, andere Anmeldedienste und ARM-Rechner wie der Raspberry Pi sind nicht geprüft.
