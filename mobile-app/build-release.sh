#!/bin/sh
# Baut die unterschriebene Ausgabe der Android-App. Braucht dasselbe wie build-debug.sh und in BONSAI_KEYSTORE den Pfad des Schlüssels.
# Weitere Angaben gehen an Gradle, etwa „--offline“.
set -e
if [ ! -f "$BONSAI_KEYSTORE" ]; then echo "In BONSAI_KEYSTORE fehlt der Pfad des Schlüssels (create-signing-key.sh)." >&2; exit 1; fi
if [ -z "$BONSAI_KEYSTORE_PASSWORD" ]; then
  trap 'stty echo' EXIT INT TERM
  printf 'Kennwort des Schlüssels: '; stty -echo; read -r BONSAI_KEYSTORE_PASSWORD; stty echo; echo
fi
export BONSAI_KEYSTORE BONSAI_KEYSTORE_PASSWORD
export CAPACITOR_TELEMETRY_DISABLED=1 CI=1
# Der Pfad soll auch nach dem Wechsel des Ordners stimmen.
BONSAI_KEYSTORE="$(cd "$(dirname "$BONSAI_KEYSTORE")" && (pwd -W 2> /dev/null || pwd))/$(basename "$BONSAI_KEYSTORE")"
cd "$(dirname "$0")"
(cd .. && npm run build)
npm run sync
cd android
# Ohne Daemon, damit das Kennwort nicht in einem weiterlaufenden Prozess bleibt.
if command -v gradle > /dev/null; then gradle --no-daemon assembleRelease "$@"; else ./gradlew --no-daemon assembleRelease "$@"; fi
echo "Fertig: mobile-app/android/app/build/outputs/apk/release/app-release.apk"
