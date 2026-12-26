#!/usr/bin/env bash
# GEÇİCİ: ayrılınca yedeğin yazılmadığı koşunun nedeni. Aynı açılış 15 kez.
set -uo pipefail
APK="$1"; OUT="$2"; API="$3"
BUNDLE=com.catikur.capitalforgelite.deneme
ACTIVITY=com.catikur.capitalforgelite.MainActivity
LOG="$(mktemp)"; mkdir -p "$OUT"
until_ok() { local left="$1"; shift; until "$@"; do left=$((left - 1)); [ "$left" -gt 0 ] || return 1; sleep 1; done; }
ready() { adb logcat -d > "$LOG"; grep -q "lite2:hazır" "$LOG"; }
kept() { adb shell run-as "$BUNDLE" cat shared_prefs/CapacitorStorage.xml 2>/dev/null | grep -q 'name="cf-lite2"'; }
pid() { adb shell pidof "$BUNDLE" | tr -d '\r'; }
adb install -r "$APK"
adb shell cat /proc/meminfo | head -3
n=0
for locale in tr-TR en-US de-DE tr-TR en-US de-DE tr-TR en-US de-DE tr-TR en-US de-DE tr-TR en-US de-DE; do
  n=$((n + 1))
  adb shell pm clear "$BUNDLE" > /dev/null
  adb shell cmd locale set-app-locales "$BUNDLE" --locales "$locale"
  adb logcat -c
  adb shell am start -W -n "$BUNDLE/$ACTIVITY" > /dev/null
  a="$(pid)"
  until_ok 60 ready; r=$?
  b="$(pid)"
  adb exec-out screencap -p > "$OUT/t-$n.png"
  sleep 1
  c="$(pid)"
  adb shell input keyevent KEYCODE_HOME
  until_ok 15 kept; k=$?
  d="$(pid)"
  echo "TUR $n $locale: hazır=$r yedek=$k süreç: $a / $b / $c / $d"
  if [ "$k" != 0 ] || [ "$a" != "$d" ]; then
    adb shell dumpsys activity exit-info "$BUNDLE" | head -40 | sed 's/^/ÇIKIŞ /'
    adb logcat -d -v time | grep -E "$BUNDLE|F/DEBUG|libc|lowmemorykiller|AndroidRuntime|chromium|am_|Capacitor|lite2|ActivityManager|ActivityTaskManager|WindowManager" | grep -v "Handling local" | tail -90 | cut -c1-260 | sed 's/^/GÜNLÜK /'
  fi
done
