# Konzept: Lese-API und Jahrestage

**Status: Entwurf vom 30.12.2026, am selben Tag mit den empfohlenen Entscheidungen freigegeben. Etappe 1 ist gebaut, seit 2.6.0 enthalten und [geprüft](Testdokumentation.md#lesezugänge-für-programme). Festlegungen für Etappe 1, auch Abweichungen: [Plan-Lese-API.md](Plan-Lese-API.md).**

Ziel: Andere Programme im Haus, etwa Home Assistant, ein Skript oder der Kalender im Handy, sollen Jahrestage aus dem Stammbaum lesen können. Ändern können sie nichts.

- [Was dabei herauskommt](#was-dabei-herauskommt)
- [Entscheidungen](#entscheidungen)
- [Private Personen](#private-personen)
- [Welche Tage zählen](#welche-tage-zählen)
- [Adressen und Antworten](#adressen-und-antworten)
- [Zugang](#zugang)
- [Kalender zum Abonnieren](#kalender-zum-abonnieren)
- [Umsetzung](#umsetzung)
- [Etappen](#etappen)
- [Nicht vorgesehen](#nicht-vorgesehen)

## Was dabei herauskommt

| Liste | Inhalt | Beispiel |
|---|---|---|
| Geburtstage | lebende Personen mit dem Alter, das sie erreichen | „Anna Probe wird 40“ |
| Todestage | verstorbene Personen | „10. Todestag von Karl Probe“ |
| Hochzeitstage | Paare, die beide leben und nicht getrennt sind | „Goldene Hochzeit von Eva und Paul Probe“ |
| Gedenktage | Geburtstage Verstorbener und Hochzeitstage, wenn ein Partner verstorben ist; nur auf Wunsch | „100. Geburtstag von Karl Probe“ |
| Weitere Tage | Taufe, Konfirmation und andere Ereignisse mit genauem Tag; nur auf Wunsch | „Tauftag von Lena Probe“ |

Alle Listen beginnen mit dem nächsten Tag und reichen über den Jahreswechsel. Sie lassen sich auf runde Jahre beschränken.

Es gibt zwei Wege zu denselben Daten:

- **JSON** für Home Assistant, Skripte und Anzeigen
- **Kalender zum Abonnieren** für Handy, Outlook, Thunderbird und Home Assistant, ohne etwas zu programmieren

## Entscheidungen

| Nr. | Frage | Empfehlung | Andere Möglichkeit |
|---|---|---|---|
| 1 | Dürfen private Personen erscheinen? | je Zugang einstellbar, ab Werk nein | nie; dann bleibt die Liste der Geburtstage fast leer |
| 2 | Wer legt Zugänge an? | nur **Verwalten** | jedes Konto für sich |
| 3 | Kalender zusätzlich zu JSON? | ja, gleich in Etappe 1 | nur JSON |
| 4 | Von wo erreichbar? | nur unter `ORIGIN`, bei Ihnen also im Heimnetz | auch aus dem Internet |
| 5 | Auch Personen suchen und lesen? | später, falls gebraucht | gleich mitbauen |

## Private Personen

**Das ist die wichtigste Frage.** Die Anleitung rät, lebende Personen als privat zu kennzeichnen. Der KI-Zugang und die Rolle **Ansehen** geben private Personen nie heraus. Gälte das auch hier, fehlten gerade die lebenden Geburtstagskinder.

Vorschlag:

- Beim Anlegen eines Zugangs gibt es das Kästchen **Auch private Personen**. Es ist aus und erklärt, was es bewirkt.
- Von privaten Personen gehen nur Name, Tag, Art des Jahrestags und auf Wunsch das Alter hinaus. Orte, Notizen, Bilder und Angehörige nicht.
- Ein zweites Kästchen **Ohne Alter und Jahr** lässt beides weg, etwa für eine Anzeige im Flur.
- Ist das erste Kästchen aus, nennt die Einstellungsseite, wie viele Jahrestage deshalb fehlen. Die Antwort an das Programm nennt diese Zahl nicht.
- Zu einer Partnerschaft gehören zwei Personen: Ist eine privat, gilt der ganze Hochzeitstag als privat.

## Welche Tage zählen

- **Nur genaue Tage.** `12.3.1950`, `1950-03-12` und `12. März 1950` zählen. „um 1950“, „März 1950“, „vor 12.3.1950“ und Zeiträume zählen nicht.
- **Ohne Jahr** („12. März“) erscheint der Tag nicht, denn dann ist offen, ob die Person noch lebt.
- **Als lebend gilt,** wer keinen Tod, keine Bestattung und keine Einäscherung eingetragen hat und in den letzten 110 Jahren geboren ist. So rechnet auch „Bestand prüfen“.
- **Fehlt bei einer verstorbenen Person der eingetragene Tod,** gratuliert die Liste ihr trotzdem. Vor dem Einrichten lohnt sich deshalb „Bestand prüfen“ mit der Gruppe „Vielleicht noch lebend“.
- **29. Februar:** In Jahren ohne Schalttag erscheint er am 28. Februar.
- **Eigene Zeitrechnungen und Jahre vor Christus** zählen nicht.
- **Heute** richtet sich nach der Zeitzone in `TZ`, ohne Angabe nach `Europe/Berlin`. Container laufen sonst in Weltzeit, und die Liste wechselte ein bis zwei Stunden zu spät.
- Hochzeitstage entfallen, sobald eine Scheidung eingetragen oder die Partnerschaft als beendet gekennzeichnet ist.

## Adressen und Antworten

Alles liegt unter `/lesen/v1/`, getrennt von `/api/`, das nur die eigene Oberfläche benutzt und sich jederzeit ändern darf. An `v1` kommen später höchstens Angaben hinzu; sonst entsteht `v2`.

`GET /lesen/v1/jahrestage`

| Angabe | Bedeutung | Vorgabe |
|---|---|---|
| `arten` | `geburtstag`, `todestag`, `hochzeitstag`, `gedenktag`, `weitere`; mehrere mit Komma | die ersten drei |
| `tage` | wie weit voraus, 0 bis 366; 0 heißt nur heute | 30 |
| `anzahl` | höchstens so viele, 1 bis 500 | 100 |
| `rund` | `1` zeigt nur runde Jahre: 18, alle zehn Jahre, dazu 25 und 75 | aus |

Beispiel mit erfundenen Personen:

```json
{
  "stand": "2027-03-10",
  "jahrestage": [
    {
      "art": "geburtstag",
      "datum": "2027-03-12",
      "inTagen": 2,
      "jahre": 40,
      "rund": true,
      "personen": [{ "id": "6f1c…", "name": "Anna Probe" }],
      "text": "Anna Probe wird 40"
    },
    {
      "art": "hochzeitstag",
      "datum": "2027-03-20",
      "inTagen": 10,
      "jahre": 50,
      "rund": true,
      "personen": [{ "id": "0b7e…", "name": "Eva Probe" }, { "id": "93ad…", "name": "Paul Probe" }],
      "text": "Goldene Hochzeit von Eva und Paul Probe"
    }
  ]
}
```

`text` ist fertig zum Anzeigen oder Vorlesen. Unbekannte Angaben beantwortet der Server mit 400 und einem verständlichen Satz, einen falschen Schlüssel mit 401.

Eine Anzeige in Home Assistant könnte so aussehen; vor der Freigabe wird das an einer echten Installation geprüft:

```yaml
rest:
  - resource: https://stammbaum.example.org/lesen/v1/jahrestage?tage=30
    headers:
      Authorization: !secret stammbaum_schluessel
    scan_interval: 3600
    sensor:
      - name: Nächster Jahrestag
        value_template: "{{ value_json.jahrestage[0].text if value_json.jahrestage else 'keiner' }}"
        json_attributes: [jahrestage]
```

## Zugang

- Unter **Einstellungen → Lesezugänge für Programme** legt man Zugänge an, mit Namen („Home Assistant“), erlaubten Listen und den beiden Kästchen aus [Private Personen](#private-personen). Ab Werk gibt es keinen.
- Der Schlüssel ist zufällig und lang. Er erscheint **nur einmal**; der Server speichert lediglich eine Prüfsumme in `konten.sqlite`.
- Programme senden ihn als `Authorization: Bearer …`. In der Adresse steht er nie, außer beim Kalender.
- Jeder Zugang lässt sich einzeln entfernen und wirkt dann sofort nicht mehr. Die Seite zeigt, wann er zuletzt benutzt wurde.
- Ein Zugang hängt an dem Konto, das ihn angelegt hat. Verliert es die Rolle **Verwalten**, ruht der Zugang. Der Server erfährt das erst bei der nächsten Anmeldung dieses Kontos.
- Cookies des Browsers zählen hier nicht, und Webseiten anderer Herkunft bekommen keine Antwort.
- Fehlversuche werden nicht begrenzt: Der Schlüssel ist zu lang zum Erraten, und hinter einem Reverse Proxy kennt der Server die Internetadresse nicht verlässlich.
- Im Protokoll stehen Ereignis, Zugang und Anzahl, aber keine Namen und kein Schlüssel.
- In der Demo gibt es keine Lesezugänge.

## Kalender zum Abonnieren

`GET /lesen/v1/kalender/<schlüssel>.ics` liefert ganztägige Termine für die nächsten zwölf Monate.

- Kalenderprogramme können meist keinen Kopf `Authorization` senden. Deshalb steht hier ein **eigener Schlüssel in der Adresse**, der nur den Kalender öffnet. Wer die Adresse kennt, sieht die Termine. Die Einstellungsseite sagt das deutlich.
- Der Reverse Proxy schreibt Adressen in sein Zugriffsprotokoll. Für `/lesen/v1/kalender/` sollte er das nicht tun; `compose.swag.yaml` bekommt dafür einen Eintrag.
- Jeder Jahrestag behält seine Kennung. Ändert jemand das Datum im Stammbaum, verschiebt sich der Termin, statt doppelt zu erscheinen.
- Wie oft ein Programm nachsieht, bestimmt es selbst; oft nur alle paar Stunden oder einmal am Tag.
- Mit der Empfehlung zu Nr. 4 holt ein Handy den Kalender nur im Heimnetz oder über VPN. **Google Kalender ruft Adressen aus der Cloud ab und geht damit nicht.** Bei einer Freigabe ins Internet lägen Namen und Geburtstage lebender Personen beim jeweiligen Kalenderanbieter.

## Umsetzung

| Teil | Aufgabe |
|---|---|
| `src/shared/anniversaries.ts` (neu) | reine Berechnung aus Personen, Beziehungen und heutigem Tag; ohne Server prüfbar und auch für die App brauchbar |
| `src/shared/date-check.ts` | liest schon genaue Tage; gibt sie künftig auch heraus |
| `src/server/read-grants.ts` (neu) | Zugänge in `konten.sqlite`, nach dem Muster der KI-Zugänge |
| `src/server/read-api.ts` (neu) | Adressen, Prüfung der Angaben, JSON und Kalender |
| `src/server/tree.ts` | gibt Personen und Beziehungen mit oder ohne private heraus |
| Einstellungen | neuer Bereich, nur auf dem Server und nur für **Verwalten** |
| Unterlagen | `Docker.md` mit Beispiel für Home Assistant, Bedienungsanleitung |

- Der Stammbaum bekommt keinen neuen Aufbau, der Geräteabgleich ändert sich nicht. Nur `konten.sqlite` erhält eine Tabelle.
- Es kommt keine neue Abhängigkeit hinzu; das Kalenderformat ist einfacher Text.
- **Rückweg:** Eine ältere Version beachtet die neue Tabelle nicht. Die Zugänge ruhen dort und gelten nach dem nächsten Update wieder. Wer sie nicht mehr will, entfernt sie vorher.

**Zu prüfen:** Jahreswechsel, 29. Februar, Zeitzone um Mitternacht, private Personen in jeder Liste und bei Paaren, geschiedene und verwitwete Paare, entfernte Personen, entzogene Rolle, falscher Schlüssel, Kalender im Handy und in Home Assistant.

## Etappen

| Etappe | Inhalt | Aufwand |
|---|---|---|
| 1 | Jahrestage als JSON und Kalender, Zugänge, Einstellungsseite | mittel |
| 2 | Seite „Jahrestage“ in der App, auch auf dem Desktop und Handy | klein, die Berechnung gibt es dann schon |
| 3 | Personen suchen und lesen über `/lesen/v1/personen` | mittel, nur bei Bedarf |

Vorschlag: Etappe 1 kommt nach der Version 2.6.0, damit deren Prüfung nicht von vorn beginnt.

## Nicht vorgesehen

- Schreiben über diese Schnittstelle
- E-Mails oder Benachrichtigungen vom Server; das kann Home Assistant mit den Daten selbst
- Lesezugänge für Besucher mit gemeinsamem Passwort
