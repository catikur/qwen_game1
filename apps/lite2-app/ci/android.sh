#!/usr/bin/env bash
# Emülatörde deneme paketi: üç dilde aç; ilk çizimi, sonra karede şehrin ve
# kartların görünmesini bekle (scene.mjs). Sonra
# köprü gerçek cihazda: ayrılınca kaydın yedeği yazılıyor, geri tuşu
# uygulamayı kapatmadan arka plana atıyor.
# Kullanım: apps/lite2-app/ci/android.sh <apk> <çıkış dizini> <API>
set -euo pipefail
APK="$1"
OUT="$2"
API="$3"
BUNDLE=com.catikur.capitalforgelite.deneme
ACTIVITY=com.catikur.capitalforgelite.MainActivity
HERE="$(dirname "$0")"
LOG="$(mktemp)"
mkdir -p "$OUT"

# Komut tutana kadar, saniyede bir, en çok <n> kez.
until_ok() {
  local left="$1"; shift
  until "$@"; do
    left=$((left - 1))
    [ "$left" -gt 0 ] || return 1
    sleep 1
  done
}
fail() {
  echo "::error::Android $API: $1"
  adb exec-out screencap -p > "$OUT/android-$API-HATA.png" || true
  adb logcat -d | grep -iE "Capacitor|chromium|AndroidRuntime|WebView|cr_" | tail -100 || true
  exit 1
}
ready() { adb logcat -d > "$LOG"; grep -q "lite2:hazır $1" "$LOG"; }
kept() { adb shell run-as "$BUNDLE" cat shared_prefs/CapacitorStorage.xml 2>/dev/null > "$LOG"; grep -q 'name="cf-lite2"' "$LOG"; }
shot() {
  adb exec-out screencap -p > "$OUT/android-$API-$1.png"
  node "$HERE/scene.mjs" "$OUT/android-$API-$1.png"
}
front() { adb shell dumpsys activity activities > "$LOG"; grep -E "ResumedActivity" "$LOG" | grep -q "$BUNDLE"; }
away() { ! front; }

adb install -r "$APK"
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
for locale in tr-TR en-US de-DE; do
  code="${locale%-*}"
  adb shell pm clear "$BUNDLE"
  adb shell cmd locale set-app-locales "$BUNDLE" --locales "$locale"
  adb logcat -c
  adb shell am start -W -n "$BUNDLE/$ACTIVITY"
  until_ok 120 ready "$code" || fail "$locale: ilk çizim gelmedi"
  until_ok 60 shot "$code" || fail "$locale: karede şehir, kartlar ya da gün ışığı yok"
  echo "kare: $code"
done

adb shell input keyevent KEYCODE_HOME
until_ok 20 kept || fail "ayrılınca kaydın yedeği yazılmadı"
adb shell am start -W -n "$BUNDLE/$ACTIVITY"
until_ok 20 front || fail "uygulama öne gelmedi"
sleep 2
adb shell input keyevent KEYCODE_BACK
until_ok 20 away || fail "geri tuşu uygulamayı arka plana atmadı"
adb shell pidof "$BUNDLE" > /dev/null || fail "geri tuşu uygulamayı kapattı"
echo "Android $API: üç dil, yedek ve geri tuşu tamam."
