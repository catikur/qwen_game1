#!/usr/bin/env bash
# GEÇİCİ: temizlenip açılan oyunun `am start -W` ile dakikalarca takılması. 1–3 betiğin sırası,
# 4–6 dil değişmeden, 7–9 Play Hizmetleri açık, 10–12 -W olmadan (hazır olma süresi ölçülür).
set -uo pipefail
APK="$1"; OUT="$2"; API="$3"; KEZ="$5"
BUNDLE=com.catikur.capitalforgelite.deneme; ACT=$BUNDLE/com.catikur.capitalforgelite.MainActivity
mkdir -p "$OUT"
adb root > /dev/null; adb wait-for-device
adb shell settings put global hide_error_dialogs 1
[ "$KEZ" -ge 7 ] && [ "$KEZ" -le 9 ] || adb shell pm disable-user --user 0 com.google.android.gms > /dev/null
sleep 20
adb install -r "$APK" > /dev/null
L=(tr-TR en-US de-DE)
drawn() { adb logcat -d -v brief > l.txt; grep -qE "Displayed $BUNDLE|Fully drawn $BUNDLE" l.txt; }
for k in $(seq 12); do
  adb shell input keyevent KEYCODE_HOME; sleep 1
  adb shell pm clear "$BUNDLE" > /dev/null
  { [ "$KEZ" -ge 4 ] && [ "$KEZ" -le 6 ]; } || adb shell cmd locale set-app-locales "$BUNDLE" --locales "${L[$((k % 3))]}"
  adb logcat -c
  T=$(date +%s%N)
  if [ "$KEZ" -ge 10 ]; then
    adb shell am start -n "$ACT" > /dev/null; ok=1
    for i in $(seq 40); do drawn && { ok=0; break; }; sleep 0.5; done
  else
    timeout 25 adb shell am start -W -n "$ACT" > a.txt 2>&1; ok=$?
  fi
  echo "TUR $k: $(( ($(date +%s%N) - T) / 1000000 )) ms, sonuç $ok, çizildi: $(drawn && echo evet || echo hayır)"
  if [ "$ok" != 0 ]; then
    P="$(adb shell pidof "$BUNDLE" | tr -d '\r')"
    echo "TAKILDI pid=$P"
    adb exec-out screencap -p > "$OUT/$KEZ-$k.png"
    adb logcat -d -v time > "$OUT/$KEZ-$k.log"
    { adb shell dumpsys activity activities; adb shell dumpsys window; adb shell ps -A -o PID,STAT,WCHAN,NAME; adb shell "cat /proc/$P/status; dumpsys activity processes $BUNDLE"; adb shell debuggerd -b "$P"; } > "$OUT/$KEZ-$k.durum" 2>&1
    grep -E "ActivityManager|ActivityTaskManager|WindowManager|LocaleManager|Zygote" "$OUT/$KEZ-$k.log" | head -25 | cut -c1-230 | sed 's/^/OLAY /'
    grep -A22 '"main"' "$OUT/$KEZ-$k.durum" | head -24 | cut -c1-160 | sed 's/^/ANA /'
    adb shell am force-stop "$BUNDLE"
  fi
  sleep 3
done
exit 0
