# Datenmodell

Stand: Schema 11. Dieses Dokument beschreibt die umgesetzte Datenbank. Der ursprüngliche Entwurf steht in [Requirement.md, Abschnitt 8](../Requirement.md#8-datenmodell); die [Abweichungen](#abweichungen-vom-entwurf) sind unten aufgeführt.

Maßgeblich sind die Migrationen in [schema.ts](../src/main/schema.ts). Die Typen der Anwendung stehen in [types.ts](../src/shared/types.ts).

## Grundsätze

- SQLite-Datei `ancestry-bonsai.sqlite`, Text in UTF-8, geprüfte Fremdschlüssel.
- Kennungen sind Text, neue werden als UUID erzeugt.
- Zeitstempel stehen als ISO-8601 in UTC in `created_at`, `updated_at` und `deleted_at`.
- Löschen setzt `deleted_at`. Der Datensatz bleibt erhalten und lässt sich meist wiederherstellen.
- Datumsangaben sind freier Text und werden nicht umgedeutet. Erst der Export übersetzt sie nach GEDCOM; was sich nicht übersetzen lässt, wird dort als Freitext ausgegeben.

```mermaid
erDiagram
  people ||--o{ person_names : "heißt"
  people ||--o{ events : "erlebt"
  relationships ||--o{ events : "umfasst"
  people ||--o{ relationships : "von / zu"
  sources ||--o{ citations : "belegt mit"
  people ||--o{ citations : ""
  relationships ||--o{ citations : ""
  media ||--o{ media_links : "zugeordnet über"
  people ||--o{ media_links : ""
  relationships ||--o{ media_links : ""
  gedcom_import_sources ||--o{ gedcom_person_mappings : "ordnet zu"
  people ||--o{ gedcom_person_mappings : ""
```

## Tabellen

### people

| Spalte | Bedeutung | GEDCOM |
|---|---|---|
| `id` | Kennung | eigene Zuordnung, siehe unten |
| `first_name`, `last_name` | Hauptname; mindestens einer ist gefüllt | `NAME` |
| `sex` | `M`, `F`, `X`, `U` oder leer | `SEX` |
| `private` | 1 = privat | `RESN` |
| `birth_date`, `birth_place`, `birth_description` | Geburt | `BIRT` |
| `birth_place_accuracy` | `approximate`, `uncertain` oder leer | `_BONSAI_ACC` unter `PLAC` |
| `deceased` | 1 = verstorben, auch ohne weitere Angaben | `DEAT` |
| `death_date`, `death_place`, `death_place_accuracy`, `death_description` | Tod | `DEAT` |
| `notes` | Notizen | `NOTE` |

Wird eine doppelte Person zusammengeführt, gilt ihr Eintrag als entfernt. `merged_into` nennt dann die verbleibende Person, `merged_undo` enthält als JSON, was beim Trennen zurückzunehmen ist.

### person_names

Der Hauptname steht zusätzlich mit `is_primary = 1` in dieser Tabelle, dazu Spitzname (`nickname`), Rufname (`call_name`) und Namensart (`name_type`). Weitere Namen haben `is_primary = 0`. `known_as` bedeutet beim Hauptnamen „keine Art angegeben“.

### relationships

| Spalte | Bedeutung |
|---|---|
| `relationship_type` | `parent_child`, `partner`, `adoptive_parent_child`, `foster_parent_child` |
| `from_person_id`, `to_person_id` | Bei Eltern-Kind-Beziehungen Elternteil und Kind; bei Partnern ohne Rangfolge |
| `status` | `active`, `ended`, `unknown` |
| `married`, `marriage_date`, `marriage_place`, `marriage_place_accuracy`, `marriage_description` | Heirat |
| `divorced`, `divorce_date`, `divorce_place`, `divorce_place_accuracy`, `divorce_description` | Scheidung |
| `notes` | Notizen zur Partnerschaft |

Dieselbe Beziehung gibt es nur einmal. Niemand kann sein eigener Vorfahr sein; beides prüft die App beim Speichern und beim Import. Geschwister ergeben sich aus gemeinsamen Eltern.

### events

Weitere Ereignisse und Merkmale einer Person (`person_id`) oder Partnerschaft (`relationship_id`). `type` ist das GEDCOM-Kürzel, zum Beispiel `BURI`, `OCCU`, `RESI` oder `ENGA`. Dazu kommen `value`, `date`, `place`, `place_accuracy`, `description` und `notes`. Geburt, Tod, Heirat und Scheidung stehen nicht hier, sondern direkt bei Person und Beziehung.

### sources und citations

`sources` enthält Titel, Verfasser, Veröffentlichung, Kurztitel, Text und Notizen. `citations` verbindet eine Quelle mit einer Person oder Beziehung. `fact` nennt die belegte Angabe, `detail_id` bei Bedarf den genauen Namen oder das genaue Ereignis. Dazu kommen Seite, Datum, Abschrift, Verlässlichkeit (`quality`) und Notizen.

### media und media_links

`media` enthält Titel, Pfad (`file`), Format und Notizen, aber nicht die Datei selbst. `media_links` ordnet ein Medium Personen oder Beziehungen zu.

### gedcom_import_sources und gedcom_person_mappings

Jeder Import legt die vollständige Originaldatei (`original_content`) ab und merkt sich, welche Kennung der Datei zu welcher Person wurde. Damit erkennt die App Personen bei einem erneuten Import wieder und gibt Inhalte, die sie selbst nicht anzeigt, beim Export weiter.

`import_key` in `sources` und `media` erfüllt denselben Zweck für Quellen und Medien, auch wenn deren Titel in der App geändert wurde.

### metadata

Schlüssel und Werte, darunter die Schemaversion, die Einstellungen und der Medienordner. Der Datenordner selbst steht in `speicherort.json` im Benutzerprofil, weil die Datenbank ihren eigenen Ort nicht nennen kann.

### sync_state, sync_packages und sync_versions

Grundlage des [Geräteabgleichs](Konzept-Geraeteabgleich.md#änderungen-festhalten) für Version 2. Die Tabellen bleiben leer, solange der Abgleich nicht eingerichtet ist. Welche Spalten gemeinsam als eine Angabe gelten, steht in [sync-fields.ts](../src/shared/sync-fields.ts).

## Migrationen

Beim Start aktualisiert die App ältere Datenbanken in einem Schritt. Vorher entsteht `vor-migration-schema-….abk` neben der Datenbank. Schlägt die Aktualisierung fehl, bleibt der alte Stand erhalten. Eine Datenbank aus einer neueren Programmversion öffnet die App nicht. Veröffentlichte Migrationen werden nie geändert, nur ergänzt.

## Browser-Variante

Die Browser-Variante benutzt dieselbe SQLite-Datenbank mit demselben Schema und demselben Code aus `src/main`. SQLite läuft dort als WebAssembly in einem Web Worker (`src/mobile`), die Datei liegt im geschützten Speicher des Browsers (Origin Private File System). Eine Sicherung vor einer Migration liegt dort im Ordner `sicherungen`.

Früher lagen die Angaben in IndexedDB (`ancestry-bonsai-mobile`). Beim ersten Start übernimmt die App sie in eine noch leere Datenbank; die alte Ablage bleibt unverändert stehen, bis die Websitedaten gelöscht werden.

## Abweichungen vom Entwurf

| Entwurf | Umsetzung |
|---|---|
| DateValue: Datum in Einzelteilen mit Status | Freier Text, zum Beispiel „um 1900“. Nichts wird umgedeutet, ein eigenes Statusfeld für Datumsangaben gibt es nicht. |
| Place: eigene Tabelle mit Land und Region | Text je Ereignis, dazu die Genauigkeit |
| Familie: eigene Entität | Entsteht erst beim Export aus Partner- und Elternbeziehungen |
| Mehrere Ehephasen je Beziehung | Eine Heirat und eine Scheidung; weitere Ereignisse stehen in `events` |
| PersonName mit Präfix, Suffix und Zeitraum | Nicht erfasst; Namenszusätze bleiben in der Originaldatei erhalten und werden beim Export weitergegeben |
| ImportBatch mit Status und Zählern | Importbericht in der App, Ergebnis im Protokoll; gespeichert werden Originaldatei und Zuordnung |
| ImportMapping für alle Datensatzarten | Zuordnung nur für Personen; Quellen und Medien über `import_key` |
