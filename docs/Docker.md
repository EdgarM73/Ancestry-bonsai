# Ancestry Bonsai mit Docker

Stand: Version 2.2.0. Demo und Installation mit Anmeldung über Pocket ID laufen als Container auf einem NAS. Die [Demo](https://ancestry-demo.akkaya.info) ist seit dem 26.12.2026 auch aus dem Internet erreichbar. **Für die Installation mit echten Daten ist aus dem Internet nur der [Lesezugang mit Passwort](#lesezugang-mit-passwort) eingerichtet; die Anmeldung mit Konto von dort ist nicht geprüft** ([Prüfungen](Testdokumentation.md#docker-version-21)).

Mit Docker läuft Ancestry Bonsai auf einem eigenen Server und wird im Browser benutzt. Alle, die sich anmelden dürfen, arbeiten am selben Stammbaum.

## Unterschiede zur Desktop-App

| | Desktop-App | Docker |
|---|---|---|
| Zugang | wer den Computer benutzt | Anmeldung über Pocket ID oder einen anderen Dienst mit OpenID Connect |
| Einstellungen | je Stammbaum | je Konto |
| Bilder | vom eigenen Computer | nur aus einem Ordner, den der Betreiber einbindet; kein Hochladen |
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

4. Den Reverse Proxy auf Port 8080 des Containers leiten. Der Server spricht nur HTTP; die Verschlüsselung übernimmt der Proxy.

Der erste Start legt einen leeren Stammbaum an.

### Einstellungen

| Name | Bedeutung | Vorgabe |
|---|---|---|
| `ORIGIN` | Adresse im Browser. Stimmt sie nicht, lehnt der Server Anfragen ab. | `http://localhost:8080` |
| `GUEST_ORIGIN` | Zweite Adresse, über die nur der [Lesezugang mit Passwort](#lesezugang-mit-passwort) geht, ab 2.2.0 | aus |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Anmeldedienst. Fehlt etwas, startet der Server nicht. | – |
| `OIDC_SCOPES` | Angefragte Angaben. Die E-Mail-Adresse braucht die App nicht. Wer den Wert selbst setzt und Rollen benutzt, muss die Gruppen mit anfragen. | `openid profile`, mit Rollen zusätzlich `groups` |
| `ROLE_ADMIN_GROUP`, `ROLE_EDITOR_GROUP`, `ROLE_VIEWER_GROUP` | Gruppen beim Anmeldedienst für [Rollen](#rollen), ab 2.2.0 | aus: Jedes Konto darf alles |
| `DATA_DIR` | Datenordner | `/var/lib/ancestry-bonsai` |
| `LISTEN_ADDRESS`, `PORT` | Adresse und Port im Container; `*` nimmt IPv4 und IPv6 an | `*`, `8080` |
| `LOG_LEVEL` | `all`, `errors` oder `off`; Ausgabe mit `docker compose logs` | `all` |
| `BACKUP_DIR` | Ordner für eine Sicherung je Tag, die letzten 14 bleiben | aus |
| `SYNC_DIR` | Ordner für den Geräteabgleich, zum Beispiel eine eingebundene Freigabe; er muss bestehen | `abgleich` im Datenordner |
| `MEDIA_DIR` | Ordner mit Bildern, am besten schreibgeschützt eingebunden | aus |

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
3. Für jede Desktop-App auf dem Server unter **Desktop-Apps verbinden** einen Verbindungscode anlegen. In der App unter **Einstellungen → Geräteabgleich** einfügen, **Mit Server verbinden** drücken und das Kennwort eingeben. Mit einer Freigabe wählt man stattdessen den Ordner.
4. Liegt der gültige Stammbaum in der Desktop-App, diese zuerst verbinden und dort das Kennwort festlegen. Danach auf dem Server **Abgleich einrichten** und **Server verbinden**.

**Bisher ein Abgleich über OneDrive oder Google Drive:** Zuerst alle Geräte abgleichen. Dann auf jedem den Abgleich beenden, ein Gerät mit dem Server verbinden und dort neu einrichten, danach die anderen verbinden.

### Freigabe

```bash
SYNC_FOLDER=/srv/abgleich docker compose -f compose.yaml -f compose.abgleich.yaml up -d
```

Hinter SWAG kommt `compose.abgleich.yaml` als dritte Datei dazu. Der Benutzer 1000 und die Benutzer der Freigabe müssen dort gegenseitig Dateien lesen und schreiben können. Der Server gibt seine Dateien dafür für alle frei; ihr Inhalt ist verschlüsselt.

### Sicherheit

- Ein Verbindungscode öffnet nur den Ordner mit den verschlüsselten Dateien, nicht die Oberfläche. Zum Lesen braucht man zusätzlich das Kennwort. Wer den Code hat, kann die Dateien aber löschen.
- Der Server speichert vom Code nur einen Prüfwert. Zugänge lassen sich einzeln widerrufen. **Sie gelten unabhängig von der Anmeldung:** Wem der Zugang beim Anmeldedienst entzogen wird, dessen Geräte müssen Sie hier eigens widerrufen.
- Der Schlüssel des Abgleichs liegt im Datenordner des Servers (`geraeteabgleich.json`), neben dem ebenfalls unverschlüsselten Stammbaum. Schützen Sie diesen Ordner und seine Sicherungen.
- Die Webadresse muss mit `https://` beginnen.

## Wer darf was

- Wer sich beim Anmeldedienst für diese Anwendung anmelden darf, bekommt beim ersten Mal automatisch ein Konto.
- **Ohne eingestellte Rollen darf jedes Konto alles sehen und ändern**, auch private Personen, und den ganzen Stammbaum wiederherstellen oder herunterladen.
- Eine Anmeldung gilt sieben Tage. Wem der Zugang beim Anmeldedienst entzogen wird, kommt spätestens danach nicht mehr hinein. Sofort geht es so: Container anhalten, `konten.sqlite` samt `-wal` und `-shm` aus dem Datenordner entfernen, Container starten. Alle müssen sich dann neu anmelden; ihre Einstellungen gehen verloren, der Stammbaum nicht.
- Gespeichert werden je Konto nur Kennung, Name und Einstellungen. Im Protokoll stehen keine Namen.

### Rollen

Ab Version 2.2.0 lassen sich drei Rollen über Gruppen beim Anmeldedienst vergeben:

| | Ansehen | Bearbeiten | Verwalten |
|---|---|---|---|
| Stammbaum, Personen, Quellen und Bilder ansehen | ohne private Personen | ja, **auch private** | ja, **auch private** |
| Personen, Beziehungen, Quellen und Medien ändern, löschen und wiederherstellen; Widersprüche entscheiden | – | ja | ja |
| GEDCOM importieren und exportieren, Sicherung herunterladen und wiederherstellen | – | – | ja |
| Geräteabgleich einrichten, Desktop-Apps verbinden und trennen | – | – | ja |
| [Lesezugang mit Passwort](#lesezugang-mit-passwort) einrichten | – | – | ja |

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
- Zugänge von Desktop-Apps gelten unabhängig von der Rolle. Trennen Sie diese eigens.
- Kommt niemand mehr hinein, stimmt meist ein Gruppenname nicht. Im Protokoll steht dann `no-role` und ob der Anmeldedienst überhaupt Gruppen nennt.
- Bei **Ansehen** schickt der Server private Personen gar nicht erst an den Browser, ebenso wenig ihre Beziehungen und Belege, Bilder, auf denen sie vermerkt sind, sowie Quellen und Bilder ohne sichtbare Verknüpfung.

> **Vor dem Freigeben:** Kennzeichnen Sie lebende Personen als privat und sehen Sie Notizen durch. Steht der Name einer privaten Person in der Notiz einer anderen oder in einem Bildtitel, erkennt der Server das nicht. Das gilt auch später: Neu angelegte, importierte oder abgeglichene Personen sind sofort sichtbar, wenn sie nicht als privat gekennzeichnet sind.

### Lesezugang mit Passwort

Für Verwandte ohne Konto beim Anmeldedienst, ab Version 2.2.0. Sie öffnen `<ORIGIN>/ansehen`, geben ein gemeinsames Passwort ein und haben dann dieselben Rechte wie mit der Rolle **Ansehen**, nur ohne eigene Einstellungen. Das geht auch ohne eingestellte Rollen; dann darf jedes Konto das Passwort festlegen.

- **Einrichten:** im Browser unter **Einstellungen → Lesezugang mit Passwort**. Ab Werk ist er aus.
- **Ändern oder ausschalten** meldet alle Besucher sofort ab. Einzelne lassen sich nicht aussperren, und wer hineinsah, ist nicht erkennbar. Brauchen Sie das, geben Sie den Leuten Konten mit der Rolle **Ansehen**.
- Der Server speichert nur einen Prüfwert des Passworts. Eine Anmeldung gilt sieben Tage.
- Nach 20 Fehlversuchen in einer Viertelstunde nimmt der Server vorübergehend von niemandem mehr ein Passwort an. Schon angemeldete Besucher und die Anmeldung mit Konto sind davon nicht betroffen.
- Der Server ist dort erreichbar, wo er es vorher war. Nur im Heimnetz erreichbar heißt: Auch Besucher müssen im Heimnetz sein.

**Eigene Adresse für Besucher:** Mit `GUEST_ORIGIN` bekommt der Lesezugang eine zweite Adresse, zum Beispiel `https://familie.example.org`. So kann er aus dem Internet erreichbar sein, während die Adresse aus `ORIGIN` im Heimnetz bleibt.

- Über die zweite Adresse geht nur das Ansehen mit Passwort. Anmeldung mit Konto, Änderungen und Geräteabgleich gibt es dort nicht. Unter `ORIGIN` bleibt alles wie bisher.
- Beide Adressen führen zum selben Container und müssen beide mit `https://` beginnen. Der Reverse Proxy muss den Namen aus dem Browser als `Host` weitergeben; daran erkennt der Server die Adresse.
- Leiten Sie von außen nur diesen Namen weiter und begrenzen Sie dort die Anfragen je Internetadresse. Nehmen Sie ein langes Passwort: Wer es kennt, sieht alle nicht privaten Personen.

Ändern zwei Personen gleichzeitig etwas, lehnt der Server die spätere Änderung zunächst ab und weist darauf hin. Ein zweiter Versuch übernimmt nur, was dort geändert wurde; bei derselben Angabe gilt die spätere.

## Daten und Updates

Alles liegt im Volume `ancestry-bonsai-data`: `ancestry-bonsai.sqlite` mit dem Stammbaum, `konten.sqlite` mit den Konten und `abgleich` mit den Dateien des Geräteabgleichs. Es bleibt bei Neustart und Update erhalten. Vor einer Änderung des Datenbankaufbaus legt der Server dort selbst eine Sicherung ab.

Ein Volume schützt nicht vor einem defekten Datenträger. Sichern Sie es zusätzlich oder setzen Sie `BACKUP_DIR` auf einen eigens eingebundenen Ordner.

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

Für [Rollen](#rollen) kommen `ROLE_ADMIN_GROUP`, `ROLE_EDITOR_GROUP` und `ROLE_VIEWER_GROUP` dazu.

## Demo mit Mittelerde

```bash
docker compose -f compose.demo.yaml up -d
```

Danach zeigt `http://localhost:8081` den Stammbaum aus Mittelerde mit 257 erfundenen Personen. Die Demo ist von der eigentlichen Installation getrennt: eigener Container, kein Volume, keine Anmeldung. Bei jedem Neustart steht wieder der Anfangsstand da.

Jeder Besucher arbeitet auf seiner eigenen Kopie. Sie verschwindet nach einer Stunde ohne Nutzung.

Hinter SWAG mit dem Mod `swag-auto-proxy` kommt `compose.demo.swag.yaml` dazu. Die Demo hat dann keinen eigenen Port, sondern nur den Namen im Heimnetz:

```bash
DEMO_HOST=ancestry-demo.example.org SWAG_NETWORK=swag \
  docker compose -f compose.demo.yaml -f compose.demo.swag.yaml up -d
```

Ohne Docker startet sie zum Ausprobieren mit Node.js 22 oder neuer:

```bash
npm run build:server
DEMO=1 DEMO_FILE=test/beispiele/mittelerde.ged node out-server/main.mjs
```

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
