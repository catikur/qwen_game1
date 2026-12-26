#!/usr/bin/env bash
# GEÇİCİ (PR #164): holdingli oyuncunun açılışı karede görünüyor mu, dört hâlde (0 bugünkü; 1–3 adaylar).
# Tek numaralı turlar soğuk açılış, çiftler sayfanın yeniden yüklenmesi.
# Kullanım: probe.sh <apk> <çıkış dizini> <süre, sn> <holdingli kayıt.json>
set -uo pipefail
APK="$1"; OUT="$2"; LIMIT="$3"; SAVE="$4"
BUNDLE=com.catikur.capitalforgelite.deneme
ACTIVITY=com.catikur.capitalforgelite.MainActivity
HERE="$(dirname "$0")"
LOG="$(mktemp)"
mkdir -p "$OUT"
until_ok() { local left="$1"; shift; until "$@"; do left=$((left - 1)); [ "$left" -gt 0 ] || return 1; sleep 1; done; }
ready() { adb logcat -d > "$LOG"; grep -q "lite2:hazır" "$LOG"; }
shot() { adb exec-out screencap -p > "$OUT/son.png"; node "$HERE/scene.mjs" "$OUT/son.png" sayfa > /dev/null; }
home() { adb shell dumpsys activity activities > "$LOG"; grep "ResumedActivity" "$LOG" | grep -qi "launcher"; }
page() {
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$(adb shell pidof "$BUNDLE" | tr -d '\r')" > /dev/null
  node "$HERE/eval.mjs" 9333 "$1" 2>&1 | tail -1
}
adb shell pm disable-user --user 0 com.google.android.gms
adb shell settings put global hide_error_dialogs 1
adb shell settings put global heads_up_notifications_enabled 0
until_ok 60 home; sleep 15
adb install -r "$APK"
adb shell dumpsys package com.google.android.webview | grep -m1 versionName
adb logcat -c; adb shell am start -W -n "$BUNDLE/$ACTIVITY" > /dev/null
until_ok 120 ready
page "(() => { const save = $(cat "$SAVE"); localStorage.setItem('cf-lite2', JSON.stringify(save)); localStorage.setItem('yoklama', '0'); location.reload(); return 1; })()"
sleep 10
from=$SECONDS; n=0
while [ $((SECONDS - from)) -lt "$LIMIT" ]; do
  n=$((n + 1)); next=$((n / 2 % 4))
  page "(localStorage.setItem('yoklama', '$next'), 1)" > /dev/null
  adb logcat -c
  if [ $((n % 2)) = 1 ]; then
    kind=soguk; sleep 6; adb logcat -c; adb shell am force-stop "$BUNDLE"; sleep 1; adb shell am start -W -n "$BUNDLE/$ACTIVITY" > /dev/null
  else
    kind=yenile; page "(location.reload(), 1)" > /dev/null
  fi
  until_ok 60 ready || { echo "SONUÇ $kind v? hazır-demedi"; continue; }
  v="$(grep -o "lite2:hazır tr v[0-9]" "$LOG" | tail -1 | tail -c 3)"; [ -n "$v" ] || v="$(grep -o "lite2:hazır [a-z]* v[0-9]" "$LOG" | tail -1 | tail -c 3)"
  sleep 1
  if until_ok 6 shot; then echo "SONUÇ $kind $v tamam"; continue; fi
  cp "$OUT/son.png" "$OUT/$n-$kind-$v.png"
  adb shell input tap 540 640; sleep 1
  if shot; then echo "SONUÇ $kind $v TAKILDI, dokunmak kurtardı"; continue; fi
  page "(document.body.style.outline = '1px solid red', 1)" > /dev/null; sleep 1
  if shot; then echo "SONUÇ $kind $v TAKILDI, dokunmak yetmedi, çizdirmek kurtardı"; else echo "SONUÇ $kind $v TAKILDI, kurtulmadı"; fi
done
echo "SONUÇ bitti"
