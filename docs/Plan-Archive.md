# Archive: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 31.12.2026 gebaut, seit 2.10.0 enthalten, siehe [Testdokumentation](Testdokumentation.md#archive-und-signaturen).**

**Ziel:** Bei jeder Quelle steht, in welchem Archiv sie liegt und unter welcher Signatur. Die Seite eines Archivs zeigt alles, was man dort nachsehen kann.

**Aufbau:** Speichern, Abgleich, Import und Export stehen seit dem [Fundament](Plan-Datenbankversion.md). Hier entstehen zwei Seiten, zwei Felder im Formular der Quelle und das Öffnen von Webadressen. Lücken, die dabei auffielen, werden mit geschlossen.

**Technik:** React 19, TypeScript 7, Electron 45, Vitest 5

**Entwurf:** [Konzept-Forschung.md](Konzept-Forschung.md#f5-archive-und-signaturen), F5. Er gilt, wo dieser Plan schweigt.

## Regeln für alle Aufgaben

- Keine neue Tabelle, keine neue Abhängigkeit, kein neuer Kanal.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und einem Wegwerf-Ordner. Die Desktop-App wird nicht mit dem Datenordner des Nutzers gestartet: Schon das Öffnen stellt ihn auf Schema 12 um.
- Kein Push, keine Version, nichts auf echten Geräten.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Weg zu den Archiven | **Archive (n)** auf der Seite **Quellen**, dazu der Name des Archivs bei jeder Quelle | kein weiterer Punkt im Menü; auf dem Handy ist **Quellen** immer erreichbar |
| Übersicht | eigene Seite mit Suche, **Archiv anlegen** und **Gelöschte Archive** | Sonst wäre ein Archiv ohne Quelle nicht zu erreichen. |
| Archiv im Formular der Quelle | Auswahlliste mit **Kein Archiv** und **Neues Archiv anlegen …**, dann ein Feld für den Namen | wie die Quelle im Formular eines Belegs |
| Gleichnamige Archive | nennen in der Auswahl auch die erste Zeile der Anschrift | Der Import unterscheidet sie nach Name und Anschrift. |
| Gelöschtes Archiv | Die Quelle zeigt keines, behält den Verweis aber, bis man im Formular ein anderes oder **Kein Archiv** wählt | So kehrt es mit dem Wiederherstellen zurück. Unverändert schickt das Formular den Verweis nicht mit. |
| Löschen | Rückfrage mit der Zahl aller Quellen, auch ausgeblendeter; danach **Rückgängig** | wie bei Quellen und Belegen |
| Ausgeblendete private Personen | Ein Archiv fehlt, wenn alle seine Quellen fehlen; eines ohne Quellen bleibt | wie Quellen ohne Belege |
| Webadresse | Anklickbar nur nach Prüfung mit `URL` und nur `https:` und `http:`; sonst Text. Gezeigt wird immer die ganze Adresse. | Sie kann aus einer fremden Datei stammen. |
| Öffnen | `target="_blank"` und `rel="noopener noreferrer"`; die Desktop-App übergibt geprüfte Adressen an den Browser des Systems | Ohne `noreferrer` erführe die fremde Seite die Adresse des eigenen Servers. Das Fenster der App selbst zeigt weiter nur die App. |
| Bezeichnungen | überall **Anschrift** und **Webadresse**, auch bei Widersprüchen im Abgleich | Entwurf; bisher stand dort „Adresse“ und „Internetadresse“ |
| Belege, gedruckte Listen, Statistik | bleiben, wie sie sind | nicht Teil des Entwurfs |
| Doppelte Archive zusammenführen | gibt es nicht | nicht Teil des Entwurfs; man ordnet die Quellen um und löscht das andere |

**Lücken, die mit geschlossen werden**

| Lücke | Folge |
|---|---|
| Der Server gibt **Ansehen** auch die Notizen zu Archiven und Orten. | Das Fundament legt fest, dass diese Rolle sie nie sieht. |
| Der Import übergeht eine Signatur ohne Archiv, die der Export selbst so schreibt. | Sie ginge auf dem Weg über eine Datei verloren. |
| `Drafts` kennt Archive und Beteiligte nicht. | Ändert jemand anders gleichzeitig denselben Eintrag, überschriebe ein zweiter Versuch dessen Angaben. |

## Muster der Oberfläche

Vorbilder sind **Quellen** ([Sources.tsx](../src/renderer/src/Sources.tsx)) für Formular und Liste und **Orte** ([PlacesPage.tsx](../src/renderer/src/PlacesPage.tsx)) für Übersicht und Einzelseite.

| Stelle | So wird sie gebaut | Was es entschieden hat |
|---|---|---|
| Übersicht | `h2` mit Zahl, `SearchField` in `list-tools`, `ul` mit `entry`, `name-button`, `Pager` | Orte und Quellen gleich |
| Anlegen und Gelöschtes | `link-button` unter der Überschrift | Quellen und Medien |
| Einzelseite | `page-heading` mit `person-actions`, darunter die Angaben und `ul` | Orte |
| Formular | `inline-form` mit `form-grid`, `useSave`, `FormActions`, `NotesField` | gemeinsame Teile |
| Anschrift | `NotesField` mit eigener Beschriftung, gezeigt mit `multiline` | mehrere Zeilen; wie **Text** bei Quellen |
| Löschen | `danger`, `window.confirm`, Meldung, **Rückgängig** | Quellen und Personen |
| Fokus nach dem Schließen | zurück auf **Bearbeiten** | Orte |
| Gelöschtes | `DeletedPage`, Knopf mit Zahl | gemeinsames Teil |
| Verweis nach außen | `a`, neu in dieser App | Bisher gibt es keinen; Farbe wie `link-button` |

## Worauf die Prüfung am Ende achten soll

1. Eine Webadresse aus einer fremden Datei wie `javascript:…` ist nie anklickbar (Aufgabe 1).
2. Archiv gelöscht, Titel der Quelle geändert, Archiv zurückgeholt: Die Quelle zeigt es wieder (Aufgabe 2).
3. Nach **Kein Archiv** ist die Zuordnung wirklich weg und fehlt auch im Export, selbst wenn sie aus einer Datei stammte (Aufgabe 2).
4. Scheitert das Speichern der Quelle nach dem Anlegen des Archivs, legt der zweite Versuch kein zweites an (Aufgabe 2).
5. **Ansehen** sieht weder Notizen noch Knöpfe noch ein Archiv, das nur zu privaten Personen gehört (Aufgaben 1 und 3).

---

### Aufgabe 1: Lücken schließen und Webadressen prüfen

**Dateien:** `src/server/public-view.ts`, `server-viewer.test.ts`; `src/renderer/src/server-drafts.ts`, `src/server/server-drafts.test.ts`; neu `src/shared/web-link.ts`, `web-link.test.ts`; `src/main/window-security.ts`, `window-security.test.ts`, `index.ts`; `sync-conflicts.ts`

```ts
/** Die Adresse, wenn sie sich gefahrlos anklicken lässt, sonst undefined. */
export function webLink(text: string | undefined): string | undefined
/** „openLink“ öffnet eine geprüfte Adresse im Browser des Systems. */
export function protectWindow(contents: WebContents, appUrl: string, openLink: (url: string) => void): void
```

- [x] **Schritt 1: Tests:** Notizen zu Archiv und Ort kommen bei **Ansehen** nicht an; ein zweiter Versuch behält fremde Änderungen an Archiv und Beteiligten; `javascript:`, `data:`, `file:`, `//host`, `www.x.de`, Leerzeichen und Zeilenumbrüche, Großschreibung; das Fenster öffnet nur geprüfte Adressen und nie eines der App.
- [x] **Schritt 2:** umsetzen.

### Aufgabe 2: Archiv und Signatur an der Quelle

**Dateien:** `Sources.tsx`, `App.tsx`, `pages.test.tsx`, `src/main/research-db.test.ts`, `gedcom-research-export.test.ts`

- [x] **Schritt 1: Tests:** Archiv und Signatur stehen in der Liste der Quellen, die Suche findet sie; Auswahl mit gleichnamigen Archiven; Löschen, Ändern und Zurückholen; **Kein Archiv**; hin und zurück in 7.0 und 5.5.1 mit eigenem, umbenanntem und entferntem Archiv, jedes genau einmal.
- [x] **Schritt 2:** umsetzen. `App` lädt die Archive mit den übrigen Angaben, `withoutPrivate` filtert sie.

### Aufgabe 3: Übersicht, Seite je Archiv und Gelöschtes

**Dateien:** neu `Repositories.tsx`; `App.tsx`, `styles.css`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** Übersicht mit Zahl der Quellen; Seite mit Anschrift, Webadresse, Notizen und Quellen samt Signatur; unbekannte Adresse nur als Text; keine Knöpfe bei **Ansehen**; gefährlicher Text bleibt Text.
- [x] **Schritt 2:** umsetzen, dazu `deleted` mit `of: 'repositories'`.

### Aufgabe 4: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln, auch mit nachgestellter Oberfläche für **Ansehen**.
- [x] **Schritt 2:** alle Tests, beide Typprüfungen, beide Builds.
- [x] **Schritt 3:** Bedienungsanleitung, Hilfe, Testdokumentation, README, Status in Konzept und Plänen.
