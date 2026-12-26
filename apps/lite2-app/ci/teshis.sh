#!/usr/bin/env bash
# GEÇİCİ: 1–10 asıl betik; 11–20 yorgun emülatörde on iki açılış, oyunun süreci ölüyor mu ve neden.
set -uo pipefail
APK="$1"; OUT="$2"; API="$3"; KEZ="$5"
if [ "$KEZ" -le 10 ]; then exec bash "$(dirname "$0")/android.sh" "$APK" "$OUT" "$API" "$4"; fi
BUNDLE=com.catikur.capitalforgelite.deneme
ACTIVITY=com.catikur.capitalforgelite.MainActivity
LOG="$(mktemp)"; mkdir -p "$OUT"
until_ok() { local left="$1"; shift; until "$@"; do left=$((left - 1)); [ "$left" -gt 0 ] || return 1; sleep 1; done; }
ready() { adb logcat -d > "$LOG"; grep -q "lite2:hazır" "$LOG"; }
kept() { adb shell run-as "$BUNDLE" cat shared_prefs/CapacitorStorage.xml 2>/dev/null | grep -q 'name="cf-lite2"'; }
pid() { adb shell pidof "$BUNDLE" | tr -d '\r'; }
adb shell settings put global hide_error_dialogs 1
adb install -r "$APK"
adb shell 'for i in 1 2; do (while :; do :; done) & done; wait' > /dev/null 2>&1 &
for n in 1 2 3 4 5 6 7 8 9 10 11 12; do
  adb shell pm clear "$BUNDLE" > /dev/null
  adb shell cmd locale set-app-locales "$BUNDLE" --locales "$([ $((n % 2)) = 0 ] && echo de-DE || echo en-US)"
  adb logcat -c
  adb shell am start -W -n "$BUNDLE/$ACTIVITY" | grep -E "TotalTime|WaitTime" | tr '\n' ' '
  a="$(pid)"
  until_ok 60 ready; r=$?
  adb exec-out screencap -p > "$OUT/t-$n.png"
  sleep 3
  c="$(pid)"
  adb shell input keyevent KEYCODE_HOME
  until_ok 20 kept; k=$?
  d="$(pid)"
  echo "TUR $n: hazır=$r yedek=$k süreç: $a / $c / $d"
  if [ "$k" != 0 ] || [ "$a" != "$d" ] || [ "$r" != 0 ]; then
    adb shell dumpsys activity exit-info "$BUNDLE" | head -30 | sed 's/^/ÇIKIŞ /'
    adb logcat -d -v time | grep -E "$BUNDLE|F/DEBUG|F/libc|lowmemorykiller|AndroidRuntime|chromium|Capacitor|lite2|I/ActivityManager|W/ActivityManager|E/ActivityManager|ActivityTaskManager" | grep -vE "Handling local|AppsFilter|lmkd" | tail -120 | cut -c1-260 | sed 's/^/GÜNLÜK /'
  fi
done
exit 0
