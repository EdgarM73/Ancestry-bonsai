# Verwandtschaft berechnen: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Zwei Personen auswählen und lesen, wie sie verwandt sind, samt dem Weg über die gemeinsamen Vorfahren.

**Aufbau:** Eine reine Funktion findet alle Wege, eine zweite benennt sie auf Deutsch. Eine neue Seite zeigt beides. Datenbank, Server und Abgleich bleiben unberührt.

**Technik:** React 19, TypeScript 7, Vitest 5 mit `renderToStaticMarkup`

**Entwurf:** [Konzept-Verwandtschaft.md](Konzept-Verwandtschaft.md), freigegeben am 30.12.2026 mit allen Empfehlungen. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Gearbeitet wird direkt im Projektordner, ohne Unteragenten. Commit, Push und neue Version brauchen je ein eigenes Ja.
- Keine neue Abhängigkeit, keine neue Anfrage, kein neuer Aufbau der Datenbank.
- Texte auf Deutsch, Bezeichner auf Englisch. Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten.
- Tests zuerst; nach jeder Aufgabe bestehen sie und beide Typprüfungen (`npx tsc --noEmit -p tsconfig.node.json` und `-p tsconfig.web.json`).

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Neutrale Form bei Geschwistern | „Bruder oder Schwester“ statt „Geschwister“ | „ist Geschwister von“ ist kein richtiges Deutsch |
| Klartext ab dem 2. Grad | „Bilbo Beutlin ist ein Cousin von Primula Beutlin, der Mutter von Frodo Beutlin.“ | kommt ohne Genitiv von Namen aus („Hans'“) |
| Hinweis auf ausgeblendete Private | die vorhandene Zeile „Ausgeblendete private Personen: 3.“ | steht so schon auf fünf Seiten; Besucher sehen sie nie, weil der Server ihnen diese Personen nicht schickt |
| Auswahl | steht in der gezeigten Ansicht (`View`) und ersetzt sie | „Zurück“ führt von einer Person zum Ergebnis und vom Ergebnis zur Ausgangsperson |
| Obergrenze | 20.000 Linien je Person und 200.000 Vergleiche, nahe zuerst | nur bei sehr vielen Verwandtenehen erreichbar |
| Doppelte Wege | Gleiche Linien über leibliche und über Adoptiveltern zählen einmal, als leiblich | sonst stünden Geschwister doppelt da |
| Partner eines Vorfahren | kein eigener Weg, wenn er selbst Elternteil derselben Person ist | sonst wäre jede Mutter auch „Stiefmutter“ |

**Muster für die Seite:** `MergePage` (geht von einer Person aus, sucht eine zweite), Auswahl über `PersonPicker` wie in `RelationshipPanel`, Aufklappen mit `<details className="card">` wie in `CheckPage`, Namen als `name-button`, Nebentexte als `hint`, höchstens 960 Pixel breit wie die übrigen Seiten.

## Worauf die Prüfung am Ende achten soll

1. Halbgeschwister mit nur einem erfassten Elternteil: Die App behauptet nicht „Halbbruder“ (Aufgabe 2).
2. Ein Kreis in beschädigten Daten: Die Suche endet (Aufgabe 1).
3. Eine Person ist zugleich Vorfahr und auf anderem Weg Onkel: Beide Wege erscheinen (Aufgabe 1).
4. Die zweite Person wird gelöscht, während das Ergebnis im Verlauf steht: Das Feld ist leer, die Seite stürzt nicht ab (Aufgabe 3).
5. Adoptivkind, dessen Adoptivvater auch leiblich verwandt ist: Beides erscheint, Adoption zuerst (Aufgabe 1).

## Dateien

| Datei | Aufgabe |
|---|---|
| neu `src/shared/kin-ways.ts` mit Test | Wege finden |
| neu `src/shared/kin-terms.ts` mit Test | Wege benennen |
| neu `src/renderer/src/KinshipPage.tsx`; `App.tsx`, `PersonPage.tsx`, `styles.css`, `pages.test.tsx` | Seite und Knopf |
| `HelpPage.tsx`, `docs/` | Unterlagen |

---

### Aufgabe 1: Wege finden

**Liefert:**

```ts
export type Origin = 'birth' | 'adoptive' | 'foster'
export interface KinWay {
  /** Von der ersten Person aufwärts bis unter den gemeinsamen Vorfahren; leer, wenn sie selbst der Vorfahr ist. */
  first: string[]
  second: string[]
  /** Eine Person oder ein Paar. */
  ancestors: string[]
  origin: Origin
  /** Bei Angeheirateten: wer nur über die Partnerschaft dazugehört. Die Linien gelten dann für dessen Partner. */
  partner?: { side: 'first' | 'second'; personId: string; married: boolean; ended: boolean }
}
export interface ChainStep { personId: string; relation?: 'partner' | 'parent' | 'child' }
export interface KinResult { ways: KinWay[]; limited: boolean; chain: ChainStep[] }
export function findKinWays(firstId: string, secondId: string, relationships: Relationship[]): KinResult
```

- [x] **Tests:** Eltern, Großeltern, Geschwister genau einmal, Cousins mit Paar als `ancestors`; Vorfahr und Onkel zugleich; Adoption vor leiblichen Wegen, Pflege; Partner selbst, Schwager beidseitig, Schwieger- und Stiefeltern; eigene Mutter ist keine Stiefmutter; Kette nur ohne Wege; unverbunden; Kreis endet; Mittelerde Frodo und Bilbo in beiden Richtungen; alle Paare in Game of Thrones enden, das langsamste unter 200 ms.
- [x] **Umsetzen:** Linien je Person in der Breite nach oben sammeln. Je gemeinsamem Vorfahren zwei Linien verbinden, wenn sie sonst niemanden gemeinsam haben. Gleiche Linien mit verschiedenem Vorfahren zu einem Paar zusammenfassen.

### Aufgabe 2: Wege benennen

**Braucht:** `KinWay`. **Liefert:**

```ts
export interface KinNames { person: (id: string) => Person; parentsByBirth: (id: string) => string[] }
export interface KinDescription { title: string; sentence: string; explanation?: string }
/** Nennt, was die zweite Person für die erste ist. */
export function describeWay(way: KinWay, firstId: string, secondId: string, names: KinNames): KinDescription
```

- [x] **Tests:** jede Zeile beider Tabellen des Konzepts, männlich, weiblich und ohne Geschlecht; ab dem dritten „Ur“ gezählt; Halbgeschwister nur bei je zwei erfassten Elternteilen; Adoption und Pflege direkt und „über Adoption“; Klartext in beiden Richtungen; frühere Partnerschaft.
- [x] **Umsetzen.**

### Aufgabe 3: Seite

**Braucht:** beide Funktionen. **Liefert:**

```ts
interface KinshipPageProps {
  people: Person[]; relationships: Relationship[]; firstId?: string; secondId?: string
  onSelect: (firstId: string | undefined, secondId: string | undefined) => void
  onOpen: (personId: string) => void
}
```

- [x] **Tests** in `pages.test.tsx`: ohne zweite Person nur die Suche; mit Ergebnis Satz, weitere Wege, gemeinsame Vorfahren; mehr als fünf Wege nennen den Rest; Kette; ohne Verbindung der Satz „In diesem Stammbaum ist keine Verbindung zwischen den beiden erfasst.“; gelöschte zweite Person; Seite in der Prüfung mit `attack`; Knopf auch ohne Recht zum Bearbeiten.
- [x] **Umsetzen:** Seite, Ansicht `kinship` in `App.tsx`, Knopf **Verwandtschaft berechnen** unter **Familie**. Auf dem Handy stehen die Linien untereinander, Namen sind dort so hoch wie in der Familie.

### Aufgabe 4: Prüfen und beschreiben

- [x] `npm test`, `npm run build`, `npm run build:server`.
- [x] Im Browser gegen einen lokalen Server mit Mittelerde, bei 1280 × 800, 375 × 800 und 870 × 360: auswählen, tauschen, Person öffnen und zurück, nur mit der Tastatur.
- [x] Bedienungsanleitung, Hilfe, README, Testdokumentation und Status des Konzepts.

**Rückweg:** Die Funktion liest nur. Der vorige Stand läuft mit denselben Daten weiter.
