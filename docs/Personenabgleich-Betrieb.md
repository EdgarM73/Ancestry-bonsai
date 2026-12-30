# Personenabgleich betreiben

Zwei Dienste vergleichen Personen aus fremden Stammbäumen, ohne sie lesen zu können. Wie das funktioniert und was es nicht leistet, steht im [Konzept](Konzept-Personenabgleich.md).

**Stand 28.12.2026:** Beide Dienste laufen im Probebetrieb im Heimnetz, hinter SWAG und mit Komodo, noch ohne Teilnehmer. Der ganze Ablauf ist dort mit den beiden gemischten Beispielstammbäumen geprüft. Von außen sind sie nicht erreichbar. Einladungen nimmt die Desktop-App ab Version 2.3.0 unter „Einstellungen → Personenabgleich“ an.

- [Die beiden Dienste](#die-beiden-dienste)
- [Einrichten](#einrichten)
- [Hinter SWAG, zum Beispiel mit Komodo](#hinter-swag-zum-beispiel-mit-komodo)
- [Einladen und entfernen](#einladen-und-entfernen)
- [Verwaltungsseiten](#verwaltungsseiten)
- [Sichern](#sichern)
- [Einstellungen](#einstellungen)
- [Schlüssel oder Regeln wechseln](#schlüssel-oder-regeln-wechseln)
- [Schnittstelle](#schnittstelle)

## Die beiden Dienste

| | Schlüsseldienst | Austauschserver |
|---|---|---|
| Aufgabe | rechnet den geheimen Schlüssel ein | vergleicht Kennzeichen, vermittelt Kontakt |
| Speichert | Schlüssel, Zugänge, Verbrauch je Tag | Zugänge, Kennzeichen, Treffer, Kontaktangaben nach Zustimmung |
| Name in Compose | `schluessel` | `austausch` |

Beide haben eigene Zugänge, Daten und Netze. **Wer Schlüssel und Kennzeichen zugleich hat, kann häufige Namen und Daten durch Ausprobieren ermitteln.** Im eingeladenen Kreis trifft das auf den Betreiber zu. Das müssen Eingeladene vorher wissen.

## Einrichten

1. In `.env` die Adressen eintragen, unter denen die Dienste von außen erreichbar sind:

   ```ini
   SCHLUESSEL_ORIGIN=https://schluessel.example.org
   AUSTAUSCH_ORIGIN=https://abgleich.example.org
   ```

2. Den Schlüsseldienst starten. Er legt beim ersten Mal seinen Schlüssel an:

   ```sh
   docker compose -f compose.personenabgleich.yaml up -d schluessel
   ```

3. Den öffentlichen Schlüssel ausgeben und als `AUSTAUSCH_PUBLIC_KEY` in `.env` eintragen:

   ```sh
   docker compose -f compose.personenabgleich.yaml exec schluessel node main.mjs schluessel oeffentlich
   ```

4. Den Austauschserver starten:

   ```sh
   docker compose -f compose.personenabgleich.yaml up -d austausch
   ```

Die Dienste sind nur auf dem Rechner selbst erreichbar (Ports 8091 und 8092). Davor gehört ein Reverse Proxy mit https. Er muss Anfragen bis 11 MB durchlassen und dem Austauschserver mindestens 60 Sekunden Zeit geben.

## Hinter SWAG, zum Beispiel mit Komodo

Mit `compose.personenabgleich.swag.yaml` als zweiter Datei entfallen die Ports. Statt der Adressen werden diese Werte gebraucht:

| Name | Bedeutung |
|---|---|
| `SCHLUESSEL_HOST`, `AUSTAUSCH_HOST` | Hostnamen ohne `https://` |
| `SCHLUESSEL_DATA`, `AUSTAUSCH_DATA` | bestehende Ordner, die dem Benutzer 1000 gehören |
| `AUSTAUSCH_PUBLIC_KEY` | wie oben |
| `SWAG_NETWORK` | Name des Netzes von SWAG |

Komodo startet beide Dienste zusammen. Beim ersten Mal startet der Austauschserver deshalb immer wieder neu und meldet „PUBLIC_KEY fehlt“. Dann den öffentlichen Schlüssel wie oben ausgeben, eintragen und den Stack erneut ausrollen.

Den Ordner des Schlüsseldienstes nicht unter den des Austauschservers legen und nicht im selben Auftrag sichern. Sichert ein Auftrag einen ganzen Ordner mit allen Diensten, gehören die Daten des Austauschservers an eine Stelle außerhalb davon. Über das Netz von SWAG erreichen sich beide Container; ohne Zugang nützt das nichts.

## Einladen und entfernen

Jede Person braucht je eine Einladung von beiden Diensten, entweder über die [Verwaltungsseiten](#verwaltungsseiten) oder mit diesen Befehlen:

```sh
docker compose -f compose.personenabgleich.yaml exec schluessel node main.mjs schluessel einladen "Anna"
docker compose -f compose.personenabgleich.yaml exec austausch node main.mjs austausch einladen "Anna"
```

Die Ausgabe erscheint nur einmal; gespeichert wird ein Prüfwert. Die Einladung zum Schlüsseldienst enthält auch dessen öffentlichen Schlüssel. **Beide Einladungen persönlich oder über einen vertrauenswürdigen Weg weitergeben:** Wer sie austauscht, könnte einen eigenen Schlüssel unterschieben.

`liste` zeigt die Zugänge mit Nummer, `entfernen <Nummer>` löscht einen Zugang. Beim Austauschserver verschwinden damit auch Kennzeichen, Treffer und Kontaktangaben.

Bekommt jemand eine neue Einladung zum Austauschserver, vorher den alten Zugang entfernen. Sonst findet der Abgleich dessen eigenen Stammbaum.

## Verwaltungsseiten

Jeder Dienst kann eine eigene Seite zum Einladen, Auflisten und Entfernen anbieten. Eine gemeinsame gibt es nicht, weil sie Zugriff auf beide Dienste bräuchte. Ohne `SCHLUESSEL_ADMIN_ORIGIN` und `AUSTAUSCH_ADMIN_ORIGIN` sind die Seiten aus. Im Probebetrieb laufen sie seit 28.12.2026 mit Pocket ID und SWAG, nur im Heimnetz.

1. Beim Anmeldedienst eine Gruppe nur für Betreiber anlegen und je Seite einen eigenen Client mit Geheimnis. Rückkehradresse ist die Adresse der Seite mit `/login/oidc/callback`.
2. In `.env` eintragen:

   | Name | Bedeutung |
   |---|---|
   | `ABGLEICH_OIDC_ISSUER` | Adresse des Anmeldedienstes |
   | `ABGLEICH_ADMIN_GROUP` | Gruppe der Betreiber; ohne sie startet der Dienst nicht |
   | `SCHLUESSEL_ADMIN_ORIGIN`, `AUSTAUSCH_ADMIN_ORIGIN` | Adressen der Seiten, verschieden von denen der Dienste |
   | `SCHLUESSEL_OIDC_CLIENT_ID`, `SCHLUESSEL_OIDC_CLIENT_SECRET` | Client des Schlüsseldienstes |
   | `AUSTAUSCH_OIDC_CLIENT_ID`, `AUSTAUSCH_OIDC_CLIENT_SECRET` | Client des Austauschservers |
   | `SCHLUESSEL_ADMIN_PORT`, `AUSTAUSCH_ADMIN_PORT` | Ports auf dem Rechner, Vorgabe 8093 und 8094 |

3. Im Reverse Proxy je eine Adresse auf den Anschluss der Verwaltung leiten. Im Container ist das 8081, der Dienst selbst hat 8080. Der Hostname muss unverändert ankommen (`Host`). Bei SWAG braucht das eine eigene Datei je Seite, weil die Angaben in Compose nur den Dienst selbst abdecken.

   Beispiel für SWAG, hier für das Heimnetz `192.168.1.0/24`:

   ```nginx
   server {
       listen 443 ssl;
       listen [::]:443 ssl;
       server_name schluessel-verwaltung.example.org;
       include /config/nginx/ssl.conf;

       allow 192.168.1.0/24;
       deny all;

       location / {
           include /config/nginx/proxy.conf;
           include /config/nginx/resolver.conf;
           set $upstream_app abgleich-schluessel;
           proxy_pass http://$upstream_app:8081;
       }
   }
   ```

   Nur das eigene Heimnetz erlauben, nicht pauschal alle privaten Adressen: Zugriffe über einen Tunnel wie Rathole kommen aus dem Netz von Docker und sähen sonst wie eigene aus.

**Die Verwaltung nicht ins Internet leiten.** Der eigene Anschluss verhindert, dass sie mit dem Dienst nach außen gelangt, ersetzt aber keine Beschränkung auf das Heimnetz im Proxy.

Eine Anmeldung gilt acht Stunden und endet auch mit einem Neustart des Dienstes. Wird jemand aus der Gruppe entfernt, wirkt das erst bei der nächsten Anmeldung; ein Neustart beendet alle sofort.

## Sichern

- **Schlüsseldienst:** `schluessel.json` einmal nach dem ersten Start sichern, getrennt vom Austauschserver, zum Beispiel im Passwortmanager. Ohne diese Datei startet der Dienst nicht mehr. Ein neuer Schlüssel hieße, dass alle neu hochladen.
- **Austauschserver:** Eine Sicherung ist nicht nötig. Geht der Bestand verloren, laden alle neu hoch; nur Zugänge und Zustimmungen sind neu anzulegen. Jede Sicherung enthält Kennzeichen, auch bereits gelöschte.

## Einstellungen

| Name in `.env` | Vorgabe | Bedeutung |
|---|---|---|
| `SCHLUESSEL_QUOTA` | 150000 | Merkmale je Zugang in 30 Tagen. 5.000 Personen brauchen beim ersten Mal gut 90.000. Niedriger schützt besser vor dem Ausprobieren. Zweimal vollständig reicht es dafür nicht: Die App bewahrt ermittelte Kennzeichen auf und fragt nur neue Merkmale an. |
| `AUSTAUSCH_MAX_ENTRIES` | 10000 | Personen je Zugang |
| `AUSTAUSCH_UPLOADS_PER_DAY` | 20 | So oft darf ein Zugang am Tag hochladen |
| `SCHLUESSEL_PORT`, `AUSTAUSCH_PORT` | 8091, 8092 | Ports auf dem Rechner |

Gemessen mit drei erfundenen Beständen zu je 5.000 Personen: 69 MB Datenbank, 8 bis 11 Sekunden für ein erstes Hochladen, unter einer Sekunde für ein unverändertes. Während des Hochladens warten andere Anfragen.

Im Probebetrieb auf dem NAS dauerten 842 Merkmale 5 Sekunden, also etwa 6 Millisekunden je Merkmal. 5.000 Einträge waren in 8 Sekunden hochgeladen. Danach belegte der Schlüsseldienst 44 MB und der Austauschserver 90 MB Arbeitsspeicher.

## Schlüssel oder Regeln wechseln

Kennzeichen passen nur zusammen, wenn Schlüssel und Regeln gleich sind. Ändert sich eines davon, startet der Austauschserver nicht mehr und verlangt das Leeren:

1. Austauschserver anhalten.
2. Bei einem neuen Schlüssel `AUSTAUSCH_PUBLIC_KEY` ändern.
3. Alte Kennzeichen, Treffer und Zustimmungen löschen:

   ```sh
   docker compose -f compose.personenabgleich.yaml run --rm austausch austausch leeren
   ```

4. Austauschserver starten. Alle laden neu hoch, bei einem neuen Schlüssel mit neuer Einladung zum Schlüsseldienst.

So geht auch der Wechsel zu einem anderen Betreiber des Schlüsseldienstes, der vor der [Öffnung](Konzept-Personenabgleich.md#entscheidungen) nötig ist.

## Schnittstelle

Jede Anfrage braucht `Authorization: Bearer <Zugang>`. Die Seite des Geräts steht in [person-match-remote.ts](../src/shared/person-match-remote.ts).

| Dienst | Anfrage | Wirkung |
|---|---|---|
| Schlüssel | `POST /v1/auswerten` | bis zu 256 verblindete Werte auswerten |
| Schlüssel | `GET /v1/kontingent` | verbleibende Merkmale |
| Austausch | `PUT /v1/eintraege` | eigenen Bestand ersetzen |
| Austausch | `DELETE /v1/eintraege` | eigenen Bestand, Treffer und Zustimmungen löschen |
| Austausch | `GET /v1/treffer` | Treffer ab sechs gleichen Kennzeichen, mit `?alle=1` auch schwächere |
| Austausch | `GET /v1/kontakte` | Zustimmungen und freigegebene Kontaktangaben |
| Austausch | `POST /v1/kontakte` | Kontakt erlauben oder zurückziehen |
| beide | `GET /health` | Zustand, ohne Zugang |

Die Dienste verschicken keine Nachrichten. Benachrichtigt wird, wer nachfragt; die App tut das stündlich, solange sie geöffnet ist.
