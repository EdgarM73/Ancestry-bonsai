# Versionshinweise 2.0.0

Version 2.0.0 hält denselben Stammbaum auf mehreren eigenen Computern aktuell und führt doppelte Personen zusammen.

## Neu

- **Geräteabgleich:** Windows, macOS und Linux gleichen einen Stammbaum über einen gemeinsamen Ordner ab, zum Beispiel in OneDrive oder Google Drive. Die Dateien darin sind verschlüsselt. Der Abgleich ist aus, bis Sie ihn einrichten.
- **Rückfrage vor dem Übernehmen:** Die App sucht jede Minute nach Änderungen anderer Geräte und fragt, ob sie diese übernehmen soll. Wurde dieselbe Angabe verschieden geändert, wählen Sie die richtige.
- **Doppelte Personen zusammenführen:** Beide Einträge stehen nebeneinander, bei Widersprüchen entscheiden Sie. Der Schritt lässt sich zurücknehmen.

## Verbessert

- Ein zweiter Start öffnet keine zweite App mehr, sondern holt das offene Fenster nach vorn. Bei der portablen Windows-Version konnte er bisher die laufende App beschädigen.
- Unter Linux erscheint das Symbol der App im Menü.

## Vor dem Umstieg

Beim ersten Start wird die Datenbank auf ein neues Format umgestellt, das Version 1.0.0 nicht mehr öffnen kann. **Erstellen Sie vorher in Version 1.0.0 eine Sicherung.** Umstieg und Rückweg stehen in `docs/Installation.md` unter „Von Version 1.0.0 umsteigen“.

Der Abgleich funktioniert erst, wenn alle beteiligten Computer Version 2.0.0 haben.

## Pakete

| System | Datei |
|---|---|
| Windows, Installation (empfohlen) | `Ancestry Bonsai Setup 2.0.0.exe` |
| Windows, portabel | `Ancestry Bonsai 2.0.0.exe` |
| Mac mit Apple-Chip (M1 oder neuer) | `Ancestry Bonsai-2.0.0-arm64.dmg` |
| Ubuntu, Debian | `ancestry-bonsai_2.0.0_amd64.deb` |
| Linux, ohne Installation | `Ancestry Bonsai-2.0.0.AppImage` |

Für Macs mit Intel-Prozessor gibt es kein fertiges Paket. Es lässt sich dort selbst bauen, siehe `docs/Installation.md`.

## Hinweise

- Bilddateien und Einstellungen werden nicht abgeglichen.
- Der Abgleich ersetzt keine Sicherung, denn auch ein Löschen wird übertragen.
- Die Pakete sind nicht mit einem gekauften Zertifikat signiert. Windows zeigt deshalb beim ersten Start eine Warnung; macOS kann den ersten Start blockieren. Was dann hilft, steht in `docs/Installation.md`.
- Unter Ubuntu 24.04 startet das AppImage ohne den Prozessschutz von Chromium. Verwenden Sie dort das `.deb`.
- Der Abgleich ist zwischen Windows und Mac über OneDrive erprobt. Google Drive und andere Dienste sind nicht geprüft.
- Das Windows-Setup wurde nicht ausgeführt, nur sein Inhalt geprüft. Die Linux-Pakete liefen in der Linux-Umgebung von Windows (WSL), eine Testversion auch im Ubuntu-Desktop.
- Der Betrieb mit Docker ist für Version 2.1 vorgesehen.

## Prüfsummen (SHA-256)

```
883b4cbaf68553447ae3bbce2588718e52ba9758645ffd4e516a9a810db9ea1b  Ancestry Bonsai 2.0.0.exe
e80242232804bcb5e4b7c78636f37a466fb19f075b798c2774008085dbcff842  Ancestry Bonsai Setup 2.0.0.exe
c7bd30988c3faa42da96284a4140fd10efaa28af346b8ad213332ce23709f9bf  ancestry-bonsai_2.0.0_amd64.deb
495d3ff993d54902b07df3a9c75b1df5a6e96ed3c99d6873f65135fe913b49eb  Ancestry Bonsai-2.0.0.AppImage
d87b98d07c88f75db38d677f6845a73d8b7b8e34c05c571047cb816c0f70faf1  Ancestry Bonsai-2.0.0-arm64.dmg
```
