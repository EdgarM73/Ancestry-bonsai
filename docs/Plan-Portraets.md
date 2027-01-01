# Porträts im Stammbaum: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 01.01.2027 freigegeben und umgesetzt; seit dem 01.01.2027 in `main` und seit 2.14.0 enthalten.**

**Ziel:** Aus einem Bild einer Person wird ihr Porträt. Es steht auf der Karte im Stammbaum, im Ausdruck des Baums und auf der Seite der Person.

**Aufbau:** Tabelle, Speichern, Abgleich, Papierkorb, Zusammenführen und der Schutz privater Personen kennen Porträts seit dem [Fundament](Plan-Datenbankversion.md). Hier entsteht die Oberfläche.

**Technik:** React 19, TypeScript 7, Electron 45, Vitest 5

**Entwurf:** [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md#5-porträts-im-stammbaum), Nr. 5; Etappe 7 in [Plan-Datenbankversion.md](Plan-Datenbankversion.md#oberflächen-etappen-2-bis-7). Sie gelten, wo dieser Plan schweigt.

## Seit dem Konzept geändert

| Damals | Heute |
|---|---|
| neuer Aufbau der Datenbank, alle Geräte müssen aktualisiert werden | Schema 12 mit der Tabelle `portraits` läuft seit 2.10.0. Es ändert sich nichts an der Datenbank. |
| Übertragung im Abgleich ungeklärt | geklärt und gebaut: das Bild getrennt, im Paket nur die Prüfsumme; bei zwei Porträts gilt das spätere |
| eine ältere Version fordert zum Aktualisieren auf | Das tut sie nur vor 2.10.0. 2.10.0 bis 2.13.0 gleichen Porträts ab, zeigen sie aber nicht. |
| Ausschnitt frei zu wählen | Seit 2.12.0 gibt es das große Bildfenster und Rechtecke je Person. Ein Rechteck dient als Vorschlag. |
| Bilder kommen vom PC oder Handy | Seit 2.13.0 lassen sie sich auch im Browser hochladen, und die Desktop-App holt sie vom Server. |
| Schutz privater Personen offen | Für **Ansehen** und den Lesezugang gebaut und getestet. Offen ist nur der Druck. |

## Regeln für alle Aufgaben

- Keine neue Tabelle oder Spalte, keine neue Abhängigkeit, kein neuer Kanal (`portraits:list`, `portraits:save`, `portraits:delete` gibt es).
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und Bildern in einem Wegwerf-Ordner.
- Commit, Push, Version und echte Geräte nur nach eigenem Auftrag.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Wo steht **Als Porträt verwenden** | auf der Seite der Person, bei jedem Bild in ihrer Liste **Medien**. Nicht auf der Seite **Medien**, nicht bei Bildern einer Partnerschaft. | Nur dort steht fest, wessen Porträt es wird. |
| Wer und welche Dateien | **Verwalten** und **Bearbeiten**; nur Bilder, die die App anzeigen kann | wie **Person markieren** |
| Ausschnitt wählen | Fenster (`dialog`) mit dem Bild und einem Quadrat. Ziehen zieht ein neues auf, Pfeiltasten verschieben, mit Umschalt ändern sie die Größe. Darunter eine kleine Vorschau, dann **Speichern** oder **Abbrechen**. | wie das Rechteck beim Markieren |
| Vorschlag | Ist die Person auf dem Bild markiert: Quadrat um ihr Rechteck. Sonst mittig, 80 % der kürzeren Seite. | Etappe 7 |
| Gespeichertes Bild | JPEG, 160 × 160 Bildpunkte, höchstens 15 KB, ohne Zusatzangaben (`withoutExtraData`) | Grenze von `portraits:save`; Safari hängt sonst Angaben an |
| Auf der Seite der Person | Porträt beim Namen, dazu **Porträt entfernen** mit Rückfrage. Neu wählen ersetzt es. | Entfernen muss möglich sein. |
| **Zuordnung entfernen** oder **Person vom Bild entfernen** | entfernt auch das Porträt dieser Person aus diesem Bild; die Rückfrage sagt es | Sonst bliebe ein Gesicht aus einem Bild, das nicht mehr zu ihr gehört. |
| Karte | Porträt 48 × 48 links neben dem Namen, Breite 206 statt 150, Höhe unverändert 72. Personen ohne Porträt sind gleich breit. | Konzept |
| Wann breit | nur wenn **Porträts** an ist und im gezeigten Ausschnitt mindestens eine Person eines hat; sonst genau wie heute | Wer keine Porträts nutzt, merkt nichts. |
| Schalter **Porträts** | über dem Baum und auf der Druckseite, je Gerät gemerkt (nicht abgeglichen), Vorgabe an. Er erscheint erst, wenn es im Ausschnitt ein Porträt gibt. | Anzeige ist Sache des Geräts. |
| Laden | nur für die gezeigten Personen, in Paketen zu 50, gemerkt bis zur nächsten Änderung | `portraits:list` liefert die Bilder gleich mit. |
| Druck | **Drucken** und **Als PDF speichern** sind erst bedienbar, wenn alle Porträts geladen sind. | sonst leere Felder auf dem Blatt |
| Druck und private Personen | Private bekommen nur bei „mit allen Angaben“ ein Porträt. Bei „ersetzen“ und „weglassen“ fehlt auch das Porträt einer sichtbaren Person, wenn ihr Bild mit einer privaten Person verbunden ist. | Beim Ersetzen bleibt die Kennung; ohne Regel stünde das Gesicht über „Privat“. |
| GEDCOM | Porträts werden weiter nur gezählt. | Fundament |

**Beim Bauen dazugekommen**

- **Zuordnung entfernen** neben einem kleinen Bild an Ereignis oder Beleg entfernt das Porträt mit, wenn es die letzte Verbindung der Person zu diesem Bild war; die Rückfrage sagt es.
- Die Druckseite nennt die Zahl der Porträts, die wegen privater Personen fehlen, auch wenn im Ausschnitt keine private Person steht.
- Neben Person, Partnerschaft und Quelle zählt für den Druck auch die Beteiligung einer privaten Person an einem Ereignis.

**Grenzen, die damit bleiben**

- Fächerdiagramm, Listen, Familienblatt und Lebenslauf bekommen keine Porträts.
- Die Demos enthalten keine Bilder; dort erscheint der Schalter nicht.
- Ersetzte und entfernte Porträts bleiben in der Datenbank gespeichert (höchstens 15 KB je Stück).
- Entfernt ein Gerät mit 2.13.0 oder älter eine Zuordnung, bleibt das Porträt.

## Muster der Oberfläche

| Stelle | So wird sie gebaut | Vorbild |
|---|---|---|
| Knopf am Bild | `link-button` neben **Medium bearbeiten** | [Media.tsx](../src/renderer/src/Media.tsx) |
| Fenster | `dialog` mit `showModal`, Kopf mit **Schließen** | [MediaViewer.tsx](../src/renderer/src/MediaViewer.tsx) |
| Quadrat | Zeiger und Pfeiltasten wie beim Markieren, Rechnung neben [region.ts](../src/renderer/src/region.ts) | MediaViewer |
| Speichern und Fehler | `useSave`, `FormActions` | gemeinsame Teile |
| Entfernen | `window.confirm` | Medien, Belege |
| Bild verkleinern | Zeichenfläche wie in [clean-photo.ts](../src/renderer/src/clean-photo.ts) | Hochladen |

## Worauf die Prüfung am Ende achten soll

1. Schalter aus oder kein Porträt: Baum und Druck sind Bildpunkt für Bildpunkt angeordnet wie vorher (Aufgabe 3).
2. Druck mit privaten Personen: in keiner der drei Einstellungen ein Gesicht, das nicht erscheinen darf (Aufgabe 4).
3. Hochkant, quer und die verkleinerte Fassung auf dem Handy ergeben denselben Ausschnitt (Aufgaben 1 und 2).
4. **Ansehen:** keine Knöpfe; kein Porträt privater Personen (Aufgaben 2 und 3).
5. Bei 500 Personen mit Porträts bleibt der Baum flüssig, und der Druck passt an den Blattgrenzen (Aufgabe 5).

---

### Aufgabe 1: Ausschnitt und Bild

**Dateien:** neu `src/renderer/src/portrait.ts`, `portrait.test.ts`

```ts
/** x, y: Anteil von Breite und Höhe; size: Anteil der kürzeren Seite. Wie im Typ „Portrait“. */
export interface Square { x: number; y: number; size: number }
/** Vorschlag: um die Markierung der Person, sonst mittig. Bleibt im Bild. */
export function startSquare(image: { width: number; height: number }, mark?: MediaRegion): Square
/** JPEG mit 160 Bildpunkten und höchstens 15 KB als Data-URL. */
export async function cutPortrait(url: string, square: Square): Promise<string>
```

Dazu das Aufziehen und Verschieben eines Quadrats. Die Data-URL der Vorschau wird ohne `fetch` gelesen, weil der Server das nicht erlaubt.

- [x] **Schritt 1: Tests:** Hoch- und Querformat, Ränder, rückwärts gezogen, Markierung am Rand und größer als die kürzere Seite; Bild über 15 KB wird stärker verdichtet, sonst Fehler.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 2: Wählen, zeigen, entfernen

**Dateien:** neu `src/renderer/src/PortraitDialog.tsx`; `Media.tsx`, `MediaViewer.tsx`, `PersonPage.tsx`, `App.tsx`, `styles.css`, `pages.test.tsx`

- [ ] **Schritt 1: Tests** (teilweise: Wählen, Ersetzen, Speichern und Fokus nur im Browser geprüft, es gibt keine Testumgebung mit Fenster)**:** wählen, ersetzen, entfernen; **Zuordnung entfernen** nimmt das Porträt mit; nicht bei Dateien ohne Bild, nicht bei **Ansehen**; Fokus zurück auf den benutzten Knopf.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 3: Baum

**Dateien:** `tree-layout.ts`, `tree-layout.test.ts`, `FamilyTree.tsx`, `TreePage.tsx`, neu `usePortraits.ts`, `styles.css`, `pages.test.tsx`

`layoutFamilyTree` bekommt die Kartenbreite als Argument mit Vorgabe 150 und gibt sie im Ergebnis mit.

- [x] **Schritt 1: Tests:** ohne Breitenangabe dasselbe Ergebnis wie heute; mit 206 keine Überlappung, Linien an den Kartenmitten; Schalter, gemerkter Wert, Laden in Paketen.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 4: Druck

**Dateien:** `PrintPage.tsx`, `PrintSheets.tsx`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** Karten und Blattaufteilung in beiden Breiten; Knöpfe erst nach dem Laden; die drei Einstellungen für private Personen, auch mit einem Gruppenfoto.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 5: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln, auch als **Ansehen**, mit erfundenen Bildern; die fünf Punkte oben; 500 Personen mit Porträts messen; Druck als PDF an den Blattgrenzen ansehen. (Im Browser an den Blattgrenzen in der Vorschau angesehen, als PDF danach in der Desktop-App.)
- [x] **Schritt 2** (Abgleich durch die vorhandenen Tests mit zwei Ständen, Bildersicherung unverändert, weil ihr Code nicht berührt ist)**:** Abgleich eines Porträts zwischen zwei Wegwerf-Ständen; Bildersicherung unverändert.
- [x] **Schritt 3:** alle Tests, beide Typprüfungen, beide Builds, Fassung für das Handy.
- [x] **Schritt 4:** Bedienungsanleitung, Hilfe, Testdokumentation, README, Status in Konzept und Plänen.
- [ ] **Offen danach, je nur mit eigenem Auftrag:** Ausdruck auf Papier. Pixel 7a mit dem Finger und Abgleich zwischen echten Geräten sind am 01.01.2027 mit 2.14.0 bestanden ([Testdokumentation](Testdokumentation.md#pakete-2140)).
