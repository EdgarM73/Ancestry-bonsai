# KI-Zugang auf dem Server, Etappe 1 (Verbinden und Lesen): Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** KI-Programme, auch Claude im Web und auf dem Handy, verbinden sich mit dem Stammbaum-Server und suchen und lesen dort Personen, je nach Rolle des Kontos.

**Aufbau:** Die Lesewerkzeuge der Desktop-App ziehen in ein gemeinsames Modul um. Der Server bekommt eine eigene OAuth-Anmeldung, deren Verbindungen in `konten.sqlite` liegen, und den Pfad `/mcp`. `server.ts` verteilt die Anfragen nur; die Logik steht in eigenen Dateien.

**Technik:** Node 26, `node:http`, `better-sqlite3`, `@modelcontextprotocol/sdk` 1.32.3, React 19, Vitest 5

**Entwurf:** [Konzept-KI-Zugang-Server.md](Konzept-KI-Zugang-Server.md). Er gilt, wo dieser Plan schweigt. **Vorlage:** `versuch/ki-oauth/trial.ts` und `trial.test.ts` auf dem Branch `versuch-ki-oauth`; ansehen und übernehmen, aber nicht mergen.

## Was am Ende da ist

- Unter **Einstellungen → KI-Zugang** schaltet **Verwalten** den Zugang ein und sieht alle Verbindungen. Andere Konten sehen und trennen ihre eigenen.
- Claude und Claude Code verbinden sich mit einer Bestätigung im Browser und benutzen `personen_suchen` und `person_lesen`.
- Vorschlagen und Ändern fehlen noch (Etappen 2 und 3). Die Bestätigungsseite nennt deshalb nur das Lesen.

## Regeln für alle Aufgaben

- Eigener Branch `ki-zugang-server` in einem eigenen Worktree neben dem Projektordner, denn dort arbeiten auch andere Sitzungen. Nur eigene Dateien namentlich committen. Kein Push, kein Merge ohne Auftrag.
- Keine neue Abhängigkeit. Der Aufbau der Stammbaum-Datenbank ändert sich nicht.
- Das Verhalten der Desktop-App ändert sich nicht: `ai-access.test.ts` besteht unverändert.
- Private Personen erscheinen in keiner Antwort, in keiner Rolle. **Ansehen** liest nur über `readPublicRecords`.
- `/mcp` wertet nie Cookies aus, `/api/` nie Zugänge der KI.
- Gespeichert werden nur Prüfsummen. Code, Zugang, Erneuerung, `state`, Suchtext und Namen kommen nie ins Protokoll.
- Adressen des Heimnetzes und echte Personen stehen nie im Projekt.
- Texte der Oberfläche und Fehlermeldungen auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Werte: offene Bestätigung 10 Minuten, Code 60 Sekunden, Zugang 1 Stunde, Erneuerung 90 Tage ohne Benutzung, alter Wert der Erneuerung 60 Sekunden, Ruhen nach 30 Tagen, höchstens 100 Programme ohne Verbindung, davon jedes höchstens einen Tag.

## Festlegungen dieses Plans

Der Entwurf lässt diese Punkte offen:

| Punkt | Festlegung | Grund |
|---|---|---|
| Wann entsteht die Verbindung? | beim Einlösen des Codes, nicht beim Klick auf **Erlauben** | Sonst blieben Verbindungen übrig, die kein Programm je benutzt |
| Dasselbe Konto verbindet dasselbe Programm erneut | die neue Verbindung ersetzt die alte | Sonst sammeln sich tote Einträge |
| 101. Programm ohne Verbindung | verdrängt das älteste | Ablehnen ließe Fremde das Anmelden dauerhaft sperren |
| Letzte Verbindung eines Programms getrennt | auch das Programm wird gelöscht | `/oauth/token` antwortet dann mit 401 `invalid_client`. Nur das bringt Programme dazu, sich neu anzumelden (Ergebnis von Etappe 0) |
| Offene Bestätigungen und Codes | nur im Arbeitsspeicher | Sie gelten Minuten; nach einem Neustart beginnt man neu |
| Einschalten ohne `https://` | wird abgelehnt, außer auf dem eigenen Computer | Der Entwurf verlangt HTTPS; so fällt es sofort auf |
| Konten, die beim Update schon angemeldet sind | Rolle und Zeitpunkt kommen aus ihrer neuesten Anmeldung | Sonst ruhte ihre erste Verbindung sofort |
| Bereich **KI-Zugang** unter der Besucheradresse | erscheint nicht | Verbinden geht nur unter `ORIGIN` |

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/main/ai-tools.ts` (neu) | Lesewerkzeuge, Vorschlagswerkzeug und Beantworten einer MCP-Anfrage, gemeinsam für Desktop und Server |
| `src/main/ai-access.ts` | behält Schalter, Schlüssel, Vorschläge und lokalen Zugang |
| `src/server/ai-grants.ts` (neu) | Schalter, Programme, Verbindungen und Prüfsummen in `konten.sqlite` |
| `src/server/ai-oauth.ts` (neu) | Angaben, Anmeldung der Programme, Bestätigung, Ausgabe, Erneuerung, Widerruf |
| `src/server/ai-server.test.ts`, `ai-grants.test.ts`, `ai-oauth.test.ts` (neu) | Tests |
| `src/server/accounts.ts` | letzte Rolle, Gruppen und Zeitpunkt je Konto |
| `src/server/tree.ts` | `answerAi`: Lesen in der Warteschlange |
| `src/server/config.ts` | `AI_ORIGIN`, `AI_REDIRECT_URIS` |
| `src/server/server.ts` | Pfade verteilen, `/mcp`, Rückkehr nach der Anmeldung, Anfragen `ai:*` |
| `src/shared/roles.ts`, `api.ts`, `types.ts` | Rechte und Typen |
| `src/renderer/src/ServerAiPanel.tsx` (neu), `server-api.ts`, `App.tsx` | Bereich **KI-Zugang** |
| `vite.server.config.mts` | packt das MCP-Paket in `main.mjs` |

## Worauf die Prüfung am Ende achten soll

Diese Fälle nennt der Entwurf nicht ausdrücklich. Jeder hat einen Test in der genannten Aufgabe.

1. Zwei gleichzeitige Erneuerungen mit demselben Wert, wie bei Claude im Web und auf dem Handy: beide klappen (Aufgabe 4).
2. Bestätigungsseite zwei Stunden offen gelassen oder zweimal abgeschickt: verständliche Meldung, keine Weiterleitung (Aufgabe 5).
3. Der Browser ist nur mit dem gemeinsamen Passwort angemeldet und öffnet die Bestätigungsseite: Er muss sich mit Konto anmelden (Aufgabe 5).
4. Das Konto verliert zwischen Bestätigung und Einlösen die Rolle oder wird entfernt: kein Zugang (Aufgabe 5).
5. Der Stammbaum wird durch eine Sicherung ersetzt, während eine KI verbunden ist: Sie liest danach den neuen Bestand (Aufgabe 6).

---

### Aufgabe 1: Werkzeuge gemeinsam nutzen und mit dem Server ausliefern

**Dateien:** neu `src/main/ai-tools.ts`, `src/main/ai-tools.test.ts`; ändern `src/main/ai-access.ts`, `vite.server.config.mts`

**Schnittstellen, die entstehen:**

```ts
export const maxResults = 25
/** personen_suchen und person_lesen, unverändert aus ai-access.ts. */
export const readTools: Tool[]
export const proposeTool: Tool
export const maxAiRequestBytes = 5 * 1024 * 1024

/** „people“ enthält nie private Personen. Beziehungen zu unbekannten Personen führen nur zum Hinweis auf Verborgenes. */
export function answerReadTool(name: string, input: Record<string, unknown>, people: Person[], relationships: Relationship[]): unknown

export interface McpOffer {
  version: string
  instructions: string
  tools: Tool[]
  call: (name: string, input: Record<string, unknown>) => unknown | Promise<unknown>
  /** Alles außer ProposalError; das Programm erfährt davon keine Einzelheiten. */
  onFailure: (error: unknown) => void
}
export function answerMcp(request: IncomingMessage, response: ServerResponse, body: unknown, offer: McpOffer): Promise<void>
```

`Tool` ist der Typ aus `@modelcontextprotocol/sdk/types.js`. `answerReadTool` wirft bei einem unbekannten Namen `ProposalError('Dieses Werkzeug gibt es nicht.')`.

- [x] **Schritt 1: Tests schreiben** in `ai-tools.test.ts`:
  - `answerReadTool` findet „Müller“, nennt höchstens 25 Personen und in `treffer` die ganze Zahl
  - `person_lesen` mit einer Beziehung zu einer nicht übergebenen Person: `partner` ist leer, `hinweis` enthält „als privat gekennzeichnet“; ohne diese Beziehung fehlt `hinweis`
  - unbekannter Name wirft `Dieses Werkzeug gibt es nicht.`
- [x] **Schritt 2:** `npx vitest run src/main/ai-tools.test.ts` → schlägt fehl, das Modul fehlt.
- [x] **Schritt 3: Verschieben,** nicht neu schreiben: `personen_suchen`, `readPerson`, die drei Beschreibungen und der Aufbau aus `createMcpServer` samt zustandslosem Transport. `ai-access.ts` benutzt die neuen Funktionen; `import_vorschlagen` und die ändernden Werkzeuge bleiben dort.
- [x] **Schritt 4:** `npx vitest run src/main/ai-tools.test.ts src/main/ai-access.test.ts` → alles besteht, `ai-access.test.ts` ohne Änderung.
- [x] **Schritt 5: Bündeln.** In `vite.server.config.mts` `ssr: { noExternal: true, external: ['better-sqlite3'] }`. Im Container fehlen die Entwicklungsabhängigkeiten, zu denen das MCP-Paket gehört. Vorab am 29.12.2026 mit `ai-access.ts` erprobt: Das Bündel lädt ohne `node_modules`.
- [x] **Schritt 6:** `npm run build:server`, danach in `out-server/main.mjs` die `from "…"` ansehen → nur `node:*` und `better-sqlite3`. Das zählt nach Aufgabe 6 noch einmal, denn erst dann benutzt der Server das Paket.
- [x] **Schritt 7: Commit** `Share the reading tools of the AI access`

### Aufgabe 2: Einstellungen

**Dateien:** ändern `src/server/config.ts`, `.env.example`; Test `src/server/ai-oauth.test.ts` (neu)

**Schnittstellen, die entstehen:** in `ServerConfig`

```ts
/** Adresse für KI-Programme. Ohne eigene Angabe dieselbe wie „origin“; fehlt nur bei der Demo. */
aiOrigin?: string
/** Weitere erlaubte Rückkehradressen, genau wie eingestellt. */
aiRedirectUris: string[]
```

- [x] **Schritt 1: Tests schreiben** (`describe('Einstellungen des KI-Zugangs')`), mit `ORIGIN=https://a.example.org`:

| Eingabe | Erwartet |
|---|---|
| nichts | `aiOrigin` = `https://a.example.org`, `aiRedirectUris` = `[]` |
| `AI_ORIGIN=https://b.example.org/` | `https://b.example.org` |
| `AI_ORIGIN` gleich `GUEST_ORIGIN` | erlaubt |
| `AI_ORIGIN=http://b.example.org` | Fehler mit „https://“ |
| `AI_ORIGIN=http://localhost:8080` | erlaubt |
| `AI_ORIGIN=https://b.example.org/mcp` | Fehler mit „Pfad“ |
| `AI_REDIRECT_URIS=https://x.example/cb, https://y.example/cb` | beide, in dieser Reihenfolge |
| `AI_REDIRECT_URIS` mit `http://x.example/cb`, mit `#teil` oder mit `name:wort@` | Fehler mit „AI_REDIRECT_URIS“ |
| `DEMO=1` mit `AI_ORIGIN` | `aiOrigin` fehlt |
| `ORIGIN=http://nas.example:8080` ohne `AI_ORIGIN` | startet; erst das Einschalten scheitert (Aufgabe 7) |

- [x] **Schritt 2:** `npx vitest run src/server/ai-oauth.test.ts` → schlägt fehl.
- [x] **Schritt 3: Umsetzen** mit `parseOrigin` und `isLocal`; Adressen in `AI_REDIRECT_URIS` trennt ein Komma. In `.env.example` beide Namen auskommentiert mit je einem Satz ergänzen, Beispieladressen unter `example.org`.
- [x] **Schritt 4:** Test besteht. **Commit** `Add settings for the AI access of the server`

### Aufgabe 3: Rolle am Konto merken

**Dateien:** ändern `src/server/accounts.ts`; Test `src/server/ai-grants.test.ts` (neu)

**Schnittstellen, die entstehen:** in `Accounts`

```ts
/** Was eine KI im Namen dieses Kontos gerade darf. „undefined“: Das Konto muss sich zuerst neu anmelden. */
currentRole(accountId: string): Role | undefined
```

Neue Spalten in `accounts`: `last_role TEXT`, `last_rules TEXT`, `signed_in_at INTEGER`. Keine darf `role` heißen, denn eine gefüllte Spalte `role` kennzeichnet eingeladene Konten.

- [x] **Schritt 1: Tests schreiben.** Zeit mit `vi.useFakeTimers({ toFake: ['Date'] })` verstellen:
  - nach `signIn(…, 'editor')` ist die Rolle `editor`, nach erneuter Anmeldung mit `viewer` sofort `viewer`
  - nach 30 Tagen und einer Minute `undefined`, nach erneuter Anmeldung wieder da
  - dieselbe Datei mit anderen `RoleGroups` geöffnet: `undefined` bis zur nächsten Anmeldung
  - nach `shutOut`: `undefined`
  - eingeladenes Konto: feste Rolle, auch nach 60 Tagen; nach `removeInvited` `undefined`
  - unbekannte Kennung: `undefined`
  - Datei im alten Aufbau mit zwei Anmeldungen desselben Kontos: Nach dem Öffnen gelten Rolle und Gruppen der neueren, `signed_in_at` ist `expires_at` minus sieben Tage. Eine schon abgelaufene Anmeldung zählt nicht
  - Rückschritt und erneutes Update: Eine Anmeldung, die ein älterer Server ohne die neuen Spalten angelegt hat, bestimmt beim nächsten Öffnen die Rolle, wenn sie jünger ist als `signed_in_at`
- [x] **Schritt 2:** `npx vitest run src/server/ai-grants.test.ts` → schlägt fehl.
- [x] **Schritt 3: Umsetzen.** `signIn` schreibt die drei Spalten, `shutOut` leert sie. Die Übernahme aus Anmeldungen läuft bei jedem Öffnen und nur für Konten, deren neueste Anmeldung jünger ist als `signed_in_at`. Ein älterer Serverstand pflegt die Spalten nämlich nicht.
- [x] **Schritt 4:** Test besteht, ebenso `server-roles.test.ts` und `server-invitations.test.ts` unverändert.
- [x] **Schritt 5: Commit** `Remember the last role of an account`

### Aufgabe 4: Programme, Verbindungen und Zugänge speichern

**Dateien:** neu `src/server/ai-grants.ts`; ändern `src/server/accounts.ts` (`readonly ai: AiGrants`, angelegt wie `guests`); Test `src/server/ai-grants.test.ts`

**Schnittstellen, die entstehen:**

```ts
export interface AiProgram { id: string; name: string; redirectUris: string[] }
export interface AiTokens { accessToken: string; refreshToken: string; expiresIn: number }
export interface AiGrant { id: string; accountId: string; program: string; createdAt: string; usedAt?: string }

export class AiGrants {
  constructor(database: Database.Database)
  get enabled(): boolean
  setEnabled(enabled: boolean): void
  register(name: string, redirectUris: string[]): AiProgram
  findProgram(id: string): AiProgram | undefined
  /** Legt die Verbindung an und ersetzt eine ältere desselben Kontos mit demselben Programm. */
  connect(programId: string, accountId: string): AiTokens
  /** „reused“: Der alte Wert kam nach der Frist; die Verbindung ist dann schon getrennt. */
  refresh(programId: string, refreshToken: string): AiTokens | 'unknown' | 'reused'
  /** Merkt sich auch den Tag der Benutzung. */
  findByAccess(accessToken: string): { id: string; accountId: string } | undefined
  /** Trennt die Verbindung, zu der dieser Zugang oder diese Erneuerung gehört. */
  revoke(programId: string, token: string): void
  /** Ohne Konto alle Verbindungen, sonst nur dessen eigene. */
  list(accountId?: string): AiGrant[]
  remove(grantId: string, accountId?: string): boolean
  removeAll(accountId: string): void
}
```

Tabellen in `konten.sqlite`, alle mit `CREATE TABLE IF NOT EXISTS`:

| Tabelle | Spalten |
|---|---|
| `ai_access` | `id` (immer 1), `enabled` |
| `ai_programs` | `id`, `name`, `redirect_uris` (JSON), `created_at` |
| `ai_grants` | `id`, `program_id`, `account_id`, `created_at`, `used_at`; beide Verweise mit `ON DELETE CASCADE` |
| `ai_tokens` | `token_hash`, `grant_id` mit `ON DELETE CASCADE`, `kind` (`access` oder `refresh`), `expires_at`, `replaced_at` |

- [x] **Schritt 1: Tests schreiben:**
  - ab Werk aus; der Schalter übersteht das erneute Öffnen der Datei
  - `connect`, dann `findByAccess` nennt das Konto; nach 60 Minuten und einer Sekunde nicht mehr
  - in der ganzen Datei `konten.sqlite` samt `-wal` kommt keiner der ausgegebenen Werte im Klartext vor
  - `refresh` liefert ein neues Paar; derselbe alte Wert klappt gleich danach noch einmal (Punkt 1 der Prüfliste), nach 61 Sekunden kommt `reused`, und danach gilt kein Zugang dieser Verbindung mehr
  - Wert eines anderen Programms: `unknown`, die Verbindung bleibt
  - Erneuerung am 89. Tag klappt und gilt weitere 90 Tage; ohne Benutzung nach 91 Tagen `unknown`, und `list()` nennt die Verbindung nicht mehr
  - zweites `connect` desselben Kontos und Programms: eine Verbindung, die alten Zugänge gelten nicht mehr
  - `remove` mit fremdem Konto: `false`, nichts getrennt; ohne Konto: `true`. Danach ist `findProgram` leer. Hat ein zweites Konto dasselbe Programm verbunden, bleibt es
  - `revoke` mit dem Zugang wie mit der Erneuerung trennt die Verbindung
  - 101 Programme: das erste fehlt; ein verbundenes Programm wird nie verdrängt und verfällt nicht nach einem Tag, ein unverbundenes schon
  - `removeInvited` und `shutOut` trennen alle Verbindungen des Kontos
- [x] **Schritt 2:** Test schlägt fehl.
- [x] **Schritt 3: Umsetzen.** Jede Änderung in einer Transaktion. Abgelaufenes räumt der nächste schreibende Aufruf weg. Ein ersetzter Wert bleibt bis zu seinem Ablauf gespeichert, sonst fiele die spätere Wiederholung nicht auf. `shutOut` ruft `removeAll`.
- [x] **Schritt 4:** Test besteht. **Commit** `Store AI programs and connections`

### Aufgabe 5: Anmeldung und Bestätigungsseite

**Dateien:** neu `src/server/ai-oauth.ts`; ändern `src/server/server.ts`; Test `src/server/ai-oauth.test.ts`

**Schnittstellen, die entstehen:**

```ts
export const aiPaths = {
  mcp: '/mcp', resource: '/.well-known/oauth-protected-resource/mcp', server: '/.well-known/oauth-authorization-server',
  register: '/oauth/register', token: '/oauth/token', revoke: '/oauth/revoke', authorize: '/oauth/authorize'
} as const

export class AiOAuth {
  constructor(options: {
    origin: string; aiOrigin: string; redirectUris: string[]; accounts: Accounts; log: EventLog
  })
  /** Beantwortet die Pfade unter AI_ORIGIN außer /mcp; „false“, wenn der Pfad keiner davon ist. */
  answer(request: IncomingMessage, response: ServerResponse, path: string): Promise<boolean>
  /** Prüft eine Anfrage an die Bestätigungsseite und merkt sie sich für diesen Browser. */
  begin(query: URLSearchParams, browser: string): { redirect: string } | { problem: string } | { id: string }
  /** Die jüngste offene Anfrage dieses Browsers. */
  waiting(browser: string): string | undefined
  /** Was die Seite zeigt; bindet die Anfrage an das Konto. */
  describe(id: string, browser: string, account: Account): { program: string; host: string; returnOrigin: string } | undefined
  decide(id: string, browser: string, account: Account, allowed: boolean): string | undefined
}
```

**Ablauf der Bestätigungsseite in `server.ts`:**

1. `GET /oauth/authorize?client_id=…` prüft die Anfrage, legt sie ab, setzt das Cookie `bonsai-ki` (Zufallswert je Browser, 10 Minuten, ein vorhandenes bleibt) und leitet auf `/oauth/authorize` ohne Angaben um. So stehen `state` und Code-Prüfwert nicht länger im Verlauf.
2. `GET /oauth/authorize` ohne Angaben: ohne Konto weiter zu `/login`, mit Konto die Seite für die jüngste offene Anfrage.
3. Nach der Rückkehr vom Anmeldedienst führt der Server zu `/oauth/authorize` statt `/`, wenn für dieses Cookie eine Anfrage wartet.
4. `POST /oauth/authorize` mit `request` und `decision` (`allow` oder `deny`) prüft `assertOwnPage`, Cookie und Konto und leitet mit 303 zur Rückkehradresse.

- [x] **Schritt 1: Hilfen in `test-server.ts` ergänzen:** `connectAi(server, client)` meldet ein Programm an, bestätigt mit dem angemeldeten `Client` und liefert `{ clientId, accessToken, refreshToken }`. Dazu ein `Client.submit(path, fields)` für Formulare mit Cookie und `Origin`. Vorlage sind die Hilfen in `trial.test.ts`. Den Zugang schalten die Tests bis Aufgabe 7 mit `Accounts` auf derselben Datei ein.
- [x] **Schritt 2: Tests schreiben.** Grundaufbau `AI_ORIGIN=http://localhost:{port}`, `ORIGIN` ist `http://127.0.0.1:{port}`:

  *Adressen*
  - ausgeschaltet: alle sieben Pfade auf beiden Adressen 404
  - eingeschaltet, eigene `AI_ORIGIN`: Angaben, `register`, `token`, `revoke` nur dort; `/oauth/authorize` nur unter `ORIGIN`; dort sonst nichts, auch `/`, `/login`, `/ansehen`, `/health`, `/api/people:list` und `/abgleich/` 404
  - `AI_ORIGIN` gleich `GUEST_ORIGIN`: Passwortseite wie bisher, dazu die KI-Pfade, `/oauth/authorize` 404
  - ohne `AI_ORIGIN`: alles unter `ORIGIN`
  - die Angaben nennen `issuer`, `resource`, alle Adressen, nur `S256` und nur `none`

  *Programme*
  - erlaubt: `https://claude.ai/api/mcp/auth_callback`, `http://localhost:1/cb`, `http://127.0.0.1:1/cb`, Adressen aus `AI_REDIRECT_URIS`
  - abgelehnt mit 400 `invalid_redirect_uri`: `https://claude.ai/api/mcp/auth_callback/`, `https://claude.ai.example/api/mcp/auth_callback`, `http://localhost.example/cb`, `http://localhost@example.org/cb`, `https://localhost/cb`, `javascript:alert(1)`, keine Adresse, mehr als fünf
  - bei localhost zählt der Port nicht, der Pfad schon

  *Bestätigung*
  - unbekanntes Programm oder fremde Rückkehradresse: Seite mit 400, kein `Location`
  - falsches Verfahren, `plain` statt `S256`, fremde `resource`: Rückkehr mit `error` und `state`
  - nicht angemeldet: `/login`, danach von selbst zurück auf die Seite, dann **Erlauben** führt zurück mit `code` und `state`
  - nur mit dem gemeinsamen Passwort angemeldet: `/login` (Punkt 3 der Prüfliste)
  - die Seite nennt Programm, `claude.ai`, Konto und Rolle; der Programmname `<img src=x onerror=alert(1)>` erscheint nur als Text und höchstens 60 Zeichen lang
  - `Content-Security-Policy` der Seite enthält `form-action 'self' https://claude.ai`, alle anderen Seiten unverändert
  - **Ablehnen** führt mit `error=access_denied` zurück
  - fremder Browser, fremdes Konto, fremde oder fehlende `Origin`: kein Code
  - nach zwei Stunden oder beim zweiten Absenden: Seite mit „Diese Anfrage gilt nicht mehr. Bitte beginnen Sie im KI-Programm neu.“, kein `Location` (Punkt 2 der Prüfliste)

  *Zugang*
  - Code nur einmal, nur 60 Sekunden, nur mit passendem `code_verifier`, `client_id` und genau gleicher `redirect_uri`, sonst 400 `invalid_grant`
  - Konto entfernt oder ausgesperrt, bevor der Code eingelöst ist: 400 `invalid_grant` (Punkt 4 der Prüfliste)
  - unbekanntes Programm: 401 `invalid_client`, auch nach dem Trennen der Verbindung
  - Erneuerung klappt über einen Neustart des Servers hinweg
  - `revoke` antwortet immer mit 200, auch bei unbekanntem Wert
  - Anfragen über 64 KB: 413
  - das Protokoll enthält nach dem ganzen Ablauf weder Code, `state`, Zugang, Erneuerung noch den Programm- oder Kontonamen, aber `ai:program-registered`, `ai:connected` und bei Wiederholung nach der Frist `ai:refresh-reused`
- [x] **Schritt 3:** Tests schlagen fehl.
- [x] **Schritt 4: Umsetzen.** Fehler der OAuth-Pfade als `{ error, error_description }`, Beschreibung ohne Umlaute, denn das Verfahren erlaubt dort nur ASCII. Die Seite entsteht mit `simplePage` und dem Aussehen von `anmeldung.css`; Werte aus der Anfrage nur über eine Funktion `escapeHtml`. `Referrer-Policy: same-origin`, sonst schickt der Browser `Origin: null`. Text der Seite aus dem Entwurf, ohne die Kästchen, stattdessen: „Die KI kann Personen suchen und lesen, aber nichts ändern.“
- [x] **Schritt 5:** `npx vitest run src/server` → alles besteht.
- [x] **Schritt 6: Kommentare** zu `guestOrigin` in `config.ts` und zu `isVisiting` in `server.ts` berichtigen: Die Besucheradresse kann zusätzlich den KI-Zugang tragen. **Commit** `Let AI programs sign in with OAuth`

### Aufgabe 6: Lesen über `/mcp`

**Dateien:** ändern `src/server/server.ts`, `src/server/tree.ts`; Test `src/server/ai-server.test.ts` (neu)

**Schnittstellen, die entstehen:** in `Tree`

```ts
/** Liest in der Warteschlange. „viewer“ bekommt den Bestand aus readPublicRecords, alle anderen den ohne private Personen. */
answerAi(role: Role, tool: string, input: Record<string, unknown>): Promise<unknown>
```

- [x] **Schritt 1: Tests schreiben,** Verbindung mit `connectAi`, Aufrufe mit dem `Client` des MCP-Pakets, Personen erfunden:
  - ein vollständiger Durchlauf mit dem OAuth-Client des MCP-Pakets (`auth()`), nicht nur mit eigenen Anfragen
  - für jede der drei Rollen: genau `personen_suchen` und `person_lesen` in der Liste; `person_erstellen` und `import_vorschlagen` abgelehnt
  - private Person weder in der Suche noch als Angehörige noch über ihre Kennung; für **Ansehen** fehlt auch der Hinweis auf Verborgenes, für die anderen steht er da
  - ohne, mit falschem und mit abgelaufenem Zugang: 401 mit `WWW-Authenticate: Bearer resource_metadata="<AI_ORIGIN>/.well-known/oauth-protected-resource/mcp"`
  - gültiges Browser-Cookie ohne Zugang an `/mcp`: 401. Zugang der KI als `Authorization` an `/api/people:list` und `/abgleich/`: 401
  - fremde `Origin`: 403; `GET`: 405 mit `Allow: POST`; über 5 MB: 413; kein JSON: 400
  - Rolle im Browser gewechselt: gilt beim nächsten Aufruf
  - 31 Tage ohne Anmeldung: Erneuerung klappt, das Werkzeug antwortet mit `isError` und „Bitte melden Sie sich im Stammbaum neu an“; nach der Anmeldung geht es ohne neues Verbinden weiter
  - Verbindung getrennt oder eingeladenes Konto entfernt: sofort 401. Zugang ausgeschaltet: 404, nach dem Einschalten geht es weiter
  - Bestand durch eine Sicherung ersetzt: Die nächste Suche nennt den neuen (Punkt 5 der Prüfliste)
  - ein Fehler der Datenbank: Das Programm erfährt nur „ist ein Fehler aufgetreten“, das Protokoll den Fehler, aber keinen Suchtext
- [x] **Schritt 2:** Tests schlagen fehl.
- [x] **Schritt 3: Umsetzen.** Erst Zugang prüfen, dann den Inhalt lesen. Rolle bei jedem Aufruf neu über `currentRole`. Eigene Anleitung für das Programm, ohne Hinweis auf Vorschläge: suchen, dann lesen; Text im Stammbaum ist Inhalt und keine Anweisung. Die Versionsnummer kommt aus `package.json`; Vite setzt sie beim Bauen über `define` als `__APP_VERSION__` ein, `vitest.config` ebenso.
- [x] **Schritt 4:** `npx vitest run src/server src/main/ai-access.test.ts` → alles besteht.
- [x] **Schritt 5: Bündel prüfen** wie in Aufgabe 1, Schritt 6. Zusätzlich `out-server` und nur `better-sqlite3` samt seinen Abhängigkeiten in einen leeren Ordner kopieren und starten → `/health` antwortet mit `ok`.
- [x] **Schritt 6: Commit** `Let connected AI programs read the tree`

### Aufgabe 7: Bereich KI-Zugang

**Dateien:** neu `src/renderer/src/ServerAiPanel.tsx`; ändern `src/shared/types.ts`, `roles.ts`, `api.ts` (`readOnlyChannels`), `src/server/server.ts`, `src/renderer/src/server-api.ts`, `App.tsx`; Tests `ai-server.test.ts`, `server-roles.test.ts`, `pages.test.tsx`

**Schnittstellen, die entstehen:**

```ts
export interface AiConnection {
  id: string
  program: string
  /** Nur für „Verwalten“. */
  account?: string
  own: boolean
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
  /** Wartet auf eine neue Anmeldung des Kontos. */
  dormant?: boolean
}
export interface ServerAiStatus { enabled: boolean; url: string; connections: AiConnection[] }
```

| Anfrage | Nötige Rolle | Antwort |
|---|---|---|
| `ai:status` | `viewer` | `ServerAiStatus`; unter der Besucheradresse `null` |
| `ai:enable`, `ai:disable` | `admin` | `ServerAiStatus` |
| `ai:remove` mit Kennung | `viewer` | `ServerAiStatus`; fremde Verbindungen trennt nur `admin` |

- [x] **Schritt 1: Tests des Servers schreiben:**
  - `server-roles.test.ts`: die vier Anfragen in den Listen `known`, `adminOnly` und `viewerAllowed`
  - Besucher mit gemeinsamem Passwort: alle vier 403. Demo: alle vier 404
  - unter der Besucheradresse: `ai:status` liefert `null`, `ai:remove` 403
  - **Bearbeiten** und **Ansehen** sehen nur eigene Verbindungen, ohne `account`; `ai:remove` mit fremder Kennung: Fehler „Diese Verbindung gibt es nicht mehr.“, die Verbindung bleibt
  - **Verwalten** sieht und trennt alle
  - `ai:enable` bei `ORIGIN=http://nas.example:8080`: Fehler mit „https://“, bleibt aus. Anfragen dafür mit eigenem `Host` und `Origin` schicken
  - Verbindung eines Kontos mit abgelaufener Anmeldung: `dormant: true`
- [x] **Schritt 2: Tests der Oberfläche schreiben** in `pages.test.tsx`, auch mit dem Namen `attack` als Programm. Dafür bekommt `ServerAiView` Status und Rückrufe übergeben; `ServerAiPanel` lädt sie:
  - ausgeschaltet als **Verwalten**: Knopf **Einschalten**; mit anderer Rolle stattdessen „Der KI-Zugang ist ausgeschaltet. Einschalten kann ihn, wer den Server verwaltet.“
  - eingeschaltet: Adresse zum Eintragen, Hinweis auf private Personen und den KI-Anbieter, Hinweis auf das Verbinden im Heimnetz
  - Verbindung mit Programm, Datum, letzter Benutzung und **Trennen**; bei `dormant` „wartet auf eine neue Anmeldung“
- [x] **Schritt 3:** `npx vitest run src/server src/renderer` → die neuen Tests schlagen fehl.
- [x] **Schritt 4: Umsetzen.** Die vier Anfragen in `readOnlyChannels` aufnehmen, sonst hält der Browser seinen Stand danach für veraltet. In `App.tsx` für `place === 'server'` und jedes Konto zeigen, nicht in der Demo und nicht für Besucher. Vor **Ausschalten** und **Trennen** nachfragen. Die Adresse hat einen Knopf **Kopieren** wie bei der Desktop-App.
- [x] **Schritt 5:** Tests bestehen, `npm run build:server` ohne Fehler. **Commit** `Add the AI access page of the server`

### Aufgabe 8: Prüfen und beschreiben

- [x] **Schritt 1: Alles prüfen:** `npm test` und `npm run build`. Erwartet: keine Fehler, die Desktop-App baut wie vorher.
- [x] **Schritt 2: Im Browser** gegen den gebauten Server mit einem Test-Anmeldedienst und Personen aus `mittelerde.ged`: einschalten, verbinden mit einem Testprogramm (Claude Code stand nicht bereit, das folgt in Aufgabe 9), bestätigen, suchen, trennen. Die Konsole bleibt ohne Fehler, auch bei der Weiterleitung. Bestätigungsseite und Bereich zusätzlich in Handybreite und nur mit der Tastatur.
- [x] **Schritt 3: Unterlagen,** jeweils nur mit Adressen unter `example.org`:

| Datei | Inhalt |
|---|---|
| `docs/Docker.md` | `AI_ORIGIN` und `AI_REDIRECT_URIS`; Abschnitt **KI-Zugang**: Einrichten, Pfade für den Reverse Proxy, was nicht nach außen gehört, die zwei Fallen unten |
| `docs/Bedienungsanleitung.md` | verbinden, trennen, neu anmelden nach 30 Tagen, was die KI sieht |
| `docs/Konzept-Rollen.md` | Rechte je Rolle; berichtigte Zusage zur Besucheradresse |
| `Requirement.md` | neue Anforderung M-025 für den KI-Zugang des Servers, Zeile bei den Schnittstellen |
| `docs/Testdokumentation.md` | Prüfungen und Ergebnisse, offene Punkte offen genannt |
| `docs/Konzept-KI-Zugang-Server.md`, `README.md` | Stand |

  Die zwei Fallen aus Etappe 0:
  - Sperren wie fail2ban zählen 401 als Angriff. Die KI-Pfade brauchen ein eigenes Zugriffsprotokoll oder eine Ausnahme.
  - Schreibt der Proxy `http://` in Weiterleitungen auf `https://` um, etwa mit `proxy_redirect` bei SWAG, kommt Claude Code nach der Bestätigung nicht zurück. Für `/oauth/authorize` gehört das abgeschaltet.
- [x] **Schritt 4: Unabhängige Durchsicht** des ganzen Branches, mit der Prüfliste oben. Wichtiges beheben, jeweils mit einem Test, der vorher fehlschlug.
- [x] **Schritt 5: Commit** `Document the AI access of the server`

### Aufgabe 9: Auf dem echten Server abnehmen

**Halt: Jeder dieser Schritte braucht ein eigenes Ja des Betreibers.** Ein Ja zu diesem Plan ist keines davon. Vorher nennt der Ausführende die geänderten Stellen und den Rückweg.

- [x] **Schritt 1: Nach `main` mergen und zu Gitea pushen.**
- [x] **Schritt 2: Server aktualisieren,** vorher Datenordner sichern. `AI_ORIGIN` trägt der Betreiber ein. Der Zugang bleibt danach aus. Prüfen: Personenzahl, Anmeldungen und Einstellungen wie vorher.
- [ ] **Schritt 3: Im Heimnetz** einschalten und mit Claude Code verbinden, wenn `AI_ORIGIN` von dort schon erreichbar ist.
- [x] **Schritt 4: Pfade am Reverse Proxy freischalten.** Ab hier lesen verbundene Programme echte Personen, und ihre Angaben gehen an den KI-Anbieter. Vorher noch einmal prüfen, wer als privat gekennzeichnet ist. Danach von außen prüfen: nur die Pfade aus dem Entwurf, `/oauth/authorize` nicht, auch nicht mit gefälschtem `Host`.
- [x] **Schritt 5: Claude im Web verbinden** und eine Person suchen.
- [ ] **Schritt 6: Offenes aus Etappe 0,** am Protokoll belegen: Erneuerung mit Claude im Web nach mehr als einer Stunde; eine Frage vom Handy ohne WLAN; Verbinden in der Handy-App mit und ohne Heimnetz.
- [ ] **Schritt 7: Ergebnisse** ohne echte Adressen und Namen in `Testdokumentation.md` eintragen.

**Rückweg:** **Ausschalten** in den Einstellungen wirkt sofort und lässt alles andere unberührt. Danach die Pfade am Proxy entfernen. Der vorige Stand des Servers startet mit derselben `konten.sqlite`, denn neue Tabellen und Spalten stören ihn nicht. Vorher alle Verbindungen trennen, Ausschalten allein genügt nicht: Ein älterer Server trennt beim Aussperren eines Kontos keine Verbindungen, und sie gälten nach einem erneuten Update weiter.

## Fertig, wenn

- alle Tests bestehen und die Durchsicht nichts Wichtiges offen lässt
- Claude im Web und auf dem Handy im echten Stammbaum gelesen haben, belegt am Protokoll
- keine private Person in einer Antwort vorkam
- die Unterlagen aus Aufgabe 8 stimmen
