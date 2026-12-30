# Bilder sichern, ähnliche Namen finden, Bestand prüfen: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Die nächste Version sichert Bilder mit, findet Personen trotz anderer Schreibweise und zeigt unstimmige Angaben im ganzen Bestand.

**Aufbau:** Bilder kommen in einen Ordner neben der Sicherung, die `.abk`-Datei bekommt nur eine Liste dazu. Suche und Prüfung sind reine Berechnungen in `src/shared` und laufen in der Oberfläche. Der Aufbau der Datenbank bleibt gleich.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`, Electron 45, `adm-zip`

**Entwurf:** [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md), Nr. 1 bis 3, freigegeben am 30.12.2026. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Eigener Branch `bilder-suche-pruefung` in einem eigenen Worktree neben dem Projektordner. Entwurf und Plan sind im Hauptordner noch nicht committet; sie werden dorthin kopiert und sind der erste Commit.
- Nur eigene Dateien namentlich committen. Kein Push, kein Merge ohne Auftrag.
- Keine neue Abhängigkeit, kein neuer Aufbau der Datenbank, `formatVersion` bleibt 1.
- `person-match-names.ts` und das Verhalten von `filterPeople` bleiben unverändert.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten, nie mit der installierten App oder dem echten Server.
- Nach jeder Aufgabe bestehen die genannten Tests und beide Typprüfungen (`npx tsc --noEmit -p tsconfig.node.json` und `-p tsconfig.web.json`).

## Festlegungen dieses Plans

Die ersten vier weichen vom Entwurf ab oder ergänzen ihn.

| Punkt | Festlegung | Grund |
|---|---|---|
| Name der neuen Seite | **Bestand prüfen** statt „Angaben prüfen“ | So heißt schon die Seite für Widersprüche beim Geräteabgleich |
| Ort wiederhergestellter Bilder | fester Ordner `Wiederhergestellte Bilder` neben der Datenbank; die App sucht dort immer zusätzlich. Der eingestellte Medienordner bleibt, wie er ist | funktioniert auch auf einem USB-Stick mit wechselndem Laufwerksbuchstaben |
| Was wiederhergestellt wird | nur Bilder, die nicht schon mit gleichem Inhalt zu finden sind | sonst läge auf demselben Computer alles doppelt |
| Server beim Wiederherstellen | holt fehlende Bilder selbst aus `BACKUP_DIR` | von Hand ließen sich gleichnamige Bilder nicht zuordnen |
| Suchreihenfolge für ein Bild | eigener vollständiger Pfad, wiederhergestelltes Bild, Medienordner | was der Benutzer selbst geändert hat, geht vor |
| Kopieren scheitert | Die Sicherung des Stammbaums entsteht trotzdem und nennt das Problem | ein voller Datenträger darf nicht jede Sicherung verhindern |
| Umzug des Datenordners | nimmt den Ordner `Wiederhergestellte Bilder` als Kopie mit | sonst wären die Bilder danach verschwunden |
| Ausgeblendete Hinweise | in `AppSettings.checkedHints`, höchstens 2.000, ohne Namen und Daten | wird auf dem Server schon je Konto gespeichert |

## Worauf die Prüfung am Ende achten soll

1. Zwei Bilder heißen `foto.jpg` und unterscheiden sich: Beide erscheinen nach dem Wiederherstellen bei der richtigen Person (Aufgaben 1 und 2).
2. Eine fremde `.abk`-Datei nennt in der Liste `../autostart.exe`: Es entsteht keine Datei außerhalb des Zielordners (Aufgabe 2).
3. Der USB-Stick ist beim Kopieren voll: Die Sicherung ist trotzdem gültig, und die App sagt, dass Bilder fehlen (Aufgaben 1 und 3).
4. Große Bildmengen auf dem Server: Der Stammbaum bleibt während der täglichen Sicherung bedienbar (Aufgabe 4).
5. Bestände mit eigener Zeitrechnung oder Daten vor Christus lösen keine falschen Hinweise aus (Aufgabe 7).

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/main/media-files.ts` | eine gemeinsame Suche nach der Datei eines Mediums |
| `src/main/media-backup.ts` (neu, mit Test) | Bilder in den Ordner kopieren und daraus zurückholen |
| `src/main/backup-service.ts`, `backup-format.ts` | Liste ins Archiv schreiben und lesen |
| `src/main/index.ts`, `data-location.ts`, `src/shared/api.ts`, `types.ts` | Desktop-App |
| `src/renderer/src/BackupPanel.tsx`, `App.tsx` | Auswahl und Ergebnis |
| `src/server/tree.ts` | tägliche Sicherung und Wiederherstellen |
| `src/shared/similar-names.ts` (neu, mit Test) | ähnliche Schreibweisen |
| `src/renderer/src/useSimilar.ts` (neu), `PersonSearch.tsx`, `PersonPicker.tsx`, `PeoplePage.tsx`, `MergePage.tsx` | Anzeige ähnlicher Treffer |
| `src/shared/people-check.ts` (neu, mit Test), `date-check.ts`, `settings.ts` | Regeln und ausgeblendete Hinweise |
| `src/renderer/src/CheckPage.tsx` (neu), `App.tsx`, `styles.css` | Seite „Bestand prüfen“ |
| `HelpPage.tsx`, `docs/` | Unterlagen |

---

### Aufgabe 1: Bilder in einen Ordner sichern

**Dateien:** `src/main/media-files.ts`; neu `src/main/media-backup.ts`, `media-backup.test.ts`

**Liefert:**

```ts
// media-files.ts
export interface MediaPlaces {
  folder?: string
  /** Allein „folder“ und „restored“ zählen; für den Server. */
  onlyFolder?: boolean
  /** Ordner mit wiederhergestellten Bildern und ihrer Liste. */
  restored?: string
}
export type FoundFile = { path: string; size: number } | { problem: string }
export function findMediaFile(medium: { id: string; file: string }, places: MediaPlaces): Promise<FoundFile>
export function readPicture(medium: { id: string; file: string }, places: MediaPlaces, maxBytes?: number): Promise<Picture>
export function previewMedia(medium: { id: string; file: string }, places: MediaPlaces): Promise<MediaPreview>

// media-backup.ts
export const pictureFolderName = 'Ancestry Bonsai Bilder'
export const restoredFolderName = 'Wiederhergestellte Bilder'
export const pictureListName = 'bilder.json'
export interface PictureEntry { mediaId: string; file: string; name: string; size: number; sha256: string }
export interface PictureList { format: 1; pictures: PictureEntry[] }
export interface StoredPictures { list: PictureList; missing: string[]; problem?: string }
export type FindFile = (medium: { id: string; file: string }) => Promise<FoundFile>
/** Kopiert jede gefundene Datei einmal; „missing“ nennt die Titel der übrigen Medien. */
export function storePictures(media: Array<Pick<Media, 'id' | 'title' | 'file'>>, find: FindFile, folder: string): Promise<StoredPictures>
```

- [ ] **Schritt 1: Tests in `media-backup.test.ts` schreiben**, mit Dateien in einem Temp-Ordner:

```ts
it('sichert gleichnamige Dateien mit verschiedenem Inhalt getrennt', async () => {
  // a/foto.jpg = 'eins', b/foto.jpg = 'zwei', b/FOTO.JPG gehört zu einem dritten Medium mit Inhalt 'eins'
  expect(list.pictures.map(({ name }) => name)).toEqual(['foto.jpg', 'foto (2).jpg', 'foto.jpg'])
})
it('kopiert beim zweiten Mal nichts erneut', async () => {
  // Änderungszeit der Zieldatei vor und nach dem zweiten Lauf ist gleich, die Liste ebenso
})
it('nennt fehlende Dateien und solche im Netzwerk oder Internet', async () => {
  // '//rechner/bild.jpg', 'https://example.org/bild.jpg' und 'fehlt.jpg'
  expect(missing).toEqual(['Netz', 'Web', 'Weg'])
  expect(list.pictures).toEqual([])
})
it('macht Namen auf jedem System brauchbar', async () => {
  // storedName ist exportiert
  expect(['a:b?.jpg', 'CON.png', 'ende. ', ''].map(storedName)).toEqual(['a_b_.jpg', '_CON.png', 'ende', 'Datei'])
})
it('meldet einen Fehler beim Schreiben, ohne abzubrechen', async () => {
  // „folder“ ist eine vorhandene Datei statt eines Ordners
  expect(problem).toBe('Die Bilder konnten nicht vollständig gesichert werden. Ist genug Platz frei?')
  expect(list.pictures).toEqual([])
})
```

  Dazu in `media.test.ts`: die vorhandenen Fälle auf die neue Signatur umstellen, ohne ihre Erwartungen zu ändern. Neuer Fall: Liegt im Ordner `restored` eine Liste mit passender Kennung **und** passendem `file`, gewinnt dieses Bild gegen den Medienordner und verliert gegen den eigenen vollständigen Pfad. Stimmt `file` nicht mehr, zählt der Eintrag nicht.
- [ ] **Schritt 2:** `npx vitest run src/main/media-backup.test.ts src/main/media.test.ts` schlägt fehl.
- [ ] **Schritt 3: `findMediaFile` umsetzen** aus dem vorhandenen Ablauf von `readPicture`. Die Meldungen zu Netzwerk, Internet und „nicht gefunden“ bleiben wörtlich gleich. `readPicture` benutzt sie und prüft danach Größe und Bildtyp wie bisher. Aufrufer in `index.ts` und `tree.ts` anpassen.
- [ ] **Schritt 4: `storePictures` umsetzen.** Prüfsumme beim Lesen als Datenstrom bilden, nie die ganze Datei laden. Ein vorhandener Name wird wiederverwendet, wenn Größe und Prüfsumme gleich sind, sonst folgt ` (2)`, ` (3)` vor der Endung; Groß- und Kleinschreibung zählt nicht als Unterschied. Erst als `name.teil` schreiben, dann umbenennen. Beim ersten Schreibfehler aufhören und `problem` setzen; schon kopierte Bilder bleiben in der Liste.
- [ ] **Schritt 5:** Beide Testdateien und `npx vitest run src/server` bestehen.
- [ ] **Schritt 6: Commit** `Copy the files of all media next to a backup`

### Aufgabe 2: Liste in der Sicherung, Bilder zurückholen

**Dateien:** `backup-format.ts`, `backup-service.ts`, `backup-service.test.ts`, `media-backup.ts`, `media-backup.test.ts`

**Benutzt:** `PictureList`, `FindFile`, `pictureListName`, `restoredFolderName`

**Liefert:**

```ts
// backup-service.ts
export function createBackup(database: Database.Database, archivePath: string, pictures?: PictureList): Promise<BackupReport>
/** Fehlt bei älteren Sicherungen; eine unbrauchbare Liste ist ein Fehler. */
export function readPictureList(archivePath: string): PictureList | undefined

// media-backup.ts
export function assertPictureList(input: unknown): asserts input is PictureList
/** Holt nur, was „find“ nicht schon mit gleichem Inhalt findet; „missing“ zählt fehlende und beschädigte. */
export function restorePictures(list: PictureList, source: string, target: string, find: FindFile): Promise<{ restored: number; missing: number }>
```

- [ ] **Schritt 1: Tests schreiben.**
  - Mit Liste enthält das Archiv `bilder.json`, `manifest.json` hat weiter `formatVersion` 1, und `readZip` aus `src/mobile/zip.ts` liest Manifest und Datenbank daraus. `validateAndRestore` nimmt es an.
  - Ohne Liste enthält das Archiv genau die zwei bisherigen Einträge; `readPictureList` liefert `undefined`.
  - `assertPictureList` lehnt die Namen `../x.jpg`, `a/b.jpg`, `a\\b.jpg`, `C:x.jpg`, `..` und den leeren Namen ab, ebenso eine Prüfsumme, die nicht aus 64 Hexadezimalzeichen besteht. Meldung: „Die Liste der Bilder in dieser Sicherung ist unbrauchbar.“
  - Hin und zurück mit den zwei verschiedenen `foto.jpg` aus Aufgabe 1: Danach liefert `findMediaFile` mit `restored` für jedes Medium den richtigen Inhalt.
  - Findet `find` die Datei schon mit gleichem Inhalt, bleibt `restored` 0 und der Zielordner entsteht nicht. Findet es unter dem Pfad etwas anderes, wird das gesicherte Bild geholt.
  - Eine veränderte Datei im Bilderordner zählt als `missing` und wird nicht übernommen.
  - Zweites Wiederherstellen ergänzt die Liste im Zielordner; der Eintrag einer Kennung wird ersetzt, andere bleiben, keine Datei wird überschrieben.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen.** `buildArchive` bekommt die Liste als dritten Eintrag. `restorePictures` nutzt für Namen und Kopieren dieselben Hilfen wie `storePictures` und schreibt `bilder.json` zuletzt, über eine Zwischendatei. Ist diese Liste im Zielordner unlesbar, beginnt sie neu; die Bilder dort bleiben.
- [ ] **Schritt 4:** `npx vitest run src/main/backup-service.test.ts src/main/media-backup.test.ts src/mobile` und `npm run test:mobile` bestehen.
- [ ] **Schritt 5: Commit** `List the saved pictures in the backup and bring them back`

### Aufgabe 3: Desktop-App und Seite „Sicherung“

**Dateien:** `src/main/index.ts`, `data-location.ts`, `data-location.test.ts`, `src/shared/api.ts`, `types.ts`, `BackupPanel.tsx`, `App.tsx`, `server-api.ts`, `mobile-api.ts`, `pages.test.tsx`

**Liefert:**

```ts
// types.ts
export interface BackupReport { /* wie bisher, dazu: */ pictures?: { saved: number; missing: string[]; problem?: string } }
export interface RestoreReport { people: number; createdAt: string; pictures?: { restored: number; missing: number } | 'skipped' | 'failed' }
// api.ts; Server und Android übergehen die Angabe
createBackup: (withPictures = false): Promise<BackupReport | null>
restoreBackup: (): Promise<RestoreReport | null>
// BackupPanel, zusätzlich
mediaCount: number
/** Nur Android: neue Fotos, die der Server noch nicht hat. */
waitingPhotos?: number
// data-location.ts
/** Kopiert die wiederhergestellten Bilder in den neuen Datenordner; ohne solche geschieht nichts. */
export function copyRestoredPictures(fromFolder: string, toFolder: string): Promise<void>
```

- [ ] **Schritt 1: Tests schreiben.**
  - `BackupPanel` auf dem Desktop mit `mediaCount` 3 zeigt das angekreuzte Feld „Bilder und Dokumente mitsichern“; mit 0 fehlt es; auf dem Server und unter Android fehlt es immer.
  - Der Text „Bilddateien sind nicht enthalten“ steht nur noch auf dem Server und unter Android. Unter Android mit `waitingPhotos` 2 steht zusätzlich „2 neue Fotos hat Ihr Server noch nicht. Sie stehen in keiner Sicherung.“
  - `BackupPanel` steht weiter in der Liste der Seiten, die mit `attack` geprüft werden; die Ergebnisanzeige ist dafür eine eigene Komponente `BackupResult({ report })` mit `missing: [attack]`.
  - `copyRestoredPictures` kopiert Bilder und Liste und wirft bei einem Ziel, das nicht beschreibbar ist: „Die wiederhergestellten Bilder lassen sich nicht in diesen Ordner kopieren. Ist genug Platz frei?“
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Sichern.** Nach der Wahl der Datei zuerst `storePictures` in `Ancestry Bonsai Bilder` neben der Datei, dann `createBackup` mit der Liste. Ins Protokoll kommen nur Zahlen.
- [ ] **Schritt 4: Wiederherstellen.** Nach der Wahl der Datei die Liste lesen. Ist sie nicht leer und fehlt der Ordner daneben, fragt ein Dialog „Zu dieser Sicherung gehören Bilder. Wo liegt der Ordner ‚Ancestry Bonsai Bilder‘?“ mit **Ordner auswählen**, **Ohne Bilder fortfahren** und **Abbrechen**. Erst danach wird der Bestand ersetzt, zuletzt werden die Bilder geholt. Scheitert das, ist `pictures` gleich `'failed'`; der Stammbaum bleibt wiederhergestellt.
- [ ] **Schritt 5: Anzeige.** `media:preview` bekommt `restored`. Beim Verschieben des Datenordners läuft `copyRestoredPictures` vor `switchDatabase`, nicht beim Öffnen eines vorhandenen Stammbaums.
- [ ] **Schritt 6: Oberfläche.** Feld über den Knöpfen; während des Sicherns sind beide Knöpfe gesperrt und die Statuszeile zeigt „Sicherung läuft …“. Hinweis unter dem Feld: „Die Bilder kommen in den Ordner ‚Ancestry Bonsai Bilder‘ neben der Sicherung. Bewahren Sie beides zusammen auf.“ Ergebnis: „3 Bilder und Dokumente gesichert.“, bei fehlenden „2 nicht gefunden:“ mit den ersten 20 Titeln und „und 5 weitere“. `problem` steht als `field-error`. Statusmeldungen beim Wiederherstellen: „…, 3 Bilder zurückgeholt“, „…, 2 Bilder fehlen“, „…, ohne Bilder“, „…, aber die Bilder konnten nicht zurückgeholt werden“. `waitingPhotos` kommt in `App.tsx` aus `getOfflinePictures().waiting`, nur in der Android-App.
- [ ] **Schritt 7:** `npx vitest run src/main src/renderer src/shared` und beide Typprüfungen bestehen.
- [ ] **Schritt 8: Commit** `Save pictures with a backup in the desktop app`

### Aufgabe 4: Server

**Dateien:** `src/server/tree.ts`, `server.test.ts`

**Benutzt:** `storePictures`, `restorePictures`, `readPictureList`, `createBackup` mit Liste

- [ ] **Schritt 1: Tests in `server.test.ts` schreiben:**
  - Mit `BACKUP_DIR` und `MEDIA_DIR`: Nach dem Start liegen ein Bild aus `MEDIA_DIR` und ein Foto aus `fotos` in `BACKUP_DIR/Ancestry Bonsai Bilder`; die Sicherung des Tages enthält beide in ihrer Liste.
  - Ein Medium mit dem Pfad einer Datei außerhalb von `MEDIA_DIR` wird nicht kopiert.
  - Fehlt danach das Foto in `fotos` und wird die Sicherung über `backup:restore` eingespielt, zeigt `media:preview` es wieder. Ohne `BACKUP_DIR` gelingt das Wiederherstellen ebenfalls, nur ohne Bilder.
  - Während `storePictures` auf eine Datei wartet, antwortet `people:list`. Dazu wird `storePictures` im Test mit `vi.mock` angehalten.
  - Demo: Es entsteht kein Bilderordner, und `backup:create` im Browser enthält keine Liste.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen.**
  - Eine Methode `placesOf(file)` liefert die Orte: `fotos` für Fotos aus der App, sonst `MEDIA_DIR`, immer mit `onlyFolder` und `restored` gleich `DATA_DIR/Wiederhergestellte Bilder`; in der Demo ohne `restored`.
  - `backUpDaily` liest die Medien kurz in der Warteschlange, kopiert **außerhalb** davon und erstellt die Sicherung wieder darin. Ein zweiter Aufruf während des Kopierens tut nichts. `problem` kommt als Fehler ohne Dateinamen ins Protokoll.
  - `restore` holt nach dem Ersetzen fehlende Bilder aus `BACKUP_DIR`, ebenfalls außerhalb der Warteschlange und ohne die Antwort aufzuhalten.
- [ ] **Schritt 4:** `npx vitest run src/server` besteht.
- [ ] **Schritt 5: Commit** `Include pictures in the daily backup of the server`

### Aufgabe 5: Ähnliche Schreibweisen berechnen

**Dateien:** neu `src/shared/similar-names.ts`, `similar-names.test.ts`

**Benutzt:** `foldText`, `surnameKeys`, `givenNameKeys` aus `person-match-names.ts`; `filterPeople`

**Liefert:**

```ts
export const maxSimilar = 20
export type SimilarIndex = ReadonlyArray<{ person: Person; words: string[]; sounds: Set<string>; givenNames: Set<string>; text: string }>
export function buildSimilarIndex(people: Person[]): SimilarIndex
/** Ähnlichste zuerst, höchstens „maxSimilar“, ohne die genauen Treffer. */
export function findSimilar(index: SimilarIndex, query: string): Person[]
/** Vertauschte Nachbarn zählen als ein Fehler. */
export function editDistance(left: string, right: string): number
```

- [ ] **Schritt 1: Tests schreiben:**

```ts
it.each([
  ['Maier', 'Meyer'], ['Schmitt', 'Schmidt'], ['Mueller', 'Müller'], ['Hans', 'Johann'], ['Beutiln', 'Beutlin'],
  ['Hans Maier', 'Johann Meyer']
])('findet mit %s auch %s', (query, name) => { expect(namesFor(query)).toContain(name) })

it('ordnet nach der Zahl abweichender Buchstaben', () => {
  // Bestand: Mohr, Meyer
  expect(namesFor('Meier')).toEqual(['Meyer', 'Mohr'])
})
it.each([
  ['Ulm', 'Elm'],            // drei Buchstaben: kein Tippfehler erlaubt
  ['Maier 1850', 'Meyer, geboren 1851'],
  ['Meyer', 'Meyer'],        // genauer Treffer steht schon oben
  ['', 'Meyer'], ['1850', 'Meyer, geboren 1851']
])('lässt bei „%s“ %s weg', (query, name) => { expect(namesFor(query)).not.toContain(name) })

it.each([['abc', 'acb', 1], ['kitten', 'sitting', 3], ['', 'ab', 2]])('zählt %s und %s', (a, b, count) => {
  expect(editDistance(a, b)).toBe(count)
})
```

  Dazu: ein Treffer über einen weiteren Namen (Geburtsname) der Person; höchstens 20 Ergebnisse; Namen in kyrillischer Schrift werfen nicht. Der Bestand für 5.000 Personen wird in unter 1.000 ms aufgebaut und in unter 200 ms durchsucht. Das ist eine grobe Grenze; ein Versuch brauchte 49 ms und höchstens 9 ms.
- [ ] **Schritt 2:** `npx vitest run src/shared/similar-names.test.ts` schlägt fehl.
- [ ] **Schritt 3: Umsetzen.** Jedes Suchwort muss passen:
  - Enthält es eine Ziffer, muss es genau vorkommen (`text`, gebildet wie in `filterPeople`).
  - Sonst passt es, wenn es genau vorkommt, wenn ein Namenswort höchstens 1 Fehler (ab 4 Buchstaben) oder 2 Fehler (ab 8) hat, oder ab 4 Buchstaben bei gleichem Klang oder gleicher Vornamensform.
  - Gemessen wird auf Text aus `foldText`. Rang einer Person ist die Summe der kleinsten Fehlerzahl je Suchwort, bei Gleichstand nach `sortPeople(…, 'lastName')`.
- [ ] **Schritt 4:** Der Test besteht; `src/shared/person-match*.ts` ist unverändert.
- [ ] **Schritt 5: Commit** `Find people whose names are spelled similarly`

### Aufgabe 6: Ähnliche Treffer anzeigen

**Dateien:** neu `src/renderer/src/useSimilar.ts`; ändern `PersonSearch.tsx`, `PersonPicker.tsx`, `PeoplePage.tsx`, `MergePage.tsx`, `styles.css`, `pages.test.tsx`

**Liefert:**

```ts
/** Baut das Verzeichnis erst beim ersten Suchtext auf und behält es, solange „people“ gleich bleibt. */
export function useSimilar(people: Person[], query: string): Person[]
```

- [ ] **Schritt 1: Tests schreiben.** `renderToStaticMarkup` kann nichts eintippen; die Trefferliste wird deshalb als `SearchHits({ query, hits, similar, … })` herausgelöst und direkt geprüft.
  - Mit genauen und ähnlichen Treffern steht „Ähnlich geschrieben“ nach dem letzten genauen Treffer.
  - Ohne genaue, aber mit ähnlichen Treffern: „Keine genauen Treffer für „Maier“.“ Ohne beides wie bisher „Keine Treffer für „Maier“.“
  - `PeoplePage` mit dem Suchtext „Maier“ zeigt Meyer unter der Zwischenüberschrift „Ähnlich geschrieben“; die Zahl in der Überschrift zählt nur genaue Treffer.
  - Ist auf `PeoplePage` ein weiterer Filter gesetzt, etwa Geschlecht, gilt er auch für ähnliche Treffer.
  - Beide Listen stehen auch in der Prüfung mit `attack`.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen.**
  - Aufklappende Listen zeigen höchstens 8 Einträge: genaue zuerst, ähnliche füllen den Rest, aber immer mindestens 3, wenn es sie gibt.
  - Die Eingabetaste öffnet weiterhin nur einen einzelnen **genauen** Treffer, nie einen ähnlichen.
  - `PeoplePage`: ähnliche Treffer als zweite Tabelle derselben Art, ohne Blättern und auch dann, wenn es keine genauen gibt.
  - `MergePage`: nur bei eingegebenem Suchtext.
- [ ] **Schritt 4:** `npx vitest run src/renderer src/shared` und die Typprüfung bestehen.
- [ ] **Schritt 5: Commit** `Show similarly spelled names in every people search`

### Aufgabe 7: Regeln für den ganzen Bestand

**Dateien:** neu `src/shared/people-check.ts`, `people-check.test.ts`; ändern `date-check.ts`, `settings.ts`, `types.ts`, `relationship.test.ts`

**Liefert:**

```ts
// people-check.ts
export type HintGroup = 'impossible' | 'unlikely' | 'living' | 'gaps'
export interface Hint {
  /** Regel, Kennung der Person und Prüfwert der beteiligten Angaben; enthält keine Namen und Daten. */
  key: string
  group: HintGroup
  personId: string
  text: string
}
export function checkPeople(people: Person[], relationships: Relationship[], thisYear: number): Hint[]
// date-check.ts: „yearsBetween“ wird exportiert, sonst unverändert
// types.ts: AppSettings bekommt „checkedHints: string[]“
```

| Gruppe | Regel | Text |
|---|---|---|
| `impossible` | `dateProblem` für Geburt, Tod, weitere Ereignisse, Heirat, Scheidung | vorhandener Text, davor „Geburt: “, „Tod: “, „Ereignis: “, „Heirat: “, „Scheidung: “ |
| `impossible` | `lifeProblem`; `ageProblem`, beim Kind, mit Namen des Elternteils | vorhandene Texte |
| `unlikely` | Geburt bis Tod mehr als 110 Jahre | „Wäre 111 Jahre alt geworden.“ |
| `unlikely` | leibliche Mutter (`sex` gleich F) bei der Geburt älter als 55 | „Die Mutter (Name) wäre bei der Geburt etwa 56 Jahre alt gewesen.“ |
| `unlikely` | Geburtsjahr nach dem Todesjahr der leiblichen Mutter | „Geboren nach dem Tod der Mutter (Name).“ |
| `unlikely` | Heiratsjahr vor dem Geburtsjahr oder nach dem Todesjahr eines Partners, bei diesem | „Die Heirat läge vor der Geburt.“, „Die Heirat läge nach dem Tod.“ |
| `living` | kein Tod erfasst, nicht privat, Geburtsjahr von `thisYear − 110` bis `thisYear` | „Geboren 1950, kein Tod erfasst, nicht als privat gekennzeichnet.“ |
| `gaps` | keine Beziehung | „Ohne Beziehung zu anderen Personen.“ |
| `gaps` | `yearOf(birthDate)` fehlt | „Ohne Geburtsjahr.“ |

- [ ] **Schritt 1: Tests schreiben.**
  - Je Regel ein Fall auf der Grenze (kein Hinweis) und einer darüber: 110 und 111 Jahre, Mutter 55 und 56, Geburt im Todesjahr der Mutter und im Jahr danach, Heirat im Geburts- und Todesjahr und je ein Jahr daneben. `living` mit `thisYear` 2026: 1916 ja, 1915 nein.
  - „vor 1950“ löst keine Altersregel aus, zählt aber bei `living`. `44 v. Chr.` und „1980 D.Z.“ (eigene Zeitrechnung) lösen `living` nicht aus.
  - Adoptiv- und Pflegeeltern lösen keine Altersregel aus.
  - `key` ändert sich mit dem Geburtsdatum der Person oder der Mutter, nicht mit Notizen, und enthält weder Namen noch Jahreszahl der Angabe.
  - `normalizeSettings`: Fehlt `checkedHints` oder ist es keine Liste, gilt `[]`; fremde Werte fallen weg; von mehr als 2.000 bleiben die letzten 2.000.
  - 5.000 erfundene Personen in unter 1.000 ms.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen.** Personen einmal in eine Map legen. Für `living` zählt ein Jahr nur, wenn nach der Datumsangabe kein weiterer Text folgt. Der Prüfwert ist ein kurzer, nicht umkehrbarer Zahlenwert wie `hashOf` in `src/mobile/pictures.ts`.
- [ ] **Schritt 4:** `npx vitest run src/shared src/main src/server` besteht, auch die Weitergabe der Einstellungen an ein Handy in `server-phone.test.ts`.
- [ ] **Schritt 5: Commit** `Check all people for impossible and unlikely details`

### Aufgabe 8: Seite „Bestand prüfen“

**Dateien:** neu `src/renderer/src/CheckPage.tsx`; ändern `App.tsx`, `PeoplePage.tsx`, `styles.css`, `pages.test.tsx`

**Muster:** `DeletedPage` für Liste, Eintrag und Blättern, `HelpPage` für aufklappbare Karten.

**Liefert:**

```ts
interface CheckPageProps {
  people: Person[]
  relationships: Relationship[]
  checked: string[]
  onChecked: (keys: string[]) => void
  onOpen: (personId: string) => void
}
// PeoplePage, zusätzlich: onCheck?: () => void
```

- [ ] **Schritt 1: Tests schreiben.**
  - Überschrift `h2` „Bestand prüfen (n)“ zählt die sichtbaren Hinweise ohne „Lücken“. Gruppen in dieser Reihenfolge: „Unmögliche Angaben“, „Unwahrscheinliche Angaben“, „Vielleicht noch lebend und nicht privat“, „Lücken“, je mit Zahl; leere Gruppen fehlen.
  - „Lücken“ ist zugeklappt, die übrigen sind offen.
  - Je Eintrag: Name als Knopf zum Öffnen, Lebensdaten, Text und **Ist in Ordnung** mit `aria-label` „Name: Ist in Ordnung“.
  - Ausgeblendete fehlen; darunter steht „3 Hinweise ausgeblendet.“ mit dem Knopf **Wieder zeigen**. Keys, die es nicht mehr gibt, zählen nicht mit.
  - Ohne Hinweise: „Keine Auffälligkeiten gefunden.“ Bei `living` steht dazu: „Kennzeichnen Sie lebende Personen als privat, bevor Sie den Stammbaum freigeben.“
  - `PeoplePage` zeigt **Bestand prüfen** nur mit `onCheck`, zum Bearbeiten berechtigt und mit mindestens einer Person.
  - Die Seite steht in der Prüfung mit `attack`.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen.** Je Gruppe `details.card` mit eigenem `Pager`, 25 Einträge je Seite. Neue Ansicht `{ page: 'check' }`, aktives Menü „Personen“. Sie bekommt `people` und `relationships`, also ohne in der App ausgeblendete private Personen. Aufgeklappte Gruppen und Seitenzahlen bleiben nach „← Zurück“ erhalten.
- [ ] **Schritt 4: Ausblenden speichern.** Über `saveSettings` und `applySettings`, mit den Meldungen „Hinweis ausgeblendet“ und „Ausgeblendete Hinweise werden wieder gezeigt“. **Wieder zeigen** leert die Liste. Scheitert das Speichern, bleibt der Hinweis stehen.
- [ ] **Schritt 5:** `npx vitest run src/renderer` und die Typprüfung bestehen.
- [ ] **Schritt 6: Commit** `Add a page that lists questionable details`

### Aufgabe 9: Unterlagen

**Dateien:** `HelpPage.tsx`, `pages.test.tsx`, `docs/Bedienungsanleitung.md`, `docs/Docker.md`, `docs/Installation.md`, `Requirement.md`, `README.md`

- [ ] **Schritt 1: Bedienungsanleitung.** „Personen finden“: ähnliche Schreibweisen. Neuer Abschnitt „Bestand prüfen“ nach „Doppelte Personen zusammenführen“. „Sichern und wiederherstellen“: Bilderordner, fehlende Bilder, Wiederherstellen auf einem anderen Computer; Bilder, die nur auf dem Server liegen, sind nicht dabei.
- [ ] **Schritt 2: Docker.md und Installation.md.** Tägliche Sicherung mit Bildern, Platzbedarf in `BACKUP_DIR`, Wiederherstellen mit und ohne diesen Ordner. In `Installation.md` den Hinweis „Bilder sind in der Sicherung nicht enthalten“ ersetzen.
- [ ] **Schritt 3: Hilfe.** „Daten sichern“ je nach Ort anpassen; Test: Auf dem Desktop nennt das Thema den Ordner, auf dem Server nicht.
- [ ] **Schritt 4: `Requirement.md` und README** um die drei Funktionen ergänzen, ohne Versionsnummer.
- [ ] **Schritt 5:** `npx vitest run src/renderer` besteht; `grep -rn "Bilddateien sind nicht enthalten" docs README.md` findet nur Stellen, die noch stimmen.
- [ ] **Schritt 6: Commit** `Document picture backups, similar names and the check page`

### Aufgabe 10: Im Ganzen prüfen

**Dateien:** `docs/Testdokumentation.md`, `docs/Konzept-Naechste-Funktionen.md`

- [ ] **Schritt 1:** `npm test`, `npm run build` und `npm run build:server` bestehen, ungestört und nacheinander.
- [ ] **Schritt 2: Sichern in der gebauten Desktop-App** mit eigenem Datenordner und erfundenen Bildern: zwei gleichnamige, ein PDF, ein fehlendes. Wiederherstellen in einen zweiten, leeren Datenordner, nachdem die Originale umbenannt sind. Alle Bilder erscheinen bei der richtigen Person.
- [ ] **Schritt 3: Ältere Version.** Die Sicherung aus Schritt 2 mit den Quelltexten von `v2.5.0` in einem eigenen Worktree wiederherstellen: gleiche Personenzahl, kein Fehler. Umgekehrt nimmt die neue Fassung eine Sicherung aus 2.5.0 an.
- [ ] **Schritt 4: Server** lokal mit `BACKUP_DIR` und `MEDIA_DIR`: tägliche Sicherung, Verlust eines Fotos, Wiederherstellen. Der Docker-Test im Homelab braucht ein eigenes Ja.
- [ ] **Schritt 5: Suche und Prüfung** mit den drei Beispielstammbäumen ansehen, bei 1280 × 800 und 375 × 800, auch nur mit der Tastatur. Jeden Hinweis unter „Unmögliche Angaben“ und „Unwahrscheinliche Angaben“ stichprobenartig am Stammbaum nachprüfen, je Beispiel mindestens fünf, sofern vorhanden.
- [ ] **Schritt 6: Gegen die Muster und „Worauf die Prüfung am Ende achten soll“ prüfen,** durch jemanden, der den Code nicht geschrieben hat.
- [ ] **Schritt 7: Mit dem Benutzer:** eine Sicherung des echten Stammbaums mit Bildern auf einen USB-Stick und ein Blick auf „Bestand prüfen“.
- [ ] **Schritt 8: Ergebnisse eintragen,** auch was nicht geprüft ist, und den Status des Entwurfs anpassen.
- [ ] **Schritt 9: Commit** `Record the checks of picture backups, search and the check page`

**Halt:** Merge nach `main`, Push zu Gitea, neue Versionsnummer, Pakete, Server, Demo und GitHub brauchen je ein eigenes Ja.

**Rückweg:** Datenbank und Sicherungsformat bleiben verträglich. Der vorige Stand läuft mit denselben Daten weiter; er sieht nur die wiederhergestellten Bilder nicht, und beim Speichern von Einstellungen vergisst er die ausgeblendeten Hinweise.
