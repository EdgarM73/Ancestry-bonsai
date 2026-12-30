#!/bin/sh
# Baut die Testversion der Android-App. Braucht JAVA_HOME, ANDROID_HOME und ein Gradle 9 im PATH (sonst den Wrapper).
# Weitere Angaben gehen an Gradle, etwa „--offline“.
set -e
# Capacitor soll beim Bauen nichts melden und nichts fragen.
export CAPACITOR_TELEMETRY_DISABLED=1 CI=1
cd "$(dirname "$0")"
(cd .. && npm run build)
npm run sync
cd android
if command -v gradle > /dev/null; then gradle assembleDebug "$@"; else ./gradlew assembleDebug "$@"; fi
echo "Fertig: mobile-app/android/app/build/outputs/apk/debug/app-debug.apk"
