# Konzept: Einstellungen als Übersicht mit Unterseiten

**Status: Entwurf vom 30.12.2026, am selben Tag freigegeben und umgesetzt, seit 2.3.0 enthalten. [Prüfung](Testdokumentation.md#einstellungen-als-übersicht) im Browser mit erfundenen Antworten bestanden, Desktop-App und Pixel 7a sind geprüft; offen sind der echte Server mit einem Konto und ein Vorleseprogramm. Umsetzung und Festlegungen: [Plan-Einstellungen.md](Plan-Einstellungen.md). Der Bereich **Verwandte und Bekannte einladen** heißt seit der [Kontenliste](Plan-Kontenliste.md) **Konten**.**

Ziel: Wer etwas einstellen oder verwalten will, findet es auf einen Blick und sieht dabei nur, was dazugehört.

- [Ausgangslage](#ausgangslage)
- [Lösungswege](#lösungswege)
- [Übersicht](#übersicht)
- [Zustand je Zeile](#zustand-je-zeile)
- [Unterseiten](#unterseiten)
- [Linkziele](#linkziele)
- [Verhalten](#verhalten)
- [Nicht Teil davon](#nicht-teil-davon)
- [Hinweise für die Umsetzung](#hinweise-für-die-umsetzung)
- [Abnahme](#abnahme)

## Ausgangslage

Alle Bereiche stehen untereinander auf einer Seite. Mit erfundenen Daten ist sie für Verwalter auf dem Server etwa 3.300 Pixel hoch, in Handybreite etwa 5.350. „Zum Geräteabgleich“ öffnet nur den Seitenanfang. „Änderungen gelten sofort“ steht über allem, stimmt aber nur für die einfachen Einstellungen.

## Lösungswege

| Weg | Bewertung |
|---|---|
| **Übersicht mit Unterseiten** (gewählt) | Kurze Seiten, jeder Bereich ist ein eigenes Linkziel, „← Zurück“ gibt es schon. Kostet einen Klick mehr. |
| Eine Seite mit Sprungmarken | Wenig Aufwand, aber die Seite bleibt so lang wie heute. |
| Aufklappbare Bereiche | Kurz im Ruhezustand, aufgeklappt wieder lang; der Zustand eines Bereichs bleibt verborgen. |

**Die Bereiche behalten ihre Namen.** Der erste Vorschlag fasste mehrere Bereiche unter neuen Namen wie „Meine Geräte“ zusammen. Wege wie „Einstellungen → Geräteabgleich“ stehen aber an rund 30 Stellen in Hilfe, Anleitungen und Meldungen, auch in schon installierten Apps. Mit den alten Namen stimmen sie alle weiter. Die Zusammengehörigkeit zeigen Zwischenüberschriften in der Übersicht.

## Übersicht

Darstellung und Datenschutz bleiben direkt auf der Übersicht, denn sie bestehen aus nur drei Feldern. Alles andere ist eine Zeile mit Name, Zustand und eigener Seite.

Server, Rolle „Verwalten“:

```text
Einstellungen

┌ Darstellung ───────────────────────────────────────┐
│ Stammbaum beim Start [Gesamt]  Personen je Seite [25]│
└────────────────────────────────────────────────────┘
┌ Datenschutz ───────────────────────────────────────┐
│ [ ] Private Personen in der App ausblenden          │
│     Hinweistext wie heute                           │
└────────────────────────────────────────────────────┘

Eigene Geräte
  Geräteabgleich                 Aktiv, andere Geräte: 2   ›
  Geräte verbinden               Zugänge: 3                ›

Personen und Programme
  Verwandte und Bekannte einladen   Eingeladen: 3          ›
  Lesezugang mit Passwort           Eingeschaltet          ›
  KI-Zugang                         Eingeschaltet, Verbindungen: 2 ›

Daten
  Vorgaben für den Export   GEDCOM 7.0, private Personen weglassen ›

Ancestry Bonsai 2.2.0 · Sprache: Deutsch
```

Wer was sieht, ändert sich nicht:

| Zeile | Desktop | Server: Verwalten | Server: Bearbeiten, Ansehen | Android-App | Demo |
|---|---|---|---|---|---|
| Geräteabgleich | ja | ja | – | ja | – |
| Geräte verbinden | – | ja | – | – | – |
| Verwandte und Bekannte einladen | – | ja | – | – | – |
| Lesezugang mit Passwort | – | ja | – | – | – |
| Personenabgleich | ja | – | – | – | – |
| KI-Zugang (Desktop: „KI-Zugang (MCP)“) | ja | ja | ja | – | – |
| Vorgaben für den Export | ja | ja | – | ja | ja |
| Speicherorte | ja | – | – | – | – |
| Protokoll | ja | – | – | – | – |

Darstellung sehen alle, Datenschutz alle außer „Ansehen“. Besucher mit dem gemeinsamen Passwort haben weiterhin keine Einstellungen. Eine Zwischenüberschrift ohne Zeilen entfällt. Die Browser-Variante zeigt dieselben Zeilen wie die Demo.

## Zustand je Zeile

| Zeile | Zustand |
|---|---|
| Geräteabgleich | „Nicht eingerichtet“ · „Aktiv, andere Geräte: 2“ · „Kennwort nötig“ · „Nicht erreichbar“ · „Aktualisierung nötig“ · „Angehalten“ |
| Geräte verbinden | „Zugänge: 3“ · „Noch keine Zugänge“ |
| Verwandte und Bekannte einladen | „Eingeladen: 3“ · „Noch niemand eingeladen“ |
| Lesezugang mit Passwort | „Eingeschaltet“ · „Ausgeschaltet“ |
| Personenabgleich | „Keine Teilnahme“ · „Noch nichts hochgeladen“ · „Treffer: 2“ · „Wird hochgeladen“ · „Bitte prüfen“ |
| KI-Zugang | „Eingeschaltet, Verbindungen: 2“ · „Ausgeschaltet“ |
| KI-Zugang (MCP) | „Eingeschaltet“ · „Eingeschaltet, darf direkt ändern“ · „Ausgeschaltet“ · „Bitte prüfen“ |
| Vorgaben für den Export | gewählte Version und Umgang mit privaten Personen |
| Speicherorte | „Standardordner“ · „Eigener Ordner“ · „Portable Version“ |
| Protokoll | „Ausführlich“ · „Nur Fehler“ · „Aus“ |

- „Bitte prüfen“ steht beim Personenabgleich für unlesbare Einladungen, eine unbrauchbare Datei, ein vielleicht nicht angekommenes Hochladen und zurückgezogene Personen; beim KI-Zugang für eine Störung wie eine belegte Adresse. Eine gescheiterte Trefferabfrage zählt nicht, denn die App versucht es von selbst wieder; die Meldung steht auf der Unterseite.
- Was ein Eingreifen braucht, ist rot wie heutige Fehlertexte, immer mit Worten und nicht nur durch Farbe. „Nicht erreichbar“ gehört nicht dazu, denn der Abgleich läuft dann von selbst weiter.
- Solange der Zustand lädt, bleibt sein Platz leer; die Zeile ist schon benutzbar. Scheitert die Abfrage, steht dort „Zustand nicht verfügbar“. Der Fehler selbst erscheint auf der Unterseite.
- Gibt es den KI-Zugang unter der Adresse nicht, fehlt die Zeile wie heute der Bereich.

## Unterseiten

Eine Unterseite besteht aus dem Namen als Seitentitel und dem heutigen Inhalt des Bereichs. „← Zurück“ steht wie auf anderen Seiten oben. Im Menü bleibt „Einstellungen“ markiert.

| Unterseite | Änderung am Inhalt |
|---|---|
| Geräteabgleich | Auf dem Server kommt zur Geräteliste: „Entfernen sperrt den Zugang nicht. Ist ein Gerät verloren, widerrufen Sie ihn unter *Geräte verbinden*.“ |
| Geräte verbinden | „Für Verwandte und Bekannte gibt es unten Einladungen“ verweist künftig mit einem Link auf „Verwandte und Bekannte einladen“, denn „unten“ stimmt nicht mehr. |
| Vorgaben für den Export, Protokoll | „Änderungen gelten sofort“ steht nur noch hier und auf der Übersicht bei Darstellung und Datenschutz. |
| alle übrigen | keine |

## Linkziele

| Von | Heute | Künftig |
|---|---|---|
| Menü „Einstellungen“ | Seitenanfang | Übersicht |
| Hinweis „Zum Geräteabgleich“ | Seitenanfang | Geräteabgleich |
| „Ausgeblendete private Personen: … Einstellungen“ | Seitenanfang | Übersicht; Datenschutz steht dort weit oben |
| Geräteabgleich (Server), neuer Hinweis | – | Geräte verbinden |
| Geräte verbinden, Hinweis auf Einladungen | nur Text | Verwandte und Bekannte einladen |
| Hilfe, Desktop: „Einstellungen → Geräteabgleich“ (zweimal) | nur Text | Geräteabgleich |
| Hilfe, Desktop: „Einstellungen → Personenabgleich“ | nur Text | Personenabgleich |
| Hilfe, Desktop: Datenordner ändern | nur Text „Einstellungen“ | „Einstellungen → Speicherorte“ |
| Hilfe, Android-App: „Einstellungen → Geräteabgleich“ | nur Text | Geräteabgleich |
| Hilfe, Server, nur „Verwalten“ | nur Text | Geräteabgleich, Geräte verbinden, Verwandte und Bekannte einladen |
| Hilfe, Datenschutz: „Einstellungen“ | nur Text | Übersicht |

Nur Text bleiben alle Wege, die ein **anderes** Gerät meinen, zum Beispiel „Legen Sie auf dem Server unter Einstellungen → Geräte verbinden …“ in der Desktop-App. Ein Link führte dort auf die falsche Seite.

## Verhalten

- **Zurück:** Von einer Unterseite geht es zur Übersicht an dieselbe Stelle, nach einem Link aus Hilfe oder Hinweis dorthin, wo man herkam. Die Zurück-Taste von Android verhält sich gleich.
- **Weiterführende Seiten:** Treffer, gesendete Daten und „Diese Personen anzeigen“ führen mit „← Zurück“ wieder auf die Unterseite.
- **Hinweis „Zum Geräteabgleich“:** Er entfällt nur noch, wenn diese Unterseite schon offen ist.
- **Laufendes Hochladen** beim Personenabgleich geht beim Verlassen der Seite weiter.
- **Einmalige Codes** (QR-Code, Verbindungscode, Einladung, KI-Schlüssel) verschwinden beim Verlassen, wie heute.
- **Neu laden im Browser** beginnt wie heute beim Stammbaum. Eigene Webadressen je Unterseite gibt es nicht.
- **Tastatur und Vorleseprogramme:** Jede Zeile ist eine einzige Schaltfläche, die Name und Zustand nennt. Der Seitentitel ist die Überschrift der Unterseite.
- **Handy:** Der Zustand steht unter dem Namen, die ganze Zeile ist antippbar.

## Nicht Teil davon

- Erklärtexte kürzen oder einklappen
- Vorgaben für den Export streichen
- die beiden Gerätelisten zusammenlegen; hier kommt nur der Hinweis dazu
- Rechte, Serverabfragen und gespeicherte Einstellungen ändern
- gemeinsame Helfer für die Bereiche und ein Aufteilen von `SyncPanel`

## Hinweise für die Umsetzung

- Eine Liste der Bereiche mit Name, Gruppe und Sichtbarkeit speist Übersicht und Unterseiten. Sie ersetzt die einzelnen Bedingungen in `App.tsx`.
- Die Zustände von Geräteabgleich, Personenabgleich und KI-Zugang (MCP) liegen in `App.tsx` schon vor. Der Server braucht beim Öffnen der Übersicht bis zu vier vorhandene Abfragen: `access:list`, `invite:list`, `guest:status`, `ai:status`. Wer nicht verwaltet, fragt nur `ai:status` ab.
- Die Unterseite wird Teil der vorhandenen `View`, damit Verlauf, Rollposition und Fokus ohne Zusatz funktionieren.
- Neu ist nur ein Baustein, die Zeile der Übersicht. Farben, Abstände und Rahmen kommen aus den vorhandenen Karten und Listen.
- Anzupassen sind die Tests in `pages.test.tsx`, die Hilfe und in der Bedienungsanleitung die Tabelle „Einstellungen“. Dort fehlen heute „Geräte verbinden“, Einladungen und Lesezugang.

## Abnahme

- Jede Zeile der Sichtbarkeitstabelle stimmt für Desktop, die drei Serverrollen, Android-App und Demo.
- Jedes Linkziel öffnet die genannte Seite, und „← Zurück“ führt wie beschrieben zurück.
- Eine gescheiterte Zustandsabfrage lässt die übrigen Zeilen unberührt.
- Alle Wege der Form „Einstellungen → …“ in Hilfe und Anleitungen treffen einen vorhandenen Namen.
- Die Übersicht für „Verwalten“ ist deutlich kürzer als heute, Ziel sind höchstens anderthalb Bildschirme bei 1280 × 800.
