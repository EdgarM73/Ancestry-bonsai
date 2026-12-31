# Listen und Familienblatt: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Ziel:** Von der Seite einer Person aus eine Ahnenliste, eine Nachkommenliste oder ein Familienblatt ansehen, drucken und als PDF speichern.

**Aufbau:** Reine Funktionen ordnen die Personen und vergeben Nummern. Eine neue Seite zeigt das Ergebnis als fließenden Text, den der Browser in Blätter umbricht. Datenbank und Abgleich bleiben unberührt.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`

**Entwurf:** [Konzept-Alltag.md, A1](Konzept-Alltag.md#a1-listen-und-familienblatt), freigegeben am 31.12.2026. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Gearbeitet wird direkt im Projektordner, ohne Unteragenten. Commit, Push und neue Version brauchen je ein eigenes Ja.
- Keine neue Abhängigkeit, kein neuer Aufbau der Datenbank, kein neuer Kanal zwischen Fenster und Hauptprozess.
- Texte auf Deutsch, Bezeichner auf Englisch. Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten.
- Tests zuerst; nach jeder Aufgabe bestehen sie und beide Typprüfungen.

## Vorab geprüft

Electron 45 druckt „Seite 1 von 6“ ins PDF, wenn die Seitenzahl in `@page { @bottom-right { … } }` steht, auch über `adoptedStyleSheets`. Browser, die das nicht kennen, sollten die Zeile weglassen; geprüft ist das nicht.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Private weglassen | Die Linie endet bei der weggelassenen Person; die Seite weist darauf hin | sonst stünde ein Enkel ohne erkennbaren Zusammenhang in der Liste |
| Private ersetzen | Nummern und Reihenfolge entstehen aus den echten Angaben, ersetzt wird erst die Anzeige. Heirat, Ereignisse, Notizen und Belege einer Beziehung fehlen, sobald ein Partner privat ist | `protectPeople` entfernt Geschlecht und Geburtsjahr; Beziehungen schützt es nicht |
| Ausführlicher Eintrag | Ahnen: unter der kleinsten Nummer. Nachkommen: in der frühesten Generation | bei begrenzter Tiefe fehlen sonst Kinder, die an anderer Stelle Platz hätten |
| Mehr als zwei Eltern | Vater ist der erste Mann, Mutter die erste Frau, freie Plätze füllt die Reihenfolge der Eintragung. Übrige stehen als „Weitere Eltern“ dabei | nichts fällt stillschweigend weg |
| Nachkommen | auch Adoptiv- und Pflegekinder, mit Zusatz | wie **Nachkommen auflisten** |
| Kinder verschiedener Partner | „Kind mit …“, sobald der andere Elternteil nicht eindeutig ist | die Gliederung bleibt einfach |
| Reihenfolge der Kinder | nach Geburtsjahr, ohne Jahr am Ende | |
| Einrückung | höchstens sechs Stufen | über 40 Generationen passten sonst nicht aufs Blatt |
| Familienblatt | Bei mehreren Familien wählt ein Feld aus. Kinder ohne zweiten Elternteil bilden eine eigene Familie. **Generationen** fehlt | ein Blatt je Familie |
| Papier | A4 hoch | Fließtext braucht nichts anderes |
| PDF | Kanal `print:pdf` bekommt die Angabe `tree` oder `list` für Fenstertitel und Dateiname (`liste-JJJJ-MM-TT.pdf`) | der Dateiname verrät keine Namen |
| Android-App | Verweis und Seite heißen dort **Liste anzeigen**, ohne Druckknöpfe | Drucken folgt mit Nr. 7 |

## Worauf die Prüfung am Ende achten soll

1. Ein privater Name steht weder im Text noch im Titel oder in den Eigenschaften des PDFs, auch nicht über eine Heirat oder einen Beleg (Aufgaben 2 und 4).
2. Ein Kreis in beschädigten Daten: Die Liste endet (Aufgabe 1).
3. Nummern jenseits von 53 Generationen sind exakt (Aufgabe 1).
4. Eltern mit gleichem oder fehlendem Geschlecht verlieren keinen Elternteil (Aufgabe 1).
5. Die Ausgangsperson ist selbst privat und wird weggelassen: eine Meldung statt einer leeren Seite (Aufgabe 2).

## Dateien

| Datei | Aufgabe |
|---|---|
| neu `src/shared/person-list.ts` mit Test | Personen ordnen und nummerieren |
| neu `src/renderer/src/ListPage.tsx` (Formular), `ListPaper.tsx` (Papier) | Seite und Vorschau |
| `usePageSize.ts`, `styles.css`, `App.tsx`, `PersonPage.tsx`, `pages.test.tsx` | Einbindung |
| `src/shared/api.ts`, `src/main/index.ts`, `src/main/print.ts` mit Test | PDF-Name |
| `HelpPage.tsx`, `docs/` | Unterlagen |

---

### Aufgabe 1: Ordnen und nummerieren

**Liefert** in `src/shared/person-list.ts`:

```ts
export interface ListPartner { personId: string; relationship: Relationship; see?: string }
export interface ListEntry {
  number: string
  personId: string
  /** 0 für die Ausgangsperson. */
  generation: number
  origin?: 'adoptive' | 'foster'
  /** Nummer des ausführlichen Eintrags. */
  see?: string
  partners: ListPartner[]
  /** Ahnenliste: erfasste Eltern ohne eigene Nummer. */
  otherParentIds: string[]
  /** Nachkommenliste: der andere Elternteil, wenn er sonst nicht eindeutig wäre. */
  coParentIds: string[]
}
export interface PersonList { entries: ListEntry[]; limited: boolean; cut: boolean }
export interface FamilyUnit { partnerId?: string; relationship?: Relationship; children: Array<{ personId: string; origin?: 'adoptive' | 'foster' }> }

export function parentIdsOf(personId, people, relationships, hidden: Set<string>): string[]
export function listAncestors(rootId, people, relationships, generations, hidden: Set<string>): PersonList
export function listDescendants(rootId, people, relationships, generations, hidden: Set<string>): PersonList
export function partnersOf(personId, people, relationships, hidden: Set<string>): ListPartner[]
export function familyUnits(personId, people, relationships, hidden: Set<string>): FamilyUnit[]
```

`limited`: weitere Generationen sind erfasst. `cut`: eine Linie endet an einer weggelassenen Person.

- [x] **Schritt 1: Tests** für das von Hand gerechnete Beispiel (1, 2, 3, 4, 7), Ahnenschwund („siehe“), Kreis, 60 Generationen (`2n` exakt), gleiches und fehlendes Geschlecht, dritte Eltern, Adoptiveltern nur ohne leibliche, weggelassene Person, Nachkommen mit zwei Partnern, Kind zweier Nachkommen, Familien einer Person mit zwei Partnern und einem Kind ohne zweiten Elternteil. Dazu über die drei Beispielstammbäume: jede Person der Liste genau einmal ohne „siehe“, bei den Nachkommen dieselben Personen wie `collectKin`.
- [x] **Schritt 2:** Sie scheitern. **Schritt 3:** Umsetzen, Breitensuche mit `BigInt`. **Schritt 4:** Sie bestehen.

### Aufgabe 2: Seite und Vorschau

- [x] **Schritt 1: Tests** in `pages.test.tsx`: alle drei Formen mit Nummern; je Einstellung für private Personen kein geschützter Name, keine Heirat und kein Beleg; Hinweis bei Notizen oder Belegen; private Ausgangsperson; Schadcode-Tabelle mit Notizen, Ereignissen und Belegen; ohne `canPrint` keine Druckknöpfe; Verweis auf der Seite der Person.
- [x] **Schritt 2:** `ListPaper` und `ListPage` nach dem Muster von `PrintPage`; `usePageSize(page, title, flowing?)` mit Rändern und Seitenzahl.
- [x] **Schritt 3:** `App.tsx`: Ansicht `{ page: 'list'; personId }`, Menüpunkt **Personen**, Hinweis auf ausgeblendete Private.
- [x] **Schritt 4: Druckstile** mit festen Größen; ein Eintrag wird nicht zerrissen, eine Überschrift steht nicht allein am Seitenende.

### Aufgabe 3: PDF in der Desktop-App

- [x] **Schritt 1: Test** für `pdfNames(kind)` in `print.test.ts`: `tree`, `list`, alles andere wird abgelehnt.
- [x] **Schritt 2:** Umsetzen und anbinden.

### Aufgabe 4: Prüfen und Unterlagen

- [x] **Schritt 1:** Alle Tests in zwei Teilen, danach mobile Tests, beide Typprüfungen, Bau von Desktop und Server.
- [x] **Schritt 2:** Demo-Server im Browser bei 375, 900 und 1280 Pixel Breite, ohne waagerechtes Scrollen und ohne Fehler in der Konsole.
- [x] **Schritt 3:** PDFs mit Electron erzeugen und auslesen: Personen, Nummern, Seitenzahlen, private Namen bei allen drei Einstellungen.
- [x] **Schritt 4:** Anleitung, Hilfe, README, Entwurf und Testdokumentation.

**Bleibt beim Auftraggeber:** ein echter Ausdruck auf Papier und der Speicherdialog der Desktop-App.
