# Ancestry Bonsai mit Docker

Stand: Version 2.15.0. Die Installation mit Anmeldung über Pocket ID läuft als Container auf einem NAS. Die öffentliche [Demo](https://ancestry-demo.akkaya.info) läuft seit dem 30.12.2026 [bei Render](#demo-bei-render), vorher ebenfalls auf dem NAS. **Für die Installation mit echten Daten ist aus dem Internet nur der [Lesezugang mit Passwort](#lesezugang-mit-passwort) eingerichtet; die Anmeldung mit Konto von dort ist nicht geprüft** ([Prüfungen](Testdokumentation.md#docker-version-21)).

Mit Docker läuft Ancestry Bonsai auf einem eigenen Server und wird im Browser benutzt. Alle, die sich anmelden dürfen, arbeiten am selben Stammbaum.

## Unterschiede zur Desktop-App

| | Desktop-App | Docker |
|---|---|---|
| Zugang | wer den Computer benutzt | Anmeldung über Pocket ID oder einen anderen Dienst mit OpenID Connect |
| Einstellungen | je Stammbaum | je Konto |
| Bilder | vom eigenen Computer | aus einem Ordner, den der Betreiber einbindet, dazu neue Fotos aus der Android-App und im Browser hochgeladene Bilder |
| Geräteabgleich | ja | ja, der Server nimmt als ein weiteres Gerät teil ([Anleitung](#abgleich-mit-desktop-apps)) |
| Import, Export, Sicherung, Zusammenführen | ja | ja, als Hochladen und Herunterladen |

Eine Sicherung (`.abk`) aus der Desktop-App ab Version 2.0.0 lässt sich mit Docker wiederherstellen und umgekehrt. So zieht ein vorhandener Stammbaum um. Der Bestand auf dem Server wird dabei ersetzt. Sollen Server und Desktop-App danach denselben Stand behalten, richten Sie den [Abgleich](#abgleich-mit-desktop-apps) ein.

## Einrichten

1. Beim Anmeldedienst einen Client anlegen. Die Rückkehradresse ist `<ORIGIN>/login/oidc/callback`, zum Beispiel `https://stammbaum.example.org/login/oidc/callback`. **In Pocket ID die Gruppen festlegen, die sich anmelden dürfen.**
2. `.env.example` nach `.env` kopieren und ausfüllen. Die Datei enthält das Geheimnis des Clients und gehört nicht ins Git.
3. Starten:

```bash
docker compose up -d
```

4. Den Reverse Proxy auf Port 8080 des Containers leiten. Der Server spricht nur HTTP; die Verschlüsselung übernimmt der Proxy. Für Fotos und hochgeladene Bilder muss er Anfragen bis 21 MB durchlassen; nginx lässt ohne eigene Angabe nur 1 MB zu, dort also `client_max_body_size 21m;`.

Der erste Start legt einen leeren Stammbaum an.

### Einstellungen

| Name | Bedeutung | Vorgabe |
|---|---|---|
| `ORIGIN` | Adresse im Browser. Stimmt sie nicht, lehnt der Server Anfragen ab. | `http://localhost:8080` |
| `GUEST_ORIGIN` | Zweite Adresse, über die nur der [Lesezugang mit Passwort](#lesezugang-mit-passwort) geht, ab 2.2.0 | aus |
| `AI_ORIGIN` | Adresse, unter der KI-Programme den Server erreichen, siehe [KI-Zugang](#ki-zugang); ab 2.3.0 | wie `ORIGIN` |
| `AI_REDIRECT_URIS` | Weitere erlaubte Rückkehradressen von KI-Programmen, vollständig mit `https://` und durch Komma getrennt; ab 2.3.0 | aus: nur Claude und Programme auf dem eigenen Computer |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Anmeldedienst. Fehlt etwas, startet der Server nicht. | – |
| `OIDC_SCOPES` | Angefragte Angaben. Die E-Mail-Adresse braucht die App nicht. Wer den Wert selbst setzt und Rollen benutzt, muss die Gruppen mit anfragen. | `openid profile`, mit Rollen zusätzlich `groups` |
| `ROLE_ADMIN_GROUP`, `ROLE_EDITOR_GROUP`, `ROLE_VIEWER_GROUP` | Gruppen beim Anmeldedienst für [Rollen](#rollen), ab 2.2.0 | aus: Jedes Konto darf alles |
| `DATA_DIR` | Datenordner | `/var/lib/ancestry-bonsai` |
| `LISTEN_ADDRESS`, `PORT` | Adresse und Port im Container; `*` nimmt IPv4 und IPv6 an | `*`, `8080` |
| `LOG_LEVEL` | `all`, `errors` oder `off`; Ausgabe mit `docker compose logs` | `all` |
| `TZ` | Zeitzone, nach der die [Lesezugänge](#lesezugänge-für-programme) den heutigen Tag bestimmen. Eine unbekannte hält den Start auf. | `Europe/Berlin` |
| `BACKUP_DIR` | Ordner für eine Sicherung je Tag samt [Bildern](#daten-und-updates), die letzten 14 bleiben | aus |
| `SYNC_DIR` | Ordner für den Geräteabgleich, zum Beispiel eine eingebundene Freigabe; er muss bestehen | `abgleich` im Datenordner |
| `MEDIA_DIR` | Ordner mit Bildern, am besten schreibgeschützt eingebunden; verbundene Android-Apps bekommen sie verschlüsselt | aus |

## Abgleich mit Desktop-Apps

Server und Desktop-Apps können denselben Stammbaum aktuell halten. Jede Desktop-App behält ihren vollständigen Bestand und arbeitet auch ohne Verbindung weiter. Der Server nimmt wie ein weiteres Gerät teil und übernimmt fremde Änderungen von selbst.

**Es gibt immer einen gemeinsamen Ort für alle Geräte.** Er lässt sich auf zwei Wegen erreichen, auch gemischt:

| | Im Container | In einer Freigabe |
|---|---|---|
| Wo die Dateien liegen | im Datenordner des Servers | in einem Ordner, etwa auf dem NAS |
| Einstellung | keine | `compose.abgleich.yaml` und `SYNC_FOLDER` |
| Desktop-App über die Webadresse | ja, ab 2.1.0 | ja, ab 2.1.0 |
| Desktop-App über den Ordner | nein | ja, ab 2.0.0 |

Ein Ordner in **OneDrive oder Google Drive** geht nur, wenn ihn der Rechner mit Docker selbst als Ordner hat, zum Beispiel über ein Programm, das ihn dort abgleicht. Das ist nicht geprüft. Sonst wechseln die Geräte zum Ort des Servers.

### Einrichten

1. Überlegen, welcher Stammbaum gelten soll. Er wird die Grundlage; **die anderen werden ersetzt**, nach einer Sicherung.
2. Liegt er auf dem Server: dort unter **Einstellungen → Geräteabgleich** auf **Abgleich einrichten** drücken und ein Kennwort festlegen.
3. Für jede Desktop-App auf dem Server unter **Geräte verbinden** (bis Version 2.2.0: „Desktop-Apps verbinden“) einen Verbindungscode anlegen. In der App unter **Einstellungen → Geräteabgleich** einfügen, **Mit Server verbinden** drücken und das Kennwort eingeben. Mit einer Freigabe wählt man stattdessen den Ordner. Für die Android-App nach 2.2.0 legt man stattdessen einen **QR-Code** an und scannt ihn dort; das Kennwort ist dann nicht nötig.
4. Liegt der gültige Stammbaum in der Desktop-App, diese zuerst verbinden und dort das Kennwort festlegen. Danach auf dem Server **Abgleich einrichten** und **Server verbinden**.

**Bisher ein Abgleich über OneDrive oder Google Drive:** Zuerst alle Geräte abgleichen. Dann auf jedem den Abgleich beenden, ein Gerät mit dem Server verbinden und dort neu einrichten, danach die anderen verbinden.

### Freigabe

```bash
SYNC_FOLDER=/srv/abgleich docker compose -f compose.yaml -f compose.abgleich.yaml up -d
```

Hinter SWAG kommt `compose.abgleich.yaml` als dritte Datei dazu. Der Benutzer 1000 und die Benutzer der Freigabe müssen dort gegenseitig Dateien lesen und schreiben können. Der Server gibt seine Dateien dafür für alle frei; ihr Inhalt ist verschlüsselt.

### Sicherheit

- Ein Verbindungscode öffnet nur den Ordner mit den verschlüsselten Dateien, nicht die Oberfläche. Zum Lesen braucht man zusätzlich das Kennwort. Wer den Code hat, kann die Dateien aber löschen.
- Ein **QR-Code** für die Android-App ersetzt auch das Kennwort. Wer ihn zuerst einlöst, hat den ganzen Stammbaum. Er gilt deshalb nur einmal und zehn Minuten; zeigen Sie ihn niemandem.
- Der Server speichert vom Code nur einen Prüfwert. Zugänge lassen sich einzeln widerrufen. **Sie gelten unabhängig von der Anmeldung:** Wem der Zugang beim Anmeldedienst entzogen wird, dessen Geräte müssen Sie hier eigens widerrufen.
- Der Schlüssel des Abgleichs liegt im Datenordner des Servers (`geraeteabgleich.json`), neben dem ebenfalls unverschlüsselten Stammbaum. Schützen Sie diesen Ordner und seine Sicherungen.
- Die Webadresse muss mit `https://` beginnen.

## Wer darf was

- Wer sich beim Anmeldedienst für diese Anwendung anmelden darf, bekommt beim ersten Mal automatisch ein Konto.
- **Ohne eingestellte Rollen darf jedes Konto alles sehen und ändern**, auch private Personen, und den ganzen Stammbaum wiederherstellen oder herunterladen.
- Eine Anmeldung gilt sieben Tage. Wem der Zugang beim Anmeldedienst entzogen wird, kommt spätestens danach nicht mehr hinein. Sofort geht es mit [**Überall abmelden**](#konten) in der Kontenliste. Wer beim Anmeldedienst noch berechtigt ist, kann sich danach neu anmelden; sperren Sie deshalb zuerst dort.
- Je Konto gespeichert werden Kennung, Name, Einstellungen, die zuletzt bekannte Rolle und der Zeitpunkt der letzten Anmeldung. Im Protokoll stehen keine Namen.

### Konten

Unter **Einstellungen → Konten** sieht, wer verwaltet, alle Konten mit Herkunft (Anmeldedienst oder Einladung), Rolle, letzter Anmeldung oder Benutzung sowie der Zahl verbundener Geräte, KI-Verbindungen und Lesezugänge.

- **Überall abmelden** beendet alle Anmeldungen im Browser und alle KI-Verbindungen des Kontos und macht offene QR-Codes für Geräte ungültig. Beim eigenen Konto bleibt der benutzte Browser angemeldet.
- Hat das Konto verbundene Geräte, fragt eine zweite Rückfrage, ob auch sie getrennt werden. Ein getrenntes Gerät behält den Stammbaum, der schon darauf liegt.
- [Lesezugänge für Programme](#lesezugänge-für-programme) bleiben bestehen.
- Abmelden sperrt niemanden aus, der sich beim Anmeldedienst anmelden darf. Eingeladene brauchen danach eine neue Einladung.
- Besucher mit dem gemeinsamen Passwort haben kein Konto und stehen nicht in der Liste.

### Rollen

Ab Version 2.2.0 lassen sich drei Rollen über Gruppen beim Anmeldedienst vergeben:

| | Ansehen | Bearbeiten | Verwalten |
|---|---|---|---|
| Stammbaum, Personen, Quellen und Bilder ansehen | ohne private Personen | ja, **auch private** | ja, **auch private** |
| Personen, Beziehungen, Quellen und Medien ändern, löschen und wiederherstellen; Widersprüche entscheiden | – | ja | ja |
| GEDCOM importieren und exportieren, Sicherung herunterladen und wiederherstellen | – | – | ja |
| Geräteabgleich einrichten, Geräte verbinden und trennen | – | – | ja |
| [Lesezugang mit Passwort](#lesezugang-mit-passwort) einrichten, [Verwandte einladen](#einladungen) | – | – | ja |
| Eigene [KI-Programme](#ki-zugang) verbinden und trennen; die KI liest nie private Personen | ja | ja | ja |
| KI-Zugang ein- und ausschalten, Verbindungen aller Konten sehen und trennen | – | – | ja |
| [Lesezugänge für Programme](#lesezugänge-für-programme) anlegen und entfernen | – | – | ja |
| [Alle Konten](#konten) sehen und überall abmelden | – | – | ja |

1. Beim Anmeldedienst je Rolle eine Gruppe anlegen, zum Beispiel `stammbaum_verwalten`, `stammbaum_bearbeiten` und `stammbaum_ansehen`, und sie für die Anwendung erlauben. In Pocket ID geht das beim Client. **Es zählt dort das Feld „Name“, nicht der Anzeigename;** Bindestriche werden darin zu Unterstrichen.
2. Sich selbst in die Gruppe zum Verwalten aufnehmen, die anderen in die passende.
3. Die Namen genau so einstellen und den Server neu starten:

```ini
ROLE_ADMIN_GROUP=stammbaum_verwalten
ROLE_EDITOR_GROUP=stammbaum_bearbeiten
ROLE_VIEWER_GROUP=stammbaum_ansehen
```

Nur `ROLE_ADMIN_GROUP` ist dabei Pflicht.

- **Danach müssen sich alle neu anmelden.** Konten, Einstellungen und Stammbaum bleiben. Dasselbe gilt, wenn Sie die Namen später ändern.
- Wer in keiner der Gruppen ist, bekommt keinen Zugang. Wer in mehreren ist, hat die mit den meisten Rechten.
- Der Server erfährt die Gruppen nur bei der Anmeldung. **Eine entzogene Rolle wirkt erst bei der nächsten, spätestens nach sieben Tagen.**
- Zugänge von Desktop-Apps und Handys gelten unabhängig von der Rolle. Trennen Sie diese eigens.
- Kommt niemand mehr hinein, stimmt meist ein Gruppenname nicht. Im Protokoll steht dann `no-role` und ob der Anmeldedienst überhaupt Gruppen nennt.
- Bei **Ansehen** schickt der Server private Personen gar nicht erst an den Browser, ebenso wenig ihre Beziehungen und Belege, Bilder, auf denen sie vermerkt sind, sowie Quellen und Bilder ohne sichtbare Verknüpfung.

> **Vor dem Freigeben:** Kennzeichnen Sie lebende Personen als privat, mehrere auf einmal unter **Bestand prüfen**; der Baum kann für Besucher dadurch in Teile zerfallen. Sehen Sie auch Notizen durch. Steht der Name einer privaten Person in der Notiz einer anderen oder in einem Bildtitel, erkennt der Server das nicht. Das gilt auch später: Neu angelegte, importierte oder abgeglichene Personen sind sofort sichtbar, wenn sie nicht als privat gekennzeichnet sind.

### Lesezugang mit Passwort

Für Verwandte ohne Konto beim Anmeldedienst, ab Version 2.2.0. Sie öffnen `<ORIGIN>/ansehen`, geben ein gemeinsames Passwort ein und haben dann dieselben Rechte wie mit der Rolle **Ansehen**, nur ohne eigene Einstellungen. Das geht auch ohne eingestellte Rollen; dann darf jedes Konto das Passwort festlegen.

- **Einrichten:** im Browser unter **Einstellungen → Lesezugang mit Passwort**. Ab Werk ist er aus.
- **Ändern oder ausschalten** meldet alle Besucher sofort ab. Einzelne lassen sich nicht aussperren, und wer hineinsah, ist nicht erkennbar. Brauchen Sie das, geben Sie den Leuten Konten mit der Rolle **Ansehen**.
- Der Server speichert nur einen Prüfwert des Passworts. Eine Anmeldung gilt sieben Tage.
- Nach 20 Fehlversuchen in einer Viertelstunde nimmt der Server vorübergehend von niemandem mehr ein Passwort an. Schon angemeldete Besucher und die Anmeldung mit Konto sind davon nicht betroffen.
- Der Server ist dort erreichbar, wo er es vorher war. Nur im Heimnetz erreichbar heißt: Auch Besucher müssen im Heimnetz sein.

**Eigene Adresse für Besucher:** Mit `GUEST_ORIGIN` bekommt der Lesezugang eine zweite Adresse, zum Beispiel `https://familie.example.org`. So kann er aus dem Internet erreichbar sein, während die Adresse aus `ORIGIN` im Heimnetz bleibt.

- Über die zweite Adresse geht im Browser nur das Ansehen, mit Passwort oder Einladung. Anmeldung mit Konto, Änderungen und Geräteabgleich gibt es dort nicht. Tragen Sie dieselbe Adresse auch als `AI_ORIGIN` ein, kommen die Pfade für den [KI-Zugang](#ki-zugang) dazu. Unter `ORIGIN` bleibt alles wie bisher.
- Beide Adressen führen zum selben Container und müssen beide mit `https://` beginnen. Der Reverse Proxy muss den Namen aus dem Browser als `Host` weitergeben; daran erkennt der Server die Adresse.
- Leiten Sie von außen nur diesen Namen weiter und begrenzen Sie dort die Anfragen je Internetadresse. Nehmen Sie ein langes Passwort: Wer es kennt, sieht alle nicht privaten Personen.

### Einladungen

Für Verwandte und Bekannte, die ein eigenes Konto bekommen sollen, aber keines beim Anmeldedienst haben, ab Version 2.3.0. Unter **Einstellungen → Konten** einen Namen eingeben, **Ansehen** oder **Bearbeiten** wählen und den QR-Code zeigen oder den Link schicken.

- Eine Einladung gilt einmal und sieben Tage. Danach bleibt der Browser angemeldet, solange er mindestens einmal im Jahr benutzt wird.
- **Entfernen** in der Liste meldet die Person sofort überall ab. Für ein neues Gerät gibt es dort eine neue Einladung für dasselbe Konto.
- Diese Konten hängen nicht an Gruppen und Anmeldedienst. Wer dort gesperrt wird, bleibt hier angemeldet, bis Sie den Zugang entfernen.
- **Bearbeiten** zeigt auch private Personen.
- Mit `GUEST_ORIGIN` führen Einladungen zum Ansehen über diese Adresse, zum Bearbeiten immer über `ORIGIN`. Lässt der Reverse Proxy außen nur bestimmte Pfade zu, muss `/einladung/` dazukommen.
- **Wer den Link einer offenen Einladung kennt, kann sie annehmen.** Der Reverse Proxy soll `/einladung/` deshalb in kein Protokoll schreiben, bei nginx mit `access_log off;` und `error_log /dev/null crit;`. `compose.swag.yaml` bringt das für `ORIGIN` mit; einen eigenen Eintrag für `GUEST_ORIGIN` ergänzen Sie selbst. Bis einschließlich Version 2.10.0 steht der Code außerdem als Herkunft (`Referer`) bei den nächsten Aufrufen im Protokoll.

### KI-Zugang

KI-Programme wie Claude im Web, auf dem Handy oder Claude Code können Personen suchen und lesen, ab Version 2.3.0. Ändern können sie nichts. Ab Werk ist der Zugang aus.

> **Vor dem Einschalten:** Was die KI liest, geht an ihren Anbieter. Kennzeichnen Sie lebende Personen als privat; diese bekommt sie in keiner Rolle. Namen in Notizen anderer Personen erkennt der Server nicht.

1. `AI_ORIGIN` einstellen, zum Beispiel `https://familie.example.org`. Sie muss mit `https://` beginnen und darf dieselbe sein wie `GUEST_ORIGIN`. Ohne Angabe gilt `ORIGIN`.
2. Unter **Einstellungen → KI-Zugang** auf **Einschalten** drücken.
3. Die dort angezeigte Adresse im KI-Programm eintragen und im Browser **Erlauben** drücken ([Anleitung](Bedienungsanleitung.md#mit-einer-ki-lesen)).

**Aus dem Internet:** Claude im Web und auf dem Handy greift aus der Cloud des Anbieters zu, auch wenn Sie zu Hause sind. Dafür müssen genau diese Pfade unter `AI_ORIGIN` von außen erreichbar sein:

| Pfad | Zweck |
|---|---|
| `/mcp` | Suchen und Lesen, bis 5 MB je Anfrage |
| `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server` | Angaben zur Anmeldung |
| `/oauth/register`, `/oauth/token`, `/oauth/revoke` | Programm anmelden, Zugang holen und beenden |

`/oauth/authorize` ist die Seite zum Erlauben. **Sie gibt es nur unter `ORIGIN` und sie gehört nicht nach außen.** Bleibt `ORIGIN` im Heimnetz, verbindet man neue Programme nur dort; danach arbeiten sie von überall.

Beim Reverse Proxy ist zu beachten:

- **`Host` unverändert weitergeben.** Daran erkennt der Server, was unter welcher Adresse erlaubt ist.
- **401 ist bei diesen Pfaden normal.** Sperren wie fail2ban, die 401 als Angriff zählen, brauchen dafür eine Ausnahme oder ein eigenes Zugriffsprotokoll.
- **Weiterleitungen von `/oauth/authorize` nicht umschreiben.** SWAG macht aus `http://` sonst `https://`, und Programme auf dem eigenen Computer bekommen keine Antwort. Bei nginx hilft dort `proxy_redirect off;`; `compose.swag.yaml` bringt das schon mit.
- **Anfragen je Internetadresse begrenzen,** denn Programme dürfen sich ohne Anmeldung vorstellen. Der Server behält davon höchstens 100 ohne Verbindung, jedes höchstens einen Tag.
- Den Kopf `Authorization` nicht ins Zugriffsprotokoll schreiben, ebenso wenig die Angaben hinter `?`.

**Was gilt:**

- Jede Verbindung gehört zu einem Konto und folgt dessen Rolle. Mit **Ansehen** liest die KI dasselbe wie im Browser, mit den anderen Rollen alles außer privaten Personen.
- Wer sich 30 Tage nicht im Browser angemeldet hat, dessen Verbindungen ruhen bis zur nächsten Anmeldung. Dasselbe gilt nach geänderten Gruppen. Eingeladene Konten sind von den 30 Tagen ausgenommen.
- Verliert ein Konto beim Anmeldedienst seine Gruppe, erfährt der Server das erst bei der nächsten Anmeldung. **Soll die KI sofort nichts mehr lesen, trennen Sie die Verbindung.**
- **Ausschalten** wirkt sofort für alle. Die Verbindungen ruhen dann nur.
- Besucher mit gemeinsamem Passwort und die Demo haben keinen KI-Zugang.
- `konten.sqlite` enthält von den Zugängen nur Prüfsummen. Im Protokoll stehen Ereignisse (`"module":"ai"`), aber keine Namen und keine Suchtexte.
- Bevor Sie zu einer älteren Version zurückkehren, trennen Sie alle Verbindungen. Die ältere kennt sie nicht: Wem dort der Zugang entzogen wird, dessen KI könnte nach dem nächsten Update sonst noch bis zu 30 Tage weiterlesen.

Ändern zwei Personen gleichzeitig etwas, lehnt der Server die spätere Änderung zunächst ab und weist darauf hin. Ein zweiter Versuch übernimmt nur, was dort geändert wurde; bei derselben Angabe gilt die spätere.

### Lesezugänge für Programme

Home Assistant, eigene Skripte und Kalenderprogramme können die nächsten Geburtstage, Todestage und Hochzeitstage lesen. Ändern können sie nichts. Ab Werk gibt es keinen Zugang.

> **Nicht ins Internet freigeben.** Die Listen enthalten Namen und Geburtstage lebender Personen. Der Server beantwortet sie nur unter `ORIGIN`, nie unter `GUEST_ORIGIN` oder einer eigenen `AI_ORIGIN`. Google Kalender ruft Adressen aus der Cloud ab und geht deshalb nicht; ein Handy braucht das Heimnetz oder ein VPN.

1. Unter **Einstellungen → Lesezugänge für Programme** einen Namen eingeben und die Verwendung wählen: **Programm (JSON)** oder **Kalender zum Abonnieren**.
2. Die Jahrestage auswählen. Lebende Personen, die Sie als privat gekennzeichnet haben, erscheinen nur mit **Auch private Personen**.
3. **Zugang anlegen** drücken und Schlüssel oder Adresse gleich übernehmen. Sie sind nur jetzt zu sehen.

**Abfragen mit einem Programm:**

```bash
curl -H "Authorization: Bearer <Schlüssel>" "https://stammbaum.example.org/lesen/v1/jahrestage?tage=14"
```

| Angabe | Bedeutung | Vorgabe |
|---|---|---|
| `arten` | `geburtstag`, `todestag`, `hochzeitstag`, `gedenktag`, `weitere`; mehrere mit Komma | die ersten drei, soweit freigegeben |
| `tage` | wie weit voraus, 0 bis 366; 0 heißt nur heute | 30 |
| `anzahl` | höchstens so viele, 1 bis 500 | 100 |
| `rund` | `1` zeigt nur runde Jahre: alle zehn Jahre, 25 und 75, beim Geburtstag auch 18 | aus |

```json
{
  "stand": "2027-03-10",
  "jahrestage": [
    {
      "art": "geburtstag", "datum": "2027-03-12", "inTagen": 2, "jahre": 40, "rund": true,
      "personen": [{ "id": "6f1c…", "name": "Anna Probe" }],
      "text": "Anna Probe wird 40"
    }
  ]
}
```

Bei **Ohne Alter und Jahr** fehlen `jahre` und `rund`, und `rund=1` ist nicht möglich. In späteren Versionen können Angaben hinzukommen; die vorhandenen behalten unter `/lesen/v1/` ihre Bedeutung.

| Antwort | Bedeutung |
|---|---|
| 400 | Eine Angabe stimmt nicht; der Text nennt den Grund |
| 401 | Schlüssel fehlt, ist falsch oder wurde entfernt |
| 403 | Zugang ruht, oder die Art ist nicht freigegeben |
| 404 | Kalenderadresse gilt nicht mehr, oder die Anfrage kam nicht über `ORIGIN`. Der Reverse Proxy muss `Host` unverändert weitergeben, bei einem eigenen Port samt Port |
| 500 | Der Server konnte den Stammbaum nicht lesen; Näheres steht in seinem Protokoll |

**Home Assistant als Sensor,** Beispiel für `configuration.yaml`, geprüft mit 2026.12.4. In `secrets.yaml` steht `stammbaum_schluessel: "Bearer <Schlüssel>"`:

```yaml
rest:
  - resource: https://stammbaum.example.org/lesen/v1/jahrestage?tage=30
    headers:
      Authorization: !secret stammbaum_schluessel
    scan_interval: 3600
    sensor:
      - name: Nächster Jahrestag
        availability: "{{ value_json is defined and value_json.jahrestage is defined }}"
        value_template: "{{ value_json.jahrestage[0].text if value_json.jahrestage else 'keiner' }}"
        json_attributes: [jahrestage]
```

Der Sensor zeigt den nächsten Jahrestag, sein Attribut `jahrestage` die ganze Liste. Ohne die Zeile `availability` stünde dort auch dann „keiner“, wenn der Zugang entfernt ist oder ruht. Nach dem ersten Eintragen von `rest:` Home Assistant neu starten.

**Home Assistant als Kalender:** Einen Zugang mit der Verwendung **Kalender zum Abonnieren** anlegen und die Adresse in Home Assistant unter **Einstellungen → Geräte & Dienste** bei der Integration **Externer Kalender** (Remote Calendar) eintragen. YAML ist dafür nicht nötig.

**Kalender:** Die Adresse im Kalenderprogramm abonnieren. Sie enthält ganztägige Termine für zwölf Monate. Wie oft das Programm nachsieht, bestimmt es selbst. Ändert sich ein Datum im Stammbaum, verschiebt sich der Termin.

**Was gilt:**

- **Wer die Kalenderadresse kennt, sieht die Termine.** Der Reverse Proxy soll `/lesen/v1/kalender/` deshalb in kein Protokoll schreiben, bei nginx mit `access_log off;` und `error_log /dev/null crit;`. `compose.swag.yaml` bringt das mit.
- **Die Kalenderadresse immer mit `https://` eintragen,** nicht mit `http://` oder `webcal://`. Sonst fragt das Programm womöglich zuerst unverschlüsselt an. SWAG leitet dann zwar weiter, schreibt die Adresse samt Schlüssel aber ins Zugriffsprotokoll. Ist das passiert, entfernen Sie den Zugang und legen einen neuen an.
- Sperren wie fail2ban zählen 401 als Angriff. Entfernen Sie einen Zugang, stellen Sie auch das Programm ab, sonst sperrt es sich womöglich selbst aus.
- **Entfernen** wirkt sofort. Was ein Programm schon gelesen hat, bleibt dort.
- Verliert ein Konto die Rolle **Verwalten**, ruhen seine Zugänge. Auch wenn Sie die Gruppen der Rollen einführen oder ändern, ruhen sie, bis sich das Konto neu anmeldet. Der Server erfährt das erst bei der nächsten Anmeldung dieses Kontos. **Soll ein Zugang sofort enden, entfernen Sie ihn.**
- `konten.sqlite` enthält von den Schlüsseln nur Prüfsummen. Im Protokoll stehen Ereignisse (`"module":"read"`), aber keine Namen und keine Schlüssel.
- Eine ältere Version kennt die Zugänge nicht; sie ruhen dort und gelten nach dem nächsten Update wieder. Wer das nicht will, entfernt sie vorher.

## Daten und Updates

Alles liegt im Volume `ancestry-bonsai-data`: `ancestry-bonsai.sqlite` mit dem Stammbaum, `konten.sqlite` mit den Konten, `abgleich` mit den Dateien des Geräteabgleichs, dazu `fotos` mit neuen Fotos aus der Android-App und im Browser hochgeladenen Bildern. Nach dem Wiederherstellen einer Sicherung kommt vielleicht `Wiederhergestellte Bilder` hinzu. Das Volume bleibt bei Neustart und Update erhalten. Vor einer Änderung des Datenbankaufbaus legt der Server dort selbst eine Sicherung ab.

**Update auf 2.10.0:** Diese Version stellt die Datenbank um; 2.9.0 startet danach mit diesen Daten nicht mehr. Kopieren Sie vorher bei angehaltenem Server den ganzen Datenordner. Für einen Rückweg brauchen Sie diese Kopie und das alte Image zusammen. Aktualisieren Sie verbundene Geräte [am selben Tag](Installation.md#von-290-oder-älter-umsteigen).

Ein Volume schützt nicht vor einem defekten Datenträger. Sichern Sie es zusätzlich oder setzen Sie `BACKUP_DIR` auf einen eigens eingebundenen Ordner.

Mit `BACKUP_DIR` legt der Server jeden Tag eine Sicherung ab. In den Ordner `Ancestry Bonsai Bilder` daneben kopiert er alle Bilder aus `MEDIA_DIR` und `fotos`, die im Stammbaum vorkommen, jedes nur einmal. Planen Sie dafür so viel Platz ein, wie diese Bilder belegen. Der Server löscht dort keine Bilder, auch wenn sie im Stammbaum nicht mehr vorkommen. Reicht der Platz nicht, entsteht die Sicherung des Stammbaums trotzdem, solange sie noch hineinpasst; das Protokoll nennt den Fehler.

So stellen Sie nach einem Ausfall den Stammbaum und die Bilder wieder her:

1. Den Server mit einem leeren Datenordner und demselben `BACKUP_DIR` starten.
2. Im Browser unter **Sicherung** eine `.abk`-Datei aus diesem Ordner wiederherstellen. Fehlende Bilder holt der Server danach selbst; bei vielen dauert das etwas. Startet er dabei neu, macht er danach weiter.

**Nicht in der Sicherung** sind Konten und Zugänge. Danach neu einrichten:

- [Einladungen](#einladungen) für Verwandte ohne Konto beim Anmeldedienst; alle anderen melden sich wie gewohnt an
- den [Lesezugang mit Passwort](#lesezugang-mit-passwort)
- die [Lesezugänge für Programme](#lesezugänge-für-programme) samt Kalendern, denn die alten Schlüssel gelten nicht mehr
- den [KI-Zugang](#ki-zugang) und seine Verbindungen
- den Geräteabgleich und die verbundenen Geräte

Wer das vermeiden will, sichert zusätzlich den ganzen Datenordner bei angehaltenem Server. Diese Kopie wie den Stammbaum selbst schützen.

Ohne `BACKUP_DIR` kommt nur der Stammbaum zurück. Auch eine im Browser heruntergeladene Sicherung enthält keine Bilder; sichern Sie dann `fotos` und den Ordner aus `MEDIA_DIR` eigens.

Wird statt des Volumes ein Ordner des Rechners eingebunden, muss er dem Benutzer mit der Nummer 1000 gehören.

## Hinter SWAG, zum Beispiel mit Komodo

`compose.swag.yaml` ergänzt `compose.yaml` für SWAG mit dem Mod `swag-auto-proxy`: kein eigener Port, Daten in einem Ordner des Rechners und eine tägliche Sicherung in den Ordner daneben.

1. Ordner anlegen: `<APP_DATA>/data`, `<APP_DATA>/sicherungen` und `<APP_DATA>/bilder`. Die ersten beiden gehören dem Benutzer 1000, die Bilder muss er nur lesen können. Liegen die Bilder schon woanders, nennt `APP_BILDER` diesen Ordner; der Server ändert darin nichts.
2. In Pocket ID einen Client anlegen, mit der Rückkehradresse `https://<APP_HOST>/login/oidc/callback` und den erlaubten Gruppen. Meldet Pocket ID später „You are not allowed to access this service“, fehlt dem Konto eine dieser Gruppen.
3. In Komodo unter Settings → Variables zwei geheime Variablen anlegen: `ANCESTRY_OIDC_CLIENT_ID` und `ANCESTRY_OIDC_CLIENT_SECRET`.
4. Einen Stack mit `compose.yaml` und `compose.swag.yaml` anlegen, „Run Build“ an, „Auto Pull“ aus. Umgebung:

```ini
APP_HOST=ancestry.example.org
APP_DATA=/srv/ancestry
SWAG_NETWORK=swag
OIDC_ISSUER=https://id.example.org
OIDC_CLIENT_ID=[[ANCESTRY_OIDC_CLIENT_ID]]
OIDC_CLIENT_SECRET=[[ANCESTRY_OIDC_CLIENT_SECRET]]
```

Für [Rollen](#rollen) kommen `ROLE_ADMIN_GROUP`, `ROLE_EDITOR_GROUP` und `ROLE_VIEWER_GROUP` dazu, für den [KI-Zugang](#ki-zugang) `AI_ORIGIN`, für die [Lesezugänge](#lesezugänge-für-programme) außerhalb Mitteleuropas `APP_TZ`, zum Beispiel `Europe/London`. `TZ` wirkt hier nicht, denn Komodo benutzt es für sich selbst.

## Demo

```bash
docker compose -f compose.demo.yaml up -d
```

Danach zeigt `http://localhost:8081` den Stammbaum aus Mittelerde mit 257 erfundenen Personen. Oben auf jeder Seite lässt sich zu Star Wars (45 Personen) oder Game of Thrones (174 Personen) wechseln. Die Demo ist von der eigentlichen Installation getrennt: eigener Container, kein Volume, keine Anmeldung. Bei jedem Neustart steht wieder der Anfangsstand da.

Jeder Besucher arbeitet auf seiner eigenen Kopie. Sie verschwindet nach einer Stunde ohne Nutzung. Beim Wechsel des Stammbaums beginnt eine frische Kopie; hat der Besucher etwas geändert, fragt die Demo vorher nach. Die Wahl merkt sich der Browser einen Tag lang.

Hinter SWAG mit dem Mod `swag-auto-proxy` kommt `compose.demo.swag.yaml` dazu. Die Demo hat dann keinen eigenen Port, sondern nur den Namen im Heimnetz:

```bash
DEMO_HOST=ancestry-demo.example.org SWAG_NETWORK=swag \
  docker compose -f compose.demo.yaml -f compose.demo.swag.yaml up -d
```

Ohne Docker startet sie zum Ausprobieren mit Node.js 22 oder neuer:

```bash
npm run build:server
DEMO=1 DEMO_FILE=test/beispiele/mittelerde.ged,test/beispiele/star-wars.ged node out-server/main.mjs
```

`DEMO_FILE` nennt eine oder mehrere GEDCOM-Dateien, durch Kommas getrennt; die erste erscheint zu Beginn. Bei nur einer entfällt die Auswahl.

### Demo im Internet

Fremde Besucher sehen nichts voneinander: Jeder Browser bekommt über ein Cookie seine eigene Kopie. Die Demo selbst nimmt höchstens 25 Besucher gleichzeitig an, Dateien bis 1 MB und je Kopie eine Datenbank bis 4 MB. Sicherungen lassen sich dort nicht einspielen, und Suchmaschinen sollen sie nicht aufnehmen. Anfragen je Adresse muss der äußerste Proxy begrenzen, denn nur er kennt die Besucher. Beispiel für SWAG vor einem Rathole-Tunnel:

```nginx
limit_req_zone $binary_remote_addr zone=ancestry_demo:1m rate=10r/s;
limit_conn_zone $binary_remote_addr zone=ancestry_demo_conn:1m;

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name ancestry-demo.example.org;
    include /config/nginx/ssl.conf;

    client_max_body_size 1m;
    limit_req zone=ancestry_demo burst=60 nodelay;
    limit_conn ancestry_demo_conn 20;
    limit_req_status 429;
    limit_conn_status 429;

    location / {
        include /config/nginx/proxy.conf;
        include /config/nginx/resolver.conf;
        set $upstream_app rathole;
        set $upstream_port 9010;
        proxy_pass http://$upstream_app:$upstream_port;
    }
}
```

Der Tunnel zeigt direkt auf den Container der Demo (`ancestry-demo:8080`), nie auf den mit dem echten Stammbaum.

### Demo bei Render

Ohne eigenen Server läuft die Demo auch bei [Render](https://render.com) im kostenlosen Tarif, gebaut aus dem öffentlichen GitHub-Projekt:

1. **New → Web Service → Public Git Repository**, dort die Adresse des GitHub-Projekts eintragen.
2. Als Tarif **Free** wählen; vorausgewählt ist ein bezahlter. Region zum Beispiel Frankfurt.
3. Zwei Umgebungsvariablen setzen: `DEMO` mit `1` und `ORIGIN` mit der öffentlichen Adresse, etwa `https://ancestry-demo.example.org`.
4. Unter **Advanced** als **Health Check Path** `/health` eintragen.
5. Für eine eigene Adresse diese unter **Custom Domains** eintragen und beim DNS-Anbieter einen CNAME auf die `onrender.com`-Adresse des Dienstes anlegen.

Zu beachten (Stand 30.12.2026):

- **Keine Zahlungskarte hinterlegen.** Ohne Karte hält Render die Demo laut Dokumentation bis zum Monatsende an, wenn die 5 GB Datenverkehr verbraucht sind; mit Karte wird mehr berechnet.
- Nach 15 Minuten ohne Besuch schläft die Demo ein, und die Kopien der Besucher sind weg. Beim nächsten Aufruf dauerte das Aufwachen in einer Messung 13 Sekunden; Render nennt 50 Sekunden oder mehr.
- Neue Fassungen baut Render bei einem nur über seine Adresse verbundenen Projekt nicht von selbst: **Manual Deploy** anklicken.
- Anfragen je Adresse begrenzt hier niemand, anders als mit dem Proxy oben.
