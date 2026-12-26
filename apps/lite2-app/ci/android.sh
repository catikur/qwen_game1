#!/usr/bin/env bash
# Emülatörde deneme paketi: üç dilde aç; ilk çizimi, sonra karede şehrin ve
# kartların görünmesini bekle (scene.mjs). Sonra
# köprü gerçek cihazda: ayrılınca kaydın yedeği yazılıyor, geri tuşu
# uygulamayı kapatmadan arka plana atıyor, holdingi olan oyuncunun bildirimi
# arka plandayken kuruluyor, dönünce siliniyor.
# Kullanım: apps/lite2-app/ci/android.sh <apk> <çıkış dizini> <API> <holdingli kayıt.json>
set -euo pipefail
APK="$1"
OUT="$2"
API="$3"
SAVE="$4"
BUNDLE=com.catikur.capitalforgelite.deneme
ACTIVITY=com.catikur.capitalforgelite.MainActivity
HERE="$(dirname "$0")"
LOG="$(mktemp)"
mkdir -p "$OUT"

# Komut tutana kadar, saniyede bir, en çok <n> kez.
until_ok() {
  local left="$1"; shift
  until "$@"; do
    left=$((left - 1))
    [ "$left" -gt 0 ] || return 1
    sleep 1
  done
}
fail() {
  echo "::error::Android $API: $1"
  adb exec-out screencap -p > "$OUT/android-$API-HATA.png" || true
  # Uygulama kendiliğinden kapandıysa nedeni burada: çökme, bellek, sistemin kapatması.
  adb shell dumpsys activity exit-info "$BUNDLE" | grep -E "timestamp|reason|description" | head -12 || true
  adb logcat -d | grep -iE "Capacitor|chromium|AndroidRuntime|WebView|cr_|F DEBUG|libc  |lowmemorykiller|ANR in|$BUNDLE" | grep -vE "CronetUrl|Access denied|AppsFilter|lmkd" | tail -120 || true
  exit 1
}
ready() { adb logcat -d > "$LOG"; grep -q "lite2:hazır ${1:-}" "$LOG"; }
kept() { adb shell run-as "$BUNDLE" cat shared_prefs/CapacitorStorage.xml 2>/dev/null > "$LOG"; grep -q 'name="cf-lite2"' "$LOG"; }
shot() {
  adb exec-out screencap -p > "$OUT/android-$API-$1.png"
  node "$HERE/scene.mjs" "$OUT/android-$API-$1.png" "${2:-}"
}
front() { adb shell dumpsys activity activities > "$LOG"; grep -E "ResumedActivity" "$LOG" | grep -q "$BUNDLE"; }
away() { ! front; }
# Sistemin saat defterinde bekleyen bildirim. Silinenler de defterde duruyor, "Alarm{" yalnız bekleyende var.
alarmed() { adb shell dumpsys alarm > "$LOG"; grep -A1 "Alarm{.* $BUNDLE}" "$LOG" | grep -q "localnotifications"; }
quiet() { ! alarmed; }
# Telefonun ayarlarında görünen kanal adı; eklenti her açılışta "Default" yazıyor, oyun kendi dilinde değiştiriyor.
channel() { page "Capacitor.nativePromise('LocalNotifications', 'listChannels').then(({ channels }) => channels.find((one) => one.id === 'default').name)" > "$LOG"; grep -q "$1" "$LOG"; }
# Sayfada bir ifade (deneme paketinde hata ayıklama köprüsü açık).
page() {
  adb forward tcp:9333 "localabstract:webview_devtools_remote_$(adb shell pidof "$BUNDLE" | tr -d '\r')" > /dev/null
  node "$HERE/eval.mjs" 9333 "$1"
}

# "Açıldı" diyen emülatör bir süre daha kendi işini yapıyor. Geç gelen ana ekran
# oyunun önüne geçiyor ya da donup "yanıt vermiyor" kutusunu üstüne açıyor.
# WebView yazı tipi için Play Hizmetleri'ne bağlanıyor: onlar kendini yenilerse
# sistem oyunu da kapatıyor; boş sayfada da öyle, paketten kesilemiyor (Tur 129).
# Bu yüzden hizmetler, kutular ve üstten inen bildirimler ("Play Hizmetleri'ni
# aç" oyunun üst çubuğunu örtüyor) kapalı; ana ekran gelene, işlemcinin çoğu art
# arda üç kez boş olana kadar bekle.
adb shell pm disable-user --user 0 com.google.android.gms
adb shell settings put global hide_error_dialogs 1
adb shell settings put global heads_up_notifications_enabled 0
home() { adb shell dumpsys activity activities > "$LOG"; grep "ResumedActivity" "$LOG" | grep -qi "launcher"; }
idle() {
  adb shell 'head -1 /proc/stat; sleep 2; head -1 /proc/stat' |
    awk '{ all = 0; for (i = 2; i <= 9; i++) all += $i; if (NR == 1) { a = all; b = $5 } else exit !(($5 - b) / (all - a) > 0.6) }'
}
calm() { home && idle && idle && idle; }
until_ok 60 calm || echo "Android $API: emülatör sakinleşmedi, yine de sürüyor"
echo "Android $API: emülatör $SECONDS sn sonra hazır"

adb install -r "$APK"
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
for locale in tr-TR en-US de-DE; do
  code="${locale%-*}"
  adb shell pm clear "$BUNDLE"
  # Silinen görevin süreçlerini sistem bir saniye sonra adıyla öldürüyor: o arada
  # açılan yeni oyunu da. Açılış isteği o zaman dakikalarca boşta kalıyor (Tur 129).
  sleep 2
  adb shell cmd locale set-app-locales "$BUNDLE" --locales "$locale"
  adb logcat -c
  adb shell am start -W -n "$BUNDLE/$ACTIVITY"
  until_ok 120 ready "$code" || fail "$locale: ilk çizim gelmedi"
  until_ok 60 shot "$code" || fail "$locale: karede şehir, kartlar ya da gün ışığı yok"
  echo "kare: $code"
done
until_ok 20 channel Mitteilungen || fail "bildirim kanalının adı oyunun dilinde değil: $(cat "$LOG")"

adb shell input keyevent KEYCODE_HOME
until_ok 20 kept || fail "ayrılınca kaydın yedeği yazılmadı"
adb shell am start -W -n "$BUNDLE/$ACTIVITY"
until_ok 20 front || fail "uygulama öne gelmedi"
sleep 2
adb shell input keyevent KEYCODE_BACK
until_ok 20 away || fail "geri tuşu uygulamayı arka plana atmadı"
adb shell pidof "$BUNDLE" > /dev/null || fail "geri tuşu uygulamayı kapattı"

adb shell am start -W -n "$BUNDLE/$ACTIVITY"
until_ok 20 front || fail "geri tuşundan sonra uygulama öne gelmedi"
adb shell pm grant "$BUNDLE" android.permission.POST_NOTIFICATIONS
quiet || fail "sorulmadan bildirim kurulmuş"
adb logcat -c
page "(() => { const save = $(cat "$SAVE"); save.settings.notices = true; localStorage.setItem('cf-lite2', JSON.stringify(save)); location.reload(); return 1; })()"
until_ok 120 ready || fail "holdingli kayıt açılmadı"
until_ok 60 shot holding sayfa || fail "holding sayfası karede yok"
# Duran sayfanın son karesi WebView'de bazen ekrana gelmiyordu (açılışların onda birinde, src/repaint.ts).
for n in 1 2 3 4 5 6; do
  adb shell am force-stop "$BUNDLE"
  sleep 2
  adb logcat -c
  adb shell am start -W -n "$BUNDLE/$ACTIVITY" > /dev/null
  until_ok 60 ready || fail "holding $n. soğuk açılışta açılmadı"
  until_ok 15 shot holding sayfa || fail "holding $n. soğuk açılışta karede yok"
done
adb shell input keyevent KEYCODE_HOME
until_ok 30 alarmed || fail "uygulamadan ayrılınca bildirim kurulmadı"
adb shell am start -W -n "$BUNDLE/$ACTIVITY"
until_ok 30 quiet || fail "dönünce bildirim silinmedi"
until_ok 15 shot holding sayfa || fail "dönünce holding sayfası karede yok"
echo "Android $API: üç dil, yedek, geri tuşu ve bildirim tamam."
