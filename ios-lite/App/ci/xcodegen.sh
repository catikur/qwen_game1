#!/usr/bin/env bash
# XcodeGen'i sabit bir commit'ten, kaynaktan derler ve ikilinin yolunu yazar
# (Cursor #119). Homebrew'un yüzer formülü yerine: imzalanıp mağazaya
# yüklenen projeyi bu araç üretiyor.
#
#   XCODEGEN=$(bash ios-lite/App/ci/xcodegen.sh)
#
# - Etiket klonlanıyor, commit'i aşağıdakiyle aynı değilse duruyor.
# - Bağımlılıklar yalnız etiketin Package.resolved'ındaki revizyonlarda
#   (--force-resolved-versions); dosya eskiyse derleme duruyor.
# - Hem "Lite gönderim" (lite-release.yml) hem iOS CI'ın cihaz derlemesi
#   (ios-lite.yml) bunu kullanıyor: sabit sürüm her iOS PR'ında derleniyor.
#
# Yükseltirken ikisi birlikte: yeni etiket ve onun commit'i
# (git ls-remote --tags https://github.com/yonaskolb/XcodeGen).
set -euo pipefail

TAG=2.49.0
COMMIT=45ad520d50c26f42b0f4e823e8dd5e18e3ae27c9

DIR="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/xcodegen-$TAG"
if [ ! -d "$DIR/.git" ]; then
  git clone --quiet --depth 1 --branch "$TAG" https://github.com/yonaskolb/XcodeGen "$DIR" >&2
fi
ACTUAL=$(git -C "$DIR" rev-parse HEAD)
if [ "$ACTUAL" != "$COMMIT" ]; then
  echo "XcodeGen $TAG beklenen commit değil: $ACTUAL (beklenen $COMMIT)" >&2
  exit 1
fi
swift build -c release --force-resolved-versions --package-path "$DIR" --product xcodegen >&2
BIN="$(swift build -c release --force-resolved-versions --package-path "$DIR" --show-bin-path)/xcodegen"
test -x "$BIN"
"$BIN" --version >&2
echo "$BIN"
