# Konzept: KI-Zugang (MCP) auf dem Server

**Status: Entwurf vom 29.12.2026, am selben Tag freigegeben. Der Versuch (Etappe 0) ist abgeschlossen: Claude im Web nimmt die Bestätigungsseite im Heimnetz an. Etappe 1 (Verbinden und Lesen) ist nach ihrem [Plan](Plan-KI-Zugang-Etappe-1.md) gebaut, seit 2.3.0 enthalten und [geprüft](Testdokumentation.md#ki-zugang-des-servers-etappe-1), am 30.12.2026 auch auf dem echten Server mit Claude im Web. Noch nicht geprüft ist, ob eine Verbindung mit Claude im Web nach mehr als einer Stunde ohne neues Anmelden weiterläuft. Die weiteren Etappen fehlen.**

Ziel: KI-Programme arbeiten direkt mit dem Stammbaum auf dem Server, ohne laufende Desktop-App. Das gilt für Programme auf dem eigenen Computer und für Claude im Web und auf dem Handy. Was eine KI darf, richtet sich nach der Rolle des Kontos und nach dem, was dessen Besitzer erlaubt hat.

- [Ablauf](#ablauf)
- [Entscheidungen](#entscheidungen)
- [Rechte](#rechte)
- [Adressen](#adressen)
- [Anmeldung mit OAuth](#anmeldung-mit-oauth)
- [Bestätigungsseite](#bestätigungsseite)
- [Verbindungen und Rollen](#verbindungen-und-rollen)
- [Vorschläge](#vorschläge)
- [Direktes Ändern](#direktes-ändern)
- [Technischer Aufbau](#technischer-aufbau)
- [Betrieb hinter einem Reverse Proxy](#betrieb-hinter-einem-reverse-proxy)
- [Etappen](#etappen)
- [Grenzen und Nicht-Ziele](#grenzen-und-nicht-ziele)

## Ablauf

1. **Verwalten** schaltet unter **Einstellungen → KI-Zugang** den Zugang für den Server ein. Ab Werk ist er aus.
2. Im KI-Programm trägt man die dort angezeigte Adresse ein, zum Beispiel `https://familie.example.org/mcp`.
3. Der Browser öffnet die Bestätigungsseite im Heimnetz. Man meldet sich wie gewohnt an, wählt die Rechte und bestätigt.
4. Danach arbeitet die KI von überall mit dem Stammbaum. Das Heimnetz ist nur zum Verbinden, zum Prüfen von Vorschlägen und für die regelmäßige Anmeldung nötig.

## Entscheidungen

Vom Auftraggeber am 29.12.2026 entschieden:

| Frage | Entscheidung | Verworfen |
|---|---|---|
| Was darf die KI? | **lesen, vorschlagen und ändern**, passend zu den drei Rollen | nur lesen |
| Von wo? | **auch Claude im Web und auf dem Handy**, also öffentlich erreichbar | nur Programme im Heimnetz |
| Wie meldet sich das Programm an? | **OAuth im Stammbaum-Server** | fester Schlüssel je Konto: weniger Code, aber dauerhaft gültig und beim KI-Anbieter gespeichert; Pocket ID direkt: eingeladene Konten gibt es dort nicht |
| Wo bestätigt man? | **im Heimnetz**, die Anmeldung mit Konto bleibt damit aus dem Internet | öffentliche Bestätigungsseite |

Vorgeschlagen und mit dem Entwurf am 29.12.2026 freigegeben:

| Frage | Vorschlag | Grund |
|---|---|---|
| Dürfen Bearbeiter eigene Vorschläge bestätigen, obwohl Import nur **Verwalten** darf? | ja | Ein Vorschlag ist in der Größe begrenzt, nennt jede Person einzeln und enthält nur, was sie auch von Hand anlegen dürften |
| Wie lange wirkt eine Verbindung ohne neue Anmeldung? | 30 Tage | Der Server erfährt eine entzogene Rolle nur bei der Anmeldung |
| Sieht die KI private Personen? | nein, in keiner Rolle | wie in der Desktop-App |

## Rechte

| Aufgabe | Ansehen | Bearbeiten | Verwalten |
|---|---|---|---|
| Suchen und lesen | ja | ja | ja |
| Vorschlagen | – | ja | ja |
| Vorschläge bestätigen oder verwerfen | – | eigene | alle |
| Direkt ändern und löschen | – | wenn erlaubt | wenn erlaubt |
| Verbindungen sehen und trennen | eigene | eigene | alle |
| KI-Zugang des Servers ein- und ausschalten | – | – | ja |

Es gilt immer das Kleinste aus drei Angaben: Schalter des Servers, aktuelle Rolle, Erlaubnis der Verbindung. Der Server prüft das bei jedem Aufruf. Werkzeuge ohne Recht fehlen in der Liste und werden zusätzlich beim Aufruf abgelehnt.

Besucher mit dem gemeinsamen Passwort und die Demo bekommen keinen KI-Zugang. Ohne eingestellte Gruppen darf wie bisher jedes Konto alles.

## Adressen

Neue Einstellung `AI_ORIGIN`: die Adresse, unter der KI-Programme den Server erreichen.

| Aufbau | Verhalten |
|---|---|
| `AI_ORIGIN` fehlt | Es gilt `ORIGIN`. Der Zugang geht nur von dort, wo diese Adresse erreichbar ist |
| `AI_ORIGIN` = `GUEST_ORIGIN` | Die Besucheradresse bekommt zusätzlich die Pfade unten. Alles andere bleibt dort beim Ansehen |
| `AI_ORIGIN` ist eine eigene Adresse | Dort gibt es nur die Pfade unten |

`AI_ORIGIN` muss mit `https://` beginnen, außer auf dem eigenen Computer. Alle Programme nutzen dieselbe Adresse, auch im Heimnetz, denn OAuth bindet den Zugang genau an sie.

| Pfad | Adresse | Zweck |
|---|---|---|
| `/mcp` | `AI_ORIGIN` | Werkzeuge |
| `/.well-known/oauth-protected-resource/mcp` | `AI_ORIGIN` | nennt den zuständigen Anmeldeserver |
| `/.well-known/oauth-authorization-server` | `AI_ORIGIN` | nennt die Adressen für die Anmeldung |
| `/oauth/register`, `/oauth/token`, `/oauth/revoke` | `AI_ORIGIN` | Programm anmelden, Zugang holen, erneuern und beenden |
| `/oauth/authorize` | nur `ORIGIN` | Bestätigungsseite im Browser |

Ist der KI-Zugang ausgeschaltet, antworten alle diese Pfade mit 404.

**Bisherige Zusage ändert sich:** Bisher ließ die Besucheradresse nur Ansehen zu. Ist sie zugleich `AI_ORIGIN`, sind darüber mit gültigem Zugang auch Änderungen möglich, aber nur über `/mcp`. Browser-Anfragen unter `/api/` bleiben dort unverändert auf das Ansehen beschränkt. Anzupassen sind die Kommentare in `server.ts` und `config.ts`, `Docker.md`, `Konzept-Rollen.md` und die Tests zur zweiten Adresse.

## Anmeldung mit OAuth

- Authorization Code Flow mit PKCE, nur `S256`. Andere Verfahren lehnt der Server ab.
- `issuer` ist `AI_ORIGIN`, `resource` ist genau `AI_ORIGIN` + `/mcp`. Eine andere `resource` wird abgelehnt.
- Ohne gültigen Zugang antwortet `/mcp` mit 401 und dem Verweis auf die Angaben oben (`WWW-Authenticate: Bearer resource_metadata="…"`).
- Programme melden sich selbst an (Dynamic Client Registration), ohne Client-Geheimnis. Client ID Metadata Documents bietet der Server nicht an, denn dafür müsste er fremde Adressen abrufen.
- **Erlaubte Rückkehradressen:** genau `https://claude.ai/api/mcp/auth_callback` sowie `http://localhost` und `http://127.0.0.1` mit beliebigem Port. Weitere HTTPS-Adressen trägt der Betreiber in `AI_REDIRECT_URIS` ein. Der Server vergleicht sie vollständig; nur beim eigenen Computer zählt der Port nicht.
- Angemeldete Programme ohne Verbindung löscht der Server nach einem Tag. Höchstens 100 dürfen gleichzeitig warten.

| Wert | Gültig |
|---|---|
| Offene Bestätigung | 10 Minuten |
| Code nach der Bestätigung | 60 Sekunden, einmal |
| Zugang (Access Token) | 1 Stunde |
| Erneuerung (Refresh Token) | 90 Tage ohne Benutzung, bei jeder Benutzung ausgetauscht |

Alle Werte sind zufällig (32 Byte); gespeichert werden nur Prüfsummen. Sie öffnen ausschließlich `/mcp`, weder den Browserzugang noch den Geräteabgleich.

**Austausch der Erneuerung:** Geht eine Antwort unterwegs verloren, kennt das Programm nur den alten Wert. Dieser gilt deshalb noch 60 Sekunden. Wird er später benutzt, trennt der Server die Verbindung, denn dann hat ihn vermutlich jemand kopiert.

## Bestätigungsseite

```text
Ancestry Bonsai

„Claude“ möchte auf Ihren Stammbaum zugreifen.
Zurück geht es zu: claude.ai
Angemeldet als: Erika Beispiel (Bearbeiten)

[x] Personen suchen und lesen (immer dabei)
[x] Neue Personen vorschlagen, Sie prüfen vor dem Speichern
[ ] Direkt ändern und löschen, ohne Prüfung

Was die KI liest, geht an deren Anbieter. Als privat
gekennzeichnete Personen bekommt sie nicht.

[Erlauben]  [Ablehnen]
```

- **Direkt ändern** ist nie vorausgewählt, egal was das Programm anfragt. Rechte, die die Rolle nicht hergibt, fehlen.
- Der Name des Programms kommt aus der offenen Anmeldung und kann gelogen sein. Er wird gekürzt und als Text ausgegeben, nie als HTML. Verlässlich ist nur die Rückkehradresse; deshalb steht sie immer da.
- Bei unbekanntem Programm oder falscher Rückkehradresse zeigt der Server einen Fehler und leitet nirgendwohin weiter.
- Wer nicht angemeldet ist, meldet sich zuerst an und kehrt danach auf diese Seite zurück. Die offene Anfrage liegt dafür auf dem Server und ist über ein Cookie an den Browser gebunden.
- Bestätigt wird nur per POST von der eigenen Seite, gebunden an Konto und offene Anfrage.
- Chromium wendet `form-action` auch auf die Weiterleitung nach einem Formular an. Die Regel dieser einen Antwort muss deshalb zusätzlich den geprüften Ursprung der Rückkehradresse nennen. Am 29.12.2026 im Versuch bestätigt.

## Verbindungen und Rollen

Jede Bestätigung legt eine Verbindung an: Konto, Name des Programms, Rechte, angelegt am, zuletzt benutzt am. **Einstellungen → KI-Zugang** zeigt sie. Dort lassen sich Vorschlagen und direktes Ändern jederzeit umschalten; das wirkt ab dem nächsten Aufruf, ohne neu zu verbinden. **Trennen** wirkt sofort.

Bei Konten vom Anmeldedienst steht die Rolle bisher nur in der Browser-Anmeldung, die nach sieben Tagen endet. Das Konto merkt sich künftig zusätzlich die Rolle, die geltenden Gruppen und den Zeitpunkt der letzten Anmeldung:

| Ereignis | Folge für die Verbindungen |
|---|---|
| Anmeldung mit anderer Rolle | gilt sofort |
| Anmeldung ohne passende Gruppe | alle werden getrennt |
| Betreiber stellt andere Gruppen ein | ruhen bis zur nächsten Anmeldung |
| Letzte Anmeldung über 30 Tage her | ruhen bis zur nächsten Anmeldung |
| Eingeladenes Konto entfernt | werden getrennt |
| KI-Zugang des Servers ausgeschaltet | ruhen, bis er wieder eingeschaltet ist |

**Ruhen heißt nicht trennen:** Die Erneuerung klappt weiter, aber jedes Werkzeug antwortet mit „Bitte melden Sie sich im Stammbaum neu an“. Nach der Anmeldung geht es ohne neues Verbinden weiter. Wer die KI dauerhaft nutzt, muss sich also **mindestens alle 30 Tage im Heimnetz neu anmelden**. Eingeladene Konten haben eine feste Rolle und sind davon ausgenommen.

## Vorschläge

- Das Werkzeug `import_vorschlagen` arbeitet wie in der Desktop-App. Der Vorschlag wartet auf dem Server, bis ihn jemand im Browser prüft.
- Vorschläge liegen in `konten.sqlite`, nicht im Stammbaum. So überstehen sie ein Update des Containers und gelangen weder in Sicherungen noch in den Geräteabgleich.
- Je Konto warten höchstens 20. Nach 30 Tagen verfallen sie.
- Ersetzt eine Sicherung oder das Beitreten zum Abgleich den ganzen Bestand, werden alle verworfen, denn ihre Kennungen passen dann nicht mehr.
- Geprüft und gespeichert wird über eigene Anfragen, die nur Vorschläge annehmen. `gedcom:import` bleibt **Verwalten** vorbehalten.
- Beim Bestätigen prüft der Server den Vorschlag erneut gegen den aktuellen Stand.

Bestätigen geht nur im Browser unter `ORIGIN`. Unterwegs angelegte Vorschläge warten also, bis man zu Hause ist.

## Direktes Ändern

- Es gelten die Werkzeuge und Regeln der Desktop-App (M-024): Nicht genannte Angaben bleiben, private Personen sind unsichtbar und unveränderbar, gleichnamige Personen verlangen eine Rückfrage.
- Jede Änderung läuft durch die Warteschlange des Stammbaums, zählt den Stand hoch und stößt den Geräteabgleich an. Wer im Browser gerade ein Formular offen hat, bekommt beim Speichern den bekannten Hinweis auf einen geänderten Stand.
- Die Sperre der Desktop-App bei offenem Formular entfällt, denn der Server kennt die Formulare der Browser nicht.
- Gelöschte Personen lassen sich wiederherstellen, gelöschte Beziehungen nicht. Die Bestätigungsseite und die Anleitung nennen das.
- Höchstens 60 Änderungen je Verbindung und Stunde. So bleibt der Schaden begrenzt, wenn eine KI sich irrt oder auf Text in einem Dokument hereinfällt.
- Das Protokoll nennt Werkzeug und Kennung der Verbindung, keine Namen.

## Technischer Aufbau

| Stelle | Änderung |
|---|---|
| `src/main/ai-tools.ts` (neu) | Werkzeuge und Antworten aus `ai-access.ts`, gemeinsam für Desktop und Server; `ai-access.ts` behält Schalter, Schlüssel und lokalen Zugang |
| `src/server/ai-oauth.ts` (neu) | Angaben, Anmeldung der Programme, Bestätigung, Ausgabe und Erneuerung der Zugänge |
| `src/server/ai-grants.ts` (neu) | Programme, Verbindungen, Prüfsummen und Vorschläge in `konten.sqlite` |
| `accounts.ts` | letzte Rolle, Gruppen und Zeitpunkt je Konto; `shutOut` trennt Verbindungen |
| `tree.ts` | `answerAi`: Lesen und Ändern in der Warteschlange, Vorschläge prüfen und übernehmen |
| `server.ts`, `config.ts` | Pfade, `AI_ORIGIN`, `AI_REDIRECT_URIS`, Rückkehr zur Bestätigungsseite nach der Anmeldung |
| `shared/roles.ts` | neue Anfragen `ai:*` mit nötiger Rolle |
| Oberfläche | eigener Bereich **KI-Zugang** für den Server; Prüfseite für Vorschläge auch für **Bearbeiten** |

**Regeln für die Umsetzung**

1. Die Rolle **Ansehen** liest nur über `readPublicRecords`. Alle anderen Rollen lesen ohne private Personen.
2. Die OAuth-Endpunkte entstehen im Stil von `oidc.ts` mit `node:http`. Die fertigen Bausteine des MCP-Pakets setzen Express voraus und bremsen je Internetadresse; hinter einem Proxy sähen sie alle Programme als eine.
3. Neue Spalten in `accounts` dürfen nicht `role` heißen: Eine gefüllte Spalte `role` kennzeichnet dort eingeladene Konten.
4. `/mcp` wertet nie Cookies aus, `/api/` nie Zugänge der KI.
5. `/mcp` nimmt nur Anfragen an, deren `Host` zu `AI_ORIGIN` gehört. Eine fremde `Origin` wird abgelehnt.
6. Der Aufbau der Stammbaum-Datenbank ändert sich nicht.

**Tests:** jede Rolle mit jedem Werkzeug und jeder Erlaubnis; private Personen in allen Antworten; falsche Rückkehradresse, `resource` und PKCE; doppelt eingelöster Code; Erneuerung innerhalb und nach der Frist; ruhende Verbindungen; Programmname mit HTML; geänderter Stand im Browser nach einer Änderung der KI; alle Pfade auf allen Adressen.

## Betrieb hinter einem Reverse Proxy

- Claude im Web und auf dem Handy greift aus der Cloud von Anthropic zu, nicht vom Gerät. Die Pfade unter `AI_ORIGIN` müssen deshalb aus dem Internet über Port 443 erreichbar sein. `/oauth/authorize` gehört nicht dazu.
- Lässt der Proxy nur bestimmte Pfade zu, kommen genau die Pfade aus [Adressen](#adressen) dazu. `/mcp` braucht 5 MB je Anfrage.
- Antworten mit 401 gehören bei `/mcp` zum normalen Ablauf. Sperren wie fail2ban dürfen sie dort nicht als Angriff zählen.
- Anfragen je Adresse begrenzt der äußerste Proxy, denn nur er kennt die Absender. Der Server begrenzt zusätzlich die Zahl der Programme und Änderungen.
- Zugriffsprotokolle dürfen weder den Kopf `Authorization` noch Adressen mit Code enthalten.

## Etappen

**0. Beweis zuerst:** kleiner Versuch mit erfundenen Daten auf einer Testadresse, nur Verbinden und ein Lesewerkzeug. Er klärt, was noch nicht feststeht:

- Akzeptiert Claude eine Bestätigungsseite auf einer anderen Adresse als der Anmeldeserver, wenn nur der Browser sie erreicht? **Falls nicht, ist „Bestätigung im Heimnetz“ so nicht machbar und neu zu entscheiden.**
- Klappen Anmeldung und Erneuerung mit Claude im Web, auf dem Handy, Claude Code und LM Studio?
- Lässt sich die Verbindung in der Handy-App anlegen, oder nur im Web?

**1. Verbinden und Lesen:** OAuth, Bestätigungsseite, Verbindungen verwalten, alle drei Rollen.

**2. Vorschlagen:** Speicher, Prüfseite, Bestätigen je Rolle.

**3. Direktes Ändern:** Erlaubnis je Verbindung, Begrenzung.

Öffentlich freigeschaltet wird der echte Server erst nach eigener Zustimmung des Betreibers, frühestens nach Etappe 1. Jede Etappe ist fertig, wenn die Tests bestehen, sie mit Claude im Web und auf dem Handy geprüft ist und `Docker.md`, `Bedienungsanleitung.md`, `Requirement.md` und `Testdokumentation.md` angepasst sind.

## Grenzen und Nicht-Ziele

- **Verwandte ohne Zugang zum Heimnetz können keine KI verbinden.** Die Bestätigungsseite ist für sie nicht erreichbar. Per Einladung zum Ansehen Angemeldete sind außerdem auf der Besucheradresse angemeldet, die Bestätigung liegt auf der Hauptadresse.
- **Kein KI-Aufruf in der App:** Der Server ruft selbst keine KI auf und braucht keinen Schlüssel eines Anbieters.
- **Keine Bilder:** Die KI sieht wie auf dem Desktop keine Medien.
- **Freier Text kann Privates verraten:** Steht eine private Person in der Notiz einer anderen, liest die KI das mit. Lebende Personen ohne Kennzeichnung „privat“ gehen an den KI-Anbieter.
- **Kein Verlauf:** Welche KI was geändert hat, zeigt die App nicht.
- **Kein Import, Export, keine Sicherung und keine Verwaltung** über MCP.
