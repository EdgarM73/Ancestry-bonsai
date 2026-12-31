# Fächerdiagramm: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Viele Ahnen einer Person auf einen Blick und auf einem Blatt.

**Aufbau:** Eine reine Berechnung in `src/shared` liefert Felder und Textkästen. Bildschirm und Druck zeichnen dieselben Felder. Zoom und Verschieben des Baums werden ein gemeinsamer Baustein. Datenbank, Server und Abgleich bleiben unberührt.

**Technik:** React 19, TypeScript 7, SVG, Vitest 5

**Entwurf:** [Konzept-Alltag.md, A3](Konzept-Alltag.md#a3-fächerdiagramm), freigegeben am 31.12.2026. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Gearbeitet wird direkt im Projektordner, ohne Unteragenten. Commit, Push und neue Version brauchen je ein eigenes Ja.
- Keine neue Abhängigkeit, keine neue Anfrage. Texte auf Deutsch, Bezeichner auf Englisch.
- Prüfen nur mit den Beispielstammbäumen oder erfundenen Daten.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Mitte | die Person, die beim Umschalten ausgewählt ist; ein Klick im Fächer ändert sie nicht, **Zur Mitte machen** und **Im Stammbaum zeigen** schon | wie im Entwurf |
| Niemand ausgewählt | der Baum bleibt stehen, bis jemand gewählt ist | wie bei **Ahnen** |
| Generationen | 3 bis 7, zu Beginn 4 | passt auf einen üblichen Bildschirm |
| Schrift | 8 Punkt; bis Generation 2 am Bogen, danach zum Rand hin | |
| Zeilen je Feld | so viele, wie am inneren Rand Platz haben; die letzte für die Lebensdaten, bei nur einer Zeile entfallen sie | |
| Lange Namen | umbrechen, dann mit „…“ gekürzt; der volle Name steht im Hinweis beim Zeigen | nichts ragt ins Nachbarfeld |
| Farben | vier blasse Töne ab den Großeltern, Trennlinien überall | in Schwarzweiß trennt die Lage |
| Adoption, Pflege | gepunkteter Bogen zwischen Kind und Elternteil | wie die gepunktete Linie im Baum |
| Druck | ein Blatt A4 oder A3, das der Fächer ausfüllt | ein kleiner Fächer wird vergrößert |
| Private beim Druck | weggelassene Felder sind leer, auch ihre Ahnen | wie bei der Ahnenliste |
| **Zweig ausblenden** | fehlt im Fächer | er betrifft Nachkommen |

## Worauf die Prüfung am Ende achten soll

1. Ein Kreis in beschädigten Daten: Der Fächer wird trotzdem fertig (Aufgabe 1).
2. Die Person in der Mitte wird gelöscht oder ausgeblendet: kein leerer Bildschirm (Aufgabe 2).
3. Eine ältere Version liest die gemerkte Ansicht **Fächer**: Sie zeigt **Gesamt** (Aufgabe 2).
4. Name einer privaten Person in Titel, Hinweistext oder Vorleseliste des Ausdrucks (Aufgabe 3).
5. Der Baum zoomt, verschiebt und startet nach dem Umbau wie vorher (Aufgabe 2).

## Dateien

| Datei | Aufgabe |
|---|---|
| neu `src/shared/fan-chart.ts` mit Test; `person-list.ts` gibt `Kin` heraus | 1 |
| neu `src/renderer/src/ZoomCanvas.tsx`, `FanChart.tsx`; `FamilyTree.tsx`, `TreePage.tsx`, `tree-layout.ts`, `App.tsx`, `SettingsPage.tsx`, `settings.ts`, `types.ts`, `styles.css` | 2 |
| `PrintPage.tsx`, `PrintSheets.tsx`, `print-layout.ts`, `pages.test.tsx` | 3 |
| `HelpPage.tsx`, `docs/`, `README.md` | 4 |

---

### Aufgabe 1: Berechnung

```ts
export interface FanCell {
  number: number            // Kekule
  generation: number
  personId?: string
  origin?: 'adoptive' | 'foster'
  branch?: 0 | 1 | 2 | 3    // Großelternlinie
  path: string
  link: string              // Bogen am inneren Rand
  box: Box & { rotate: number }
  lines: number
}
export function buildFan(rootId: string, people: Person[], relationships: Relationship[], generations: number, hidden?: Set<string>): Fan
```

- [x] Tests: Vater links, mehrfache Vorfahren, Kreis, Adoption, Weglassen; bei 3 bis 7 Generationen liegt jede Ecke jedes Textkastens im eigenen Feld.
- [x] Umsetzen, Tests bestehen.

### Aufgabe 2: Ansicht

- [x] `ZoomCanvas` aus `FamilyTree` lösen, ohne dessen Verhalten zu ändern.
- [x] Ansicht **Fächer** mit Generationen, **Zur Mitte machen**, Tastatur und Vorleseliste; Einstellung für den Start.

### Aufgabe 3: Druck

- [x] Ein Blatt, Titel „Ahnen von …“, private Personen in allen drei Arten.

### Aufgabe 4: Prüfen und Unterlagen

- [x] Browser bei 375, 900 und 1280 Pixel Breite, Baum und Fächer; PDF mit fünf Generationen auf A4 ansehen.
- [x] Alle Tests, beide Typprüfungen, beide Bauten; Anleitung, Hilfe, README, Entwurf und Testdokumentation.
