# Konzept: Mehrere Personen auf einmal als privat kennzeichnen

**Status: Entwurf vom 30.12.2026, am selben Tag mit beiden Gruppen freigegeben und umgesetzt, seit 2.7.0 enthalten, seit 30.12.2026 auf dem Server des Auftraggebers. Festlegungen: [Plan-Privat-kennzeichnen.md](Plan-Privat-kennzeichnen.md), Ergebnisse: [Testdokumentation.md](Testdokumentation.md#mehrere-personen-als-privat-kennzeichnen).**

Ziel: Lebende Personen vor einer Freigabe schützen, ohne jede einzeln zu öffnen.

- [Ausgangslage](#ausgangslage)
- [Lösungswege](#lösungswege)
- [Bedienung](#bedienung)
- [Was sich dadurch ändert](#was-sich-dadurch-ändert)
- [Regeln für die Umsetzung](#regeln-für-die-umsetzung)
- [Nicht Teil davon](#nicht-teil-davon)
- [Abnahme](#abnahme)

## Ausgangslage

**Bestand prüfen** nennt unter „Vielleicht noch lebend und nicht privat“ alle, die in den letzten 110 Jahren geboren sind und weder Tod noch Bestattung haben. Kennzeichnen lassen sie sich nur einzeln: Person öffnen, bearbeiten, Haken setzen, speichern, zurück.

Im echten Stammbaum mit 233 Personen sind das 101 Personen. Weitere 46 haben weder Geburtsjahr noch Tod. Auch sie könnten leben, stehen aber nur unter „Lücken“.

## Lösungswege

| Weg | Bewertung |
|---|---|
| **Auswählen in „Bestand prüfen“** (Vorschlag) | Die Liste ist schon da und nennt je Person den Grund. Einzelne lassen sich ausnehmen. |
| Ein Knopf für alle, ohne Auswahl | Am schnellsten. Trifft aber auch Verstorbene, bei denen nur der Tod nicht eingetragen ist. |
| Auswählen in der Personenliste | Für jeden Filter brauchbar. Dafür bekäme die Liste Kästchen, die sonst niemand braucht, auf dem Handy wird sie enger. |
| Vielleicht Lebende bei jeder Freigabe von selbst weglassen | Schützt auch später eingetragene Personen. Ändert aber ungefragt, was Besucher sehen. Als eigener Schritt denkbar. |

## Bedienung

Über der Liste steht der Knopf **Mehrere als privat kennzeichnen**. Erst danach erscheinen Kästchen, damit die Seite sonst bleibt, wie sie ist. Zu Beginn ist niemand ausgewählt.

```text
▼ Vielleicht noch lebend und nicht privat (101)

  [Alle 101 auswählen]  [Auswahl aufheben]  [Abbrechen]

  [x] Anna Beispiel  * 1962
      Geboren 1962, kein Tod erfasst, nicht als privat gekennzeichnet.
  [ ] Bert Beispiel  * 1921
      Geboren 1921, kein Tod erfasst, nicht als privat gekennzeichnet.

  1–25 von 101 · Seite 1 von 5            [Weiter] [Letzte]

  100 ausgewählt        [Als privat kennzeichnen …]
```

- **Alle auswählen** gilt für alle Seiten der Gruppe; die Zahl steht im Knopf. Beim Blättern bleibt die Auswahl erhalten.
- Der Name öffnet weiter die Person. **Ist in Ordnung** fehlt während der Auswahl, damit niemand den falschen Knopf trifft.
- Ausgeblendete Hinweise sind nicht dabei.
- Auf dem Handy bleibt die Zeile mit der Zahl und dem Knopf unten sichtbar.

**Rückfrage vor dem Speichern:**

> 100 Personen als privat kennzeichnen?
>
> Wer nur ansehen darf, sieht sie danach nicht mehr, ebenso wenig ihre Beziehungen und die Bilder, auf denen sie vermerkt sind. Auch die KI bekommt sie nicht. Andere Angaben ändern sich nicht.

**Danach** meldet die App „100 Personen als privat gekennzeichnet“ mit **Rückgängig**. Das nimmt die Kennzeichnung nur bei diesen 100 zurück. Wie nach dem Löschen gilt es bis zum nächsten solchen Schritt oder bis die App geschlossen wird.

**Neue Gruppe „Unklar, ob noch lebend“:** Personen ohne Geburtsjahr, Tod und Bestattung, die nicht privat sind, mit derselben Auswahl. Sie steht getrennt, denn darunter sind oft Vorfahren, die sichtbar bleiben sollen. Sie ist eingeklappt und zählt wie „Lücken“ nicht in der Überschrift.

## Was sich dadurch ändert

| Bereich | Private Personen |
|---|---|
| Lesezugang mit Passwort, Rolle **Ansehen** | fehlen ganz |
| Verbundene KI | fehlen ganz |
| Kalender und Lese-Zugänge | fehlen, außer mit **Auch private Personen** |
| Eigene Geräte, Rollen **Bearbeiten** und **Verwalten** | sichtbar, außer mit der Einstellung zum Ausblenden |
| GEDCOM-Export | nach Wahl beim Export |

**Der Baum zerfällt für Besucher in Teile.** Mit den Lebenden fehlen auch die Verbindungen zwischen den Zweigen. Nachgerechnet am echten Stammbaum: Sind alle 101 privat, sehen Besucher noch 131 Personen in 28 getrennten Teilen, der größte mit 54. Heute sind es 232 Personen in 11 Teilen, der größte mit 213.

Namen in Notizen anderer Personen und in Bildtiteln bleiben sichtbar. Das erkennt die App nicht.

## Regeln für die Umsetzung

1. Eine neue Anfrage kennzeichnet alle ausgewählten Personen **in einem Schritt**: alle oder keine. Sie ändert nur die Kennzeichnung und den Zeitpunkt der Änderung, damit sie keine Angaben überschreibt, die ein anderes Gerät inzwischen geändert hat.
2. Sie gibt zurück, welche Personen sie wirklich geändert hat. Nur diese nimmt **Rückgängig** zurück.
3. Inzwischen gelöschte oder schon private Personen überspringt sie.
4. Erlaubt ist sie den Rollen **Bearbeiten** und **Verwalten**, wie das Ändern einer Person.
5. Der Geräteabgleich überträgt die Änderung wie jede andere. Die Datenbank bekommt keinen neuen Aufbau.
6. Desktop, Browser und Android-App benutzen dieselbe Seite.

## Nicht Teil davon

- mehrere Personen auf einmal löschen oder anders ändern
- „Ist in Ordnung“ für mehrere
- Besuchern statt einer Lücke ein Feld „Privat“ im Baum zeigen; das hielte die Zweige zusammen, verriete aber, dass dort jemand lebt
- neue Personen von selbst als privat vorschlagen

## Abnahme

- Auswahl über mehrere Seiten, eine Person ausgenommen: Genau die ausgewählten sind danach privat, alle anderen Angaben unverändert.
- **Rückgängig** stellt den alten Stand her; vorher schon private Personen bleiben privat.
- Scheitert das Speichern, ist niemand gekennzeichnet und die Auswahl bleibt stehen.
- Mit der Rolle **Ansehen** weist der Server die Anfrage ab.
- Lesezugang und KI liefern die Personen danach nicht mehr.
- Nach dem Abgleich zeigt ein zweites Gerät denselben Stand.
- Bedienbar mit Tastatur und Vorleseprogramm, auf dem Handy hochkant und quer.
