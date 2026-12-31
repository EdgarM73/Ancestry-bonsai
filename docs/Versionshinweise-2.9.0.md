# Versionshinweise 2.9.0

Version 2.9.0 macht mehr aus dem, was Sie schon eingetragen haben: Listen und Familienblätter zum Weitergeben, ein Fächer der Ahnen, Lebenslauf und Statistik. Dazu kommen Filter und ein Ortsverzeichnis für die Forschung.

## Neu zum Ansehen und Weitergeben

- **Ahnenliste, Nachkommenliste und Familienblatt:** Auf der Seite einer Person unter **Familie** auf **Liste drucken** klicken. Notizen und Belege kommen nur auf Wunsch dazu ([Anleitung](Bedienungsanleitung.md#listen-und-familienblatt)).
- **Fächer:** Im Stammbaum zeigt diese Ansicht drei bis sieben Generationen von Ahnen in Ringen um eine Person. Er lässt sich auf ein Blatt drucken ([Anleitung](Bedienungsanleitung.md#stammbaum-ansehen)).
- **Lebenslauf:** Die Seite einer Person ordnet ihre Ereignisse nach der Zeit, mit dem Alter und den Ereignissen der Familie ([Anleitung](Bedienungsanleitung.md#lebenslauf)).
- **Statistik:** Über der Personenliste stehen Geburten und Todesfälle je Jahrzehnt, das mittlere Alter und die häufigsten Namen und Orte bereit ([Anleitung](Bedienungsanleitung.md#statistik)).

## Neu zum Forschen

- **Weitere Filter:** Finden Sie zum Beispiel alle, die in einem Jahr lebten, einen Beruf hatten, an einem Ort vorkommen oder noch keinen Beleg haben. Einstellungen lassen sich unter einem Namen speichern ([Anleitung](Bedienungsanleitung.md#personen-finden)).
- **Ortsverzeichnis:** **Orte** über der Personenliste zeigt, was wo geschah, und weist auf ähnliche Schreibweisen hin. Eine Schreibweise ändern Sie für alle Einträge auf einmal und können das direkt danach rückgängig machen ([Anleitung](Bedienungsanleitung.md#orte)).

## Verbessert

- **Fremde Kalender:** Jahre aus anderen Kalendern, etwa `Rumi 1322` oder `5. Tischri 5600`, hält die App nicht mehr für unsere Jahre. Steht unser Jahr dabei, benutzt sie dieses zum Sortieren und Filtern. Jüdische Daten und Daten der Französischen Republik bleiben beim GEDCOM-Export als solche erhalten.
- **Verwandtschaft berechnen** steht jetzt oben auf der Seite einer Person.
- **Ortsfelder** schlagen beim Eintragen vorhandene Orte vor.

## Umsteigen

- Das Datenformat des Stammbaums ist dasselbe wie in 2.8.0. Vor dem Update eine Sicherung erstellen, dann wie gewohnt [aktualisieren](Installation.md).
- **Server:** neuen Stand holen und den Container neu bauen ([Anleitung](Docker.md#daten-und-updates)).
- **Für den Mac gibt es kein fertiges Paket.** Dort bleibt [Version 2.1.0](https://github.com/EdgarM73/Ancestry-bonsai/releases/tag/v2.1.0), oder Sie [bauen die App selbst](Installation.md#app-selbst-bauen).

## Hinweise

- **Gespeicherte Filter** gelten nur auf dem jeweiligen Gerät, auf dem Server für Ihr Konto. Öffnen Sie den Stammbaum danach wieder mit einer älteren Version und ändern dort eine Einstellung, gehen sie verloren.
- **Orte vereinheitlichen mit Geräteabgleich:** Gleichen Sie vorher alle Geräte ab, sonst fragt der Abgleich später bei gleichzeitig geänderten Ereignissen nach.
- **In der Android-App** lassen sich Listen ansehen, aber noch nicht drucken.
