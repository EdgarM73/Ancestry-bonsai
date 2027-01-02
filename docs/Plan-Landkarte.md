# Landkarte: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Status: am 02.01.2027 mit allen Empfehlungen (K1 bis K6) freigegeben. Etappe 1 (Aufgaben 1 bis 4) ist gebaut und seit 2.15.0 enthalten; das Musterbild B (mit Binnengrenzen und Städten) ist angenommen.**

**Ziel:** Orte mit Koordinaten erscheinen auf einer Karte, die ohne Netz läuft; auf der Seite einer Person verbindet eine Linie die Orte ihres Lebens.

**Aufbau:** Die Koordinaten stehen seit den [Ortsangaben](Plan-Ortsangaben.md) in der Datenbank und werden abgeglichen. Neu sind nur die Kartendaten in der App, die Rechnung in `src/shared` und die Anzeige. Keine neue Tabelle, kein neuer Kanal, keine neue Abhängigkeit zur Laufzeit.

**Technik:** React 19, TypeScript 7, Vitest 5, SVG

**Entwurf:** [Konzept-Alltag.md](Konzept-Alltag.md#a5-landkarte), A5. Er gilt, wo dieser Plan schweigt.

## Stand heute

| Punkt | Befund |
|---|---|
| Koordinaten | `PlaceDetails.latitude` und `longitude`, Eingabe als Paar (`parseCoordinates`), Übernahme aus GEDCOM `MAP` |
| Orte und Ereignisse | `listPlaces` liefert je Ort die Einträge mit Personen und Datum |
| Rolle **Ansehen** | `publicPlaceDetails` gibt nur Angaben zu sichtbaren Orten und deren übergeordneten heraus |
| Ungenaue Orte | Genauigkeit `ungefähr` oder `unsicher` steht am Ereignis, nicht am Ort |
| Sicherheitsregeln | Server, Desktop und Web-App erlauben nur eigene Quellen. Eine Karte in der App braucht keine Lockerung. |
| Offline | Die Web-App legt `js`-Dateien für den Betrieb ohne Netz ab; Dateien über 2 MB ließe sie ohne weitere Einstellung weg |
| Bestand des Auftraggebers (02.01.2027, nur gezählt) | 149 Ortseinträge, 29 verschiedene Orte, 17 davon nur einmal; **kein Ort hat bisher Koordinaten** |

Die Karte ist also am ersten Tag leer. Wichtig ist deshalb, dass sich rund 30 Koordinaten bequem nachtragen lassen.

## Kartendaten

[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) stellt seine Karten als gemeinfrei bereit: Nutzung und Veränderung ohne Erlaubnis, eine Nennung ist freiwillig. Die Dateien werden **einmal beim Entwickeln** geholt, von `scripts/build-map.mjs` auf das Nötige verkleinert und als Datei ins Projekt gelegt. Die App lädt sie nie aus dem Netz.

Die Dateien liegen als GeoJSON in [natural-earth-vector](https://github.com/nvkelso/natural-earth-vector), Ordner `geojson`. Größen laut Verzeichnis am 02.01.2027:

| Datei | Inhalt | Größe | Gebraucht |
|---|---|---|---|
| `ne_50m_admin_0_countries.geojson` | Länder | 3,1 MB | ja |
| `ne_10m_admin_1_states_provinces_lines.geojson` | Binnengrenzen, für die meisten Länder | 21,1 MB | mit K2 |
| `ne_10m_populated_places_simple.geojson` | Städte | 4,9 MB | mit K2 |

Binnengrenzen im Maßstab 1:50 Mio. gibt es [nur für die USA und Kanada](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/). Für andere Länder muss das Skript die 10-Mio.-Datei auf die gewählten Länder beschränken und ausdünnen. Wie groß das Ergebnis wird, ist noch nicht gemessen; Aufgabe 2 misst gegen die Grenze von 2 MB.

## Was nach außen übertragen wird

| Handlung | Was geht hinaus | An wen |
|---|---|---|
| Karte ansehen, verschieben, vergrößern | nichts | – |
| Koordinaten eintragen | nichts | – |
| Klick auf **In OpenStreetMap öffnen** | Koordinaten des Orts; außerdem wie bei jedem Seitenaufruf die IP-Adresse und die Kennung des Browsers | openstreetmap.org |
| Klick auf **In OpenStreetMap suchen** (Entscheidung K4) | der Ortstext, sonst wie oben | openstreetmap.org |

Namen und Daten von Personen gehen nie mit. Die Seite von OpenStreetMap lädt dort ihre Karten; der Betreiber sieht also auch die angesehene Gegend. Der Verweis öffnet auf Desktop und im Browser ein neues Fenster ohne Angabe der Herkunftsseite (Android noch zu prüfen). Beim Knopf steht ein Satz dazu.

Das Adressformat: `https://www.openstreetmap.org/?mlat=<Breite>&mlon=<Länge>#map=12/<Breite>/<Länge>`. Das [OSM-Wiki](https://wiki.openstreetmap.org/wiki/Browsing) beschreibt beide Teile, sichert die Parameter aber nicht auf Dauer zu. Die Adresse für die Suche (`/search?query=…`) steht dort **nicht** beschrieben und ist vor dem Bauen zu prüfen.

Kartenkacheln von OpenStreetMap in der App sind ausgeschlossen: Der Entwurf A5 hat dagegen entschieden, und die [Nutzungsregeln](https://operations.osmfoundation.org/policies/tiles/) verbieten das Laden auf Vorrat.

## Entscheidungen

Am 02.01.2027 sind die Empfehlungen freigegeben. Die Länder zu K2 sind **Deutschland, Türkei und Bosnien-Herzegowina**.

| Nr. | Frage | Empfehlung | Andere Möglichkeit |
|---|---|---|---|
| K1 | Woher die Kartendatei? | eigenes Skript aus den Dateien von Natural Earth | fertiges Paket `world-atlas`: weniger Arbeit, aber nur Länder, Stand Natural Earth 4.1, Projekt seit 2023 stillgelegt |
| K2 | Wie genau? | Länder 1:50 Mio., dazu Binnengrenzen (etwa Bundesländer) und größere Städte für die Länder, die der Auftraggeber nennt; erst nach einem Musterbild festlegen | nur Ländergrenzen: kleiner und einfacher, aber Orte desselben Landes stehen in einer fast leeren Fläche |
| K3 | Ort ohne Koordinaten, dessen übergeordneter Ort welche hat? | dort zeigen, als ungefähr gekennzeichnet („nach Kreis Ulm“) | weglassen und mitzählen |
| K4 | Hilfe beim Eintragen? | Knopf **In OpenStreetMap suchen** am Ort ohne Koordinaten; Paar dort kopieren, hier einfügen | keine Hilfe; oder später ein Ortsverzeichnis in der App (z. B. GeoNames, Nennung erforderlich, mehrere MB) |
| K5 | Karte auf der Personenseite? | Abschnitt **Karte** unter dem Lebenslauf, nur ab zwei verschiedenen verorteten Orten | nur ein Verweis auf die Seite **Orte** |
| K6 | In einem Zug oder in Etappen? | Etappe 1 (Aufgaben 1 bis 4: Verweise und Karte unter **Orte**), dann ansehen; Etappe 2 (Aufgabe 5: Weg einer Person) | alles auf einmal |

Zu K2 gehört die Frage, **in welchen Ländern die Orte liegen**. Mit K1 ist auch zu erlauben, die oben genannten drei Dateien (zusammen rund 29 MB) in einen Wegwerf-Ordner herunterzuladen.

## Regeln für alle Aufgaben

- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Daten und einem Wegwerf-Ordner.
- Beim Ansehen der Karte steht im Netzwerkprotokoll keine fremde Adresse.
- Unter der Karte steht, dass sie heutige Grenzen zeigt, und wie viele Orte noch keine Koordinaten haben.
- Ungefähre und unsichere Orte unterscheiden sich in Form und Text, nicht nur in der Farbe.
- Die Liste der Orte bleibt ohne Karte vollständig, auch mit Tastatur und Vorleseprogramm.
- Eigener Branch `landkarte`. Kein Push, keine Version, nichts auf echten Geräten.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Projektion | Mercator, Breite auf ±85° begrenzt | Formen stimmen auch stark vergrößert, überall auf der Welt |
| Eigenes `MapCanvas` statt `ZoomCanvas` | Punkte und Linien behalten beim Vergrößern ihre Größe; Zoombereich viel weiter | `ZoomCanvas` vergrößert alles mit und reicht nur bis 2-fach |
| Ungefähr und unsicher | eine gemeinsame Form (hohler Ring), der Text nennt, was zutrifft. Gilt nur, wenn alle Einträge eine Genauigkeit tragen oder die Lage vom übergeordneten Ort stammt | Zwei Formen wären klein kaum zu unterscheiden; ein einziger sicherer Eintrag belegt den Ort |
| Zählung „ohne Koordinaten“ | zählt auch Orte mit, die nur über den übergeordneten Ort gezeigt werden | Gerade diese sind nachzutragen. |
| Punktgröße | wächst mit der Wurzel der Zahl der Ereignisse, mit Ober- und Untergrenze | große Orte verdecken die kleinen nicht |
| Punkte am selben Fleck | ein Klick nennt alle | Kreis und Dorf können dieselben Koordinaten haben |
| Anfangsausschnitt | alle Punkte mit Rand; ohne Punkte Europa | |
| Laden | Kartendatei erst beim Öffnen der Karte (`import()`), unter 2 MB | Start bleibt schnell, Web-App hat sie auch ohne Netz |

## Aufgaben

### Aufgabe 1: Verweise zu OpenStreetMap

Nützt schon ohne Karte.

- [ ] Vor dem Bauen `ui-consistency:finding-patterns` (nur sinngemäß: Muster aus **Orte** und den Verweisen übernommen) für Seite **Orte**, Seite eines Orts und Personenseite ausführen.
- [x] Vor dem Bauen die Suchadresse von OpenStreetMap prüfen.

**Dateien:** neu `src/shared/map.ts`, `src/shared/map.test.ts`; ändern `src/renderer/src/PlacesPage.tsx`, `src/renderer/src/pages.test.tsx`

**Schnittstellen:** `osmLink(latitude: number, longitude: number): string`, `osmSearchLink(name: string): string` (nur mit K4)

- [x] Test: `osmLink(48.4011, 9.9876)` ergibt `https://www.openstreetmap.org/?mlat=48.4011&mlon=9.9876#map=12/48.4011/9.9876`; `osmSearchLink('Ulm & Söflingen')` ergibt `https://www.openstreetmap.org/search?query=Ulm%20%26%20S%C3%B6flingen`.
- [x] Test: Seite eines Orts mit Koordinaten zeigt **In OpenStreetMap öffnen** als `<a target="_blank" rel="noopener noreferrer">` mit dem Satz „Überträgt die Koordinaten an openstreetmap.org.“; ohne Koordinaten (K4) **In OpenStreetMap suchen** mit „Überträgt den Ortsnamen an openstreetmap.org.“, nur mit Bearbeitungsrecht.
- [x] Tests rot sehen, bauen, Tests grün, Commit `Link places to OpenStreetMap`.

### Aufgabe 2: Kartendaten

**Dateien:** neu `scripts/build-map.mjs`, `src/renderer/src/world-map.json`, `src/shared/map-data.test.ts`

**Schnittstellen:** `project(latitude: number, longitude: number): { x: number; y: number }` in `src/shared/map.ts` (Weltbreite 360, Mitte bei 0/0); `world-map.json` als `{ borders: string[]; regions: string[]; towns: [name: string, x: number, y: number, rank: number][] }`, Pfade schon projiziert.

- [x] Test: `project(0, 0)` ist `{x: 0, y: 0}`; `project(0, 180).x` ist 180; `project(90, 0)` liefert denselben Wert wie `project(85, 0)`; Norden hat kleineres `y`.
- [x] Test: Datei ist kleiner als 2 MB, alle Pfade beginnen mit `M`, Berlin liegt unter den Städten.
- [x] Skript bauen (Koordinaten runden, Punkte ausdünnen), Größe notieren.
- [x] Musterbild mit erfundenen Orten in beiden Genauigkeiten erzeugen und dem Auftraggeber zeigen (K2).
- [x] Commit `Add offline world map data`.

### Aufgabe 3: Punkte berechnen

**Dateien:** ändern `src/shared/map.ts`, `src/shared/map.test.ts`

**Schnittstellen:**
`interface MapPoint { name: string; latitude: number; longitude: number; events: number; accuracy?: PlaceAccuracy; from?: string }`
`mapPoints(places: KnownPlace[], details: PlaceDetails[]): { points: MapPoint[]; missing: number }`

- [x] Tests: Ort mit Koordinaten erscheint mit der Zahl seiner Ereignisse; Ort ohne zählt in `missing`; Ort ohne, dessen Kreis welche hat, erscheint dort mit `from: 'Kreis Ulm'` und `accuracy: 'approximate'` und zählt trotzdem in `missing` (K3), auch über zwei Stufen; ein Kreis übergeordneter Orte endet; alle Einträge ungenau → `accuracy` gesetzt (`uncertain`, sobald einer unsicher ist), ein genauer → nicht; Ort ohne Ereignis nur mit eigenen Koordinaten, `events: 0`.
- [x] Rot, bauen, grün, Commit `Compute map points from places`.

### Aufgabe 4: Karte unter Orte

**Dateien:** neu `src/renderer/src/MapCanvas.tsx`, `src/renderer/src/PlaceMap.tsx`; ändern `PlacesPage.tsx`, `App.tsx`, Stildatei, `HelpPage.tsx`, `pages.test.tsx`

**Schnittstellen:** `PlaceMap({ points, missing, route, onOpen }: { points: MapPoint[]; missing: number; route?: string[]; onOpen: (name: string) => void })`

- [x] Tests: Umschalter **Liste** und **Karte** auf **Orte**; jeder Punkt ist eine Schaltfläche mit Namen wie „Ulm, 3 Ereignisse, ungefähr“; Sätze zu heutigen Grenzen und fehlenden Koordinaten („12 Orte haben noch keine Koordinaten.“); Suche und Filter der Liste wirken auch auf die Karte.
- [ ] Ziehen, Mausrad, zwei Finger (gebaut; zwei Finger noch ungeprüft), Tasten `+`, `-`, Pfeile; Knopf **Alle Orte**.
- [x] Klick auf einen Punkt nennt Ort und Personen, mit Verweisen.
- [x] Im Browser prüfen: ohne Netz (belegt über: keine fremde Adresse, Kartendatei im Vorrat der Web-App), kein fremder Aufruf, 500 erfundene Orte flüssig, schmale Ansicht, Rolle **Ansehen** sieht keinen Ort privater Personen.
- [x] Commit `Show places on an offline map`.

### Aufgabe 5: Weg einer Person (Etappe 2)

**Dateien:** ändern `src/shared/map.ts`, `map.test.ts`, `PersonPage.tsx`, `PlaceMap.tsx`, `pages.test.tsx`

**Schnittstellen:** `lifeRoute(places: KnownPlace[], details: PlaceDetails[], personId: string): MapPoint[]`, nach `compareDates`, gleiche Nachbarn zusammengefasst

- [ ] Tests: Geburt, Heirat, Tod in zeitlicher Folge; Undatiertes zuletzt; zweimal derselbe Ort hintereinander ist ein Punkt; Abschnitt fehlt bei weniger als zwei verschiedenen Orten (K5); eine ausgeblendete private Person bringt keinen Ort mit.
- [ ] Karte zeichnet die Linie mit nummerierten Punkten; darunter dieselbe Folge als Liste.
- [ ] Commit `Draw a person's places on the map`.

## Abweichungen beim Bauen (02.01.2027)

- `project` steht in `src/shared/map-projection.ts` statt in `map.ts`, damit das Skript die Datei ohne weitere Importe laden kann.
- Die Kartendatei ist 835 KB groß (Länder 777 KB, Binnengrenzen 54 KB, Städte 4 KB).
- `PlaceMap` bekommt `places` und `details` statt fertiger Punkte; `MapCanvas` steht in derselben Datei, die Rechnung zum Ausschnitt in `map-view.ts`.
- Das Mausrad vergrößert wie beim Stammbaum nur mit Strg.
- Zusätzlich lässt sich unter der Karte aufklappen, **welche** Orte noch keine Koordinaten haben.

## Prüfung am Ende

1. `npm test`, beide Typprüfungen, Builds für Desktop und Server.
2. Desktop-App mit Wegwerf-Ordner: Karte ohne Netz, Verweis öffnet den Browser.
3. Android-Testausgabe auf dem Pixel (eigenes Ja): Karte ohne Netz, zwei Finger, Verweis öffnet den Browser.
4. Ergebnis in [Testdokumentation.md](Testdokumentation.md); Hinweis auf Natural Earth in die README.

## Worauf die Prüfung besonders achten soll

1. Orte weit auseinander (Europa und Amerika): Anfangsausschnitt zeigt beide.
2. Alle Punkte an einer Stelle oder nur ein Ort: kein endloses Vergrößern.
3. Koordinaten nahe ±180° oder den Polen: kein Absturz.
4. Umbenannter Ort: Koordinaten wandern mit, der alte Name erscheint nicht.
5. Große Schrift: Punkte und Beschriftungen bleiben treffbar.

## Nicht Teil davon

- historische Grenzen, Straßenkarten, Suche nach Ortsnamen in der App
- Karte im Druck und in der Lese-API
