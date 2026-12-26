// Mağaza görselleri: oyunun karesi + üstte başlık (captions.mjs).
//   SHOTS=<kareler> node tools/lite2-web-e2e.mjs --only=magaza
//   node apps/lite2-app/store/images.mjs [--strict] <kareler> <çıktı>
// Çıktı: <çıktı>/<dil>/<cihaz>-<n>.png, mağazanın istediği boyda, saydamlıksız
// (App Store saydam görsel almıyor); Play'in tanıtım görseli android-tanitim.png.
// `--strict`: karesi olmayan varsa hata.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { DEVICES, SHOTS } from './captions.mjs';

const strict = process.argv.includes('--strict');
const [input, output] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (!input || !output) {
  console.error('kullanım: node apps/lite2-app/store/images.mjs [--strict] <kareler> <çıktı>');
  process.exit(2);
}

const font = readFileSync(new URL('../../../packages/ui/src/fonts/fredoka-600.woff2', import.meta.url)).toString('base64');
/** Başlığın üstü ve boyu, ekranın üstü, eni ve köşesi; görselin eninin oranı. Ekran alttan kesilmiyor. */
const LAYOUT = {
  iphone: { top: 0.09, size: 0.084, from: 0.345, wide: 0.82, round: 0.057 },
  ipad: { top: 0.075, size: 0.048, from: 0.19, wide: 0.84, round: 0.026 },
  android: { top: 0.07, size: 0.078, from: 0.31, wide: 0.8, round: 0.05 },
};

/** Gökyüzü, bulutlar, başlık, ekran. */
function page(device, caption, shot) {
  const { screen, scale } = DEVICES[device];
  const [width, height] = screen.map((n) => n * scale);
  const { top, size, from, wide, round } = LAYOUT[device];
  const px = (share) => `${Math.round(width * share)}px`;
  return `<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family: Fredoka; font-weight: 600; src: url(data:font/woff2;base64,${font}); }
    body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; position: relative; background: linear-gradient(180deg, #2f86ee 0%, #6cc0fb 46%, #cfeffe 100%); }
    .cloud, .cloud::before, .cloud::after { position: absolute; background: #fff; border-radius: 999px; }
    .cloud { opacity: .32; }
    .cloud::before, .cloud::after { content: ''; border-radius: 50%; }
    .cloud::before { width: 55%; height: 170%; left: 14%; top: -80%; }
    .cloud::after { width: 42%; height: 130%; left: 48%; top: -55%; }
    h1 { position: absolute; left: 7%; right: 7%; top: ${px(top)}; height: ${px(from - top)}; margin: 0; display: grid; place-items: start center; text-align: center; text-wrap: balance; color: #fff; font: 600 ${px(size)}/1.1 Fredoka, sans-serif; text-shadow: 0 .06em .24em rgb(16 52 112 / .55); }
    img { position: absolute; left: ${px((1 - wide) / 2)}; width: ${px(wide)}; top: ${px(from)}; border-radius: ${px(round)}; box-shadow: 0 0 0 ${px(0.009)} rgb(255 255 255 / .85), 0 ${px(0.03)} ${px(0.07)} rgb(16 52 112 / .4); }
  </style>
  <div class="cloud" style="width:26%;height:${px(0.07)};left:-4%;top:3.5%"></div>
  <div class="cloud" style="width:20%;height:${px(0.055)};right:-3%;top:10%"></div>
  <h1><span>${caption}</span></h1><img src="data:image/png;base64,${shot.toString('base64')}">`;
}

/** Play'in tanıtım görseli (1024 × 500): solda simge ve ad, sağda tabletteki şehir. */
function feature(caption, shot) {
  const icon = readFileSync(new URL('../../lite2-web/public/icon-512.png', import.meta.url)).toString('base64');
  return `<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family: Fredoka; font-weight: 600; src: url(data:font/woff2;base64,${font}); }
    body { margin: 0; width: 1024px; height: 500px; overflow: hidden; position: relative; background: linear-gradient(180deg, #2f86ee, #6cc0fb); color: #fff; font: 600 34px/1.2 Fredoka, sans-serif; text-shadow: 0 2px 10px rgb(16 52 112 / .55); }
    .town { position: absolute; right: 0; top: 0; width: 560px; height: 500px; background: url(data:image/png;base64,${shot.toString('base64')}) 50% 38% / 640px; clip-path: ellipse(100% 130% at 100% 50%); }
    .name { position: absolute; left: 56px; top: 0; width: 400px; height: 500px; display: flex; flex-direction: column; justify-content: center; }
    .name img { width: 112px; border-radius: 26px; box-shadow: 0 10px 26px rgb(16 52 112 / .4); }
    b { font-size: 60px; line-height: 1.02; margin: 22px 0 14px; }
    span { text-wrap: balance; }
  </style><div class="town"></div><div class="name"><img src="data:image/png;base64,${icon}"><b>CapitalForge Lite</b><span>${caption}</span></div>`;
}

const require = createRequire(import.meta.url);
const { chromium } = [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/node22/lib/node_modules/playwright'].filter(Boolean).reduce((found, id) => {
  try {
    return found ?? require(id);
  } catch {
    return found;
  }
}, null);
const browser = await chromium.launch();
/** Sayfayı bu boyda çekiyor; yazı tipi ve resimler gelince. */
async function draw(html, width, height, path) {
  const view = await browser.newPage({ viewport: { width, height } });
  await view.setContent(html);
  await view.evaluate(() => Promise.all([document.fonts.load('600 40px Fredoka'), ...[...document.images].map((image) => image.decode())]));
  // Uzun başlık ekranın üstüne binmesin.
  if (await view.evaluate(() => { const [text, screen] = ['h1 span', 'h1 + img'].map((one) => document.querySelector(one)?.getBoundingClientRect()); return !!text && text.bottom > screen.top; })) throw new Error(`başlık ekranın üstüne taşıyor: ${path}`);
  await view.screenshot({ path });
  await view.close();
  written += 1;
}
const missing = [];
let written = 0;
for (const lang of ['tr', 'en', 'de']) {
  mkdirSync(join(output, lang), { recursive: true });
  for (const [device, { screen, scale }] of Object.entries(DEVICES))
    for (const [n, shot] of SHOTS.entries()) {
      const file = join(input, `magaza-${lang}-${device}-${shot.name}.png`);
      if (!existsSync(file)) {
        missing.push(file);
        continue;
      }
      await draw(page(device, shot[lang], readFileSync(file)), screen[0] * scale, screen[1] * scale, join(output, lang, `${device}-${n + 1}.png`));
    }
  const town = join(input, `magaza-${lang}-ipad-sehir.png`);
  if (existsSync(town)) await draw(feature(SHOTS[0][lang], readFileSync(town)), 1024, 500, join(output, lang, 'android-tanitim.png'));
}
await browser.close();
console.log(`${written} görsel: ${output}`);
if (missing.length) {
  console.error(`karesi yok:\n  ${missing.join('\n  ')}`);
  if (strict) process.exit(1);
}
