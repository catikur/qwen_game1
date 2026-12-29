#!/usr/bin/env bash
# CI'ın tarayıcısı: Playwright ve Chromium'u.
#
# `--with-deps` her koşuda Ubuntu'nun paket sunucusundan yazı tipi ve kitaplık
# indiriyordu; sunucu yavaşlayınca kurulum testten uzun sürdü (PR #178'de bir
# makinede 16 dk; 22,7 MB, 24 KB/sn). Chrome'un kitaplıkları makinenin
# imajında zaten var, oyunun yazı tipleri de kendi paketinde. İmaj değişir de
# tarayıcı açılmazsa paketler yine kuruluyor (Tur 139).
set -euo pipefail

npm install -g playwright@1.56.1
module="$(npm root -g)/playwright"
playwright install chromium
opens() {
  node -e 'require(process.argv[1]).chromium.launch().then((browser) => browser.close()).catch((error) => { console.error(error.message); process.exit(1); })' "$module"
}
if ! opens; then
  echo "::warning::Chromium açılmadı; sistem paketleri kuruluyor."
  playwright install-deps chromium
  opens
fi
echo "PLAYWRIGHT_MODULE=$module" >> "$GITHUB_ENV"
