#!/usr/bin/env bash
# GEÇİCİ (PR #164): yeni kurulan simülatörde ilk açılış ne kadar sonra çiziliyor, beklerken makine ne yapıyor?
# Kullanım: probe-ios.sh <App.app> <çıkış dizini> <iş no>
set -uo pipefail
APP="$1"; OUT="$2"; NO="$3"
BUNDLE=com.catikur.capitalforgelite
LOG="$(mktemp)"
mkdir -p "$OUT"
until_ok() { local left="$1"; shift; until "$@"; do left=$((left - 1)); [ "$left" -gt 0 ] || return 1; sleep 1; done; }
began() { grep -q "⚡️" "$LOG"; }
ready() { grep -q "lite2:hazır" "$LOG"; }
busy() { top -l 2 -n 7 -o cpu -stats pid,command,cpu | tail -7 | awk '{ printf "%s %s%% · ", $2, $NF }'; echo "yük $(sysctl -n vm.loadavg)"; }
look() {
  for part in GPU WebContent; do
    for pid in $(pgrep -f "com.apple.WebKit.$part"); do
      sample "$pid" 1 -mayDie -file "$OUT/$1-$part-$pid.txt" > /dev/null 2>&1 || true
      echo "    $part $pid: $(grep -m1 -A60 "Thread_.*main-thread\|DispatchQueue_1" "$OUT/$1-$part-$pid.txt" 2>/dev/null | sed -E 's/^[ +!:|]*//' | grep -E "^[0-9]+ " | awk '{print $2}' | tail -6 | tr '\n' ' ')"
    done
  done
}
devices() {
  xcrun simctl list devices available -j | python3 -c '
import json, re, sys
runtimes = json.load(sys.stdin)["devices"]
number = lambda name: [int(n) for n in re.findall(r"\d+", name.split("iOS")[-1])]
newest = sorted((r for r in runtimes if "iOS" in r), key=number, reverse=True)[0]
found = runtimes[newest]
no = int(sys.argv[1])
for d in found[no::4][:3]:
    print(d["udid"], d["name"].replace(" ", "_"))
' "$NO"
}
devices | while read -r UDID NAME; do
  from=$SECONDS
  xcrun simctl boot "$UDID" < /dev/null || true
  xcrun simctl bootstatus "$UDID" -b < /dev/null > /dev/null 2>&1
  echo "SONUÇ $NAME açılış $((SECONDS - from)) sn · $(busy)"
  for turn in 1 2; do
    xcrun simctl uninstall "$UDID" "$BUNDLE" < /dev/null 2> /dev/null || true
    xcrun simctl install "$UDID" "$APP" < /dev/null
    : > "$LOG"; from=$SECONDS
    xcrun simctl launch --console-pty --terminate-running-process "$UDID" "$BUNDLE" -AppleLanguages "(tr)" < /dev/null >> "$LOG" 2>&1 &
    PID=$!
    if ! until_ok 110 began; then echo "SONUÇ $NAME $turn yanıt-yok · $(busy)"; kill "$PID" 2> /dev/null; xcrun simctl shutdown "$UDID" < /dev/null; xcrun simctl boot "$UDID" < /dev/null; xcrun simctl bootstatus "$UDID" -b < /dev/null > /dev/null 2>&1; continue; fi
    first=$((SECONDS - from)); from=$SECONDS
    if until_ok 40 ready; then echo "SONUÇ $NAME $turn ilk çıktı $first sn, çizim +$((SECONDS - from)) sn"; continue; fi
    echo "SONUÇ $NAME $turn ilk çıktı $first sn, 40 sn'de çizim yok · $(busy)"; look "$NAME-$turn-40"
    if until_ok 300 ready; then echo "SONUÇ $NAME $turn GEÇ çizim +$((SECONDS - from)) sn"; continue; fi
    echo "SONUÇ $NAME $turn HİÇ $((SECONDS - from)) sn · $(busy)"; look "$NAME-$turn-hic"
    xcrun simctl io "$UDID" screenshot "$OUT/$NAME-$turn-hic.png" < /dev/null > /dev/null 2>&1
  done
  xcrun simctl shutdown "$UDID" < /dev/null
done
echo "SONUÇ bitti"
