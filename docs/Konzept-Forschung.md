# Konzept: Funktionen für die Forschung

**Status: Entwurf vom 31.12.2026, am selben Tag mit den empfohlenen Entscheidungen und der vorgeschlagenen Reihenfolge freigegeben. Umgesetzt sind F1, Etappe 1, und F2, seit 2.9.0 enthalten, sowie F4 und F5, seit 2.10.0. F3 ist seit 2.11.0 enthalten. F6 ist gebaut, noch in keiner Version.**

Ziel: Festhalten, was noch zu klären ist, woher eine Angabe stammt und wer bei einem Ereignis dabei war. Was im Alltag fehlt, steht in [Konzept-Alltag.md](Konzept-Alltag.md).

- [Überblick](#überblick)
- [Entscheidungen](#entscheidungen)
- [Ein gemeinsamer Umbau](#ein-gemeinsamer-umbau)
- [F1. Weitere Kalender](#f1-weitere-kalender)
- [F2. Bessere Filter](#f2-bessere-filter)
- [F3. Aufgaben](#f3-aufgaben)
- [F4. Paten, Zeugen und andere Beteiligte](#f4-paten-zeugen-und-andere-beteiligte)
- [F5. Archive und Signaturen](#f5-archive-und-signaturen)
- [F6. Medien an Belegen und Ereignissen](#f6-medien-an-belegen-und-ereignissen)
- [F7. Namensteile](#f7-namensteile)
- [Nicht Teil davon](#nicht-teil-davon)

## Überblick

Die Nummern sind die vorgeschlagene Reihenfolge, der Aufwand ist eingeteilt wie in [Konzept-Alltag.md](Konzept-Alltag.md#überblick).

| Nr. | Funktion | Nutzen | Aufwand | Neuer Aufbau der Datenbank |
|---|---|---|---|---|
| F1 | Weitere Kalender | alte Datumsangaben richtig einordnen; behebt einen Fehler | klein, dann mittel | nein |
| F2 | Bessere Filter | Lücken gezielt finden | mittel | nein |
| F3 | Aufgaben | offene Fragen nicht vergessen | mittel | ja |
| F4 | Paten und Zeugen | Beziehungen außerhalb der Familie | groß | ja |
| F5 | Archive und Signaturen | eine Quelle wiederfinden | mittel | ja |
| F6 | Medien an Belegen und Ereignissen | die Urkunde steht bei dem, was sie belegt | mittel bis groß | ja |
| F7 | Namensteile | Titel und „von“ getrennt | mittel | ja |

**Vorschlag:** F1 und F2 sofort, sie sind unabhängig. F3 bis F6 gemeinsam mit den Ortsangaben und Porträts in einer Version. F7 nur, wenn der eigene Bestand es braucht.

## Entscheidungen

| Nr. | Frage | Empfehlung | Andere Möglichkeit |
|---|---|---|---|
| – | Umbauten der Datenbank bündeln? | ja, eine Version für alle | jede Funktion einzeln ausliefern |
| F1 | Welche Kalender zuerst? | julianisch, jüdisch, französische Republik | auch islamisch und osmanisch (Rumi) |
| F2 | Bedingungen auch mit „oder“ verknüpfen? | nein, alle gewählten gelten zugleich | frei kombinierbar wie in Gramps |
| F3 | Zusätzlich farbige Markierungen? | nein, eine Aufgabe sagt mehr | frei benennbare Markierungen |
| F4, F5 | Gilt „nur anzeigen“ aus Nr. 9 weiter? | nein, gleich mit Eintragen bauen | zuerst nur anzeigen, wie freigegeben |
| F6 | Bildausschnitte? | ja, ein Rechteck je Person | nur ganze Bilder |
| F7 | Bauen? | erst bei Bedarf | gleich mit im Paket |

**Zu F4 und F5:** Am 30.12.2026 wurde unter [Nr. 9](Konzept-Naechste-Funktionen.md#9-archive-und-zeugen-anzeigen) freigegeben, Archive und Zeugen nur anzuzeigen, weil Eintragen einen Umbau braucht. Kommt der Umbau ohnehin, wäre die reine Anzeige doppelte Arbeit. Bleibt es bei „keine neuen Tabellen“, gilt Nr. 9 unverändert.

## Ein gemeinsamer Umbau

Eine neue Tabelle ist schnell angelegt. Teuer ist, was daran hängt:

- **Alle Geräte müssen mit:** Eine ältere Version übernimmt nichts von einer mit neuerem Aufbau und bittet um Aktualisierung. Das trifft Desktop, Handy und Server jedes Mal gemeinsam.
- **Jede neue Angabe** muss in den Geräteabgleich (`syncTables`) samt Widersprüchen, in Papierkorb, Zusammenführen und Trennen von Personen, GEDCOM-Import und -Export sowie in die Ansicht der Rolle **Ansehen** (`public-view.ts`).
- **Nichts doppelt ausgeben:** Vieles davon bewahrt die App aus importierten Dateien schon unsichtbar auf und gibt es beim Export weiter. Wird es ein eigener Eintrag, muss das Aufbewahren dafür enden.
- **Frühere Importe** liegen vollständig in der Datenbank. Die Migration kann ihre Angaben nachtragen, wie bisher schon bei Medien und Quellen. Der Abgleich darf das nicht für eine Bearbeitung halten; das [Konzept](Konzept-Geraeteabgleich.md) verlangt dafür, eigene Änderungen vorher festzuhalten.

Deshalb gehören in **eine** Version mit neuem Aufbau: F3, F4, F5, F6, [Ortsangaben](Konzept-Alltag.md#etappe-2-angaben-zum-ort) und [Porträts](Konzept-Naechste-Funktionen.md#5-porträts-im-stammbaum). Zuerst entstehen alle Tabellen, danach die Oberflächen. Was nicht fertig wird, darf als leere Tabelle ausgeliefert werden.

Die Umsetzung beschreibt [Plan-Datenbankversion.md](Plan-Datenbankversion.md), am 31.12.2026 freigegeben. Das Fundament und die Etappen 3 (Beteiligte), 4 (Archive) und 6 (Ortsangaben) sind seit 2.10.0 enthalten. Die Tabellen für die Etappen 2, 5 und 7 gibt es schon, ihre Oberflächen fehlen noch.

## F1. Weitere Kalender

**Heute:** Ein Datum ist freier Text und wird nie umgedeutet. Das bleibt so. Einen julianischen Kalender versteht der Export, andere nicht. Ausprobiert mit dem Stand vor Etappe 1:

| Eingetragen oder importiert | Was die App als Jahr liest | Export |
|---|---|---|
| `HEBREW 5 TSH 5600` (1839) | **5600** | nur als Freitext |
| `@#DFRENCH R@ 13 VEND 4` (1795) | keines | nur als Freitext |
| `1322 (Rumi)` (1906) | **1322** | nur als Freitext |
| `5 MAR 1700/01` | 1700 | nur als Freitext |

Die fett gedruckten Jahre sind falsch. Sie wirken auf Sortierung, Filter und Prüfung; als Alter im Jahr 1950 ergäbe die erste Zeile minus 3650 Jahre.

**Etappe 1, Fehler beheben (umgesetzt am 31.12.2026):** Nennt eine Angabe den jüdischen, islamischen oder osmanischen Kalender, liest die App dessen Jahr nicht mehr als unseres. Steht unser Jahr daneben, zählt dieses: „1906 (Rumi 1322)“ ist 1906. Personen ohne lesbares Jahr stehen beim Sortieren am Ende. Jüdische und französische Angaben aus GEDCOM gibt der Export in der Schreibweise der gewählten Version aus. Beide Versionen kennen diese Kalender.

**Etappe 2, umrechnen (mittel)**

- Unter dem Datumsfeld steht die Umrechnung: „13. Vendémiaire IV = 5. Oktober 1795“. Gespeichert wird weiter nur der eingegebene Text.
- Sortierung, Alter und Filter benutzen das umgerechnete Jahr.
- Verstanden werden deutsche und französische Monatsnamen und die Kürzel aus GEDCOM.

**Regeln für die Umsetzung**

1. Ohne Kalenderangabe deutet die App nichts um. „5600“ allein bleibt eine Zahl.
2. Der jüdische Tag beginnt am Vorabend, und ein jüdisches Jahr verteilt sich auf zwei bürgerliche. Ist nur das Jahr bekannt, steht „1839/40“.
3. Ein Doppeljahr wie „1700/01“ meint das zweite Jahr nach heutiger Zählung.
4. Julianisch heißt: umrechnen zum Vergleichen, aber wie eingegeben anzeigen.
5. **Osmanische Angaben (Rumi):** Das Jahr begann im März, und 1917 wurden die Tage an den gregorianischen Kalender angeglichen. GEDCOM kennt diesen Kalender nicht. Umrechnung und Export brauchen deshalb eigene Regeln und eine Prüfung an echten Urkunden.

**Fertig, wenn** jede Umrechnung an mindestens zehn unabhängig nachgeschlagenen Tagen stimmt, darunter Schalttage und Jahreswechsel, und Import und Export denselben Text ergeben.

## F2. Bessere Filter

**Umgesetzt am 31.12.2026** nach [Plan-Filter.md](Plan-Filter.md). Regel 2 gehört noch in die nächsten Versionshinweise.

**Heute:** Die Personenliste filtert nach Nachname, Geschlecht, Geburtsjahr, Geburtsort, lebend oder verstorben, privat, Beziehungen und Familienzweig. Alles Gewählte gilt zugleich. Nach Sterbeort, Beruf oder fehlenden Belegen lässt sich nicht suchen, und ein Filter lässt sich nicht aufheben.

**Neue Bedingungen**

| Bedingung | Beispiel |
|---|---|
| Ort eines beliebigen Ereignisses | alle, die je in Ulm waren |
| Lebte im Zeitraum | alle, die 1890 gelebt haben können |
| Ereignis vorhanden, fehlend oder mit Text | Beruf enthält „Schmied“ |
| Angabe fehlt | ohne Geburtsdatum, ohne Eltern, ohne Sterbedatum |
| Belege | ohne jeden Beleg, Geburt nicht belegt, nur unzuverlässig belegt |
| Medien | ohne Bild |

**Filter merken:** **Filter speichern** fragt nach einem Namen. Gespeicherte Filter stehen als Auswahl über der Liste, lassen sich umbenennen und löschen.

**Regeln für die Umsetzung**

1. Gespeicherte Filter liegen in den Einstellungen, auf dem Server also je Konto. Sie werden nicht zwischen Geräten abgeglichen, wie die übrigen Einstellungen.
2. Eine ältere Version, die denselben Datenordner öffnet und Einstellungen speichert, verwirft ihr unbekannte Werte. Die gespeicherten Filter wären dann weg; das gehört in die Versionshinweise.
3. Verweist ein Filter auf eine gelöschte Person, sagt er das, statt eine leere Liste zu zeigen.
4. „Lebte im Zeitraum“ schließt Personen mit fehlenden Daten nicht aus, sondern führt sie getrennt als „vielleicht“. Als Höchstalter gilt der Wert aus **Bestand prüfen** (`longestLife`).

**Fertig, wenn** jede Bedingung einzeln und in zwei Verbindungen getestet ist und 5.000 Personen ohne spürbare Verzögerung gefiltert werden.

## F3. Aufgaben

**Heute:** „Noch klären, welches Geburtsjahr stimmt“ steht irgendwo in den Notizen und ist dort nicht wiederzufinden.

**Bedienung**

- Auf der Seite einer Person oder Partnerschaft steht **Aufgabe hinzufügen**: ein Satz, auf Wunsch eine längere Beschreibung.
- Offene Aufgaben erscheinen oben auf der Seite, erledigte zugeklappt.
- Die Seite **Aufgaben** sammelt alle, auch solche ohne Person, etwa „Kirchenbuch Musterdorf bestellen“.
- Unter **Bestand prüfen** macht **Als Aufgabe merken** aus einem Hinweis eine Aufgabe.

**Regeln für die Umsetzung**

1. Eine Tabelle `tasks` mit Text, Beschreibung, Erledigt-Datum und höchstens einer Person oder Partnerschaft. Keine Fristen, Prioritäten oder Zuständigen.
2. **Ansehen**, Lesezugang, Druck und Lese-API erhalten Aufgaben nie.
3. Der GEDCOM-Export lässt sie weg und nennt ihre Zahl im Bericht. Ein eigenes Kennzeichen würden andere Programme kaum verstehen.
4. Beim Zusammenführen zweier Personen wandern Aufgaben mit, beim Trennen zurück.
5. Haken zwei Geräte dieselbe Aufgabe ab, ist das kein Widerspruch, den jemand entscheiden müsste.

**Fertig, wenn** Aufgaben Abgleich, Zusammenführen, Papierkorb und Sicherung überstehen und in keiner Ausgabe für Besucher vorkommen.

## F4. Paten, Zeugen und andere Beteiligte

**Umgesetzt am 31.12.2026,** seit 2.10.0 enthalten, siehe [Plan-Beteiligte.md](Plan-Beteiligte.md).

**Heute:** Aus GEDCOM bleiben Paten und Zeugen unsichtbar erhalten. Eintragen lassen sie sich nur als Text in den Notizen. Dabei verraten gerade sie oft Verwandtschaft und Nachbarschaft.

**Bedienung**

- Bei jedem Ereignis, auch bei Geburt, Tod und Heirat, steht **Beteiligte hinzufügen**: eine Person aus dem Stammbaum oder nur ein Name, dazu die Rolle.
- Rollen: Pate oder Patin, Trauzeuge oder Trauzeugin, Zeuge, Geistlicher, Anzeigender, Nachbar oder eigener Text.
- Bei der beteiligten Person steht der Rückverweis: „1901 Pate bei der Taufe von Karl Beispiel“.

**Aufbau:** Eine Tabelle `participants` verweist auf Person oder Partnerschaft und benennt das Ereignis so, wie es Belege heute schon tun (`fact` und `detail_id`). Geburt, Tod, Heirat und Scheidung stehen nämlich nicht in `events`, und ein Verweis nur dorthin würde sie ausschließen.

| Weg | Vorteil | Nachteil |
|---|---|---|
| **A. Beteiligte an einem Ereignis (Empfehlung)** | passt zum heutigen Aufbau und zu GEDCOM | Eine Volkszählung mit fünf Bewohnern gehört einer Person, die anderen sind Beteiligte. |
| B. Eigenständige gemeinsame Ereignisse wie in Gramps | alle gleichberechtigt | Umbau aller Ereignisse, Formulare und des Abgleichs |

**Import und Export**

| | GEDCOM 7.0 | GEDCOM 5.5.1 |
|---|---|---|
| Ort in der Datei | am Ereignis | nur an der Person |
| Rolle | feste Liste, dazu Wortlaut | freier Text, etwa „Pate bei der Taufe“ |
| Beteiligter ohne eigenen Eintrag | erlaubt, als Wortlaut | nur als Notiz |

Was sich in 5.5.1 nicht ausdrücken lässt, wird Notiz und steht im Exportbericht.

**Regeln für die Umsetzung**

1. **Private Personen:** Ist ein Beteiligter privat, sieht **Ansehen** ihn nicht, auch nicht seine Zahl. Ein nur als Text eingetragener Name lässt sich nicht als privat erkennen; Besucher sehen Beteiligte ohne Eintrag deshalb nie.
2. Beim Weitergeben und Drucken gilt die gewählte Behandlung privater Personen auch für Beteiligte.
3. Wird das Ereignis gelöscht, verschwinden seine Beteiligten mit, und beides ist gemeinsam wiederherstellbar.
4. Die Verwandtschaftsberechnung berücksichtigt Paten nicht.

**Fertig, wenn** eine Taufe mit zwei Paten in 7.0 unverändert hin- und zurückkommt, in 5.5.1 ohne Verlust der Namen, und frühere Importe ihre Zeugen nach der Aktualisierung zeigen.

## F5. Archive und Signaturen

**Umgesetzt am 31.12.2026,** seit 2.10.0 enthalten, siehe [Plan-Archive.md](Plan-Archive.md).

**Heute:** Eine Quelle hat Titel, Verfasser, Veröffentlichung, Kurztitel, Text und Notizen. Wo das Original liegt, steht höchstens in den Notizen; importierte Archive sind unsichtbar.

**Bedienung**

- Im Formular einer Quelle kommen **Archiv** und **Signatur** dazu. Das Archiv wählt man aus den vorhandenen oder legt es an.
- Ein Archiv hat Name, Anschrift, Webadresse und Notizen. Seine Seite listet alle Quellen, das hilft vor einem Besuch.
- Webadressen sind anklickbar, wenn sie mit `https://` oder `http://` beginnen.

**Regeln für die Umsetzung**

1. Eine Tabelle `repositories`; die Quelle bekommt Verweis und Signatur als gemeinsame Angabe im Abgleich.
2. GEDCOM erlaubt mehrere Archive je Quelle. Die App führt eines. Weitere aus einer Datei bleiben wie bisher aufbewahrt und werden wieder ausgegeben.
3. **Ansehen** sieht ein Archiv nur über eine sichtbare Quelle. Notizen zum Archiv sieht diese Rolle nicht.
4. Dasselbe Archiv aus zwei Dateien erkennt die App am Namen, wie heute Quellen am Titel.

**Fertig, wenn** Archiv und Signatur in beiden GEDCOM-Versionen hin- und zurückkommen, ohne doppelt zu erscheinen.

## F6. Medien an Belegen und Ereignissen

**Heute:** Ein Medium gehört zu Personen oder Partnerschaften. Das Foto einer Taufurkunde steht damit neben dem Urlaubsbild, und welche Angabe es belegt, bleibt offen.

**Bedienung**

- Bei einem Beleg, einer Quelle und einem Ereignis steht **Medium hinzufügen**, mit derselben Auswahl wie bei der Person.
- Ein kleines Bild neben dem Beleg öffnet die Urkunde groß.
- **Person markieren** zieht auf einem Gruppenfoto ein Rechteck auf. Beim Ansehen erscheint dort der Name. Das Rechteck dient auch als Vorschlag für das [Porträt](Konzept-Naechste-Funktionen.md#5-porträts-im-stammbaum).

**Regeln für die Umsetzung**

1. `media_links` erlaubt heute nur genau eine Person oder Partnerschaft. Diese Bedingung gehört zur Tabelle, die Migration muss sie deshalb neu anlegen.
2. Ausschnitte werden als Anteil der Bildbreite und -höhe gespeichert, damit sie auch bei verkleinerten Fassungen auf dem Handy passen. GEDCOM 7.0 kennt Ausschnitte in Bildpunkten, 5.5.1 nicht.
3. **Private Personen:** Ein Bild fehlt für **Ansehen** schon heute, sobald eine private Person darauf vermerkt ist. Das muss auch gelten, wenn die Verbindung nur über Beleg, Quelle oder Ereignis läuft.
4. Eine Urkunde an einer Quelle kann weitere Personen nennen, die niemand vermerkt hat. Bilder an Quellen sieht **Ansehen** deshalb nur, wenn sie zugleich einer sichtbaren Person zugeordnet sind.
5. Abgleich, Bildersicherung und die Bilder für unterwegs müssen die neuen Verbindungen mitzählen, sonst fehlen Dateien.

**Fertig, wenn** eine Urkunde an einem Beleg auf allen Geräten, in der Sicherung und nach dem Export vorhanden ist und die Prüfungen zu privaten Personen auch für die neuen Wege bestehen.

## F7. Namensteile

**Heute:** Es gibt Vor- und Nachname, Ruf- und Spitzname und weitere Namen. „Dr.“, „von“ und „jun.“ stehen in einem dieser Felder. Getrennt gelieferte Zusätze aus GEDCOM bleiben unsichtbar erhalten.

**Bedienung:** Unter **Weitere Angaben** kommen **Titel**, **Namensvorsatz** und **Namenszusatz** dazu. Angezeigt wird „Dr. Otto von Beispiel jun.“, sortiert unter B.

**Regeln für die Umsetzung**

1. Die App trennt vorhandene Namen nicht selbst. „Van“ kann Vorsatz oder Vorname sein. Sie darf eine Liste mit Vorschlägen zeigen.
2. Suche, Doppelten-Erkennung und Personenabgleich benutzen weiter den vollständigen Nachnamen mit Vorsatz. Sonst gälte dieselbe Person nach dem Trennen als eine andere.
3. Jeder weitere Name bekommt dieselben Felder.
4. **Mehrere Nachnamen** bleiben ein Feld. Vatersnamen und Herkunftsnamen lassen sich als weiterer Name mit eigener Art eintragen.

**Empfehlung: zurückstellen**, bis ein Bestand viele solcher Namen enthält. Der Gewinn beschränkt sich auf Sortierung und Export, betroffen ist aber jede Stelle, die einen Namen zeigt.

## Nicht Teil davon

- Beweisführung mit Hypothesen und widersprüchlichen Fassungen derselben Angabe
- Abfragen in einer eigenen Filtersprache
- Texterkennung in Urkunden
- Anbindung an Archivportale und Forschungsdatenbanken
- DNA-Ergebnisse
