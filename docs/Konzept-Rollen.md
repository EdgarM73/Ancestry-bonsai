# Konzept: Rollen und Rechte

**Status: Konzept vom 27.12.2026 für Version 2.2.0. Etappe 1 (Verwalten und Bearbeiten) ist umgesetzt und am 27.12.2026 mit echten Anmeldungen über Pocket ID geprüft. Etappe 2 (Ansehen) ist samt [Lesezugang mit Passwort](#lesezugang-mit-passwort) umgesetzt; die echte Anmeldung über Pocket ID steht dafür noch aus. Etappe 3, die [Kontenliste](Plan-Kontenliste.md), ist gebaut und in `main`, noch in keiner Version. [Einladungen](#einladungen) für Verwandte ohne Konto beim Anmeldedienst sind am 29.12.2026 dazugekommen.**

Ziel: Auf dem Server darf nicht mehr jedes Konto alles. Verwandte können den Stammbaum ansehen oder mitarbeiten, ohne private Personen zu sehen oder den ganzen Bestand ersetzen zu können.

- [Kurzfassung](#kurzfassung)
- [Stand vor den Rollen](#stand-vor-den-rollen)
- [Entscheidungen](#entscheidungen)
- [Rollen](#rollen)
- [Private Personen](#private-personen)
- [Lesezugang mit Passwort](#lesezugang-mit-passwort)
- [Einladungen](#einladungen)
- [Woher die Rolle kommt](#woher-die-rolle-kommt)
- [Geräteabgleich](#geräteabgleich)
- [Technischer Aufbau](#technischer-aufbau)
- [Etappen](#etappen)
- [Grenzen](#grenzen)

## Kurzfassung

Es gibt drei Rollen: **Verwalten**, **Bearbeiten** und **Ansehen**. Welche jemand hat, bestimmt eine Gruppe beim Anmeldedienst, zum Beispiel in Pocket ID. Der Server prüft jede Anfrage selbst; die Oberfläche blendet nur aus, was ohnehin abgelehnt würde.

Rollen gelten nur auf dem Server. Die Desktop-App hat weiterhin einen Benutzer, der alles darf, und die Demo bleibt, wie sie ist.

## Stand vor den Rollen

So war es in Version 2.1.0, und so ist es weiterhin, wenn der Betreiber keine Gruppen einstellt:

- Wer sich anmelden darf, bekommt ein Konto und darf alles: private Personen sehen, alles ändern, den Bestand herunterladen, durch eine Sicherung ersetzen und Desktop-Apps verbinden.
- Private Personen blendet die Oberfläche auf Wunsch aus. Der Server schickt sie trotzdem an jeden Browser. **Als Schutz vor anderen Konten taugt diese Einstellung nicht.**
- Eine Anmeldung gilt sieben Tage. Wird jemand beim Anmeldedienst gesperrt, wirkt das erst danach.

## Entscheidungen

| Nr. | Frage | Entscheidung | Verworfen |
|---|---|---|---|
| 1 | Welche Rollen? | **Verwalten, Bearbeiten, Ansehen** | nur Verwalten und Ansehen: einfacher, aber niemand kann mitarbeiten, ohne alles zu dürfen |
| 2 | Wo wird die Rolle vergeben? | **über Gruppen im Anmeldedienst** | in der App: braucht eine Kontenverwaltung und eine Regel, wer als Erster verwalten darf |
| 3 | Sehen Bearbeiter private Personen? | **ja**, sonst legen sie Vorhandenes doppelt an | nein: Zusammenführen und Prüfen auf Doppelte wären unzuverlässig |
| 4 | Wie erscheinen private Personen beim Ansehen? | **gar nicht** | als „Privat“ ohne Angaben: Der Stammbaum bleibt verbunden, verrät aber, dass es dort jemanden gibt |
| 5 | Was gilt für Konten ohne passende Gruppe? | **kein Zugang**, mit einer verständlichen Meldung | Ansehen als Vorgabe: bequemer, aber ein vergessener Eintrag gibt den Stammbaum frei |
| 6 | Was gilt, wenn der Betreiber keine Gruppen einstellt? | **alles wie bisher**, damit ein Update niemanden aussperrt | Start verweigern, bis Gruppen eingestellt sind |

Alle sechs Fragen hat der Auftraggeber am 27.12.2026 wie empfohlen entschieden.

## Rollen

| Aufgabe | Ansehen | Bearbeiten | Verwalten |
|---|---|---|---|
| Stammbaum, Personen, Quellen und Bilder ansehen, suchen | ja, ohne private Personen | ja | ja |
| Eigene Einstellungen | ja | ja | ja |
| Personen, Beziehungen, Quellen, Belege und Medien anlegen, ändern, löschen | – | ja | ja |
| Gelöschtes ansehen und wiederherstellen, doppelte Personen zusammenführen | – | ja | ja |
| Widersprüche aus dem Geräteabgleich entscheiden | – | ja | ja |
| GEDCOM exportieren | – | – | ja |
| GEDCOM importieren | – | – | ja |
| Sicherung herunterladen und wiederherstellen | – | – | ja |
| Geräteabgleich einrichten, Desktop-Apps verbinden und trennen | – | – | ja |
| Eigene KI-Programme verbinden und trennen; sie lesen nie private Personen ([Konzept](Konzept-KI-Zugang-Server.md)) | ja | ja | ja |
| KI-Zugang ein- und ausschalten, alle Verbindungen sehen und trennen | – | – | ja |

**Warum Import und Export nur beim Verwalten:** Ein Import ändert Hunderte Einträge auf einmal und lässt sich nur über eine Sicherung zurücknehmen. Ein Export nimmt den Bestand mit aus dem Haus, samt privater Personen, wenn man es so einstellt.

## Private Personen

Für die Rolle **Ansehen** entfernt der Server private Personen, bevor er antwortet. Weg fallen auch:

- ihre Beziehungen, Ereignisse, Belege und Verknüpfungen
- Medien, die mit einer privaten Person verknüpft sind, auch wenn auf dem Bild noch andere zu sehen sind
- Quellen, die nur bei privaten Personen vorkommen
- Quellen und Medien ohne jede Verknüpfung, denn bei ihnen ist nicht erkennbar, zu wem sie gehören

Auch die Bildvorschau prüft das. Sonst ließe sich ein Bild über seine Kennung trotzdem abrufen.

Die Oberfläche hat für „private Personen ausblenden“ schon ähnliche Regeln (`withoutPrivate` in `App.tsx`). Sie zeigt aber Unverknüpftes und gemeinsame Bilder weiterhin. Der Server braucht die strengere Fassung.

> **Nicht erkennbar ist freier Text.** Steht der Name einer privaten Person in der Notiz einer anderen, sieht ihn jeder. Vor dem Freigeben sollte der Betreiber lebende Personen als privat kennzeichnen und Notizen durchsehen.

## Lesezugang mit Passwort

Am 27.12.2026 zusätzlich beauftragt: Verwandte sollen den Stammbaum ohne Konto beim Anmeldedienst ansehen können. Einen Zugang ganz ohne Passwort gibt es nicht.

- Unter `/ansehen` genügt ein gemeinsames Passwort. Danach gelten die Regeln der Rolle **Ansehen**.
- **Verwalten** legt das Passwort fest, ändert es oder schaltet den Zugang aus. Beides beendet alle Besuche sofort.
- Gespeichert wird nur ein Prüfwert (scrypt mit Zufallswert) in `konten.sqlite`, also nie in Sicherungen des Stammbaums.
- Die Bremse gegen Ausprobieren zählt alle Versuche zusammen, denn hinter einem Reverse Proxy ist die Adresse der Besucher nicht verlässlich. Dafür kann jemand mit Fehlversuchen neue Besucher eine Weile fernhalten.
- Eine zweite Adresse (`GUEST_ORIGIN`) kann den Lesezugang ins Internet bringen, ohne die Anmeldung mit Konto dort anzubieten. Der Server erkennt sie am Namen in der Anfrage und lässt dort im Browser nur das Ansehen zu. Ist sie zugleich `AI_ORIGIN`, beantwortet sie zusätzlich verbundene KI-Programme, aber nur unter deren eigenen Pfaden und mit deren eigenem Zugang.
- Ein Formular absenden dürfen nur die Seiten für Passwort, Einladung und KI-Programme (`form-action 'self'`, bei der letzten zusätzlich die geprüfte Rückkehradresse).

## Einladungen

Am 29.12.2026 beauftragt: Ein QR-Code soll Verwandten und Bekannten gleich ein Konto anlegen. Entschieden ist:

| Frage | Entscheidung |
|---|---|
| Welche Rechte? | je Einladung **Ansehen** oder **Bearbeiten**, nie **Verwalten** |
| Wo entsteht das Konto? | im Stammbaum-Server, ohne den Anmeldedienst und ohne Passwort |
| Browser oder App? | Browser; die App mit Abgleich bleibt eigenen Geräten vorbehalten |

- **Einladen** kann nur **Verwalten**. Der QR-Code enthält eine Adresse mit einem Zufallswert, gilt einmal und sieben Tage.
- Die Adresse zu öffnen verbraucht nichts, denn Nachrichten-Apps rufen Links für eine Vorschau selbst ab. Erst **Einladung annehmen** meldet den Browser an.
- Wer schon angemeldet ist, kann die Einladung nicht annehmen. Sonst verlöre man beim Ausprobieren die eigene Anmeldung.
- Die Anmeldung gilt ein Jahr und verlängert sich bei jeder Benutzung. Sie hängt nicht an den Gruppen beim Anmeldedienst.
- Für ein weiteres oder neues Gerät erstellt **Verwalten** eine neue Einladung für dasselbe Konto. **Entfernen** meldet die Person sofort überall ab.
- Mit `GUEST_ORIGIN` führen Einladungen zum **Ansehen** über die zweite Adresse. **Bearbeiten** geht nur über die Hauptadresse; ob das auch von außen möglich sein soll, ist nicht entschieden.

> **Wer den Link zuerst annimmt, hat den Zugang.** Der Server weiß nicht, wer das war. Kommt jemand mit seiner Einladung nicht hinein, entfernt man das Konto und lädt neu ein.

## Woher die Rolle kommt

Der Betreiber nennt je Rolle eine Gruppe:

```ini
ROLE_ADMIN_GROUP=stammbaum_verwalten
ROLE_EDITOR_GROUP=stammbaum_bearbeiten
ROLE_VIEWER_GROUP=stammbaum_ansehen
```

- Der Server fragt bei der Anmeldung zusätzlich nach den Gruppen (`groups`). Pocket ID bietet das an; geprüft am 27.12.2026 mit echten Anmeldungen.
- Gehört jemand zu mehreren Gruppen, gilt die mit den meisten Rechten.
- Ist eine Gruppe eingestellt, muss auch `ROLE_ADMIN_GROUP` gesetzt sein. Sonst startet der Server nicht, denn niemand könnte ihn verwalten.
- Ist ein Name falsch geschrieben, kommt niemand mit dieser Rolle hinein. Der Betreiber berichtigt die Einstellung und startet neu; Daten gehen dabei nicht verloren.
- Setzt der Betreiber `OIDC_SCOPES` selbst, gilt genau dieser Wert, denn manche Dienste lehnen ein unbekanntes `groups` ab.
- In Pocket ID müssen die Gruppen außerdem für die Anwendung erlaubt sein.

**Wann eine Änderung wirkt:** Der Server erfährt die Gruppen nur bei der Anmeldung. Eine entzogene Rolle wirkt daher erst bei der nächsten, spätestens nach sieben Tagen. Für den Notfall bekommt **Verwalten** eine Liste der Konten mit Rolle, letzter Anmeldung und **Überall abmelden**.

Beim Einschalten der Rollen werden alle bestehenden Anmeldungen ungültig, denn zu ihnen ist keine Rolle bekannt. Konten und Einstellungen bleiben. Dasselbe geschieht, wenn der Betreiber andere Gruppen einstellt. Meldet sich jemand neu an, gilt die neue Rolle sofort in allen Browsern dieses Kontos.

## Geräteabgleich

Eine verbundene Desktop-App hat den ganzen Bestand auf dem eigenen Computer, auch private Personen, und ihre Änderungen übernimmt der Server ohne Prüfung der Rolle. **Einen Verbindungscode und das Kennwort zu bekommen heißt also, alles zu dürfen.** Deshalb legt nur **Verwalten** Zugänge an.

- Verliert jemand die Rolle, bleiben seine Zugänge gültig, bis jemand sie trennt. Die Liste zeigt schon heute, welches Konto sie angelegt hat.
- Auch nach dem Trennen bleibt der Bestand auf dem fremden Computer erhalten.
- Für die Rolle **Ansehen** gibt es keinen Abgleich. Ein eingeschränkter Bestand ließe sich nicht zurückgleichen.

## Technischer Aufbau

| Stelle | Änderung |
|---|---|
| `config.ts` | Gruppen lesen und prüfen, `groups` zu den angefragten Angaben ergänzen |
| `oidc.ts` | Gruppen aus dem Token lesen, ersatzweise aus der Benutzerauskunft |
| `accounts.ts` | Rolle bei der Anmeldung speichern (`sessions`), Konten auflisten, Konto überall abmelden |
| `server.ts` | vor jeder Anfrage die Rolle prüfen, auch vor Import, Wiederherstellen und den Zugängen der Geräte |
| `tree.ts`, `public-view.ts` | Antworten für **Ansehen** ohne private Personen |
| `guest-access.ts` | Lesezugang mit Passwort |
| `accounts.ts`, `shared/invitation.ts` | Einladungen und eingeladene Konten |
| Oberfläche | `session:info` nennt die Rolle; Schaltflächen und Seiten ohne Recht fehlen |

**Regeln für die Prüfung**

1. Eine Tabelle nennt zu jeder Anfrage die nötige Rolle. Was dort fehlt, ist verboten. Ein Test vergleicht die Tabelle mit allen Anfragen, die der Server kennt, damit eine neue Funktion nicht versehentlich offen ist.
2. Die vorhandene Liste `readOnlyChannels` eignet sich dafür **nicht**. Sie sagt nur, was am Stammbaum nichts ändert, und enthält auch das Herunterladen der Sicherung und das Verbinden von Geräten.
3. Für **Ansehen** sind nur wenige Anfragen erlaubt. Jede davon bekommt einen Test mit privaten Personen.
4. Eine abgelehnte Anfrage antwortet mit Status 403. Im Protokoll steht sie ohne Namen.

Der Aufbau der Stammbaum-Datenbank ändert sich nicht. Sicherungen und die Desktop-App bleiben dadurch verträglich.

## Etappen

1. **Verwalten und Bearbeiten:** Gruppen, Prüfung im Server, angepasste Oberfläche. Schon damit kann nicht mehr jeder den Bestand ersetzen oder mitnehmen.
2. **Ansehen:** erst zusammen mit dem Entfernen privater Personen im Server. Vorher darf es die Rolle nicht geben.
3. **Kontenliste:** Rollen einsehen und Konten überall abmelden.

Fertig ist jede Etappe, wenn die Tests alle Rollen mit allen Anfragen durchspielen, eine echte Anmeldung über Pocket ID je Rolle geprüft ist und [Docker](Docker.md) sowie die [Bedienungsanleitung](Bedienungsanleitung.md) angepasst sind.

## Grenzen

- **Kein Verlauf:** Wer was geändert hat, zeigt die App weiterhin nicht. Das wäre eine eigene Erweiterung.
- **Keine Rechte je Zweig:** Eine Rolle gilt für den ganzen Stammbaum, nicht für einzelne Familien.
- **Der Betreiber sieht alles:** Wer Zugriff auf den Datenordner hat, liest den Stammbaum unverschlüsselt.
- **Gesehenes bleibt gesehen:** Rollen verhindern keine Bildschirmfotos und holen nichts zurück, was jemand schon heruntergeladen hat.
