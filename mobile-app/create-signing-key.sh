#!/bin/sh
# Legt einmalig den Schlüssel an, mit dem jede Ausgabe der Android-App unterschrieben wird. Aufruf: sh create-signing-key.sh DATEI
# Ohne Datei und Kennwort lässt sich die App nie wieder aktualisieren. Beides gehört in eine Sicherung, aber nie ins Projekt.
set -e
target="$1"
if [ -z "$target" ]; then echo "Bitte angeben, wo der Schlüssel liegen soll, außerhalb des Projekts." >&2; exit 1; fi
if [ -e "$target" ]; then echo "$target gibt es schon. Ein vorhandener Schlüssel wird nie ersetzt." >&2; exit 1; fi
mkdir -p "$(dirname "$target")"
if git -C "$(dirname "$target")" rev-parse --is-inside-work-tree > /dev/null 2>&1; then
  echo "Der Ordner gehört zu einem Git-Projekt. Bitte einen anderen wählen." >&2; exit 1
fi
# keytool fragt selbst nach dem Kennwort.
"$JAVA_HOME/bin/keytool" -genkeypair -keystore "$target" -storetype PKCS12 -alias bonsai -keyalg RSA -keysize 4096 \
  -validity 18250 -dname "CN=Ancestry Bonsai"
echo "Fertig: $target. Bitte die Datei und das Kennwort jetzt sichern."
