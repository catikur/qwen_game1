#!/usr/bin/env bash
# GEÇİCİ: düzeltmenin etkisi. Önce hiç dokunmadan altı taze açılış, sonra asıl betik.
APK="$1"; OUT="$2"; API="$3"
B=com.catikur.capitalforgelite.deneme; A=com.catikur.capitalforgelite.MainActivity; H="$(dirname "$0")"
mkdir -p "$OUT"
kare() { adb exec-out screencap -p > "$OUT/t$API-$1.png"; echo "KARE $1: $(node "$H/scene.mjs" "$OUT/t$API-$1.png")"; }
adb install -r "$APK" > /dev/null
ac() { local n; adb shell pm clear $B > /dev/null; adb shell cmd locale set-app-locales $B --locales tr-TR; adb logcat -c; adb shell am start -W -n $B/$A > /dev/null; for n in $(seq 60); do adb logcat -d | grep -q "lite2:hazır tr" && break; sleep 1; done; }
for k in 1 2 3 4 5 6; do ac; sleep 12; kare "sessiz-$k" | tee /tmp/son; done
if grep -q yok /tmp/son; then
  adb forward tcp:9333 localabstract:webview_devtools_remote_$(adb shell pidof $B | tr -d '\r') > /dev/null
  adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am start -W -n $B/$A > /dev/null; sleep 6; kare don
  node "$H/eval.mjs" 9333 '(location.reload(), 1)'; sleep 15; kare yenile
fi
bash "$H/android.sh" "$@"; echo "ASIL BETİK: çıkış $?"
exit 0
