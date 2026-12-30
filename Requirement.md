# Pflichtenheft

## 1. Projektübersicht

### 1.1 Projektname

Ancestry-bonsai

### 1.2 Kurzbeschreibung

Ancestry Bonsai – ein kompakter, übersichtlicher Stammbaum.

### 1.3 Projektziel

<!-- Welches Problem löst das Projekt, und welchen Nutzen soll es schaffen? -->
Möglichst intuitive Eingabe der Personendaten, schnelle Verknüpfung von anderen Personen.
Sinnvolle Änderungen, wie Verwandschaftsverhältnis sollen angeboten werden.
In dem ersten Schritt beim Anlegen einer Person sollen nur die "Standard" Infos notwendig sein und auch nur angezeigt werden. Name, Vorname und Geburtstag / ORt sind eher bekannt, Daten wie Hochzeitstag oder Sculabschluss sind eher spezialinfos und können später oder auf einer erweiterten Ansicht gezeigt werden.

Die Daten sollen in der Datenbank sinnvoll kompatibel mit GEDCOM sein.

import und Export Funktionen sollen von Anfang an verfügbar sein

Später soll es die Möglichkeit geben Personeninfos in ein Hash Ähnliches Format zu exportieren. Mit dem Hash soll es nicht möglich sein die Personendaten zu bekommen. Aber es soll die Möglichkeit geben Hashes zu vergleichen mit anderen Leuten die die Software benutzen .

Als Beispiel: 

Es kann eine Person in meinem Stammbaum geben, die auch von jemand anderem in einem anderen Stammbaum existiert. auf einer Austauschplatform kann man die HAshes hochladen, und wenn genügend Teile des Hashes zusammenpassen geht eine Nachricht an beide Stammbaum ersteller mit dem Hinweis, dass es möglicherweise überschneidungen gibt.
Dann könnte man einen Austausch der DAten vereinbaren.





### 1.4 Zielgruppe

<!-- Wer verwendet die Anwendung, und welche Anforderungen hat diese Zielgruppe? -->
Die Benutzer sollten nicht zu technisch begabt sein müssen.
Allerdings soll es die Möglichkeit geben, die Software als Docker und als standalone unter windows, linux und macos laufen können ohne sofort docker installieren zu müssen. Release 1 umfasst die Standalone-Pakete, Docker folgt mit Release 2.1 (EV-07).

## 2. Geltungsbereich

**Freigabestatus: Entwurf.** Die Entscheidungen und verbleibenden offenen
Details stehen in Abschnitt 16.3. Insbesondere Feldumfang, Fehlerregeln und
Abnahmeausnahmen müssen vor der Freigabe geklärt werden. Bestehende Anforderungs-IDs bleiben erhalten.

### 2.1 Enthalten

#### Release 1 - MVP

| Prio | Kernfunktion | Kurzbeschreibung |
|---|---|---|
| P1 | Personen verwalten | Personen mit den Standardangaben Name, Vorname, Geburtsdatum und Geburtsort anlegen, bearbeiten und löschen. |
| P1 | Beziehungen verwalten | Beziehungen wie Eltern, Kind und Partnerschaft zwischen Personen herstellen und ändern. |
| P1 | Stammbaum darstellen | Personen und Beziehungen als übersichtliche, navigierbare Baumansicht anzeigen. |
| P1 | Datenspeicherung | Stammdaten dauerhaft lokal speichern und beim Neustart vollständig laden. |
| P1 | GEDCOM importieren | GEDCOM-Dateien in einen prüfbaren Importvorgang übernehmen. |
| P1 | GEDCOM exportieren | Einen Stammbaum in eine standardkonforme GEDCOM-Datei exportieren. |
| P1 | Schnelle Stammdateneingabe | Beim Neuanlegen nur die Standardangaben anzeigen und anfordern. |
| Kann | Bilder und Quellen | Personenbezogene Bilder und strukturierte Quellen können ergänzt werden; siehe K-003 und K-004. |
| P1 | Standalone-Ausführung | Windows-, Linux- und macOS-Pakete bereitstellen, die ohne Docker starten. |
| P1 | Sicherung | Manuelles Exportieren und Wiederherstellen eines vollständigen Datenbestands ermöglichen. |
| P1 | Suche und Filter | Personen suchen und filtern; Einzelheiten siehe S-001 und Abschnitt 9.8. |
| P1 | Mehrere Ansichten | Gesamt-, Ahnen- und Nachkommenansicht anbieten. |
| P1 | Ansichtseinstellungen | Zweige ein- oder ausklappen und den Darstellungsmaßstab ändern. |

Das Release gilt als abgeschlossen, sobald alle P1-Anforderungen implementiert, dokumentiert, getestet und abgenommen wurden.

### 2.2 Nicht enthalten

Die folgenden Funktionen sind ausdrücklich nicht Bestandteil von Release 1:

- Zentrales Benutzerkonto oder cloudbasierter Mehrbenutzerbetrieb
- Mehrbenutzer-Synchronisation in Echtzeit
- Plattform zum öffentlichen oder gruppenweisen Personenaustausch
- Automatisierter Hash-Abgleich oder Vorratsvergleich mit fremden Stammbaeumen
- KI-gestützte Datenrekonstruktion oder automatische Stammlösung
- Kollaboratives Bearbeiten durch mehrere Personen
- Mobilanwendung
- Docker-Ausführung mit persistentem Daten- und Konfigurationsverzeichnis; geplant für Release 2.1, siehe M-020 in Abschnitt 5.4 und EV-07
- Integration in Genealogie-Anbieter oder externe Nachschlagedienste
- Erweiterte Medienverwaltung sowie vollständige Quellenkritik und Zitationen. Einfache Bilder und strukturierte Quellen sind Kann-Anforderungen.

Diese Funktionen dürfen in späteren Releases geplant werden. Sie dürfen Release 1 nicht verzögern oder die Muss-Anforderungen verdecken.

### 2.3 Version 2: Geräteabgleich

Entschieden am 23. und 24.12.2026, Einzelheiten im [Konzept](docs/Konzept-Geraeteabgleich.md):

- Derselbe Stammbaum lässt sich auf mehreren eigenen Computern einer Person bearbeiten (Windows, macOS, Linux).
- Übertragen wird über einen gemeinsamen Ordner, immer verschlüsselt; Bilddateien zunächst nicht.
- Änderungen gehen nicht unbemerkt verloren. Bei verschiedenen Fassungen derselben Angabe entscheidet der Benutzer.
- Jede Minute sucht die App nach Änderungen anderer Geräte und fragt, ob sie übernommen werden sollen (Vorgabe vom 25.12.2026). Eigene Änderungen legt sie ohne Rückfrage im Ordner ab.
- Dateien im Ordner werden erst gelöscht, wenn alle Geräte sie übernommen haben und ein vollständiger Stand vorliegt. Nicht mehr benutzte Geräte lassen sich entfernen.
- Gemeinsames Bearbeiten durch mehrere Personen bleibt beim Abgleich über einen Ordner ausgeschlossen.
- Ab Version 2.1 nimmt auch der Server (10.5) am Abgleich teil (beauftragt am 26.12.2026). Die verschlüsselten Dateien liegen dann im Datenordner des Containers oder in einem gemeinsamen Ordner; Desktop-Apps erreichen sie auch über die Webadresse des Servers, mit einem eigenen, widerrufbaren Zugang je Gerät.
- Doppelte Personen lassen sich zusammenführen (beauftragt am 26.12.2026): Beide Einträge stehen nebeneinander, bei Widersprüchen wählt der Benutzer, alle übrigen Angaben beider bleiben erhalten, und der Schritt lässt sich zurücknehmen.

### 2.4 Personenabgleich mit fremden Stammbäumen

Beauftragt am 27. und 28.12.2026, noch keiner Version zugeordnet. Einzelheiten im [Konzept](docs/Konzept-Personenabgleich.md):

- Zwei Benutzer erfahren, dass wahrscheinlich dieselbe Person in ihren Stammbäumen steht. Hochgeladen werden nur Kennzeichen, keine Namen oder Daten.
- Private und möglicherweise lebende Personen nehmen nie teil. Kontaktangaben sieht der andere erst, wenn beide zustimmen.
- Schlüsseldienst und Austauschserver sind getrennt. Zuerst nimmt nur ein eingeladener Kreis teil, und der Auftraggeber betreibt beide. Vor einer Öffnung übernimmt ein anderer Betreiber den Schlüsseldienst.
- Umgesetzt sind Algorithmus, beide Dienste und die Bedienung in der Desktop-App; die Dienste laufen im Probebetrieb im Heimnetz. Offen sind die Prüfung an echten Daten und der Zugang von außen.

## 3. Ausgangslage und Rahmenbedingungen

- Bestehende Systeme:
- Vorhandene Datenquellen:
- Technische Vorgaben:
- Betriebliche Vorgaben:
- Rechtliche Vorgaben:
- Sprach- und Lokalisierungsanforderungen:

## 4. Rollen und Benutzer

| Rolle | Beschreibung | Berechtigungen |
|---|---|---|
| <!-- Rolle --> | <!-- Beschreibung --> | <!-- Berechtigungen --> |

## 5. Fachliche Anforderungen

### 5.1 Muss-Anforderungen

Die Anforderungen S-001 bis S-003 sind trotz ihrer bestehenden IDs
Muss-Anforderungen. M-020 (Docker) gilt erst für Release 2.1 und steht in
Abschnitt 5.4. Bei Import und Datenmodell sind einzelne Details und
Akzeptanzkriterien gemäß Abschnitt 16.3 noch offen.

| ID | Anforderung | Akzeptanzkriterium |
|---|---|---|
| M-001 | Eine Person kann angelegt werden. | Eine Person lässt sich ausschließlich mit Vorname und Nachname plus optionalen Standardangaben speichern. Nach dem Speichern erscheint sie in der Liste und in der Stammbaumansicht. |
| M-002 | Eine Person kann bearbeitet werden. | Alle gespeicherten Stammdaten einer Person lassen sich ändern. Nach dem Speichern sind die Änderungen auch nach einem Neustart vorhanden. |
| M-003 | Eine Person kann gelöscht werden. | Der Benutzer wird vor dem Löschen gewarnt und muss bestätigen. Die Person und ihre direkten Beziehungen werden aus dem aktuellen Stammbaum entfernt. Ein Wiederherstellungsverfahren ist vorgesehen. |
| M-004 | Standarddaten werden bei der Erstanlage prominent erfasst. | Das Neuanlageformular enthält sichtbar Name, Vorname, Geburtsdatum und Geburtsort. Spezialfelder sind ausgeblendet oder in einen Bereich „Weitere Angaben“ verschoben. |
| M-005 | Eine elterliche Beziehung kann erstellt werden. | Aus einer Personenansicht kann eine bestehende oder neue Person als Vater oder Mutter verknüpft werden. Die Beziehung wird in beiden Personenansichten korrekt dargestellt. |
| M-006 | Eine Kindesbeziehung kann erstellt werden. | Die Verknüpfung eines Kindes mit einer bestehenden oder neuen Person erzeugt die entsprechende Beziehung und aktualisiert Ahnen- und Nachkommenansicht. |
| M-007 | Eine Partnerschaft oder Ehe kann erstellt werden. | Zwei Personen können als Partner oder Ehepartner verknüpft werden. Beginn, optionales Ende und Beziehungsstatus können erfasst werden. |
| M-008 | Beziehungen können geändert werden. | Eine bestehende Beziehung kann typgeändert oder entfernt werden. Nach einer Änderung sind keine ungewollten oder doppelt angelegten Beziehungen sichtbar. |
| M-009 | Der Stammbaum wird grafisch dargestellt. | Personen und Beziehungen werden als Baum angezeigt. Der Benutzer kann die Ansicht zoomen und Personen auswählen. |
| M-010 | Die Ansicht bleibt bei großen Datenmengen bedienbar. | Bei mindestens 1.000 Personen bleibt die Suche nutzbar und die Auswahl einer Person wird innerhalb von 2 Sekunden angezeigt. |
| M-011 | Stammdaten werden dauerhaft gespeichert. | Nach dem Speichern bleibt der Datenbestand nach Programmneustart und Geräteneustart vollständig erhalten. |
| M-012 | Import funktioniert für GEDCOM 7.0 und 5.5.1. | Gültige Dateien beider Versionen können ausgewählt und importiert werden. Personen, elterliche Beziehungen und Partnerbeziehungen werden korrekt angelegt. |
| M-013 | Importprobleme werden verständlich angezeigt. | Probleme werden mit Dateipfad, Datensatz oder Zeilenangabe benannt. Ein Teilimport gültiger Datensätze bedarf einer ausdrücklichen Bestätigung; die Fehlerklassifikation ist offen. |
| M-014 | Export funktioniert für GEDCOM 7.0 und 5.5.1. | Der Benutzer kann beide Versionen wählen. Personen und unterstützte Beziehungen werden exportiert; die Datei ist mit kompatibler Genealogiesoftware lesbar. |
| M-015 | Import und Export erhalten Inhalte. | Nicht unterstützte importierte Inhalte bleiben erhalten und werden nach Möglichkeit wieder exportiert. Der verbindlich verlustfreie Feldumfang und das Verhalten bei nicht möglichem Export sind offen. |
| M-016 | Daten können vollständig gesichert werden. | Der Benutzer kann einen vollständigen Export erstellen und denselben Export anschließend in einer leeren Installation wiederherstellen. |
| M-017 | Die Anwendung unterstützt Windows. | Eine signierte oder als vertrauenswürdig installierbare Windows-Version startet auf einem unterstützten Windows-System ohne Docker. |
| M-018 | Die Anwendung unterstützt Linux. | Eine installierbare oder direkt ausführbare Linux-Version startet auf einer dokumentierten Distribution ohne Docker. |
| M-019 | Die Anwendung unterstützt macOS. | Eine installierbare macOS-Version startet auf einer dokumentierten macOS-Version ohne Docker. |
| M-021 | Erweiterte Angaben werden strukturiert erfasst. | Erweiterte Fachfelder sind in einer separaten Ansicht verfügbar und werden korrekt gespeichert; Bilder und strukturierte Quellen sind Kann-Anforderungen. |
| M-022 | Eingabe und Bedienung sind zugänglich. | Alle Kernaktionen sind per Tastatur erreichbar, Dialoge besitzen verständliche Beschriftungen und Aktionen werden durch Erfolgs- oder Fehlermeldungen bestätigt. |
| M-023 | Fehler dürfen keinen Datenbestand beschädigen. | Teilimport gültiger Datensätze ist nach ausdrücklicher Bestätigung zulässig; bestehende Daten dürfen nicht unbeabsichtigt verändert werden. Fehlerklassifikation und Referenzbehandlung sind offen. |
| S-001 | Personen können durchsucht und gefiltert werden. | Suche nach Vorname, Nachname, Geburtsort und Geburtsdatum liefert passende Treffer und zeigt sie innerhalb von 2 Sekunden an; die Filter nach Abschnitt 9.8 schränken die Ergebnisliste entsprechend ein und lassen sich zurücksetzen. |
| S-002 | Mehrere Stammbaumansichten stehen zur Verfügung. | Der Benutzer kann zwischen Gesamtansicht, Ahnenansicht und Nachkommenansicht wechseln, ohne Daten neu laden zu müssen. |
| S-003 | Zweige können ein- und ausgeblendet werden. | Das Ausblenden eines Zweigs entfernt dessen Personen und Beziehungen nur temporär aus der Darstellung. |

### 5.2 Soll-Anforderungen

| ID | Anforderung | Akzeptanzkriterium |
|---|---|---|
| S-004 | Der Datenbestand kann inkrementell gesichert werden. | Eine Sicherung kann ausgelöst werden, ohne den laufenden Bearbeitungsvorgang zu unterbrechen. |
| S-005 | Mehrere Namensformen werden unterstützt. | Geburtsname, Familienname, Rufname und Namensänderungen können getrennt erfasst und dargestellt werden. |
| S-006 | Ungefähre und unsichere Daten werden gekennzeichnet. | Für Datums- und Ortsangaben kann ein Genauigkeitsstatus erfasst werden. |
| S-007 | Duplikate werden beim Import erkannt. | Personen mit identischen oder stark ähnlichen Schlüsselangaben werden vor dem Import als mögliche Dubletten angezeigt. |
| S-008 | Installationsanleitungen werden bereitgestellt. | Für Windows, Linux und macOS existieren überprüfbare Schritt-für-Schritt-Anleitungen. |
| S-009 | Die Anwendung besitzt eine lokale Protokollierung. | Fehler und Importaktionen werden mit Zeitstempel protokolliert, ohne sensible Stammdaten standardmäßig in die Logdatei zu schreiben. |
| S-010 | Bilder können mitgesichert werden. | Nach dem Wiederherstellen auf einem anderen Computer zeigt die Desktop-App alle gesicherten Bilder bei der richtigen Person, auch bei gleichen Dateinamen. Nicht gefundene Dateien werden genannt. |
| S-011 | Der ganze Bestand lässt sich auf unstimmige Angaben prüfen. | Unmögliche, unwahrscheinliche und fehlende Angaben sowie möglicherweise lebende, nicht private Personen werden aufgelistet; geprüfte Hinweise lassen sich ausblenden. |

### 5.3 Kann-Anforderungen

| ID | Anforderung | Akzeptanzkriterium |
|---|---|---|
| K-001 | Der Stammbaum kann als Bild oder PDF exportiert werden. | Die gewählte Ansicht kann als PNG, SVG oder PDF ausgegeben werden. |
| K-002 | Zusätzliche Sprachen werden angeboten. | Die Benutzeroberfläche kann lokalisiert werden, ohne den Datenbestand zu verändern. |
| K-003 | Medien werden Personen zugeordnet. | Bilder oder Dokumente können einer Person zugeordnet, angezeigt und gesichert werden. |
| K-004 | Quellen werden strukturierter erfasst. | Die Anwendung kann Literatur, Archive und Dokumente als Quellen einer Person oder eines Ereignisses zuordnen. |
| K-005 | Externe Austauschplattform wird vorbereitet. | Eine spätere API-Schnittstelle für datensparsamen Abgleich kann ohne Datenbankänderung am Kern integriert werden. |

### 5.4 Anforderungen für Release 2.1

Diese Anforderungen behalten ihre IDs, gehören aber nicht zum Umfang und zur Abnahme von Release 1 und Version 2.0.0.

| ID | Anforderung | Akzeptanzkriterium |
|---|---|---|
| M-020 | Die Anwendung unterstützt Docker. | Das bereitgestellte Container-Setup startet mit einem Kommando, ist im lokalen Netzwerk erreichbar, und Daten sowie Einstellungen bleiben bei Neustart erhalten. Der Zugang erfordert eine Anmeldung gemäß EV-05. |
| M-021 | KI-Programme können der Desktop-App über MCP Personen und Beziehungen vorschlagen (beauftragt am 26.12.2026). | Drei Werkzeuge: Personen suchen, Person lesen, Import vorschlagen. Ein Vorschlag wird erst nach Prüfung und Bestätigung gespeichert. Der Zugang ist ab Werk aus, nur auf demselben Computer und nur mit Schlüssel erreichbar; private Personen werden nicht ausgegeben. Die App ruft selbst keine KI auf. |
| M-024 | KI-Programme können den Stammbaum über MCP direkt ändern, wenn der Benutzer es erlaubt (beauftragt am 26.12.2026). | Eigener Schalter, ab Werk aus, endet mit dem Ausschalten des Zugangs. Werkzeuge: Person erstellen, ändern, löschen und wiederherstellen, gelöschte Personen nennen, Beziehung erstellen, ändern und löschen. Private Personen bleiben unsichtbar und unveränderbar; nicht genannte Angaben bleiben erhalten; bei offenem Formular wird nichts geändert. |
| M-025 | KI-Programme können den Stammbaum auf dem Server über MCP lesen, auch Claude im Web und auf dem Handy (beauftragt am 29.12.2026). | Zwei Werkzeuge: Personen suchen, Person lesen. Anmeldung mit OAuth und Bestätigung durch ein angemeldetes Konto unter der Hauptadresse; es gelten dessen Rolle und in jeder Rolle keine privaten Personen. Ab Werk aus, Verbindungen einzeln trennbar, nach 30 Tagen ohne Anmeldung ruhend. Vorschlagen und Ändern folgen in eigenen Etappen. |
| M-026 | Programme im Haus können die nächsten Jahrestage vom Server lesen (beauftragt am 30.12.2026). | Geburtstage Lebender, Todestage, Hochzeitstage, auf Wunsch Gedenktage und weitere Tage, als JSON oder Kalender. Eigener Schlüssel je Programm, angelegt und einzeln entfernbar mit der Rolle „Verwalten“. Private Personen nur, wenn der Zugang es ausdrücklich erlaubt, und dann nur Name und Jahrestag. Nur unter der Hauptadresse, ab Werk kein Zugang. |

## 6. Funktionale Anforderungen

### 6.1 Stammbaum verwalten

- Personen sollen angelegt, bearbeitet und entfernt werden können.
- Beziehungen zwischen Personen sollen abgebildet werden können.
- Änderungen sollen nachvollziehbar bleiben.

### 6.2 Ansicht und Darstellung

- Der Stammbaum soll übersichtlich dargestellt werden.
- Benutzer sollen Familienzweige anzeigen oder ausblenden können.
- Einzelpersonen sollen in einer Detailansicht betrachtet werden können.

### 6.3 Datenverwaltung

- Daten sollen gespeichert und geladen werden können.
- Import und Export sollen vorgesehen werden.
- Eine Datensicherung soll möglich sein.

## 7. Nicht-funktionale Anforderungen

| Bereich | Anforderung |
|---|---|
| Performance | Beim Starten des MVP werden 233 Personen und 79 Familien innerhalb von 3 Sekunden geladen. Bis 1.000 Personen darf die Liste innerhalb von 2 Sekunden geladen werden und eine Personenauswahl innerhalb von 1 Sekunde erfolgen. Ein Stammbaum mit 1.000 Personen muss innerhalb von 5 Sekunden gerendert werden. Der Import einer GEDCOM-Datei von bis zu 20 MB darf 30 Sekunden nicht überschreiten. |
| Usability | Die Bedienung ist für technisch wenig versierte Benutzer verständlich. Kernaktionen werden in maximal drei Benutzerschritten erreicht. Jede Eingabemaske besitzt Beschriftungen, Hilfetext und eine verständliche Fehleranzeige. |
| Sicherheit | Daten werden lokal gespeichert. Importierte Dateien, Datenbank und Sicherungen dürfen keine unverschlüsselten Zugangsdaten enthalten. Dateien werden ausschließlich über vom Benutzer bestätigte Aktionen importiert oder exportiert. Eingaben werden validiert und vor Datenbankoperationen parameterisiert verarbeitet. |
| Datenschutz | Alle personenbezogenen Daten bleiben standardmäßig lokal. Es findet keine automatische Übertragung an externe Dienste statt. Einzige Ausnahme ab Version 2 ist der Geräteabgleich (2.3): Er ist aus, bis der Benutzer ihn einrichtet, und legt nur verschlüsselte Dateien in den gewählten Ordner oder ab Version 2.1 auf den eigenen Server. Exportierte Stammbaumdateien enthalten personenbezogene Daten unverschlüsselt und müssen beim Erstellen deutlich als solche gekennzeichnet werden. Der Benutzer kann Personen markieren, als privat kennzeichnen und beim Export ausschließen oder ersetzen. |
| Verfügbarkeit | Bei lokaler Ausführung ist die Anwendung nach einem Neustart innerhalb von 10 Sekunden wieder nutzbar. Bei Docker (Release 2.1) beträgt die Erholungszeit nach einem Container-Neustart höchstens 30 Sekunden. Datenverluste durch Softwarefehler dürfen nicht auftreten. |
| Wartbarkeit | Der Quellcode besitzt klar getrennte Module für Datenmodell, Import/Export, Darstellung und Speicherung. Öffentliche Schnittstellen sind dokumentiert. Kritische Import-, Datenbank- und Beziehungsvorgänge sind automatisiert getestet. |
| Kompatibilität | Unterstützt werden Windows 10 oder neuer, eine aktuelle 64-Bit-Linux-Distribution, macOS 13 oder neuer sowie ab Release 2.1 eine aktuelle Docker-Umgebung auf 64-Bit-Systemen. GEDCOM 7.0 und 5.5.1 werden importiert und exportiert; der genaue Feldumfang ist gemäß EV-01 offen. |
| Barrierefreiheit | Die Benutzeroberfläche erfüllt mindestens WCAG 2.1 Konformitätsstufe AA für die Kernansichten. Alle Funktionen sind mit Tastatur bedienbar. Kontrast, Fokusdarstellung, Beschriftungen, Statusmeldungen und Logik der Tab-Reihenfolge werden geprüft. |
| Zuverlässigkeit | Eine fehlgeschlagene Sicherung darf den vorhandenen Datenbestand nicht verändern. Importverhalten und Transaktionsgrenzen sind gemäß EV-03 offen. |
| Internationalisierung | Die Benutzeroberfläche wird vorbereitend für Lokalisierung entwickelt. Für Release 1 ist Deutsch als Standardsprache vorgesehen. Datums-, Namen- und Ortsdarstellungen dürfen nicht von einer UI-Sprache abhängig gespeichert werden. |

### 7.1 Testdatenbestand

Als realer Abnahmetest wird der bereitgestellte GEDCOM-Export verwendet:

- Datei: `gramps-web-export-20261222095747.ged`
- Format: GEDCOM 7.0
- Größe: 153.641 Byte
- Umfang: 233 Personen und 79 Familien
- Enthaltene Kernmerkmale: Namen, Geschlecht, Geburtsdaten, Sterbedaten, Familienbeziehungen, Eheschließungen, Scheidungen, Orte, Notizen, Quellen und Zusatzereignisse

Der Testbestand enthält personenbezogene Daten und darf ausschließlich lokal
für Entwicklung und Abnahme verwendet werden. Versionierung, Veröffentlichung
oder sonstige Weitergabe sind ohne ausdrückliche Freigabe nicht gestattet.

## 8. Datenmodell

**Hinweis:** Dieser Abschnitt ist der ursprüngliche Entwurf. Die umgesetzte Datenbank
und ihre Abweichungen beschreibt [docs/Datenmodell.md](docs/Datenmodell.md).

Das Datenmodell wird datenbankunabhängig beschrieben. Die Implementierung darf je nach Ausführungsart eine relationale oder eingebettete Datenbank verwenden, sofern die Semantik erhalten bleibt.

### 8.1 Allgemeine Konventionen

- Primärschlüssel sind technisch erzeugte, stabile UUIDs.
- Fremdschlüssel verweisen auf vorhandene Datensätze und werden bei Löschung konsistent behandelt.
- Alle Entitäten besitzen `created_at` und `updated_at` als UTC-Zeitstempel.
- Löschungen werden im MVP als Soft Delete umgesetzt. `deleted_at` kennzeichnet entfernte Datensätze.
- Textfelder werden UTF-8 gespeichert.
- Unsichere Angaben werden nicht erraten oder automatisch korrigiert.
- GEDCOM-Importe werden vor der Übernahme validiert. Importfehler können einen vollständigen Import zurückrollen.

### 8.2 Entität Person

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| person_id | UUID | ja | Stabiler Primärschlüssel | Individuum-ID; standardmäßig aus `@I...@` oder neu erzeugt |
| sex | String enum | nein | `unknown`, `female`, `male`, `other`, `intersex` | `SEX` |
| private | Boolean | nein | Kennzeichnet eine Person als privat | Keine direkte Entsprechung; lokales Zusatzfeld |
| deleted_at | UTC timestamp | nein | Soft-Delete-Zeitpunkt | Keine direkte Entsprechung |
| created_at | UTC timestamp | ja | Erstellungszeitpunkt | Keine direkte Entsprechung |
| updated_at | UTC timestamp | ja | Änderungszeitpunkt | Keine direkte Entsprechung |

Eine Person muss mindestens einen Namen besitzen. Vorname und Nachname gelten als separate Namensbestandteile.

### 8.3 Entität PersonName

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| person_name_id | UUID | ja | Primärschlüssel | Keine direkte Entsprechung |
| person_id | UUID | ja | Fremdschlüssel auf Person | Zugeordnetes Individuum |
| given_name | String | nein | Vorname oder Rufname | Teil vor dem Schrägstrich in `NAME` |
| surname | String | nein | Familienname | Teil zwischen den Schrägstrichen in `NAME` |
| name_prefix | String | nein | Zum Beispiel Titel oder Adelsprädikat | Präfix in `NAME` |
| name_suffix | String | nein | Zum Beispiel akademischer oder persönlicher Zusatz | Suffix in `NAME` |
| name_type | String enum | ja | `birth`, `married`, `nickname`, `known_as`, `religious`, `other` | `TYPE` unter `NAME` |
| is_primary | Boolean | ja | Kennzeichnet den bevorzugten Namen | Keine direkte Entsprechung |
| period_start | DateValue | nein | Beginn der Namensführung | Keine direkte Entsprechung |
| period_end | DateValue | nein | Ende der Namensführung | Keine direkte Entsprechung |
| deleted_at | UTC timestamp | nein | Soft-Delete-Zeitpunkt | Keine direkte Entsprechung |

Es darf nur einen primären Namen je Person geben. Beim Import wird der erste GEDCOM-Namen als primär gesetzt, sofern kein anderer Name ausdrücklich bevorzugt ist.

### 8.4 Entität DateValue

Ungenauige oder teilweise Datumsangaben werden nicht automatisch in vollständige Datumswerte umgewandelt.

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| date_value_id | UUID | ja | Primärschlüssel | Keine direkte Entsprechung |
| year | Integer | nein | Jahr von 1 bis 9999 | Jahrbestandteil |
| month | Integer | nein | Monat von 1 bis 12 | Monatsbestandteil |
| day | Integer | nein | Tag von 1 bis 31 | Tagesbestandteil |
| time_mode | String enum | ja | `exact`, `before`, `after`, `about`, `calculated`, `estimated`, `between` | `ABT`, `BEF`, `AFT`, `CALC`, `EST`, `BET`, `FROM`, `TO` |
| raw_text | String | ja | Originaltext des Imports | Originalinhalt eines Datumsuntertags |
| end_year | Integer | nein | Endjahr bei Zeiträumen | `FROM`-/`TO`- oder `BET`-Ende |
| end_month | Integer | nein | Endmonat bei Zeiträumen | `FROM`-/`TO`- oder `BET`-Ende |
| end_day | Integer | nein | Endtag bei Zeiträumen | `FROM`-/`TO`- oder `BET`-Ende |
| is_valid_calendar_date | Boolean | ja | Zeigt an, ob Tag, Monat und Jahr kalendergerecht kombiniert sind | Lokale Validierungsinformation |

### 8.5 Entität Place

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| place_id | UUID | ja | Primärschlüssel | Keine eindeutige Identität in GEDCOM |
| name | String | ja | Vollständiger Ortsname | `PLAC` |
| country | String | nein | Land | Aus Ortsdetails oder `ADDR.CTRY` |
| region | String | nein | Bundesland, Region oder Provinz | Aus Ortsdetails |
| locality | String | nein | Ort oder Gemeinde | Aus Ortsdetails |
| raw_text | String | ja | Originaltext aus dem Import | Originalinhalt von `PLAC` |

Ortsnamen werden beim Import nicht stillschweigend normalisiert. Vor einer Zusammenführung kann eine neue Ortsvariante angelegt werden.

### 8.6 Entität Beziehung

Eine GEDCOM-Familie (`FAM`) wird als eigene Entität abgebildet. Wiederholte
Ehe- oder Partnerschaftsphasen derselben Personen werden durch mehrere
Ereignisse an einem Beziehungseintrag dargestellt. Die Zuordnung von
Familien, Personen, Beziehungen und Ereignissen einschließlich Kardinalitäten
ist noch auszuarbeiten.

Beziehungen sind gerichtet oder als Partnerbeziehung typisiert.

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| relationship_id | UUID | ja | Primärschlüssel | Keine direkte Entsprechung |
| relationship_type | String enum | ja | `parent_child`, `partner`, `adoptive_parent_child`, `foster_parent_child`; Ehe und Scheidung sind Ereignisse einer Partnerbeziehung | `FAM`, `HUSB`, `WIFE`, `CHIL`, `ADOP`; Ereignisse: `MARR`, `DIV` |
| from_person_id | UUID | nein | Person am ersten Ende; bei `parent_child` das Elternteil | `HUSB`, `WIFE` oder `CHIL` je nach Kontext |
| to_person_id | UUID | nein | Person am zweiten Ende; bei `parent_child` das Kind | `CHIL` oder Partner |
| status | String enum | ja | `active`, `ended`, `unknown`; Regeln zur Ableitung offen | Abgeleitet aus Ereignissen |
| deleted_at | UTC timestamp | nein | Soft-Delete-Zeitpunkt | Keine direkte Entsprechung |

Bei Kind-Eltern-Beziehungen wird `from_person_id` immer als Elternteil und `to_person_id` immer als Kind geführt. Geschwister werden nicht als redundant gespeicherte direkte Beziehung, sondern aus gemeinsamen Eltern abgeleitet.

Eindeutigkeitsregeln und die Zuordnung mehrerer Ereignisse zu Phasen sind
gemäß EV-02 noch festzulegen. Datum und Ort der einzelnen Phasen werden nicht
durch ein einzelnes Datumspaar an der Beziehung ersetzt.

#### Entität Familie

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| family_id | UUID | ja | Stabiler Primärschlüssel | Lokale Identität für `FAM` |

Die Zuordnung zur ursprünglichen GEDCOM-ID erfolgt über ImportMapping.
Familienmitglieder und Familienereignisse müssen erhalten bleiben; ihre
konkreten Fremdschlüssel und Kardinalitäten sind noch offen.

### 8.7 Entität Lebensereignis

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| event_id | UUID | ja | Primärschlüssel | Keine direkte Entsprechung |
| person_id | UUID | nein | Fremdschlüssel auf Person | Individuum unter dem Ereignis |
| relationship_id | UUID | nein | Fremdschlüssel auf Beziehung; Zuordnung zu Familienereignissen noch offen | Kontextabhängig |
| event_type | String enum | ja | `birth`, `death`, `marriage`, `divorce`, `adoption`, `occupation`, `education`, `residence`, `burial`, `other` | `BIRT`, `DEAT`, `MARR`, `DIV`, `ADOP`, `OCCU`, `EDUC`, `RESI`, `BURI`, eigener Tag |
| date_value_id | UUID | nein | Fremdschlüssel auf DateValue | Datumstag eines Ereignisses |
| place_id | UUID | nein | Fremdschlüssel auf Place | `PLAC` |
| description | String | nein | Freitextbeschreibung | `EVEN`, `DESC` oder Ereignisnotiz |
| notes | String | nein | Zusätzliche interne Notiz | `NOTE` |
| source_reference | String | nein | Verweis auf eine Quelle | `SOUR` |
| deleted_at | UTC timestamp | nein | Soft-Delete-Zeitpunkt | Keine direkte Entsprechung |

Personenereignisse werden über `person_id` verknüpft. Familienereignisse und
Beziehungsereignisse sind der Familie beziehungsweise Beziehung zuzuordnen;
die genaue Verknüpfung ist noch festzulegen.

### 8.8 Entität ImportBatch

Jeder Import wird als eigener Vorgang protokolliert und kann vor der Übernahme überprüft werden.

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| import_batch_id | UUID | ja | Primärschlüssel | Keine direkte Entsprechung |
| source_file_name | String | ja | Name der importierten Datei | Keine direkte Entsprechung |
| source_format | String enum | ja | `gedcom-5.5.1`, `gedcom-7.0`, `unknown` | GEDCOM-Version aus `HEAD.GEDC.VERS` |
| sha256 | String | ja | Prüfsumme der Originaldatei | Keine direkte Entsprechung |
| status | String enum | ja | `validated`, `imported`, `failed`, `rolled_back` | Keine direkte Entsprechung |
| person_count | Integer | ja | Anzahl erkannter Personen | Anzahl `INDI` |
| family_count | Integer | ja | Anzahl erkannter Familien | Anzahl `FAM` |
| warning_count | Integer | ja | Anzahl nicht-blockierender Warnungen | Lokale Analyse |
| error_count | Integer | ja | Anzahl blockierender Fehler | Lokale Analyse |
| started_at | UTC timestamp | ja | Beginn des Imports | Keine direkte Entsprechung |
| completed_at | UTC timestamp | nein | Abschluss des Imports | Keine direkte Entsprechung |
| user_decision | String enum | nein | `cancelled`, `imported`, `continued_with_warnings` | Keine direkte Entsprechung |

### 8.9 Entität ImportMapping

| Attribut | Typ | Pflicht | Beschreibung | GEDCOM |
|---|---|---:|---|---|
| import_mapping_id | UUID | ja | Primärschlüssel | Keine direkte Entsprechung |
| import_batch_id | UUID | ja | Fremdschlüssel auf ImportBatch | Keine direkte Entsprechung |
| source_type | String enum | ja | `individual`, `family`, `name`, `event`, `place`, `unknown_tag` | GEDCOM-Datensatztyp |
| source_identifier | String | ja | GEDCOM-ID oder Zeilenreferenz | `@I...@`, `@F...@` oder unbekannter Tag |
| target_type | String enum | nein | `person`, `person_name`, `family`, `relationship`, `event`, `place`, `skipped` | Lokales Ziel |
| target_id | UUID | nein | ID des erzeugten Zieldatensatzes | Keine direkte Entsprechung |
| source_line | Integer | nein | Zeilennummer der Importquelle | Keine direkte Entsprechung |
| status | String enum | ja | `mapped`, `warning`, `error`, `skipped` | Lokale Analyse |
| message | String | nein | Technische oder fachliche Hinweistext | Lokale Analyse |

### 8.10 Beziehungen und Kardinalitäten

- Eine Person kann mehrere PersonName-Datensätze besitzen, davon genau einen primären Namen.
- Eine Person kann mehrere Lebensereignisse besitzen.
- Eine Person kann mehrere Eltern- und Kindesbeziehungen besitzen.
- Eine Person kann mehrere Partnerbeziehungen besitzen.
- Eine Beziehung kann ein oder mehrere Lebensereignisse besitzen.
- Eine Person oder Beziehung kann höchstens eine eigene Ortsreferenz je Lebensereignis besitzen.
- Ein ImportBatch kann mehrere Personen, Familien und ImportMapping-Einträge erzeugen.

### 8.11 Datenintegrität beim Import

Die folgenden Prüfungen sind ein Entwurf; Fehlerklassifikation und
Transaktionsgrenzen sind gemäß EV-03 offen:

1. Referenzierte GEDCOM-Personen- und Familien-IDs werden auflösbar geprüft; die Behandlung nicht auflösbarer Referenzen ist offen.
2. Jede Person besitzt mindestens einen Namen oder einen dokumentierten Platzhalternamen.
3. Beziehungskreise und zyklische Eltern-Kind-Strukturen werden erkannt.
4. Mehrdeutige Partner- oder Ehezuordnungen werden als Warnung ausgegeben.
5. Ungültige Datumsangaben werden nicht stillschweigend geändert.
6. Konsistenz zwischen Date, Place, Name und betroffenen Personen wird geprüft.
7. Abbruch, Rückrollen und eine mögliche Fortsetzung richten sich nach EV-03.
8. Nicht unterstützte GEDCOM-Tags werden protokolliert, für den Benutzer als Warnung oder Zusatzhinweis sichtbar gemacht und nicht stillschweigend verworfen.

**GEDCOM 7.0 und 5.5.1 sind für Import und Export vorgesehen. Nicht
unterstützte importierte Inhalte bleiben erhalten und werden nach Möglichkeit
wieder exportiert. Feldumfang und Grenzen sind gemäß EV-01 noch zu klären.**

## 9. Benutzeroberfläche

Suche, Filter, Ahnen-/Nachkommenansichten sowie Zoom und Zweige sind Muss;
Bilder und strukturierte Quellen sind Kann. Einzelheiten des Importdialogs
stehen unter dem Vorbehalt von EV-03.

### 9.1 Gestaltungsziele

- Die Oberfläche richtet sich an technisch wenig versierte Benutzer.
- Stammdaten sind in einer klaren, ruhigen Oberfläche erfassbar.
- Beim Anlegen einer Person werden zuerst nur Name, Vorname, Geburtsdatum und Geburtsort dargestellt.
- Erweiterte Angaben stehen in einem separaten Bereich, ohne den schnellen Grundworkflow zu belasten.
- Alle Kernaktionen sind per Tastatur und Maus erreichbar.
- Die Desktopansicht ist primär für die Verwaltung großer Stammbäume optimiert.
- Die mobile oder schmale Darstellung ist für Lesen, Suche und kleine Änderungen nutzbar.

### 9.2 Navigationsstruktur

Die Hauptnavigation befindet sich links oder als kompakte Navigation oben. Sie enthält:

- Stammbaum
- Personen
- Import und Export
- Sicherung
- Einstellungen
- Hilfe

Der Stammbaum ist die Startansicht. Der Benutzer kann jederzeit über eine globale Suche eine Person finden und deren Detailansicht öffnen.

### 9.3 Hauptansichten

| Ansicht | Zweck | Wesentliche Elemente |
|---|---|---|
| Stammbäume | Verwandtschaften grafisch erkunden | Baumdarstellung, Zoom, Ansichtsauswahl, Personenauswahl, Ein- und Ausblenden |
| Personenliste | Personen verwalten | Tabelle oder Kartenliste, Suche, Filter, Sortierung, Person anlegen |
| Personendetails | Stammdaten einsehen und bearbeiten | Primäre Angaben, Namen, Lebensereignisse, Beziehungen, Notizen |
| Beziehungserfassung | Verwandtschaften herstellen | Quellperson, Zielperson, Beziehungstyp, Zeitraum, Ort, Vorschau |
| Import | GEDCOM-Dateien prüfen und übernehmen | Dateiauswahl, Vorschau, Warnungen, Fehler, Import und Abbruch |
| Export und Sicherung | Daten sichern oder weitergeben | Exportformat, Exportumfang, Warnhinweis, Datenschutzhinweis, Ergebnis |
| Einstellungen | Lokale Konfiguration verwalten | Sprache, Datenpfad, Darstellung, Datenschutz und Backup |

### 9.4 Stammbaumansicht

Die Stammbaumansicht enthält mindestens folgende Funktionen:

- Darstellung von Personen als Karten mit Vorname, Nachname und Lebensdaten
- Darstellung von Eltern-Kind-Beziehungen als Linien
- Darstellung von Partnerbeziehungen als getrennte Verbindung
- Auswahl einer Person durch Klick oder Tastatur
- Öffnen der Detailansicht über Doppelklick oder Aktionsschaltfläche
- Zoom durch Schaltflächen, Tastatur oder Maus
- Verschieben durch Ziehen oder Bildlauf
- Zurücksetzen der Ansicht auf den gesamten Stammbaum
- Auswahl zwischen Gesamt-, Ahnen- und Nachkommenansicht
- Ein- und Ausblenden einzelner Zweige
- Hervorhebung der ausgewählten Person und ihrer direkten Beziehungen

Bei mehr als 500 Personen wird standardmäßig ein begrenzter Ausschnitt dargestellt. Der Benutzer erhält eine sichtbare Meldung, wenn nicht alle Personen oder Zweige geladen wurden.

### 9.5 Personeneingabe

Das Neuanlageformular enthält in der Grundansicht:

1. Vorname
2. Nachname
3. Geburtsdatum
4. Geburtsort
5. Speichern
6. Abbrechen

Optional kann die Person als privat markiert werden. Weitere Angaben liegen in einem einklappbaren Bereich „Weitere Angaben“:

- Weitere Namen und Namensformen
- Geschlecht
- Sterbedatum und Sterbeort
- Hochzeit, Scheidung oder Partnerschaft
- Beruf und Ausbildung
- Notizen
- Quellenreferenzen (Kann-Anforderung)
- Genauigkeit des Datums oder Orts

Beim Speichern werden Pflichtangaben, Datumslogik und Ortsangaben validiert. Ungültige Eingaben werden direkt am betroffenen Feld angezeigt. Bereits eingegebene Werte bleiben erhalten.

Das Bearbeitungsformular darf nichtleere Felder beim Öffnen automatisch mit den vorhandenen Daten befüllen. Änderungen werden erst nach „Speichern“ übernommen.

### 9.6 Mehrere Namen

Die Detailansicht stellt mehrere Namen als Liste dar:

- Bevorzugter Name
- Geburtsname
- Ehename
- Rufname
- Weiterer Name

Der Benutzer kann einen Namen hinzufügen, bearbeiten oder entfernen. Es darf nur einen als primär markierten Namen geben. Beim Entfernen des Primärnamens muss ein anderer Name ausgewählt werden.

### 9.7 Beziehungsverwaltung

Die Beziehungsansicht enthält:

- Beziehungstyp
- Erste Person
- Zweite Person
- Beginn und Ende
- Ort
- Status
- Vorschau der Auswirkungen
- Speichern und Abbrechen

Unterstützte Typen für Release 1:

- Elternteil des Kindes
- Kind von Elternteil
- Ehe oder Partnerschaft
- Geschiedene Partnerschaft
- Adoptiv- oder Pflegebeziehung

Vor dem Speichern prüft die Oberfläche:

- Person endet nicht als eigener Vorfahr oder Nachfahre
- Die Beziehung ist nicht bereits vorhanden
- Das Kind ist nicht gleichzeitig Partner der anderen Person
- Wiederholte Phasen derselben Partnerschaft werden anhand ihrer Ereignisse dargestellt

Bei Konflikten wird ein verständlicher Hinweis angezeigt. Die Beziehung darf erst nach der Benutzerentscheidung gespeichert werden.

### 9.8 Suche und Filter

Die globale Suche findet Personen nach:

- Vorname
- Nachname
- Geburtsort
- Geburtsdatum
- Zusammengesetzten Namen
- ähnlich geschriebenen Namen, getrennt von den genauen Treffern

Suchtreffer werden mit Vorname, Nachname und Lebensdaten dargestellt. Eine Auswahl öffnet die Personendetailansicht oder wählt die Person in der Baumansicht aus.

Listenfilter enthalten mindestens:

- Geschlecht
- Geburtsjahr
- Geburtsort
- Beziehung oder Familienzweig
- Privatstatus
- Aktiv oder entfernt

### 9.9 Import- und Exportdialog

Der Importdialog enthält:

- Dateiauswahl
- Formatprüfung
- Vorschau auf Personen- und Familienzahl
- Warnungs- und Fehlerliste
- Möglichkeit zum Abbruch
- Import bestätigen

Vor dem Import wird bei einer bestehenden Datenbank eine Zusammenfassung der geplanten Änderungen angezeigt. Ein Teilimport gültiger Datensätze ist nach ausdrücklicher Bestätigung zulässig; die Behandlung einzelner Fehlerarten ist gemäß EV-03 offen.

Der Exportdialog warnt bei personenbezogenen Daten und bietet zusätzlich:

- Vollständiger Stammbaum
- Auswahl eines Familienzweigs
- Privat markierte Personen ausschließen oder ersetzen
- GEDCOM als Zielformat

### 9.10 Responsive Darstellung

| Darstellungsbreite | Verhalten |
|---|---|
| Mindestens 1280 Pixel | Dauerhafte Hauptnavigation und mehrspaltige Stammbaumansicht |
| 768 bis 1279 Pixel | Einklappbare Hauptnavigation und zweispaltige Personenansicht |
| 320 bis 767 Pixel | Einspaltige Ansicht, Navigation als Menü, scrollbare Stammdaten und große Aktionsflächen |
| Weniger als 320 Pixel | Nur Kernfunktionen lesbar; keine verkleinerten Desktopkontrollen |

Auf mobilen oder schmalen Ansichten werden Baumaktionen in einem Aktionsmenü gebündelt. Die Stammbaumdarstellung bleibt navigierbar, darf aber standardmäßig auf ausgewählte Personen und direkte Beziehungen begrenzt sein.

### 9.11 Benutzerzustände

Für die wichtigsten Vorgänge werden folgende Zustände definiert:

| Zustand | Anzeige |
|---|---|
| Laden | Spinner oder Platzhalter mit verständlicher Beschreibung, kein mehrfaches Auslösen |
| Leere Personenliste | „Noch keine Personen vorhanden“ mit primärer Aktion „Person anlegen“ |
| Keine Suchtreffer | Anzahl und Suchbegriff anzeigen sowie Filter zurücksetzen anbieten |
| Leerer Stammbaum | Hinweistext und Aktion „Person anlegen“ |
| Ungültige Eingabe | Fehlermeldung direkt am Feld sowie Zusammenfassung am Formularende |
| Importfehler | Dateiname, Zeilennummer oder Datensatz, Fehlertyp und Abbrechen anbieten |
| Importwarnung | Anzahl und Liste nicht unterstützter oder angenäherter Daten anzeigen |
| Speichern erfolgreich | Kurzzeitige Erfolgsmeldung und aktualisierte Ansicht |
| Löschen erfolgreich | Kurzzeitige Meldung und Möglichkeit „Rückgängig“ |
| Sicherung erfolgreich | Dateiname, Speicherort und Anzahl gesicherter Personen anzeigen |
| Sicherung fehlgeschlagen | Fehlerursache, vorhandene Datenbestand unverändert und erneut versuchen |
| Export erfolgreich | Dateiname, Speicherort und Warnung über personenbezogene Daten |
| Offline oder lokal nicht verfügbar | Lokalen Fehlerstatus anzeigen; keine Datenübertragung und kein erneuter Import |
| Nicht unterstützte Funktion | Deutlich als „nicht verfügbar“ kennzeichnen, nicht als Fehler der Personendaten behandeln |

### 9.12 Bestätigungsdialoge

Bestätigungen sind für folgende Aktionen erforderlich:

- Person dauerhaft oder aus dem Stammbaum entfernen
- Beziehung entfernen
- Bestehenden Datenbestand durch Import ersetzen oder erweitern
- GEDCOM mit personenbezogenen Daten exportieren
- Sicherung wiederherstellen
- Import mit Warnungen fortsetzen

Dialoge enthalten einen klaren Titel, die betroffene Person oder Datei, die Auswirkung und eindeutige Schaltflächen „Abbrechen“ und „Fortsetzen“ oder „Löschen“.

### 9.13 Benutzerstorys

| ID | Als ... | möchte ich ... | damit ... | Akzeptanzkriterium |
|---|---|---|---|---|
| US-001 | Benutzer | eine Person mit wenigen Standardangaben anlegen | ich schnell einen Stammbaum aufbauen kann | Das Formular enthält nur die vereinbarten Grundangaben; nach dem Speichern erscheint die Person in Liste und Baum |
| US-002 | Benutzer | weitere Angaben erst nachträglich erfassen | einfache Daten zuerst schnell eingegeben werden können | Weitere Angaben liegen in einer separaten Ansicht oder einem ausklappbaren Bereich |
| US-003 | Benutzer | Personen über Namen oder Geburtsort suchen | ich eine Person schnell finde | Ein Suchtreffer führt zu Details oder zur Auswahl im Stammbaum |
| US-004 | Benutzer | eine elterliche Beziehung auswählen | die Verbindung korrekt dargestellt wird | Die Beziehung wird in beiden Personenansichten und im Baum gespeichert |
| US-005 | Benutzer | einen Partner oder Ehepartner verknüpfen | Ehen und Partnerschaften nachvollziehbar bleiben | Beziehungstyp, Zeit und Ort können gespeichert werden |
| US-006 | Benutzer | einen importierten Stammbaum prüfen | ich Fehler vor der Übernahme erkenne | Vorschau zeigt Anzahl, Warnungen und Fehler mit Abbruchmöglichkeit |
| US-007 | Benutzer | meinen Stammbaum sichern | ich ihn nach einem Fehler wiederherstellen kann | Backup kann erzeugt und in einer leeren Installation wiederhergestellt werden |
| US-008 | Benutzer | unbeabsichtigte Änderungen rückgängig machen | ich Datenverluste vermeiden kann | Das Löschen kann bestätigt oder rückgängig gemacht werden |
| US-009 | Benutzer | privat markierte Personen schützen | sensible Stammdaten beim Export nicht weitergegeben werden | Export bietet Ausschluss oder Ersatz und zeigt eine Warnung |
| US-010 | Benutzer | alle Kernaktionen mit Tastatur ausführen | ich die Anwendung barrierearm bedienen kann | Alle Schaltflächen und Dialoge sind fokussierbar und der Fokus ist sichtbar |

## 10. Schnittstellen

### 10.1 Technische Architektur

Die Anwendung wird als lokale, mehrschichtige Desktop- beziehungsweise Webanwendung umgesetzt. Eine gemeinsame Kernbibliothek enthält Datenmodell, Validierung, Beziehungen, Import, Export und Sicherung. UI und Verteilungsschicht greifen ausschließlich über definierte Anwendungsservices darauf zu.

Geplante Schichten:

1. Präsentation
2. Anwendungsservices
3. Domänenlogik
4. Persistenz
5. Plattformintegration

Die Präsentationsschicht darf keine direkte Datenbanklogik oder GEDCOM-Verarbeitung enthalten. Die Domänenschicht darf keine UI-Technologie oder Betriebssystempfade kennen.

Empfohlener Kommunikationsfluss:

```text
Benutzeroberfläche
  -> Anwendungsservice
  -> Domänenvalidierung
  -> Repository
  -> Datenbank
```

Import und Export laufen über dieselbe Domänenschicht:

```text
GEDCOM-Datei
  -> Parser
  -> Importvalidator
  -> Mappings
  -> ImportTransaction
  -> Repository
  -> Datenbank
```

### 10.2 Technologieoptionen

| Option | Vorteil | Nachteil | Empfehlung |
|---|---|---|---|
| Tauri mit Rust und Weboberfläche | Kleine Pakete, guter nativer Zugriff, Windows/Linux/macOS, geringe Laufzeit | Höhere Lernkurve und WebView-Unterschiede | Geeignet, wenn die Anwendung ohne Browser installiert werden soll |
| Electron mit TypeScript | Schnelle Entwicklung, einheitliche UI, großes Ökosystem | Größere Pakete und höherer Speicherverbrauch | Geeignet für eine schnelle MVP-Implementierung |
| Python mit PySide/Qt | Gute Desktop-Unterstützung und einfache Datenverarbeitung | Paketierung und Distribution sind plattformabhängig | Geeignet für schnelle Entwicklung, weniger für kleine Pakete |
| .NET mit Avalonia oder MAUI | Gute Typisierung und plattformübergreifende Desktopoptionen | Avalonia/MAUI-Konsistenz und Paketierungsaufwand | Geeignet, wenn das Team .NET beherrscht |
| Django oder .NET Web App plus Docker | Gute serverseitige Struktur und Browseroberfläche | Standalone-Version benötigt zusätzlichen Desktopwrapper oder lokale Installation | Geeignet als gemeinsame Server- und Dockerarchitektur |

Für Release 1 wird folgende Auswahl empfohlen:

- Desktop: Electron mit TypeScript, falls schnelle plattformübergreifende Entwicklung Vorrang hat.
- Alternative mit geringerem Speicherbedarf: Tauri mit Rust.
- UI: React oder eine andere typisierte Weboberfläche mit einer Komponentenbibliothek.
- Datenbank: SQLite für lokale, einzelne Stammbäume.
- GEDCOM-Parser: eine bestehende, getestete Bibliothek für das verwendete GEDCOM-Zielformat, andernfalls ein eigener, strikt formatierter Parser.

Die finale Technologieentscheidung darf erst nach einem kleinen Desktop-Prototyp, einem GEDCOM-Importversuch und einem Paketierungsversuch für alle drei Betriebssysteme erfolgen.

### 10.3 Datenbank

SQLite wird als Primärdatenbank empfohlen, weil:

- keine externe Datenbankinstallation nötig ist
- Datenstand und Sicherung als einzelne Datei oder geordnetes Verzeichnis verwaltet werden können
- ACID-Transaktionen möglich sind
- eine Standalone- und Docker-Ausführung denselben Speichermechanismus verwenden

Nicht geeignet ist SQLite für gleichzeitige Mehrbenutzerschreibzugriffe. Diese Funktion ist deshalb aus Release 1 ausgeschlossen.

Die Datenbank erhält:

- Migrationen mit einer festen Versionsnummer
- Foreign-Key-Erzwingung
- UUID-Spalten für Primär- und Fremdschlüssel
- Indizes für Personennamen, Geburtsdaten, Geburtsorte und Beziehungen
- Transaktionen für Import, Export, Löschung und Sicherung
- Prüfungen auf verwaiste Beziehungen

Für Datenmigrationen wird eine aktuelle Schema-Version in einer Metadatentabelle gespeichert. Beim Start wird die Datenbank geprüft. Eine notwendige Migration erfolgt nur nach erfolgreicher Sicherung oder mit expliziter Benutzerfreigabe.

### 10.4 Standalone-Deployment

| Plattform | Ergebnis | Anforderungen |
|---|---|---|
| Windows | Installationsprogramm und portable Version | Windows 10 oder neuer, 64-Bit |
| Linux | AppImage oder native Paketversion | Eine dokumentierte aktuelle 64-Bit-Distribution |
| macOS | `.dmg` oder signiertes `.app`-Paket | macOS 13 oder neuer, Intel- und Apple-Silicon-Unterstützung |

Alle Pakete enthalten Laufzeit, Weboberfläche, Datenzugriff und Parser. Eine separate Docker-, Datenbank- oder Laufzeitinstallation ist nicht erforderlich.

Die Standalone-Anwendung verwendet standardmäßig einen plattformüblichen Datenordner:

- Windows: Benutzeranwendungsdaten
- Linux: XDG-Datenverzeichnis
- macOS: Anwendungssupportverzeichnis

Der Benutzer kann den Datenordner in den Einstellungen ändern. Der gewählte Pfad wird nicht in Repositories oder Beispielkonfigurationen gespeichert.

### 10.5 Docker-Deployment

Dieser Abschnitt gilt für Release 2.1.

Für Docker wird ein schreibgeschütztes Image mit non-root-Benutzer bereitgestellt. Die Anwendung oder der Webserver ist in einem Container verfügbar. Der lokale Stammdatenbestand liegt in einem benannten Volume oder einem bind gemounteten Host-Verzeichnis.

Pflichtvariablen oder Konfigurationswerte:

- Datenverzeichnis
- Listenadresse
- Logniveau
- Optionales lokales Backup-Verzeichnis

Der Container darf keine Stammdaten in der Image-Schicht enthalten. Ausgenommen ist
der erfundene Beispielstammbaum für die Demo. Der erste
Start erzeugt eine leere Datenbank oder fordert eine bestehende Datenbank an.
Die Anwendung soll auch im lokalen Netzwerk erreichbar sein. Zugang gibt es gemäß
EV-05 nur nach Anmeldung über OpenID Connect (Pocket ID); Konten entstehen dabei
automatisch. Ohne eingerichtete Anmeldung startet der Server nicht. Einzige Ausnahme
ist die Demo, die den Datenordner nicht verwendet und jedem Besucher eine eigene,
vorübergehende Kopie gibt. Sie soll auch aus dem Internet erreichbar sein.

Empfohlenes Volumen:

```text
/var/lib/ancestry-bonsai
```

Das Volume enthält Datenbank, Sicherungen, temporäre Dateien und konfigurationsexakte Zustände. Temporäre Dateien dürfen nicht als dauerhafte Benutzerdaten behandelt werden.

### 10.6 GEDCOM-Schnittstelle

Die GEDCOM-Schnittstelle besitzt zwei getrennte technische Abläufe:

- Import: Datei lesen, Encoding prüfen, Syntax analysieren, Daten abbilden, Vorschau erstellen und nach Bestätigung gemäß EV-03 speichern
- Export: Daten lesen, unterstützte Entitäten konvertieren, Kennung erzeugen, Datei validieren und exportieren

Release 1 unterstützt GEDCOM 7.0 und 5.5.1 für Import und Export. Der
verbindlich verlustfreie Feldumfang ist unter EV-01 noch festzulegen. Der
bereitgestellte Testbestand liegt in GEDCOM 7.0 vor.

Folgende im Entwurf vorgesehene Inhalte sind für die Entscheidung über den
Feldumfang zu prüfen; ihre verbindliche Unterstützung hängt von EV-01 ab:

- `HEAD`, `GEDC`, `VERS`
- `INDI`, `NAME`, `GIVN`, `SURN`, `TYPE`
- `SEX`, `BIRT`, `DEAT`, `EVEN`
- `FAM`, `HUSB`, `WIFE`, `CHIL`
- `MARR`, `DIV`, `ENGA`
- `PLAC`, `DATE`, `PHRASE`
- `NOTE`, `SNOTE`, `SOUR`, `PAGE`, `DATA`, `TEXT`
- `CHAN`, `FILE`, `FORM`, `OBJE`
- `ASSO`, `ROLE`

Nicht unterstützte importierte Inhalte bleiben erhalten und werden nach
Möglichkeit wieder exportiert. Wie Grenzen und nicht mögliche Exporte
kenntlich gemacht werden, ist unter EV-01 noch festzulegen.

Der Import verwendet keine fortlaufenden GEDCOM-IDs als Primärschlüssel der Datenbank. Jede GEDCOM-ID wird in der Importmapping-Tabelle dokumentiert und einer neuen UUID zugeordnet.

### 10.7 Anwendungsservices

Für Release 1 sind mindestens folgende interne Services erforderlich:

| Service | Verantwortlichkeit |
|---|---|
| PersonService | Anlegen, Bearbeiten, Suchen und Soft Delete von Personen |
| RelationshipService | Erzeugen, Validieren und Entfernen von Beziehungen |
| EventService | Lebensereignisse und Datumsangaben verwalten |
| GedcomImportService | Importanalyse, Vorschau und Mapping; Commit-Verhalten gemäß EV-03 |
| GedcomExportService | Datenbankexport in GEDCOM |
| BackupService | Vollständige Sicherung und Wiederherstellung |
| SettingsService | Plattformpfade und lokale Konfiguration verwalten |
| LoggingService | Strukturierte lokale Logeinträge erzeugen |

Die Services geben fachliche Fehler zurück. Technische Ausnahmegründe werden intern protokolliert und nur im erforderlichen Umfang angezeigt.

### 10.8 Konfiguration

Konfigurationswerte werden aus folgender Priorität geladen:

1. Kommandozeilenargument
2. Umgebungsvariable
3. Benutzerkonfiguration
4. Standardeinstellung

Die Benutzerkonfiguration liegt im Plattformdatenverzeichnis. Kennwörter, Zugangsdaten oder Cloud-Tokens dürfen nicht verwendet oder gespeichert werden. Ausnahme ab Version 2: Der Geräteabgleich fragt beim Einrichten ein Kennwort ab. Gespeichert wird nur der daraus abgeleitete Schlüssel, und nur im geschützten Speicher des Betriebssystems; fehlt dieser, fragt die App nach jedem Start. Ausnahme ab Version 2.1: Die Docker-Version speichert diesen Schlüssel im Datenordner neben dem Stammbaum, weil ein Container keinen geschützten Speicher hat. Den Zugang zu einem eigenen Server speichert die Desktop-App nur mit diesem Schlüssel verschlüsselt, der Server nur als Prüfwert. Auch vom Schlüssel des KI-Zugangs (M-021) speichert die App nur einen Prüfwert.

Die folgenden Einstellungen werden unterstützt:

- Sprache
- Datenverzeichnis
- Backup-Verzeichnis
- Loglevel
- Standardexportformat
- Anzeige von privaten Personen
- Stammbaumansicht

### 10.9 Logging

Die Logging-Komponente erzeugt strukturierte lokale Einträge mit mindestens:

- UTC-Zeitstempel
- Modul
- Ereignistyp
- Ereignis-ID
- Ergebnis
- Betriebsdauer

Standardmäßig dürfen keine Personen-ID, Namen, Geburtsdaten oder Notizen protokolliert werden. Importzeilen werden nur mit Datensatz-ID und Zeilennummer protokolliert. Der Benutzer kann das Logverzeichnis anzeigen und leeren.

### 10.10 Backup-Schnittstelle

Die lokale Sicherung wird als verifizierbares Archiv bereitgestellt.

| Eigenschaft | Vorgabe |
|---|---|
| Format | ZIP-Container oder SQLite-Datenbanksicherung mit Manifest |
| Manifest | Versionsnummer, Erstellungszeit, Datenbankversion, Dateiliste, SHA-256-Prüfsumme |
| Prüfung | Dateiformat, Manifest, Prüfsumme und Datenintegrität vor Restore |
| Wiederherstellung | Atomar in einen temporären Datenbestand, danach Benutzernachricht und Datenübernahme |
| Fehler | Bestehende Datenbank bleibt unverändert |
| Version | Sicherung darf nicht stillschweigend von einer inkompatiblen Anwendungsversion verwendet werden |

Vor einer Datenbankmigration wird empfohlen, eine Sicherung zu erstellen. Bei erfolgreicher Migration bleibt die Sicherung als Wiederherstellungspunkt erhalten.

### 10.11 Schnittstellenübersicht

| Schnittstelle | Richtung | Datenformat | Beschreibung |
|---|---|---|---|
| Lokale Dateischnittstelle | Ein-/Ausgang | GEDCOM 5.5.1 und 7.0 | Import und Export von Stammbaumdaten; Feldumfang gemäß EV-01 |
| Lokale Datenbankschnittstelle | Intern | SQLite oder dokumentierte Repository-API | Persistenz von Personen, Beziehungen, Ereignissen und Importen |
| Sicherungsschnittstelle | Aus-/Eingang | ZIP oder SQLite-Archiv | Vollständige lokale Sicherung und Restore |
| Plattformdateischnittstelle | Intern | Plattformpfade | Daten-, Konfigurations-, Export- und Backup-Verzeichnisse |
| Docker-Volume-Schnittstelle (Release 2.1) | Ein-/Ausgang | Dateiverzeichnis | Persistente Datenhaltung außerhalb des Containers |
| KI-Zugang (Release 2.1, nur Desktop) | Ein-/Ausgang | MCP über HTTP auf 127.0.0.1 | Personen suchen und lesen, Importe vorschlagen, mit eigener Erlaubnis direkt ändern; siehe M-021 und M-024 |
| KI-Zugang des Servers (ab 2.3.0) | Ausgang | MCP über HTTPS mit OAuth 2.1 | Personen suchen und lesen; siehe M-025 |
| Lesezugänge des Servers | Ausgang | JSON und iCalendar über HTTPS mit eigenem Schlüssel | Jahrestage lesen; siehe M-026 |
| Benutzeroberflächenschnittstelle | Intern | Typisierte Anwendungsservices | UI-Zugriff auf Domänenoperationen |
| Austauschplattform | Ausgeschlossen für Release 1 | Keine externe Schnittstelle | Spätere datensparsame Schnittstelle wird erst nach Datenschutzkonzept geplant |

## 11. Qualitätsanforderungen und Tests

Die GEDCOM-, Import- und Nutzertests sind Entwürfe. Ihre endgültigen
Sollwerte hängen insbesondere von den offenen Details in EV-01 bis EV-03
und EV-06 ab. Der reale Testbestand darf ausschließlich lokal verwendet werden.

- Funktionale Tests: Jede Muss-Anforderung erhält mindestens einen automatisierten oder dokumentierten manuellen Testfall. Die Kernaktionen Personen anlegen, bearbeiten und löschen sowie Beziehungen erstellen und ändern werden automatisiert getestet.
- GEDCOM-Importtests: Der reale Testbestand wird in einer leeren Installation importiert. Danach werden 233 Personen, 79 Familien, Hauptnamen, Geschlecht, Geburtsdaten, Sterbedaten und Familienbeziehungen mit Soll-Werten verglichen.
- GEDCOM-Rundtriptest: Der reale Testbestand wird importiert und ohne weitere Änderung exportiert. Personen, Familien und unterstützte Ereignisse müssen nach erneutem Import identisch rekonstruiert werden können.
- Importnegativtests: Beschädigte, leere, unvollständige und formal ungültige GEDCOM-Dateien werden getestet. Ein Teilimport gültiger Datensätze benötigt eine ausdrückliche Bestätigung; die erwartete Behandlung einzelner Fehler richtet sich nach EV-03.
- Importkompatibilität: Zusätzlich werden mindestens ein synthetischer GEDCOM-5.5.1-Testbestand und ein synthetischer GEDCOM-7.0-Testbestand mit mehreren Namen, Eltern, Partnern und unsicheren Daten verwendet.
- Integrationstests: Datenbank, Import-/Exportmodule und Benutzeroberfläche werden als End-to-End-Szenario geprüft, ab Release 2.1 auch der Dockerstart.
- Usability-Tests: Mindestens fünf technisch wenig versierte Benutzer führen die Kernaufgaben Neuanlage, Beziehung, Suche, Import und Sicherung aus. Keine Aufgabe darf länger als fünf Minuten dauern.
- Performance-Tests: Import, Start, Suche, Auswahl und Stammbaumdarstellung werden mit 233 Personen sowie zusätzlichen synthetischen 1.000 Personen gemessen.
- Sicherheits-Tests: Eingaben werden auf XSS, ungültige IDs, Pfadmanipulation und SQL-Injection geprüft. Ein Export darf keine Zugangsdaten enthalten.
- Datenschutztests: Ohne Benutzeraktion darf keine Stammdatensendung stattfinden. Exportwarnungen und Private-Markierungen werden geprüft.
- Backup-Restore-Test: Ein vollständiger Datenbestand wird exportiert, in einer frischen Installation wiederhergestellt und auf Personen-, Beziehungs- und Ereigniszahl geprüft.
- Fehler- und Wiederherstellungstests: Abbruch des Imports, Speichermangel, beschädigte Sicherung und Neustart während des Schreibens werden simuliert.
- Barrierefreiheit: Automatisierte Prüfungen plus manuelle Tastatur- und Zoomprüfung auf mindestens 200 Prozent.

### 11.1 Mindestdeckung

- Kritische Import-, Export-, Datenbank- und Beziehungsvorgänge: mindestens 90 Prozent Zweigabdeckung
- Gesamtprojekt: mindestens 70 Prozent Anweisungsabdeckung
- Keine bekannt schweren oder kritischen Sicherheitsfehler
- Keine offen schwerwiegenden Fehler in den Muss-Anforderungen

## 12. Betrieb und Deployment

- Ausführungsumgebung: Lokale Standalone-Anwendung für Windows, Linux und macOS, ab Release 2.1 auch Docker-Container für serverähnliche oder lokale Nutzung.
- Installation: Standalone-Pakete werden mit einer dokumentierten, fehlertoleranten Installation bereitgestellt. Docker kann ab Release 2.1 mit einem Konfigurationsbeispiel gestartet werden.
- Konfiguration: Nur erforderliche Einstellungen werden ohne externe Dateien konfigurierbar gemacht. Pfade für Daten und Sicherungen sind dokumentiert und vom Benutzer festlegbar.
- Monitoring: Lokale Logausgabe enthält Start, Import, Export, Fehler und Sicherung. Stammdaten oder Namen dürfen in Standard-Logs nicht ausgegeben werden.
- Backup und Restore: Vollständige Sicherung erfolgt über die Anwendung. Restore prüft Dateiformat, Prüfsumme und Datenintegrität, bevor Daten ersetzt werden.
- Wartungsprozesse: Updates dürfen bestehende Datenbankdaten migrationssicher übernehmen. Vor einer Migration wird eine automatische Sicherung empfohlen oder erstellt.
- Persistenz (Release 2.1): Docker-Daten müssen in einem externen Volume liegen und bleiben bei Container-Neustart und Update erhalten.
- Rückbau: Eine alte Anwendungsversion darf nach Rücksicherung des Datenbestands und dokumentierter Migration wiederhergestellt werden.
- Paketprüfung: Jede veröffentlichte Standalone-Version wird mit einem Signaturnachweis, einer Prüfsumme und einer Referenzinstallation geprüft.
- Dockerstart (Release 2.1): Das Container-Image wird mit einem Beispielkommando bereitgestellt und startet ohne externe Datenbank oder Cloudzugang.
- Neustart: Laufende Schreibvorgänge werden mit Datenbanktransaktionen abgeschlossen oder bei einem Neustart zurückgerollt.
- Wartungsfenster: Bei Standalone-Anwendungen finden Wartungsarbeiten ausschließlich lokal statt. Docker-Anwendungen (Release 2.1) dürfen während eines Updates nicht auf die Datenbank schreiben.

## 13. Projektorganisation

- Auftraggeber: Definiert fachliche Ziele, Prioritäten und den finalen MVP-Umfang.
- Projektleitung: Koordiniert Entscheidungen, Zeitplan, Risiken und Abnahmen.
- Produktmanagement: Pflegt Anforderungen, Prioritäten, Backlog und Benutzerstorys.
- UX- und UI-Verantwortung: Erarbeitet Navigation, Formularlogik, Zustände und Barrierefreiheit.
- Entwicklung: Realisiert Desktopanwendung, Datenbank, Import/Export und Deployment.
- Qualitätssicherung: Erstellt Testkonzepte, führt Abnahmetests aus und dokumentiert Fehler.
- Datenschutz- und Sicherheitsverantwortung: Prüft lokale Datenspeicherung, Exporte, Logging und Paketsecurity.
- Technische Dokumentation: Erstellt Installation, Bedienung, Datenmodell und Wartungsunterlagen.
- Abnahmeperson: Prüft Muss-Anforderungen und unterschreibt den Abnahmebericht.
- Ansprechpartner: Zentrale Kontaktperson für Fragen, Freigaben und Eskalationen.

### 13.1 Rollenmatrix

| Rolle | Verantwortlich | Mitwirkend | Informiert |
|---|---|---|---|
| Auftragsklärung | Auftraggeber | Projektleitung | Alle Beteiligten |
| Pflichtenheft | Projektleitung, Produktmanagement | Fachliche Stakeholder, Entwicklung | Qualitätssicherung |
| Technologieentscheidung | Entwicklung | Projektleitung, Sicherheit | Auftraggeber |
| Datenmodell | Entwicklung | Datenschutz, Qualitätssicherung | Auftraggeber |
| UI-Umsetzung | Entwicklung | UX/UI, Qualitätssicherung | Auftraggeber |
| Import-/Exportimplementierung | Entwicklung | Datenmodell, Qualitätssicherung | Auftraggeber |
| Tests | Qualitätssicherung | Entwicklung | Projektleitung, Auftraggeber |
| Abnahme | Auftraggeber, Abnahmeperson | Projektleitung, Qualitätssicherung | Entwicklung |
| Release und Dokumentation | Entwicklung, Projektleitung | Qualitätssicherung, Dokumentation | Auftraggeber |

### 13.2 Entscheidungsrechte

- Der Auftraggeber entscheidet über Produktumfang und Abweichungen von Muss-Anforderungen.
- Die Projektleitung entscheidet über Zeitplan, Ressourcen und Eskalationsmaßnahmen.
- Die Entwicklung entscheidet innerhalb des freigegebenen Pflichtenhefts über konkrete Framework-, Datenbank- und Bibliotheksdetails.
- Die Qualitätssicherung darf eine Abnahme wegen schwerwiegender Mängel oder fehlender Nachweise zurückhalten.
- Datenschutz- oder Sicherheitsmängel werden durch den Auftraggeber nicht ohne dokumentierte Risikoakzeptanz abgenommen.

## 14. Zeitplan und Meilensteine

| Meilenstein | Zeitraum | Ergebnis |
|---|---|---|
| M1 Auftragsklärung | Woche 1 | Freigegebene Zielgruppe, Scope, Plattformen und Akzeptanzgrenzen |
| M2 Pflichtenheft | Wochen 1 bis 2 | Freigegebene MVP-Anforderungen, Datenmodell und offene Entscheidungen |
| M3 Technischer Prototyp | Wochen 3 bis 4 | GEDCOM-Import, SQLite-Persistenz und Start eines Desktop-Prototyps |
| M4 Datenmodell und Kernservices | Wochen 5 bis 7 | Personen, Namen, Beziehungen, Ereignisse, Validierung und Repositories |
| M5 UI-Implementierung | Wochen 6 bis 9 | Navigation, Personenliste, Stammdaten, Beziehungen und Baumansicht |
| M6 Import und Export | Wochen 8 bis 10 | GEDCOM 7.0/Rundtrip und minimale GEDCOM-5.5.1-Kompatibilität |
| M7 Deployment | Wochen 10 bis 11 | Windows-, Linux- und macOS-Pakete |
| M8 Sicherung und Restore | Woche 12 | Verifiziertes Backup-Restore mit Fehlertests |
| M9 Systemtests | Wochen 13 bis 14 | Funktionale, Performance-, Sicherheits- und Barrierefreiheitstests |
| M10 Abnahmevorbereitung | Woche 15 | Abnahmeprotokoll, Benutzer- und Installationsdokumentation |
| M11 Abnahme und Release | Woche 16 | Freigegebene Release-1-Version |

Die Angaben sind als 16-Wochen-Plan für einen kleinen, eigenverantwortlichen Entwicklungskreis vorgesehen. Bei parallelen Ressourcen können M4 bis M7 teilweise überlappen.

### 14.1 Abhängigkeiten

| Abhängigkeit | Voraussetzung | Wirkung bei Verzögerung |
|---|---|---|
| Technologieauswahl | D1 bis D3 müssen entschieden sein | Keine stabile Implementierungsbasis |
| Datenmodell | GEDCOM-Testanalyse abgeschlossen | Verzögerung von Import, Export und UI |
| Kernservices | Datenmodell freigegeben | Verzögerung von Personen-, Beziehungs- und Baumansicht |
| UI | Kernservices und UX-Fluss freigegeben | Keine vollständige MVP-Anbindung |
| GEDCOM-Import | Testdatei bereit und Parser-Design freigegeben | Kritischer Pfad für Kernabnahme |
| Docker-Deployment (Release 2.1) | Datenpfad und Persistenzmodell festgelegt | Keine portable serverähnliche Abnahme |
| Backup-Restore | Datenbankschema und Migrationen festgelegt | Keine sichere Datenübernahme |
| Abnahme | Alle bestätigten Muss-Anforderungen einschließlich S-001 bis S-003 getestet | Freigabeverfahren bei Abweichungen gemäß EV-06 offen |

### 14.2 Technologieentscheidungen

| Entscheidung | Entscheidung bis | Empfohlene Vorauswahl | Fallback |
|---|---|---|---|
| Desktop-Framework | Ende Woche 3 | Tauri oder Electron | Electron für schnelleren MVP |
| Programmiersprache | Ende Woche 3 | TypeScript, alternativ Rust | TypeScript bei fehlender Rust-Erfahrung |
| UI-Bibliothek | Ende Woche 3 | React mit barrierearmen Komponenten | Eine andere Komponentenbibliothek |
| Datenbank | Ende Woche 2 | SQLite | Embedded-Datenbank mit vergleichbarem Transaktionsmodell |
| GEDCOM-Bibliothek | Ende Woche 4 | Vorhandene, aktiv gepflegte Bibliothek für GEDCOM 7.0 | Kontrollierter eigener Parser |
| Testframework | Ende Woche 4 | Ein gemeinsames Framework für Unit-, Integration- und UI-Tests | Manuelle Testfälle ergänzend |
| Docker-Basis | Vor Beginn von Release 2.1 | Offizielles Minimal- oder Alpine-Image | Stabile Linux-Distribution |
| Paketierung | Ende Woche 10 | Native Builder je Betriebssystem | Portable oder unsignierte Pakete nur mit dokumentierter Ausnahme |

Eine Technologieentscheidung wird erst nach einer kleinen Machbarkeitsprüfung getroffen. Die Entscheidung muss Performance, Paketgröße, Signierbarkeit, GEDCOM-Verarbeitung und langfristige Wartbarkeit berücksichtigen.

## 15. Abnahme

### 15.1 Abnahmekriterien

**Entwurf:** Freigaberegeln und zulässige Ausnahmen sind gemäß EV-06 offen;
einzelne Details der Muss-Kriterien stehen gemäß EV-01 bis EV-03 und EV-05 aus.

- Alle verbindlich bestätigten Muss-Anforderungen sind durch dokumentierte oder automatisierte Testfälle nachzuweisen. Das Verfahren bei Abweichungen ist gemäß EV-06 offen.
- Der bereitgestellte GEDCOM-7.0-Testbestand mit 233 Personen und 79 Familien wird ausschließlich lokal zur Abnahme eingesetzt. Die detaillierten Sollwerte sind gemäß EV-01 und EV-02 festzulegen.
- Personen und Familien werden mit den erwarteten Anzahlen, Hauptnamen, Geschlecht, Geburtsdaten, Sterbedaten und Beziehungen rekonstruiert.
- Fehlerbehandlung und Datenintegrität beim Import richten sich nach EV-03; Backup- oder Exportfehler dürfen den vorhandenen Datenbestand nicht beschädigen.
- Eine vollständige Sicherung lässt sich in einer frischen Installation wiederherstellen.
- Die Anwendung startet unter Windows, Linux und macOS in jeweils einem dokumentierten Referenzsystem.
- Die Performanceziele aus Abschnitt 7 werden unter den dokumentierten Testbedingungen eingehalten.
- Alle Kernaktionen sind mit Tastatur bedienbar und die WCAG-AA-Prüfungen der Kernansichten haben keine unbewerteten schweren Befunde.
- Keine bekannten kritischen oder schweren Sicherheits-, Datenschutz- oder Datenintegritätsmängel sind offen.
- Keine offenen Fehler beeinträchtigen Import, Export, Speicherung oder Beziehungserzeugung.
- Installationsanleitung, Bedienungsanleitung, Datenmodell, Testprotokoll und Abnahmeunterlagen sind freigegeben.

### 15.2 Release-Abnahmetest

Der folgende Abnahmetest ist ein Entwurf; insbesondere detaillierte Sollwerte
sowie Import- und Exportumfang stehen unter dem Vorbehalt von EV-01 bis EV-03
und EV-06.

1. Eine leere Referenzinstallation wird gestartet.
2. Der GEDCOM-Testbestand wird importiert.
3. Die Anzahl importierter Personen und Familien wird geprüft.
4. Stichproben für Namen, Namenstypen, Geschlecht, Ereignisse, Orte, Eltern und Partner werden geprüft.
5. Eine Person wird angelegt, bearbeitet und gelöscht.
6. Eltern-, Kindes- und Partnerbeziehungen werden angelegt und nach einem Neustart geprüft.
7. Eine vollständige Sicherung wird erstellt und in einer zweiten leeren Installation wiederhergestellt.
8. Ein separater GEDCOM-Export wird erneut importiert.
9. Performance, Barrierefreiheit und Fehlerbehandlung werden protokolliert.

Abweichungen werden mit einer Abweichungs-ID, Auswirkung, Verantwortlichem und Abnahmekonsequenz dokumentiert.

### 15.3 Abnahmedokumente

- Abnahmeprotokoll
- Testdokumentation
- Installations- und Bedienungsanleitung

## 16. Offene Punkte

| Punkt | Verantwortlich | Zieltermin | Status |
|---|---|---|---|
| OP-01 Desktop-Framework festlegen: Tauri oder Electron | Entwicklung, Projektleitung | Ende Woche 3 | offen |
| OP-02 GEDCOM 7.0 für Import und Export | Auftraggeber, Entwicklung | Ende Woche 2 | entschieden; primäre Version noch offen |
| OP-03 GEDCOM 5.5.1 für Import und Export | Auftraggeber | Ende Woche 2 | entschieden |
| OP-04 Unterstützte Windows-, Linux- und macOS-Versionen festlegen | Betrieb, Entwicklung | Ende Woche 2 | offen |
| OP-05 Datenordner und Datenschutzstandard festlegen | Auftraggeber, Datenschutz | Ende Woche 2 | offen |
| OP-06 Umgang mit privat markierten Personen in Export und Sicherung festlegen | Auftraggeber, Datenschutz | Ende Woche 4 | offen |
| OP-07 Mehrere Partner- und Ehephasen im Datenmodell | Auftraggeber, Datenmodell | Ende Woche 3 | Grundsatz entschieden; Zuordnung und Kardinalitäten offen |
| OP-08 Adoptiv- und Pflegebeziehungen für Release 1 bestätigen | Auftraggeber | Ende Woche 3 | offen |
| OP-09 Genauigkeitsmodell für unvollständige und ungefähre Daten bestätigen | Auftraggeber, Entwicklung | Ende Woche 4 | offen |
| OP-10 Rollen und Berechtigungen außerhalb eines lokalen Benutzers festlegen | Auftraggeber | Ende Woche 2 | Anmeldung entschieden (EV-05); Rollen am 27.12.2026 entschieden ([Konzept](docs/Konzept-Rollen.md)); Verwalten, Bearbeiten, Ansehen und ein Lesezugang mit gemeinsamem Passwort umgesetzt, Kontenliste offen |
| OP-11 Umfassende Testgeräte und Referenzsysteme benennen | Qualitätssicherung | Ende Woche 5 | offen |
| OP-12 Abnahmeperson und Abnahmekriterien schriftlich bestätigen | Auftraggeber | Ende Woche 2 | offen |
| OP-13 Umgang mit nicht unterstützten GEDCOM-Tags festlegen | Auftraggeber, Entwicklung | Ende Woche 4 | Erhalt entschieden; Exportgrenzen offen |
| OP-14 Benennung und Speicherung des Docker-Volumes festlegen | Betrieb, Entwicklung | Vor Beginn von Release 2.1 | umgesetzt als Volume `ancestry-bonsai-data` unter `/var/lib/ancestry-bonsai`; Bestätigung offen |
| OP-15 Signierung und Vertriebsprozess für Windows und macOS festlegen | Betrieb, Projektleitung | Ende Woche 10 | offen |
| OP-16 Zoll, Lizenzierung und verwendete Drittanbieter prüfen | Projektleitung, Recht | Ende Woche 6 | offen |

### 16.1 Priorisierte offene Punkte

| Prio | Punkte | Grund |
|---|---|---|
| P0 | OP-01, OP-02, OP-12 | Blockieren Technologieauswahl, Testumfang oder Abnahme |
| P1 | OP-04, OP-05, OP-07, OP-09, OP-13 | Blockieren Datenmodell, Plattform oder Import |
| P1 | OP-06, OP-15 | Blockieren Datenschutz oder Distribution |
| P2 | OP-08, OP-10, OP-11, OP-16 | Können parallel geklärt werden, sollten aber vor der Implementierungsfreigabe stehen |
| Release 2.1 | OP-14 | Betrifft nur Docker und blockiert Release 1 und Version 2.0.0 nicht |

### 16.2 Einsatzannahme

Wenn das Projekt von einer Einzelperson umgesetzt wird, übernimmt diese alle technischen Rollen. Auftraggeber- und Abnahmerollen müssen trotzdem personell oder organisatorisch getrennt werden, damit die Entwicklung nicht gleichzeitig fachliche Freigabe und Abnahme erhält.

Das Pflichtenheft bleibt bis nach M2 in Abstimmung. Änderungen von P0- oder P1-Entscheidungen nach M3 gelten als Scope-Änderung und erfordern eine aktualisierte Risiko-, Zeit- und Aufwandsbewertung.

### 16.3 Entscheidungsvorlagen für Freigabeblocker

Die bereits getroffenen Entscheidungen sind dokumentiert; verbleibende Details
sind ausdrücklich als offen gekennzeichnet und vor Freigabe zu klären.

| ID | Entscheidung und verbleibende Fragen | Betroffene Stellen / offene Punkte |
|---|---|---|
| EV-01 | **Teilweise entschieden:** GEDCOM 7.0 und 5.5.1 für Import und Export; nicht unterstützte Inhalte erhalten und nach Möglichkeit wieder exportieren. Sind einzelne Angaben nicht verlustfrei übertragbar, wird ein Verlustbericht angezeigt und der Export nur nach ausdrücklicher Bestätigung fortgesetzt. **Offen:** verlustfrei unterstützte Felder, Grenzen und Verhalten, wenn ein Export insgesamt nicht möglich ist. | M-012 bis M-015, 7, 8.11, 10.6, 11, 15; OP-02, OP-03, OP-13 |
| EV-02 | **Teilweise entschieden:** eigene Familienentität; ein Beziehungseintrag mit mehreren Ereignissen für wiederholte Phasen. **Offen:** Zuordnung und Kardinalitäten von Familie, Personen, Beziehung und Ereignissen. | 8.6 bis 8.10, 9.7, 11, 15; OP-07 |
| EV-03 | **Teilweise entschieden:** Teilimport gültiger Datensätze bei nicht auflösbaren Familienreferenzen nach ausdrücklicher Bestätigung zulässig. Bei möglichen Dubletten entscheidet der Benutzer vor der Übernahme jeweils einzeln. **Offen:** übrige Fehler- und Warnungsklassifikation, weitere Folgereferenzen, Kriterien der Dublettenerkennung und Transaktionsgrenzen. | M-013, M-023, 7, 8.11, 9.9, 10.6, 11, 15 |
| EV-04 | **Entschieden:** Suche/Filter, Ahnen-/Nachkommenansichten und Zoom/Zweige sind Muss; Bilder und Quellen sind Kann. | 2, M-006, M-009, M-010, M-021, S-001 bis S-003, K-003, K-004, 9 |
| EV-05 | **Teilweise entschieden:** Docker-Anwendung (Release 2.1) auch im lokalen Netzwerk erreichbar. **Entschieden am 26.12.2026:** Anmeldung über Pocket ID mit automatisch angelegten Konten; Betrieb über Komodo, SWAG und Rathole; dazu eine getrennte Demo mit dem Stammbaum aus Mittelerde; der Server nimmt am Geräteabgleich teil, mit der Ablage im Container oder in einem gemeinsamen Ordner. **Entschieden am 27.12.2026:** Der Schlüssel des Abgleichs bleibt im Datenordner des Servers (10.8). **Offen:** Rollen und Berechtigungen. | M-020, 7, 10.5, 12; OP-05, OP-10, OP-14 |
| EV-06 | **Teilweise entschieden:** realer Testbestand ausschließlich lokal für Entwicklung und Abnahme. **Offen:** Ausnahmen von Muss-Kriterien, detaillierte Erwartungswerte und spätere Weitergabe nur nach gesonderter Freigabe. | 7.1, 11, 15; OP-11, OP-12 |
| EV-07 | **Entschieden am 23.12.2026:** Docker ist nicht Teil von Release 1, sondern für einen späteren Release vorgesehen. Release 1 umfasst die Standalone-Pakete für Windows, Linux und macOS. **Entschieden am 26.12.2026:** Docker folgt mit Release 2.1; Version 2.0.0 umfasst den Geräteabgleich und das Zusammenführen doppelter Personen (2.3). | 2, M-020, S-008, 5.4, 7, 10.5, 12, 14, 15; EV-05, OP-14 |
