#!/usr/bin/env bash
# GEÇİCİ: Android'de şehir ya da kartlar neden ekrana gelmiyor.
APK="$1"; OUT="$2"; API="$3"
B=com.catikur.capitalforgelite.deneme; A=com.catikur.capitalforgelite.MainActivity; H="$(dirname "$0")"
mkdir -p "$OUT"
kare() { adb exec-out screencap -p > "$OUT/t$API-$1.png"; echo "KARE $1: $(node "$H/scene.mjs" "$OUT/t$API-$1.png")"; }
bag() { local pid; pid=$(adb shell pidof $B | tr -d '\r'); adb forward tcp:9333 localabstract:webview_devtools_remote_$pid > /dev/null; }
adb install -r "$APK" > /dev/null
ac() { adb shell pm clear $B > /dev/null; adb shell cmd locale set-app-locales $B --locales tr-TR; adb logcat -c; adb shell am start -W -n $B/$A > /dev/null; for n in $(seq 60); do adb logcat -d | grep -q "lite2:hazır tr" && break; sleep 1; done; }
# Hiç dokunmadan: yalnız bekleyip bakmak.
for n in 1 2 3; do ac; sleep 15; kare "sessiz-$n"; done
adb logcat -d | grep -iE "chromium|gralloc|GraphicBuffer|EGL|OpenGLRenderer|hwui|AHardware|goldfish|gfxstream" | cut -c1-260 | awk '!s[substr($0,34)]++' | tail -40
bag
cx() { echo "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return g.call(this, k, /webgl/.test(k) ? { ...o, $1 } : o); };"; }
dene() { echo "== $1"; timeout 150 node "$H/dene.mjs" 9333 "$2" "$3" "$OUT/t$API-$1-sayfa.png"; echo "SAYFA $1: $(node "$H/scene.mjs" "$OUT/t$API-$1-sayfa.png" 2>&1 | tail -1)"; kare "$1"; }
dene ayni '' ''
dene yumusatmasiz "$(cx 'antialias: false')" ''
dene seffafsiz "$(cx 'alpha: false')" ''
dene saklayan "$(cx 'preserveDrawingBuffer: true')" ''
dene guc "$(cx "powerPreference: 'default'")" ''
dene kucuk 'Object.defineProperty(window, "devicePixelRatio", { get: () => 1 });' ''
dene kartsiz '' '(document.querySelector(".dock").style.display = "none", document.querySelector(".top").style.display = "none", 1)'
dene katman '' '(document.querySelector(".scene").style.willChange = "transform", 1)'
dene basit '' '(() => { document.body.innerHTML = "<canvas style=\"position:fixed;inset:0;width:100%;height:100%\"></canvas><div class=dock style=\"position:fixed;bottom:0;left:0;right:0;height:300px;background:#fff\">kart</div>"; const c = document.querySelector("canvas"); c.width = 824; c.height = 1678; const g = c.getContext("webgl2"); const d = () => { g.clearColor(.4, .8, .2, 1); g.clear(g.COLOR_BUFFER_BIT); }; d(); let n = 0; const t = setInterval(() => { requestAnimationFrame(d); if (++n > 10) clearInterval(t); }, 300); return 1; })()'
dene basit-2d '' '(() => { document.body.innerHTML = "<canvas style=\"position:fixed;inset:0;width:100%;height:100%\"></canvas><div class=dock style=\"position:fixed;bottom:0;left:0;right:0;height:300px;background:#fff\">kart</div>"; const c = document.querySelector("canvas"); c.width = 824; c.height = 1678; const p = c.getContext("2d"); p.fillStyle = "#6c3"; p.fillRect(0, 0, 824, 1678); return 1; })()'
exit 0
