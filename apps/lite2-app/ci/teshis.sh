#!/usr/bin/env bash
# GEÇİCİ: 1–10 asıl betik; 11–12 yazı tipi sağlayıcısına kim bağlanıyor: boş sayfa mı, oyun mu?
set -uo pipefail
APK="$1"; OUT="$2"; API="$3"; KEZ="$5"
if [ "$KEZ" -le 10 ]; then exec bash "$(dirname "$0")/android.sh" "$APK" "$OUT" "$API" "$4"; fi
BUNDLE=com.catikur.capitalforgelite.deneme
mkdir -p "$OUT"
adb shell settings put global hide_error_dialogs 1
sleep 150
for k in 1 2 3; do
  for A in "$(dirname "$4")/bos.apk" "$APK"; do
    adb uninstall "$BUNDLE" > /dev/null 2>&1; adb install -r "$A" > /dev/null
    adb logcat -c
    adb shell "am start -n $BUNDLE/com.catikur.capitalforgelite.MainActivity; for i in \$(seq 40); do echo \"-- \$i\"; dumpsys activity providers | grep -A40 'fonts.provider.FontsProvider' | grep -E -- '-> .*$BUNDLE'; sleep 0.2; done" > w.txt 2>&1
    echo "SONUÇ $(basename "$A"): $(grep -c -- '-> ' w.txt) yoklamada bağlı (40 içinde); ilk: $(grep -m1 -- '-> ' w.txt | cut -c1-120)"
    P="$(adb shell pidof "$BUNDLE" | tr -d '\r')"
    adb logcat -d --pid="$P" | grep -iE "font|emoji" | head -10 | cut -c1-230 | sed 's/^/YAZITİPİ /'
    adb exec-out screencap -p > "$OUT/$k-$(basename "$A").png"
  done
done
exit 0
