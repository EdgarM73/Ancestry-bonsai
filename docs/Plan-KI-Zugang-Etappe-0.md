# KI-Zugang auf dem Server, Etappe 0 (Versuch): Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Ein kleiner Wegwerf-Server zeigt, ob Claude im Web und auf dem Handy eine Bestätigungsseite akzeptiert, die nur im Heimnetz erreichbar ist.

**Aufbau:** Ein einzelner Node-Prozess spielt beide Adressen und unterscheidet sie am `Host`: öffentlich Angaben, Programm-Anmeldung, Zugänge und `/mcp`, im Heimnetz nur `/oauth/authorize`. Er kennt drei erfundene Personen und ein Lesewerkzeug, hält alles im Arbeitsspeicher und schreibt jeden Schritt ins Protokoll.

**Technik:** Node 26 (führt TypeScript direkt aus), `node:http`, `@modelcontextprotocol/sdk` 1.32.3, Vitest 5

**Entwurf:** [Konzept-KI-Zugang-Server.md](Konzept-KI-Zugang-Server.md)

## Feste Vorgaben

- Eigener Branch `versuch-ki-oauth`. Er kommt **nicht** nach `main`; dorthin gehen nur die Ergebnisse.
- Der Versuch benutzt nichts aus `src/` und ändert dort nichts. Echter Stammbaum, dessen Server und dessen Konten bleiben unberührt.
- Nur erfundene Personen. Keine Anmeldung mit echten Konten.
- Keine neuen Abhängigkeiten.
- Adressen des Heimnetzes stehen nie im Projekt, nur in Umgebungsvariablen und in den Homelab-Notizen.
- Erlaubte Rückkehradressen: `https://claude.ai/api/mcp/auth_callback`, dazu `http://localhost` und `http://127.0.0.1` mit beliebigem Port, sonst keine.
- PKCE nur mit `S256`. `issuer` ist die öffentliche Adresse, `resource` ist genau diese Adresse plus `/mcp`.
- **Aufgabe 3 beginnt erst nach eigenem Ja des Betreibers zur öffentlichen Testadresse.** Ein Ja zu diesem Plan ist das nicht.

Abweichung vom Entwurf: Der Zugang gilt nur 10 Minuten statt einer Stunde, damit sich die Erneuerung in kurzer Zeit beobachten lässt.

## Worauf besonders zu achten ist

1. Der Programmname enthält HTML: Er erscheint als Text (Test in Aufgabe 1).
2. Jemand ruft die Bestätigungsseite über die öffentliche Adresse auf: 404 (Test in Aufgabe 1).
3. Fremde Rückkehradresse: Fehlerseite, keine Weiterleitung (Test in Aufgabe 1).
4. Der Browser schickt den Code nach dem Absenden nicht weiter, weil `form-action` ihn sperrt: Test der Regel in Aufgabe 1, echter Browser in Aufgabe 2.
5. Dieselbe Erneuerung kommt kurz nacheinander doppelt: beide Antworten gelten (Test in Aufgabe 1).

## Dateien

| Datei auf dem Branch | Aufgabe |
|---|---|
| `versuch/ki-oauth/trial.ts` | Server mit OAuth, Bestätigungsseite und `/mcp` |
| `versuch/ki-oauth/main.ts` | liest die Umgebung und startet den Server |
| `versuch/ki-oauth/trial.test.ts` | Tests mit dem OAuth-Client des MCP-Pakets |
| `versuch/ki-oauth/Dockerfile`, `Dockerfile.dockerignore` | Image für den Versuch |

---

### Aufgabe 1: Versuchsserver

**Schnittstelle**

```ts
export interface TrialOptions {
  port: number                 // 0 = freier Port
  publicOrigin?: string        // fehlt im Test: http://localhost:<port>
  homeOrigin?: string          // fehlt im Test: http://127.0.0.1:<port>
  accessMs?: number            // Vorgabe 600_000
  log?: (event: TrialEvent) => void
}
export interface TrialEvent {
  time: string                 // ISO
  step: 'metadata' | 'register' | 'consent-shown' | 'consent-allowed' | 'consent-denied' | 'token' | 'refresh' | 'mcp' | 'refused'
  status: number
  userAgent?: string
  detail?: string              // nie Code, Token, state oder Authorization
}
export interface Trial { publicOrigin: string; homeOrigin: string; close(): Promise<void> }
export function startTrial(options: TrialOptions): Promise<Trial>
```

**Pfade**

| Adresse | Pfad | Antwort |
|---|---|---|
| öffentlich | `GET /.well-known/oauth-protected-resource/mcp` | `resource`, `authorization_servers: [publicOrigin]` |
| öffentlich | `GET /.well-known/oauth-authorization-server` | `issuer`, `authorization_endpoint: homeOrigin + '/oauth/authorize'`, `token_endpoint`, `registration_endpoint`, `response_types_supported: ['code']`, `grant_types_supported: ['authorization_code', 'refresh_token']`, `code_challenge_methods_supported: ['S256']`, `token_endpoint_auth_methods_supported: ['none']` |
| öffentlich | `POST /oauth/register` | 201; bei fremder Rückkehradresse 400 `invalid_redirect_uri` |
| öffentlich | `POST /oauth/token` | `authorization_code` und `refresh_token`, Formulardaten; Fehler nach RFC 6749 |
| öffentlich | `POST /mcp` | MCP; ohne gültigen Zugang 401 mit `WWW-Authenticate: Bearer resource_metadata="<publicOrigin>/.well-known/oauth-protected-resource/mcp"` |
| Heimnetz | `GET` und `POST /oauth/authorize` | Bestätigungsseite; nach **Erlauben** 303 mit `code` und `state`, nach **Ablehnen** 303 mit `error=access_denied` und `state` |

Alles andere, auch ein richtiger Pfad auf der falschen Adresse, ist 404. Das Werkzeug heißt `personen_suchen` (`{ suche: string }`) und sucht in Frodo Beutlin, Bilbo Beutlin und Samweis Gamdschie.

- [ ] **Schritt 1:** Branch anlegen: `git switch -c versuch-ki-oauth`. Entwurf und Plan müssen vorher auf `main` committet sein (nur nach Auftrag).

- [ ] **Schritt 2: Tests schreiben** in `trial.test.ts`. Hilfsfunktion `connect(trial)`: führt `auth()` aus `@modelcontextprotocol/sdk/client/auth.js` mit einem Provider im Speicher aus (Rückkehradresse `http://localhost:3118/callback`), ruft die gemeldete Bestätigungsadresse ab, sendet das Formular mit `Origin: homeOrigin` ab, liest `code` aus `Location` und schließt mit `auth(…, { authorizationCode })` ab.

```ts
it('verbindet über zwei Adressen und liest', async () => {
  const { provider, authorizeUrl } = await connect(trial)
  expect(authorizeUrl.origin).toBe(trial.homeOrigin)
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(trial.publicOrigin + '/mcp'), { authProvider: provider }))
  const result = await client.callTool({ name: 'personen_suchen', arguments: { suche: 'Beutlin' } })
  expect(JSON.stringify(result.content)).toContain('Frodo')
  expect(JSON.stringify(result.content)).not.toContain('Samweis')
})
it('zeigt die Bestätigungsseite nur im Heimnetz und /mcp nur öffentlich', async () => {
  expect((await fetch(trial.publicOrigin + '/oauth/authorize')).status).toBe(404)
  expect((await fetch(trial.homeOrigin + '/mcp', { method: 'POST' })).status).toBe(404)
})
it('verweist ohne Zugang auf die Angaben', async () => {
  const response = await fetch(trial.publicOrigin + '/mcp', { method: 'POST' })
  expect(response.status).toBe(401)
  expect(response.headers.get('www-authenticate'))
    .toBe(`Bearer resource_metadata="${trial.publicOrigin}/.well-known/oauth-protected-resource/mcp"`)
})
```

  Dazu je ein Test mit diesen Prüfungen:

| Test | Erwartung |
|---|---|
| `register` mit `https://boese.example/cb` | 400, `error` ist `invalid_redirect_uri` |
| `authorize` mit bekanntem Programm, aber fremder `redirect_uri` | 400, kein `Location` |
| `authorize` mit `code_challenge_method=plain` | 303 zurück mit `error=invalid_request` |
| `authorize` mit anderer `resource` | 303 zurück mit `error=invalid_target` |
| Programmname `<img src=x>` | Seite enthält `&lt;img src=x&gt;`, nicht `<img` |
| Seite für die Rückkehr zu `https://claude.ai/api/mcp/auth_callback` | `Content-Security-Policy` enthält `form-action 'self' https://claude.ai` |
| `POST /oauth/authorize` mit fremder `Origin` | 403, kein Code |
| Code zweimal eingelöst | zweites Mal 400 `invalid_grant` |
| falscher `code_verifier` | 400 `invalid_grant` |
| `accessMs: 50`, danach Werkzeug aufrufen | klappt nach selbsttätiger Erneuerung; Ereignis `refresh` vorhanden |
| dieselbe Erneuerung zweimal sofort nacheinander | beide 200 |
| alle Ereignisse einer Verbindung als JSON | enthalten weder Code noch Token noch `state` |

- [ ] **Schritt 3:** `npx vitest run versuch/ki-oauth` ausführen. Erwartet: schlägt fehl, `trial.ts` fehlt.

- [ ] **Schritt 4: `startTrial` umsetzen.** Codes gelten 60 Sekunden und einmal; eine benutzte Erneuerung gilt noch 60 Sekunden. Die Seite nennt Programmname, Name des Rechners aus der Rückkehradresse und „Versuch mit erfundenen Personen“. `/mcp` arbeitet wie [ai-access.ts](../src/main/ai-access.ts) ohne Sitzung (`StreamableHTTPServerTransport`, `sessionIdGenerator: undefined`, `enableJsonResponse: true`). Anfragen über 64 KB sind 413, höchstens 100 angemeldete Programme (danach fällt das älteste heraus). Nur Typen, die Node beim Ausführen entfernen kann: keine `enum`, keine Parameter-Eigenschaften.

- [ ] **Schritt 5:** `npx vitest run versuch/ki-oauth` ausführen. Erwartet: alle Tests bestehen.

- [ ] **Schritt 6: `main.ts` schreiben.** `PORT` (Vorgabe 8080), `PUBLIC_ORIGIN` und `HOME_ORIGIN`; fehlen beide, gelten die Adressen aus dem Test, fehlt nur eine, bricht der Start mit einer Meldung ab. Jedes Ereignis wird eine JSON-Zeile. Prüfen mit `node versuch/ki-oauth/main.ts`: Die erste Zeile nennt beide Adressen.

- [ ] **Schritt 7: Commit** auf dem Branch, nur `versuch/ki-oauth`.

### Aufgabe 2: Lokal mit echten Programmen

Noch nichts ist öffentlich. Der Server läuft nur auf diesem Computer.

- [ ] **Schritt 1:** `node versuch/ki-oauth/main.ts` im Hintergrund starten.
- [ ] **Schritt 2: Claude Code** mit eigenem Einstellungsordner verbinden, damit die normale Einrichtung unberührt bleibt: `CLAUDE_CONFIG_DIR` auf einen neuen Ordner im Scratchpad setzen, dann `claude mcp add --transport http versuch http://localhost:8080/mcp`. Der Benutzer meldet sich in dieser Umgebung selbst an und öffnet dort `/mcp`. Erwartet: Bestätigungsseite unter `127.0.0.1`, danach „verbunden“ und ein Treffer für „Beutlin“.
- [ ] **Schritt 3: Browserregel prüfen.** Beim Bestätigen in Chrome oder Edge darf die Konsole keinen Verstoß gegen `form-action` melden, und der Browser muss zur Rückkehradresse wechseln. Gegenprobe: Regel kurz auf `'self'` stellen und festhalten, ob die Weiterleitung dann scheitert.
- [ ] **Schritt 4: LM Studio**, falls installiert: Eintrag `{ "mcpServers": { "versuch": { "url": "http://localhost:8080/mcp" } } }`. Klappt es nicht, nur festhalten; das hält den Versuch nicht auf.
- [ ] **Schritt 5:** Ergebnisse in die Tabelle unten eintragen und den Server beenden.

### Aufgabe 3: Öffentliche Testadresse

**Halt: nur nach eigenem Ja des Betreibers.** Vorher nennt der Ausführende ihm die beiden konkreten Adressen, die geänderten Stellen am Proxy, die Dauer und den Rückweg.

- [ ] **Schritt 1: `Dockerfile` schreiben.** Grundlage `node:26-bookworm-slim`, Benutzer `node`, `npm ci --ignore-scripts`, danach nur `versuch/ki-oauth/*.ts` kopieren. Die allgemeine `.dockerignore` sperrt den Ordner `versuch`; deshalb eine eigene `Dockerfile.dockerignore` daneben, die nur `package.json`, `package-lock.json` und `versuch/ki-oauth/*.ts` zulässt. Kein Volume.
- [ ] **Schritt 2: Weg vorbereiten** und in den Homelab-Notizen festhalten, nicht hier. Nötig sind:
  - eine öffentliche Testadresse auf Port 443 mit gültigem Zertifikat, die nur `/mcp`, `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-authorization-server`, `/oauth/register` und `/oauth/token` durchlässt
  - eine zweite Testadresse, die nur im Heimnetz zum Versuch führt
  - eine Ausnahme, damit 401 auf der Testadresse keine Sperre auslöst
  - eine Begrenzung der Anfragen je Absender
- [ ] **Schritt 3: Vor dem Freischalten** alle Pfade am inneren Proxy prüfen, danach freischalten.
- [ ] **Schritt 4: Von außen prüfen** (Handy ohne WLAN): `/.well-known/oauth-authorization-server` antwortet mit 200, `/oauth/authorize` auf der öffentlichen Adresse mit 404, und die Heimadresse führt nicht zum Versuch.
- [ ] **Schritt 5: Der Benutzer verbindet Claude** im Heimnetz: Connector auf claude.ai mit der öffentlichen Adresse und `/mcp` anlegen, Anmeldung mit OAuth und automatischer Registrierung, bestätigen. Dann „Suche Beutlin im Stammbaum“ fragen.
- [ ] **Schritt 6: Handy ohne WLAN:** dieselbe Frage in der Claude-App. Danach mindestens 15 Minuten warten und erneut fragen; das Protokoll muss `refresh` zeigen.
- [ ] **Schritt 7: Verbinden vom Handy im WLAN** versuchen und festhalten, ob die App das anbietet.
- [ ] **Schritt 8: Verbinden ohne Heimnetz** versuchen. Erwartet: Die Bestätigungsseite lädt nicht, und Claude bleibt unverbunden.

### Aufgabe 4: Auswerten und abbauen

- [ ] **Schritt 1: Abbauen:** öffentliche Adresse sperren und von außen prüfen, dass sie nicht mehr zum Versuch führt. Container, Heimadresse und Ausnahme für 401 entfernen. Der Benutzer löscht den Connector bei Claude.
- [ ] **Schritt 2:** Ergebnisse unten eintragen, ohne echte Adressen, und den Status im Entwurf anpassen. Beides auf `main`; der Branch bleibt liegen, bis Etappe 1 fertig ist.
- [ ] **Schritt 3: Entscheiden:**

| Ergebnis | Folge |
|---|---|
| Web und Handy klappen | Plan für Etappe 1 schreiben |
| Claude lehnt die getrennte Adresse ab | Der Benutzer entscheidet neu: Bestätigungsseite samt Anmeldung öffentlich, oder fester Schlüssel statt OAuth |
| Verbinden klappt, Erneuerung nicht | Ursache im Protokoll suchen und beheben, bevor Etappe 1 beginnt |
| Nur LM Studio scheitert | Etappe 1 wie geplant, Einschränkung in die Anleitung |

## Ergebnisse

| Frage | Ergebnis |
|---|---|
| Bestätigungsseite auf eigener Adresse, Claude Code | ja, am 29.12.2026 mit Claude Code 2.1.358 lokal über zwei Adressen; Anmeldung und Werkzeugliste geprüft, keine Frage an die KI gestellt |
| `form-action` sperrt die Weiterleitung ohne Ausnahme | ja, am 29.12.2026 im eingebauten Browser der Claude-App (Chromium 156): ohne Ausnahme gesperrt, mit ihr klappt die Rückkehr |
| LM Studio | offen, auf dem Testrechner nicht gefunden |
| Bestätigungsseite nur im Heimnetz, Claude im Web | ja, am 29.12.2026 auf einer öffentlichen Testadresse: Registrierung, Bestätigung, Rückkehr zu claude.ai und eine Suche im Protokoll belegt |
| Lesen auf dem Handy ohne WLAN | vom Betreiber als geglückt gemeldet; das Protokoll enthält insgesamt nur eine Suche über Claude und nennt das Gerät nicht |
| Erneuerung nach Ablauf | ja mit Claude Code, nach 10 Minuten von selbst (29.12.2026); über die öffentliche Adresse mit einem Prüfprogramm sofort; Claude im Web und auf dem Handy nicht belegt, der Test endete vor Ablauf der 10 Minuten |
| Verbinden in der Handy-App | nicht belegt, das Protokoll zeigt nur eine Verbindung, und zwar aus einem Browser |
| 401 auf der öffentlichen Adresse löst keine Sperre aus | ja, am 29.12.2026 mit eigenem Protokoll für diese Adresse, 12 Anfragen hintereinander |

**Abbau:** am 29.12.2026 erledigt, die Testadresse führt nicht mehr zum Versuch.

**Prüfen in Etappe 1:** Erneuerung mit Claude im Web nach mehr als 10 Minuten und eine Frage vom Handy ohne WLAN, beides am Protokoll.

**Erkenntnis für Etappe 1:** Kennt der Server ein Programm nicht mehr, muss `/oauth/token` mit 401 `invalid_client` antworten. Bei `invalid_grant` behält das MCP-Paket die alte Kennung und kommt nicht mehr weiter.
