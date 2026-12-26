#!/usr/bin/env bash
# GEÇİCİ (PR #164): geri tuşundan dönüp hemen yeniden yüklenen sayfa ekrana geliyor mu?
# Tek numaralı turlar bugünkü sıra ("hemen"), çiftler dönen şehir karede görününce ("bekle").
# Kullanım: probe.sh <apk> <çıkış dizini> <tur sayısı> <holdingli kayıt.json>
set -uo pipefail
APK="$1"; OUT="$2"; ROUNDS="$3"; SAVE="$4"
BUNDLE=com.catikur.capitalforgelite.deneme
ACTIVITY=com.catikur.capitalforgelite.MainActivity
HERE="$(dirname "$0")"
LOG="$(mktemp)"
mkdir -p "$OUT"
until_ok() { local left="$1"; shift; until "$@"; do left=$((left - 1)); [ "$left" -gt 0 ] || return 1; sleep 1; done; }
ready() { adb logcat -d > "$LOG"; grep -q "lite2:hazır" "$LOG"; }
shot() { adb exec-out screencap -p > "$OUT/son.png"; node "$HERE/scene.mjs" "$OUT/son.png" "${1:-}" > /dev/null; }
front() { adb shell dumpsys activity activities > "$LOG"; grep -E "ResumedActivity" "$LOG" | grep -q "$BUNDLE"; }
away() { ! front; }
home() { adb shell dumpsys activity activities > "$LOG"; grep "ResumedActivity" "$LOG" | grep -qi "launcher"; }
page() {
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$(adb shell pidof "$BUNDLE" | tr -d '\r')" > /dev/null
  node "$HERE/eval.mjs" 9333 "$1" 2>&1 | tail -1
}
start() { adb shell am start -W -n "$BUNDLE/$ACTIVITY" | grep -E "LaunchState|WaitTime" | tr -d '\r' | tr '\n' ' '; }
STATE="(async () => { const t = performance.now(); let n = 0; await new Promise((done) => { const f = () => (++n, performance.now() - t > 1000 ? done() : requestAnimationFrame(f)); requestAnimationFrame(f); setTimeout(done, 3000); }); const v = document.querySelector('.veil'); return { gorunur: document.visibilityState, odak: document.hasFocus(), kare: n, perde: !!document.querySelector('.splash'), sayfa: !!document.querySelector('.sheet'), saydam: v && getComputedStyle(v).opacity, anim: document.getAnimations().map((a) => [a.animationName, a.playState, a.currentTime]).slice(0, 4), tuval: document.querySelector('canvas').stats?.() ?? null }; })()"

adb shell pm disable-user --user 0 com.google.android.gms
adb shell settings put global hide_error_dialogs 1
adb shell settings put global heads_up_notifications_enabled 0
until_ok 60 home; sleep 15
adb install -r "$APK"
for n in $(seq 1 "$ROUNDS"); do
  mode=hemen; [ $((n % 2)) = 0 ] && mode=bekle
  adb shell pm clear "$BUNDLE" > /dev/null; sleep 2
  adb logcat -c; start > /dev/null
  until_ok 60 ready && until_ok 30 shot || { echo "SONUÇ $n $mode açılmadı"; cp "$OUT/son.png" "$OUT/$n-acilmadi.png"; continue; }
  adb shell input keyevent KEYCODE_HOME; until_ok 20 home; sleep 1
  start > /dev/null; until_ok 20 front; sleep 2
  adb shell input keyevent KEYCODE_BACK; until_ok 20 away
  launch="$(start)"; until_ok 20 front
  adb shell pm grant "$BUNDLE" android.permission.POST_NOTIFICATIONS
  if [ "$mode" = bekle ]; then until_ok 15 shot || { echo "SONUÇ $n $mode DÖNEN-ŞEHİR-YOK $launch"; cp "$OUT/son.png" "$OUT/$n-donus.png"; page "$STATE"; }; fi
  adb logcat -c
  page "(() => { const save = $(cat "$SAVE"); save.settings.notices = true; localStorage.setItem('cf-lite2', JSON.stringify(save)); location.reload(); return 1; })()" > /dev/null
  until_ok 60 ready || { echo "SONUÇ $n $mode hazır-demedi $launch"; continue; }
  if until_ok 10 shot sayfa; then echo "SONUÇ $n $mode tamam $launch"; continue; fi
  echo "SONUÇ $n $mode TAKILDI $launch"; cp "$OUT/son.png" "$OUT/$n-takildi.png"
  echo "  durum: $(page "$STATE")"
  shot sayfa && { echo "  sayfaya sormak kurtardı"; continue; }
  page "(document.body.style.outline = '1px solid red', 1)" > /dev/null; sleep 1
  shot sayfa && { echo "  biçem değişikliği kurtardı"; continue; }
  adb shell input tap 540 300; sleep 1
  shot sayfa && { echo "  dokunmak kurtardı"; continue; }
  page "(window.dispatchEvent(new Event('resize')), document.querySelector('canvas').style.display = 'none', 1)" > /dev/null; sleep 1
  shot sayfa && { echo "  tuvali gizlemek kurtardı"; continue; }
  adb shell input keyevent KEYCODE_HOME; sleep 2; start > /dev/null; sleep 2
  shot sayfa && echo "  arka plana gidip dönmek kurtardı" || echo "  hiçbiri kurtarmadı"
done
echo "SONUÇ bitti"
