#!/usr/bin/env bash
# GEÇİCİ: Android'de şehir ya da kartlar neden ekrana gelmiyor; bildirim gerçekten kuruluyor mu.
APK="$1"; OUT="$2"; API="$3"; SAVE="$4"
B=com.catikur.capitalforgelite.deneme; A=com.catikur.capitalforgelite.MainActivity; H="$(dirname "$0")"
mkdir -p "$OUT"
kare() { adb exec-out screencap -p > "$OUT/t$API-$1.png"; echo "KARE $1: $(node "$H/scene.mjs" "$OUT/t$API-$1.png")"; }
js() { node "$H/eval.mjs" 9333 "$1"; }
bag() { local pid; pid=$(adb shell pidof $B | tr -d '\r'); adb forward tcp:9333 localabstract:webview_devtools_remote_$pid > /dev/null; }
ac() {
  adb shell pm clear $B > /dev/null; adb shell cmd locale set-app-locales $B --locales tr-TR; adb logcat -c
  adb shell am start -W -n $B/$A > /dev/null
  for n in $(seq 60); do adb logcat -d | grep -q "lite2:hazır tr" && break; sleep 1; done
}
BILGI='(() => { const c = document.querySelector("canvas"), g = c.getContext("webgl2"), i = g.getExtension("WEBGL_debug_renderer_info"); return { calm: matchMedia("(prefers-reduced-motion: reduce)").matches, see: document.visibilityState, stats: c.stats(), size: [c.width, c.height, innerWidth, innerHeight, devicePixelRatio], lost: g.isContextLost(), error: g.getError(), card: i && g.getParameter(i.UNMASKED_RENDERER_WEBGL), dock: document.querySelector(".dock")?.getBoundingClientRect().toJSON(), mem: performance.memory?.usedJSHeapSize }; })()'
adb install -r "$APK" > /dev/null
for tur in durgun hareketli; do
  if [ $tur = hareketli ]; then for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 1; done; fi
  echo "######## $tur"; ac; bag; js "$BILGI"
  for n in 1 2 3; do sleep 8; kare "$tur-$n"; done
  js "$BILGI"
  js 'new Promise((d) => requestAnimationFrame(() => { document.querySelector("canvas").toBlob((b) => d(b.size)); }))'
  sleep 3; kare "$tur-4-okuyunca"
  js '(document.querySelector(".chips, .bar").style.opacity = ".98", 1)'; sleep 4; kare "$tur-5-dom"
  js '(dispatchEvent(new Event("resize")), 1)'; sleep 4; kare "$tur-6-tuval"
  js '(window.durt = setInterval(() => dispatchEvent(new Event("resize")), 200), 1)'; sleep 6; kare "$tur-7-surekli"
  js '(clearInterval(window.durt), document.querySelector("canvas").stats())'; sleep 4; kare "$tur-8-durunca"
  adb shell input tap 200 1900; sleep 4; kare "$tur-9-dokununca"
  adb shell dumpsys gfxinfo $B | grep -E "Total frames|Janky|Pipeline|HWUI" | head -5
done
echo "######## bildirim"
adb shell pm grant $B android.permission.POST_NOTIFICATIONS
ust() { adb shell dumpsys activity activities | grep -m1 -E "ResumedActivity" ; }
alarm() { echo "ALARM $1:"; adb shell dumpsys alarm | grep -n "$B" | head -12; }
alarm once; ust
js 'Capacitor.Plugins.LocalNotifications.schedule({ notifications: [{ id: 9, title: "a", body: "b", schedule: { at: new Date(Date.now() + 36e5) } }] }).then(() => 1), 1'
sleep 4; ust; alarm eski-bicim; adb exec-out screencap -p > "$OUT/t$API-eski-bicim.png"
adb shell input keyevent KEYCODE_BACK; sleep 3; ust; alarm eski-bicim-donunce
js 'Capacitor.Plugins.LocalNotifications.cancel({ notifications: [{ id: 9 }] }).then(() => 1)'; alarm silince
js "(localStorage.setItem('cf-lite2', JSON.stringify((() => { const s = $(cat "$SAVE"); s.settings.notices = true; return s; })())), location.reload(), 1)"
sleep 15; kare holding
adb shell input keyevent KEYCODE_HOME; sleep 4; ust; alarm yeni-bicim
adb shell am start -W -n $B/$A > /dev/null; sleep 4; ust; alarm geri-donunce
exit 0
