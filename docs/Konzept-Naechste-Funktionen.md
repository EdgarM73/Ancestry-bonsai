# Konzept: Nächste Funktionen

**Status: Entwurf vom 30.12.2026, am selben Tag mit den empfohlenen Entscheidungen freigegeben. Nr. 1 bis 3 sind umgesetzt und seit 2.6.0 enthalten. Nr. 4 ist gebaut und in `main` ([Plan-Bilder-Hochladen.md](Plan-Bilder-Hochladen.md)), seit 2.13.0 enthalten. Nr. 9 ist mit F4 und F5 aus [Konzept-Forschung.md](Konzept-Forschung.md) seit 2.10.0 enthalten. Für Nr. 5 steht seit 2.10.0 der Teil in der Datenbank; die Oberfläche ist gebaut und in `main` ([Plan-Portraets.md](Plan-Portraets.md)), seit 2.14.0 enthalten. Nr. 6 ist gebaut und in `main` ([Plan-Kontenliste.md](Plan-Kontenliste.md)), noch in keiner Version. Der Rest fehlt. Festlegungen für Nr. 1 bis 3: [Plan-Bilder-Suche-Pruefung.md](Plan-Bilder-Suche-Pruefung.md).**

Weitere, am 31.12.2026 freigegebene Entwürfe: [Konzept-Alltag.md](Konzept-Alltag.md) und [Konzept-Forschung.md](Konzept-Forschung.md).

Ziel: Für jede noch fehlende Funktion festhalten, was sie tun soll, wie sie sich bauen lässt und was vorher zu entscheiden ist.

- [Überblick](#überblick)
- [Entscheidungen](#entscheidungen)
- [1. Bilder in der Sicherung](#1-bilder-in-der-sicherung)
- [2. Suche mit Tippfehlern](#2-suche-mit-tippfehlern)
- [3. Ganzen Bestand prüfen](#3-ganzen-bestand-prüfen)
- [4. Bilder im Browser hochladen](#4-bilder-im-browser-hochladen)
- [5. Porträts im Stammbaum](#5-porträts-im-stammbaum)
- [6. Kontenliste auf dem Server](#6-kontenliste-auf-dem-server)
- [7. Drucken in der Android-App](#7-drucken-in-der-android-app)
- [8. KI darf auf dem Server ändern](#8-ki-darf-auf-dem-server-ändern)
- [9. Archive und Zeugen anzeigen](#9-archive-und-zeugen-anzeigen)
- [10. Personenabgleich mit Teilnehmern](#10-personenabgleich-mit-teilnehmern)
- [11. Signierte Windows-Pakete](#11-signierte-windows-pakete)
- [12. Weitere Sprachen](#12-weitere-sprachen)
- [13. Browser-Variante ohne Server](#13-browser-variante-ohne-server)
- [Offene Prüfungen](#offene-prüfungen)

## Überblick

Die Nummern sind die vorgeschlagene Reihenfolge. Der Aufwand ist aus den betroffenen Programmteilen geschätzt: **klein** heißt wenige Dateien, **mittel** mehrere Teile der App, **groß** fast alle Teile oder eine neue Anbindung.

| Nr. | Funktion | Nutzen | Aufwand | Hängt ab von |
|---|---|---|---|---|
| 1 | Bilder in der Sicherung | schützt vor Verlust | mittel | – |
| 2 | Suche mit Tippfehlern | findet andere Schreibweisen | klein | – |
| 3 | Ganzen Bestand prüfen | findet alte Eingabefehler | mittel | – |
| 4 | Bilder im Browser hochladen | Bilder ohne Handy ergänzen, auch am Desktop sehen | mittel, in zwei Schritten | besser nach 1 |
| 5 | Porträts im Stammbaum | Baum mit Gesichtern | groß | – |
| 6 | Kontenliste | zeigt, wer Zugang hat | klein | – |
| 7 | Drucken in der Android-App | Drucken unterwegs | mittel | Versuch auf dem Handy |
| 8 | KI darf auf dem Server ändern | Eintragen per Claude | groß | Abnahme der ersten Etappe |
| 9 | Archive und Zeugen anzeigen | importierte Angaben sehen | mittel | – |
| 10 | Personenabgleich mit Teilnehmern | gemeinsame Vorfahren finden | klein im Code | Prüfung mit echten Daten |
| 11 | Signierte Windows-Pakete | bekannter Herausgeber, Warnung wird mit der Zeit seltener | mittel | Aufnahme bei einem Anbieter |
| 12 | Weitere Sprachen | Verwandte ohne Deutsch | groß | – |
| 13 | Browser-Variante ohne Server | kaum | groß | – |

**Vorschlag:** 1 bis 3 bilden die nächste Version. Sie ändern den Aufbau der Datenbank nicht. 12 und 13 bleiben weg.

Nur Nr. 5 braucht einen neuen Aufbau der Datenbank. Danach müssen alle verbundenen Geräte und der Server aktualisiert sein, denn ältere Versionen lehnen den Abgleich und neue Sicherungen ab.

## Entscheidungen

Der Auftraggeber hat die Empfehlungen am 30.12.2026 freigegeben.

| Nr. | Frage | Empfehlung | Andere Möglichkeit |
|---|---|---|---|
| 1 | Wo liegen gesicherte Bilder? | Ordner neben der Sicherung | alles in einer Datei |
| 3 | Darf man Hinweise ausblenden? | ja, ohne Abgleich mit anderen Geräten | immer alle zeigen |
| 4 | Wer darf hochladen? | **Verwalten** und **Bearbeiten** | nur **Verwalten** |
| 5 | Welches Bild wird das Porträt? | selbst ausgewählt, mit Ausschnitt | automatisch das erste Bild |
| 6 | Was bewirkt „Überall abmelden“? | Browser und KI trennen, verbundene Geräte auf Nachfrage | alles auf einmal |
| 8 | Vorschläge vor dem direkten Ändern? | ja, wie im freigegebenen Konzept | gleich direktes Ändern |
| 9 | Auch bearbeiten? | nur anzeigen | eigene Datensätze mit Formularen |
| 10 | Wann wird eingeladen? | nach dem Vergleich mit echten Daten | sofort |
| 11 | Signieren? | Aufnahme bei SignPath Foundation prüfen | unsigniert lassen |
| 12 | Weitere Sprachen? | nein, bis jemand eine braucht | Englisch |
| 13 | Browser-Variante fertigstellen? | nein | ausbauen |

## 1. Bilder in der Sicherung

**Heute:** Die `.abk`-Datei enthält nur die Datenbank, also Titel und Pfad der Bilder. Geht der Computer verloren, fehlen Bilder, die nur dort lagen. Auf dem Server fehlen in der täglichen Sicherung auch die Fotos aus der Android-App.

**Wege**

| Weg | Vorteil | Nachteil |
|---|---|---|
| **A. Ordner neben der Sicherung (Empfehlung)** | Jedes Bild liegt nur einmal dort, auch bei vielen Sicherungen. Die Bilder lassen sich ohne die App öffnen. | Zwei Dinge gehören zusammen und müssen gemeinsam kopiert werden. |
| B. Alles in der `.abk`-Datei | eine einzige Datei | Die App baut und liest das Archiv heute ganz im Arbeitsspeicher, für viele Bilder müsste das neu entstehen. Jede Sicherung enthielte alle Bilder erneut. |

**Bedienung**

- Unter **Sicherung** steht **Bilder und Dokumente mitsichern**, vorausgewählt, sobald es Medien gibt.
- Neben der Sicherung entsteht der Ordner `Ancestry Bonsai Bilder`. Weitere Sicherungen am selben Ort ergänzen nur, was neu ist.
- Danach nennt die App die Zahl der gesicherten Dateien und listet die auf, die sie nicht gefunden hat.
- Beim Wiederherstellen sucht die App den Ordner neben der Sicherung. Fehlt er, fragt sie danach; ohne ihn wird nur der Stammbaum wiederhergestellt.
- Bilder, die auf dem Computer fehlen, kommen in den Ordner `Wiederhergestellte Bilder` im Datenordner. Vorhandene Dateien überschreibt die App nie.

**Regeln für die Umsetzung**

1. Welche Dateien dazugehören, bestimmt `mediaCandidates`. Netzwerkpfade und Webadressen bleiben dadurch ungeöffnet und erscheinen als „nicht gesichert“.
2. Die `.abk`-Datei bekommt eine Liste `bilder.json` mit Kennung des Mediums, Dateiname, Größe und Prüfsumme. `formatVersion` bleibt 1, sonst nähme 2.5.0 neue Sicherungen nicht mehr an. Beide Leser holen ihre Einträge nach Namen und übergehen die Liste; das ist mit den unveränderten Programmteilen aus 2.5.0 ausprobiert.
3. Bei gleichem Namen und anderem Inhalt bekommt die zweite Datei einen Zusatz im Namen.
4. Beim Wiederherstellen ändert die App keine Pfade in der Datenbank, denn der Abgleich trüge sie auf andere Geräte. Die Zuordnung liegt als Datei im Ordner mit den wiederhergestellten Bildern und gilt vor der Suche nach Namen.
5. Namen aus der Liste müssen reine Dateinamen sein. Alles mit Pfad oder `..` wird abgelehnt, und die Prüfsumme muss stimmen.
6. Der Medienordner steht in der Datenbank. Nach dem Wiederherstellen zeigt er vielleicht auf den alten Computer; die App sucht deshalb immer zusätzlich im Ordner mit den wiederhergestellten Bildern.
7. Dateien werden einzeln kopiert und nie alle zugleich geladen.
8. Die App löscht im Bilderordner nichts von selbst.

**Server:** Mit `BACKUP_DIR` kopiert die tägliche Sicherung auch die im Stammbaum verwendeten Bilder aus `MEDIA_DIR` und `fotos`, jedes nur einmal. Beim Herunterladen im Browser bleiben die Bilder außen vor, darauf weist die Seite hin. Beim Wiederherstellen holt der Server fehlende Bilder selbst aus `BACKUP_DIR`.

**Grenze:** Die Desktop-App sichert nur, was auf diesem Computer liegt. Bilder, die es nur auf dem Server gibt, nennt sie als „nicht gesichert“, bis Nr. 4 gebaut ist.

**Android:** Keine Änderung. Das Handy hält verkleinerte Bilder, die Originale hat der Server. Noch nicht gesendete Fotos nennt die Seite **Sicherung** ausdrücklich.

**Fertig, wenn** eine Sicherung auf einem zweiten Computer alle Bilder zeigt, auch bei gleichen Namen aus verschiedenen Ordnern, und 2.5.0 sie weiterhin annimmt.

## 2. Suche mit Tippfehlern

**Heute:** Jedes Suchwort muss genau so vorkommen. „Maier“ findet „Meyer“ nicht.

**Bedienung:** Genaue Treffer stehen wie bisher oben. Darunter folgt **Ähnlich geschrieben**, höchstens 20 Personen, die ähnlichsten zuerst. Das gilt für die Personenliste, **Person finden**, die Auswahl von Angehörigen und das Zusammenführen.

**Was als ähnlich gilt**

- **Klang des Nachnamens und Formen des Vornamens:** Die Regeln gibt es schon für den Personenabgleich (`person-match-names.ts`). Ausprobiert: „Maier“ und „Meyer“, „Schmidt“ und „Schmitt“ sowie „Müller“ und „Mueller“ haben denselben Klangwert, „Hans“ und „Johann“ dieselbe Grundform.
- **Vertippte Buchstaben:** ein abweichender Buchstabe bei Wörtern ab vier Buchstaben, zwei ab acht. Zwei vertauschte Buchstaben zählen als einer.
- **Zahlen und Daten** müssen immer genau stimmen.

**Vorsicht:** Der Klang allein ist grob. „Meyer“ und „Mohr“ haben denselben Wert. Deshalb bleiben ähnliche Treffer getrennt, und die Zahl abweichender Buchstaben bestimmt die Reihenfolge.

**Regeln für die Umsetzung**

1. Die Regeln des Personenabgleichs werden nur gelesen. Jede Änderung daran machte hochgeladene Kennzeichen unbrauchbar.
2. `filterPeople` behält sein Verhalten. Die ähnlichen Treffer liefert eine eigene Funktion, denn auch die KI-Suche benutzt `filterPeople`.
3. Klangwerte werden je Bestand einmal berechnet, nicht bei jedem Buchstaben.
4. Eine neue Abhängigkeit ist nicht nötig.

**Fertig, wenn** die Beispiele oben gefunden werden, genaue Treffer immer zuerst stehen und die Suche bei 5.000 Personen beim Tippen nicht stockt.

## 3. Ganzen Bestand prüfen

**Heute:** Hinweise auf unmögliche Daten erscheinen nur beim Eintragen. Importierte und ältere Fehler bleiben unbemerkt.

**Bedienung:** Eine neue Seite **Bestand prüfen** („Angaben prüfen“ heißt schon die Seite für Widersprüche beim Geräteabgleich), erreichbar von der Personenliste. Sie gruppiert die Hinweise nach Art und nennt je Gruppe die Zahl. Jeder Eintrag öffnet die Person. **Ist in Ordnung** blendet einen Hinweis aus; er kommt wieder, sobald sich die Angaben ändern.

| Gruppe | Beispiel |
|---|---|
| Unmögliche Daten (vorhanden) | 31.02.1950; Tod vor der Geburt; Elternteil jünger als 12 Jahre |
| Unwahrscheinliche Daten (neu) | älter als 110 Jahre; Mutter bei der Geburt über 55; Geburt nach dem Tod der Mutter; Heirat vor der Geburt oder nach dem Tod |
| Vielleicht noch lebend und nicht privat (bisher nur als Zahl und Filter beim Lesezugang, neu mit Altersgrenze) | kein Todesdatum, Geburt vor weniger als 110 Jahren |
| Lücken (neu, eingeklappt) | ohne Beziehung; ohne Geburtsjahr |

Die dritte Gruppe hilft vor allem vor einer Freigabe an Verwandte oder eine KI.

**Regeln für die Umsetzung**

1. Die vorhandenen Regeln aus `date-check.ts` gelten unverändert weiter; neue kommen daneben. Offene Angaben wie „vor 1900“ lösen nichts aus.
2. Geprüft wird beim Öffnen der Seite in der Oberfläche. Der Bestand ist dort schon geladen, eine neue Anfrage an den Server entfällt.
3. Ausgeblendete Hinweise speichert jedes Gerät für sich, auf dem Server je Konto, beides ohne neuen Aufbau der Datenbank.
4. Die Seite ändert selbst nichts. Mit der Rolle **Ansehen** gibt es sie nicht.

**Fertig, wenn** jede Regel mit einem Fall knapp darunter und knapp darüber getestet ist und die drei Beispielstammbäume verständliche Hinweise ergeben.

## 4. Bilder im Browser hochladen

**Heute:** Auf dem Server kommen Bilder nur über die Android-App oder von Hand in den Ordner des Betreibers. Der Weg für Fotos aus der App ist fertig: eigener Ordner `fotos`, eigener Name, kein Überschreiben. Die Desktop-App zeigt Bilder vom Server bisher nicht an, auch wenn sie mit ihm verbunden ist.

**Bedienung:** Unter **Medium hinzufügen** steht **Bild auswählen**, auf dem Handy auch mit Kamera. Nach der Auswahl erscheint eine Vorschau. Übertragen wird erst beim **Speichern**.

**Zweiter Schritt, Bilder vom Server in der Desktop-App:** Fehlt ein Bild auf dem Computer, holt die verbundene App es vom Server und behält es, wie die Android-App, aber unverkleinert bis 20 MB. Der Server bietet diesen Weg verbundenen Geräten schon an. Beim Abgleich über einen Cloud-Ordner geht das nicht.

**Regeln für die Umsetzung**

1. Der Browser zeichnet das Bild neu, wie die Android-App mit `cleanPhoto`. Standort und Kameradaten fallen dabei weg, die längste Seite hat höchstens 6000 Bildpunkte.
2. Der Server verlässt sich darauf nicht und lehnt Bilder ab, die noch solche Angaben enthalten.
3. Das Bild kommt in den Ordner `fotos`, nie in `MEDIA_DIR`; der bleibt schreibgeschützt.
4. Nötig ist eine eigene Anfrage mit höchstens 20 MB. Gewöhnliche Anfragen sind auf 10 MB begrenzt; das Bild kommt deshalb wie eine GEDCOM-Datei unverändert als Inhalt der Anfrage, nicht in Text umgewandelt.
5. Demo, Lesezugang und die Rolle **Ansehen** können nicht hochladen.
6. Ist der Datenträger fast voll, lehnt der Server neue Bilder verständlich ab.

**Grenze:** Nur Bilder, keine PDF-Dateien. Sehr feine Scans verlieren etwas Qualität; das Original gehört in den Ordner des Betreibers.

**Fertig, wenn** ein im Browser hochgeladenes Bild auch in der verbundenen Desktop-App und auf dem Handy erscheint und die Datei auf dem Server keinen Standort enthält.

## 5. Porträts im Stammbaum

**Heute:** Karten zeigen Name und Lebensdaten. Welches Bild ein Porträt ist, weiß die App nicht; es könnte auch ein Grabstein oder eine Urkunde sein.

**Wege**

| Weg | Vorteil | Nachteil |
|---|---|---|
| **A. Porträt auswählen und Ausschnitt festlegen (Empfehlung)** | Es erscheint immer das richtige Gesicht, auch aus einem Gruppenfoto. | neuer Aufbau der Datenbank; alle Geräte müssen aktualisiert werden |
| B. Erstes Bild der Person | keine Auswahl, kein neuer Aufbau | oft das falsche Bild; der Baum müsste viele große Dateien laden |

**Bedienung**

- Bei jedem Bild einer Person steht **Als Porträt verwenden**. Danach wählt man einen quadratischen Ausschnitt.
- Die Karte zeigt das Porträt links neben dem Namen und wird dafür breiter. Personen ohne Porträt behalten ihren Platz, damit die Reihen gerade bleiben.
- Über dem Baum schaltet **Porträts** die Bilder ein und aus, ebenso auf der Druckseite.

**Regeln für die Umsetzung**

1. Die App speichert den Ausschnitt als kleines JPEG in der Datenbank, etwa 160 × 160 Bildpunkte und höchstens 15 KB. So steckt das Porträt in jeder Sicherung und ist auf dem Handy offline da. In den Abgleich muss die neue Tabelle eigens aufgenommen werden (`syncTables`). Wie das Bild dabei übertragen wird, ist noch zu klären; getrennt übertragene Inhalte gibt es bisher nur für GEDCOM-Dateien.
2. Bei 1.000 Porträts wächst die Datenbank um höchstens 15 MB.
3. Porträts bekommen eine eigene Tabelle und werden erst für die sichtbaren Karten geladen.
4. Private Personen: Der Server schickt ihr Porträt nie an **Ansehen** oder den Lesezugang. Beim Drucken folgt es der Auswahl für private Personen.
5. Die Kartenbreite ist heute eine feste Zahl, die auch Druck und Seitenaufteilung benutzen. Sie muss überall aus derselben Einstellung kommen.
6. Wird das Medium gelöscht, verschwindet auch das Porträt.

**Fertig, wenn** der Baum mit 500 Personen und Porträts flüssig bleibt, der Druck an den Blattgrenzen passt und eine ältere Version beim Abgleich verständlich zum Aktualisieren auffordert.

## 6. Kontenliste auf dem Server

Etappe 3 aus dem [Konzept Rollen](Konzept-Rollen.md#etappen).

**Heute:** Eingeladene stehen in einer Liste, Konten aus Pocket ID nirgends.

**Bedienung:** Unter **Einstellungen → Konten**, nur für **Verwalten**. Die Liste zeigt Name, Herkunft (Pocket ID oder Einladung), Rolle, letzte Anmeldung sowie die Zahl verbundener Geräte und KI-Verbindungen. **Überall abmelden** beendet alle Anmeldungen im Browser und alle KI-Verbindungen des Kontos.

**Was die Seite ehrlich sagen muss**

- Bei Konten aus Pocket ID ist nur die **zuletzt bekannte** Rolle sichtbar. Sie ändert sich erst mit der nächsten Anmeldung.
- **Abmelden sperrt niemanden aus.** Wer in Pocket ID noch berechtigt ist, kann sich neu anmelden. Gesperrt wird dort.
- Verbundene Geräte haben den ganzen Bestand und bleiben auch nach dem Entzug der Rolle verbunden. Hat das Konto Geräte, fragt **Überall abmelden** deshalb, ob auch sie getrennt werden.

**Regeln für die Umsetzung:** Alle nötigen Angaben stehen schon in `konten.sqlite`. Das eigene Konto bleibt im gerade benutzten Browser angemeldet. Vorhandene Knöpfe für Einladungen ziehen auf diese Seite um, damit es nur eine Liste gibt.

**Fertig, wenn** Tests alle Rollen gegen die neuen Anfragen prüfen und ein abgemeldetes Konto in einem zweiten Browser sofort draußen ist.

## 7. Drucken in der Android-App

Etappe 2 aus dem [Konzept Drucken](Konzept-Drucken.md#je-nach-gerät). Vorschau, Blattaufteilung und Regeln für private Personen sind vorhanden.

**Bedienung:** Wie im Browser, mit dem Knopf **Drucken**. Der Dialog von Android bietet dort auch **Als PDF speichern** an. Ein großes Blatt gibt es weiterhin nur am Computer.

**Weg:** Android druckt den Inhalt einer Webansicht über seinen Druckdienst ([Anleitung von Google](https://developer.android.com/training/printing/html-docs)). Dafür bekommt `BonsaiPlugin` eine kleine Anbindung.

**Zuerst ein Versuch auf dem Handy:** Die Anleitung sagt nicht, ob die Webansicht Papiergröße und Ränder aus der Seite übernimmt. Davon hängt ab, ob zusammengeklebte Blätter passen. Gelingt es nicht, erzeugt die App das PDF selbst; dann ist der Aufwand groß und neu zu entscheiden.

**Fertig, wenn** ein PDF vom Pixel dieselbe Seitenzahl wie die Vorschau hat und ausgedruckte Blätter aneinanderpassen. Dafür ist eine neu signierte App nötig.

## 8. KI darf auf dem Server ändern

Etappen 2 und 3 aus dem [Konzept KI-Zugang auf dem Server](Konzept-KI-Zugang-Server.md#etappen). Der Inhalt ist dort beschrieben und freigegeben:

1. **Zuerst Etappe 1 abnehmen:** Die Verbindung mit Claude läuft nach mehr als fünf Stunden Pause ohne neues Anmelden weiter (geprüft am 30.12.2026).
2. **Vorschlagen:** Die KI legt einen Vorschlag an, ein Mensch prüft und übernimmt ihn im Browser.
3. **Direktes Ändern:** eigene Erlaubnis je Verbindung, ab Werk aus, höchstens 60 Änderungen je Stunde.

**Empfehlung:** Nach Schritt 2 eine Zeit lang benutzen und Schritt 3 erst dann einschalten. Direktes Ändern hat auf dem Server keinen Verlauf, der zeigt, was die KI geändert hat. Weil der Zugang öffentlich erreichbar ist, wiegt ein Irrtum dort schwerer als am eigenen Computer.

## 9. Archive und Zeugen anzeigen

**Heute:** Archive (`REPO`) und Zeugen oder Paten (`ASSO`) aus einer GEDCOM-Datei bleiben erhalten und werden nach Möglichkeit wieder exportiert. Zu sehen sind sie in der App nicht.

**Wege**

| Weg | Vorteil | Nachteil |
|---|---|---|
| **A. Nur anzeigen (Empfehlung)** | Die importierte Datei liegt vollständig in der Datenbank, ihr Aufbau bleibt gleich. | nichts Eigenes eintragen |
| B. Eigene Datensätze | Archive und Paten lassen sich eintragen. | neuer Aufbau, neue Formulare, Import und Export müssen umgebaut werden |

**Bedienung**

- Bei einer Quelle steht das Archiv mit Name, Anschrift und Signatur.
- Bei einer Person steht **Zeugen und Beteiligte** mit Rolle und, soweit bekannt, einem Verweis auf die andere Person.
- Beides trägt den Hinweis „Aus der importierten Datei, hier nicht änderbar“.

**Regeln für die Umsetzung**

1. Gelesen wird beim Öffnen der Seite über die vorhandene Zuordnung zwischen Datei und Person, auch nach dem Zusammenführen.
2. Der Server gibt diese Angaben nicht an **Ansehen** oder den Lesezugang, denn der freie Text kann private Personen nennen.
3. Eine beteiligte Person, die gelöscht wurde, erscheint ohne Verweis.

**Fertig, wenn** GEDCOM 5.5.1 und 7.0 dieselbe Anzeige ergeben und der Export unverändert bleibt.

## 10. Personenabgleich mit Teilnehmern

Die Technik ist fertig und in [Konzept Personenabgleich](Konzept-Personenabgleich.md) beschrieben. Es fehlen Schritte, keine Funktionen:

1. **Mit echten Daten vergleichen:** Das Prüfprogramm vergleicht zwei GEDCOM-Dateien nur auf dem eigenen Computer. Nötig ist die Datei einer verwandten Person mit deren Einverständnis. Ihr Urteil über die Treffer zeigt, ob die Grenzen passen.
2. **Schlüssel sicher ablegen**, getrennt von der Austauschdatenbank.
3. **Zugang von außen** für die beiden Dienste freigeben, nach eigener Zustimmung des Betreibers.
4. **Einladen**, zuerst eine Person, mit dem vorgeschriebenen Hinweis: Der Betreiber könnte häufige Namen und Daten durch Ausprobieren ermitteln.

Für Fremde öffnet der Dienst erst, wenn ein anderer Betreiber den Schlüsseldienst übernimmt.

## 11. Signierte Windows-Pakete

**Heute:** Windows warnt beim ersten Start vor einem unbekannten Herausgeber. Die Android-App ist schon signiert. Für den Mac ist kein Paket geplant.

| Weg | Kosten | Bedingung |
|---|---|---|
| **SignPath Foundation (Empfehlung: Aufnahme prüfen)** | keine | quelloffenes Projekt, veröffentlichte Signierregeln, automatischer Bau aus dem öffentlichen Quelltext, Freigabe jeder Signatur; Herausgeber ist dann SignPath Foundation |
| Artifact Signing von Microsoft | monatlich | nach Angaben von Microsoft für Privatpersonen nur in den USA und Kanada, in der EU nur für Organisationen |
| Zertifikat einer Zertifizierungsstelle | jährlich | Nachweis der Identität |
| Microsoft Store | noch zu klären | anderes Paketformat (MSIX) und Prüfung durch Microsoft; bei Installation aus dem Store erscheint keine Warnung |
| Unsigniert lassen | keine | Warnung bleibt, die Anleitung erklärt sie |

Stand der Angaben: Websuche am 30.12.2026, vor einem Antrag neu prüfen. Quellen: [Bedingungen von SignPath](https://signpath.org/terms), [Signieren laut Microsoft](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options).

Das Projekt steht unter der GPL 3 und liegt auf GitHub, das passt grundsätzlich zu SignPath. Aufnahme und Umfang entscheidet SignPath. Die Pakete entstehen heute auf dem eigenen Computer und müssten künftig automatisch bei GitHub gebaut werden. **Die Warnung verschwindet nicht sofort.** Laut Microsoft erscheint sie bei neuen Dateien weiter, bis der Herausgeber über mehrere Versionen Vertrauen gesammelt hat.

**Konto, Antrag und Identitätsnachweis übernimmt der Betreiber selbst.**

## 12. Weitere Sprachen

**Heute:** Alle Texte stehen auf Deutsch direkt im Programm: in rund 7.400 Zeilen Oberfläche und zusätzlich in den Meldungen der übrigen Teile. Auch Datumsangaben wie „um 1900“ werden auf Deutsch gelesen und gespeichert.

**Empfehlung: weglassen**, bis jemand eine Sprache wirklich braucht. Jede spätere Änderung bräuchte jeden Text doppelt, dazu Anleitungen in beiden Sprachen.

**Falls doch:** zuerst nur Englisch und nur Oberfläche samt Meldungen, Anleitungen bleiben deutsch. Zuerst wandern alle Texte an eine gemeinsame Stelle, erst danach wird übersetzt. Gespeicherte Angaben bleiben unverändert.

## 13. Browser-Variante ohne Server

**Heute:** Eine vorbereitete Fassung läuft allein im Browser. Ihre Daten liegen nur dort und gehen mit den Websitedaten verloren. Geräteabgleich und Bilder fehlen.

**Empfehlung: nicht ausbauen.** Unterwegs hilft die Android-App, im Browser der eigene Server, zum Ausprobieren die Demo. Der gemeinsame Programmteil bleibt, denn die Android-App baut darauf auf. README und Anleitung nennen die Variante dann nicht mehr als geplant.

**Falls doch:** Nötig wären Bilder im Speicher des Browsers, ein Abgleich mit dem Server und eine deutliche Erinnerung an Sicherungen.

## Offene Prüfungen

Diese Funktionen sind gebaut und brauchen nur noch eine Prüfung. Die vollständige Liste steht in der [Testdokumentation](Testdokumentation.md#offene-prüfungen).

- Drucken unter Firefox, Safari und macOS, unter Linux der Druckdialog
- Rolle **Ansehen** mit einer echten Anmeldung über Pocket ID
- Personenabgleich mit echten Daten (siehe Nr. 10)
