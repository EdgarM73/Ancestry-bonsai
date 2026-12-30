# Stammbaum drucken und als PDF speichern: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Der im Baum gewählte Ausschnitt lässt sich lesbar drucken und in der Desktop-App als PDF speichern.

**Aufbau:** Eine reine Berechnung teilt den Baum in Blätter auf. Eine neue Seite zeigt diese Blätter als Vorschau; beim Drucken blendet `styles.css` alles andere aus. Vorschau und Ausdruck sind dieselben Elemente. Die Desktop-App bekommt zwei Kanäle zum Drucken und Speichern, der Browser nutzt `window.print()`.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`, Electron 45

**Entwurf:** [Konzept-Drucken.md](Konzept-Drucken.md), Etappe 1. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Eigener Branch `stammbaum-drucken` in einem eigenen Worktree neben dem Projektordner. Nur eigene Dateien namentlich committen. Kein Push, kein Merge ohne Auftrag.
- Keine neue Abhängigkeit. `layoutFamilyTree`, `src/server`, `src/mobile`, Rechte und gespeicherte Einstellungen bleiben unverändert.
- Die Sicherheitsregeln des Servers gelten: keine `<style>`-Elemente, keine Änderung an `contentSecurityPolicy`.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch. Farben, Abstände und Rahmen wie in `styles.css`.
- Bilder und Prüfungen nur mit der Demo oder erfundenen Daten.
- Nach jeder Aufgabe sind `npx vitest run src/renderer src/shared` und beide Typprüfungen (`tsconfig.node.json`, `tsconfig.web.json`) fehlerfrei.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Ränder | 10 mm rundum, dazu oben 10 mm für den Titel und unten 10 mm für die Fußzeile. Bedruckbar: A4 quer 277 × 170 mm, A4 hoch 190 × 257 mm | Die meisten Drucker brauchen Rand; so bleibt der Titel außerhalb des Baums |
| Titel mit privater Person | Ist die gewählte Person privat und wird nicht „mit allen Angaben“ gedruckt, lautet der vorbelegte Titel „Stammbaum“ | Sonst stünde der Name trotz Weglassen auf jedem Blatt |
| Name der PDF-Datei und ihr innerer Titel | `stammbaum-JJJJ-MM-TT.pdf`; innerer Titel ist der gedruckte Titel | Der Dateiname soll keine Namen verraten; Browser und Electron übernehmen den Seitentitel ins PDF |
| Reihenfolge | erst Ausschnitt, dann höchstens 500 Personen, dann private Personen | Es sind dieselben 500 wie im Baum |
| „Baum zerfällt“ | Hinweis, wenn nach dem Weglassen mehr getrennte Gruppen übrig sind als vorher | einfach zu berechnen und für alle verständlich |
| Kleben | feine Eckmarken am bedruckten Bereich, nur bei mehreren Blättern | ohne sie ist die Überlappung nicht zu erkennen |
| Gleich gute Formate | Querformat | Stammbäume sind meist breiter als hoch |
| Knopf „Drucken“ im Browser | bleibt, „Als PDF speichern“ und „Ein großes Blatt“ fehlen dort | wie im Entwurf |

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/shared/print-layout.ts` (neu, mit Test) | Blätter, Maßstab, Format, Obergrenze; ohne React |
| `src/shared/private-people.ts` (neu, mit Test) | Weglassen und Ersetzen, für Export und Druck; Zahl der Gruppen |
| `src/shared/gedcom-export.ts` | benutzt `protectPeople` |
| `src/renderer/src/tree-layout.ts`, `TreePage.tsx`, `FamilyTree.tsx` | Auswahl des Ausschnitts als gemeinsame Funktion; Knopf „Drucken“ |
| `src/renderer/src/PrintSheets.tsx` (neu) | ein Blatt als SVG |
| `src/renderer/src/PrintPage.tsx` (neu) | Auswahl, Hinweise, Vorschau, Knöpfe |
| `src/renderer/src/usePageSize.ts` (neu) | setzt Papiergröße und Seitentitel, solange die Seite offen ist |
| `App.tsx`, `styles.css`, `pages.test.tsx` | Seite, Aussehen, Tests |
| `src/shared/api.ts`, `src/main/index.ts`, `src/main/print.ts` (neu, mit Test) | Drucken und Speichern auf dem Desktop |
| `HelpPage.tsx`, `docs/Bedienungsanleitung.md`, `docs/Testdokumentation.md` | Unterlagen |

## Muster, an die sich die Seite hält

Gelesen am 30.12.2026. Vorbild ist „GEDCOM exportieren“ (`ExportPanel.tsx`), die nächste Seite mit Auswahlfeldern und einem Vorgang.

- [ ] Karte: `section.import-panel` mit `aria-labelledby` und `h2`
- [ ] Felder: `div.form-grid`, je Feld ein `label` mit `select` oder `input`
- [ ] „Private Personen (Anzahl)“ mit denselben drei Möglichkeiten; die dritte heißt hier „Mit allen Angaben drucken“
- [ ] Warnung bei allen Angaben: `p.field-error` mit `role="alert"`
- [ ] Hinweise: `p.hint`; Vorsicht, die nichts verhindert: `field-warning`
- [ ] Knöpfe: `div.actions`, der erste `primary`; während des Vorgangs gesperrt
- [ ] Meldungen und Fehler über `onStatus` und `errorMessage`
- [ ] Zurück: nur „← Zurück“ im Kopf
- [ ] Umbruch bei 767 px, Knöpfe mindestens 44 px hoch
- [ ] Kein Element mit einer Klasse aus `formSelector`: Sonst fragte „Zurück“ nach nicht gespeicherten Eingaben

## Worauf die Prüfung am Ende achten soll

1. Private Person gewählt, „Weglassen“ oder „Ersetzen“: Ihr Name steht weder im Titel noch im Text oder in den Eigenschaften des PDFs (Aufgaben 4 und 7).
2. Alle Personen im Ausschnitt sind privat und werden weggelassen: Hinweis statt leerem Blatt, Knöpfe gesperrt (Aufgabe 4).
3. Der Browser hängt an jedes Blatt eine leere Seite an: Seitenzahl des PDFs gleich der angezeigten Zahl (Aufgaben 1 und 7).
4. Eine Linie, die nur durch ein Blatt läuft, auf dem keine Karte liegt: Das Blatt bleibt (Aufgabe 2).
5. 500 Personen in voller Größe: Die Seite bleibt bedienbar, weil jedes Blatt nur seine eigenen Karten enthält (Aufgaben 4 und 7).

---

### Aufgabe 1: Drucken in Electron ausprobieren

Wegwerf-Code außerhalb des Projekts, nichts davon wird committet. Diese Aufgabe steht vorn, weil Electron im Entwurf als „offen“ geführt ist.

- [ ] **Schritt 1: Kleines Electron-Programm** mit `node_modules/electron/dist/electron.exe` des Hauptordners, einer Testseite mit drei SVG-Blättern A4 quer und `@page` über `adoptedStyleSheets`. Aufruf: `webContents.printToPDF({ preferCSSPageSize: true, printBackground: true })`.
  Erwartet: 3 Seiten, 297 × 210 mm, Schrift eingebettet. Entstehen leere Zwischenseiten, die Höhe der Blätter im Druck um 0,5 mm verringern und diese Lösung in Aufgabe 4 übernehmen.
- [ ] **Schritt 2: Große Seite** 3591 × 1789 mm und 5080 × 700 mm. Erwartet: je eine Seite in genau dieser Größe.
- [ ] **Schritt 3: `webContents.print`** mit `{ silent: false, printBackground: true, pageSize: 'A4', landscape: true }`. Erwartet: Der Druckdialog von Windows öffnet sich im Querformat. Den Dialog bedient der Benutzer: „Microsoft Print to PDF“ wählen oder abbrechen. Festhalten, welchen `failureReason` ein Abbruch liefert.
- [ ] **Schritt 4: Ergebnis notieren.** Gelingt Schritt 1 oder 2 nicht, anhalten und den Entwurf mit dem Benutzer ändern. Gelingt nur Schritt 3 nicht, bleibt auf dem Desktop „Als PDF speichern“, und „Drucken“ wird dort dem Benutzer zur Entscheidung vorgelegt.

### Aufgabe 2: Blätter berechnen und private Personen schützen

**Dateien:** neu `src/shared/print-layout.ts`, `print-layout.test.ts`, `private-people.ts`, `private-people.test.ts`; ändern `gedcom-export.ts`

**Liefert:**

```ts
// print-layout.ts – alle Maße in CSS-Pixeln, 96 je Zoll
export type Paper = 'A4' | 'A3'
export type PrintSize = 'fit' | 'tiles' | 'large'
export interface Box { x: number; y: number; width: number; height: number }
export interface Sheet {
  /** Ausschnitt des Baums in dessen eigenen Maßen. */
  part: Box
  row: number
  column: number
}
export interface PrintPlan {
  page: { width: number; height: number }
  landscape: boolean
  /** 1 entspricht der Größe am Bildschirm. */
  scale: number
  sheets: Sheet[]
}
export const px = (millimetres: number): number => millimetres * 96 / 25.4
export const readableScale = 0.6
export const manySheets = 20
/** Ränder um den Baum: seitlich 10 mm, oben und unten je 20 mm mit Titel und Fußzeile. */
export const frame = { side: px(10), top: px(20), bottom: px(20) }
/** „content“ sind Karten und Linien; Blätter ohne Inhalt entfallen. */
export function planPrint(tree: { width: number; height: number }, content: Box[], paper: Paper, size: PrintSize): PrintPlan
export function suggestSize(tree: { width: number; height: number }, paper: Paper): 'fit' | 'tiles'
/** Die Rechtecke eines Linienpfads aus „tree-layout“, je Teilstrecke eines. */
export function pathBoxes(path: string): Box[]
export function overlaps(left: Box, right: Box): boolean

// private-people.ts
export type PrivatePeople = 'exclude' | 'replace' | 'include'
export function protectPeople(people: Person[], mode: PrivatePeople): Person[]
/** Zahl der Gruppen, die untereinander nicht verbunden sind. */
export function countGroups(people: Person[], relationships: Relationship[]): number
```

- [ ] **Schritt 1: Tests für die Blätter schreiben.** `tree(b, h)` ist im Test `{ width: px(b), height: px(h) }`, `full(b, h)` ein einziges Rechteck in dieser Größe.

```ts
it.each<[string, number, number, Paper, PrintSize, { landscape: boolean; scale: number; sheets: number }]>([
  ['Ahnen auf ein Blatt', 317, 129, 'A4', 'fit', { landscape: true, scale: 0.874, sheets: 1 }],
  ['hoher Baum', 150, 600, 'A4', 'fit', { landscape: false, scale: 0.428, sheets: 1 }],
  ['kleiner Baum wird nicht vergrößert', 100, 50, 'A4', 'fit', { landscape: true, scale: 1, sheets: 1 }],
  ['nahe Familie', 712, 129, 'A4', 'tiles', { landscape: true, scale: 1, sheets: 3 }],
  ['nahe Familie auf A3', 712, 129, 'A3', 'tiles', { landscape: true, scale: 1, sheets: 2 }],
  ['genau ein Blatt', 277, 170, 'A4', 'tiles', { landscape: true, scale: 1, sheets: 1 }],
  ['Gesamtbaum', 3571, 1749, 'A4', 'large', { landscape: true, scale: 1, sheets: 1 }],
  ['zu groß für ein PDF', 8000, 1000, 'A4', 'large', { landscape: true, scale: 0.6325, sheets: 1 }]
])('%s', (_name, width, height, paper, size, expected) => {
  const plan = planPrint(tree(width, height), [full(width, height)], paper, size)
  expect(plan.landscape).toBe(expected.landscape)
  expect(plan.scale).toBeCloseTo(expected.scale, 2)
  expect(plan.sheets).toHaveLength(expected.sheets)
})
```

  Dazu als eigene Tests:
  - „large“ mit 3571 × 1749 mm: Seite 3591 × 1789 mm. Mit 8000 × 1000 mm: Seite 5080 mm breit.
  - Kacheln: Benachbarte Ausschnitte überlappen um `px(10)`, der erste beginnt bei 0, zusammen decken sie den ganzen Baum ab.
  - Kacheln bei 712 × 400 mm mit Inhalt nur links oben und rechts unten: Leere Blätter fehlen, `row` und `column` der übrigen bleiben die des Rasters.
  - Eine waagerechte Linie ohne Karten hält ihr Blatt: `pathBoxes('M0 10V20M0 20H900')` ergibt zwei Rechtecke, das zweite `{ x: 0, y: 20, width: 900, height: 0 }`; `overlaps` zählt auch Rechtecke ohne Höhe.
  - `pathBoxes('M10 72v14H200v-14')` versteht kleine `v` als Weg von der letzten Stelle aus.
  - `suggestSize`: 317 × 129 mm auf A4 ergibt `fit`, 712 × 129 mm ergibt `tiles`.
- [ ] **Schritt 2: Tests für private Personen schreiben.**
  - `exclude` lässt sie weg, `include` ändert nichts, `replace` liefert genau `{ id, firstName: 'Privat', lastName: '', private: true }`, ohne Geburts- und Todesdaten.
  - `countGroups`: Großeltern, Elternteil, Kind sind 1 Gruppe; ohne den Elternteil sind es 2. Beziehungen zu fehlenden Personen zählen nicht.
- [ ] **Schritt 3:** `npx vitest run src/shared/print-layout.test.ts src/shared/private-people.test.ts` schlägt fehl, weil die Dateien fehlen.
- [ ] **Schritt 4: Umsetzen.** Beide Formate berechnen; bei `fit` gewinnt der größere Maßstab, bei `tiles` die kleinere Zahl der Blätter nach dem Entfernen leerer, bei Gleichstand quer. Beim Teilen einen Rundungsspielraum von 0,01 lassen. `buildGedcom` ruft `protectPeople` auf, statt selbst zu ersetzen.
- [ ] **Schritt 5:** Die neuen Tests und `npx vitest run src/shared src/main/gedcom` bestehen; an den vorhandenen Exporttests ändert sich nichts.
- [ ] **Schritt 6: Commit** `Calculate printed sheets and share the protection of private people`

### Aufgabe 3: Ausschnitt gemeinsam auswählen

**Dateien:** `tree-layout.ts`, `tree-layout.test.ts`, `TreePage.tsx`, `FamilyTree.tsx`

**Liefert:**

```ts
// tree-layout.ts; TreeState zieht von TreePage.tsx hierher um und wird dort weiter ausgeführt
export const maxPeople = 500
export function selectVisible(people: Person[], relationships: Relationship[], state: TreeState, selectedPersonId: string | null): Person[]
/** Höchstens „maxPeople“, beginnend bei der ausgewählten Person. */
export function limitPeople(people: Person[], relationships: Relationship[], selectedPersonId: string | null): Person[]
```

- [ ] **Schritt 1: Tests schreiben:** Gesamt ohne Auswahl liefert alle; „Ahnen“ mit 1 Generation liefert Person und Eltern; ein ausgeblendeter Zweig fehlt; „Ahnen“ ohne ausgewählte Person liefert alle. `limitPeople` lässt 500 Personen unverändert und kürzt 501 auf 500 samt der ausgewählten.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen** durch Verschieben des vorhandenen Codes aus `TreePage` und `FamilyTree`, ohne ihn zu ändern. In `FamilyTree` hängt das Layout weiterhin nur bei mehr als 500 Personen von der Auswahl ab.
- [ ] **Schritt 4:** `npx vitest run src/renderer` besteht.
- [ ] **Schritt 5: Commit** `Share the selection of the visible part of the tree`

### Aufgabe 4: Druckseite mit Vorschau

**Dateien:** neu `PrintSheets.tsx`, `PrintPage.tsx`, `usePageSize.ts`; ändern `styles.css`, `pages.test.tsx`

**Benutzt:** alles aus den Aufgaben 2 und 3, `layoutFamilyTree`

**Liefert:**

```ts
export interface PrintPageProps {
  people: Person[]
  relationships: Relationship[]
  tree: TreeState
  selectedPersonId: string | null
  settings: AppSettings
  /** Nur Desktop; sonst druckt der Browser. */
  desktop?: { print: (paper: Paper, landscape: boolean) => Promise<boolean>; savePdf: () => Promise<string | null> }
  onStatus: (status: string) => void
}
export function PrintSheets(props: { layout: TreeLayout; plan: PrintPlan; title: string; date: string; people: number }): ReactNode
export function usePageSize(page: { width: number; height: number }, title: string): void
```

- [ ] **Schritt 1: Tests schreiben** in `pages.test.tsx`, mit eigenen harmlosen Personen Anna, Bert und der privaten Clara:
  - Die Seite nennt Ausschnitt, Personenzahl und Zahl der Blätter; eine Vorschau mit `svg.print-sheet` ist da.
  - Vorgabe `exclude`: „Clara“ kommt im ganzen Markup nicht vor. `replace`: „Privat“ steht da, „Clara“ und ihr Geburtsjahr nicht. `include`: „Clara“ steht da, mit Warnung.
  - Clara ist ausgewählt, Ansicht „Ahnen“, Vorgabe `exclude`: Titelfeld „Stammbaum“, „Clara“ kommt nirgends vor, auch nicht in der Zeile zum Ausschnitt.
  - Nur private Personen, `exclude`: „Im Ausschnitt bleibt niemand übrig.“ und gesperrte Knöpfe.
  - Clara verbindet zwei Teile, `exclude`: Hinweis „Ohne die privaten Personen zerfällt der Baum in mehrere Teile. Mit ‚Durch „Privat“ ersetzen‘ bleibt er zusammen.“
  - Ohne private Personen fehlt das Feld „Private Personen“.
  - Mit `desktop`: „Als PDF speichern“ und „Ein großes Blatt (PDF)“. Ohne: beides fehlt, dafür der Hinweis „Wählen Sie im Druckdialog dasselbe Papier und 100 %. Dort können Sie auch als PDF speichern.“
  - Im Markup der Blätter kommen `selected`, `related`, `highlighted` und `<button` nicht vor.
  - Die Seite steht zusätzlich in der vorhandenen Liste der Seiten, die mit `attack` auf ungeschützten Text geprüft werden.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: `PrintSheets` umsetzen.** Je Blatt ein `svg.print-sheet` mit `width` und `height` in Millimetern als Attribute und einem `viewBox` in Pixeln. Darin Titel, ein inneres `svg` mit `viewBox` gleich `part`, das den Baum zuschneidet, und die Fußzeile. Jedes Blatt enthält nur Karten und Linien, die `part` berühren. Fußzeile: Datum, Personenzahl, „Durchgezogen: Eltern und Kinder · gestrichelt: Partnerschaft · gepunktet: Adoptiv- oder Pflegebeziehung“, bei mehreren Blättern „Blatt 2 von 3 · Reihe 1, Spalte 2“ und Eckmarken. Die Überschrift „Ohne Verbindung in dieser Ansicht“ wird übernommen.
- [ ] **Schritt 4: `usePageSize` umsetzen.** Ein eigenes `CSSStyleSheet` in `document.adoptedStyleSheets` mit `@page { size: …mm …mm; margin: 0 }`; dazu `document.title`. Beides beim Verlassen zurücksetzen.
- [ ] **Schritt 5: `PrintPage` umsetzen.**
  - Reihenfolge: `selectVisible`, `limitPeople`, `protectPeople`, `layoutFamilyTree`, `planPrint`; Beziehungen nur zwischen übrigen Personen.
  - Größe folgt `suggestSize`, bis der Benutzer selbst wählt. Titel ebenso, bis er ihn ändert.
  - Vorbelegter Titel: „Stammbaum“ für „Gesamt“, sonst „Nahe Familie von …“, „Ahnen von …“, „Nachkommen von …“.
  - Hinweise: Schrift sehr klein unter 60 %; ab 20 Blättern „Das sind viele Blätter. Verkleinern Sie den Ausschnitt im Stammbaum“, auf dem Desktop ergänzt um „oder wählen Sie ein großes Blatt“; verkleinertes großes Blatt mit Prozentwert; bei mehr als 500 Personen, wie viele fehlen.
  - Bei „Ein großes Blatt“ ist „Drucken“ gesperrt. Unter den Knöpfen: „Das PDF ist nicht verschlüsselt.“
- [ ] **Schritt 6: Aussehen.** Klassen `.print-page`, `.print-sheets`, `.print-sheet`, `.print-card`. Schrift der Karten in festen `13.6px`, nicht in `rem`, damit die eingestellte Schriftgröße nicht wirkt. Vorschau: Blätter im Raster mit Rahmen `#c9d7ce`, höchstens 320 px breit, weißer Grund. Neuer Abschnitt `@media print`:
  - `.sidebar`, `.skip-link`, `main.page-print > :not(.print-page)` und `.print-page > :not(.print-sheets)` ausblenden
  - `.app` als Block, `main` ohne Rand und Mindesthöhe
  - Blätter in echter Größe, ohne Rahmen, je Blatt ein Seitenumbruch, nach dem letzten keiner
- [ ] **Schritt 7:** Tests und Typprüfungen bestehen.
- [ ] **Schritt 8: Commit** `Add the print page with a preview`

### Aufgabe 5: Einbinden und Desktop anschließen

**Dateien:** `App.tsx`, `TreePage.tsx`, `src/shared/api.ts`, `src/main/index.ts`, neu `src/main/print.ts`, `print.test.ts`, `pages.test.tsx`

**Liefert:**

```ts
// api.ts, nur Desktop, daher ohne Eintrag in roles.ts
printTree: (paper: Paper, landscape: boolean): Promise<boolean> => invoke('print:start', paper, landscape)
savePrintPdf: (): Promise<string | null> => invoke('print:pdf')
// print.ts
/** Prüft Angaben aus dem Fenster. */
export function printOptions(paper: unknown, landscape: unknown): Electron.WebContentsPrintOptions
// TreePage, zusätzlich: onPrint?: () => void
```

- [ ] **Schritt 1: Tests schreiben.**
  - `printOptions('A3', true)` ergibt `{ silent: false, printBackground: true, pageSize: 'A3', landscape: true }`; `printOptions('A5', true)` und `printOptions('A4', 'ja')` werfen.
  - `TreePage` mit `onPrint` zeigt „Drucken“, ohne fehlt der Knopf; bei leerem Stammbaum fehlt er immer.
  - Die Rechteprüfung in `server-roles.test.ts` bleibt unverändert und besteht: Der Server beantwortet `print:*` niemandem.
- [ ] **Schritt 2:** Die Tests schlagen fehl.
- [ ] **Schritt 3: `App.tsx`.** Neue Ansicht `{ page: 'print' }`, aktives Menü „Stammbaum“. Sie bekommt `people` und `relationships`, also ohne in der App ausgeblendete private Personen. Der Hinweis auf ausgeblendete Personen erscheint auch hier. `onPrint` fehlt in der Android-App (`inAndroidApp`). `desktop` nur bei `place === 'desktop'`.
- [ ] **Schritt 4: Hauptprozess.**
  - `print:start`: `webContents.print` mit `printOptions`; der Rückruf wird zum Ergebnis. Ein Abbruch, erkannt am Grund aus Aufgabe 1, liefert `false`, ein anderer Grund einen Fehler.
  - `print:pdf`: Speicherdialog wie bei `gedcom:export`, Vorschlag `stammbaum-JJJJ-MM-TT.pdf`, `assertNotActiveDatabase`, dann `printToPDF({ preferCSSPageSize: true, printBackground: true })` und schreiben. Abbruch liefert `null`.
  - Ins Protokoll kommt nur, dass gedruckt oder gespeichert wurde, ohne Titel und Pfad.
- [ ] **Schritt 5: Meldungen:** „Zum Drucker geschickt“, „Drucken abgebrochen“, „PDF gespeichert“, „Speichern abgebrochen“, „Drucken fehlgeschlagen: …“, „Speichern fehlgeschlagen: …“. Im Browser meldet die Seite nichts, weil er den Ausgang nicht verrät.
- [ ] **Schritt 6:** Tests, beide Typprüfungen und `npx vitest run src/server/server-roles.test.ts` bestehen.
- [ ] **Schritt 7: Commit** `Print the tree and save it as PDF`

### Aufgabe 6: Unterlagen

**Dateien:** `docs/Bedienungsanleitung.md`, `HelpPage.tsx`, `pages.test.tsx`

- [ ] **Schritt 1: Anleitung.** Neuer Abschnitt „Stammbaum drucken“ nach „Stammbaum ansehen“, auch im Inhaltsverzeichnis: Ausschnitt einstellen, Größe wählen, kleben, großes Blatt, private Personen. Unter „Was anders ist“: Im Browser speichert der Druckdialog als PDF, ein großes Blatt gibt es nur in der Desktop-App, in der Android-App lässt sich noch nicht drucken.
- [ ] **Schritt 2: Hilfe.** Thema „Stammbaum drucken“ nach „Stammbaum bedienen“, für alle Rollen, nicht in der Android-App. Test: In der Desktop-App nennt es „Als PDF speichern“, auf dem Server den Druckdialog.
- [ ] **Schritt 3:** `npx vitest run src/renderer` besteht.
- [ ] **Schritt 4: Commit** `Document printing the tree`

### Aufgabe 7: Im Ganzen prüfen

**Dateien:** `docs/Testdokumentation.md`, `docs/Konzept-Drucken.md`

- [ ] **Schritt 1:** `npm test`, `npm run build` und `npm run build:server` bestehen. Die Testläufe ungestört, nicht neben Bildern oder Builds.
- [ ] **Schritt 2: Server im Browser** mit den echten Sicherheitsregeln und dem Demo-Stammbaum, gedruckt mit Edge ohne Fenster. Für „Ahnen, 3 Generationen“, „Nahe Familie“ und „Gesamt“ in A4 und A3: Seitenzahl gleich der Anzeige, Papiergröße richtig, keine leere Seite, keine Verstöße gegen die Sicherheitsregeln in der Konsole.
- [ ] **Schritt 3: Desktop-App** mit einer Kopie der Demo-Daten in eigenem Datenordner, nie mit der installierten App: PDF in allen drei Größen, Abbruch in beiden Dialogen.
- [ ] **Schritt 4: Inhalt der PDFs.** Text auslesen: Beim großen Blatt „Gesamt“ stehen alle 257 Personen genau einmal. Mit einer als privat gekennzeichneten Person stimmt der Inhalt für alle drei Möglichkeiten, auch der innere Titel.
- [ ] **Schritt 5: Ansehen** bei 1280 × 800 und 375 × 800: Vorschau, Hinweise, Tastatur, „← Zurück“ zum Baum mit derselben Ansicht. Ausdruck mit großer Schrift, Auswahl und Zoom gleicht dem ohne.
- [ ] **Schritt 6: Umfang.** 500 erfundene Personen, „Gut lesbar“ auf A4: Die Seite reagiert auf eine Änderung in höchstens 2 Sekunden. Dauert es länger, Vorschau auf die ersten 20 Blätter begrenzen und die übrigen nur für den Druck einblenden.
- [ ] **Schritt 7: Gegen die Liste der Muster prüfen,** durch jemanden, der die Seite nicht geschrieben hat.
- [x] **Schritt 8: Mit dem Benutzer:** ein echter Ausdruck bei 100 %. Eine Karte misst rund 40 × 19 mm; bei der nahen Familie passen die geklebten Blätter aneinander.
- [ ] **Schritt 9: Ergebnisse eintragen** in der Testdokumentation und im Status des Entwurfs. Nicht Geprüftes, etwa Firefox, Safari, macOS und Linux, steht dort ausdrücklich.
- [ ] **Schritt 10: Commit** `Record the checks of printing`

**Halt:** Merge nach `main`, Push zu Gitea, neue Version, Server, Demo und Pakete brauchen je ein eigenes Ja.

**Rückweg:** Es kommen nur Seite, Knopf und zwei Kanäle der Desktop-App dazu. Datenbank und Einstellungen bleiben gleich; der vorige Stand läuft mit denselben Daten weiter.
