# Konzept: Verwandtschaft berechnen

**Status: Entwurf vom 30.12.2026, am selben Tag mit den empfohlenen Entscheidungen freigegeben. Umgesetzt, seit 2.8.0 enthalten. Festlegungen: [Plan-Verwandtschaft.md](Plan-Verwandtschaft.md), Ergebnisse: [Testdokumentation.md](Testdokumentation.md#verwandtschaft-berechnen).**

Ziel: Zwei Personen auswählen und in einem Satz lesen, wie sie verwandt sind, samt dem Weg über die gemeinsamen Vorfahren.

- [Ausgangslage](#ausgangslage)
- [Entscheidungen](#entscheidungen)
- [Lösungswege](#lösungswege)
- [Bedienung](#bedienung)
- [Bezeichnungen](#bezeichnungen)
- [Sonderfälle](#sonderfälle)
- [Private Personen](#private-personen)
- [Regeln für die Umsetzung](#regeln-für-die-umsetzung)
- [Nicht Teil davon](#nicht-teil-davon)
- [Abnahme](#abnahme)

## Ausgangslage

Die Seite einer Person zeigt Eltern, Partner, Kinder und Geschwister. Wer wissen will, wie zwei entferntere Personen zusammenhängen, muss den Weg im Baum selbst suchen und abzählen.

Alle nötigen Angaben sind da: Eltern-Kind-, Adoptiv-, Pflege- und Partnerbeziehungen. Die App lädt sie schon vollständig in die Oberfläche.

Zwei Personen können mehrfach verwandt sein. In den Beispielstammbäumen, überschlägig gezählt und samt Adoptiv- und Pflegebeziehungen:

| Stammbaum | Paare mit gemeinsamer Abstammung | davon auf mehreren Wegen |
|---|---|---|
| Star Wars | 57 | 0 |
| Mittelerde | 3.496 | 434 |
| Game of Thrones | 2.689 | 2.120 |

Nur den nächsten Weg zu zeigen, wäre deshalb unvollständig.

## Entscheidungen

Der Auftraggeber hat die Empfehlungen am 30.12.2026 freigegeben.

| Nr. | Frage | Empfehlung | Andere Möglichkeit |
|---|---|---|---|
| 1 | Wie heißen Verwandte aus verschiedenen Generationen? | „Onkel 2. Grades“, dazu immer die Erklärung im Klartext | „Cousin, eine Generation versetzt“ |
| 2 | Auch angeheiratete Verwandte? | ja: Schwiegereltern, Schwager, Stiefeltern und Ähnliches | nur gemeinsame Abstammung |
| 3 | Was erscheint, wenn beide nur über mehrere Ehen verbunden sind? | die kürzeste Kette von Personen, ohne Bezeichnung | nur „keine Verwandtschaft gefunden“ |
| 4 | Feste Bezugsperson („Ich“), deren Verwandtschaft auf jeder Personenseite steht? | später als zweite Etappe | gleich mitbauen |

Zu Nr. 4: Auf dem Server arbeiten mehrere am selben Stammbaum, jeder bräuchte eine eigene Bezugsperson. Das ist erst zu klären. Die Berechnung bleibt dieselbe.

## Lösungswege

| Weg | Bewertung |
|---|---|
| **In der Oberfläche berechnen** (gewählt) | Die Daten sind dort schon geladen. Desktop, Browser und Android-App benutzen denselben Code, auch offline. Kein neuer Aufbau der Datenbank, keine neue Anfrage an den Server. |
| In der Datenbank abfragen | Lohnt erst, wenn die Oberfläche nicht mehr alle Personen lädt. Bräuchte eine neue Anfrage für jede Variante der App. |
| Nur den Weg im Baum hervorheben | Anschaulich, nennt aber keine Bezeichnung. Bei mehr als 500 Personen zeigt der Baum womöglich nicht beide. |

## Bedienung

Auf der Seite einer Person steht oben bei den anderen Knöpfen der Knopf **Verwandtschaft berechnen**. Er öffnet eine eigene Seite, auf der die erste Person schon eingetragen ist. Die zweite sucht man mit demselben Feld wie beim Hinzufügen einer Beziehung. Das Ergebnis erscheint sofort nach der Auswahl.

```text
Verwandtschaft berechnen

  Person           Frodo Beutlin              [Ändern]
  Verwandt mit     Bilbo Beutlin              [Ändern]
                   [Personen tauschen]

  Bilbo Beutlin ist der Adoptivvater von Frodo Beutlin.

  Außerdem auf 2 weiteren Wegen verbunden

  ▼ Onkel 2. Grades
    Bilbo Beutlin ist ein Cousin von Primula Beutlin, der Mutter von Frodo Beutlin.
    Gemeinsame Vorfahren: Gerontius Tuk und Adamanta Tuk

      Frodo Beutlin          Bilbo Beutlin
      Primula Beutlin        Belladonna Beutlin
      Mirabella Brandybock
            Gerontius und Adamanta Tuk

  ▶ Onkel 3. Grades
```

- Der Satz nennt immer beide Namen. So ist klar, wer wessen Onkel ist. **Personen tauschen** dreht die Blickrichtung um.
- Jeder Name öffnet die Seite der Person. **Zurück** führt wieder zum Ergebnis.
- Der nächste Weg ist aufgeklappt. Es erscheinen höchstens fünf Wege; gibt es mehr, steht ihre Zahl darunter.
- Auf dem Handy stehen die beiden Linien untereinander.
- Die Seite ändert nichts und steht deshalb allen Rollen offen, auch **Ansehen**.

## Bezeichnungen

Gezählt werden die Generationen von jeder Person bis zum gemeinsamen Vorfahren. *A* ist die erste Person, *B* die zweite; genannt wird, was *B* für *A* ist.

| Generationen A | Generationen B | B ist für A |
|---|---|---|
| 1 / 2 / 3 / 4 | 0 | Vater, Großvater, Urgroßvater, Ururgroßvater |
| 0 | 1 / 2 / 3 / 4 | Sohn, Enkel, Urenkel, Ururenkel |
| 1 | 1 | Bruder oder Halbbruder |
| 2 / 3 / 4 | 1 | Onkel, Großonkel, Urgroßonkel |
| 1 | 2 / 3 / 4 | Neffe, Großneffe, Urgroßneffe |
| 2 | 2 | Cousin |
| 3 | 3 | Cousin 2. Grades |
| 3 | 2 | Onkel 2. Grades (Cousin eines Elternteils) |
| 4 | 2 | Großonkel 2. Grades (Cousin eines Großelternteils) |
| 2 | 3 | Neffe 2. Grades (Kind eines Cousins) |

Allgemein, wenn beide mindestens zwei Generationen entfernt sind:

- **Gleiche Generation:** Cousin, Grad = Generationen minus 1.
- **B steht näher am Vorfahren:** Onkel, Grad = Generationen von *B*. Der Unterschied bestimmt „Groß-“ und „Urgroß-“.
- **A steht näher am Vorfahren:** Neffe, Grad = Generationen von *A*, sonst ebenso.

Ab dem dritten „Ur“ zählt die App: „3-facher Urgroßvater“ statt „Urururgroßvater“.

**Geschlecht:** Weibliche Formen entsprechend. Ist das Geschlecht divers, unbekannt oder nicht eingetragen, steht eine neutrale Form: „Elternteil“, „Bruder oder Schwester“, „Cousin oder Cousine“.

**Der Gebrauch ist im Alltag uneinheitlich**, vor allem bei „Onkel 2. Grades“ und „Großcousin“. Deshalb steht unter jeder Bezeichnung ab dem zweiten Grad der Klartext, und „Großcousin“ kommt nicht vor.

**Angeheiratet:** Zulässig ist genau eine Partnerschaft, am Anfang oder am Ende des Wegs.

| Verbindung | Bezeichnung |
|---|---|
| Partner selbst | Ehemann, Ehefrau; ohne eingetragene Heirat „Partner“, „Partnerin“ |
| Elternteil des Partners | Schwiegervater, Schwiegermutter |
| Partner des Kindes | Schwiegersohn, Schwiegertochter |
| Geschwister des Partners, Partner von Geschwistern | Schwager, Schwägerin |
| Partner eines Elternteils, selbst kein Elternteil | Stiefvater, Stiefmutter |
| Kind des Partners, nicht das eigene | Stiefsohn, Stieftochter |
| alles Weitere | umschrieben: „Partnerin von Pauls Onkel Karl“ |

Die übrigen Bezeichnungen gelten auch ohne eingetragene Heirat. Bei einer beendeten Partnerschaft steht „frühere Partnerschaft“ dabei.

## Sonderfälle

- **Halbgeschwister:** „Halbbruder“ nur, wenn bei beiden zwei leibliche Elternteile erfasst sind und genau einer gemeinsam ist. Fehlt ein Elternteil, steht „Bruder“ mit dem Hinweis „gemeinsam erfasst: Mutter Anna“.
- **Adoption und Pflege:** Direkt heißt es „Adoptivvater“ oder „Pflegemutter“. Liegt eine solche Beziehung weiter hinten im Weg, steht „über Adoption“ oder „über Pflegefamilie“ dahinter.
- **Paar als gemeinsame Vorfahren:** Beide zusammen zählen als ein Weg, nicht als zwei.
- **Mehrere Wege:** Zuerst die unmittelbare Familie, auch durch Adoption, Pflege oder Partnerschaft. Danach leibliche Wege nach der Zahl der Generationen, dann Wege über Adoption oder Pflege, zuletzt angeheiratete.
- **Dieselbe Person zweimal:** Die zweite Suche bietet die erste Person nicht an.
- **Nichts gefunden:** „In diesem Stammbaum ist keine Verbindung zwischen den beiden erfasst.“ Die App behauptet nie, zwei Personen seien nicht verwandt.

## Private Personen

Die Berechnung benutzt nur, was die App gerade zeigt:

- Rolle **Ansehen** und Lesezugang bekommen private Personen vom Server gar nicht. Ein Weg über sie fehlt dann.
- Sind private Personen in den Einstellungen ausgeblendet, gilt dasselbe.

Dass etwas fehlt, meldet die Seite Besuchern nicht, denn das verriete private Personen. Wer sie selbst ausgeblendet hat, liest wie auf den übrigen Seiten: „Ausgeblendete private Personen: 3.“

## Regeln für die Umsetzung

1. Die Berechnung kommt als reine Funktion nach `src/shared`, neben `kinship.ts`. Sie liefert Wege mit Generationen, Art und Personen; die Bezeichnungen entstehen in einer eigenen Funktion. Beides ist ohne Oberfläche prüfbar.
2. Ein Weg zählt nur, wenn sich die beiden Linien erst beim gemeinsamen Vorfahren treffen. Sonst wären Geschwister auch über jeden Urgroßelternteil „verwandt“.
3. Ein Vorfahr kann auf mehreren Linien und in verschiedener Entfernung vorkommen. Alle zählen, nicht nur die kürzeste.
4. Bei vielen Verwandtenehen wächst die Zahl der Linien stark. Die Suche braucht eine Obergrenze. Greift sie, sagt die Seite, dass es weitere Wege geben kann.
5. Beschädigte Daten mit einem Kreis dürfen die Suche nicht endlos laufen lassen.
6. Die Auswahl der Personen benutzt `PersonPicker`, ohne **Neue Person**.
7. Datenbank, Abgleich und Server bleiben unverändert.

Geschätzter Aufwand nach der Einteilung in [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md#überblick): **klein bis mittel**. Der größte Teil sind Bezeichnungen und Tests, nicht die Suche.

## Nicht Teil davon

- feste Bezugsperson auf jeder Personenseite (Entscheidung 4)
- Weg im Stammbaum hervorheben oder drucken
- Liste aller Verwandten mit Bezeichnung
- Verwandtschaftsgrad im rechtlichen Sinn und Anteil gemeinsamer Gene
- Abfrage durch KI-Programme und die Lese-API

## Abnahme

- **Jede Zeile** beider Tabellen unter [Bezeichnungen](#bezeichnungen) hat einen Test, in beiden Blickrichtungen und für alle Geschlechter.
- **Mittelerde, Frodo und Bilbo Beutlin:** Adoptivvater, dazu Onkel 2. Grades über Gerontius Tuk und Onkel 3. Grades über Balbo Beutlin. Vertauscht: Adoptivsohn, Neffe 2. und 3. Grades.
- **Geschwister** erscheinen genau einmal, nicht noch einmal über Großeltern.
- **Game of Thrones:** Auch bei Personen mit vielen Wegen erscheint das Ergebnis ohne spürbare Verzögerung.
- **Halbgeschwister:** mit zwei erfassten Elternteilen richtig benannt, bei fehlendem Elternteil nicht behauptet.
- **Private Personen:** Mit der Rolle **Ansehen** erscheinen weder ihr Name noch ein Hinweis auf sie.
- **Kein Zusammenhang:** Es erscheint der festgelegte Satz, keine leere Seite.
- Bedienbar mit Tastatur und Vorleseprogramm, auf dem Handy hochkant und quer.
