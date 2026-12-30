# Konzept: Personenabgleich zwischen fremden Stammbäumen

**Status 28.12.2026: Algorithmus, Schlüsseldienst, Austauschserver sowie die Bedienung in der Desktop-App sind umgesetzt und mit erfundenen Daten geprüft. Die Dienste laufen im Probebetrieb im Heimnetz, noch ohne Teilnehmer. Betrieb: [Personenabgleich betreiben](Personenabgleich-Betrieb.md).**

Ziel: Zwei Benutzer erfahren, dass in ihren Stammbäumen wahrscheinlich dieselbe Person steht, ohne dass der Server die Daten lesen kann ([Requirement.md](../Requirement.md), Ausgangsidee und K-005).

- [Kurzfassung](#kurzfassung)
- [Warum ein gewöhnlicher Hash nicht reicht](#warum-ein-gewöhnlicher-hash-nicht-reicht)
- [Ablauf](#ablauf)
- [Merkmale](#merkmale)
- [Bewertung](#bewertung)
- [Wer erfährt was](#wer-erfährt-was)
- [Messwerte](#messwerte)
- [Prüfung an echten Daten](#prüfung-an-echten-daten)
- [Entscheidungen](#entscheidungen)
- [Grenzen](#grenzen)

## Kurzfassung

Die App bildet aus jeder verstorbenen Person mehrere Merkmale, zum Beispiel „Nachname nach Klang + Vorname + Geburtsjahr + Geburtsort“. Ein Schlüsseldienst macht daraus Kennzeichen, ohne die Merkmale zu sehen. Der Austauschserver erhält nur Kennzeichen und nennt beiden Seiten Personen, die welche davon teilen. Was übereinstimmt und wie sicher das ist, berechnen die beiden Geräte selbst.

## Warum ein gewöhnlicher Hash nicht reicht

Ein Hash lässt sich nicht umkehren, aber durchprobieren. Es gibt nur einige Tausend häufige Nachnamen, einige Hundert Vornamen und etwa 100.000 Tage in 300 Jahren. Wer die Hashes hat, berechnet alle Kombinationen selbst und liest die Personen ab. Ein öffentliches Salt ändert daran nichts, ein absichtlich langsamer Hash macht es nur teurer.

Deshalb fließt ein geheimer Schlüssel ein, den weder die Benutzer noch der Austauschserver kennen. Verwendet wird eine blinde Schlüsselfunktion (VOPRF nach RFC 9497) aus der Bibliothek `@noble/curves`:

- Das Gerät verblindet jedes Merkmal mit einer Zufallszahl. Der Schlüsseldienst sieht weder Merkmal noch Kennzeichen.
- Er rechnet seinen Schlüssel ein und beweist, dass es für alle derselbe ist.
- Das Gerät entfernt die Verblindung und erhält das Kennzeichen.

Jeder Rateversuch braucht damit eine Anfrage beim Schlüsseldienst, und der begrenzt ihre Zahl je Konto.

## Ablauf

```mermaid
sequenceDiagram
  participant A as App von A
  participant S as Schlüsseldienst
  participant X as Austauschserver
  participant B as App von B
  A->>S: verblindete Merkmale
  S->>A: Antwort mit Beweis
  A->>X: Kennzeichen
  B->>X: Kennzeichen (ebenso erzeugt)
  Note over X: zählt gleiche Kennzeichen
  X->>A: Hinweis und gleiche Kennzeichen
  X->>B: Hinweis und gleiche Kennzeichen
  Note over A,B: Beide bewerten selbst und kommen zum selben Ergebnis
  A->>X: Kontakt erlauben
  B->>X: Kontakt erlauben
  X->>A: Kontakt von B
  X->>B: Kontakt von A
```

| Schritt | Code |
|---|---|
| Schreibweisen vereinheitlichen | [person-match-names.ts](../src/shared/person-match-names.ts) |
| Merkmale bilden, Treffer bewerten | [person-match.ts](../src/shared/person-match.ts) |
| Blinde Schlüsselfunktion, beide Seiten | [person-match-key.ts](../src/shared/person-match-key.ts) |
| Vergleich auf dem Austauschserver | [person-match-index.ts](../src/shared/person-match-index.ts) |
| Übertragung, Seite des Geräts | [person-match-remote.ts](../src/shared/person-match-remote.ts) |
| Schlüsseldienst und Austauschserver | [src/match-server](../src/match-server) |
| Prüfung mit zwei GEDCOM-Dateien | [personen-vergleichen.mjs](../scripts/personen-vergleichen.mjs), [person-match-check.ts](../src/shared/person-match-check.ts) |

## Merkmale

**Wer teilnimmt:** nur Personen mit Sterbeangabe oder einem Geburtsjahr vor mindestens 110 Jahren. Private Personen nie. Das gilt auch für Eltern und Partner, die in ein Merkmal einfließen; ohne eigene Angaben zählen sie nur, wenn das Kind vor mindestens 110 oder der Partner vor mindestens 150 Jahren geboren ist.

**Vereinheitlichung:** „Müller“, „Mueller“ und „Muller“ ergeben dasselbe. Nachnamen zählen nach Klang (Kölner Phonetik), damit Meyer zu Maier passt. Bei Vornamen gelten übliche Formen wie Johann, Johannes und Hans als gleich. Bei Orten zählt nur der Ortsname ohne Kreis und Land. Geburts- und weitere Namen fließen mit ein.

| Merkmal | Verbundene Angaben |
|---|---|
| Tage | Nachname, Vorname und Geburts-, Sterbe- oder Hochzeitstag |
| Tage ohne Nachnamen | Vorname, Geburtstag und Geburtsort, Todestag oder beide Eltern; findet Frauen unter Geburts- und Ehename |
| Jahre | Nachname, Vorname, Geburtsjahr und Sterbejahr oder Geburtsort |
| Familie | Nachname, Vorname und beide Eltern |
| Ungefähre Zeit | Nachname, Vorname, Jahrzehnt und Geburtsort, Elternteil oder Partner; höchstens fünf Jahre Abstand passen immer |

Kein Merkmal enthält weniger als drei Angaben. Ein Kennzeichen nur für den Nachnamen wäre trotz Schlüssel erkennbar: Das häufigste wäre vermutlich „Müller“.

Jeder Eintrag wird mit Zufallswerten auf 64 Kennzeichen aufgefüllt. So bleibt verborgen, wie viel über jemanden bekannt ist. Die App muss den letzten Stand aufbewahren und die Zufallswerte wiederverwenden; sonst fielen sie beim nächsten Hochladen auf. Die Versionsnummer steckt in jedem Merkmal; ändern sich die Regeln, müssen alle neu hochladen.

## Bewertung

**Auf dem Server** zählt nur die Zahl gleicher Kennzeichen zweier Personen. Die App fragt alle Paare mit gemeinsamen Kennzeichen ab, auch solche mit nur einem.

**Auf dem Gerät** folgt die genaue Bewertung. Aus den gemeinsamen Merkmalen ergibt sich, welche Angaben übereinstimmen. Jede zählt einmal, mit einem Gewicht nach ihrer Seltenheit in Bit (10 Bit entsprechen etwa eins zu tausend).

| Angabe | Punkte | Angabe | Punkte |
|---|---|---|---|
| Geburtstag | 16 | Geburtsort | 6 |
| Todestag, Hochzeitstag | je 14 | Vorname, Sterbejahr | je 5 |
| Nachname | 8 | Elternteil (höchstens zwei), Partner | je 4 |
| Geburtsjahr | 7 | ungefähre Geburtszeit | 4 |

Ab 28 Punkten gilt ein Treffer als **möglich**, ab 38 als **wahrscheinlich**. Name und Geburtstag allein ergeben 29. Name, Geburtsjahr und Ort ergeben 26 und werden nicht gemeldet. Die Gewichte sind Schätzwerte für deutschsprachige Bestände.

**Von sich aus weist die App hin** auf jeden wahrscheinlichen Treffer und auf mögliche ab sechs gleichen Kennzeichen. Die übrigen möglichen zeigt sie auf Wunsch. Die Zahl allein genügt nicht: Wer Geburtstag, Todestag, Vorname und Ort teilt, aber einen anders geschriebenen Nachnamen trägt, hat oft nur zwei gleiche Kennzeichen.

## Wer erfährt was

| Beteiligter | Erfährt | Erfährt nicht |
|---|---|---|
| Austauschserver | Konto, Zahl der Personen, welche Einträge Kennzeichen teilen | Namen, Daten, Orte, Verwandtschaft, Bewertung |
| Schlüsseldienst | Konto, Zahl der Merkmale | Merkmale, Kennzeichen, Treffer |
| Anderer Benutzer | bei gleichen Merkmalen: dass jemand dieselben Angaben hat | alles Übrige; wer es ist, erst nach Zustimmung beider |
| Dieb der Austauschdatenbank | wie der Austauschserver | lesbare Angaben, solange der Schlüssel geheim ist |

**Der Schutz hängt an der Trennung:** Wer Austauschdatenbank und Schlüssel zugleich hat, kann häufige Kombinationen durchprobieren. Laufen beide Dienste beim selben Betreiber, muss man ihm vertrauen. Für den eingeladenen Kreis ist das so [entschieden](#entscheidungen).

So setzen die Dienste das um:

- Anfragen je Konto begrenzen, nach Zahl und Zeit. Das ist der Schutz vor dem Ausprobieren.
- Kontonamen nie herausgeben, sondern je Paar eine Zufallskennung.
- Den öffentlichen Schlüssel mit der Einladung weitergeben, nie beim Schlüsseldienst abfragen.
- Kontaktangaben erst herausgeben, wenn beide zugestimmt haben. Der Betreiber des Austauschservers kann sie lesen.
- Alles jederzeit löschbar. Die App lädt nur auf Knopfdruck hoch und nennt vorher Umfang und Grenzen des Schutzes.
- Die App bewahrt Kennzeichen und die zugehörigen Angaben in `personenabgleich.sqlite` auf (im Benutzerprofil, portable Version: im Datenordner). Die Datei enthält Klartext aus dem Stammbaum und ist so vertraulich wie dessen Datenbank. Sicherungen und Geräteabgleich nehmen sie nicht mit. Die Einladungen darin schützt das Betriebssystem.

## Messwerte

Einmalig gemessen am 27.12.2026 auf einem Windows-Rechner; die ständigen Tests prüfen kleinere Bestände gegen gröbere Grenzen. **Echte Bestände wurden nicht geprüft.** Die erfundenen Stammbäume sind gut belegt: Im Ausgangsbestand hat jeder Geburtstag, Geburtsort und Todestag. Bei lückenhaften Beständen ist die Wiedererkennung schlechter.

| Prüfung | Ergebnis |
|---|---|
| Wiedererkennung: 10 Bestände mit 5.031 Personen gegen Fassungen mit anderen Schreibweisen, Lücken und Fehlern | 78 % gefunden, 61 % als „wahrscheinlich“ |
| Falsche Zuordnungen dabei | 310 „möglich“, davon 307 gleichnamige Geschwister; keine „wahrscheinlich“ |
| Fehlalarme: 100 fremde Bestände mit 50.215 Personen, rund 1,2 Milliarden Paare | 87 Paare „möglich“, keines „wahrscheinlich“; betroffen 82 von 4.950 Kontopaaren |
| Allein nach Zahl, ab sechs gleichen Kennzeichen | 63 % derselben Personen; 4 Paare Fremder unter 60 Beständen mit rund 30.000 Personen |
| Rechenzeit der Schlüsselfunktion je Merkmal | etwa 7,6 ms auf dem Gerät, etwa 3,5 ms beim Schlüsseldienst |
| Merkmale je Person | im Mittel 19, höchstens 34 |

Für 5.000 Personen sind das hochgerechnet rund 17 Minuten beim ersten Mal, davon 12 auf dem Gerät. Danach fallen nur neue Merkmale an, wenn die App die Kennzeichen aufbewahrt.

Die Beispielstammbäume aus Fantasiewelten ergeben keine Treffer, nicht einmal mit sich selbst: Ihre Zeitrechnungen sind nicht vergleichbar, und Name mit Familie allein reicht bewusst nicht.

Am 28.12.2026 kamen sechs Vergleiche mit frei verfügbaren Stammbäumen aus [gedcom-samples](https://github.com/D-Jeffrey/gedcom-samples) hinzu: europäischer Adel, Tudors, Habsburger, US-Präsidenten und die Familie Washington, zusammen rund 45.000 Personen. Die Dateien liegen nicht im Projekt.

| Prüfung | Ergebnis |
|---|---|
| Treffer, alle einzeln durchgesehen | 141 „wahrscheinlich“, keiner erkennbar falsch; 112 „möglich“, davon 3 falsch (jeweils Brüder) |
| Hinweis von sich aus | 175 Treffer, darunter alle wahrscheinlichen und keiner der falschen; nur nach der Zahl der Kennzeichen wären es 104, darunter 70 wahrscheinliche |
| Deutsch und englisch geführte Bestände | von 80 Paaren mit gleichem Geburtstag und ähnlichem Vornamen 45 nicht erkannt, zum Beispiel William und Wilhelm |

Adel ist besser belegt als gewöhnliche Vorfahren, und zwei der Stammbäume hängen offenbar voneinander ab. Einen Vergleich mit Stammbäumen aus der Verwandtschaft ersetzt das nicht.

## Prüfung an echten Daten

Ein Prüfprogramm vergleicht zwei GEDCOM-Dateien nur auf dem eigenen Rechner. Es überträgt nichts und braucht den Projektordner mit installierten Abhängigkeiten:

```powershell
node scripts/personen-vergleichen.mjs "C:\Pfad\eigener.ged" "C:\Pfad\verwandter.ged"
```

Die Dateien müssen in UTF-8 gespeichert sein, wie beim Import in der App.

- **Auf dem Bildschirm** stehen nur Zahlen: weggelassene und verglichene Personen, vorhandene Angaben und Treffer je Stufe. „Gerät“ zählt alle Paare, „Hinweis“ nur die, auf die die App von sich aus hinweist. Diese Ausgabe lässt sich weitergeben, abgesehen von der letzten Zeile mit dem Dateipfad.
- **Die Tabelle** `personenvergleich-….csv` unter `test/import` stellt beide Personen gegenüber. In die erste Spalte gehört das Urteil „ja“ oder „nein“. Sie enthält Namen und Daten, auch von Eltern und Partnern, die selbst nicht verglichen werden. Git nimmt den Ordner nicht auf. Nach der Prüfung löschen.

Zum Ausprobieren liegen unter `test/beispiele` zwei erfundene Stammbäume mit 23 gemeinsamen Personen: `mittelerde-mit-westeros.ged` und `westeros-mit-mittelerde.ged`. Davon werden 7 als „wahrscheinlich“, 7 als „möglich“ und 2 als „knapp darunter“ erkannt. Die übrigen 7 fehlen absichtlich: Sie sind privat, haben kein Datum oder tragen einen ganz anderen Namen.

„Knapp darunter“ sind Paare mit 22 bis 27 Punkten. Stimmen davon viele, ist die Grenze zu streng. Stimmen „mögliche“ oder gar „wahrscheinliche“ oft nicht, ist sie zu locker.

## Entscheidungen

Nr. 1 und 3 hat der Auftraggeber am 27.12.2026 entschieden. Nr. 2 und 4 sind mit dem Auftrag zum Bau am 28.12.2026 wie empfohlen umgesetzt.

| Nr. | Frage | Entscheidung | Verworfen |
|---|---|---|---|
| 1 | Wer betreibt den Schlüsseldienst? | **vorerst der Auftraggeber, zusammen mit dem Austauschserver** | von Anfang an ein zweiter Betreiber: schützt auch vor dem Betreiber selbst, ist für den Anfang aber zu aufwendig |
| 3 | Wer darf mitmachen? | **zuerst nur ein eingeladener Kreis**; dabei lassen sich die Gewichte an echten Daten prüfen | sofort offen für alle: braucht Schutz vor Massenkonten |
| 2 | Wann wird benachrichtigt? | **bei wahrscheinlichen Treffern und bei möglichen ab sechs gleichen Kennzeichen**; bewertet wird auf dem Gerät (am 28.12.2026 geändert, vorher entschied allein die Zahl) | alle „möglichen“ Treffer melden: findet mehr, aber mit Fehlalarmen, die mit der Zahl der Konten wachsen |
| 4 | Neue Abhängigkeit `@noble/curves`? | **ja**, fest in die Dienste und die Desktop-App eingebaut | langsamer Hash ohne Schlüsseldienst: keine Abhängigkeit, aber der Betreiber kann häufige Namen ausprobieren |

**Bedingung für die Öffnung:** Bevor jemand außerhalb des eingeladenen Kreises teilnimmt, muss ein anderer Betreiber den Schlüsseldienst übernehmen. Er erzeugt dabei einen neuen Schlüssel, denn den alten kennt der bisherige Betreiber. Alle laden danach neu hoch, und die alten Kennzeichen werden gelöscht.

**Bis dahin:**

- Eingeladene erfahren vor dem ersten Hochladen, dass der Betreiber häufige Namen und Daten durch Ausprobieren ermitteln könnte. „Niemand kann mitlesen“ darf die App nicht behaupten.
- Beide Dienste laufen trotzdem getrennt, und der Schlüssel liegt weder in der Austauschdatenbank noch in deren Sicherungen. Dann reicht eine gestohlene Datenbank allein nicht aus, und der spätere Wechsel braucht keinen Umbau.

## Grenzen

- **Gezielte Fragen bleiben möglich.** Wer Name und Geburtstag einer Person schon kennt, kann sie eintragen und sehen, ob es einen Treffer gibt. Das gehört zur Funktion; Begrenzungen verhindern nur das massenhafte Ausprobieren.
- **Die Begrenzung kann nicht beliebig eng sein.** Ein Bestand mit 5.000 Personen braucht gut 90.000 Anfragen beim Schlüsseldienst. Mit ebenso vielen Anfragen lässt sich für einen einzelnen Namen jeder Geburtstag aus rund 250 Jahren ausprobieren. Dagegen helfen nur geprüfte Konten und das Erkennen auffälliger Einträge.
- Widersprüche sind nicht erkennbar. Der Hinweis lautet deshalb immer „möglicherweise dieselbe Person“.
- Personen ohne verwertbares Datum werden kaum gefunden.
- Ist nur ein Monat und ein Jahr bekannt, zählt nur das Jahr. Julianische Tage werden nicht umgerechnet.
- Die Vornamensformen und die Klangregeln sind auf deutsche Namen ausgelegt. Andere Namen funktionieren, aber mit weniger Spielraum bei der Schreibweise.
- Wird der Schlüssel bekannt, hilft nur ein neuer Schlüssel, und alle müssen neu hochladen. Bereits kopierte Kennzeichen bleiben angreifbar.
