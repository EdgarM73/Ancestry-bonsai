# Mehrere Personen auf einmal als privat kennzeichnen: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** In „Bestand prüfen“ lassen sich vielleicht noch lebende Personen gesammelt als privat kennzeichnen und die Kennzeichnung wieder zurücknehmen.

**Aufbau:** Eine neue Anfrage ändert die Kennzeichnung vieler Personen in einem Schritt. Eine neue Regel in `people-check.ts` liefert die zweite Gruppe. Die Auswahl liegt als reine Berechnung neben der Seite, damit sie sich ohne Browser testen lässt.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`, `better-sqlite3`

**Entwurf:** [Konzept-Privat-kennzeichnen.md](Konzept-Privat-kennzeichnen.md), freigegeben am 30.12.2026 mit beiden Gruppen. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Eigener Branch `privat-kennzeichnen` in einem eigenen Worktree neben dem Projektordner.
- Nur eigene Dateien namentlich committen. Kein Push, kein Merge ohne Auftrag.
- Keine neue Abhängigkeit, kein neuer Aufbau der Datenbank, `formatVersion` bleibt 1.
- `updatePerson` und die vorhandenen Regeln und Kennungen der Hinweise bleiben unverändert, sonst erschienen ausgeblendete Hinweise wieder.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten. Keine echten Namen in Tests, Unterlagen und Commits.
- Nach jeder Aufgabe bestehen die genannten Tests und beide Typprüfungen (`npx tsc --noEmit -p tsconfig.node.json` und `-p tsconfig.web.json`).

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Wer in „Unklar, ob noch lebend“ steht | kein Jahr der Geburt nach `hasYear`, kein Tod, keine Bestattung, nicht privat | „44 v. Chr.“ hat ein Jahr und gehört nicht dazu |
| Doppelte Nennung | Diese Personen stehen weiter auch unter „Lücken“ | Das fehlende Jahr bleibt eine Lücke, auch wenn die Person privat ist |
| Zahl in der Überschrift | zählt „Unklar, ob noch lebend“ so wenig wie „Lücken“ | sonst stiege sie bei jedem alten Stammbaum stark an |
| Auswahl | gilt immer nur für eine Gruppe; wer in der anderen beginnt, verwirft sie | Eine Rückfrage nennt dann genau, was auf der Seite zu sehen ist |
| Person öffnen und zurück | Auswahl und Seite bleiben erhalten, bis zum Abbrechen, Speichern oder Schließen der App | Man sieht nach und wählt weiter |
| Auswahl und neuer Stand | Ausgewählt ist nur, wer noch in der Gruppe steht | Eine inzwischen als verstorben eingetragene Person darf nicht mitlaufen |
| Rückfrage | `window.confirm` | so fragt die App überall |
| Rückgängig | derselbe Hinweis wie nach dem Löschen | bekannt; hält bis zum nächsten solchen Schritt |
| Zweite Bedienung im Lesezugang | „Diese Personen anzeigen“ bleibt, wie es ist | nicht freigegeben |

## Worauf die Prüfung am Ende achten soll

1. Ein anderes Gerät ändert den Namen einer Person, während sie hier privat wird: Nach dem Abgleich gelten beide Änderungen, ohne Rückfrage (Aufgabe 1).
2. Eine Person war schon privat und wird mitgeschickt: **Rückgängig** macht sie nicht öffentlich (Aufgabe 1).
3. Der Stammbaum wurde inzwischen im Browser an anderer Stelle geändert: Die App meldet das, niemand ist gekennzeichnet, die Auswahl steht auch nach dem selbsttätigen Neuladen noch, danach gelingt der zweite Versuch (Aufgaben 2, 4 und 5).
4. Private Personen sind in der App ausgeblendet: Die gekennzeichneten verschwinden, **Rückgängig** holt sie trotzdem zurück (Aufgabe 5).
5. Auf dem Handy trifft niemand versehentlich „Ist in Ordnung“ oder die Leiste unten (Aufgaben 4 und 6).

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/main/people-db.ts`, neu `src/main/mark-private.test.ts` | viele Personen in einem Schritt kennzeichnen |
| `src/main/requests.ts`, `src/shared/api.ts`, `src/shared/roles.ts` | neue Anfrage und Rechte |
| `src/shared/people-check.ts` mit Test | Gruppe „Unklar, ob noch lebend“ |
| neu `src/renderer/src/selection.ts` mit Test | Auswahl berechnen |
| `src/renderer/src/CheckPage.tsx`, `styles.css`, `pages.test.tsx` | Kästchen, Knöpfe, Rückfrage |
| `src/renderer/src/App.tsx` | speichern und rückgängig machen |
| `HelpPage.tsx`, `docs/` | Unterlagen |

---

### Aufgabe 1: Kennzeichnung in der Datenbank

**Dateien:** `src/main/people-db.ts`; neu `src/main/mark-private.test.ts`

**Liefert:**

```ts
/** Ändert nur die Kennzeichnung. Liefert die Personen, bei denen sie vorher anders war. */
export function markPrivate(database: Database.Database, personIds: string[], isPrivate: boolean): string[]
```

- [ ] **Schritt 1: Tests schreiben** mit `openDatabase(':memory:')` und `createPerson`.
  - Drei Personen, zwei gekennzeichnet: Rückgabe sind genau diese zwei Kennungen; `listPeople` zeigt sie als privat, die dritte nicht. Name, Daten, Notizen, weitere Namen und Ereignisse sind gleich geblieben.
  - Schon private, gelöschte, unbekannte und doppelt genannte Kennungen: kein Fehler, nur wirklich Geändertes in der Rückgabe, jede Kennung einmal.
  - `markPrivate(db, markPrivate(db, ids, true), false)` stellt den alten Stand her; eine vorher private Person bleibt privat.
  - Kein Feld oder ein Eintrag, der kein Text ist: Fehler „Die Auswahl ist ungültig.“, nichts geändert. Leere Auswahl: `[]`.
  - Alles oder nichts: Ein `CREATE TEMP TRIGGER`, der bei der zweiten Person mit `RAISE(ABORT, 'voll')` abbricht, lässt auch die erste unverändert.
  - `updated_at` ändert sich nur bei Geänderten.
  - Abgleich mit `openDevices(2)` und `exchange`: Gerät 0 kennzeichnet, Gerät 1 ändert den Vornamen derselben Person. Danach haben beide Geräte den neuen Vornamen und `private: true`, `listConflicts` ist leer.
- [ ] **Schritt 2:** `npx vitest run src/main/mark-private.test.ts` schlägt fehl, weil `markPrivate` fehlt.
- [ ] **Schritt 3: Umsetzen.** Eine `transaction`, je Kennung `UPDATE people SET private = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL AND private <> ?`; Rückgabe nach `changes === 1`.
- [ ] **Schritt 4:** Die Tests bestehen.
- [ ] **Schritt 5: Commit** `Mark several people as private in one step`

### Aufgabe 2: Anfrage und Rechte

**Dateien:** `src/main/requests.ts`, `src/shared/api.ts`, `src/shared/roles.ts`, `src/server/server-viewer.test.ts`

**Braucht:** `markPrivate` aus Aufgabe 1. **Liefert:**

```ts
// api.ts
markPrivate: (personIds: string[], isPrivate: boolean): Promise<string[]> => invoke('people:mark-private', personIds, isPrivate),
// roles.ts
'people:mark-private': 'editor'
```

- [ ] **Schritt 1: Test schreiben** neben „folgt sofort, wenn jemand als privat gekennzeichnet wird“: Der Verwalter ruft `people:mark-private` mit Bilbo auf. Der Besucher bekommt danach eine Person, keine Beziehung, keine Quelle, kein Bild. Nach `people:mark-private` mit `false` sieht er wieder beide. Der Besucher selbst bekommt für die Anfrage „nur ansehen“.
- [ ] **Schritt 2: Test für einen veralteten Stand:** Zwei Verwalter laden den Bestand, der zweite legt eine Person an, dann kennzeichnet der erste. Die Anfrage scheitert mit „inzwischen an anderer Stelle geändert“, niemand ist privat. Ein sofortiger zweiter Aufruf scheitert ebenso; erst nach `people:list` gelingt er. Muster: `server-drafts.test.ts`.
- [ ] **Schritt 3:** `npx vitest run src/server/server-viewer.test.ts` schlägt fehl.
- [ ] **Schritt 4: Umsetzen.** Die Anfrage kommt **nicht** in `readOnlyChannels`, denn sie ändert den Stammbaum. Desktop, Server und Handy bekommen sie über `databaseRequests`.
- [ ] **Schritt 5:** `npx vitest run src/server/server-viewer.test.ts src/server/server-roles.test.ts` besteht; der vorhandene Vergleich der Anfragen mit der Rechteliste deckt die neue mit ab.
- [ ] **Schritt 6: Commit** `Offer the private mark for several people as a request`

### Aufgabe 3: Gruppe „Unklar, ob noch lebend“

**Dateien:** `src/shared/people-check.ts`, `people-check.test.ts`

**Liefert:** `HintGroup` zusätzlich mit `'unclear'`; Regel `unclear`, Text „Weder Geburtsjahr noch Tod erfasst, nicht als privat gekennzeichnet.“, Grundlage der Kennung ist `birthDate`.

- [ ] **Schritt 1: Tests schreiben,** jeweils ohne Tod:
  - `birthDate` leer, fehlend oder „12. Mai“: ein Hinweis `unclear`, keiner `living`.
  - „1950“, „vor 1900“, „44 v. Chr.“, „19 VSY“: kein Hinweis `unclear`.
  - Privat, mit Tod (`death: {}`), mit Ereignis `BURI` oder `CREM`: keiner.
  - „Ohne Geburtsjahr.“ unter `gaps` erscheint weiterhin.
  - Niemand steht zugleich unter `living` und `unclear`.
  - Die Kennungen (`key`) der übrigen Hinweise sind dieselben wie vorher; ein fester Wert für `living` steht im Test.
- [ ] **Schritt 2:** `npx vitest run src/shared/people-check.test.ts` schlägt fehl.
- [ ] **Schritt 3: Umsetzen,** neben der Regel `living`. Der vorhandene Helfer `check` im Test filtert nur `gaps` heraus; er bekommt `unclear` dazu, wo ein Test Personen ohne Geburtsjahr benutzt.
- [ ] **Schritt 4:** Die Tests bestehen.
- [ ] **Schritt 5: Commit** `List people who may be living but have no birth year`

### Aufgabe 4: Auswahl auf der Seite

**Dateien:** neu `src/renderer/src/selection.ts`, `selection.test.ts`; ändern `CheckPage.tsx`, `styles.css`, `pages.test.tsx`

**Muster:** Listen, Karten und Blättern dieser Seite; Kästchen wie in `ReadAccessPanel`.

**Liefert:**

```ts
// selection.ts
export interface Selection { group: HintGroup; ids: ReadonlySet<string> }
export function toggled(ids: ReadonlySet<string>, id: string): Set<string>
/** Nur, wer noch in der Gruppe steht. */
export function stillListed(ids: ReadonlySet<string>, hints: Hint[]): string[]
export function confirmText(count: number): string

// CheckPage, zusätzlich
/** Liefert, ob gespeichert wurde; meldet einen Fehler selbst. */
onMarkPrivate: (personIds: string[]) => Promise<boolean>
/** Für die Tests; ohne Angabe die gemerkte Auswahl. */
initialSelection?: Selection
```

`confirmText(100)`, mit „1 Person“ in der Einzahl:

```text
100 Personen als privat kennzeichnen?

Wer nur ansehen darf, sieht sie danach nicht mehr, ebenso wenig ihre Beziehungen und die Bilder, auf denen sie vermerkt sind. Auch die KI bekommt sie nicht. Andere Angaben ändern sich nicht.
```

- [ ] **Schritt 1: Tests schreiben.**
  - `toggled` fügt hinzu und entfernt, ohne die alte Menge zu ändern. `stillListed` behält die Reihenfolge der Liste und lässt Fehlende weg. `confirmText` für 1 und 100.
  - Ohne Auswahl: **Mehrere als privat kennzeichnen** steht genau in „Vielleicht noch lebend und nicht privat“ und „Unklar, ob noch lebend“, nirgends ein Kästchen.
  - Reihenfolge der Gruppen: Unmögliche, Unwahrscheinliche, Vielleicht noch lebend, Unklar, Lücken. „Unklar“ ist zugeklappt und zählt nicht in „Bestand prüfen (n)“. Gibt es nur dort und unter „Lücken“ Hinweise, steht „Keine Auffälligkeiten gefunden.“ wie bisher.
  - Mit Auswahl in einer Gruppe von 30 Personen: 25 Kästchen mit `aria-label` „Name auswählen“, **Alle 30 auswählen**, **Auswahl aufheben**, **Abbrechen**, „2 ausgewählt“ und **Als privat kennzeichnen …**. „Ist in Ordnung“ fehlt in dieser Gruppe und steht in den anderen noch.
  - Ohne Ausgewählte ist **Als privat kennzeichnen …** gesperrt. Eine ausgewählte Kennung, die nicht mehr in der Gruppe steht, zählt nicht mit.
  - Ausgeblendete Hinweise zählen nicht in „Alle … auswählen“.
  - Die Seite mit Auswahl steht in der Prüfung mit `attack`.
- [ ] **Schritt 2:** `npx vitest run src/renderer/src/selection.test.ts src/renderer/src/pages.test.tsx` schlägt fehl.
- [ ] **Schritt 3: Umsetzen.**
  - Die Auswahl liegt wie `shown` außerhalb der Komponente, damit sie „← Zurück“ und das Neuladen nach einer Änderung an anderer Stelle übersteht.
  - Ablauf beim Kennzeichnen: `window.confirm(confirmText(n))`, dann `onMarkPrivate`. Bei `true` endet die Auswahl, bei `false` bleibt sie. Solange gespeichert wird, sind alle Knöpfe und Kästchen gesperrt.
  - Tastatur: Nach dem Beginnen steht sie auf **Alle … auswählen**, nach **Abbrechen** auf dem Knopf zum Beginnen, nach dem Speichern auf der Überschrift.
  - Die Zahl der Ausgewählten steht in einem Element mit `aria-live="polite"`.
  - Hinweistext zu „Unklar, ob noch lebend“: „Darunter sind oft Vorfahren, die sichtbar bleiben können. Kennzeichnen Sie nur, wer noch leben könnte.“
- [ ] **Schritt 4: Gestaltung.** Die Zeile mit Zahl und Knopf ist `position: sticky` am unteren Rand, unter 768 Pixel Breite über der Leiste (`bottom: var(--tab-bar)`), mit deckendem Hintergrund. Kästchen samt Rand sind auf dem Handy mindestens 44 × 44 Pixel groß. Nichts ragt bei 375 Pixel Breite über den Rand.
- [ ] **Schritt 5:** Die Tests und beide Typprüfungen bestehen.
- [ ] **Schritt 6: Commit** `Select people in the check page to mark them as private`

### Aufgabe 5: Speichern und rückgängig machen

**Dateien:** `src/renderer/src/App.tsx`, `pages.test.tsx`

**Braucht:** `window.api.markPrivate` (Aufgabe 2), `onMarkPrivate` (Aufgabe 4).

- [ ] **Schritt 1: `Undo` erweitern** zu zwei Arten: wie bisher `{ kind, id, message, done? }`, neu `{ kind: 'private'; ids: string[]; message: string }`. Der Knopf **Rückgängig** ruft für beide eine Funktion `undoLast` auf.
- [ ] **Schritt 2: Kennzeichnen.** Nach `markPrivate(ids, true)` neu laden und melden: „100 Personen als privat gekennzeichnet“, einzeln „1 Person als privat gekennzeichnet“. Der Hinweis zum Zurücknehmen bekommt die **zurückgegebenen** Kennungen. Ist die Rückgabe leer, heißt es „Diese Personen waren schon als privat gekennzeichnet“ ohne **Rückgängig**.
- [ ] **Schritt 3: Zurücknehmen** mit `markPrivate(ids, false)`, Meldung „Kennzeichnung wurde zurückgenommen“. Scheitert es, bleibt **Rückgängig** stehen.
- [ ] **Schritt 4: Ausgeblendete Private.** Sind sie in den Einstellungen ausgeblendet, heißt die Meldung „100 Personen als privat gekennzeichnet. Sie sind jetzt ausgeblendet.“, und eine davon im Baum ausgewählte Person wird abgewählt, wie in `changeSettings`.
- [ ] **Schritt 5: Fehler** meldet „Personen konnten nicht gekennzeichnet werden: …“; die Funktion liefert `false`.
- [ ] **Schritt 6: Texte als reine Funktion** `markedMessage(count, hidden)` in `selection.ts`, mit Test für 0, 1, 100 und ausgeblendet. Test zuerst, er schlägt fehl.
- [ ] **Schritt 7:** `npx vitest run src/renderer` und beide Typprüfungen bestehen.
- [ ] **Schritt 8: Commit** `Save and undo the private mark for several people`

### Aufgabe 6: Unterlagen

**Dateien:** `docs/Bedienungsanleitung.md`, `docs/Docker.md`, `src/renderer/src/HelpPage.tsx`, `src/renderer/src/CheckPage.tsx`

- [ ] **Schritt 1:** In der Anleitung bei **Bestand prüfen** die neue Gruppe in die Tabelle aufnehmen und das Kennzeichnen mehrerer Personen mit **Rückgängig** beschreiben; bei **Private Personen** und beim Lesezugang darauf verweisen.
- [ ] **Schritt 2:** Dort und in `Docker.md` nennen, dass der Baum für Besucher in Teile zerfallen kann und Kalender private Personen nur mit **Auch private Personen** enthalten.
- [ ] **Schritt 3:** Der Satz „Die App ändert dabei nichts“ gilt nur noch für das Prüfen. In Anleitung, Hilfe und Seite entsprechend fassen.
- [ ] **Schritt 4:** `npx vitest run src/renderer` besteht. **Commit** `Describe marking several people as private`

### Aufgabe 7: Im Ganzen prüfen

**Dateien:** `docs/Testdokumentation.md`, `docs/Konzept-Privat-kennzeichnen.md`

- [ ] **Schritt 1:** `npm test`, `npm run build` und `npm run build:server` bestehen. `npm test` und die Fassung für das Handy laufen nacheinander, denn `server-phone.test.ts` scheitert unter doppelter Last.
- [ ] **Schritt 2: Lokaler Server** mit einem Beispielstammbaum und erfundenen vielleicht Lebenden, im Browser bei 1280 × 800, 375 × 800 und 870 × 360:
  - auswählen über zwei Seiten, eine Person ausnehmen, öffnen und zurück, Rückfrage abbrechen, dann bestätigen, **Rückgängig**
  - dasselbe nur mit der Tastatur
  - im Lesezugang vorher und nachher nachsehen
- [ ] **Schritt 3: Veralteter Stand:** in einem zweiten Fenster etwas ändern, dann im ersten kennzeichnen (Punkt 3 der Liste oben).
- [ ] **Schritt 4: KI und Kalender** gegen denselben Server: Die Personen fehlen der KI; im Kalender fehlen sie nur ohne **Auch private Personen**.
- [ ] **Schritt 5: Gegen den Entwurf und „Worauf die Prüfung am Ende achten soll“ prüfen,** möglichst durch jemanden, der den Code nicht geschrieben hat.
- [ ] **Schritt 6: Ergebnisse eintragen,** auch was nicht geprüft ist, und den Status des Entwurfs anpassen. **Commit** `Record the checks of marking several people as private`

Auf dem Pixel und mit dem echten Stammbaum prüft und kennzeichnet nur der Benutzer selbst oder nach eigenem Auftrag. Vorher entsteht eine Sicherung.

**Halt:** Merge nach `main`, Push zu Gitea, neue Versionsnummer, Pakete, Server, Demo und GitHub brauchen je ein eigenes Ja.

**Rückweg:** Datenbank und Sicherungsformat bleiben gleich. Der vorige Stand läuft mit denselben Daten weiter, und gesetzte Kennzeichnungen gelten dort wie einzeln gesetzte.
