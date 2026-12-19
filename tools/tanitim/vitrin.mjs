// Web'in vitrininin görselleri (Tur 111): kareler ve paylaşım kartı.
//
//   node tools/tanitim/vitrin.mjs [diller]
//
// `diller` virgülle (varsayılan `tr,en,de`).
//
// Kareler `docs/tanitim/kareler/`den (tanıtım paketi, `kareler.mjs`):
// sayfanın kullandıkları (`apps/web/vitrin/content.mjs` → SHOTS) küçültülüp
// WebP'ye çevriliyor (ffmpeg). Tanıtım kareleri yenilenince (Tur 112) bu
// araç yeniden koşulmalı; sayfa yeni kareleri alıyor.
//
// Paylaşım kartı (Open Graph, 1200 × 630): gece karesinin üstüne oyunun adı
// ve dilin cümlesi, oyunun kendi yazı tipleriyle (Fredoka, Nunito); Chromium
// çiziyor, JPEG. Sosyal ağlar WebP'yi her yerde göstermiyor.
//
// Çıktı `apps/web/vitrin/kareler/` ve `apps/web/vitrin/paylasim-<dil>.jpg`;
// depoda duruyor, derleme yalnız kopyalıyor (CI'da ffmpeg ve tarayıcı yok
// sayılmıyor ama derleme onlara bağlı kalmasın).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARD, LANGS, SHOTS, SITE, TEXT } from '../../apps/web/vitrin/content.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const languages = (process.argv[2] ?? LANGS.join(',')).split(',');
for (const lang of languages) if (!LANGS.includes(lang)) throw new Error(`bilinmeyen dil: ${lang}`);

const source = join(root, 'docs/tanitim/kareler');
const vitrin = join(root, 'apps/web/vitrin');
const kareler = join(vitrin, 'kareler');
mkdirSync(kareler, { recursive: true });

/** Kalite: gece karesi ~130 KB, panel kareleri ~50 KB (Tur 111'de ölçüldü). */
const QUALITY = 72;

function webp(input, output, width) {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', input, '-vf', `scale=${width}:-2`, '-c:v', 'libwebp', '-quality', String(QUALITY), '-compression_level', '6', output]);
}

for (const lang of languages) {
  for (const [name, shot] of Object.entries(SHOTS)) {
    const input = join(source, `${lang}-${shot.source}.jpg`);
    if (!existsSync(input)) throw new Error(`kare yok: ${input} (önce tools/tanitim/kareler.mjs)`);
    webp(input, join(kareler, `${lang}-${name}.webp`), shot.width);
  }
}

function loadPlaywright() {
  for (const base of [root, '/opt/node22/lib/node_modules/']) {
    try {
      return createRequire(join(base, 'noop.js'))('playwright');
    } catch {
      /* sıradaki */
    }
  }
  throw new Error('playwright bulunamadı');
}
const { chromium } = loadPlaywright();
const browser = await chromium.launch({
  executablePath: existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
});
const page = await browser.newPage({ viewport: { width: CARD.width, height: CARD.height }, deviceScaleFactor: 1 });

// Gömülü: `setContent` sayfası about:blank kökeninde, file:// adreslerini yüklemiyor.
const dataUrl = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = (file) => dataUrl(join(root, 'packages/ui/src/fonts', file), 'font/woff2');
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

for (const lang of languages) {
  const shot = dataUrl(join(source, `${lang}-${SHOTS[CARD.shot].source}.jpg`), 'image/jpeg');
  await page.setContent(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
@font-face { font-family: Fredoka; font-weight: 700; src: url(${font('fredoka-700.woff2')}) format('woff2'); }
@font-face { font-family: Nunito; font-weight: 800; src: url(${font('nunito-800.woff2')}) format('woff2'); }
html, body { margin: 0; width: ${CARD.width}px; height: ${CARD.height}px; overflow: hidden; }
body { position: relative; background: #0a1433 url(${shot}) center 62% / cover no-repeat; font-family: Nunito, sans-serif; }
.shade { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(10,20,51,.94) 0%, rgba(10,20,51,.82) 42%, rgba(10,20,51,.18) 78%, rgba(10,20,51,0) 100%); }
.copy { position: absolute; left: 64px; top: 0; bottom: 0; width: 560px; display: flex; flex-direction: column; justify-content: center; gap: 22px; color: #eef3ff; }
.brand { display: flex; align-items: center; gap: 16px; font: 700 64px/1 Fredoka, sans-serif; letter-spacing: -0.5px; }
.mark { width: 60px; height: 60px; border-radius: 16px; background: #0d1210; box-shadow: inset 0 0 0 2px rgba(170,195,255,.25); position: relative; flex: none; }
.mark::after { content: ''; position: absolute; left: 22px; top: 11px; width: 16px; height: 38px; border-radius: 3px; background: linear-gradient(180deg, #4fd88c, #189150); }
.line { font: 800 34px/1.22 Nunito, sans-serif; color: #eef3ff; text-wrap: balance; }
.url { font: 800 20px/1 Nunito, sans-serif; color: #a9badd; letter-spacing: .3px; }
</style></head><body><div class="shade"></div><div class="copy">
<div class="brand"><span class="mark"></span>CapitalForge</div>
<div class="line">${escape(TEXT[lang].card)}</div>
<div class="url">${escape(SITE.replace(/^https:\/\//, '').replace(/\/$/, ''))}</div>
</div></body></html>`,
    { waitUntil: 'load' },
  );
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() => ['700 64px Fredoka', '800 34px Nunito'].every((spec) => document.fonts.check(spec)));
  if (!loaded) throw new Error('paylaşım kartının yazı tipleri yüklenmedi');
  const output = join(vitrin, `paylasim-${lang}.jpg`);
  await page.screenshot({ path: output, type: 'jpeg', quality: 84 });
  console.log(`${lang}: ${Object.keys(SHOTS).length} kare, paylaşım kartı ${Math.round(readFileSync(output).length / 1024)} KB`);
}
await browser.close();
