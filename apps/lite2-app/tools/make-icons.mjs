// CapitalForge Lite'ın (Lite 2) simgeleri: iki paket, web sayfası ve mağaza.
// Tek kaynak oyundaki fırın modeli (icon-model.ts); gök ve tepe burada.
//
// - iPhone: 1024 px, saydamsız.
// - Android 8+: arka plan (gök ve tepe) ile ön plan (fırın, 66 dp güvenli
//   alanın içinde) ayrı; 13+ için tek renkli. Eski kare ve yuvarlak simge.
//   Bildirim simgesi beyaz siluet.
// - Web: icon.png (192), icon-512.png.
// Çalıştırma: pnpm --filter @capital/lite2-app icons
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findEsbuild } from '../../../tools/esbuild-path.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..');
const web = join(app, '..', 'lite2-web');
const res = join(app, 'android', 'app', 'src', 'main', 'res');

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const name of [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/node22/lib/node_modules/playwright'].filter(Boolean)) {
    try {
      return require(name);
    } catch {
      /* sıradaki */
    }
  }
  throw new Error('Playwright bulunamadı');
}

const temp = mkdtempSync(join(tmpdir(), 'lite2-simge-'));
const bundle = join(temp, 'model.js');
execFileSync(findEsbuild(), [join(here, 'icon-model.ts'), '--bundle', '--format=iife', `--outfile=${bundle}`, '--log-level=warning'], { stdio: 'inherit', env: { ...process.env, NODE_PATH: join(web, 'node_modules') } });

const browser = await loadPlaywright().chromium.launch();
const studio = await browser.newPage();
await studio.setContent('<body></body>');
await studio.addScriptTag({ path: bundle });
const house = await studio.evaluate(() => window.draw(2048));

/** 100'lük karede gök ve tepe; `grow` uyarlanabilir simgenin taşan kenarı. */
const scenery = (grow = 0) => `
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#57b4ff"/><stop offset=".72" stop-color="#b9e2ff"/></linearGradient></defs>
  <rect x="${-grow}" y="${-grow}" width="${100 + 2 * grow}" height="${100 + 2 * grow}" fill="url(#sky)"/>
  <ellipse cx="50" cy="128" rx="96" ry="66" fill="#8ad66c"/>
  <rect x="${-grow}" y="104" width="${100 + 2 * grow}" height="${grow}" fill="#8ad66c"/>`;
const shop = (size) => `<image href="${house}" x="${50 - size / 2}" y="${50 - size / 2}" width="${size}" height="${size}"/>`;
const svg = (view, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="${view}" style="display:block">${body}</svg>`;
const full = svg('0 0 100 100', scenery() + shop(96));
const round = svg('0 0 100 100', `<clipPath id="r"><circle cx="50" cy="50" r="50"/></clipPath><g clip-path="url(#r)">${scenery()}${shop(84)}</g>`);
/** 108 dp tuvalin ortadaki 72'si görünen alan. */
const ADAPTIVE = '-25 -25 150 150';
const background = svg(ADAPTIVE, scenery(25));
const foreground = svg(ADAPTIVE, shop(88));
/** Dükkânın önü: tente, kapı, vitrin. */
const front = `<path fill="#fff" fill-rule="evenodd" d="M20 18H80L90 44A10 10 0 0 1 80 52V86H20V52A10 10 0 0 1 10 44ZM29 57V72H49V57ZM58 57V86H71V57ZM36.500 25 33 43H45.500L46.500 25ZM53.500 25 54.500 43H67L63.500 25Z"/>`;
const mono = svg('-50 -50 200 200', front);
const status = svg('4 6 92 92', front);

async function render(body, size, transparent = false) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${body}</body>`);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('image')].map((image) => image.decode?.())));
  const png = await page.screenshot({ omitBackground: transparent });
  await page.close();
  return png;
}
async function write(path, body, size, transparent) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, await render(body, size, transparent));
}

for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const file = (name) => join(res, `mipmap-${density}`, `ic_launcher${name}.png`);
  await write(file(''), full, 48 * scale);
  await write(file('_round'), round, 48 * scale, true);
  await write(file('_background'), background, 108 * scale);
  await write(file('_foreground'), foreground, 108 * scale, true);
  await write(file('_monochrome'), mono, 108 * scale, true);
  await write(join(res, `drawable-${density}`, 'ic_stat_shop.png'), status, 24 * scale, true);
}
await write(join(app, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/icon-1024.png'), full, 1024);
await write(join(web, 'public/icon-512.png'), full, 512);
await write(join(web, 'public/icon.png'), full, 192);
await browser.close();
rmSync(temp, { recursive: true });
const ios = readFileSync(join(app, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/icon-1024.png'));
console.log(`Simgeler yazıldı (iPhone ${ios.length} bayt, saydam: ${ios[25] !== 2}).`);
