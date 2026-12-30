# Lese-API und Jahrestage: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Programme im Haus lesen die nächsten Geburtstage, Todestage, Hochzeitstage und ähnliche Tage vom Server, als JSON oder als Kalender zum Abonnieren.

**Aufbau:** Die Jahrestage berechnet eine reine Funktion in `src/shared`. Der Server gibt sie unter `/lesen/v1/` heraus; eigene Schlüssel in `konten.sqlite` regeln den Zugang. Der Stammbaum und der Geräteabgleich bleiben unverändert.

**Technik:** Node.js 26, TypeScript 7, better-sqlite3, React 19, Vitest 5 mit `renderToStaticMarkup`

**Entwurf:** [Konzept-Lese-API.md](Konzept-Lese-API.md), Etappe 1, freigegeben am 30.12.2026. Er gilt, wo dieser Plan schweigt. Etappe 2 (Seite in der App) und Etappe 3 (Personen lesen) gehören nicht dazu.

## Regeln für alle Aufgaben

- Beginn nach der Version 2.6.0. Eigener Branch `lese-api` in einem eigenen Worktree neben dem Projektordner. Entwurf und Plan sind der erste Commit, falls sie noch nicht auf `main` stehen.
- Nur eigene Dateien namentlich committen. Kein Push, kein Merge ohne Auftrag.
- Keine neue Abhängigkeit. In `konten.sqlite` kommt nur eine neue Tabelle hinzu, keine Spalte in einer vorhandenen.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Schlüssel stehen nie im Protokoll, in Fehlermeldungen oder in Testausgaben, Namen aus dem Stammbaum nie im Protokoll.
- Prüfen nur mit erfundenen Daten, nie mit der installierten App oder dem echten Server.
- Nach jeder Aufgabe bestehen die genannten Tests und beide Typprüfungen (`npx tsc --noEmit -p tsconfig.node.json` und `-p tsconfig.web.json`).

## Festlegungen dieses Plans

Die ersten vier weichen vom Entwurf ab, die übrigen ergänzen ihn.

| Punkt | Festlegung | Grund |
|---|---|---|
| Fehlversuche | **keine Begrenzung je Internetadresse** | Hinter dem Reverse Proxy kennt der Server die Adresse nicht verlässlich. Eine Grenze für alle zusammen könnte Home Assistant aussperren. Ein Schlüssel aus 32 zufälligen Bytes lässt sich nicht erraten |
| Ruhender Zugang | Es zählt die zuletzt bekannte Rolle des Kontos, **ohne die 30 Tage** des KI-Zugangs | Sonst fiele die Anzeige aus, sobald sich einen Monat lang niemand im Browser anmeldet. Eine entzogene Gruppe bemerkt der Server erst bei der nächsten Anmeldung; bis dahin entfernt ein anderer Verwalter den Zugang von Hand |
| Kalender | Beim Anlegen wählt man **Programm (JSON)** oder **Kalender**. Jeder Zugang hat genau einen Schlüssel, der nur dafür gilt | ein Schlüssel, eine Anzeige, einzeln zu entfernen |
| **Ohne Alter und Jahr** mit `rund=1` | wird mit 400 abgelehnt | Der Filter verriete das Alter trotzdem |
| Ändern eines Zugangs | gibt es nicht; entfernen und neu anlegen | hält die Seite einfach |
| Unbekannte Lebenslage | verstorben ist, wer einen Tod, eine Bestattung oder eine Einäscherung hat oder vor mehr als 110 Jahren geboren ist. Ohne Geburtsjahr und Tod bleibt es offen; dann gibt es weder Geburtstag noch Gedenktag | sonst fehlten Vorfahren ohne Sterbeeintrag beim Gedenken |
| Hochzeitstag | Keiner der beiden ist verstorben, und die Heirat liegt höchstens 80 Jahre zurück; sonst ist es ein Gedenktag. Ein fehlendes Geburtsjahr stört nicht | bei angeheirateten Personen fehlt es oft |
| Status der Partnerschaft | nur `ended`, eine eingetragene Scheidung oder Annullierung (`ANUL`) schließt aus, `unknown` nicht | Importierte Paare haben immer `unknown` |
| Weitere Tage | feste Liste: `BAPM`, `CHR`, `CHRA`, `CONF`, `FCOM`, `BARM`, `BASM`, `BLES`, `ORDN`, `GRAD`, bei Paaren `ENGA` | Beruf, Wohnort oder Testament sind keine Jahrestage |
| Bezeichnung weiterer Tage | nur aus den Tabellen in `details.ts` | Inhalt, Beschreibung und Notiz gehen nie hinaus |
| Runde Jahre | alle zehn Jahre, 25 und 75; 18 nur beim Geburtstag | ein 18. Todestag ist kein runder |
| Kennung der Person | steht auch bei privaten Personen in der Antwort | zufällig und ohne Aussage; Programme erkennen daran dieselbe Person |
| Tag des Ereignisses selbst | zählt nicht; Jahrestage beginnen mit dem ersten Jahr | „wird 0“ ergibt keinen Sinn |

## Worauf die Prüfung am Ende achten soll

1. Der Server ist unter `GUEST_ORIGIN` öffentlich: `/lesen/v1/` antwortet dort mit 404, auch mit gültigem Schlüssel (Aufgabe 4).
2. Eine private Person steht in keiner Antwort eines Zugangs ohne Freigabe, auch nicht als Partner (Aufgaben 1 und 4).
3. „vor 12.3.1950“, Zeiträume und julianische Angaben erscheinen nicht als genauer Tag (Aufgabe 1).
4. Kurz nach Mitternacht in Berlin zeigt der Server schon den neuen Tag, obwohl der Container in Weltzeit läuft (Aufgabe 4).
5. Ruht ein Zugang, meldet der Kalender einen Fehler statt leer zu sein. Kalenderprogramme löschen sonst alle Termine (Aufgabe 4).

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/shared/date-check.ts` | `readExactDay` |
| `src/shared/anniversaries.ts` (neu, mit Test) | Jahrestage berechnen |
| `src/server/calendar.ts` (neu, mit Test) | Kalenderformat |
| `src/server/read-grants.ts` (neu, mit Test), `accounts.ts` | Zugänge |
| `src/server/read-api.ts` (neu), `server-read.test.ts` (neu) | Adressen und Antworten |
| `src/server/config.ts`, `tree.ts`, `server.ts` | Zeitzone, Bestand, Weiche |
| `src/shared/types.ts`, `roles.ts`, `api.ts` | Typen, Rechte, Kanäle |
| `src/renderer/src/ReadAccessPanel.tsx` (neu), `server-api.ts`, `settings-sections.ts`, `useSectionSources.ts`, `App.tsx` | Einstellungsseite |
| `compose.swag.yaml`, `.env.example`, `HelpPage.tsx`, `docs/` | Betrieb und Unterlagen |

---

### Aufgabe 1: Jahrestage berechnen

**Dateien:** `src/shared/date-check.ts`, `date-check.test.ts`, `src/shared/people-check.ts`; neu `src/shared/anniversaries.ts`, `anniversaries.test.ts`

**Liefert:**

```ts
// date-check.ts: nur, wenn die ganze Angabe ein genauer, gültiger Tag mit vierstelligem Jahr ist
export interface ExactDay { day: number; month: number; year: number }
export function readExactDay(date: string | undefined): ExactDay | undefined

// people-check.ts: vorhandene Funktion und Grenze herausgeben
export const longestLife = 110
export const isBuried: (person: Person) => boolean

// anniversaries.ts
export const anniversaryKinds = ['geburtstag', 'todestag', 'hochzeitstag', 'gedenktag', 'weitere'] as const
export type AnniversaryKind = typeof anniversaryKinds[number]
export const defaultKinds: AnniversaryKind[] = ['geburtstag', 'todestag', 'hochzeitstag']

export interface Anniversary {
  art: AnniversaryKind
  /** JJJJ-MM-TT */
  datum: string
  inTagen: number
  /** Beide fehlen bei „hideAge“. */
  jahre?: number
  rund?: boolean
  personen: Array<{ id: string; name: string }>
  text: string
}

export interface AnniversaryOptions {
  /** Heutiger Tag als JJJJ-MM-TT. */
  today: string
  kinds: readonly AnniversaryKind[]
  /** 0 bis 366; 0 heißt nur heute. */
  days: number
  roundOnly?: boolean
  hideAge?: boolean
}

/** „key“ ist für denselben Jahrestag jedes Jahr gleich und enthält keine Namen. */
export function findAnniversaries(
  people: Person[], relationships: Relationship[], options: AnniversaryOptions
): Array<Anniversary & { key: string }>
```

`key` besteht aus Anlass und Kennung: `geburt:<person>`, `tod:<person>`, `heirat:<beziehung>`, `ereignis:<ereignis>`. Er wird vom Kalender gebraucht und steht nicht in der JSON-Antwort. Private Personen kennt die Funktion nicht; wer sie aufruft, lässt sie vorher weg.

**Texte:**

| Art | Text | Ohne Alter |
|---|---|---|
| Geburtstag | Anna Probe wird 40 | Geburtstag von Anna Probe |
| Todestag | 10. Todestag von Karl Probe | Todestag von Karl Probe |
| Hochzeitstag | 12. Hochzeitstag von Eva und Paul Probe | Hochzeitstag von Eva und Paul Probe |
| Hochzeitstag nach 25, 50, 60, 65 Jahren | Silberne, Goldene, Diamantene, Eiserne Hochzeit von … | Hochzeitstag von … |
| Gedenktag, Geburt | 100. Geburtstag von Karl Probe | Geburtstag von Karl Probe |
| Gedenktag, Heirat | 50. Hochzeitstag von … | Hochzeitstag von … |
| Weitere | Taufe von Lena Probe vor 10 Jahren, bei einem Jahr „vor 1 Jahr“ | Taufe von Lena Probe |

Bei gleichem Nachnamen heißt es „Eva und Paul Probe“, sonst „Eva Muster und Paul Probe“. Fehlt ein Vorname, stehen beide Namen ganz da.

- [ ] **Schritt 1: Tests für `readExactDay`.** Diese Angaben ergeben den 12.3.1950: `12.3.1950`, `12.03.1950`, `1950-03-12`, `12. März 1950`, `12 MAR 1950`, mit Leerzeichen am Rand. Kein Ergebnis: `um 12.3.1950`, `vor 12.3.1950`, `ABT 12 MAR 1950`, `BET 1 MAR 1950 AND 2 MAR 1950`, `@#DJULIAN@ 12 MAR 1950`, `JULIAN 12 MAR 1950`, `12.3.1950 v. Chr.`, `März 1950`, `12. März`, `1950`, `31.2.1950`, leer.
- [ ] **Schritt 2: Tests für `findAnniversaries`,** heute ist der 10.3.2027:
  - geboren 12.3.1987: `datum` 2027-03-12, `inTagen` 2, `jahre` 40, `rund` true; heute geboren vor 30 Jahren: `inTagen` 0; gestern: erscheint erst mit `days: 366`, dann am 9.3.2028.
  - `today: '2027-12-30'`, geboren 2.1.2000, `days: 5`: `datum` 2028-01-02, `jahre` 28.
  - geboren 29.2.2000: 2027 am 28.2., 2028 am 29.2.
  - geboren 2027 oder später: nichts vor dem ersten Jahrestag.
  - Tod ohne Datum, Tod mit Datum, `BURI`, `CREM` und geboren 1916 ohne Tod: kein `geburtstag`, aber ein `gedenktag`. Geboren am 12.3.1917 ohne Tod: `geburtstag` mit 110.
  - Hochzeit: beide leben; Partner ohne Geburtsjahr; Status `unknown` zählt; `ended`, `ANUL` und Scheidung ohne Datum schließen aus, auch beim Gedenktag; ein Partner tot ergibt `gedenktag`; Heirat vor 81 Jahren ergibt `gedenktag`; fehlt ein Partner in `people`, erscheint nichts.
  - Weitere: `BAPM` und `ENGA` erscheinen, `OCCU`, `WILL`, `BURI` und ein unbekannter Typ nicht. `value`, `description`, `notes` und `place` stehen nirgends in `JSON.stringify` des Ergebnisses.
  - `roundOnly`: 18 beim Geburtstag ja, beim Todestag nein; 25, 30, 75 ja; 35 und 65 nein.
  - `hideAge`: weder `jahre` noch `rund`, keine Ziffer im Text.
  - alle Texte der Tabelle; Reihenfolge nach Datum, dann nach der Reihenfolge der Arten, dann nach Text (`localeCompare` mit `de`).
- [ ] **Schritt 3:** `npx vitest run src/shared/date-check.test.ts src/shared/anniversaries.test.ts` schlägt fehl, weil es die Funktionen nicht gibt.
- [ ] **Schritt 4: Umsetzen.** `readExactDay` nutzt die vorhandenen Muster aus `patterns`, verlangt aber, dass ein Treffer die ganze bereinigte Angabe ausmacht. Tage zählen mit `Date.UTC`, damit die Sommerzeit nichts verschiebt.
- [ ] **Schritt 5:** Dieselben Tests und `npx vitest run src/shared/people-check.test.ts` bestehen.
- [ ] **Schritt 6: Commit** `Calculate upcoming anniversaries`

### Aufgabe 2: Kalenderformat

**Dateien:** neu `src/server/calendar.ts`, `calendar.test.ts`

**Nutzt:** `Anniversary & { key: string }` aus Aufgabe 1

**Liefert:**

```ts
export function toCalendar(entries: Array<Anniversary & { key: string }>, now: Date): string
```

- [ ] **Schritt 1: Tests.**
  - Beginnt mit `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:-//Ancestry Bonsai//Jahrestage//DE`, `CALSCALE:GREGORIAN`, `X-WR-CALNAME:Jahrestage`; jede Zeile endet mit CRLF, auch die letzte.
  - Je Eintrag: `DTSTART;VALUE=DATE:20270312`, `DTEND;VALUE=DATE:20270313` (der Folgetag, auch über das Jahresende), `SUMMARY`, `DTSTAMP` in Weltzeit, `TRANSP:TRANSPARENT`.
  - `UID` ist `<32 Zeichen SHA-256 von key>-<Jahr>@ancestry-bonsai`. Sie bleibt gleich, wenn sich nur Datum oder Name ändern, und enthält weder Namen noch `key`.
  - Komma, Semikolon, umgekehrter Schrägstrich und Zeilenumbruch im Namen sind maskiert; ein Name mit `\r\nBEGIN:VEVENT` erzeugt keinen zweiten Termin.
  - Keine Zeile ist länger als 75 Bytes; ein langer Name mit Umlauten ist nach dem Zusammenfügen unverändert.
  - Ohne Einträge entsteht ein gültiger leerer Kalender.
- [ ] **Schritt 2:** `npx vitest run src/server/calendar.test.ts` schlägt fehl.
- [ ] **Schritt 3: Umsetzen.** Umbrechen nach Bytes, nie innerhalb eines Zeichens.
- [ ] **Schritt 4:** Der Test besteht.
- [ ] **Schritt 5: Commit** `Write anniversaries as a calendar`

### Aufgabe 3: Zugänge speichern

**Dateien:** neu `src/server/read-grants.ts`, `read-grants.test.ts`; `src/server/accounts.ts`, `src/shared/types.ts`

**Liefert:**

```ts
// types.ts
export type ReadAccessUse = 'programm' | 'kalender'
export interface ReadAccessInput {
  name: string
  use: ReadAccessUse
  kinds: AnniversaryKind[]
  includePrivate: boolean
  hideAge: boolean
}
export interface ReadAccess extends ReadAccessInput {
  id: string
  /** Name des Kontos, das den Zugang angelegt hat. */
  account: string
  createdAt: string
  /** Tag der letzten Benutzung. */
  usedAt?: string
  /** Das Konto hat die Rolle „Verwalten“ nicht mehr. */
  dormant?: boolean
  /** So viele Jahrestage der nächsten zwölf Monate fehlen, weil sie private Personen betreffen. */
  hidden?: number
}

// read-grants.ts
export class ReadGrants {
  constructor(database: Database.Database)
  create(accountId: string, input: unknown): string   // der Schlüssel, 43 Zeichen
  find(key: string, use: ReadAccessUse): (ReadAccessInput & { id: string; accountId: string }) | undefined
  list(): Array<ReadAccess & { accountId: string }>
  remove(id: unknown): void
}

// accounts.ts
readonly readers: ReadGrants
/** Die zuletzt bekannte Rolle, ohne zeitliche Grenze. */
lastRole(accountId: string): Role | undefined
```

Tabelle `read_access`: `id`, `token_hash` (eindeutig), `account_id` mit `ON DELETE CASCADE`, `name`, `use`, `kinds` (JSON), `include_private`, `hide_age`, `created_at`, `used_at`.

- [ ] **Schritt 1: Tests.**
  - `create` liefert 43 Zeichen; in der Datei steht der Schlüssel nirgends, nur seine Prüfsumme.
  - `find` mit der falschen Verwendung, einem unbekannten oder einem entfernten Schlüssel liefert `undefined`.
  - Abgelehnt mit deutschem Satz: leerer Name („Bitte einen Namen für den Zugang eingeben.“), keine oder eine unbekannte Art, unbekannte Verwendung, der 51. Zugang.
  - Fehlt `includePrivate` oder ist es nicht genau `true`, gilt nein. Der Name wird auf 60 Zeichen gekürzt.
  - `used_at` ändert sich höchstens einmal am Tag.
  - `lastRole`: nach 31 Tagen ohne Anmeldung noch `admin`; nach `shutOut` und nach geänderten Gruppen `undefined`; nach einer Anmeldung als `editor` `editor`.
  - Entfernen des Kontos entfernt seine Zugänge.
- [ ] **Schritt 2:** `npx vitest run src/server/read-grants.test.ts` schlägt fehl.
- [ ] **Schritt 3: Umsetzen** nach dem Muster von `AiGrants`, mit `randomToken` und `hashToken` von dort.
- [ ] **Schritt 4:** Der Test und `npx vitest run src/server/ai-grants.test.ts` bestehen.
- [ ] **Schritt 5: Commit** `Store keys for programs that read anniversaries`

### Aufgabe 4: Adressen auf dem Server

**Dateien:** neu `src/server/read-api.ts`, `server-read.test.ts`; `src/server/config.ts`, `tree.ts`, `server.ts`

**Liefert:**

```ts
// config.ts, in ServerConfig: aus TZ, sonst „Europe/Berlin“
timeZone: string

// tree.ts
readAnniversaryRecords(includePrivate: boolean): Promise<{ people: Person[]; relationships: Relationship[] }>

// read-api.ts
export const readPath = '/lesen/v1/'
export const todayIn = (timeZone: string, now?: Date): string   // JJJJ-MM-TT
export async function answerReader(
  request: IncomingMessage, response: ServerResponse, url: URL,
  context: { accounts: Accounts; tree: Tree; timeZone: string; log: EventLog }
): Promise<void>
```

`readAnniversaryRecords(false)` lässt private Personen und jede Beziehung weg, an der eine beteiligt ist.

| Antwort | Wann |
|---|---|
| 200 | JSON mit `stand` und `jahrestage`, oder `text/calendar; charset=utf-8` |
| 400 | unbekannte Angabe, doppelte Angabe, Wert außerhalb der Grenzen, `rund=1` bei „Ohne Alter und Jahr“ |
| 401 | `/jahrestage` ohne gültigen Schlüssel, mit `WWW-Authenticate: Bearer` |
| 403 | ruhender Zugang; eine Art, die der Zugang nicht erlaubt; Kopf `Origin` einer fremden Seite |
| 404 | unbekannter Pfad, falscher Kalenderschlüssel, andere Adresse als `ORIGIN`, Demo |
| 405 | andere Methode als GET oder HEAD, mit `Allow: GET, HEAD` |

- [ ] **Schritt 1: Tests für `TZ`.** Ohne Angabe `Europe/Berlin`; `Europe/Vienna` gilt; `Mond/Krater` wird mit „TZ ist keine bekannte Zeitzone.“ abgelehnt. `todayIn('Europe/Berlin', new Date('2027-03-09T23:30:00Z'))` ist `2027-03-10`.
- [ ] **Schritt 2: Tests über HTTP** mit `startTestServer`, `startIssuer` und Tagen relativ zu heute. Die Zugänge legt `accounts.readers` über einen eigenen Helfer im Test an.
  - Antwort wie im Entwurf, ohne `key`. Vorgaben: 30 Tage, höchstens 100, die erlaubten unter den ersten drei Arten; erlaubt der Zugang keine davon, alle erlaubten.
  - Jede Zeile der Tabelle oben. Bei `tage`: 0 und 366 gelten, −1, 367, `1.5` und leer nicht; bei `anzahl`: 1 und 500 gelten, 0 und 501 nicht.
  - Unter `GUEST_ORIGIN` und einer eigenen `AI_ORIGIN` kommt auch mit gültigem Schlüssel 404.
  - Ein Kalenderschlüssel öffnet `/jahrestage` nicht, ein Programmschlüssel den Kalender nicht. Ein Schlüssel hinter `?` und ein Sitzungscookie öffnen nichts.
  - Private Person, privater Partner und gelöschte Person fehlen; mit Freigabe erscheinen die privaten, aber Ort und Notiz stehen nirgends in der Antwort.
  - Nach Verlust der Rolle antworten JSON und Kalender mit 403, nach neuer Anmeldung als Verwalter wieder mit 200. Ein entfernter Zugang gilt sofort nicht mehr.
  - Der Kalender reicht 365 Tage weit und beachtet Arten und beide Kästchen.
  - Protokoll: Modul `read`, Ereignis `list` oder `calendar`, mit Kennung des Zugangs und Anzahl; weder Schlüssel noch Namen noch Adresse.
- [ ] **Schritt 3:** `npx vitest run src/server/server-read.test.ts` schlägt fehl.
- [ ] **Schritt 4: Umsetzen.** Die Weiche steht in `server.ts` nach `answerAi` und vor `/health` und verlangt `accounts`, `tree` und `hostOf(request) === ownHost`; sonst 404.
- [ ] **Schritt 5:** `npx vitest run src/server` besteht.
- [ ] **Schritt 6: Commit** `Answer programs that ask for anniversaries`

### Aufgabe 5: Zugänge verwalten

**Dateien:** `src/shared/roles.ts`, `api.ts`, `src/server/server.ts`, `server-roles.test.ts`, `server-read.test.ts`; neu `src/renderer/src/ReadAccessPanel.tsx`; `server-api.ts`, `settings-sections.ts`, `useSectionSources.ts`, `App.tsx`, `pages.test.tsx`, `settings-sections.test.ts`, `useSectionSources.test.ts`

**Liefert:** die Kanäle `reader:list`, `reader:create` und `reader:remove`, alle nur für `admin` und in `readOnlyChannels`.

```ts
// server-api.ts
export const listReaders = (): Promise<ReadAccess[]> => invoke('reader:list')
/** Schlüssel oder Kalenderadresse; der Server kennt sie danach nicht mehr. */
export const createReader = (input: ReadAccessInput): Promise<{ url: string; key?: string }> => invoke('reader:create', input)
export const removeReader = (id: string): Promise<void> => invoke('reader:remove', id)
```

**Muster:** Vorbild ist `DeviceAccessPanel.tsx`. Vor Schritt 1 `ui-consistency:finding-patterns` ausführen und die Liste hier bestätigen:

| Rolle auf der Seite | So bauen es die anderen Bereiche |
|---|---|
| Rahmen | `section.card.sync-panel` mit `aria-labelledby="settings-section-title"` |
| Formular | `form.form-grid`, Knöpfe in `div.person-actions` |
| Gruppe von Kästchen | `fieldset` mit `legend`, wie `DetailFields.tsx` |
| Einmal gezeigter Wert | schreibgeschütztes Feld, beim Hineingehen markiert, **Kopieren** und **Fertig** |
| Liste | `h3` und `ul.sync-devices`, Knopf mit `aria-label` samt Namen |
| Rückfrage, Fehler, Meldung | `window.confirm`, `p.field-error[role=alert]`, `p[role=status]` |

- [ ] **Schritt 1: Tests für Server und Rechte.** Die drei Kanäle stehen in den Listen von `server-roles.test.ts`. Bearbeiten, Ansehen und Besucher bekommen 403. Nach `reader:create` gelingt eine Änderung am Stammbaum ohne 409. `url` ist `<ORIGIN>/lesen/v1/jahrestage` mit `key` oder die Kalenderadresse ohne `key`. `reader:list` enthält keinen Schlüssel, nennt `dormant` und bei Zugängen ohne private Personen `hidden`.
- [ ] **Schritt 2: Tests für die Oberfläche.**
  - Bereich **Lesezugänge für Programme** in „Personen und Programme“ nach „KI-Zugang“, nur auf dem Server, nur für Verwalten, nicht in der Demo. Zustand: „Zugänge: 2“ oder „Noch keine Zugänge“.
  - Formular: Name (Platzhalter „z. B. Home Assistant“), Verwendung „Programm (JSON)“ oder „Kalender zum Abonnieren“, die fünf Arten mit den ersten drei angekreuzt, **Auch private Personen** und **Ohne Alter und Jahr** aus.
  - Unter **Auch private Personen**: „Das Programm bekommt dann Namen und Jahrestage privater Personen, aber keine Orte, Notizen oder Bilder. Ohne dieses Kästchen fehlen lebende Personen, die Sie als privat gekennzeichnet haben.“
  - Bei „Kalender“ zusätzlich: „Wer die Adresse kennt, sieht die Termine. Geben Sie sie nur Personen und Programmen, die das dürfen.“
  - Nach dem Anlegen: „Nur jetzt zu sehen.“
  - Liste: Name, Verwendung, angelegt von und am, zuletzt benutzt; „ruht, weil das Konto nicht mehr verwaltet“; „In den nächsten zwölf Monaten fehlen 7 Jahrestage privater Personen.“, bei einem „fehlt 1 Jahrestag“.
  - **Entfernen** fragt nach. Namen mit `<` erscheinen maskiert.
- [ ] **Schritt 3:** Die Tests schlagen fehl.
- [ ] **Schritt 4: Umsetzen.** `hidden` ist die Differenz zweier Aufrufe von `findAnniversaries` über 365 Tage; je Liste wird der Bestand nur zweimal gelesen, nicht je Zugang.
- [ ] **Schritt 5:** `npx vitest run src/server src/renderer` und die Typprüfungen bestehen.
- [ ] **Schritt 6: Commit** `Manage reading access for programs in the settings`

### Aufgabe 6: Betrieb und Unterlagen

**Dateien:** `compose.swag.yaml`, `.env.example`, `HelpPage.tsx`, `pages.test.tsx`, `docs/Docker.md`, `docs/Bedienungsanleitung.md`, `Requirement.md`, `README.md`

- [ ] **Schritt 1: `compose.swag.yaml`.** `TZ: ${TZ:-Europe/Berlin}`, denn die Datei `.env` erreicht den Container dort nicht. Dazu ein Block `location /lesen/v1/kalender/` mit `access_log off;`, nach dem Muster von `/oauth/`. `docker compose -f compose.yaml -f compose.swag.yaml config` mit erfundenen Werten läuft ohne Fehler; ist Docker hier nicht vorhanden, gehört das zur Prüfung im Homelab.
- [ ] **Schritt 2: `Docker.md`.** `TZ` in der Tabelle der Einstellungen. Neuer Abschnitt „Lesezugänge für Programme“ nach „KI-Zugang“: Einrichten, Angaben, Beispielantwort, Beispiel für Home Assistant, Kalender, Fehlernummern, Reverse Proxy ohne Zugriffsprotokoll, 401 und fail2ban, entzogene Rolle, Rückkehr zu einer älteren Version. Klar benennen: **nicht ins Internet freigeben**, Google Kalender geht deshalb nicht.
- [ ] **Schritt 3: Bedienungsanleitung und Hilfe.** Zeile in der Tabelle der Einstellungen, kurzer Abschnitt mit den Regeln, welche Tage erscheinen, und dem Rat, vorher „Bestand prüfen“ zu öffnen. Die Hilfe nennt den Bereich nur auf dem Server; dazu ein Test.
- [ ] **Schritt 4: `Requirement.md` und README** um die Funktion ergänzen, ohne Versionsnummer.
- [ ] **Schritt 5:** `npx vitest run src/renderer` besteht.
- [ ] **Schritt 6: Commit** `Document reading access for programs`

### Aufgabe 7: Im Ganzen prüfen

**Dateien:** `docs/Testdokumentation.md`, `docs/Konzept-Lese-API.md`

- [ ] **Schritt 1:** `npm test`, `npm run build` und `npm run build:server` bestehen.
- [ ] **Schritt 2: Gebauter Server lokal** mit einem erfundenen Stammbaum, dessen Tage relativ zu heute liegen: Geburtstage heute, morgen und im neuen Jahr, 29. Februar, private Person, verwitwetes und geschiedenes Paar. Beide Verwendungen mit `curl` abrufen, Zugang entfernen, Rolle entziehen.
- [ ] **Schritt 3: Einstellungsseite** bei 1280 × 800 und 375 × 800 ansehen, auch nur mit der Tastatur.
- [ ] **Schritt 4: Rückweg.** Dieselbe `konten.sqlite` mit den Quelltexten der vorigen Version öffnen: Anmeldung und Einstellungen gehen. Danach gelten die Zugänge in der neuen Fassung wieder.
- [ ] **Schritt 5: Gegen die Muster und „Worauf die Prüfung am Ende achten soll“ prüfen,** durch jemanden, der den Code nicht geschrieben hat.
- [ ] **Schritt 6: Mit dem Benutzer, je mit eigenem Ja:** Docker-Test im Homelab samt Zugriffsprotokoll von SWAG, Beispiel in Home Assistant, Kalender auf dem Handy. Erst danach gilt das Beispiel in `Docker.md` als geprüft.
- [ ] **Schritt 7: Ergebnisse eintragen,** auch was nicht geprüft ist, und den Status des Entwurfs anpassen.
- [ ] **Schritt 8: Commit** `Record the checks of reading access`

**Halt:** Merge nach `main`, Push zu Gitea, neue Versionsnummer, Server, Demo und GitHub brauchen je ein eigenes Ja.

**Rückweg:** Der Stammbaum bleibt unverändert. Die vorige Version beachtet die neue Tabelle nicht; die Zugänge ruhen dort und gelten nach dem nächsten Update wieder. Wer das nicht will, entfernt sie vorher.
