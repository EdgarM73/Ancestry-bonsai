# Konzept: Stammbaum drucken und als PDF speichern

**Status: Entwurf vom 30.12.2026, am selben Tag freigegeben. Etappe 1 (Desktop und Browser) ist umgesetzt, seit 2.5.0 enthalten und [geprüft](Testdokumentation.md#stammbaum-drucken), auch mit einem echten Ausdruck. Etappe 2 (Android) ist offen. Festlegungen: [Plan-Drucken.md](Plan-Drucken.md).**

Ziel: Den Ausschnitt, den man im Baum sieht, lesbar auf Papier bringen oder als PDF weitergeben.

- [Ausgangslage](#ausgangslage)
- [Lösungswege](#lösungswege)
- [Bedienung](#bedienung)
- [Größe und Blätter](#größe-und-blätter)
- [Aussehen](#aussehen)
- [Private Personen](#private-personen)
- [Je nach Gerät](#je-nach-gerät)
- [Nicht Teil davon](#nicht-teil-davon)
- [Hinweise für die Umsetzung](#hinweise-für-die-umsetzung)
- [Abnahme](#abnahme)

## Ausgangslage

Die App hat weder einen Druckbefehl noch eine Gestaltung für Papier. Ein Baum wird schnell breiter als ein Blatt. Gemessen am Demo-Stammbaum mit 257 Personen, 100 % ist die Größe am Bildschirm:

| Ausschnitt | Personen | Größe bei 100 % | Auf ein A4 quer | Auf ein A3 quer |
|---|---|---|---|---|
| Ahnen, 3 Generationen | 15 | 317 × 129 mm | 87 % | 100 % |
| Ahnen, alle | 17 | 307 × 167 mm | 90 % | 100 % |
| Nachkommen | 15 | 618 × 90 mm | 45 % | 65 % |
| Nahe Familie, 2 Schritte | 26 | 712 × 129 mm | 39 % | 56 % |
| Gesamt | 257 | 3571 × 1749 mm | 8 % | 11 % |

Namen sind bei 100 % rund 10 Punkt groß, bei 60 % rund 6 Punkt und bei 39 % nur noch 4 Punkt. „Alles auf ein Blatt“ reicht deshalb nur für Ahnen. Der Gesamtbaum bräuchte bei 100 % rund 40 Blätter A4, leere nicht mitgezählt; dafür taugt nur ein einziges großes Blatt aus dem Copyshop.

## Lösungswege

| Weg | Bewertung |
|---|---|
| **Eigene Druckansicht, gedruckt vom eingebauten Browser** (gewählt) | Nutzt die vorhandene Anordnung und braucht keine neue Bibliothek. Schrift bleibt scharf und wird ins PDF eingebettet. Im Browser entscheidet am Ende dessen Druckdialog. |
| PDF selbst mit einer Bibliothek zeichnen | Überall gleich, auch auf dem Handy. Dafür eine neue Abhängigkeit, eigene Schriftdateien für Namen mit Sonderzeichen und eine zweite Zeichnung des Baums, die mit der ersten Schritt halten muss. |
| Bild des Baums speichern | Einfach, aber groß und beim Vergrößern unscharf. |

## Bedienung

Im Stammbaum steht neben „Zweig ausblenden“ der neue Knopf **Drucken**. Er öffnet eine eigene Seite mit Vorschau:

```text
← Zurück zum Stammbaum

Stammbaum drucken
Nahe Familie von Samweis Gamdschie, 2 Schritte · 26 Personen

Titel              [Familie Gamdschie            ]
Papier             [A4 ▾]
Größe              [Gut lesbar, mehrere Blätter ▾]
Private Personen   [Weglassen ▾]

3 Blätter A4 quer, nebeneinander zu kleben

┌─────────┬─────────┬─────────┐
│ Blatt 1 │ Blatt 2 │ Blatt 3 │   (Vorschau)
└─────────┴─────────┴─────────┘

[Drucken]  [Als PDF speichern]
```

- **Gedruckt wird der Ausschnitt aus dem Baum:** Ansicht, Generationen und ausgeblendeter Zweig gelten weiter. Wer etwas anderes will, stellt es dort ein.
- **Die Zahl der Blätter steht vor dem Drucken da.** Ab 20 Blättern rät ein Hinweis zu einem kleineren Ausschnitt oder zum großen Blatt.
- **Hoch- oder Querformat** wählt die App selbst: das, was weniger Blätter braucht oder größer druckt.
- **Titel:** vorbelegt aus der Ansicht, änderbar, wird nicht gespeichert.

## Größe und Blätter

| Auswahl | Verhalten |
|---|---|
| **Auf ein Blatt** | Verkleinert, bis alles passt, vergrößert nie. Unter 60 % steht dabei: „Die Schrift wird sehr klein.“ Drucken geht trotzdem. |
| **Gut lesbar, mehrere Blätter** | 100 %, aufgeteilt mit 10 mm Überlappung zum Kleben. Jedes Blatt trägt „Blatt 2 von 3“ und seine Lage, etwa „Reihe 1, Spalte 2“. Leere Blätter entfallen. |
| **Ein großes Blatt (PDF)** | 100 % auf einer Seite in genau passender Größe, für den Copyshop. Nur in der Desktop-App. |

Vorausgewählt ist „Auf ein Blatt“, wenn dabei mindestens 60 % bleiben, sonst „Gut lesbar“. 60 % ist auch im Baum die Grenze, ab der „Zur Auswahl“ wieder vergrößert.

- **Grenze des großen Blatts:** Viele PDF-Programme zeigen Seiten nur bis 5,08 m Kantenlänge richtig an. Ist der Baum größer, wird er auf dieses Maß verkleinert, und die Seite nennt den Prozentwert.
- **Mehr als 500 Personen:** Der Druck enthält dieselben 500 wie der Baum. Die Seite sagt, wie viele fehlen.

## Aussehen

- Karten mit Name und Lebensdaten und dieselben Linien wie im Baum, auf weißem Grund. Die Linien bleiben auch in Schwarzweiß unterscheidbar: durchgezogen, gestrichelt, gepunktet.
- Oben der Titel, unten Datum, Zahl der Personen und die Erklärung der Linien. Kein Name der App und keine Adresse des Servers.
- Auswahl, grüne Hervorhebung der Angehörigen, Zoom und die eingestellte Schriftgröße wirken sich nicht auf das Papier aus.

## Private Personen

Ein Ausdruck wird weitergegeben wie ein Export. Deshalb gilt dieselbe Auswahl: weglassen, durch „Privat“ ersetzen oder mit allen Angaben zeigen. Vorbelegt ist, was unter **Einstellungen** für den Export gewählt ist.

- Die Seite nennt, wie viele private Personen im Ausschnitt sind. Ohne private Personen fehlt das Feld.
- Weglassen kann den Baum in Teile zerlegen. Dann weist die Seite auf „Ersetzen“ hin.
- Sind private Personen in der App ganz ausgeblendet, sind sie auch im Druck nicht dabei.
- Unter den Knöpfen steht: „Das PDF ist nicht verschlüsselt.“
- Drucken dürfen alle Rollen, aber nur, was ihr Konto ohnehin sieht.

## Je nach Gerät

| | Desktop-App | Server und Demo im Browser | Android-App |
|---|---|---|---|
| Drucken | ja | ja, über den Druckdialog | Etappe 2 |
| Als PDF speichern | eigener Knopf mit Speicherort | im Druckdialog „Als PDF speichern“ | Etappe 2 |
| Großes Blatt | ja | nein | nein |
| Papiergröße | fest wie gewählt | wird vorgeschlagen, der Dialog hat das letzte Wort | Etappe 2 |

Im Browser steht deshalb nur **Drucken**, mit dem Hinweis, im Dialog dasselbe Papier und 100 % zu wählen.

**Etappe 1** sind Desktop und Browser. **Etappe 2** ist die Android-App: Sie braucht voraussichtlich eine eigene Anbindung an den Druckdienst von Android und eine neu signierte Ausgabe. In Etappe 1 fehlt der Knopf dort.

## Nicht Teil davon

Fächertafeln und andere Tafelformen, Porträts auf den Karten, Personenblätter, Listen und Bücher. Porträts sind ein eigener Punkt; die Druckansicht übernimmt sie später aus den Karten.

## Hinweise für die Umsetzung

- `layoutFamilyTree` liefert Anordnung und Linien und bleibt unverändert. Karten und Linien für das Papier werden eine eigene, nicht anklickbare Darstellung.
- Aufteilung in Blätter, Maßstab und Wahl des Formats sind reine Berechnung und kommen als eigenes Modul mit Tests nach `src/shared`.
- Die Sicherheitsregeln des Servers verbieten eingefügte `<style>`-Blöcke. Eine berechnete Papiergröße funktioniert dort über `insertRule` oder `adoptedStyleSheets`. Beides ist mit denselben Regeln geprüft.
- Desktop: `webContents.printToPDF` mit `preferCSSPageSize` und `printBackground`. Der Hauptprozess wählt den Speicherort mit dem Dialog, wie beim Export.
- Das Ersetzen und Weglassen privater Personen muss dieselben Regeln nutzen wie der GEDCOM-Export.

**Was geprüft ist:** Maße und PDF-Seiten mit Wegwerf-Code, Demo-Daten und Edge ohne Fenster. Ein großes Blatt mit 3,59 × 1,77 m war 150 KB groß, 140 Blätter A4 waren 237 KB; die Schrift war eingebettet. **Offen:** echter Drucker, Firefox und Safari, Electron und Android.

## Abnahme

1. Ahnen über 3 Generationen: ein Blatt A4, alle Namen lesbar.
2. Nahe Familie: mehrere Blätter, richtig nummeriert; zusammengeklebt gehen Linien und Karten ohne Lücke weiter.
3. Gesamtbaum der Demo als großes Blatt: eine Seite, keine Person fehlt.
4. Private Personen: alle drei Möglichkeiten geben im PDF genau das aus, was gewählt ist, auch bei der Textsuche.
5. Große Schrift, Auswahl und Zoom verändern den Ausdruck nicht.
6. Server im Browser: Vorschau und Druck funktionieren mit den Sicherheitsregeln.
7. Ein echter Ausdruck auf A4 bei 100 %: Eine Karte misst rund 40 × 19 mm.
