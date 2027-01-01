# Bilder im Browser hochladen: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Status: am 01.01.2027 freigegeben. Die Aufgaben 1 bis 5 sind gebaut und seit 2.13.0 enthalten; offene Prüfungen stehen in der Testdokumentation. Ergebnisse: [Testdokumentation](Testdokumentation.md#bilder-im-browser-hochladen).**

**Ziel:** Auf dem Server lässt sich ein Bild im Browser anhängen, und die verbundene Desktop-App zeigt Bilder, die nur auf dem Server liegen.

**Aufbau:** Der Weg der Android-App wird wiederverwendet: neu zeichnen (`cleanPhoto`), ablegen im Ordner `fotos` (`storePhoto`), `MediaForm` mit `addPhoto`. Die Desktop-App holt fehlende Bilder mit `loadPicture` und merkt sie sich wie das Handy. Keine Änderung an der Datenbank, keine neue Abhängigkeit.

**Technik:** React 19, TypeScript 7, Electron 45, Node, Vitest 5

**Entwurf:** [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md#4-bilder-im-browser-hochladen), Nr. 4. Er gilt, wo dieser Plan schweigt.

## Seit dem Konzept geändert

| Was | Folge |
|---|---|
| Seit 2.12.0 steht **Medium hinzufügen** auch bei Beleg, Quelle und Ereignis. Es ist dasselbe Formular. | Hochladen erscheint dort ohne eigenen Code; **Person markieren** geht auch auf hochgeladenen Bildern. |
| Seit 2.6.0 kopiert die tägliche Sicherung des Servers die Bilder aus `fotos` mit. | Hochgeladene Bilder sind gesichert, sofern `BACKUP_DIR` gesetzt ist. Nichts zu bauen. |

Beim Lesen des Codes aufgefallen:

| Befund | Folge |
|---|---|
| Der Server prüft bei einem Foto nur, ob es ein JPEG ist. Regel 2 (Standort ablehnen) gibt es noch nicht, auch nicht für das Handy. | Aufgabe 1 |
| Eine Prüfung des freien Speicherplatzes (Regel 6) gibt es nicht, nur die Meldung, wenn er schon voll ist. | Aufgabe 1 |
| `cleanPhoto` liegt bei den Teilen des Handys und muss umziehen, damit der Browser es nutzen kann. | Aufgabe 2 |
| `loadPicture` kennt auch die Desktop-App, ruft es aber nie auf; die Meldungen nennen nur die Android-App. | Aufgabe 4 |

## Grenzen

- **In der Desktop-App wird weiterhin nichts hochgeladen.** **Datei auswählen** merkt sich nur den Pfad auf Ihrem Computer. Ein Bild kommt auf den Server über den Browser oder die Android-App.
- Wer über einen Cloud-Ordner abgleicht, bekommt keine Bilder vom Server.
- Nur Bilder, keine PDF-Dateien. TIFF und HEIC liest nicht jeder Browser; dann kommt eine Meldung.

## Regeln für alle Aufgaben

- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und Bildern in Wegwerf-Ordnern.
- Commit auf einem eigenen Branch. Push, Version, Server und echte Geräte nur nach eigenem Auftrag.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Knopf | **Bild auswählen**, ein Knopf. Auf dem Handy bietet der Browser dabei selbst die Kamera an. Nicht in der Demo. | Konzept |
| Übertragung | beim **Speichern**, als eine Anfrage: erste Zeile die Angaben zum Medium als JSON, danach das Bild. Höchstens 20 MB. | Notizen passen nicht verlässlich in Kopfzeilen. |
| Rolle | neuer Kanal `media:add-photo` für **Bearbeiten** und **Verwalten**; Demo und **Ansehen** werden abgelehnt. | Regel 5 |
| Gleichzeitige Änderungen | wie jede Änderung: Auf veraltetem Stand lehnt der Server ab. Ging nur die Antwort verloren, lädt die Seite neu, und das Bild steht schon unter **Medium** zur Auswahl. | kein zweites Bild aus Versehen |
| Angaben im Bild | Der Server lehnt Abschnitte APP1 bis APP15 (außer dem Farbprofil), Kommentare und Daten hinter dem Bildende ab. Gilt für Browser und Handy. | Regel 2 |
| Wenig Platz | Neue Bilder werden abgelehnt, wenn danach weniger als 500 MB frei wären. | Regel 6; die Zahl ist meine Festlegung. |
| Desktop: wann holen | nur wenn das Bild auf dem Computer fehlt und die App direkt mit dem Server verbunden ist | Konzept, Schritt 2 |
| Desktop: wo behalten | unverkleinert im Datenordner unter `Bilder vom Server`. Kopien zu gelöschten oder geänderten Medien verschwinden beim nächsten Start. | wie auf dem Handy |
| Desktop: Sicherung | Diese Kopien kommen **nicht** in die Sicherung; der Server hat die Originale. | wie auf dem Handy |

## Worauf die Prüfung am Ende achten soll

1. Ein Bild mit Standort im Browser gewählt: Die Datei auf dem Server enthält keinen (Aufgaben 1 und 2).
2. Ein hochkant aufgenommenes Foto steht richtig herum (Aufgabe 2).
3. Firefox und Safari erzeugen ein JPEG, das die neue Prüfung annimmt (Aufgabe 2).
4. Ein Foto aus der bisherigen Android-App wird weiter angenommen (Aufgabe 1).
5. Server nicht erreichbar: Die Desktop-App bleibt bedienbar und sagt, warum das Bild fehlt (Aufgabe 4).

---

## Schritt 1: Hochladen im Browser

### Aufgabe 1: Server nimmt Bilder an

**Dateien:** `src/server/photos.ts`, `server.ts`, `tree.ts`, `src/shared/roles.ts`; neu `src/shared/jpeg.ts`, `jpeg.test.ts`; `server-pictures.test.ts`, `server-roles.test.ts`

```ts
/** Nennt, was an Angaben noch im JPEG steckt; undefined, wenn es sauber ist. */
export function extraDataIn(jpeg: Uint8Array): string | undefined
```

`storePhoto` lehnt damit und bei zu wenig Platz ab. `server.ts` liest für `media:add-photo` die Anfrage als Bytes und reicht sie an `tree.answer` weiter; so gelten Reihenfolge, Stand und Abgleich wie bei jeder Änderung. Scheitert das Anlegen des Mediums, wird die Datei wieder gelöscht.

- [x] **Schritt 1: Tests:** JPEG mit Exif, XMP, Kommentar und angehängten Daten abgelehnt, mit JFIF und Farbprofil angenommen; Rollen, Demo, Besucher; zu groß; zu wenig Platz (507); veralteter Stand (409) legt nichts ab; Datei liegt in `fotos`, Medium zeigt darauf.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 2: Browser

**Dateien:** neu `src/renderer/src/clean-photo.ts` (aus `src/mobile/photos.ts`); `server-api.ts`, `Media.tsx`, `permissions.ts` (statt `media-context.ts`, damit auch die Liste an der Person es sieht), `App.tsx`, `pages.test.tsx`, `server-api.test.ts`

`addPhoto(media, photo)` behält seine Form; `server-api.ts` zeichnet das Bild neu und schickt es. Die Auswahl nutzt `chooseFile('gallery')`, Vorschau und Titelvorschlag sind die der Android-App.

- [ ] **Schritt 1** (nur Chromium geprüft): In Chrome, Firefox und Safari nachsehen, welche Abschnitte das neu gezeichnete JPEG enthält; die Regel aus Aufgabe 1 daran anpassen.
- [x] **Schritt 2: Tests:** Knopf im Browser, nicht in Demo und Desktop; die Anfrage beim Speichern. Speichern an Person, Beleg, Quelle und Ereignis, **Ansehen** und der Fehlerfall sind von Hand in Chromium geprüft, nicht als Test (die Tests können nicht klicken).
- [x] **Schritt 3:** umsetzen.

### Aufgabe 3: Schritt 1 prüfen

- [x] Im Browser gegen einen Wegwerf-Server bei 375, 900 und 1280 Pixeln; erfundenes Foto mit Standort, hochkant und sehr groß; danach auf dem Server die Datei prüfen und die tägliche Sicherung ansehen.
- [x] Fassung für das Handy bauen.
- [x] Kamera und Galerie in der Testausgabe (01.01.2027 auf dem Pixel bestanden).

## Schritt 2: Bilder vom Server in der Desktop-App

### Aufgabe 4: Holen und behalten

**Dateien:** `src/mobile/pictures.ts` nach `src/main/picture-cache.ts` (Handy importiert von dort); `src/main/index.ts`, `sync-service.ts`; neu ein Ordnerspeicher mit der Form `PictureStore`; `picture-cache.test.ts`, `picture-folder.ts` (Ordnerspeicher, nur Desktop), `server-phone.test.ts`

`media:preview` sucht wie bisher auf dem Computer. Nur wenn dort nichts liegt und der Abgleich über den Server läuft, fragt es den Zwischenspeicher, der mit `loadPicture` holt. Ohne `shrink`, damit das Bild bleibt, wie es ist.

- [x] **Schritt 1: Tests:** eigene Datei gewinnt; Holen und zweites Mal ohne Server; ohne direkte Verbindung unverändert; Server nicht erreichbar; über 20 MB; Aufräumen, ohne fremde Dateien anzufassen; Handy-Tests grün. Ein zu alter Server hat keinen eigenen Test; die Meldung dafür gab es schon.
- [x] **Schritt 2:** umsetzen und die Meldungen von `loadPicture` ohne „Android-App“ formulieren.

### Aufgabe 5: Prüfen und beschreiben

- [x] Desktop-App mit Wegwerf-Ordner gegen einen Wegwerf-Server: „Fertig, wenn“ aus dem Konzept.
- [x] Alle Tests, beide Typprüfungen, beide Builds, Fassung für das Handy.
- [x] `Docker.md` (dort steht „kein Hochladen im Browser“), Bedienungsanleitung, Hilfe, README, Testdokumentation, Status im Konzept.
- [x] Veraltetes berichtigen: „in keiner Version“ in `Konzept-Forschung.md`, `Plan-Datenbankversion.md` und `Plan-Medienbelege.md`; erledigte Punkte bei Medien an Belegen unter „Offene Prüfungen“.
- [ ] **Offen danach, je nur mit eigenem Auftrag:** Safari auf dem iPhone, großes Bild hinter dem Reverse Proxy, Server und Desktop-Paket.

Ausliefern: Schritt 1 mit einem Update des Servers, Schritt 2 braucht ein neues Desktop-Paket.
