# Kontenliste auf dem Server: Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status: am 01.01.2027 freigegeben und umgesetzt; seit dem 01.01.2027 in `main` und seit 2.15.0 enthalten.**

**Ziel:** Wer verwaltet, sieht unter **Einstellungen → Konten** alle, die ein Konto auf dem Server haben, und kann ein Konto überall abmelden.

**Aufbau:** Alle Angaben stehen schon in `konten.sqlite`. Dazu kommen zwei Anfragen (`account:list`, `account:sign-out`) und eine Seite, die die bisherige Liste der Eingeladenen ersetzt.

**Technik:** TypeScript 7, better-sqlite3, React 19, Vitest 5

**Entwurf:** [Konzept-Naechste-Funktionen.md](Konzept-Naechste-Funktionen.md#6-kontenliste-auf-dem-server), Nr. 6; Etappe 3 in [Konzept-Rollen.md](Konzept-Rollen.md#etappen). Sie gelten, wo dieser Plan schweigt.

## Seit dem Konzept geändert

| Damals (30.12.2026) | Heute |
|---|---|
| **Überall abmelden** beendet Anmeldungen und KI-Verbindungen | Seit 2.6.0 gibt es außerdem **Lesezugänge für Programme**, die an einem Konto hängen und ohne Anmeldung weiterlaufen. Das Konzept nennt sie nicht. |
| „Abmelden sperrt niemanden aus“ | Gilt nur für Konten vom Anmeldedienst. Eingeladene haben kein Passwort und kommen nur mit einer neuen Einladung zurück. |
| Eingeladene stehen in einer Liste | unverändert, seit 2.3.0 unter **Einstellungen → Verwandte und Bekannte einladen** |
| Alle Angaben stehen schon in `konten.sqlite` | unverändert, es braucht keine neue Spalte |

## Regeln für alle Aufgaben

- Keine neue Tabelle oder Spalte, keine neue Abhängigkeit. Die Datenbank des Stammbaums und der Abgleich bleiben unberührt.
- Nur die Server-Fassung; Desktop-App, Android-App und Demo zeigen die Seite nicht.
- Texte auf Deutsch, Bezeichner und Commit-Nachrichten auf Englisch.
- Geprüft wird nur mit erfundenen Konten in einem Wegwerf-Ordner.
- Commit, Push, Version, Server und echte Geräte nur nach eigenem Auftrag.

## Festlegungen dieses Plans

| Punkt | Festlegung | Grund |
|---|---|---|
| Wo | Der Bereich **Verwandte und Bekannte einladen** heißt **Konten**. Oben das Formular zum Einladen, darunter eine Liste aller Konten. Nur **Verwalten**. | Konzept: nur eine Liste |
| Je Konto | Name, **Anmeldedienst** oder **Einladung**, Rolle, **angemeldet am** bzw. bei Eingeladenen **zuletzt benutzt am**, Zahl der Geräte, KI-Verbindungen und Lesezugänge. Das eigene Konto trägt **(Sie)**. | Der Server kennt bei Eingeladenen nur den Tag der Benutzung. |
| Rolle unbekannt | Nach geänderten Gruppen oder entzogener Rolle: **Rolle erst nach der nächsten Anmeldung bekannt** | Eine alte Rolle anzuzeigen wäre falsch. |
| **Überall abmelden** | Beendet alle Anmeldungen im Browser, alle KI-Verbindungen samt noch nicht eingelösten Bestätigungen und offene QR-Codes für Geräte; bei Eingeladenen auch eine offene Einladung. | Sonst käme direkt danach wieder ein Zugang zustande. |
| Eigenes Konto | Der gerade benutzte Browser bleibt angemeldet. | Konzept |
| Rolle nach dem Abmelden | Die zuletzt bekannte Rolle bleibt gespeichert. | Sonst ruhten die Lesezugänge eines Verwalters, etwa ein Kalender. `shutOut` wird dafür nicht benutzt. |
| Verbundene Geräte | Bleiben verbunden. Hat das Konto Geräte, fragt eine zweite Rückfrage: **Auch die Geräte trennen?** mit ihren Namen. **Abbrechen** dort lässt nur die Geräte verbunden. | Konzept; zwei Rückfragen, weil `window.confirm` nur Ja und Nein kennt |
| Lesezugänge | Bleiben bestehen. Die Seite nennt ihre Zahl und verweist auf **Lesezugänge für Programme**. | Sie werden dort einzeln entfernt. |
| Rückfrage | Beim Anmeldedienst: Wer dort noch berechtigt ist, kann sich sofort neu anmelden; gesperrt wird dort. Bei Eingeladenen: Für den Zutritt braucht es danach eine neue Einladung. | Abmelden bedeutet je nach Herkunft etwas anderes. |
| Knöpfe | Jedes Konto: **Überall abmelden**. Eingeladene zusätzlich wie bisher **Neue Einladung** und **Entfernen**. Konten vom Anmeldedienst lassen sich nicht entfernen. | Konzept |
| Besucher mit Passwort | stehen nicht in der Liste; ein Satz verweist auf **Lesezugang mit Passwort** | Sie haben kein Konto. |
| Zeile in der Übersicht | **Konten: 5** | ersetzt **Eingeladen: 2** |

**Beim Bauen dazugekommen**

- Zahlen, die null sind, stehen nicht in der Zeile.
- `invite:list` ist entfallen; die Liste kommt aus `account:list`.

**Grenzen, die damit bleiben**

- Ein Konto vom Anmeldedienst bleibt in der Liste, auch wenn es dort gelöscht ist.
- Ein getrenntes Gerät behält den Stammbaum, der schon darauf liegt.
- Wer alles verdächtigt, muss zusätzlich Lesezugänge und den Lesezugang mit Passwort selbst prüfen.

## Muster der Oberfläche

| Stelle | So wird sie gebaut | Vorbild |
|---|---|---|
| Seite | `section.card.sync-panel` mit `aria-labelledby="settings-section-title"` | [InvitationPanel.tsx](../src/renderer/src/InvitationPanel.tsx) |
| Liste und Knöpfe je Zeile | `ul.sync-devices`, `person-actions`, `aria-label` mit dem Namen | InvitationPanel, DeviceAccessPanel |
| Laden, Fehler, Erfolg | `run` mit `busy`, `role="alert"`, `role="status"` | InvitationPanel |
| Rückfragen | `window.confirm` | InvitationPanel, DeviceAccessPanel |
| Zustand in der Übersicht | `describeLoaded` | [settings-sections.ts](../src/renderer/src/settings-sections.ts) |

## Worauf die Prüfung am Ende achten soll

1. Ein abgemeldetes Konto ist in einem zweiten Browser beim nächsten Aufruf draußen (Aufgabe 2).
2. Nach dem Abmelden entsteht keine KI-Verbindung und kein Gerätezugang aus einem vorher begonnenen Vorgang (Aufgaben 1 und 2).
3. Der eigene Browser und die Lesezugänge laufen weiter (Aufgaben 1 und 2).
4. **Bearbeiten**, **Ansehen**, Besucher und die zweite Adresse bekommen weder Liste noch Abmelden (Aufgabe 2).
5. Die Rückfrage vor dem Trennen der eigenen Geräte nennt sie beim Namen (Aufgabe 3).

---

### Aufgabe 1: Konten lesen und abmelden

**Dateien:** `src/server/accounts.ts`, `ai-oauth.ts`, neu `src/shared/account.ts`, neu `src/server/accounts.test.ts`

```ts
export interface ListedAccount {
  id: string; name: string; origin: 'oidc' | 'invited'; own: boolean
  role?: Role; signedInAt?: string; usedAt?: string; openUntil?: string
  devices: string[]; aiConnections: number; readers: number
}
listAccounts(ownId: string): ListedAccount[]
/** keep: Anmeldung, die bleibt; devices: auch Gerätezugänge entfernen. */
signOutEverywhere(id: unknown, options: { keep?: string; devices: boolean }): void
// in ai-oauth.ts, am Objekt AiOAuth: noch nicht eingelöste Bestätigungen verwerfen
forgetAccount(accountId: string): void
```

`aiConnections` zählt wie die Seite **KI-Zugang** nur Verbindungen, die noch erneuert werden können.

- [x] **Schritt 1: Tests:** beide Herkünfte; unbekannte Rolle; Zähler; Abmelden mit und ohne Geräte, mit behaltener Anmeldung; offene Einladung und offener QR-Code sind danach ungültig; Rolle und Lesezugang bleiben; unbekannte Kennung meldet **Dieses Konto gibt es nicht mehr.**
- [x] **Schritt 2:** umsetzen, `forgetAccount` mit eigenem Test in `ai-oauth.test.ts`.

### Aufgabe 2: Anfragen am Server

**Dateien:** `src/shared/roles.ts`, `src/server/server.ts`, `server-roles.test.ts`, `server-invitations.test.ts`

`account:list` und `account:sign-out` verlangen `admin` und werden wie `invite:` beantwortet. Die behaltene Anmeldung ist die aus dem Cookie der Anfrage, nur beim eigenen Konto. Wer `account:sign-out` beantwortet, ruft `signOutEverywhere` und, wenn es den KI-Zugang gibt, `forgetAccount` auf.

- [x] **Schritt 1: Tests:** alle Rollen, Demo und zweite Adresse gegen beide Anfragen; zweiter Browser ist danach nicht mehr angemeldet (Antwort wie ohne Anmeldung); abgemeldete KI bekommt keinen Zugriff, auch nicht mit vorher ausgestellter Bestätigung.
- [x] **Schritt 2:** umsetzen, mit Eintrag im Protokoll ohne Namen.

### Aufgabe 3: Seite Konten

**Dateien:** `InvitationPanel.tsx` wird `AccountsPanel.tsx`; `server-api.ts`, `settings-sections.ts`, `useSectionSources.ts`, `App.tsx`, `DeviceAccessPanel.tsx`, `styles.css`, `pages.test.tsx`

- [x] **Schritt 1: Tests:** Zeile je Konto mit den Angaben oben; Knöpfe je Herkunft; beide Rückfragen mit ihren Texten; Titel und Zustand in der Übersicht; Verweis in **Geräte verbinden**.
- [x] **Schritt 2:** umsetzen. `invite:list` entfällt, wenn nichts mehr danach fragt.

### Aufgabe 4: Prüfen und beschreiben

- [x] **Schritt 1:** im Browser bei 375, 900 und 1280 Pixeln gegen einen Wegwerf-Server mit erfundenem Anmeldedienst, mit einem zweiten Browser.
- [x] **Schritt 2:** alle Tests, beide Typprüfungen, beide Builds, Fassung für das Handy.
- [x] **Schritt 3:** Bedienungsanleitung, Hilfe in der App (`HelpPage.tsx`) und Docker.md (neuer Name; der Weg über `konten.sqlite` zum sofortigen Aussperren), Testdokumentation, README, Status in beiden Konzepten.
- [ ] **Offen danach, je nur mit eigenem Auftrag:** echte Anmeldung über Pocket ID; auf dem echten Server nur mit einer Wegwerf-Einladung abmelden, damit keine Verwandten ausgesperrt werden.
