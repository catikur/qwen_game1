// Tanıtım videosunun malzemesi (Tur 112): gerçek oyundan, kare kare.
//
//   pnpm build
//   node tools/run-node-script.mjs tools/tanitim/sehir.ts <durumlar>
//   node tools/steam/gorseller.mjs <durumlar> docs/steam          # bitiş kartının logosu ve arka planı
//   node tools/tanitim/video.mjs <durumlar> <çıktı> [diller]
//
// `diller` virgülle (varsayılan `en`; Steam'in varsayılan dili). `--kisa`:
// her klip bir saniye; aracın kendisini denemek için (tam koşu bir dilde
// ~55 dk, yazılımsal GPU'da kare başına 2–3 sn).
//
// Çıktı (depoya girmiyor; bir dilde ~115 MB):
//   <çıktı>/klipler/<ad>.mp4           arayüzsüz şehir klipleri (dilsiz)
//   <çıktı>/klipler/<dil>-<ad>.mp4     arayüzlü klipler (o dilde)
//   <çıktı>/fragman-taslak-<dil>.mp4   hepsi sırayla, geçişli, sonunda logo
// 1920×1080, 30 kare/sn, H.264 (yuv420p, +faststart): Steam'in istediği.
// Ses yok: oyunun müziği sayfada çalınıyor, kaydı ayrı iş.
//
// Kare kare: sayfanın saati Playwright'ın sahte saati (`page.clock`).
// Yazılımsal GPU'da bir kare bir saniyeyi aşabiliyor; saat duruyor, her
// karede 1/30 sn ilerliyor, sonra kare alınıyor. Trafik, yayalar ve gün
// saati gerçek hızında akıyor, kamera her karede `setView` ile kendi
// yolunda. Şehir `sehir.ts`ten (516. gün; holding kliplerinde liman kenti).
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2).filter((arg) => arg !== '--kisa');
const SHORT = process.argv.includes('--kisa');
const [states, output, languages = 'en'] = args;
if (!states || !output) {
  console.error('kullanım: node tools/tanitim/video.mjs <durumlar dizini> <çıktı dizini> [diller]');
  process.exit(2);
}
const dist = join(root, 'apps/web/dist');
const clips = join(output, 'klipler');
mkdirSync(clips, { recursive: true });
const FPS = 30;
const SIZE = { width: 1920, height: 1080 };
const PORT = 8822;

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

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const bare = (req.url ?? '/').split('?')[0];
  const file = join(dist, bare === '/' ? 'index.html' : bare);
  // Yalnız paketin içi: `..` ile dışarı çıkan yol yok sayılıyor.
  if (!file.startsWith(dist + sep) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});

/** Yumuşak başlayıp yumuşak biten geçiş (0 → 1). */
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/**
 * Klipler. Kamera `from` → `to` (dünya koordinatı: parselin x'i ve y'si),
 * gün saati de (0,3 sabah, 0,72 akşam, 0,78 gece). `ui`: arayüz görünüyor,
 * klip o dilde; `panel` açık başlıyor (açılış anı karede zıplamasın).
 * Sıra fragmanın sırası.
 */
const CLIPS = [
  {
    name: 'sehir',
    state: 'orta',
    seconds: 7,
    from: { view: { x: 15, z: 15, distance: 27, polar: 0.88, azimuth: Math.PI * 0.1 }, time: 0.3 },
    to: { view: { x: 15, z: 15, distance: 20, polar: 0.98, azimuth: Math.PI * 0.32 }, time: 0.31 },
  },
  {
    // Çarşı'nın sokağı: oyuncunun hastanesi (sehir.ts) ve dükkânlar; alçak, yavaş.
    name: 'sokak',
    state: 'orta',
    seconds: 6,
    from: { view: { x: 5, z: 8.5, distance: 8.5, polar: 1.12, azimuth: Math.PI * 0.2 }, time: 0.34 },
    to: { view: { x: 7.5, z: 15.5, distance: 8.5, polar: 1.12, azimuth: Math.PI * 0.3 }, time: 0.35 },
  },
  {
    name: 'zincir',
    state: 'orta',
    seconds: 4,
    ui: true,
    panel: 'chain',
    from: { view: { x: 15, z: 15, distance: 21, polar: 0.95, azimuth: Math.PI * 0.25 }, time: 0.3 },
    to: { view: { x: 15, z: 15, distance: 19.5, polar: 0.95, azimuth: Math.PI * 0.28 }, time: 0.3 },
  },
  {
    name: 'aksam',
    state: 'orta',
    seconds: 7,
    from: { view: { x: 15, z: 16, distance: 20, polar: 0.9, azimuth: Math.PI * 0.22 }, time: 0.6 },
    to: { view: { x: 15, z: 16, distance: 17, polar: 0.95, azimuth: Math.PI * 0.3 }, time: 0.8 },
  },
  {
    name: 'borsa',
    state: 'orta',
    seconds: 4,
    ui: true,
    panel: 'bourse',
    from: { view: { x: 15, z: 16, distance: 18, polar: 0.92, azimuth: Math.PI * 0.3 }, time: 0.3 },
    to: { view: { x: 15, z: 16, distance: 17, polar: 0.92, azimuth: Math.PI * 0.33 }, time: 0.3 },
  },
  {
    // Holdingin ikinci şehri: liman kenti büyüyor.
    name: 'liman',
    state: 'holding',
    seconds: 6,
    from: { view: { x: 15, z: 15, distance: 24, polar: 0.9, azimuth: Math.PI * 0.55 }, time: 0.3 },
    to: { view: { x: 15, z: 15, distance: 21, polar: 0.95, azimuth: Math.PI * 0.75 }, time: 0.32 },
  },
];
/** Fragmanda klipler arası geçiş ve bitiş kartı (saniye). */
const FADE = 0.5;
const END = 3.5;
const seconds = (clip) => (SHORT ? 1 : clip.seconds);

/**
 * H.264: kalite tavanlı (CRF 18) ama bit hızı 16 Mbps'de sınırlı. Yazılımsal
 * GPU'nun şehri sınırsız ~50 Mbps tutuyordu (bir saniye ~7 MB); Steam 1080p
 * için 5 Mbps'in üstünü istiyor.
 */
const H264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '16M', '-bufsize', '32M', '-r', String(FPS), '-movflags', '+faststart'];

/** ffmpeg'e JPEG kareleri; H.264. */
function encoder(file) {
  const ffmpeg = spawn('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    ...H264, '-pix_fmt', 'yuv420p', file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(ffmpeg, 'close');
  return {
    async write(frame) {
      if (!ffmpeg.stdin.write(frame)) await once(ffmpeg.stdin, 'drain');
    },
    async close() {
      ffmpeg.stdin.end();
      const [code] = await done;
      if (code !== 0) throw new Error(`ffmpeg ${code}: ${file}`);
    },
  };
}

const problems = [];

/** Oyunu durumla aç; saat sahte, açılış gerçek hızında, sonra duruyor. */
async function open(locale, stateFile, ui) {
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.addInitScript((loc) => {
    localStorage.setItem('capitalforge.locale', loc);
    localStorage.setItem('capitalforge.tutorial.v1', JSON.stringify({ seen: true, games: {} }));
  }, locale);
  const page = await context.newPage();
  page.on('pageerror', (error) => problems.push(error.message));
  await page.clock.install();
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForSelector('[data-newgame-start]', { timeout: 30000 });
  await page.locator('[data-newgame-start]').click();
  await page.waitForSelector('.topbar', { timeout: 30000 });
  const state = readFileSync(join(states, stateFile), 'utf8');
  await page.evaluate((json) => {
    window.__capital.engine.replaceState(JSON.parse(json));
    window.__capital.engine.dispatch({ type: 'SET_SPEED', speed: 1 });
  }, state);
  // Trafik ve yayalar şehre yayılsın, haber akışı otursun.
  await page.waitForTimeout(6000);
  await page.evaluate(() => window.__capital.setQuality(0));
  await page.evaluate(() => document.fonts.ready);
  if (!ui) await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas { visibility: visible !important; }' });
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
  return { context, page };
}

async function record(clip, locale, file) {
  const { context, page } = await open(locale, `${locale}-${clip.state}.json`, clip.ui);
  if (clip.panel) {
    await page.evaluate(({ view, time }) => {
      window.__capital.setView(view);
      window.__capital.setTimeOfDay(time);
    }, clip.from);
    await page.locator(`.topbar-actions [data-panel="${clip.panel}"]`).click();
    await page.clock.runFor(800);
    await page.waitForTimeout(800);
    if ((await page.locator('.decision-card').count()) > 0) throw new Error(`${clip.name}: karar kartı karede`);
  }
  const frames = Math.round(seconds(clip) * FPS);
  const out = encoder(file);
  const started = Date.now();
  for (let i = 0; i < frames; i++) {
    const t = ease(i / (frames - 1));
    const view = Object.fromEntries(Object.keys(clip.from.view).map((key) => [key, mix(clip.from.view[key], clip.to.view[key], t)]));
    await page.evaluate(({ view, time }) => {
      window.__capital.setView(view);
      window.__capital.setTimeOfDay(time);
    }, { view, time: mix(clip.from.time, clip.to.time, t) });
    await page.clock.runFor(1000 / FPS);
    await out.write(await page.screenshot({ type: 'jpeg', quality: 94, timeout: 120000 }));
  }
  await out.close();
  // Arayüzlü klipte kayıt sırasında gelen karar kartı da karede kalırdı.
  if (clip.ui && (await page.locator('.decision-card').count()) > 0) throw new Error(`${clip.name}: karar kartı kayıt sırasında geldi`);
  await context.close();
  console.log(`klip: ${file} (${frames} kare, ${((Date.now() - started) / 1000).toFixed(0)} sn)`);
}

/** Bitiş kartı: kütüphane kahramanının gecesi karartılmış, üstünde logo. */
function endCard(file) {
  const hero = join(root, 'docs/steam/kutuphane/hero.jpg');
  const logo = join(root, 'docs/steam/kutuphane/logo.png');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-framerate', String(FPS), '-t', String(END), '-i', hero,
    '-loop', '1', '-framerate', String(FPS), '-t', String(END), '-i', logo,
    '-filter_complex',
    `[0]scale=-2:${SIZE.height},crop=${SIZE.width}:${SIZE.height},eq=brightness=-0.18:saturation=0.85[bg];` +
      `[1]scale=1100:-1,format=rgba,fade=t=in:st=0.3:d=0.8:alpha=1[logo];` +
      `[bg][logo]overlay=(W-w)/2:(H-h)/2,fade=t=out:st=${END - 0.6}:d=0.6,format=yuv420p`,
    ...H264, file,
  ]);
}

/** Klipleri sırayla, aralarında yumuşak geçişle tek dosyada. */
function trailer(parts, file) {
  const durations = parts.map((part) => part.seconds);
  const inputs = parts.flatMap((part) => ['-i', part.file]);
  const filters = [];
  let last = '[0]';
  let offset = 0;
  for (let i = 1; i < parts.length; i++) {
    offset += durations[i - 1] - FADE;
    const label = `[x${i}]`;
    filters.push(`${last}[${i}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(3)}${label}`);
    last = label;
  }
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', ...inputs,
    '-filter_complex', `${filters.join(';')};${last}fade=t=in:st=0:d=0.6,format=yuv420p[v]`,
    '-map', '[v]', ...H264, file,
  ]);
  const total = durations.reduce((sum, d) => sum + d, 0) - FADE * (parts.length - 1);
  console.log(`fragman: ${file} (~${total.toFixed(1)} sn)`);
}

const end = join(clips, 'bitis.mp4');
endCard(end);
for (const clip of CLIPS.filter((c) => !c.ui)) {
  const file = join(clips, `${clip.name}.mp4`);
  // Dilsiz klip dilin durumundan çekiliyor; şehir üç dilde aynı (sehir.ts).
  await record(clip, languages.split(',')[0], file);
}
for (const locale of languages.split(',')) {
  for (const clip of CLIPS.filter((c) => c.ui)) await record(clip, locale, join(clips, `${locale}-${clip.name}.mp4`));
  const parts = CLIPS.map((clip) => ({ seconds: seconds(clip), file: join(clips, clip.ui ? `${locale}-${clip.name}.mp4` : `${clip.name}.mp4`) }));
  parts.push({ seconds: END, file: end });
  trailer(parts, join(output, `fragman-taslak-${locale}.mp4`));
}
await browser.close();
server.close();
if (problems.length) {
  console.error('sayfa hataları:', problems.slice(0, 3).join(' | '));
  process.exit(1);
}
