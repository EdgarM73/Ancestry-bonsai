# Konzept: Funktionen für den Alltag

**Status: Entwurf vom 31.12.2026, am selben Tag mit den empfohlenen Entscheidungen und der vorgeschlagenen Reihenfolge freigegeben. Umgesetzt sind A1 bis A3 und A4, Etappe 1, seit 2.9.0 enthalten, und A4, Etappe 2, seit 2.10.0.**

Ziel: Den Stammbaum nicht nur pflegen, sondern auch zeigen, weitergeben und überblicken können. Was Forscher vermissen, steht in [Konzept-Forschung.md](Konzept-Forschung.md).

- [Überblick](#überblick)
- [Entscheidungen](#entscheidungen)
- [A1. Listen und Familienblatt](#a1-listen-und-familienblatt)
- [A2. Lebenslauf und Statistik](#a2-lebenslauf-und-statistik)
- [A3. Fächerdiagramm](#a3-fächerdiagramm)
- [A4. Orte](#a4-orte)
- [A5. Landkarte](#a5-landkarte)
- [Nicht Teil davon](#nicht-teil-davon)

## Überblick

Die Nummern sind die vorgeschlagene Reihenfolge. **Klein** heißt wenige Dateien, **mittel** mehrere Teile der App, **groß** fast alle Teile.

| Nr. | Funktion | Nutzen | Aufwand | Neuer Aufbau der Datenbank |
|---|---|---|---|---|
| A1 | Ahnenliste, Nachkommenliste, Familienblatt | Verwandten etwas in die Hand geben | mittel | nein |
| A2 | Lebenslauf und Statistik | ein Leben und den ganzen Bestand auf einen Blick | klein bis mittel | nein |
| A3 | Fächerdiagramm | viele Ahnen auf einem Blatt | mittel | nein |
| A4 | Orte: Verzeichnis, später eigene Angaben | einheitliche Schreibweisen, Ereignisse je Ort | Etappe 1 mittel, Etappe 2 groß | erst Etappe 2 |
| A5 | Landkarte | Herkunft und Wege der Familie sehen | groß | nutzt A4, Etappe 2 |

**Vorschlag:** A1 bis A3 und die erste Etappe von A4 nacheinander bauen. Sie kommen ohne neue Tabellen aus, und verbundene Geräte dürfen verschieden alt sein. A4, Etappe 2, gehört in das gemeinsame Paket aus [Konzept-Forschung.md](Konzept-Forschung.md#ein-gemeinsamer-umbau).

**Schon geplant:** Porträts im Stammbaum stehen als Nr. 5 in [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md#5-porträts-im-stammbaum). **Schon umgesetzt:** [Verwandtschaft berechnen](Konzept-Verwandtschaft.md).

## Entscheidungen

| Nr. | Frage | Empfehlung | Andere Möglichkeit |
|---|---|---|---|
| A1 | Notizen und Belege mitdrucken? | aus, einzeln zuschaltbar | immer |
| A2 | Wo steht die Statistik? | eigene Seite, erreichbar unter **Personen** | eigener Menüpunkt |
| A3 | Welche Form? | Halbkreis | voller Kreis, umschaltbar |
| A4 | Bleibt der Ort am Ereignis Text? | ja, die Angaben zum Ort kommen getrennt dazu | jedes Ereignis verweist auf einen Ortseintrag |
| A5 | Woher kommt die Karte? | grobe Karte in der App, genaue Karte nur per Verweis | Kartendienst direkt einbinden |

## A1. Listen und Familienblatt

**Umgesetzt am 31.12.2026** nach [Plan-Listen.md](Plan-Listen.md). Dass Drucken und PDF klappen, hat der Auftraggeber am selben Tag allgemein bestätigt. Der Plan ergänzt: Beim Weglassen endet die Linie an der privaten Person.

**Vorher:** Gedruckt wurde nur der Baum. Er zeigt Namen und Lebensdaten, aber weder Orte noch Berufe oder Heiraten, und wird schnell breiter als ein Blatt.

**Drei Formen**

| Form | Inhalt | Ordnung |
|---|---|---|
| **Ahnenliste** | eine Person und ihre Vorfahren | Kekule-Nummern: Person 1, Vater doppelte Nummer, Mutter doppelte Nummer plus 1 |
| **Nachkommenliste** | eine Person, ihre Partner und Nachkommen | Gliederung 1, 1.1, 1.1.1, eingerückt |
| **Familienblatt** | ein Paar oder Elternteil, beider Eltern und die Kinder | ein Blatt je Familie |

**Bedienung**

Auf der Seite einer Person steht bei den Verweisen **Vorfahren auflisten** und **Nachkommen auflisten** neu **Liste drucken**. Es öffnet sich eine Seite mit Vorschau wie beim Baum:

```text
Liste drucken

Form               [Ahnenliste ▾]
Ausgangsperson     Samweis Gamdschie        [Ändern]
Generationen       [5 ▾]
Mitdrucken         [x] Weitere Ereignisse  [ ] Notizen  [ ] Belege
Private Personen   [Weglassen ▾]

  Generation 1 – Eltern
  2  Hamfast Gamdschie
     oo Bell Gamdschie

[Drucken]  [Als PDF speichern]
```

**Regeln für die Umsetzung**

1. **Mehrfache Vorfahren:** Wer auf mehreren Linien vorkommt, steht einmal ausführlich. Unter der anderen Nummer steht „siehe 12“, die weiteren Ahnen dieser Linie entfallen. Dasselbe gilt für Nachkommen.
2. **Kekule-Nummern** setzen einen Vater und eine Mutter voraus. Fehlt das Geschlecht oder sind beide gleich, entscheidet die Reihenfolge der Eintragung, und die Liste nennt keine Rolle.
3. **Adoption und Pflege:** Die Ahnenliste folgt den leiblichen Eltern. Sind nur Adoptiv- oder Pflegeeltern erfasst, folgt sie diesen und schreibt es dazu.
4. **Große Tiefe:** Die Nummern verdoppeln sich mit jeder Generation. In der Mittelerde-Demo reichen Ahnenlinien über 40 Generationen zurück; die Rechnung muss auch jenseits von 53 Generationen exakt bleiben (`BigInt`).
5. **Private Personen** folgen denselben Regeln wie beim Baum (`protectPeople`). Eine ersetzte Person behält ihre Nummer. Notizen und Belege anderer Personen können private Namen im Freitext nennen; darauf weist die Seite hin, sobald eines von beiden angekreuzt ist.
6. **Technik:** Die Listen sind fließender Text und keine Zeichnung wie der Baum. Der Browser bricht die Seiten um, eine Familie soll nicht zerrissen werden. Die Zahl der Blätter steht deshalb nicht vorher fest. Ob Seitenzahlen in allen Browsern erscheinen, ist vor dem Bau zu prüfen.
7. In der Android-App erscheint die Liste zum Lesen. Drucken folgt dort mit [Nr. 7](Konzept-Naechste-Funktionen.md#7-drucken-in-der-android-app).

**Später möglich:** ein Familienbuch, also alle Familienblätter mit Titelseite und Namensverzeichnis. Es setzt auf denselben Bausteinen auf.

**Fertig, wenn** jede Person der drei Beispielstammbäume genau einmal ausführlich erscheint, die Nummern an einem von Hand gerechneten Beispiel stimmen, alle drei Einstellungen für private Personen auch bei der Textsuche im PDF greifen und ein echter Ausdruck lesbar ist.

## A2. Lebenslauf und Statistik

**Umgesetzt am 31.12.2026** nach [Plan-Lebenslauf-Statistik.md](Plan-Lebenslauf-Statistik.md). Abweichung: Todesjahrzehnte und Vornamen öffnen keine Liste, denn dafür hat die Personenliste keinen Filter.

**Heute:** Geburt, Beruf, Heirat und Tod stehen getrennt: teils bei den Angaben, teils bei der Familie. Über den ganzen Bestand sagt die App nur, wie viele Personen er hat und was unstimmig ist.

### Lebenslauf

Auf der Seite einer Person kommt ein Abschnitt **Lebenslauf** dazu, der alles nach der Zeit ordnet:

```text
Lebenslauf
1871        Geburt in Beispielstadt
1895   24   Heirat mit Anna
1897   26   Geburt des Sohnes Karl
1902   31   Beruf: Tischler
1910   39   Tod der Mutter
ohne Datum  Wohnort: Musterdorf
```

- Enthalten sind eigene Ereignisse, Heirat und Scheidung, Geburt und Tod der Kinder, Tod der Eltern und Partner. Angaben zu Angehörigen sind blasser gesetzt.
- Die zweite Spalte ist das ungefähre Alter. Sie bleibt leer, wenn sich keines berechnen lässt.
- Bei weniger als drei datierten Einträgen fehlt der Abschnitt, denn er wiederholt dann nur die Angaben. Damit er bei langen Notizen nicht untergeht, steht er vor ihnen.

### Statistik

Eine eigene Seite, aufgerufen neben **Bestand prüfen**:

| Bereich | Inhalt |
|---|---|
| Bestand | Personen, Partnerschaften, Zahl der Generationen, Quellen, Personen ohne Beleg |
| Zeit | Geburten und Todesfälle je Jahrzehnt |
| Leben | mittleres Alter bei Tod und Heirat, je Jahrhundert |
| Häufig | Nachnamen, Vornamen, Geburtsorte |

- Jede Zahl nennt ihre Grundlage: „mittleres Alter 68 Jahre, aus 41 von 257 Personen“. Unter zehn Personen steht kein Mittelwert.
- Nachnamen, Geburtsorte und Jahrzehnte öffnen die Personenliste mit dem passenden Filter.
- Balken bestehen aus einfachem HTML, ohne neue Bibliothek. Jeder Balken trägt seine Zahl als Text.

**Regeln für die Umsetzung**

1. Beides ist reine Berechnung in `src/shared` und benutzt `yearOf`, `yearsBetween` und `familyOf`.
2. Eine Angabe wie „zwischen 1880 und 1890“ zählt für Jahrzehnte, aber nicht für das Alter.
3. Gleiches Jahr ohne genaueres Datum: Geburt zuerst, Tod und Bestattung zuletzt.
4. Jahreszahlen fremder Kalender verfälschen beides. Vor A2 sollte deshalb der Fehler aus [F1](Konzept-Forschung.md#f1-weitere-kalender) behoben sein.
5. Wer private Personen nicht sieht, bekommt auch keine Zahl, in der sie stecken. Für **Ansehen** ergibt sich das von selbst, denn der Server liefert sie nicht aus.

**Fertig, wenn** die Summen mit einer unabhängigen Zählung der Beispieldateien übereinstimmen und der Lebenslauf auf dem Handy ohne seitliches Schieben lesbar ist.

## A3. Fächerdiagramm

**Umgesetzt am 31.12.2026** nach [Plan-Faecher.md](Plan-Faecher.md). Dass Drucken und PDF klappen, hat der Auftraggeber am selben Tag allgemein bestätigt; ob mit dem Fächer, ist offen. Abweichung: Zoom und Verschieben des Baums liegen jetzt in einem gemeinsamen Baustein, die Zeichnung des Baums selbst ist unverändert.

**Heute:** Die Ansicht **Ahnen** stellt Karten nebeneinander. Mit jeder Generation wird sie bis zu doppelt so breit.

**Bedienung**

- Im Stammbaum gibt es unter **Ansicht** zusätzlich **Fächer**. In der Mitte steht die ausgewählte Person, darüber liegen die Ahnen in Ringen.
- Ein Klick wählt eine Person, ein Doppelklick öffnet sie, wie im Baum. **Zur Mitte machen** setzt den Fächer auf die ausgewählte Person.
- Einstellbar sind 3 bis 7 Ahnengenerationen. Fehlende Ahnen bleiben als leeres Feld stehen, denn gerade die Lücken sind interessant.
- **Drucken** übernimmt den Fächer, immer auf ein Blatt.

**Was auf ein Blatt passt**

Überschlägig für einen Halbkreis mit den heutigen Rändern. Die Bogenlänge ist die Breite eines Felds am äußeren Rand:

| Ahnengenerationen | Felder im äußersten Ring | A4 quer | A3 quer |
|---|---|---|---|
| 4 | 16 | 27 mm | 39 mm |
| 5 | 32 | 14 mm | 20 mm |
| 6 | 64 | 7 mm | 10 mm |
| 7 | 128 | 3 mm | 5 mm |

Name und Lebensdaten brauchen in 8 Punkt zwei Zeilen, also rund 7 mm. A4 reicht damit bis zur sechsten Generation nur knapp, A3 gut. Bei sieben steht nur noch der Name da. Außen läuft die Schrift zum Rand hin statt am Bogen entlang; die äußeren Ringe müssen dafür breiter sein als die inneren.

**Regeln für die Umsetzung**

1. Die Anordnung ist eine eigene Berechnung neben `layoutFamilyTree`, mit eigenen Tests. Die vorhandene Zeichnung bleibt unverändert.
2. Mehrfache Vorfahren erscheinen in jedem ihrer Felder. Wird eines ausgewählt, sind alle hervorgehoben.
3. Vater links, Mutter rechts. Adoption, Pflege und fehlendes Geschlecht folgen denselben Regeln wie in [A1](#a1-listen-und-familienblatt).
4. Farben unterscheiden höchstens die vier Großelternlinien und sind nie die einzige Aussage. In Schwarzweiß bleibt alles lesbar.
5. Die gemerkte Ansicht kennt heute vier Werte. Eine ältere Version ersetzt einen unbekannten Wert durch **Gesamt**, das ist unschädlich.
6. Für Vorleseprogramme und Tastatur ist der Fächer eine geordnete Liste nach Generationen.

**Fertig, wenn** fünf Generationen auf A4 lesbar gedruckt sind, lange Namen nie in ein Nachbarfeld ragen und der Fächer auf dem Handy mit zwei Fingern zoombar ist.

## A4. Orte

**Heute:** Ein Ort ist Text an jedem einzelnen Ereignis. „Ulm“, „Ulm, Württemberg“ und „Ulm a. d. Donau“ sind für die App drei verschiedene Orte. In der Mittelerde-Demo stehen 116 Ortsangaben für 44 verschiedene Texte.

### Etappe 1: Ortsverzeichnis, ohne neue Tabelle

**Umgesetzt am 31.12.2026** nach [Plan-Ortsverzeichnis.md](Plan-Ortsverzeichnis.md). Einträge ausgeblendeter privater Personen ändern sich nicht mit; die Seite nennt ihre Zahl.

- Eine Seite **Orte**, aufgerufen unter **Personen**, listet jeden Text mit der Zahl seiner Ereignisse. Eine Suche und der Hinweis „ähnliche Schreibweise“ helfen beim Aufräumen.
- Ein Ort zeigt alle Ereignisse dort, nach Jahr geordnet, mit Verweis auf die Personen.
- **Schreibweise ändern** ersetzt den Text an allen aufgeführten Ereignissen. Vorher zeigt die App, welche das sind; einzelne lassen sich abwählen.
- Beim Eintragen schlägt das Ortsfeld vorhandene Orte vor.

### Etappe 2: Angaben zum Ort

**Umgesetzt am 31.12.2026,** seit 2.10.0 enthalten, siehe [Plan-Ortsangaben.md](Plan-Ortsangaben.md).

Zu einem Ort lassen sich dann festhalten: übergeordneter Ort (Dorf → Kreis → Land), frühere und fremdsprachige Namen mit Zeitraum, Koordinaten und Notizen.

| Weg | Vorteil | Nachteil |
|---|---|---|
| **A. Text bleibt, Angaben kommen dazu (Empfehlung)** | An den Ereignissen ändert sich nichts. Der Wortlaut der Quelle bleibt erhalten, ein Ort darf mehrere Schreibweisen haben. | Die Verbindung läuft über den Text. Eine neue Schreibweise ist erst einmal ein unbekannter Ort. |
| B. Ereignis verweist auf einen Ort | sauber getrennt | Jedes Ortsfeld, der Import, der Export und der Personenabgleich müssten umgebaut werden. Zwei gleichnamige Dörfer trennt man schon beim Eintragen oder gar nicht. |

Gleichnamige Orte unterscheidet bei Weg A der Text selbst, etwa „Neustadt, Holstein“.

**Regeln für die Umsetzung**

1. **Umbenennen und Geräteabgleich:** Datum und Ort eines Ereignisses gelten im Abgleich als eine Angabe. Ändert jemand anderes gleichzeitig das Datum, entsteht ein Widerspruch. Das ist richtig so, muss aber vor einer Änderung an sehr vielen Ereignissen in der Rückfrage stehen.
2. Das Umbenennen läuft ganz oder gar nicht und ändert nur Einträge, die seit der Vorschau gleich geblieben sind.
3. Auf dem Server brauchen Änderungen **Bearbeiten**. **Ansehen** sieht nur Orte, an denen eine nicht private Person vorkommt; auch die Angaben aus Etappe 2 dürfen keine weiteren verraten.
4. Etappe 2: Legen zwei Geräte denselben Ort an, darf er nicht doppelt entstehen. Die Kennung wird deshalb aus dem Ortstext gebildet.
5. Etappe 2: Koordinaten aus GEDCOM (`MAP`) bewahrt die App heute nur auf. Sie werden übernommen, auch aus früheren Importen. Beim Export stehen sie wieder am Ereignis und dürfen nicht doppelt erscheinen.

**Fertig, wenn** nach dem Vereinheitlichen Personenseite, Filter, Druck und Export denselben Text zeigen, ein zweites Gerät dasselbe Ergebnis hat und die Rolle **Ansehen** keinen Ort sieht, der nur bei privaten Personen steht.

## A5. Landkarte

**Setzt voraus:** Koordinaten aus A4, Etappe 2.

**Wege**

| Weg | Vorteil | Nachteil |
|---|---|---|
| **A. Grobe Weltkarte in der App (Empfehlung)** | offline, auch auf dem Handy; niemand erfährt, welche Orte angesehen werden | zeigt Länder und Lage, aber keine Straßen und Dörfer |
| B. Karten eines Dienstes laden | genaue Karte | Der Dienst sieht Adresse und angesehene Gegend. Die Sicherheitsregeln des Servers erlauben heute nur eigene Bilder und müssten gelockert werden. Offline bleibt die Karte leer; die Karten von OpenStreetMap dürfen für diesen Zweck auch nicht auf Vorrat geladen werden. |
| C. Eigener Kartendienst auf dem Server | genau und vertraulich | viel Speicher und Pflege, hilft Desktop und Handy ohne Server nicht |

Für A eignen sich die Daten von [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/). Sie sind gemeinfrei. In einer fertig aufbereiteten Fassung sind die Ländergrenzen je nach Genauigkeit rund 110 oder 760 KB groß.

**Bedienung**

- Die Karte steht auf der Seite **Orte** und zeigt Punkte, größer bei mehr Ereignissen. Ein Klick nennt den Ort und die Personen.
- Auf der Seite einer Person verbindet eine Linie die Orte ihres Lebenslaufs in zeitlicher Folge.
- **In OpenStreetMap öffnen** zeigt einen Ort genau. Erst dieser Klick überträgt die Koordinaten, und das steht beim Knopf.
- Unter der Karte steht immer, wie viele Orte noch keine Koordinaten haben.

**Koordinaten eintragen:** von Hand oder durch Einfügen eines kopierten Paars wie `48.4011, 9.9876`. Eine Suche nach Ortsnamen würde einen fremden Dienst oder ein großes Ortsverzeichnis brauchen und bleibt vorerst weg.

**Regeln für die Umsetzung**

1. Die Karte zeigt heutige Grenzen. Das steht darunter, denn für ältere Ereignisse sind sie falsch.
2. Ungefähre und unsichere Orte sind als solche erkennbar, nicht nur an der Farbe.
3. Ohne Karte bleibt die Liste vollständig benutzbar, auch mit Tastatur und Vorleseprogramm.

**Fertig, wenn** die Karte ohne Netzverbindung erscheint, im Netzwerkprotokoll beim Ansehen keine fremde Adresse steht und 500 Orte flüssig verschiebbar sind.

## Nicht Teil davon

- Diagramme mit frei gestaltbaren Farben und Vorlagen
- Statistik mit eigenen Auswertungen oder Ausgabe als Tabelle
- historische Karten und Grenzen
- eine öffentliche Website aus dem Stammbaum; dafür gibt es den Lesezugang des Servers
