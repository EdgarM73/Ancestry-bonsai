# Medien an Belegen und Ereignissen: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 01.01.2027 freigegeben und gebaut, auf `main`, noch in keiner Version. Ergebnisse: [Testdokumentation](Testdokumentation.md#medien-an-belegen-und-ereignissen).**

**Ziel:** Das Foto einer Urkunde steht bei der Angabe, die es belegt: am Beleg, an der Quelle oder am Ereignis. Auf einem Gruppenfoto lassen sich Personen mit einem Rechteck markieren.

**Aufbau:** Tabelle, Abgleich, Papierkorb, Zusammenführen, GEDCOM und der Schutz privater Personen kennen die neuen Ziele und den Ausschnitt seit dem [Fundament](Plan-Datenbankversion.md). Hier entsteht die Oberfläche. Im Speichern ändert sich nur eines: `linkMedia` darf den Ausschnitt einer vorhandenen Zuordnung ändern.

**Technik:** React 19, TypeScript 7, Electron 45, Vitest 5

**Entwurf:** [Konzept-Forschung.md](Konzept-Forschung.md#f6-medien-an-belegen-und-ereignissen), F6. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Keine neue Tabelle oder Spalte, keine neue Abhängigkeit, kein neuer Kanal.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und Bildern in einem Wegwerf-Ordner, nie mit dem Datenordner des Nutzers.
- Commit, Push, Version und echte Geräte nur nach eigenem Auftrag.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Wo steht **Medium hinzufügen** | bei jedem Beleg, bei jeder Quelle und an jeder Ereigniszeile, neben **Beteiligte hinzufügen** | F6 |
| Auswahl | dasselbe Formular wie bei der Person, auch **Foto aufnehmen** in der Android-App | F6, gemeinsames Teil |
| Besitzer | Am Beleg und Ereignis bleibt es die Person oder Partnerschaft, an der Quelle gibt es keinen. | [Festlegung im Fundament](Plan-Datenbankversion.md#inhalt) |
| Kleines Bild | 64 Pixel hoch. Gelesen wird es erst, wenn es sichtbar ist, und je Bild nur einmal, auch an mehreren Stellen. | Jede Vorschau liest eine ganze Bilddatei, auf dem Handy oft vom Server. |
| Groß ansehen | Ein Klick öffnet ein Fenster (`dialog`). Es ersetzt überall das heutige Vergrößern an Ort und Stelle. Das Bild passt immer ganz hinein. | Beim Aufziehen rollt die Seite nicht. |
| Datei ohne Vorschau, etwa PDF | statt des kleinen Bildes ein Knopf mit dem Titel; im Fenster die heutige Meldung, ohne **Person markieren** | Die App stellt nur Bilder dar. |
| Liste **Medien** der Person | unverändert: Jedes Bild der Person erscheint dort einmal, auch das vom Beleg. | heutiges Verhalten |
| **Zuordnung entfernen** | am Beleg, Ereignis oder an der Quelle nur diese eine Zuordnung; in der Liste der Person wie bisher alle | Sonst verschwände mehr, als der Knopf zeigt. |
| **Person markieren** | im großen Fenster: Person wählen, Rechteck aufziehen, **Speichern**. Nur bei Bildern und für **Verwalten** und **Bearbeiten**. | F6 |
| Maus und Finger | Ziehen zieht ein neues Rechteck auf; während dessen rollt die Seite nicht (`touch-action: none`). | Handy |
| Tastatur | Beim Start steht ein Rechteck in der Mitte. Pfeiltasten verschieben, mit Umschalt ändern sie die Größe, in Schritten von 2 Prozent. | ohne Maus bedienbar |
| Wo steht die Markierung | Hat die Person schon eine Zuordnung zu dem Bild ohne Ereignis und Beleg, bekommt diese den Ausschnitt, sonst entsteht eine. Je Person und Bild gibt es ein Rechteck; ein neues ersetzt es. | Das Bild steht danach auch bei der Person. |
| Namen ansehen | Im großen Fenster liegen die Rechtecke über dem Bild, der Name ist ein Knopf zur Person. Darunter dieselben Namen als Liste. | auch mit Vorleseprogramm |
| Entfernen | Bei jedem Namen im Fenster: **Markierung entfernen** nimmt nur das Rechteck weg. **Person vom Bild entfernen** löst ihre Zuordnung ohne Ereignis und Beleg. | Markieren ordnet zu. Wer versehentlich eine private Person wählt, muss auch die Zuordnung loswerden, sonst bleibt das Bild für **Ansehen** verborgen. |
| Ausgeblendete und private Personen | Ihre Rechtecke und Namen fehlen. Für **Ansehen** fehlt wie bisher das ganze Bild. | Schutz im Fundament, F6 Regel 3 |
| GEDCOM | Ausschnitte stehen weiter nur im Bericht beim Export. | Fundament |

**Grenzen, die damit bleiben**

- Auf der Seite **Medien** lassen sich weiterhin keine Zuordnungen anlegen; markiert wird aber auch dort.
- Eine Urkunde an einer Quelle sieht **Ansehen** nur, wenn sie zugleich einer sichtbaren Person zugeordnet ist (F6 Regel 4).
- Nennt eine Urkunde jemanden, den niemand vermerkt hat, erkennt die App das nicht.
- Wer auf der Urkunde einer Quelle eine sichtbare Person markiert, macht sie auch für **Ansehen** sichtbar. Das Fenster sagt das vor dem Speichern.
- Das Porträt nutzt das Rechteck erst in Etappe 7.

## Muster der Oberfläche

Vorbilder sind **Medien** ([Media.tsx](../src/renderer/src/Media.tsx)) für Formular und Vorschau und **Beteiligte** ([Participants.tsx](../src/renderer/src/Participants.tsx)) für alles an einer Ereigniszeile.

| Stelle | So wird sie gebaut | Was es entschieden hat |
|---|---|---|
| Hinzufügen | `link-button` mit der Angabe in der Beschriftung („Taufe: Medium hinzufügen“), danach `MediaForm` | Beteiligte, gemeinsames Teil |
| Ereigniszeile | Bilder und Knopf in `EventLine`, damit Personenseite und **Beziehungen** sie ohne eigenen Code zeigen | Beteiligte |
| Kleines Bild | `button.media-preview` mit `aria-label` | Medien |
| Person wählen | `PersonPicker` | Beziehungsformular, Aufgaben |
| Speichern und Fehler | `useSave`, `FormActions` | gemeinsame Teile |
| Entfernen | `window.confirm` | Belege, Medien |
| Großes Bild | `dialog` mit `showModal`; ein gemeinsames Teil dafür gibt es noch nicht | Bedarf des Rechtecks, neu |

## Worauf die Prüfung am Ende achten soll

1. **Ansehen:** keine Knöpfe; ein Bild an Beleg, Quelle oder Ereignis einer privaten Person wird weder gezeigt noch geladen (Aufgaben 1 bis 3).
2. Dasselbe Bild an Person und Beleg: **Zuordnung entfernen** am Beleg lässt es bei der Person (Aufgabe 2).
3. Das Rechteck liegt bei jeder Fensterbreite auf derselben Stelle des Bildes, auch bei hochkant aufgenommenen Fotos und bei den verkleinerten Fassungen auf dem Handy (Aufgaben 4 und 5).
4. Zwei Geräte markieren dieselbe Person verschieden: danach gibt es ein Rechteck, notfalls nach der Wahl unter **Angaben prüfen**, und keinen Fehler (Aufgabe 1).
5. Nach Speichern, Abbrechen und Schließen des Fensters steht der Fokus wieder am benutzten Knopf (Aufgaben 2 bis 4).

---

### Aufgabe 1: Regeln und Ausschnitt

**Dateien:** neu `src/shared/media-links.ts`, `media-links.test.ts`; `src/main/media-db.ts`, `src/main/media.test.ts`, `src/main/sync.test.ts`, `src/shared/api.ts`

```ts
/** Wohin ein Medium kommt. Ein Beleg nennt immer auch seine Person oder Partnerschaft. */
export type LinkTarget =
  | { personId: string; citationId?: string; fact?: EventFact; detailId?: string }
  | { relationshipId: string; citationId?: string; fact?: EventFact; detailId?: string }
  | { sourceId: string }
/** Zuordnungen genau an dieser Stelle: Beleg, Ereignis oder Quelle. */
export function linksAt(links: MediaLink[], place: { citationId: string } | EventRef | { sourceId: string }): MediaLink[]
/** Alle markierten Personen eines Bildes, je Person eine. */
export function marksOf(links: MediaLink[], mediaId: string): Array<MediaLink & { personId: string; region: MediaRegion }>
```

`linkMedia`: Gibt es die Zuordnung schon und kommt `region` mit, wird ihr Ausschnitt geändert; `region: null` entfernt ihn. Ohne `region` bleibt die Meldung „bereits zugeordnet“.

- [x] **Schritt 1: Tests:** beide Funktionen; Ausschnitt setzen, ändern, entfernen, ungültig; Ändern und Entfernen kommen auf dem zweiten Gerät an; zwei verschiedene Ausschnitte vor dem Abgleich ergeben einen oder eine Angabe zum Prüfen.
- [x] **Schritt 2:** umsetzen; `linkMedia` in `api.ts` nimmt dafür `region: null` an.

### Aufgabe 2: Beleg und Quelle

**Dateien:** neu `src/renderer/src/MediaAt.tsx`; `Media.tsx`, `Sources.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx`

```tsx
/** Kleine Bilder einer Stelle, dazu „Medium hinzufügen“ und „Zuordnung entfernen“. */
export function MediaAt({ target, label }: { target: LinkTarget; label: string }): JSX.Element
```

Bestand, Bilder und Rückmeldungen kommen aus einem `MediaContext` wie `ParticipantsContext`. `MediaForm` nimmt statt `owner` ein `target`.

- [x] **Schritt 1: Tests:** hinzufügen und entfernen an Beleg und Quelle; das Bild wird erst nach dem Aufklappen gelesen; bei **Ansehen** nur die Bilder; Grenze 2.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 3: Ereignisse

**Dateien:** `Participants.tsx`, `MediaAt.tsx`, `PersonPage.tsx`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** Geburt, Tod, weiteres Ereignis, Heirat und Scheidung; die Geburtszeile erscheint auch, wenn sie nur ein Bild hat; Art ohne Beteiligte (Wohnort) bekommt trotzdem **Medium hinzufügen**; private Person bei **Ansehen**.
- [x] **Schritt 2:** umsetzen. `PartnershipParticipants` zeigt Heirat und Scheidung auch dann, wenn nur ein Bild daran hängt.

### Aufgabe 4: Großes Bild und Person markieren

**Dateien:** neu `src/renderer/src/MediaViewer.tsx`, `region.ts`, `region.test.ts`; `Media.tsx`, `styles.css`, `pages.test.tsx`

```ts
export interface Point { x: number; y: number }
/** Rechteck als Anteil des Bildes aus zwei Punkten, auf das Bild begrenzt. */
export function regionFrom(start: Point, end: Point, box: { width: number; height: number }): MediaRegion
/** Verschieben oder, mit „resize“, vergrößern um 2 Prozent; bleibt im Bild. */
export function nudge(region: MediaRegion, key: string, resize: boolean): MediaRegion
```

Die Rechtecke liegen in Prozent in einem Rahmen, der genau so groß wie das angezeigte Bild ist.

- [x] **Schritt 1: Tests:** beide Funktionen an den Rändern und rückwärts gezogen; Namen und Liste; markieren, ersetzen, entfernen; Tastatur; bei **Ansehen** und bei Dateien ohne Bild kein **Person markieren**; gefährlicher Name bleibt Text.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 5: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln, auch als **Ansehen**, mit erfundenen Hoch- und Querformaten; Rechteck mit Maus, simuliertem Finger und Tastatur; die fünf Punkte oben.
- [x] **Schritt 2:** „Fertig, wenn“ aus F6 mit in der Oberfläche angelegten Zuordnungen, auch einem Bild nur an einer Quelle: Export, Bildersicherung und Bilder für unterwegs enthalten es.
- [x] **Schritt 3:** alle Tests, beide Typprüfungen, beide Builds, Fassung für das Handy.
- [x] **Schritt 4:** Bedienungsanleitung, Hilfe, Testdokumentation, README, Status in Konzept und Plänen.
- [ ] **Offen danach, je nur mit eigenem Auftrag:** Desktop-App, Pixel 7a mit dem Finger, Abgleich zwischen echten Geräten.
