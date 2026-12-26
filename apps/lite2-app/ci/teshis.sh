#!/usr/bin/env bash
# GEÇİCİ: 1–4 asıl betik; 5–6 yazı tipi sağlayıcısına kim bağlanıyor: boş sayfalı WebView mi, oyun mu?
set -uo pipefail
APK="$1"; OUT="$2"; API="$3"; KEZ="$5"
if [ "$KEZ" -le 4 ]; then exec bash "$(dirname "$0")/android.sh" "$APK" "$OUT" "$API" "$4"; fi
BUNDLE=com.catikur.capitalforgelite.deneme
mkdir -p "$OUT"
adb shell settings put global hide_error_dialogs 1
adb install -r "$APK"
adb shell pm list packages | grep -E "webview|chrome" 
sleep 150
watch() { # paket, bileşen, fazladan
  adb shell am force-stop "$1"; adb logcat -c
  adb shell "am start -n $2 $3; for i in \$(seq 40); do echo \"-- \$i\"; dumpsys activity providers | grep -A40 'fonts.provider.FontsProvider' | grep -E '$1'; sleep 0.2; done" > w.txt 2>&1
  echo "SONUÇ $1 $3: $(grep -B1 "$1" w.txt | grep -c '^-- ') yoklamada bağlı (40 içinde)"
  grep "$1" w.txt | sort | uniq -c | sort -rn | head -3 | cut -c1-200 | sed 's/^/BAĞ /'
  adb logcat -d | grep -iE "font" | grep -vE "libc|FontLog" | head -15 | cut -c1-230 | sed 's/^/YAZITİPİ /'
}
for k in 1 2 3; do
  watch org.chromium.webview_shell org.chromium.webview_shell/.WebViewBrowserActivity "-d about:blank"
  adb shell pm clear "$BUNDLE" > /dev/null
  watch "$BUNDLE" "$BUNDLE/com.catikur.capitalforgelite.MainActivity" ""
done
adb exec-out screencap -p > "$OUT/son.png"
exit 0
