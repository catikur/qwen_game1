#!/usr/bin/env bash
# Simülatörde senaryo kareleri: uygulama `-liteScenario <ad>` ile açılıyor
# (bot şehri o ana kadar oynamış oluyor), ekran görüntüsü alınıyor.
# Kullanım: ios-lite/App/ci/screenshots.sh <.app yolu> <çıkış dizini>
set -euo pipefail
APP="$1"
OUT="$2"
BUNDLE=com.catikur.capitalforgelite
mkdir -p "$OUT"

# Kullanılabilir ilk "Pro" olmayan iPhone; yoksa herhangi bir iPhone.
UDID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = [d for runtime, ds in json.load(sys.stdin)["devices"].items() if "iOS" in runtime for d in ds]
phones = [d for d in devices if d["name"].startswith("iPhone")]
plain = [d for d in phones if "Pro" not in d["name"] and "SE" not in d["name"] and "mini" not in d["name"]]
print((plain or phones)[-1]["udid"])
')
echo "Simülatör: $UDID"
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b
xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3 || true
xcrun simctl ui "$UDID" appearance light || true
xcrun simctl install "$UDID" "$APP"

shot() {
  local name="$1"; shift
  xcrun simctl terminate "$UDID" "$BUNDLE" 2>/dev/null || true
  # Açılıştan hemen sonra SpringBoard kurulan uygulamayı bazen henüz tanımıyor
  # ("unknown to FrontBoard"): yeniden kurup iki kez daha dene.
  local attempt
  for attempt in 1 2 3; do
    xcrun simctl launch "$UDID" "$BUNDLE" "$@" && break
    [ "$attempt" = 3 ] && return 1
    sleep 10
    xcrun simctl install "$UDID" "$APP"
  done
  # Geç senaryoda bot dört saatlik oyunu açılışta oynuyor; bekleme payı geniş.
  # Senaryo modunda saat donuk: bekleme süresi kareyi değiştirmiyor.
  sleep "${WAIT:-14}"
  xcrun simctl io "$UDID" screenshot "$OUT/$name.png"
  echo "kare: $name"
}

shot tr-start -AppleLanguages "(tr)" -liteScenario start
shot tr-early -AppleLanguages "(tr)" -liteScenario early
shot tr-council -AppleLanguages "(tr)" -liteScenario council
shot tr-mid -AppleLanguages "(tr)" -liteScenario mid
shot tr-late -AppleLanguages "(tr)" -liteScenario late
shot tr-offline -AppleLanguages "(tr)" -liteScenario mid -liteOffline 9000
shot en-mid -AppleLanguages "(en)" -liteScenario mid
# L4: halka arz, borsa, ikinci şehir, ayarlar.
shot tr-ipo -AppleLanguages "(tr)" -liteScenario ipo
shot tr-listed -AppleLanguages "(tr)" -liteScenario listed -liteScroll market
WAIT=20 shot tr-city2 -AppleLanguages "(tr)" -liteScenario city2
shot tr-settings -AppleLanguages "(tr)" -liteScenario mid -liteSettings
shot en-listed -AppleLanguages "(en)" -liteScenario listed -liteScroll market
# L5: gece (cihaz koyu modda; uygulama "Cihaz" görünümünde ona uyuyor).
xcrun simctl ui "$UDID" appearance dark
shot night-mid -AppleLanguages "(tr)" -liteScenario mid
shot night-council -AppleLanguages "(tr)" -liteScenario council
shot night-listed -AppleLanguages "(tr)" -liteScenario listed -liteScroll market
shot night-settings -AppleLanguages "(tr)" -liteScenario mid -liteSettings
WAIT=24 shot night-islands -AppleLanguages "(tr)" -liteScenario islands
WAIT=24 shot night-island3 -AppleLanguages "(tr)" -liteScenario islands -liteIsland 3
shot night-league -AppleLanguages "(tr)" -liteScenario mid -liteLeague -liteLeagueSheet
WAIT=24 shot night-deal -AppleLanguages "(tr)" -liteScenario islands -liteDeal investor
xcrun simctl ui "$UDID" appearance light
# L7: takımada, bina kademeleri, temalar, holding haritası.
WAIT=24 shot tr-islands -AppleLanguages "(tr)" -liteScenario islands
WAIT=24 shot tr-island1 -AppleLanguages "(tr)" -liteScenario islands -liteIsland 1
WAIT=24 shot tr-island2 -AppleLanguages "(tr)" -liteScenario islands -liteIsland 2
WAIT=24 shot tr-island3 -AppleLanguages "(tr)" -liteScenario islands -liteIsland 3
WAIT=24 shot tr-skyline -AppleLanguages "(tr)" -liteScenario skyline
shot tr-desert -AppleLanguages "(tr)" -liteScenario desert
shot tr-snow -AppleLanguages "(tr)" -liteScenario snow
shot tr-map -AppleLanguages "(tr)" -liteScenario snow -liteMap
# L8: haftalık lig (örnek veriyle; sunucu yok), özel ligler, kart, "yakında".
shot tr-league -AppleLanguages "(tr)" -liteScenario mid -liteLeague -liteLeagueSheet
shot tr-league-private -AppleLanguages "(tr)" -liteScenario mid -liteLeague -liteLeagueSheet -liteLeaguePrivate
shot tr-league-stars -AppleLanguages "(tr)" -liteScenario mid -liteLeague -liteLeagueSheet -liteLeagueStars
shot tr-league-card -AppleLanguages "(tr)" -liteScenario mid -liteLeague -liteScroll league
# L9: şehir fırsatları (balon; yakalanınca uçuş).
shot tr-deal -AppleLanguages "(tr)" -liteScenario mid -liteDeal order
shot tr-deal-vip -AppleLanguages "(tr)" -liteScenario late -liteDeal vip
shot tr-deal-caught -AppleLanguages "(tr)" -liteScenario mid -liteDeal investor -liteDealCaught
# L9: mağaza görselleri için İngilizce eşleri.
shot en-deal -AppleLanguages "(en)" -liteScenario mid -liteDeal order
WAIT=24 shot en-islands -AppleLanguages "(en)" -liteScenario islands
shot en-map -AppleLanguages "(en)" -liteScenario snow -liteMap
shot tr-league-soon -AppleLanguages "(tr)" -liteScenario mid -liteLeagueSheet
shot en-league -AppleLanguages "(en)" -liteScenario mid -liteLeague -liteLeagueSheet
# Tur 84: Almanca (mağaza kareleri ve uzun metinlerin denetimi).
shot de-mid -AppleLanguages "(de)" -liteScenario mid
shot de-council -AppleLanguages "(de)" -liteScenario council
shot de-deal -AppleLanguages "(de)" -liteScenario mid -liteDeal order
WAIT=24 shot de-islands -AppleLanguages "(de)" -liteScenario islands
shot de-listed -AppleLanguages "(de)" -liteScenario listed -liteScroll market
shot de-map -AppleLanguages "(de)" -liteScenario snow -liteMap
shot de-league -AppleLanguages "(de)" -liteScenario mid -liteLeague -liteLeagueSheet
shot de-settings -AppleLanguages "(de)" -liteScenario mid -liteSettings
shot de-a11y-larger -AppleLanguages "(de)" -liteScenario listed -liteTextSize larger -liteScroll market
# Tur 83: erişilebilirlik. En büyük yazı (Ayarlar), renk körlüğüne uygun palet,
# donuk şehir ve cihazın en büyük Dynamic Type'ı (uygulama onu en büyük üç boyda sınırlıyor).
shot tr-a11y-larger -AppleLanguages "(tr)" -liteScenario listed -liteTextSize larger
shot tr-a11y-larger-cards -AppleLanguages "(tr)" -liteScenario listed -liteTextSize larger -liteScroll market
shot tr-a11y-settings -AppleLanguages "(tr)" -liteScenario mid -liteTextSize larger -liteSettings
WAIT=24 shot tr-a11y-colorblind -AppleLanguages "(tr)" -liteScenario islands -litePalette colorblind -liteMotion reduce
xcrun simctl ui "$UDID" content_size accessibility-extra-extra-extra-large || true
shot tr-a11y-system -AppleLanguages "(tr)" -liteScenario listed
xcrun simctl ui "$UDID" content_size large || true
xcrun simctl shutdown "$UDID" || true

# Yatay kare: uygulama yatay döndüyse ya da yatay düzeni 90° çevrilmiş kapta
# çizdiyse (Documents/orientation.txt) ve görüntü cihazın doğal (dikey)
# yönünde geldiyse çevir. Hiçbiri değilse olduğu gibi bırak: dikey düzeni yan
# yatırıp "yatay" diye göstermek yanıltıcı.
land() {
  local name="$1"; shift
  local data note f w h
  data=$(xcrun simctl get_app_container "$UDID" "$BUNDLE" data 2>/dev/null || true)
  rm -f "$data/Documents/orientation.txt"
  shot "$name" "$@"
  note=$(cat "$data/Documents/orientation.txt" 2>/dev/null || echo "?")
  echo "yön ($name): $note"
  f="$OUT/$name.png"
  w=$(sips -g pixelWidth "$f" | awk '/pixelWidth/ {print $2}')
  h=$(sips -g pixelHeight "$f" | awk '/pixelHeight/ {print $2}')
  if [ "$w" -lt "$h" ]; then
    case "$note" in
      landscapeRight|rotated) sips -r 270 "$f" >/dev/null; echo "döndürüldü (270): $f" ;;
      landscapeLeft) sips -r 90 "$f" >/dev/null; echo "döndürüldü (90): $f" ;;
      *) echo "UYARI: $name yatay değil ($note); döndürülmedi" ;;
    esac
  fi
}

# L6: iPad. Tercih "iPad Air", yoksa herhangi bir iPad (Pro ya da mini değil).
IPAD=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = [d for runtime, ds in json.load(sys.stdin)["devices"].items() if "iOS" in runtime for d in ds]
pads = [d for d in devices if d["name"].startswith("iPad")]
air = [d for d in pads if "Air" in d["name"] and "13" not in d["name"]]
plain = [d for d in pads if "mini" not in d["name"]]
print(((air or plain or pads) or [{"udid": ""}])[-1]["udid"])
')
if [ -n "$IPAD" ]; then
  echo "iPad simülatörü: $IPAD"
  UDID="$IPAD"
  xcrun simctl boot "$UDID" || true
  xcrun simctl bootstatus "$UDID" -b
  xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --wifiBars 3 || true
  xcrun simctl ui "$UDID" appearance light || true
  xcrun simctl install "$UDID" "$APP"
  shot ipad-mid -AppleLanguages "(tr)" -liteScenario mid
  land ipad-land -AppleLanguages "(tr)" -liteScenario listed -liteLandscape
  shot ipad-settings -AppleLanguages "(tr)" -liteScenario mid -liteSettings
  xcrun simctl ui "$UDID" appearance dark
  land ipad-night-land -AppleLanguages "(tr)" -liteScenario late -liteLandscape
  xcrun simctl ui "$UDID" appearance light
else
  echo "iPad simülatörü yok; iPad kareleri atlandı"
fi

# L9: App Store için 13" iPad (dikey). Tercih iPad Pro 13", yoksa iPad Air 13".
STORE_IPAD=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = [d for runtime, ds in json.load(sys.stdin)["devices"].items() if "iOS" in runtime for d in ds]
big = [d for d in devices if d["name"].startswith("iPad") and "13" in d["name"]]
pro = [d for d in big if "Pro" in d["name"]]
print(((pro or big) or [{"udid": ""}])[-1]["udid"])
')
if [ -n "$STORE_IPAD" ]; then
  echo "Mağaza iPad simülatörü: $STORE_IPAD"
  xcrun simctl shutdown "$UDID" || true
  UDID="$STORE_IPAD"
  xcrun simctl boot "$UDID" || true
  xcrun simctl bootstatus "$UDID" -b
  xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --wifiBars 3 || true
  xcrun simctl ui "$UDID" appearance light || true
  xcrun simctl install "$UDID" "$APP"
  for lang in tr en de; do
    shot "store-ipad-$lang-mid" -AppleLanguages "($lang)" -liteScenario mid
    shot "store-ipad-$lang-deal" -AppleLanguages "($lang)" -liteScenario late -liteDeal vip
    WAIT=24 shot "store-ipad-$lang-islands" -AppleLanguages "($lang)" -liteScenario islands
    shot "store-ipad-$lang-league" -AppleLanguages "($lang)" -liteScenario mid -liteLeague -liteLeagueSheet
  done
else
  echo "13 inç iPad simülatörü yok; mağaza iPad kareleri atlandı"
fi
ls -la "$OUT"
