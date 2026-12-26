#!/usr/bin/env bash
# Simülatörde paket: iPhone ve iPad'de üç dilde aç; ilk çizimi, sonra karede
# şehrin ve kartların görünmesini bekle (scene.mjs). Sonra köprü: uygulama arka plana geçince kaydın yedeği yazılıyor.
# Kullanım: apps/lite2-app/ci/ios.sh <App.app> <çıkış dizini>
set -euo pipefail
APP="$1"
OUT="$2"
BUNDLE=com.catikur.capitalforgelite
HERE="$(dirname "$0")"
LOG="$(mktemp)"
mkdir -p "$OUT"

until_ok() {
  local left="$1"; shift
  until "$@"; do
    left=$((left - 1))
    [ "$left" -gt 0 ] || return 1
    sleep 1
  done
}
# Kullanılabilir en yeni iOS'un cihazı; iPhone'da Pro, SE ve mini olmayan varsa o.
pick() {
  xcrun simctl list devices available -j | python3 -c '
import json, re, sys
kind = sys.argv[1]
runtimes = json.load(sys.stdin)["devices"]
number = lambda name: [int(n) for n in re.findall(r"\d+", name.split("iOS")[-1])]
for runtime in sorted((r for r in runtimes if "iOS" in r), key=number, reverse=True):
    found = [d for d in runtimes[runtime] if d["name"].startswith(kind)]
    plain = [d for d in found if not re.search(r"Pro|SE|mini|Air|\de", d["name"])]
    if found:
        print((plain or found)[-1]["udid"])
        break
' "$1"
}
# Konsol pty'ye: dosyaya giden çıktı tamponda bekliyor. Yeni açılan simülatör
# uygulamayı bazen tanımıyor ("unknown to FrontBoard"), bazen komuta hiç yanıt
# vermiyor. Başlayınca ilk satır "<paket>: <süreç no>"; o gelmediyse yeniden.
launched() { grep -qE "^$BUNDLE: [0-9]+" "$LOG"; }
start() {
  for try in 1 2 3; do
    : > "$LOG"
    xcrun simctl launch --console-pty --terminate-running-process "$UDID" "$BUNDLE" -AppleLanguages "($1)" >> "$LOG" 2>&1 &
    PID=$!
    until_ok "${WAIT:-45}" launched && return 0
    echo "$NAME: $1: $try. başlatma yanıtsız: $(tail -c 300 "$LOG")"
    kill "$PID" 2>/dev/null || true
  done
  return 1
}
ready() { grep -q "lite2:hazır $1" "$LOG"; }
shot() {
  xcrun simctl io "$UDID" screenshot "$OUT/$NAME-$1.png" 2>/dev/null
  node "$HERE/scene.mjs" "$OUT/$NAME-$1.png"
}
kept() {
  local data
  data="$(xcrun simctl get_app_container "$UDID" "$BUNDLE" data)"
  plutil -p "$data/Library/Preferences/$BUNDLE.plist" 2>/dev/null > "$LOG.plist" || return 1
  grep -q '"CapacitorStorage.cf-lite2"' "$LOG.plist"
}
fail() {
  echo "::error::$NAME: $1"
  xcrun simctl io "$UDID" screenshot "$OUT/$NAME-HATA.png" || true
  tail -c 6000 "$LOG" || true
  exit 1
}

for NAME in iphone ipad; do
  UDID="$(pick "$([ "$NAME" = iphone ] && echo iPhone || echo iPad)")"
  xcrun simctl list devices | grep "$UDID"
  xcrun simctl boot "$UDID" || true
  xcrun simctl bootstatus "$UDID" -b
  xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3 || true
  for code in tr en de; do
    # Her dil ilk açılış: kayıt da dil de kalmıyor.
    xcrun simctl uninstall "$UDID" "$BUNDLE" 2>/dev/null || true
    xcrun simctl install "$UDID" "$APP"
    start "$code" || fail "$code: simülatör uygulamayı başlatmadı"
    until_ok 120 ready "$code" || fail "$code: ilk çizim gelmedi"
    until_ok 60 shot "$code" || fail "$code: karede şehir, kartlar ya da gün ışığı yok"
    echo "kare: $NAME $code"
  done
  xcrun simctl launch "$UDID" com.apple.Preferences
  until_ok 30 kept || fail "arka plana geçince kaydın yedeği yazılmadı"
  xcrun simctl shutdown "$UDID"
done
echo "iPhone ve iPad: üç dil ve yedek tamam."
