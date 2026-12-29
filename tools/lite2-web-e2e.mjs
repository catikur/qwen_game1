// CapitalForge Lite web sürümü (apps/lite2-web): uçtan uca test ve kareler.
//
// Üç ekran boyunda yalnız dokunarak: ilk şehir baştan sona, satış, ikinci
// şehrin ilk günü. Her durakta ölçüler denetleniyor (taşma yok, düğmeler
// ≥44 px, üst üste binen yazı yok, şehre ekranın yarısı kalıyor). Ayrıca:
// sürükleyip bırakma, gösterilerle bir gün, gösterinin ortasında yenileme, iki
// sekme, çift dokunuş, dama dokunuş, kayıt uyarıları, bilgi ve taşıma, menü ve
// en büyük yazı, yatık telefon, klavye, boşta duran kareler, çizim yükü, ilk
// açılışın boyu, çevrimdışı açılış, WebGL'siz tarayıcı, çizim bağlamının kaybı,
// uzmanlık seçimi, rakibin teklifi, iki bayraklı gece, erken haber, titreşim,
// holdingin sayfaları, saatler sonra dönüş, 6×6 büyükşehir. Lig ikinci bir
// yapımda (`VITE_LITE2_LEAGUE`), yerel lig sunucusuyla: haftanın şehri, özel
// lig, taşıma kodu, kopan bağlantı; ligsiz yapımda sekmenin olmadığı.
// Erişilebilirlik: sekmelerde oklar, renk körlüğü paleti.
// İngilizce ve Almanca bütün duraklar (taşma ve Türkçe kalmış yazı), dil seçimi.
// Telefon kabuğu üçüncü bir yapımda (`VITE_LITE2_SHELL`), sahte Capacitor
// köprüsüyle: geri tuşu, silinen deponun yedeği, bildirimler.
// Eski Lite'tan geçiş: aynı adreste önce eski sayfa ve çalışanı, sonra yeni oyun;
// hesap, yıldızlar, karşılama, eski önbellek, haritadaki anı. Denemenin eski
// adresinden (`/lite2/`) yenisine taşınma; eski Lite geri konursa ne olduğu.
// Mağaza görsellerinin kareleri (`magaza-<dil>-<cihaz>`): bütün koşuda yalnız biri,
// hepsi `--only=magaza` ile.
// Hiçbirinde konsol hatası ve dış adrese istek yok.
//
// Çalıştırma: node tools/lite2-web-e2e.mjs [--only=<sahne adı öneki>]
//   DIST=<hazır paket> derlemeyi atlar (LEAGUE_DIST: ligli yapım, SHELL_DIST: kabuk yapımı, STORE_DIST: ligli kabuk), SHOTS=<dizin> karelerin yeri.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { look } from '../apps/lite2-app/ci/scene.mjs';
import { DEVICES } from '../apps/lite2-app/store/captions.mjs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const id of [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/node-tools/node_modules/playwright', '/opt/node22/lib/node_modules/playwright'].filter(Boolean)) {
    try {
      return require(id);
    } catch {
      /* sıradakini dene */
    }
  }
  throw new Error('Playwright bulunamadı. Kurulum: npm i -g playwright');
}
const { chromium } = loadPlaywright();

const ROOT = new URL('..', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || join(ROOT, 'apps/lite2-web/shots');
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice('--only='.length) ?? '';
const temp = mkdtempSync(join(tmpdir(), 'lite2-web-'));
const DIST = process.env.DIST || join(temp, 'dist');
const LEAGUE_DIST = process.env.LEAGUE_DIST || join(temp, 'dist-lig');
const SHELL_DIST = process.env.SHELL_DIST || join(temp, 'dist-kabuk');
const STORE_DIST = process.env.STORE_DIST || join(temp, 'dist-magaza');
/** `/lite2/`'nin yönlendirmesi. */
const MOVED = join(ROOT, 'apps/lite2-web/moved');
const KEY = 'cf-lite2';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ttf': 'font/ttf' };
/** Çevrimdışı önbelleğin adı (apps/lite2-web/public/sw.js). */
const CACHE = 'cf-lite2:/lite2/';
/** Eski Lite'ın tarayıcıya yazdığı anahtarlar: 37 yıldız. */
const OLD = JSON.parse(readFileSync(new URL('../apps/lite2-web/test/eski-lite.json', import.meta.url), 'utf8'));

/** Yerel lig sunucusu (packages/lite-league/test/local-server.ts); saati hep aynı haftanın çarşambasından başlıyor. */
function startLeague() {
  const child = spawn(process.execPath, ['tools/run-node-script.mjs', 'packages/lite-league/test/local-server.ts', '0'], { cwd: ROOT, env: { ...process.env, AT: String(Date.UTC(2027, 0, 6, 12)) }, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  const stop = () => {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* zaten kapanmış */
    }
  };
  process.on('exit', stop);
  return new Promise((resolve, reject) => {
    child.stdout.on('data', (data) => {
      const url = /http:\/\/127\.0\.0\.1:\d+/.exec(String(data));
      if (url) resolve({ url: url[0], stop });
    });
    child.on('exit', (code) => reject(new Error(`lig sunucusu çıktı: ${code}`)));
  });
}

/** Oyuncunun haftalık gruptaki satırı; yıldızlarda ve özel liglerde de satırı var. */
const IN_GROUP = '[data-group] [data-me]';

/** Paketi `/lite2/` altında sunuyor: Pages'teki gibi alt yolda. `league` verilince `/lig/` o sunucuya gidiyor. Yanıttaki `dist` değişince aynı adreste başka yapım; `also` aynı kökenin öbür adresleri. */
function serve(dist = DIST, league = null, place = '/lite2/') {
  /** Sahnenin sunucuya oynattığı oyun: dosya adı → durum kodu, başka içerik ya da `yavas` (1,5 sn geç geliyor). */
  const tricks = new Map();
  const site = { dist, tricks, also: {} };
  const server = createServer(async (request, response) => {
    if (league && request.url.startsWith('/lig/')) {
      // Lig sunucusuna ulaşılamıyor.
      if (tricks.get('lig') === 'kopuk') return request.socket.destroy();
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      // Tablolar geç geliyor: sayfa o arada elindekini gösteriyor.
      if (tricks.get('lig') === 'yavas' && /^\/lig\/v2\/league\b/.test(request.url)) await new Promise((done) => setTimeout(done, 1000));
      const { host, connection, 'content-length': _, ...headers } = request.headers;
      const answer = await fetch(`${league.url}${request.url.slice('/lig'.length)}`, { method: request.method, headers, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) });
      return response.writeHead(answer.status, { 'content-type': 'application/json' }).end(Buffer.from(await answer.arrayBuffer()));
    }
    const spots = Object.entries({ [place]: site.dist, ...site.also }).sort(([a], [b]) => b.length - a.length);
    const [spot, dir] = spots.find(([at]) => request.url.startsWith(at)) ?? [];
    const path = (spot && request.url.split('?')[0].slice(spot.length)) || 'index.html';
    const file = join(dir ?? site.dist, path);
    const trick = spot === place ? tricks.get(path) : undefined;
    if (trick === 'yavas') await new Promise((done) => setTimeout(done, 1500));
    else if (typeof trick === 'number') return response.writeHead(trick, { 'content-type': 'text/html' }).end('sunucu hatası');
    else if (trick) return response.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache' }).end(trick);
    if (!spot || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(Object.assign(site, { url: `http://127.0.0.1:${server.address().port}${place}`, stop: () => new Promise((done) => (server.close(done), server.closeAllConnections())) }))));
}

// ------------------------------------------------------------------ sahne
class Scene {
  constructor(name, browser, base) {
    Object.assign(this, { name, browser, base, notes: [], shots: 0, bad: [], contexts: [] });
  }
  check(condition, message) {
    if (!condition) throw new Error(message);
    this.notes.push(`  ✔ ${message}`);
  }
  async context([width, height], { motion = false, ...options } = {}) {
    const context = await this.browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: motion ? 'no-preference' : 'reduce', serviceWorkers: 'block', locale: 'tr-TR', ...options });
    context.setDefaultTimeout(20_000);
    this.contexts.push(context);
    return context;
  }
  async page(context, { save, lang, ready = true, quiet = false, root = 1 } = {}) {
    const page = await context.newPage();
    page.on('pageerror', (error) => this.bad.push(`sayfa hatası: ${error.message}`));
    page.on('console', (message) => {
      if (quiet || !['error', 'warning'].includes(message.type())) return;
      // Yazılımla çizen tarayıcının kendi uyarısı ve bilerek kapatılan çalışan.
      if (/GPU stall|Service Worker registration blocked/.test(message.text())) return;
      // Lig sunucusunun bilerek denenen reddi (kısa ad).
      if (/status of 400/.test(message.text()) && message.location().url.includes('/lig/')) return;
      this.bad.push(`konsol: ${message.text()}`);
    });
    page.on('request', (request) => {
      if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(new URL(this.base).origin)) this.bad.push(`dış adrese istek: ${request.url()}`);
    });
    // Oyuncunun tohumu sabit: sahne her koşuda aynı şehirleri oynuyor.
    await page.addInitScript((seed) => {
      const real = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = (list) => (list instanceof Uint32Array ? list.fill(seed) : real(list));
    }, root);
    if (save) await page.addInitScript(([key, text]) => sessionStorage.getItem('kuruldu') ?? (localStorage.setItem(key, text), sessionStorage.setItem('kuruldu', '1')), [KEY, savedAs(save, lang ? { lang } : {})]);
    await page.goto(this.base);
    if (ready) await opened(page);
    return page;
  }
  async shot(page, tag) {
    this.shots += 1;
    await page.screenshot({ path: join(SHOTS, `${this.name}-${String(this.shots).padStart(2, '0')}-${tag}.png`) });
  }
}
/**
 * Oyun açıldı. Süre uzun: bütün sekmeler tek çizim iş parçacığını paylaşıyor, açılış öbür sahnelerin
 * karelerini bekliyor (tek başına 1,7 sn, yanında ağır çizen bir sekme varken 9–16 sn ölçüldü).
 */
const opened = (page) => page.waitForFunction(() => document.querySelector('.play, .sheet') && !document.querySelector('.splash'), null, { timeout: 60_000 });
const settled = (page) => page.waitForFunction(() => !document.querySelector('[data-busy]'), null, { timeout: 60_000 });
/** Söz veren koşul (önbellek): `waitForFunction` onu bir kez soruyor, yanlış yanıtla dönüyor. */
const until = async (page, fn, arg) => {
  for (const end = Date.now() + 20_000; !(await page.evaluate(fn, arg)); await new Promise((done) => setTimeout(done, 100))) if (Date.now() > end) throw new Error(`gelmedi: ${fn}`);
};
const saved = (page) => page.evaluate((key) => localStorage.getItem(key), KEY);
const stats = (page) => page.evaluate(() => document.querySelector('canvas').stats());
/** Çizim durdu mu: tarayıcının art arda 30 karesinde sahne hiç çizilmedi. Saatle değil kareyle: takılan makine durmuş sayılmıyor. */
const still = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const drawn = () => document.querySelector('canvas').stats().frames;
        const from = performance.now();
        let [last, same] = [drawn(), 0];
        const look = () => {
          const now = drawn();
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 30 || performance.now() - from > 40_000) done(same >= 30);
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
  );
const lotPoint = (page, i) =>
  page.evaluate((n) => {
    const lot = document.querySelector(`[data-lot="${n}"]`);
    if (!lot) throw new Error(`arsa yok: ${n}`);
    const box = lot.getBoundingClientRect();
    return [box.x + box.width / 2, box.y + box.height / 2];
  }, i);
const tapLot = async (page, i) => page.touchscreen.tap(...(await lotPoint(page, i)));
/** Yeni açılan panel bir an dokunuşa kapalı (src/quiet.ts): sakin oyuncu gibi bekleyip dokunuyor. */
const calm = (page) => page.waitForFunction(() => !document.documentElement.dataset.quiet);
const tap = async (locator) => {
  await calm(locator.page());
  await locator.tap();
};
/**
 * Art arda dokunuş. Sayfanın yanıtını beklemiyor: ağır karede de tempo aynı. Parmak ekranda `hold`
 * kadar kalıyor: yeni sayfa çoğunlukla iniş ile kalkış arasında açılıyor. Olay kendi saatini taşıyor
 * (telefonda da donanımdan geliyor): takılan makinede geç ulaşan dokunuş, parmak yavaşlamış
 * sayılınca gece planını seçiyordu.
 */
const train = async (page, [x, y], ms, gap = 230, hold = 170) => {
  const cdp = await page.context().newCDPSession(page);
  const sent = [];
  const from = Date.now();
  for (let n = 0; n < ms / gap; n++) {
    const timestamp = (from + n * gap) / 1000;
    sent.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp }));
    await new Promise((done) => setTimeout(done, hold));
    sent.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: timestamp + hold / 1000 }));
    await new Promise((done) => setTimeout(done, gap - hold));
  }
  await Promise.all(sent);
  await cdp.detach();
};
/** Düğmenin ortası; panel kayarak geliyorsa yerine oturunca. */
const middle = async (locator) => {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate(() => Promise.allSettled(document.getAnimations().map((animation) => animation.finished)));
  const box = await locator.boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};

/** Kayıt (saves.ts), bu ayarlarla. */
const savedAs = (save, settings) => {
  const all = JSON.parse(readFileSync(join(temp, `${save}.json`), 'utf8'));
  return JSON.stringify({ ...all, settings: { ...all.settings, ...settings } });
};

/** Ekrandaki ölçü kusurları; boşsa temiz. */
const flaws = (page) =>
  page.evaluate(async () => {
    // Yedek yazı tipi daha geniş olabiliyor: ölçü oyunun kendi yazı tipiyle.
    await document.fonts.ready;
    // Paneller kayarak geliyor: yerleri oturunca ölçülüyor.
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
    const out = [];
    // Yalnız ekran okuyucuya kalan yazılar (kırpılmış) sayılmıyor.
    const clipped = (el) => !!el && (getComputedStyle(el).clipPath !== 'none' || clipped(el.parentElement));
    // Ekrana girmeden çizilmeyenler (haritanın aşağıdaki şehirleri) ölçülmüyor.
    const seen = (el) => !el.closest('[inert]') && el.getClientRects().length > 0 && el.checkVisibility({ contentVisibilityAuto: true }) && !clipped(el);
    const name = (el) => `<${el.className || el.tagName.toLowerCase()}> "${el.textContent.trim().slice(0, 40)}"`;
    const all = (selector) => [...document.querySelectorAll(selector)].filter(seen);
    if (document.scrollingElement.scrollWidth > innerWidth) out.push(`sayfa yatay taşıyor: ${document.scrollingElement.scrollWidth}`);
    for (const el of all('button:not([data-lot]), summary, input, .links a')) {
      const box = el.getBoundingClientRect();
      if (box.width < 43.5 || box.height < 43.5) out.push(`küçük düğme ${Math.round(box.width)}×${Math.round(box.height)}: ${name(el)}`);
      if (!el.closest('.hand.many') && (box.left < -0.5 || box.right > innerWidth + 0.5)) out.push(`ekrandan taşan düğme: ${name(el)}`);
    }
    for (const el of all('.bar *, .chips p, .card *, .panel h2, .panel p, .panel li, .panel button, .small *, .buttons button, .sheet h1, .sheet button, .choice *, .lesson, .ask *, .fund *, .tabs button, .atlas *, .hint, .part, .league p, .league h3, .ranks em, .fold summary, .fold li, .line p, .line button, .wrong, .links a'))
      if (!(el instanceof SVGElement) && !el.matches('.face, .face *, i, i *, .ask p') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push(`yazı kutusundan taşıyor: ${name(el)}`);
    // Şehrin adı ve gün uzun yazıda ikiye inebiliyor; üç satır, sütununu başkasının daralttığı demek.
    for (const el of all('.when > span')) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
      if (lines > 2) out.push(`${lines} satır (${innerWidth}×${innerHeight}): ${name(el)}`);
    }
    for (const card of all('.card')) {
      const [tag, tone] = ['.tag', '.tone'].map((one) => card.querySelector(one)?.getBoundingClientRect());
      if (tag && tone && tag.right > tone.left - 2) out.push(`etiket rengin üstünde: ${name(card)}`);
    }
    for (const parent of all('.ask, .bar, .chips, .buttons, .about, .card, .choice, .sheet, .panel, .dock, .desk, .fund, .tabs, .atlas li, .league, .line, .club, .ranks li, .fold, .links')) {
      const kids = [...parent.children].filter((el) => seen(el) && !el.matches('.tag, .tone, .face, .card .price, .foot, .desk, .fund i')).map((el) => [el, el.getBoundingClientRect()]);
      for (const [a, p] of kids) for (const [b, q] of kids) if (a !== b && a.compareDocumentPosition(b) & 4 && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`üst üste: ${name(a)} ve ${name(b)}`);
    }
    return out;
  });
async function audit(scene, page, tag) {
  const found = await flaws(page);
  if (found.length) {
    await scene.shot(page, `KUSUR-${tag}`);
    throw new Error(`${tag}: ${found.join('; ')}`);
  }
}

/** Parmakla sürükleme: gerçek dokunuş olayları, tarayıcı kaydırmaya kalkarsa kart düşmüyor. */
async function drag(page, [x0, y0], [x1, y1]) {
  await calm(page);
  const cdp = await page.context().newCDPSession(page);
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await send('touchStart', x0, y0);
  for (let n = 1; n <= 8; n++) await send('touchMove', x0 + ((x1 - x0) * n) / 8, y0 + ((y1 - y0) * n) / 8);
  // Tarayıcı dokunuşu bir sonraki kareye bırakabiliyor: etiket oturunca okunuyor.
  await page.waitForFunction(() => /₺/.test(document.querySelector('.drag')?.textContent ?? ''), null, { timeout: 5000 }).catch(() => undefined);
  const label = await page.locator('.drag').textContent();
  await send('touchEnd');
  await cdp.detach();
  return label;
}

/** Bir hamle: hangi sayfa ya da panel açıksa oradan. Oynanan anın adını döndürüyor. */
async function step(scene, page, { dragging, once }) {
  await settled(page);
  const now = await page.evaluate(() => {
    const sheet = document.querySelector('.sheet');
    const kind = !sheet ? '' : sheet.querySelector('[data-news]') ? 'gazete' : sheet.querySelector('[data-plan]') ? 'plan' : sheet.querySelector('[data-spec]') ? 'uzmanlik' : sheet.querySelector('.stars') ? 'satis' : sheet.querySelector('[data-hire]') ? 'usta' : sheet.querySelector('[data-start]') ? 'hazirlik' : sheet.querySelector('[data-city]') ? 'secim' : 'gece';
    const cards = [...document.querySelectorAll('.card')].map((card) => !('poor' in card.dataset));
    return { kind, cards, many: cards.length > 3, bar: document.querySelector('.bar')?.getBoundingClientRect().bottom, panel: document.querySelector('.panel')?.getBoundingClientRect().top, high: innerHeight };
  });
  if (now.kind) {
    await once(now.kind);
    // Pazar araştırması ertesi sabah beş kart getiriyor.
    const scout = page.locator('[data-plan="scout"], [data-start]');
    await tap((await scout.count()) ? scout : page.locator('.sheet .choice:not(:disabled), .sheet .main').first());
    return now.kind;
  }
  if (!now.cards.length) {
    await once('an-sonu');
    await tap(page.locator('.panel .main'));
    return 'sonraki';
  }
  await once(now.many ? 'bes-kart' : 'el');
  if ((now.panel - now.bar) / now.high < 0.5) throw new Error(`şehre ekranın yarısı kalmıyor: ${Math.round(now.bar)}–${Math.round(now.panel)} / ${now.high}`);
  const n = now.cards.indexOf(true);
  if (n < 0) {
    await tap(page.locator('.ask .small').last());
    return 'pas';
  }
  const card = page.locator('.card').nth(n);
  const goal = async () =>
    page.evaluate(() => {
      const lots = [...document.querySelectorAll('[data-lot][data-mark]')];
      return Number((lots.find((lot) => lot.dataset.mark === 'grow') ?? lots[Math.floor(lots.length / 2)]).dataset.lot);
    });
  await tap(card);
  const lot = await goal();
  const label0 = await page.locator(`[data-lot="${lot}"]`).getAttribute('aria-label');
  await tapLot(page, lot);
  await once('onizleme');
  const build = page.locator('.panel .main');
  if (await build.isDisabled()) {
    // En ucuz yeri karşılıyor ama seçilen arsayı karşılamıyor: turu geçiyor.
    await once('parasi-yetmiyor');
    await tap(page.locator('.panel .buttons button').first());
    await tap(card);
    await tap(page.locator('.ask .small').last());
    return 'pas';
  }
  if (dragging) {
    // Vazgeçip aynı kartı bu kez sürüklüyor; parmak arsanın 58 px altında.
    await tap(page.locator('.panel .buttons button').first());
    await tap(card);
    const box = await card.boundingBox();
    const [x, y] = await lotPoint(page, lot);
    const label = await drag(page, [box.x + box.width / 2, box.y + 40], [x, y + 58]);
    if (!/₺/.test(label)) throw new Error(`sürüklerken fark ve fiyat görünmüyor: ${label}`);
  } else await tap(build);
  await page.waitForFunction(([i, was]) => document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label') !== was, [lot, label0]);
  return 'kart';
}

/** Lig sekmesi, düğmesi ya da formu gelene kadar. */
async function openLeague(page, wait) {
  await page.waitForSelector('[data-tab="league"]');
  await tap(page.locator('[data-tab="league"]'));
  await page.waitForSelector(wait);
}
async function fill(page, id, text) {
  const form = page.locator(`[data-form="${id}"]`);
  await form.locator('input').fill(text);
  await tap(form.locator('button'));
}
/** Haftanın şehrini kart almadan bitiriyor. Satış sayfasına kadar kaç dokunuş. */
async function passThrough(page) {
  for (let n = 1; n < 120; n++) {
    await settled(page);
    if (await page.locator('[data-sale]').count()) return n;
    const next = page.locator('.sheet .choice:not(:disabled), .sheet .main, .panel .main');
    await tap((await next.count()) ? next.first() : page.locator('.ask .small').last());
  }
  throw new Error('haftanın şehri bitmedi');
}

/**
 * Sahte telefon: `@capacitor/core`'un yerel köprüsünü (`window.Capacitor`) sayfadan önce kuruyor;
 * çağrılar burada işleniyor. Uygulamanın deposu tarayıcınınkinden ayrı duruyor.
 */
async function nativePhone(scene, { platform, permission = 'prompt', grant = true, size = [390, 844] }) {
  const context = await scene.context(size);
  const log = [];
  const phone = { context, permission, grant, vault: new Map(), hold: null, scheduled: [], shown: [1], calls: (name) => log.filter((call) => call.name === name) };
  const answer = {
    // Yavaş telefon gibi: menü açıldığında yanıt daha gelmemiş.
    'App.getInfo': () => new Promise((done) => setTimeout(done, 300, { name: 'CapitalForge Lite', id: 'com.catikur.capitalforgelite', version: '0.8.0', build: '3017' })),
    'Preferences.get': async ({ key }) => {
      await phone.hold;
      return { value: phone.vault.get(key) ?? null };
    },
    'Preferences.set': ({ key, value }) => void phone.vault.set(key, value),
    'Preferences.remove': ({ key }) => void phone.vault.delete(key),
    'LocalNotifications.checkPermissions': () => ({ display: phone.permission }),
    'LocalNotifications.requestPermissions': () => ({ display: (phone.permission = phone.grant ? 'granted' : 'denied') }),
    // Gerçek eklenti gibi: "tam saatinde" istenen bildirim (söylenmezse öyle sayılıyor) Android 12'den beri
    // ayar ekranı açıyor; uygulama arka plandayken o ekran açılmıyor ve hiçbir şey kurulmuyor.
    'LocalNotifications.schedule': ({ notifications }) => {
      if (platform === 'android' && notifications.some((one) => one.isExactNotification !== false)) return new Promise(() => undefined);
      phone.scheduled.push(...notifications);
      return { notifications: notifications.map(({ id }) => ({ id })) };
    },
    'LocalNotifications.removeDeliveredNotificationsById': ({ ids }) => void (phone.shown = phone.shown.filter((id) => !ids.includes(id))),
    'LocalNotifications.cancel': ({ notifications }) => void (phone.scheduled = phone.scheduled.filter((one) => !notifications.some(({ id }) => id === one.id))),
  };
  await context.exposeFunction('__yerel', (name, options) => {
    log.push({ name, options });
    return answer[name]?.(options ?? {}) ?? null;
  });
  await context.addInitScript((kind) => {
    if (kind === 'android') window.androidBridge = { postMessage: () => undefined };
    else window.webkit = { messageHandlers: { bridge: { postMessage: () => undefined } } };
    window.__dinleyen = {};
    const methods = (...names) => [{ name: 'addListener', rtype: 'callback' }, { name: 'removeListener' }, ...names.map((name) => ({ name, rtype: 'promise' }))];
    window.Capacitor = {
      PluginHeaders: [
        { name: 'App', methods: methods('minimizeApp', 'getInfo') },
        { name: 'Preferences', methods: methods('get', 'set', 'remove') },
        { name: 'Haptics', methods: methods('impact', 'notification') },
        { name: 'LocalNotifications', methods: methods('checkPermissions', 'requestPermissions', 'schedule', 'cancel', 'removeDeliveredNotificationsById', 'createChannel') },
      ],
      nativePromise: (plugin, method, options) => window.__yerel(`${plugin}.${method}`, options === undefined ? null : JSON.parse(JSON.stringify(options))),
      nativeCallback: (plugin, method, options, callback) => {
        window.__dinleyen[`${plugin}.${options.eventName}`] = callback;
        return `${plugin}.${options.eventName}`;
      },
    };
  }, platform);
  const fire = (page, event, data) => page.evaluate(([name, value]) => window.__dinleyen[name](value), [event, data]);
  const wait = async (what, good) => {
    for (let n = 0; n < 60; n++) {
      if (good()) return;
      await new Promise((done) => setTimeout(done, 100));
    }
    throw new Error(`telefon beklenen çağrıyı görmedi: ${what}`);
  };
  return Object.assign(phone, {
    back: (page) => fire(page, 'App.backButton', { canGoBack: false }),
    state: (page, isActive) => fire(page, 'App.appStateChange', { isActive }),
    until: (name, times) => wait(name, () => phone.calls(name).length >= times),
    empty: () => wait('bildirimlerin silinmesi', () => !phone.scheduled.length && !phone.shown.length),
    kept: (good) => wait('yedek', () => phone.vault.has(KEY) && good(phone.vault.get(KEY))),
  });
}

/** İlk şehir baştan sona, satış, ikinci şehrin ilk günü. */
const playthrough = (size, options) => async (scene) => {
  const page = await scene.page(await scene.context(size, options), { root: options.root });
  const seen = new Set();
  let town = 1;
  const once = async (tag) => {
    if (town === 1 && tag === 'gazete' && !seen.has('1gazete') && !options.locale) scene.check(/Bugünden sonra her sabah gazete var/.test(await page.locator('.sheet').textContent()), 'ilk gazete kendini anlatıyor');
    await audit(scene, page, `${town}. şehir, ${tag}`);
    if (seen.has(`${town}${tag}`)) return;
    seen.add(`${town}${tag}`);
    await scene.shot(page, `${town}-${tag}`);
  };
  const counts = {};
  for (let n = 0; n < 160; n++) {
    const kind = await step(scene, page, { dragging: options.dragging, once });
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (kind === 'secim') town = 2;
    if (town === 2 && kind === 'gece' | (town === 2 && kind === 'plan')) break;
  }
  scene.check(counts.satis === 1 && counts.usta === 1 && counts.hazirlik === 1 && town === 2, `ilk şehir satıldı, usta seçildi, ikinci şehrin ilk günü oynandı (${JSON.stringify(counts)})`);
  scene.check(counts.kart >= 12, `${counts.kart} bina ${options.dragging ? 'sürükleyerek' : 'dokunarak'} kuruldu`);
};

/** Kaydı bu ayarlarla açıyor. */
async function reopen(page, save, settings) {
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, savedAs(save, { sound: 0, ...settings })]);
  await page.reload();
  await opened(page);
}
/** Ekranda ve ekran okuyucuda çift noktalı ya da Türkçe kalmış yazılar; şehirlerin ve rakiplerin adı çevrilmiyor. */
const misread = async (page, code) => {
  const names = JSON.parse(readFileSync(join(temp, 'adlar.json'), 'utf8'));
  const all = await page.evaluate(() => [document.title, ...document.body.innerText.split('\n'), ...[...document.querySelectorAll('[aria-label]')].map((el) => el.getAttribute('aria-label'))]);
  const twice = all.filter((line) => /[^.]\.\.([^.]|$)/.test(line)).map((line) => `çift nokta: ${line}`);
  if (code === 'tr') return twice;
  const left = all.filter((line) => (code === 'de' ? /[çğışÇĞİŞ]/ : /[çğıöşüÇĞİÖŞÜ]/).test(names.reduce((rest, name) => rest.replaceAll(name, ''), line)));
  return [...twice, ...left.map((line) => `Türkçe kalmış: ${line}`)];
};
/** Bütün duraklar bir dilde: hiçbir yazı taşmıyor, çeviride Türkçe kalmamış. */
const translated = (code, size, text) => async (scene) => {
  const page = await scene.page(await scene.context(size, { locale: code }));
  const settings = { text, lang: code };
  let stops = 0;
  /** Bütün duraklar geziliyor, kusurlar sonda birlikte. */
  const wrong = [];
  const look = async (tag, shot = true) => {
    await settled(page);
    wrong.push(...(await flaws(page)).map((flaw) => `${tag}: ${flaw}`), ...(await misread(page, code)).map((line) => `${tag}: ${line}`));
    stops += 1;
    if (shot) await scene.shot(page, tag);
  };
  // İlk gün, daha kimse satmazken: üst çubukta payın yerinde bir cümle duruyor.
  for (const [at, big] of [[[320, 568], 0], [[360, 800], text], [size, text]]) {
    await page.setViewportSize({ width: at[0], height: at[1] });
    await page.evaluate((value) => (document.documentElement.dataset.text = value), String(big));
    await look(`ilk-gun-${at[0]}`);
  }
  /** Dolu ve özel arsaların bilgisi. */
  const lots = async (save) => {
    await reopen(page, save, settings);
    await look(save);
    if (await page.locator('.card').count()) await tap(page.locator('.ask .small').last());
    const list = await page.$$eval('[data-lot]', (all) => all.filter((lot) => lot.getAttribute('aria-label').split(', ').length > 3).map((lot) => Number(lot.dataset.lot)));
    for (const i of list.slice(0, 14)) {
      await tapLot(page, i);
      if (await page.locator('.about').count()) await look(`${save}, arsa ${i}`, false);
    }
  };
  for (const save of ['gazete', 'erken', 'gece', 'son-gece', 'iki-bayrak', 'an-sonu', 'bes-kart', 'sessiz', 'galeri', 'hediye']) {
    await reopen(page, save, settings);
    await look(save);
  }
  await reopen(page, 'el', settings);
  await tap(page.locator('.round'));
  await look('menu');
  await tap(page.locator('.sheet .main'));
  for (let n = 0; n < 3; n++) {
    await tap(page.locator('.card').nth(n));
    const lot = page.locator('[data-lot][data-mark]').first();
    if (!(await lot.count())) continue;
    await tapLot(page, Number(await lot.getAttribute('data-lot')));
    await look(`onizleme-${n}`);
    await tap(page.locator('.panel .buttons button').first());
  }
  await lots('bilgi');
  await lots('teklif');
  await reopen(page, 'son-uzman', settings);
  await look('uzman');
  await reopen(page, 'satis', settings);
  await look('satis');
  await tap(page.locator('.sheet .main'));
  await page.waitForSelector('[data-hire]');
  await look('usta');
  await reopen(page, 'dolu', settings);
  await page.waitForSelector('[data-tab]');
  for (const id of await page.$$eval('[data-tab]', (all) => all.map((el) => el.dataset.tab))) {
    await tap(page.locator(`[data-tab="${id}"]`));
    await page.waitForSelector(`[data-tab="${id}"][aria-selected="true"]`);
    await look(`sekme-${id}`);
  }
  // Şehir kartına gelen kural ve rakip şansa bağlı: hepsi sırayla, en dar ekranda ve en
  // büyük yazıyla (yazı ekranın boyuyla da büyüyor, bu yüzden uzun ekran).
  await page.setViewportSize({ width: 320, height: 740 });
  await reopen(page, 'dolu', { text: 2, lang: code });
  await page.waitForSelector('.choice.town');
  const townLines = JSON.parse(readFileSync(join(temp, 'kartlar.json'), 'utf8'))[code];
  wrong.push(...(await page.evaluate(async (lines) => {
    await document.fonts.ready;
    const line = document.querySelector('.choice.town span:has(> b)');
    const strong = line.querySelector('b');
    const rest = line.lastChild;
    return lines.flatMap(([bold, note]) => {
      strong.textContent = bold;
      rest.textContent = ` ${note}`;
      return line.scrollWidth > line.clientWidth ? [`şehir kartı: ${line.scrollWidth - line.clientWidth} piksel taşıyor: "${bold}"`] : [];
    });
  }, townLines)));
  stops += 1;
  await page.setViewportSize({ width: size[0], height: size[1] });
  await reopen(page, 'buyuksehir', settings);
  await look('buyuksehir');
  await reopen(page, 'uc-sehir', settings);
  await page.waitForSelector('[data-city]');
  await tap(page.locator('[data-city]').first());
  await page.waitForSelector('[data-start]');
  await look('hazirlik');
  await page.clock.setFixedTime(Date.now() + 30 * 3_600_000);
  await reopen(page, 'ayrilik', settings);
  await page.waitForSelector('.sheet');
  await look('donus');
  if (wrong.length) throw new Error([...new Set(wrong)].join('\n    '));
  scene.check(stops > 30, `${stops} durakta hiçbir yazı taşmıyor${code === 'tr' ? '' : ', Türkçe kalmamış'}`);
};

/** Mağaza görsellerinde ligin tablosu: uydurma adlar, oyuncu üçüncü. */
const TABLE = [['Mira', 512], ['Kaan 7', 486], ['Ada', 451], ['Lena', 438], ['Bulut', 420], ['Tom K', 397], ['Nova', 371], ['Ege', 346], ['Jonas', 322], ['Defne', 298], ['Max', 274], ['Iris', 240]];
/**
 * Mağaza görsellerinin kareleri (apps/lite2-app/store/captions.mjs), hareketler açık: `magaza-<dil>-<cihaz>-<ad>.png`.
 * Başlığı images.mjs koyuyor.
 */
const store = (lang, device) => async (scene) => {
  const { screen, scale } = DEVICES[device];
  const spots = JSON.parse(readFileSync(join(temp, 'magaza-yerler.json'), 'utf8'));
  const league = await startLeague();
  const own = await serve(LEAGUE_DIST, league);
  scene.base = own.url;
  let page = null;
  const open = async (save) => {
    await page?.context().close();
    page = await scene.page(await scene.context(screen, { motion: true, deviceScaleFactor: scale, locale: lang }), { save, lang });
    await settled(page);
  };
  const take = async (name) => {
    await audit(scene, page, name);
    const left = await misread(page, lang);
    if (left.length) throw new Error(`${name}: ${left.join('; ')}`);
    // İlk dokunuşun ve açılışın hareketi bitsin.
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(SHOTS, `${scene.name}-${name}.png`) });
    scene.shots += 1;
  };

  await open('magaza-sehir');
  await take('sehir');
  await open('magaza-kart');
  await tap(page.locator('.card').nth(spots['magaza-kart'][0]));
  await tapLot(page, spots['magaza-kart'][1]);
  await page.waitForSelector('.panel .about');
  await take('kart');
  await open('magaza-zincir');
  await tapLot(page, spots['magaza-zincir'][0]);
  await page.waitForSelector('.panel .about');
  await take('zincir');
  await open('magaza-rakip');
  await page.waitForSelector('.sheet .stars');
  await take('rakip');
  await open('magaza-holding');
  await page.waitForSelector('[data-tab]');
  await tap(page.locator('[data-tab="atlas"]'));
  await page.waitForSelector('[data-tab="atlas"][aria-selected="true"]');
  await take('holding');
  await open('uc-sehir');
  await page.route(/\/v2\/league\?/, async (route) => {
    const response = await route.fetch();
    const group = TABLE.map(([name, score], n) => ({ rank: n + 1, name, score: score * 1000, me: n === 2, move: n < 5 ? 1 : 0, platform: 'web' }));
    await route.fulfill({ response, json: { ...(await response.json()), name: TABLE[2][0], division: 2, best: group[2].score, group } });
  });
  await openLeague(page, IN_GROUP);
  // Kısa ekranda tablo haftanın şehrinin altında kalıyor.
  await page.locator('[data-group] button').evaluate((all) => all.scrollIntoView({ block: 'nearest' }));
  await take('lig');
  scene.check(scene.shots === 6, `mağazanın altı karesi: ${lang}, ${screen.map((n) => n * scale).join('×')}`);
  await own.stop();
  league.stop();
};
const STORE = Object.fromEntries(['tr', 'en', 'de'].flatMap((lang) => Object.keys(DEVICES).map((device) => [`magaza-${lang}-${device}`, store(lang, device)])));
/** Bütün koşuda mağazanın yalnız bu sahnesi: en dar ekran, en uzun yazı. */
const STORE_SAMPLE = 'magaza-de-android';

const SCENES = {
  ...STORE,
  'oyna-360': playthrough([360, 640], { root: 1 }),
  // Üçüncü tohumda ikinci şehirde parası yetmeyen bir büyütme de var.
  'oyna-390': playthrough([390, 844], { root: 3, dragging: true }),
  'oyna-820': playthrough([820, 1180], { root: 2 }),
  'oyna-de': playthrough([360, 640], { root: 1, locale: 'de-DE' }),
  'dil-tr': translated('tr', [360, 640], 2),
  'dil-en': translated('en', [390, 844], 1),
  'dil-de': translated('de', [360, 640], 2),
  async 'dil-secimi'(scene) {
    const page = await scene.page(await scene.context([360, 640], { locale: 'en-US' }), { save: 'buyut' });
    const read = () => page.evaluate(() => [document.documentElement.lang, document.title, document.querySelector('.round').getAttribute('aria-label'), document.querySelector('.card').getAttribute('aria-label')].join(' | '));
    const cash = () => page.locator('.cash').textContent();
    const before = await read();
    scene.check(before.startsWith('tr | Şehri sen kur') && /₺\./.test(before), `Türkçe oynanmış kayıt İngilizce telefonda da Türkçe (${before.slice(0, 60)}…)`);
    await tap(page.locator('.round'));
    const paid = await cash();
    await tap(page.locator('[data-choice="lang"] [lang="en"]'));
    scene.check(/₺$/.test(paid) && /^₺/.test(await cash()), `English seçince kasa da İngilizce yazılıyor (${paid} → ${await cash()})`);
    await tap(page.locator('[data-choice="lang"] [lang="de"]'));
    const after = await read();
    scene.check(after.startsWith('de | Bau die Stadt') && after !== before && /Schriftgröße/.test(await page.locator('.sheet').textContent()), 'Deutsch seçince sayfa yenilenmeden bütün yazılar değişti');
    await scene.shot(page, 'menu');
    await page.reload();
    await opened(page);
    scene.check((await read()) === after, 'yenileyince de Almanca');
    const guest = await scene.page(await scene.context([360, 640], { locale: 'fr-FR' }));
    scene.check((await guest.evaluate(() => document.documentElement.lang)) === 'en' && /Pick a card/.test(await guest.locator('.dock').textContent()), 'yeni oyuncu telefonunun dilinde; bilmediğimiz dilde İngilizce');
  },

  /** Ötekiler "hareketi azalt" ile koşuyor (yazılımla çizimde dakikalar sürüyor); burada gösteriler oynuyor, sabırsız oyuncu dokunup hızlandırıyor. */
  async hareket(scene) {
    const page = await scene.page(await scene.context([360, 640], { motion: true }));
    const counts = {};
    while (!counts.gazete) {
      const kind = await step(scene, page, { once: async () => undefined });
      counts[kind] = (counts[kind] ?? 0) + 1;
      if (kind === 'sonraki' || kind === 'gece') {
        await page.waitForTimeout(500);
        if (kind === 'sonraki' && counts.sonraki === 1) await scene.shot(page, 'kazanc');
        // Tahtanın dışına: gösteri o arada bittiyse dokunuş arsa seçmiyor.
        await page.touchscreen.tap(345, 130);
      }
    }
    await settled(page);
    await page.waitForSelector('.card');
    scene.check(counts.kart === 3 && counts.sonraki === 3, `gösterilerle ilk gün, gece ve ikinci sabah (${JSON.stringify(counts)})`);
  },

  async yenile(scene) {
    const page = await scene.page(await scene.context([390, 844], { motion: true }), { save: 'an-sonu' });
    await tap(page.locator('.panel .main'));
    await page.waitForSelector('[data-busy]', { state: 'attached' });
    // Ayrılırken yalnız saat yazılıyor: şehrin kaydı aynı.
    const city = async () => JSON.stringify([JSON.parse(await saved(page)).setup, JSON.parse(await saved(page)).moves]);
    const text = await city();
    await page.reload();
    await opened(page);
    scene.check((await city()) === text, 'gösterinin ortasında yenilenince şehrin kaydı aynı');
    scene.check((await page.locator('.card').count()) >= 3 && /Öğle/.test(await page.locator('.when').textContent()), 'ekran hamleden sonraki anda açılıyor');
  },

  async 'iki-sekme'(scene) {
    const context = await scene.context([390, 844], { motion: true });
    const first = await scene.page(context, { save: 'an-sonu' });
    const second = await scene.page(context);
    const cash = (page) => page.locator('.cash').getAttribute('data-value');
    // Birincide uzun gösteri sürerken ikinci sekme bir kart daha oynuyor.
    await tap(first.locator('.panel .main'));
    await second.waitForSelector('.card');
    await second.evaluate(() => document.querySelectorAll('.ask .small')[1].click());
    await second.waitForSelector('.card', { state: 'detached' });
    const want = await cash(second);
    await first.waitForFunction((value) => document.querySelector('.cash').dataset.value === value && !document.querySelector('.card') && !document.querySelector('[data-busy]'), want);
    await first.waitForTimeout(1500);
    scene.check((await cash(first)) === want && !(await first.locator('.card').count()), 'öbür sekmenin hamlesi gösterinin ortasında da ekrana geliyor');
    scene.check((await saved(first)) === (await saved(second)), 'iki sekme aynı kaydı görüyor');
    // Haberi gelmeden dokunursa: hamle geçmiyor ve nedenini okuyor.
    await second.evaluate((key) => localStorage.setItem(key, `${localStorage.getItem(key)} `), KEY);
    await second.locator('.panel .main').waitFor();
    await tap(second.locator('.panel .main'));
    await second.waitForFunction(() => /başka bir sekmede/.test(document.querySelector('.toast.on')?.textContent ?? ''), null, { timeout: 3000 });
    scene.check(true, 'öbür sekme öne geçtiyse dokunan nedenini okuyor');
  },

  /** Düğmeler hep aynı yerde: art arda dokunuş görülmeyen bir kararı vermemeli. */
  async 'cift-dokunus'(scene) {
    const moves = async (page) => JSON.parse(await saved(page)).moves.map(([kind]) => kind);
    const first = await scene.page(await scene.context([360, 640], { motion: true }));
    await tap(first.locator('.card').first());
    await tapLot(first, 7);
    const build = await middle(first.locator('.panel .main'));
    await calm(first);
    await train(first, build, 240, 120, 40);
    await first.waitForTimeout(900);
    scene.check((await moves(first)).join() === 'place', `"Buraya kur"a çift dokunuş zamanı ilerletmiyor (${await moves(first)})`);

    const page = await scene.page(await scene.context([360, 640], { motion: true }), { save: 'aksam-sonu' });
    const before = (await moves(page)).length;
    await calm(page);
    await train(page, await middle(page.locator('.panel .main')), 6000);
    await page.waitForSelector('[data-plan]');
    scene.check((await moves(page)).slice(before).join() === 'next', 'durmadan dokunan gece planını görmeden seçmiyor');
    await tap(page.locator('[data-plan]').first());
    await train(page, [180, 330], 7000);
    await page.waitForSelector('[data-news]');
    scene.check((await moves(page)).slice(before).join() === 'next,sleep', 'geceyi hızlandıran dokunuş gazeteden seçmiyor');

    const last = await scene.page(await scene.context([360, 640], { motion: true }), { save: 'son-gece' });
    const plan = last.locator('[data-plan]').first();
    const at = await middle(plan);
    await tap(plan);
    await train(last, at, 8000);
    await last.waitForSelector('.stars');
    scene.check((await last.locator('.sheet .main').count()) === 1, 'satış sayfası kendiliğinden kapanmıyor');
  },

  async 'ilk-menu'(scene) {
    const page = await scene.page(await scene.context([360, 640]));
    const twice = async (locator) => {
      const at = await middle(locator);
      await calm(page);
      await train(page, at, 240, 120, 40);
      await page.waitForTimeout(300);
    };
    // Dersin kısa yolu da menüdeki de soruyor; çift dokunuş soruyu yanıtlamıyor.
    await twice(page.locator('.lesson button'));
    scene.check((await page.locator('.lots').count()) === 1 && /Emin misin/.test(await page.locator('.lesson').textContent()), 'dersteki "Atla" önce soruyor');
    await audit(scene, page, 'dersin sorusu');
    await scene.shot(page, 'ders-sorusu');
    await tap(page.locator('.round'));
    const skip = page.locator('.sheet button', { hasText: /İlk şehri atla|Emin misin/ });
    await twice(skip);
    scene.check((await page.locator('.lots').count()) === 1 && /Emin misin/.test(await skip.textContent()), 'ilk şehri atlamak önce soruyor');
    await audit(scene, page, 'atlama sorusu');
    await tap(skip);
    await page.waitForSelector('[data-city]');
    // Şehir seçiminin üstünde açılan menüden sekmeyle arkaya geçilmiyor.
    await tap(page.locator('.sheet button', { hasText: 'Menü' }));
    const behind = [];
    for (let n = 0; n < 24; n++) {
      await page.keyboard.press(n < 12 ? 'Shift+Tab' : 'Tab');
      behind.push(await page.evaluate(() => {
        const at = document.activeElement;
        return at !== document.body && ![...document.querySelectorAll('.veil')].at(-1).contains(at) ? at.textContent.slice(0, 30) : '';
      }));
    }
    scene.check(!behind.some(Boolean), `menü açıkken odak arkadaki sayfaya geçmiyor${behind.some(Boolean) ? `: "${behind.find(Boolean)}"` : ''}`);

    const shut = await scene.context([360, 640]);
    await shut.addInitScript(() => (Storage.prototype.setItem = () => { throw new Error('kapalı'); }));
    const closed = await scene.page(shut);
    await tap(closed.locator('.card').first());
    await tapLot(closed, 7);
    await tap(closed.locator('.panel .main'));
    await closed.waitForFunction(() => /kayıt tutmuyor/.test(document.querySelector('.toast.on')?.textContent ?? ''), null, { timeout: 4000 });
    scene.check(/seviye/.test(await closed.locator('[data-lot="7"]').getAttribute('aria-label')), 'kayıt tutulamıyorsa oyun sürüyor ve bunu söylüyor');

    const newer = await scene.context([360, 640]);
    await newer.addInitScript((key) => localStorage.setItem(key, '{"v":99}'), KEY);
    // Açılışın ilk karesi altı saniye takılıyor: uyarı yine okunacak kadar duruyor.
    await newer.addInitScript(() => {
      const real = requestAnimationFrame.bind(window);
      let stuck = false;
      window.requestAnimationFrame = (fn) =>
        real((now) => {
          if (!stuck && document.querySelector('.play, .sheet') && !document.querySelector('.splash')) {
            stuck = true;
            for (const from = performance.now(); performance.now() - from < 6000; );
          }
          fn(now);
        });
      window.told = {};
      const look = () => {
        const text = document.querySelector('.toast.on')?.textContent;
        if (text && stuck) (told[text] ??= [performance.now(), 0])[1] = performance.now();
        real(look);
      };
      real(look);
    });
    const old = await scene.page(newer);
    await old.waitForFunction(() => Object.entries(told).some(([text, [from, to]]) => /yeni sürümü/.test(text) && to - from > 2000), null, { timeout: 15_000 });
    await tap(old.locator('.card').first());
    await tapLot(old, 7);
    await tap(old.locator('.panel .main'));
    scene.check((await saved(old)) === '{"v":99}', 'daha yeni sürümün kaydına dokunulmuyor');
  },

  /** Uzun binanın damı arkasındaki arsanın üstüne düşüyor: büyütme kartıyla dama dokunan binayı istiyor. */
  async dam(scene) {
    const page = await scene.page(await scene.context([390, 844]), { save: 'buyut' });
    await tap(page.locator('.card', { hasText: 'Büyütür' }).first());
    const lot = Number(await page.locator('[data-mark="grow"]').first().getAttribute('data-lot'));
    const [x, y] = await lotPoint(page, lot);
    await page.touchscreen.tap(x, y - 22);
    await page.waitForSelector('.about');
    await scene.shot(page, 'onizleme');
    scene.check((await page.locator('[data-mark="chosen"]').getAttribute('data-lot')) === String(lot) && /seviye/.test(await page.locator('.about h2').textContent()), 'damına dokunulan bina büyütülüyor');
  },

  async 'yeni-aileler'(scene) {
    const open = async (save) => scene.page(await scene.context([360, 640]), { save });
    const toast = (page, text) => page.waitForFunction((want) => document.querySelector('.toast.on')?.textContent.includes(want), text, { timeout: 4000 });
    const lots = (page, pattern) => page.evaluate((source) => [...document.querySelectorAll('[data-lot]')].flatMap((lot) => (new RegExp(source).test(lot.getAttribute('aria-label')) ? [Number(lot.dataset.lot)] : [])), pattern);
    const marked = (page, mark) => page.evaluate((m) => [...document.querySelectorAll(`[data-mark="${m}"]`)].map((lot) => Number(lot.dataset.lot)), mark);
    const label = (page, i) => page.locator(`[data-lot="${i}"]`).getAttribute('aria-label');

    // Elektronikçinin hediyesi: kart iki seviye birden veriyor, önizleme de bunu yazıyor.
    const gift = await open('hediye');
    await audit(scene, gift, 'hediyeli el');
    await scene.shot(gift, 'hediye-el');
    await tap(gift.locator('.card[data-gift]'));
    const [spot] = await marked(gift, 'open');
    await tapLot(gift, spot);
    await gift.waitForSelector('.about');
    await audit(scene, gift, 'hediye önizlemesi');
    await scene.shot(gift, 'hediye-onizleme');
    const said = await gift.locator('.about').textContent();
    await tap(gift.locator('.panel .main'));
    await gift.waitForFunction((i) => /seviye/.test(document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label')), spot);
    scene.check(/2\. seviye/.test(said) && /2\. seviye/.test(await label(gift, spot)), 'hediye kart ikinci seviyeden kuruluyor, önizlemesi de öyle diyor');

    // Oto Bayi: mal gün boyu birikiyor, akşam bitince kasaya geliyor.
    const dealer = await open('galeri');
    const [shop] = await lots(dealer, 'Oto Bayi');
    await tapLot(dealer, shop);
    await dealer.waitForSelector('.about');
    await audit(scene, dealer, 'oto bayi');
    await scene.shot(dealer, 'oto-bayi');
    scene.check(/akşam/i.test(await dealer.locator('.panel').textContent()), 'Oto Bayi akşam satacağını söylüyor');
    await tap(dealer.locator('.panel button', { hasText: 'Kapat' }));
    await tap(dealer.locator('.panel .main'));
    await dealer.waitForSelector('[data-plan]');
    scene.check(JSON.parse(await saved(dealer)).moves.at(-1)[0] === 'next', 'akşam satışından sonra gece planı geliyor');
    await scene.shot(dealer, 'aksam-satisi');

    // Şebekenin yanına konan Evler müşteri göndermiyor; kurmadan önce söylüyor.
    const quiet = await open('sessiz');
    await tap(quiet.locator('.card[data-card="house"]').first());
    const grids = await lots(quiet, 'Şebeke');
    const beside = (await marked(quiet, 'open')).find((i) => grids.some((j) => Math.abs((i % 5) - (j % 5)) + Math.abs(Math.floor(i / 5) - Math.floor(j / 5)) === 1));
    await tapLot(quiet, beside);
    await quiet.waitForSelector('.about');
    await audit(scene, quiet, 'şebeke yanında evler');
    await scene.shot(quiet, 'sebeke-yaninda-evler');
    scene.check(/müşteri göndermez/.test(await quiet.locator('.panel').textContent()), 'Şebekenin yanındaki Evler müşteri göndermeyeceğini önceden söylüyor');

    // Liman yalnız kıyıya: dokununca da sürükleyip bırakınca da nedenini söylüyor.
    const port = await open('liman');
    await scene.shot(port, 'depolu-sehir');
    const card = port.locator('.card[data-card="harbor"]');
    await tap(card);
    const shore = await marked(port, 'open');
    const water = await lots(port, 'Kıyı');
    const inland = (await lots(port, 'boş')).find((i) => !shore.includes(i) && !water.includes(i));
    scene.check(shore.length > 0 && shore.every((i) => water.some((j) => Math.abs((i % 5) - (j % 5)) + Math.abs(Math.floor(i / 5) - Math.floor(j / 5)) === 1)), `Liman'a yalnız suyun komşuları açık (${shore})`);
    await tapLot(port, inland);
    await toast(port, 'kıyıya');
    scene.check((await card.getAttribute('aria-pressed')) === 'true', 'yanlış arsa nedenini söylüyor, kart seçili kalıyor');
    await port.waitForSelector('.toast.on', { state: 'detached' }).catch(() => undefined);
    await tap(card);
    await drag(port, await middle(card), await lotPoint(port, inland).then(([x, y]) => [x, y + 56]));
    await toast(port, 'kıyıya');
    await tapLot(port, shore[0]);
    await port.waitForSelector('.about');
    await tap(port.locator('.panel .main'));
    await port.waitForFunction((i) => /Liman/.test(document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label')), shore[0]);
    scene.check(true, 'Liman kıyıya kuruldu');
    await scene.shot(port, 'liman');

    // Şehirde tek olan bina: yalnız büyüyor.
    const one = await open('tek');
    const unique = one.locator('.card[data-card="airline"], .card[data-card="cityhall"]').first();
    await tap(unique);
    scene.check((await marked(one, 'open')).length === 0 && (await marked(one, 'grow')).length === 1, 'tek olan bina yalnız kurulu olduğu yerde işaretli');
    await tapLot(one, (await lots(one, 'boş$'))[0]);
    await toast(one, 'bir tane');
    await scene.shot(one, 'tek-bina');

    const context = await scene.context([360, 640]);
    await context.addInitScript(([key, text]) => localStorage.setItem(key, text), [KEY, JSON.stringify(JSON.parse(readFileSync(join(ROOT, 'apps/lite2-web/test/eski-kayit.json'), 'utf8')).save)]);
    const old = await scene.page(context);
    scene.check((await old.locator('.card').count()) === 5 && /Tabakhane/.test(await old.locator('.hand').textContent()), 'Tur 123 kaydı aynı elle açılıyor');
  },

  async cesit(scene) {
    const open = async (save, options) => scene.page(await scene.context([360, 640], options), { save });
    const lots = (page, pattern) => page.evaluate((source) => [...document.querySelectorAll('[data-lot]')].flatMap((lot) => (new RegExp(source).test(lot.getAttribute('aria-label')) ? [Number(lot.dataset.lot)] : [])), pattern);
    const label = (page, i) => page.locator(`[data-lot="${i}"]`).getAttribute('aria-label');
    const till = (page) => page.locator('.cash').getAttribute('data-value').then(Number);
    /** "16,8 B ₺" → [16800, yuvarlamanın payı]. */
    const lira = (text) => {
      const [, digits, unit] = text.match(/([\d.,]+)\s*(\S*)\s*₺/);
      const by = { B: 1e3, M: 1e6 }[unit] ?? 1;
      return [Number(digits.replaceAll('.', '').replace(',', '.')) * by, by === 1 ? 1 : by / 10];
    };

    // Üçüncü seviye: iki yolun sayfası kendiliğinden açılıyor, "Sonra" denince binanın bilgisinden seçiliyor.
    const shop = await open('uzman');
    let spot = -1;
    for (const card of await shop.locator('.card:not([data-poor])').all()) {
      await tap(card);
      for (const i of await lots(shop, ', 2\\. seviye')) {
        if ((await shop.locator(`[data-lot="${i}"]`).getAttribute('data-mark')) !== 'grow') continue;
        await tapLot(shop, i);
        await shop.waitForSelector('.about');
        if (/uzmanlık seçersin/.test(await shop.locator('.panel').textContent())) spot = i;
        break;
      }
      if (spot >= 0) break;
      await tap(shop.locator('.panel .buttons button').first());
    }
    scene.check(spot >= 0, 'üçüncü seviyeye çıkaracak kart uzmanlığı önceden söylüyor');
    await audit(scene, shop, 'üçüncü seviye önizlemesi');
    await tap(shop.locator('.panel .main'));
    await shop.waitForSelector('[data-spec]');
    scene.check((await shop.locator('[data-spec]').count()) === 2, 'üçüncü seviyede iki yol soruluyor');
    await audit(scene, shop, 'uzmanlık sayfası');
    await scene.shot(shop, 'uzmanlik');
    await tap(shop.locator('.sheet button', { hasText: 'Sonra' }));
    await shop.waitForSelector('.sheet', { state: 'detached' });
    await tapLot(shop, spot);
    await shop.waitForSelector('[data-special]');
    await audit(scene, shop, 'uzmanlaşabilen bina');
    await scene.shot(shop, 'uzmanlasabilir');
    await tap(shop.locator('[data-special]'));
    await tap(shop.locator('[data-spec]').first());
    await shop.waitForFunction((i) => /uzmanlığı/.test(document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label')), spot);
    await settled(shop);
    await tapLot(shop, spot);
    await shop.waitForSelector('.about');
    await audit(scene, shop, 'uzman bina');
    await scene.shot(shop, 'uzman');
    scene.check(!(await shop.locator('[data-special]').count()), `"Sonra" denince seçim binanın bilgisinde duruyor (${(await label(shop, spot)).match(/uzmanlığı ([^,]*)/)[1]})`);

    // Son gece bekleyen seçim bir kez daha soruluyor; geçilirse gece planı geliyor, sayfa yenilenince yine soruluyor.
    const end = await open('son-uzman');
    await end.waitForSelector('[data-spec]');
    scene.check(/Son gece/.test(await end.locator('.sheet').textContent()) && /Normal günde .*, bugün .* \/ saat/.test(await end.locator('.sheet').textContent()), 'son gece uzmanlık bir kez daha soruluyor; normal günle bugün ayrı yazıyor');
    await audit(scene, end, 'son gecenin uzmanlığı');
    await scene.shot(end, 'son-uzmanlik');
    await tap(end.locator('.sheet .buttons button'));
    await end.waitForSelector('[data-plan]');
    scene.check(/işi yok/.test(await end.locator('[data-plan="guard"]').textContent()), 'koruyacak bayrağı olmayan bekçi bunu söylüyor');
    await audit(scene, end, 'işi olmayan plan');
    await scene.shot(end, 'issiz-plan');
    await end.reload();
    await end.waitForSelector('[data-spec]');
    await settled(end);
    await tap(end.locator('[data-spec]').first());
    await end.waitForSelector('[data-plan]');
    await settled(end);
    await tap(end.locator('[data-plan]').first());
    await end.waitForSelector('.stars', { timeout: 60_000 });
    scene.check(true, 'seçince gece planı, sonra satış');

    // Ela'nın teklifi: düğmenin yanında yazan para kasaya giriyor.
    const deal = await open('teklif');
    const [wanted] = await lots(deal, 'teklif ediyor');
    const [price, near] = lira((await label(deal, wanted)).match(/rakip (.*?) teklif/)[1]);
    await scene.shot(deal, 'tabela');
    await tapLot(deal, wanted);
    await deal.waitForSelector('[data-deal]');
    await audit(scene, deal, 'teklif');
    await scene.shot(deal, 'teklif');
    const before = await till(deal);
    await tap(deal.locator('[data-deal]'));
    await deal.waitForFunction((i) => /rakibin binası/.test(document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label')), wanted);
    await settled(deal);
    const got = (await till(deal)) - before;
    scene.check(Math.abs(got - price) <= near && !(await lots(deal, 'teklif ediyor')).length, `teklif kabul edilince yazan para kasada (${Math.round(got)} ₺), tabela kalkıyor`);
    await scene.shot(deal, 'satildi');

    // İki bayraklı gece: ikisine de kuruyor.
    const two = await open('iki-bayrak', { motion: true });
    const flags = await lots(two, 'bu gece buraya kuracak');
    await scene.shot(two, 'iki-bayrak');
    await tap(two.locator('[data-plan]:not([data-plan="guard"]):not([data-plan="crunch"])').first());
    await two.waitForSelector('[data-news]', { timeout: 60_000 });
    const built = await lots(two, 'rakibin binası');
    scene.check(flags.length === 2 && flags.every((i) => built.includes(i)), `iki bayrağa da kuruluyor (${flags})`);
    scene.check(/iki arsaya da/.test(await two.locator('.sheet').textContent()), 'sabahki gazete ikisini de söylüyor');
    await audit(scene, two, 'iki binalık gecenin sabahı');

    // Erken baskı: haber gazeteden hemen sonra gerçek.
    const early = await open('erken');
    scene.check(/hemen gerçek olur/.test(await early.locator('.sheet').textContent()), 'erken baskının gazetesi kuralı söylüyor');
    await tap(early.locator('[data-news]').first());
    await early.waitForSelector('.sheet', { state: 'detached' });
    await settled(early);
    await audit(scene, early, 'erken haber');
    await scene.shot(early, 'erken-haber');
    scene.check((await early.locator('.chips p').count()) > 0, 'haber sabahtan panelin üstünde');

    const context = await scene.context([360, 640]);
    const { save, game } = JSON.parse(readFileSync(join(ROOT, 'apps/lite2-web/test/eski-kayit-124.json'), 'utf8'));
    await context.addInitScript(([key, text]) => localStorage.setItem(key, text), [KEY, JSON.stringify(save)]);
    const old = await scene.page(context);
    scene.check(Math.abs((await till(old)) - game.cash) < 1 && (await old.locator('.card').count()) === game.hand.length && (await lots(old, 'bu gece buraya kuracak')).join() === String(game.next), 'Tur 124 kaydı aynı kasa, el ve bayrakla açılıyor');
  },

  /** Satıştan yeni şehre: usta, yatırım, hazırlık. Her adım yenilemede duruyor. */
  async holding(scene) {
    const page = await scene.page(await scene.context([360, 640]), { save: 'satis' });
    const held = async () => JSON.parse(await saved(page)).holding;
    const again = async () => {
      await page.reload();
      await opened(page);
    };
    scene.check(/sermaye/.test(await page.locator('.sheet').textContent()), 'satış sayfası sermayeyi söylüyor');
    await audit(scene, page, 'satış');
    await scene.shot(page, 'satis');
    await tap(page.locator('.sheet .main'));
    await page.waitForSelector('[data-hire]');
    await audit(scene, page, 'usta seçimi');
    await scene.shot(page, 'usta');
    const three = () => page.$$eval('[data-hire]', (list) => list.map((el) => el.dataset.hire).join());
    const offered = await three();
    await again();
    scene.check(offered.split(',').length === 3 && (await three()) === offered, `sayfa kapanınca da aynı üç usta bekliyor (${offered})`);
    await tap(page.locator('[data-hire]').first());
    await page.waitForSelector('[data-city]');
    await audit(scene, page, 'sıradaki şehir');
    await scene.shot(page, 'siradaki');
    const { capital } = await held();
    await tap(page.locator('.hint'));
    await page.waitForSelector('[data-opening]');
    const focus = () => page.evaluate(() => document.activeElement.dataset.tab ?? document.activeElement.dataset.opening ?? document.activeElement.className);
    const onTab = await focus();
    await audit(scene, page, 'yatırım');
    await scene.shot(page, 'yatirim');
    await tap(page.locator('[data-opening="leather"] button'));
    await page.waitForSelector('[data-opening="leather"][data-state="open"]');
    const after = await held();
    scene.check(onTab === 'invest' && (await focus()) === 'leather', `basılan düğme kalkınca odak yerinde kalıyor (${onTab}, ${await focus()})`);
    scene.check(after.opened.join() === 'leather' && after.capital < capital && after.capital >= 0, `aile açıldı (sermaye ${capital} → ${after.capital})`);
    for (const id of ['atlas', 'masters']) {
      await tap(page.locator(`[data-tab="${id}"]`));
      await page.waitForSelector(`[data-tab="${id}"][aria-selected="true"]`);
      await audit(scene, page, `sekme ${id}`);
      await scene.shot(page, id);
    }
    await again();
    await page.waitForSelector('[data-city]');
    scene.check((await held()).opened.join() === 'leather' && /Deri/.test(await page.locator('#tab').textContent()), 'açılan aile adaylardan birinde, yenilemede de');
    await tap(page.locator('[data-city]').first());
    await page.waitForSelector('[data-start]');
    await audit(scene, page, 'hazırlık');
    await scene.shot(page, 'hazirlik');
    scene.check((await page.locator('[data-master][aria-pressed="true"]').count()) === 1, 'usta hazır seçili');
    await tap(page.locator('[data-start]'));
    await page.waitForSelector('[data-start]', { state: 'detached' });
    await again();
    if (await page.locator('[data-news]').count()) await tap(page.locator('[data-news]').first());
    await page.waitForSelector('.card');
    await tap(page.locator('.round'));
    scene.check(/Ustaların/.test(await page.locator('.sheet').textContent()), 'yeni şehir ustayla başladı, yenilemede de');
    // Şehrin ortasında holding: harita, sonra aynı şehre dönüş.
    await tap(page.locator('[data-holding]'));
    await page.waitForSelector('.atlas');
    await audit(scene, page, 'şehirden holdinge');
    scene.check(!(await page.locator('[data-tab="next"]').count()), 'şehir sürerken sıradaki şehir seçilmiyor');
    await tap(page.locator('.sheet .foot button'));
    await page.waitForSelector('.sheet', { state: 'detached' });
    scene.check((await page.locator('.play').count()) === 1, 'şehre dönülüyor');

    // Dolu holding: otuz dokuz şehir, bütün büyüklükler; en büyük yazıda ve tablette.
    for (const [size, text] of [[[360, 640], 0], [[360, 640], 2], [[820, 1180], 0]]) {
      const context = await scene.context(size);
      const full = await scene.page(context, { save: 'dolu' });
      if (text) {
        await tap(full.locator('.sheet .foot button'));
        await tap(full.locator('.pickone button', { hasText: 'En büyük' }));
        await tap(full.locator('.veil .main').last());
      }
      for (const id of ['next', 'atlas', 'invest', 'masters']) {
        await tap(full.locator(`[data-tab="${id}"]`));
        await full.waitForSelector(`[data-tab="${id}"][aria-selected="true"]`);
        await audit(scene, full, `dolu ${id} ${size[0]} ${text}`);
        await scene.shot(full, `dolu-${id}-${size[0]}-${text}`);
      }
      await tap(full.locator('[data-tab="next"]'));
      await tap(full.locator('[data-city]').last());
      await full.waitForSelector('[data-start]');
      await audit(scene, full, `dolu hazırlık ${size[0]} ${text}`);
      await scene.shot(full, `dolu-hazirlik-${size[0]}-${text}`);
    }
    scene.check(true, 'dolu holdingin sayfaları en büyük yazıda ve tablette de taşmıyor');
  },

  /** Saatler sonra dönüş: birikmiş kâr payı, bir olay, tek dokunuş. */
  async donus(scene) {
    const context = await scene.context([390, 844]);
    const hour = 3_600_000;
    const { holding } = JSON.parse(readFileSync(join(temp, 'ayrilik.json'), 'utf8'));
    let now = holding.at + 5 * hour;
    await context.clock.setFixedTime(now);
    const page = await scene.page(context, { save: 'ayrilik' });
    const held = async () => JSON.parse(await saved(page)).holding;
    const amount = async () => Number((await page.locator('.earned .capital').textContent()).replaceAll('.', ''));
    await page.waitForSelector('[data-event]');
    await audit(scene, page, 'dönüş');
    await scene.shot(page, 'donus');
    const five = await amount();
    const gain = Number((await page.locator('[data-event="0"] em').textContent()).replace(/\D/g, ''));
    await tap(page.locator('[data-event="0"]'));
    await page.waitForSelector('.card');
    scene.check((await held()).capital === holding.capital + five + gain, `beş saatin ${five} sermayesi ve olayın ${gain} sermayesi tek dokunuşla kasada, şehir kaldığı yerden sürüyor`);
    await page.reload();
    await opened(page);
    scene.check(!(await page.locator('[data-event]').count()), 'olay bir kez geliyor');
    // Sayfa hiç kapanmadan otuz saat: sayaç yirmi dört saatte doluyor.
    const before = await held();
    now += 30 * hour;
    await context.clock.setFixedTime(now);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await page.waitForSelector('[data-event]');
    const full = await amount();
    scene.check(full === (five / 5) * 24, `otuz saatte yirmi dört saatlik kâr payı (${full})`);
    await tap(page.locator('[data-event="1"]'));
    await page.waitForSelector('.card');
    const helped = await held();
    scene.check(helped.capital === before.capital + full && !!helped.help, 'yardım seçilince de kâr payı kasada');
    // Saat geri alınırsa kazanç da kayıp da yok.
    await context.clock.setFixedTime(now - 100 * hour);
    await page.reload();
    await opened(page);
    scene.check((await held()).capital === helped.capital && !(await page.locator('[data-event]').count()), 'geri alınan saat bir şey vermiyor');
    await tap(page.locator('.round'));
    await tap(page.locator('[data-holding]'));
    await page.waitForSelector('.fund');
    await context.clock.setFixedTime(now - 98 * hour);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await page.waitForSelector('[data-collect][aria-disabled=false]');
    await audit(scene, page, 'toplama');
    await scene.shot(page, 'topla');
    await tap(page.locator('[data-collect]'));
    await page.waitForSelector('[data-collect][aria-disabled=true]');
    scene.check((await held()).capital === helped.capital + (five / 5) * 2, 'sonraki iki saat normal birikiyor ve toplanıyor');
  },

  /** 6×6 büyükşehir: bir gün dokunarak, sonra en dolu gecesinin çizim yükü. */
  async buyuksehir(scene) {
    const page = await scene.page(await scene.context([360, 640]), { save: 'buyuksehir' });
    scene.check((await page.locator('[data-lot]').count()) === 36, 'otuz altı arsa');
    // Bir sütunun iki ucu: aradaki tepeler sırayı eğmiyor.
    const [a, b, c] = [await lotPoint(page, 14), await lotPoint(page, 15), await lotPoint(page, 32)];
    const row = (c[1] - (await lotPoint(page, 2))[1]) / 5;
    scene.check(b[0] - a[0] >= 44 && row >= 30, `arsalar parmak boyunda (${Math.round(b[0] - a[0])}×${Math.round(row)} px)`);
    const once = async (tag) => {
      await audit(scene, page, `büyükşehir ${tag}`);
      if (scene.seen?.has(tag)) return;
      (scene.seen ??= new Set()).add(tag);
      await scene.shot(page, tag);
    };
    const counts = {};
    while (!counts.plan) {
      const kind = await step(scene, page, { once });
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
    scene.check(counts.kart >= 2, `büyükşehirde bir gün dokunarak (${JSON.stringify(counts)})`);
    for (const size of [[390, 844], [820, 1180], [740, 360]]) {
      const night = await scene.page(await scene.context(size, { motion: size[0] === 390 }), { save: 'buyuksehir-gece' });
      await audit(scene, night, `büyükşehrin son gecesi ${size}`);
      await scene.shot(night, `gece-${size[0]}`);
      if (size[0] !== 390) continue;
      await night.waitForTimeout(600);
      const { calls, triangles } = await stats(night);
      scene.check(calls <= 200 && triangles <= 250_000, `büyükşehrin en dolu gecesinde ${calls} çizim çağrısı, ${triangles} üçgen`);
    }
  },

  async titresim(scene) {
    const context = await scene.context([360, 640]);
    await context.addInitScript(() => {
      window.titredi = [];
      navigator.vibrate = (pattern) => window.titredi.push(pattern);
    });
    const page = await scene.page(context);
    const place = async (n, i) => {
      await tap(page.locator('.card').nth(n));
      await tapLot(page, i);
      await tap(page.locator('.panel .main'));
      await page.waitForFunction((lot) => /seviye/.test(document.querySelector(`[data-lot="${lot}"]`).getAttribute('aria-label')), i);
      await settled(page);
    };
    await place(0, 7);
    const count = await page.evaluate(() => window.titredi.length);
    scene.check(count > 0, `bina kurulunca telefon titriyor (${count})`);
    await tap(page.locator('.panel .main'));
    await page.waitForSelector('.card');
    await settled(page);
    await tap(page.locator('.round'));
    const choice = page.locator('.pickone', { hasText: 'Titreşim' });
    await audit(scene, page, 'titreşimli menü');
    await tap(choice.locator('button', { hasText: 'Kapalı' }));
    await tap(page.locator('.sheet .main'));
    await page.evaluate(() => (window.titredi.length = 0));
    await place(0, 12);
    scene.check((await page.evaluate(() => window.titredi.length)) === 0, 'menüden kapatılınca titremiyor');
    // Fareyle oynanan masaüstünde ayarı da görünmüyor.
    const desk = await scene.page(await scene.context([1024, 768], { hasTouch: false, isMobile: false }));
    await desk.locator('.round').click();
    await desk.waitForSelector('.pickone');
    scene.check(!(await desk.locator('.pickone', { hasText: 'Titreşim' }).count()), 'titremeyen cihazda ayarı yok');
  },

  async bilgi(scene) {
    const page = await scene.page(await scene.context([390, 844]), { save: 'bilgi' });
    const find = async (pattern) => {
      const i = await page.evaluate((source) => [...document.querySelectorAll('[data-lot]')].findIndex((lot) => new RegExp(source).test(lot.getAttribute('aria-label'))), pattern);
      if (i < 0) throw new Error(`tahtada yok: ${pattern}`);
      return i;
    };
    for (const [pattern, title, tag] of [['Butik', 'Butik', 'bina'], ['rakibin binası', 'Rakibin binası', 'rakip'], ['boş, Kıyı', 'Kıyı', 'kiyi'], ['boş$', 'Boş arsa', 'bos']]) {
      await tapLot(page, await find(pattern));
      await page.waitForFunction((text) => document.querySelector('.about h2')?.textContent.includes(text), title);
      await audit(scene, page, tag);
      await scene.shot(page, tag);
    }
    // Bir parmak dururken kalkan ikinci parmak dokunuş sayılmıyor.
    await tap(page.locator('.buttons button', { hasText: 'Kapat' }));
    const cdp = await page.context().newCDPSession(page);
    const [[x0, y0], [x1, y1]] = [await lotPoint(page, 12), await lotPoint(page, await find('Butik'))];
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [{ x: x0, y: y0, id: 0 }]);
    await touch('touchStart', [{ x: x0, y: y0, id: 0 }, { x: x1, y: y1, id: 1 }]);
    await touch('touchEnd', [{ x: x1, y: y1, id: 1 }]);
    await page.waitForTimeout(200);
    scene.check(!(await page.locator('.about').count()), 'ikinci parmak bir şey seçmiyor');
    await touch('touchCancel', []);
    await cdp.detach();
    const [from, to] = [await find('Evler'), await find('boş$')];
    await tapLot(page, from);
    await tap(page.locator('.buttons button', { hasText: 'Taşı' }));
    await audit(scene, page, 'taşıma');
    // İlk dokunuş farkı gösteriyor, bina yerinde; düğme taşıyor.
    await tapLot(page, to);
    await page.waitForSelector('.about [data-delta]');
    await audit(scene, page, 'taşıma önizlemesi');
    await scene.shot(page, 'tasima');
    scene.check(/Evler/.test(await page.locator(`[data-lot="${from}"]`).getAttribute('aria-label')), 'taşımadan önce gelirin farkı görünüyor');
    await tap(page.locator('.buttons .main', { hasText: 'Buraya taşı' }));
    await page.waitForFunction((i) => /Evler/.test(document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label')), to);
    scene.check(/boş/.test(await page.locator(`[data-lot="${from}"]`).getAttribute('aria-label')), 'bilgi panelleri açılıyor, bina taşınıyor');
  },

  async 'bes-kart'(scene) {
    const page = await scene.page(await scene.context([360, 640]), { save: 'bes-kart' });
    scene.check((await page.locator('.card').count()) === 5, 'pazar araştırması beş kart getiriyor');
    await audit(scene, page, 'beş kart');
    await scene.shot(page, 'el');
    // Yana çekince el kayıyor ve kart kalkmıyor; yukarı çekince kart geliyor.
    const cdp = await page.context().newCDPSession(page);
    const box = await page.locator('.hand').boundingBox();
    const third = await page.locator('.card').nth(3).boundingBox();
    scene.check(third.x + 14 < box.x + box.width, 'dördüncü kartın ucu görünüyor: elin kaydığı belli');
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: box.y + 50 }] });
    await touch('touchStart', 320);
    for (let x = 300; x >= 60; x -= 20) {
      await touch('touchMove', x);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd');
    await page.waitForFunction(() => document.querySelector('.hand').scrollLeft > 60);
    scene.check(!(await page.locator('.drag').count()) && !(await page.locator('.card[aria-pressed="true"]').count()), 'eli yana çekmek kaydırıyor, kart seçmiyor');
    await page.waitForTimeout(400);
    const last = await page.locator('.card').last().boundingBox();
    await tap(page.locator('.card').last());
    const lot = Number(await page.locator('[data-lot][data-mark]').first().getAttribute('data-lot'));
    await tap(page.locator('.card').last());
    const [x, y] = await lotPoint(page, lot);
    scene.check(/₺/.test(await drag(page, [last.x + last.width / 2, last.y + 40], [x, y + 58])), 'son kart da sürüklenebiliyor');
  },

  async menu(scene) {
    const page = await scene.page(await scene.context([360, 640]), { save: 'el' });
    await page.locator('.round').tap();
    await audit(scene, page, 'menü');
    await scene.shot(page, 'menu');
    await tap(page.locator('.pickone button', { hasText: 'En büyük' }));
    await audit(scene, page, 'menü, en büyük yazı');
    await tap(page.locator('.sheet .main'));
    await audit(scene, page, 'el, en büyük yazı');
    await scene.shot(page, 'en-buyuk-yazi');
    await page.reload();
    await opened(page);
    scene.check((await page.evaluate(() => document.documentElement.dataset.text)) === '2', 'yazı boyu saklanıyor, en büyüğünde de hiçbir şey taşmıyor');
    for (const save of ['gazete', 'gece', 'satis']) {
      const other = await scene.page(await scene.context([360, 640]), { save });
      await other.evaluate((key) => localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), settings: { sound: 0, text: 2, calm: true } })), KEY);
      await other.reload();
      await opened(other);
      await other.waitForSelector('.sheet');
      await audit(scene, other, `${save}, en büyük yazı`);
      await scene.shot(other, `buyuk-${save}`);
    }
    scene.check(true, 'gazete, gece ve satış da en büyük yazıda taşmıyor');
  },

  async erisim(scene) {
    const page = await scene.page(await scene.context([360, 640]), { save: 'dolu' });
    await page.waitForSelector('[role="tablist"]');
    const at = () => page.evaluate(() => [document.activeElement.dataset.tab, document.querySelector('[data-tab][aria-selected="true"]').dataset.tab, [...document.querySelectorAll('[data-tab]')].filter((el) => el.tabIndex === 0).length].join());
    await page.locator('[data-tab][aria-selected="true"]').focus();
    const seen = [await at()];
    for (const key of ['ArrowRight', 'End', 'ArrowRight', 'ArrowLeft', 'Home']) {
      await page.keyboard.press(key);
      seen.push(await at());
    }
    scene.check(seen.join(' ') === 'next,next,1 atlas,atlas,1 masters,masters,1 next,next,1 masters,masters,1 next,next,1', `sekmelerde oklar, Home ve End odağı ve seçimi taşıyor, tek Tab durağı (${seen.join(' ')})`);

    await reopen(page, 'el', {});
    const good = () => page.evaluate(() => [document.documentElement.dataset.palette, getComputedStyle(document.querySelector('.cash')).color].join(' '));
    const before = await good();
    await tap(page.locator('.round'));
    const nameless = await page.$$eval('.pickone', (all) => all.filter((set) => !set.querySelector('legend')?.textContent.trim() || set.querySelectorAll('[aria-pressed="true"]').length !== 1).length);
    scene.check(!nameless && (await page.locator('.pickone').count()) >= 6, 'menüdeki her seçenek kümesinin adı ve tek seçilisi var');
    await tap(page.locator('[data-choice="palette"] button').last());
    await tap(page.locator('.sheet .main'));
    const after = await good();
    scene.check(before.startsWith('0 ') && after.startsWith('1 ') && before !== after, `palet renkleri değiştiriyor (${before} → ${after})`);
    for (let n = 0; n < 3; n++) {
      await tap(page.locator('.card').nth(n));
      await tapLot(page, Number(await page.locator('[data-lot][data-mark]').first().getAttribute('data-lot')));
      await scene.shot(page, `palet-${n}`);
      await tap(page.locator('.panel .buttons button').first());
    }
    await page.reload();
    await opened(page);
    scene.check((await good()) === after, 'yenileyince de');
    await reopen(page, 'satis', { palette: true });
    await scene.shot(page, 'palet-satis');
  },

  async yatik(scene) {
    const page = await scene.page(await scene.context([740, 360]), { save: 'el' });
    await audit(scene, page, 'yatık, el');
    await scene.shot(page, 'el');
    await tap(page.locator('.card').first());
    const lot = Number(await page.locator('[data-lot][data-mark="open"]').first().getAttribute('data-lot'));
    await tapLot(page, lot);
    await page.waitForSelector('.about');
    await audit(scene, page, 'yatık, önizleme');
    await scene.shot(page, 'onizleme');
    const [x] = await lotPoint(page, 24);
    const dock = await page.locator('.panel').boundingBox();
    scene.check(x < dock.x, 'yatık telefonda şehir panelin solunda, dokununca önizleme açılıyor');
  },

  async klavye(scene) {
    const page = await scene.page(await scene.context([390, 844], { hasTouch: false, isMobile: false }));
    await page.locator('.card').first().focus();
    await page.keyboard.press('Enter');
    const marks = await page.$$eval('[data-lot][data-mark="open"]', (lots) => lots.map((lot) => Number(lot.dataset.lot)));
    // Tahtaya tek sekme durağıyla giriliyor, arsalar oklarla geziliyor.
    scene.check((await page.locator('[data-lot][tabindex="0"]').count()) === 1, 'tahta tek sekme durağı');
    await page.locator('[data-lot][tabindex="0"]').focus();
    const goal = marks.find((i) => i >= 5);
    for (let n = 0; n < Math.floor(goal / 5); n++) await page.keyboard.press('ArrowDown');
    for (let n = 0; n < goal % 5; n++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.locator('.panel .main').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction((i) => /seviye/.test(document.querySelector(`[data-lot="${i}"]`).getAttribute('aria-label')), goal);
    scene.check(true, 'fare ve parmak olmadan bir kart kuruluyor');
  },

  async bosta(scene) {
    const context = await scene.context([390, 844], { motion: true });
    const night = await scene.page(context, { save: 'son-gece' });
    await night.waitForTimeout(600);
    const { calls, triangles } = await stats(night);
    scene.check(calls <= 200 && triangles <= 250_000, `şehrin en dolu gecesinde ${calls} çizim çağrısı, ${triangles} üçgen`);
    await night.close();
    // Gündüz: gecenin plan sayfası şehri örtüyor, dokunuş perdeye gidiyordu. `tap` örtülü tuvalde kalıyor.
    const page = await scene.page(context, { save: 'el' });
    scene.check(await still(page), 'açılıştan sonra dokunulmayınca çizim duruyor (pil)');
    const { frames } = await stats(page);
    await page.locator('canvas').tap({ position: { x: 5, y: 420 } });
    // İki kareden çok: tek kare yalnız dokunuşun kendisi olabilir, şehrin yürümesi değil.
    await page.waitForFunction((n) => document.querySelector('canvas').stats().frames > n + 2, frames);
    scene.check(true, 'dokunuştan sonra şehir hareket ediyor');
    scene.check(await still(page), 'dokunuşun ardından çizim yine duruyor');
  },

  async cevrimdisi(scene) {
    const own = await serve();
    scene.base = own.url;
    const page = await scene.page(await scene.context([390, 844], { serviceWorkers: 'allow' }), { quiet: true });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await until(page, async ([name, home]) => !!(await caches.match(home, { cacheName: name })), [CACHE, own.url]);
    // Bir dosya doğrudan açılınca, sunucu hata verince ve yarım yüklenen sürümde de elde çalışan oyun kalıyor.
    const html = readFileSync(join(DIST, 'index.html'), 'utf8');
    await page.goto(`${own.url}icon.png`);
    own.tricks.set('index.html', 503);
    await page.goto(own.url);
    await opened(page);
    scene.check(true, 'sunucu hata verince önbellekteki oyun açılıyor');
    own.tricks.set('index.html', html.replace(/assets\/index-[^"]+\.js/, 'assets/index-yok.js'));
    await page.goto(own.url);
    await opened(page);
    scene.check(true, 'dosyası eksik yeni sürüm eskisinin yerine geçmiyor');
    own.tricks.set('index.html', html.replace('</head>', '<meta name="surum" content="yeni"></head>'));
    await page.goto(own.url);
    await opened(page);
    scene.check((await page.locator('meta[name="surum"]').count()) === 1, 'tam gelen yeni sürüm hemen açılıyor');
    await own.stop();
    await page.goto(`${own.url}?tekrar`);
    await opened(page);
    await tap(page.locator('.card').first());
    const fonts = await page.evaluate(async () => (await document.fonts.ready, [...document.fonts].filter((font) => font.status === 'loaded').length));
    scene.check((await page.locator('[data-lot][data-mark]').count()) > 0 && fonts >= 2, 'bir kez açılan oyun ağ yokken de açılıyor ve oynanıyor');
  },

  async lig(scene) {
    const league = await startLeague();
    const own = await serve(LEAGUE_DIST, league);
    scene.base = own.url;
    const page = await scene.page(await scene.context([390, 844]), { save: 'uc-sehir' });
    const save = async (one = page) => JSON.parse(await saved(one));
    await openLeague(page, '[data-form="name"]');
    scene.check(!(await page.locator('[data-run]').count()), 'ad vermeden haftanın şehri oynanmıyor');
    await audit(scene, page, 'ad');
    await scene.shot(page, 'ad');
    await fill(page, 'name', 'Ay');
    await page.waitForSelector('.wrong');
    scene.check(/3 ile 16/.test(await page.locator('.wrong').textContent()), 'kısa ad: kuralı söylüyor');
    await fill(page, 'name', 'Ayşe');
    await page.waitForSelector('[data-run="play"]');
    await page.waitForSelector('[data-form="create"]');
    await audit(scene, page, 'hazır');
    await scene.shot(page, 'hazir');
    await tap(page.locator('.fold summary').first());
    await audit(scene, page, 'şehrin içi');
    await scene.shot(page, 'sehrin-ici');
    const { capital } = (await save()).holding;
    await tap(page.locator('[data-run="play"]'));
    await page.waitForSelector('.play', { state: 'attached' });
    // Haftanın şehri gazeteyle açılıyor.
    await tap(page.locator('[data-news]').first());
    await page.waitForSelector('.sheet', { state: 'detached' });
    await tap(page.locator('.round'));
    await page.waitForSelector('.sheet [data-league]');
    scene.check(/Haftanın şehri/.test(await page.locator('.sheet').textContent()) && !/baştan başla/.test(await page.locator('.sheet').textContent()), 'haktaki menü: baştan başlamak yok, lige dönülüyor');
    await audit(scene, page, 'haktaki menü');
    own.tricks.set('lig', 'yavas');
    await tap(page.locator('.sheet [data-league]'));
    await page.waitForSelector('[data-run="resume"]');
    // Yeni tablo gelene kadar sayfada oyuncunun tek satırı yıldızlarda.
    scene.check(/daha satmadı/.test(await page.locator(IN_GROUP).textContent()), 'başlayınca gruba giriyor, satışı gelene kadar sıfır yazmıyor');
    own.tricks.delete('lig');
    await audit(scene, page, 'sürüyor');
    await scene.shot(page, 'suruyor');
    await tap(page.locator('[data-run="resume"]'));
    await page.waitForSelector('.sheet', { state: 'detached' });
    const taps = await passThrough(page);
    await page.waitForSelector('.verdict');
    await page.waitForFunction(([key, want]) => JSON.parse(localStorage.getItem(key)).holding.capital === want, [KEY, capital + 2000]);
    scene.check(/Haftanın en iyi satışın/.test(await page.locator('.verdict').textContent()), `haftanın şehri ${taps} dokunuşta bitti, sonucu sunucudan geldi, holdinge 2.000 sermaye geçti`);
    await audit(scene, page, 'haftanın satışı');
    await scene.shot(page, 'satis');
    await tap(page.locator('.sheet .main'));
    await page.waitForSelector(IN_GROUP);
    scene.check(!(await page.locator('[data-run]').count()) && /Bugünkü hakkını kullandın/.test(await page.locator('#tab').textContent()), 'bugünkü hak bitti, oyuncu grubunda');
    await page.reload();
    await opened(page);
    await openLeague(page, IN_GROUP);
    scene.check(!(await page.locator('[data-run]').count()), 'yenilemeden sonra da');

    // Sekme açıkken pazartesi oldu: sayfa yenilenmeden yeni haftanın şehri geliyor.
    const town = () => page.locator('.town[data-week]').textContent();
    const [old, monday] = [await town(), '2027-W02'];
    const reply = /\/v2\/league\?/;
    await page.route(reply, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), week: monday } });
    });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForSelector(`[data-week="${monday}"]`);
    const live = await town();
    await page.reload();
    await opened(page);
    await openLeague(page, `[data-week="${monday}"]`);
    scene.check(live !== old && live === (await town()), 'sekme açıkken hafta dönünce kartta yeni haftanın şehri var');
    await page.unroute(reply);
    await page.reload();
    await opened(page);
    await openLeague(page, IN_GROUP);

    await page.waitForSelector('[data-form="create"]');
    await fill(page, 'create', 'Mahalle');
    await page.waitForSelector('[data-club]');
    const club = await page.locator('[data-club]').getAttribute('data-club');
    await audit(scene, page, 'bitti, özel lig');
    await scene.shot(page, 'bitti');
    const friend = await scene.page(await scene.context([820, 1180]), { save: 'uc-sehir', root: 2 });
    await openLeague(friend, '[data-form="name"]');
    await fill(friend, 'name', 'Bora');
    await friend.waitForSelector('[data-form="enter"]');
    await fill(friend, 'enter', club.toLowerCase());
    await friend.waitForSelector('[data-club]');
    scene.check((await friend.locator('[data-club] .ranks li').count()) === 2, 'arkadaş kodla özel lige katıldı');
    await audit(scene, friend, 'arkadaşın ligi');
    await scene.shot(friend, 'arkadas');

    // Oyun başka cihaza: kod alınıyor, hiç oynanmamış telefonda menüden giriliyor.
    await tap(page.locator('.fold summary').last());
    await tap(page.locator('[data-do="code"]'));
    await page.waitForSelector('output.code >> nth=-1');
    const code = await page.waitForFunction(() => [...document.querySelectorAll('.fold output.code')].at(-1)?.textContent);
    await audit(scene, page, 'hesap');
    await scene.shot(page, 'hesap');
    const phone = await scene.page(await scene.context([360, 640]), { root: 3 });
    await tap(phone.locator('.round'));
    await phone.waitForSelector('[data-bring]');
    await audit(scene, phone, 'ilk şehrin menüsü');
    await tap(phone.locator('[data-bring]'));
    await phone.waitForSelector('[data-form="claim"]');
    await audit(scene, phone, 'getir');
    await scene.shot(phone, 'getir');
    await fill(phone, 'claim', await code.jsonValue());
    await phone.waitForSelector('[data-tab="league"]');
    const [here, there] = [(await save()).holding, (await save(phone)).holding];
    scene.check(there.cities.length === 3 && there.capital === here.capital && there.masters.join() === here.masters.join(), `taşıma koduyla aynı holding ikinci cihazda (${there.cities.length} şehir, ${there.capital} sermaye)`);
    await openLeague(phone, IN_GROUP);
    await audit(scene, phone, 'küçük telefonda lig');
    await scene.shot(phone, 'kucuk');
    // Aynı ekran üç dilde, en büyük yazıyla: grup, özel lig, hesap.
    for (const code of ['tr', 'en', 'de']) {
      await phone.evaluate(([key, lang]) => {
        const all = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({ ...all, settings: { ...all.settings, lang, text: 2 } }));
      }, [KEY, code]);
      await phone.reload();
      await opened(phone);
      await openLeague(phone, IN_GROUP);
      await audit(scene, phone, `lig, ${code}`);
      for (const fold of await phone.locator('.fold summary').all()) await tap(fold);
      await audit(scene, phone, `lig, ${code}, açık`);
      const wrong = (await misread(phone, code)).filter((line) => !/Mahalle|Ayşe|Bora/.test(line));
      scene.check(!wrong.length, `lig ekranı da ${code}${wrong.length ? `: ${wrong.join(' | ')}` : ''}`);
      await scene.shot(phone, `kucuk-${code}`);
    }
    await own.stop();
    league.stop();
  },

  async 'lig-kopuk'(scene) {
    const league = await startLeague();
    const own = await serve(LEAGUE_DIST, league);
    scene.base = own.url;
    const page = await scene.page(await scene.context([360, 640], { serviceWorkers: 'allow' }), { save: 'uc-sehir', quiet: true });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await openLeague(page, '[data-form="name"]');
    await fill(page, 'name', 'Ayşe');
    await page.waitForSelector('[data-run="play"]');
    await audit(scene, page, 'hazır, küçük telefon');
    await scene.shot(page, 'hazir');
    await tap(page.locator('[data-run="play"]'));
    await page.waitForSelector('.play', { state: 'attached' });
    own.tricks.set('lig', 'kopuk');
    await passThrough(page);
    await page.waitForSelector('[data-run="retry"]');
    scene.check(/Sonucun gönderilemedi\. Bağlanınca gider; .+ kadar vaktin var\./.test(await page.locator('.sheet').textContent()), 'bağlantı kopunca sonuç duruyor, ne kadar vakti olduğu yazıyor');
    await audit(scene, page, 'gönderilemedi');
    await scene.shot(page, 'gonderilemedi');
    await page.reload();
    await opened(page);
    await page.waitForSelector('[data-sale]');
    own.tricks.delete('lig');
    await tap(page.locator('[data-run="retry"]'));
    await page.waitForSelector('.verdict');
    scene.check(JSON.parse(await saved(page)).run.sent === true, 'yenilemeden ve bağlandıktan sonra sonuç gitti');
    await tap(page.locator('.sheet .main'));
    await page.waitForSelector(IN_GROUP);
    // Sayfanın sunucusu da yok: oyun da lig sekmesi de önbellekten.
    await until(page, async (name) => (await caches.has(name)) && (await (await caches.open(name)).keys()).length > 5, CACHE);
    await own.stop();
    await page.goto(`${own.url}?tekrar`);
    await opened(page);
    await openLeague(page, '[data-run="retry"]');
    scene.check(/ulaşılamıyor/.test(await page.locator('#tab').textContent()), 'çevrimdışı açılışta lig sekmesi yerinde, bağlantının olmadığını söylüyor');
    await audit(scene, page, 'çevrimdışı');
    await scene.shot(page, 'cevrimdisi');
    league.stop();
  },

  /** Geçiş günü: aynı adreste eski oyun, sonra yeni yapım (docs/LITE-2-TASARIMI.md §7). */
  async gecis(scene) {
    const league = await startLeague();
    const own = await serve(join(ROOT, 'tools/fixtures/lite1'), league, '/lite/');
    scene.base = own.url;
    const made = await (await fetch(`${league.url}/v1/players`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ platform: 'web', name: 'Atilla' }) })).json();
    const keys = { ...OLD, 'lite.league.account': JSON.stringify({ id: made.id, token: made.token, name: 'Atilla' }) };
    const page = await scene.page(await scene.context([360, 640], { serviceWorkers: 'allow' }), { quiet: true, ready: false });
    await page.evaluate(async (all) => {
      for (const [key, text] of Object.entries(all)) localStorage.setItem(key, text);
      await caches.open('capitalforge-ana-oyun');
      await caches.open('cf-lite2-v1');
      await caches.open('cf-lite2:/lite2/');
      await navigator.serviceWorker.ready;
    }, keys);
    await page.goto(own.url);
    await until(page, async (home) => !!(await caches.match(home, { cacheName: 'cf-lite-v1' })), own.url);

    own.dist = LEAGUE_DIST;
    await page.goto(own.url);
    await opened(page);
    const text = await page.locator('.sheet').textContent();
    scene.check(/baştan kuruldu/.test(text) && /37 yıldız/.test(text) && /870/.test(text) && /özel liglerin/.test(text), 'eski oyuncunun ilk açılışı: ne değişti, 37 yıldız, 870 sermaye, hesabı');
    await audit(scene, page, 'karşılama');
    await scene.shot(page, 'karsilama');
    await page.waitForFunction((key) => ((save) => save.link && !save.link.start && !save.link.batch && save.holding.past === 37)(JSON.parse(localStorage.getItem(key))), KEY);
    scene.check(JSON.parse(await saved(page)).link.id === made.id, 'aynı hesapla sunucuda, yeni hesap açılmadı');
    scene.check(await page.evaluate((all) => Object.entries(all).every(([key, text]) => localStorage.getItem(key) === text), keys), 'eski oyunun anahtarları olduğu gibi');
    await tap(page.locator('.sheet .main'));
    await page.waitForSelector('.lesson');
    await until(page, async (home) => !!(await caches.match(home, { cacheName: 'cf-lite2:/lite/' })), own.url);
    await until(page, async () => (await caches.keys()).filter((key) => key.startsWith('cf-lite')).length === 1);
    scene.check((await page.evaluate(async () => (await caches.keys()).sort().join())) === 'capitalforge-ana-oyun,cf-lite2:/lite/', 'eski oyunun ve denemenin önbellekleri gitti, ana oyununki duruyor');
    await own.stop();
    await page.goto(`${own.url}?tekrar`);
    await opened(page);
    scene.check((await page.locator('.lesson').count()) === 1 && (await page.locator('.sheet').count()) === 0, 'ağ yokken yeni oyun açılıyor, karşılama bir daha gelmiyor');
    league.stop();
  },

  /** Yeni oyunu eski adresinde (`/lite2/`) deneyen oyuncu: yarım şehriyle `/lite/`'e gidiyor; eski çalışan kalkıyor, ana oyununki duruyor. */
  async tasindi(scene) {
    const league = await startLeague();
    const own = await serve(DIST, league);
    scene.base = own.url;
    const root = new URL('/', own.url).href;
    const home = new URL('/lite/', own.url).href;
    const main = join(temp, 'ana');
    mkdirSync(main, { recursive: true });
    writeFileSync(join(main, 'index.html'), '<!doctype html><title>Ana oyun</title><script>navigator.serviceWorker.register("sw.js")</script>');
    writeFileSync(join(main, 'sw.js'), 'self.addEventListener("fetch", () => undefined);');
    own.also['/'] = main;
    const context = await scene.context([360, 640], { serviceWorkers: 'allow' });
    const page = await scene.page(context, { quiet: true });
    await page.goto(root);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.goto(own.url);
    await opened(page);
    await tap(page.locator('.card').first());
    await tapLot(page, Number(await page.locator('[data-lot][data-mark]').first().getAttribute('data-lot')));
    const built = (at) => at.evaluate(() => [...document.querySelectorAll('[data-lot]')].map((lot) => lot.getAttribute('aria-label')).join('|'));
    await tap(page.locator('.panel .main'));
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).moves.length > 0, KEY);
    await settled(page);
    const before = await built(page);
    await until(page, async ([name, at]) => !!(await caches.match(at, { cacheName: name })), [CACHE, own.url]);
    const workers = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(({ scope }) => new URL(scope).pathname).sort().join());
    scene.check((await workers()) === '/,/lite2/', 'başlangıç: ana oyunun ve denemenin çalışanları kurulu');

    own.dist = MOVED;
    own.also['/lite/'] = LEAGUE_DIST;
    await page.goto(`${own.url}?a=1#b`);
    await page.waitForURL(`${home}?a=1#b`);
    await opened(page);
    scene.check((await built(page)) === before, 'eski adres yenisine götürüyor, yarım şehir kaldığı yerden');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await until(page, async () => (await navigator.serviceWorker.getRegistrations()).some(({ scope }) => scope.endsWith('/lite/')));
    scene.check((await workers()) === '/,/lite/', 'eski adresin çalışanı kalktı, ana oyununki duruyor');
    await page.goto(own.url);
    await page.waitForURL(home);
    await opened(page);
    scene.check((await workers()) === '/,/lite/' && !(await page.evaluate(() => caches.keys())).includes(CACHE), 'ikinci gelişte de; ana oyunun çalışanına dokunulmuyor, eski önbellek yok');

    const odd = await scene.context([360, 640], { serviceWorkers: 'allow' });
    await odd.addInitScript(() => void (navigator.serviceWorker.getRegistrations = () => Promise.reject(new Error('kapalı'))));
    const shut = await scene.page(odd, { quiet: true, ready: false });
    await shut.waitForURL(home);
    scene.check(true, 'çalışanlara bakmak yasaksa da gidiyor');
    const plain = await (await scene.context([360, 640], { javaScriptEnabled: false })).newPage();
    await plain.goto(own.url);
    await plain.waitForURL(home);
    scene.check(true, 'betiksiz tarayıcıda da gidiyor');
    await own.stop();
    league.stop();
  },

  /** Geri dönüş (docs/YAYIN.md §4): `/lite/`'te yeni oyunu oynamış tarayıcıya eski Lite geri konuyor, sonra yeni oyun bir daha. */
  async 'geri-donus'(scene) {
    const league = await startLeague();
    const own = await serve(LEAGUE_DIST, league, '/lite/');
    scene.base = own.url;
    const { 'lite.league.account': _, ...keys } = OLD;
    const context = await scene.context([360, 640], { serviceWorkers: 'allow' });
    await context.addInitScript((all) => localStorage.getItem('cf-lite2') ?? Object.entries(all).forEach(([key, text]) => localStorage.setItem(key, text)), keys);
    const page = await scene.page(context, { quiet: true });
    await tap(page.locator('.sheet .main'));
    await until(page, async (home) => !!(await caches.match(home, { cacheName: 'cf-lite2:/lite/' })), own.url);
    const past = JSON.parse(await saved(page)).holding.past;

    own.dist = join(ROOT, 'tools/fixtures/lite1');
    // Eski çalışan sayfayı ancak yerini aldıktan sonraki açılışta saklıyor. Önbelleğini kurulumun başında
    // açıyor: ona bakmak erken, yavaş kurulumda sıradaki açılış hâlâ yeni oyunun çalışanından geçiyor.
    own.tricks.set('fonts/Fredoka-Bold.ttf', 'yavas');
    await context.addInitScript(() => navigator.serviceWorker.addEventListener('controllerchange', () => (window.taken = true)));
    await page.goto(own.url);
    await page.waitForSelector('#eski');
    await until(page, () => !!window.taken);
    await page.goto(own.url);
    await page.waitForSelector('#eski');
    await until(page, async (home) => !!(await caches.match(home, { cacheName: 'cf-lite-v1' })), own.url);
    scene.check(await page.evaluate((all) => Object.entries(all).every(([key, text]) => localStorage.getItem(key) === text), keys), 'eski Lite geri konunca hemen açılıyor, kaydı olduğu gibi');
    scene.check(past === 37 && JSON.parse(await saved(page)).holding.past === 37, 'yeni oyunun kaydı da duruyor');

    own.dist = LEAGUE_DIST;
    await page.goto(own.url);
    await opened(page);
    scene.check((await page.locator('.moved').count()) === 0 && (await page.locator('.lesson').count()) === 1, 'yeni oyun yeniden konunca kaldığı yerden, karşılama bir daha yok');
    await own.stop();
    league.stop();
  },

  /** Karşılama ve haritadaki anı: üç dil, en büyük yazı, dar ekran; yeni oyunu önceden denemiş oyuncu. */
  async 'gecis-dil'(scene) {
    const league = await startLeague();
    const own = await serve(LEAGUE_DIST, league, '/lite/');
    scene.base = own.url;
    const { 'lite.league.account': _, ...keys } = OLD;
    for (const lang of ['tr', 'en', 'de']) {
      const context = await scene.context([360, 640]);
      const settings = JSON.stringify({ ...JSON.parse(OLD['lite.settings']), language: lang, textSize: 'larger' });
      await context.addInitScript((all) => sessionStorage.getItem('eski') ?? (Object.entries(all).forEach(([key, text]) => localStorage.setItem(key, text)), sessionStorage.setItem('eski', '1')), { ...keys, 'lite.settings': settings });
      const page = await scene.page(context);
      await page.waitForSelector('.moved');
      scene.check((await page.locator('html').getAttribute('lang')) === lang && (await page.locator('html').getAttribute('data-text')) === '2', `${lang}: eski ayarın dili ve yazı boyu`);
      await audit(scene, page, `karşılama ${lang}`);
      await scene.shot(page, `karsilama-${lang}`);
      const box = await page.locator('.sheet .main').boundingBox();
      scene.check(box.y >= 0 && box.y + box.height <= 640, `${lang}: düğme en büyük yazıda da ekranda`);
      await tap(page.locator('.sheet .main'));
      await tap(page.locator('.round'));
      const links = page.locator('.links a');
      await links.last().scrollIntoViewIfNeeded();
      await audit(scene, page, `menü ${lang}`);
      await scene.shot(page, `menu-${lang}`);
      const [mail, ...pages] = await links.evaluateAll((list) => list.map((a) => a.getAttribute('href')));
      scene.check(mail.startsWith('mailto:info@conforcus.com?subject=') && /CapitalForge%20Lite%20\d+\.\d+\.\d+/.test(mail) && pages.join() === `support.html#${lang},privacy.html#${lang}`, `${lang}: menüde sorun bildir, destek ve gizlilik`);
      const [opened] = await Promise.all([context.waitForEvent('page'), tap(links.last())]);
      await opened.waitForLoadState();
      const top = await opened.locator(`#${lang}`).evaluate((el) => Math.round(el.getBoundingClientRect().top));
      scene.check(/privacy\.html/.test(opened.url()) && Math.abs(top) < 40, `${lang}: gizlilik sayfası o dilin bölümünde açılıyor`);
    }
    const context = await scene.context([360, 640]);
    await context.addInitScript((all) => sessionStorage.getItem('eski') ?? (Object.entries(all).forEach(([key, text]) => localStorage.setItem(key, text)), sessionStorage.setItem('eski', '1')), keys);
    const page = await scene.page(context, { save: 'uc-sehir' });
    await page.waitForSelector('.moved');
    await page.keyboard.press('Escape');
    await tap(page.locator('[data-tab="atlas"]'));
    const last = page.locator('.atlas li').last();
    await last.scrollIntoViewIfNeeded();
    scene.check(/İlk holding.*37.*saatte 2/.test(await last.textContent()), 'haritada en sonda ilk holding: 37 yıldız, saatte 2');
    await audit(scene, page, 'harita');
    await scene.shot(page, 'harita');
    await own.stop();
    league.stop();
  },

  /** Gizlilik, destek ve hesap silme: dar ve geniş ekranda, açık ve koyu; çalışan (sw.js) onları oyunun yerine koymuyor. */
  async sayfalar(scene) {
    const own = await serve(LEAGUE_DIST, null, '/lite/');
    scene.base = own.url;
    const page = await scene.page(await scene.context([360, 640], { serviceWorkers: 'allow' }), { quiet: true });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await until(page, async (home) => !!(await caches.match(home, { cacheName: 'cf-lite2:/lite/' })), own.url);
    for (const name of ['privacy', 'support', 'delete-account'])
      for (const [wide, dark] of [[360, false], [1200, true]]) {
        await page.setViewportSize({ width: wide, height: 800 });
        await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
        await page.goto(`${own.url}${name}.html`);
        const look = await page.evaluate(() => ({ over: document.scrollingElement.scrollWidth - innerWidth, title: document.title, parts: document.querySelectorAll('section[id]').length, styled: getComputedStyle(document.querySelector('main')).display }));
        scene.check(look.over <= 0 && look.parts === 3 && look.styled === 'grid', `${name} ${wide} px: taşma yok, üç dil (${look.title})`);
        await scene.shot(page, `${name}-${wide}`);
      }
    await page.goto(own.url);
    await opened(page);
    scene.check(true, 'oyun yine açılıyor');
    await own.stop();
  },

  async 'lig-kapali'(scene) {
    const page = await scene.page(await scene.context([360, 640]), { save: 'uc-sehir' });
    const asked = [];
    page.on('request', (request) => asked.push(new URL(request.url()).pathname));
    await page.reload();
    await opened(page);
    await page.waitForTimeout(2500);
    const tabs = await page.$$eval('[data-tab]', (list) => list.map((el) => el.dataset.tab).join());
    scene.check(tabs === 'next,atlas,invest,masters', `ligsiz yapımda sekmeler: ${tabs}`);
    scene.check(asked.every((path) => /^\/lite2\/(assets\/|icon|manifest|index|$)/.test(path)), `sunucuya istek yok (${asked.length} dosya)`);
    const code = readdirSync(join(DIST, 'assets')).filter((file) => file.endsWith('.js')).map((file) => readFileSync(join(DIST, 'assets', file), 'utf8')).join('');
    scene.check(!/v2\/sync|v1\/leagues/.test(code), 'lig sunucusunun yolları pakette yok');
    // Geçişe kadar `/lite2/` eski oyunun kaydına bakmıyor, hesabı anlatan sayfaları göstermiyor.
    scene.check(!code.includes('lite.save'), 'ligsiz yapımda eski oyunun kaydını okuyan kod yok');
    await tap(page.locator('.sheet button', { hasText: 'Menü' }));
    await page.waitForSelector('[data-choice="sound"]');
    scene.check(!(await page.locator('.links').count()), 'ligsiz yapımın menüsünde gizlilik bağı yok');
  },

  /** Telefon kabuğu: Capacitor'ın köprüsü sahte, eklentilerin kendisi gerçek. */
  async kabuk(scene) {
    const own = await serve(SHELL_DIST);
    scene.base = own.url;
    const phone = await nativePhone(scene, { platform: 'android' });
    const page = await scene.page(phone.context);
    // Geri tuşu: menüyü kapatıyor, seçili kartı bırakıyor, boş ekranda uygulamayı küçültüyor.
    await tap(page.locator('.round'));
    await page.waitForSelector('.sheet');
    await phone.back(page);
    await page.waitForSelector('.sheet', { state: 'detached' });
    await tap(page.locator('.card').first());
    await phone.back(page);
    await page.waitForSelector('.card[aria-pressed="true"]', { state: 'detached' });
    scene.check(!phone.calls('App.minimizeApp').length, 'geri tuşu önce menüyü, sonra seçili kartı kapatıyor');
    await phone.back(page);
    await phone.until('App.minimizeApp', 1);
    scene.check(true, 'boş ekranda uygulama arka plana geçiyor');
    // CI'ın emülatörde ve simülatörde beklediği işaret (apps/lite2-app/ci).
    const sign = page.waitForEvent('console', (message) => message.text() === 'lite2:hazır tr');
    await reopen(page, 'gazete', {});
    await sign;
    scene.check(true, 'ilk kareden sonra "lite2:hazır" işareti');
    await phone.back(page);
    await phone.until('App.minimizeApp', 2);
    scene.check((await page.locator('[data-news]').count()) === 3, 'kapatılamayan sayfada (gazete) da: gazete duruyor');

    // Depo silinince holding yedekten geliyor.
    await reopen(page, 'dolu', {});
    await page.waitForSelector('[data-tab]');
    const holding = JSON.parse(await saved(page)).holding;
    await phone.state(page, false);
    await phone.until('Preferences.set', 1);
    await page.waitForFunction(() => true);
    await phone.kept((text) => JSON.parse(text).holding.cities.length === holding.cities.length);
    await page.evaluate(() => localStorage.clear());
    await page.evaluate(() => { Storage.prototype.setItem = () => undefined; });
    await page.reload();
    await opened(page);
    await page.waitForSelector('[data-tab]');
    scene.check(JSON.parse(await saved(page)).holding.capital === holding.capital, `silinen depo yedekten geldi (${holding.cities.length} şehir, ${holding.capital} sermaye)`);
    scene.check(!(await page.evaluate(() => navigator.serviceWorker?.getRegistrations().then((all) => all.length))), 'hizmet çalışanı kurulmuyor');

    // Bildirim: bir kez soruluyor; kurulan ayrılırken, silinen dönünce.
    await page.waitForSelector('[data-ask="notices"]');
    await audit(scene, page, 'bildirim sorusu');
    await scene.shot(page, 'bildirim-sorusu');
    await tap(page.locator('[data-ask="notices"] button').first());
    await page.waitForSelector('[data-ask="notices"]', { state: 'detached' });
    await phone.state(page, false);
    await phone.until('LocalNotifications.schedule', 1);
    for (let n = 0; n < 20 && !phone.scheduled.length; n++) await new Promise((done) => setTimeout(done, 100));
    scene.check(phone.scheduled.length > 0, 'uygulama arka plandayken kurulabiliyor (tam saat istemiyor)');
    const [notice] = phone.scheduled;
    scene.check(notice.schedule.allowWhileIdle === true, 'uyuyan telefonda da geliyor');
    phone.shown = [1];
    scene.check(phone.scheduled.length === 1 && notice.id === 1 && /sermaye seni bekliyor/.test(notice.body) && Date.parse(notice.schedule.at) > Date.now(), `izin verince ayrılırken bir bildirim kuruluyor (${notice.title}: ${notice.body})`);
    await phone.state(page, true);
    await phone.empty();
    scene.check(true, 'dönünce kurulu olan da ekranda duran da siliniyor');
    await tap(page.locator('.sheet .foot button'));
    await tap(page.locator('[data-choice="notices"] button').first());
    await phone.state(page, false);
    const before = phone.calls('LocalNotifications.schedule').length;
    await new Promise((done) => setTimeout(done, 400));
    scene.check(phone.calls('LocalNotifications.schedule').length === before && !phone.scheduled.length, 'menüden kapatınca kurulmuyor');

    const strict = await nativePhone(scene, { platform: 'android', grant: false });
    const denied = await scene.page(strict.context, { save: 'dolu' });
    await tap(denied.locator('[data-ask="notices"] button').first());
    await denied.waitForSelector('[data-ask="notices"]', { state: 'detached' });
    await tap(denied.locator('.sheet .foot button'));
    const setting = denied.locator('[data-choice="notices"]');
    await denied.locator('.sheet [role="status"]', { hasText: 'ayarlarından izin ver' }).waitFor();
    const off = async () => (await setting.locator('button').first().getAttribute('aria-pressed')) === 'true';
    scene.check(await off(), 'izin verilmezse ayar kapalı, menü nedenini yazıyor');
    await audit(scene, denied, 'izin yok');
    await scene.shot(denied, 'izin-yok');
    await tap(setting.locator('button').last());
    await strict.until('LocalNotifications.requestPermissions', 2);
    scene.check(await off(), 'açmaya çalışınca da kapalı kalıyor');
    // Telefonun ayarlarından izin verince açılıyor; sonra oradan kapatılırsa menü de kapalı gösteriyor.
    strict.permission = 'granted';
    strict.grant = true;
    await tap(setting.locator('button').last());
    await denied.waitForFunction(() => document.querySelector('[data-choice="notices"] button:last-child').getAttribute('aria-pressed') === 'true');
    strict.permission = 'denied';
    await tap(denied.locator('.sheet .main').last());
    await tap(denied.locator('.sheet .foot button'));
    await denied.waitForFunction(() => document.querySelector('[data-choice="notices"] button').getAttribute('aria-pressed') === 'true');
    scene.check(true, 'izin telefonun ayarlarından geri alınınca menü kapalı gösteriyor');

    // Soru ve ayarın yazısı üç dilde, 360 px'te en büyük yazıyla sığıyor.
    const narrow = await nativePhone(scene, { platform: 'android', permission: 'denied', size: [360, 740] });
    const thin = await scene.page(narrow.context);
    const wrong = [];
    for (const code of ['tr', 'en', 'de']) {
      await reopen(thin, 'dolu', { lang: code, text: 2 });
      const look = async (tag) => wrong.push(...(await flaws(thin)).map((flaw) => `${code} ${tag}: ${flaw}`), ...(await misread(thin, code)).map((line) => `${code} ${tag}: ${line}`));
      await thin.waitForSelector('[data-ask="notices"]');
      await look('soru');
      await scene.shot(thin, `soru-${code}`);
      await tap(thin.locator('.sheet .foot button'));
      await thin.locator('.sheet [role="status"]').scrollIntoViewIfNeeded();
      await look('ayar');
      await scene.shot(thin, `ayar-${code}`);
    }
    if (wrong.length) throw new Error(wrong.join('; '));
    scene.check(true, 'soru ve ayar üç dilde, 360 px ve en büyük yazıyla sığıyor');

    // iPhone'da titreşim Haptics'ten.
    const iphone = await nativePhone(scene, { platform: 'ios' });
    const small = await scene.page(iphone.context);
    await tap(small.locator('.card').first());
    await tapLot(small, 7);
    await tap(small.locator('.panel .main'));
    await iphone.until('Haptics.impact', 1);
    await tap(small.locator('.round'));
    scene.check((await small.locator('[data-choice="buzz"]').count()) === 1, 'iPhone: kurunca titriyor, menüde titreşim ayarı var');

    const web = readdirSync(join(DIST, 'assets')).filter((file) => file.endsWith('.js')).map((file) => readFileSync(join(DIST, 'assets', file), 'utf8')).join('');
    scene.check(!/apacitor|minimizeApp|LocalNotifications/.test(web), 'web yapımında kabuğun kodu yok');
    await own.stop();
  },

  /** Mağazaya giden yapım: kabuk ve lig birlikte. Android'de bugünkü Lite'ın üstüne kuruluyor, kaydı aynı web deposunda. */
  async paket(scene) {
    const league = await startLeague();
    const own = await serve(STORE_DIST, league);
    scene.base = own.url;
    const phone = await nativePhone(scene, { platform: 'android' });
    const { 'lite.league.account': _, ...keys } = OLD;
    await phone.context.addInitScript((all) => sessionStorage.getItem('eski') ?? (Object.entries(all).forEach(([key, text]) => localStorage.setItem(key, text)), sessionStorage.setItem('eski', '1')), keys);
    const page = await scene.page(phone.context, { save: 'uc-sehir' });
    await page.waitForSelector('.moved');
    scene.check(/37 yıldız/.test(await page.locator('.sheet').textContent()), 'güncellenen uygulama eski oyunun holdingini buluyor');
    await page.keyboard.press('Escape');

    // Bildirim kanalının adı telefonun ayarlarında görünüyor: oyunun dilinde.
    const channel = () => phone.calls('LocalNotifications.createChannel').at(-1)?.options;
    await phone.until('LocalNotifications.createChannel', 1);
    scene.check(channel().id === 'default' && channel().name === 'Bildirimler', `bildirim kanalı: ${channel().name}`);

    await openLeague(page, '[data-form="name"]');
    await fill(page, 'name', 'Ayşe');
    await page.waitForSelector('[data-form="create"]');
    await fill(page, 'create', 'Mahalle');
    await page.waitForSelector('[data-club]');
    const club = await page.locator('[data-club]').getAttribute('data-club');
    // iPhone'un web görünümü panoyu vermeyebiliyor.
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await tap(page.locator('[data-club] .buttons button').first());
    await page.locator('.toast.on', { hasText: 'Kod kopyalandı' }).first().waitFor();
    await page.locator('[data-form="enter"] input').focus();
    await page.keyboard.press('Control+V');
    scene.check((await page.locator('[data-form="enter"] input').inputValue()) === club, `pano kapalıyken de kod kopyalanıyor (${club})`);

    await tap(page.locator('.sheet .foot button').first());
    await page.waitForSelector('.links a[href*="(3017)"]');
    const [mail, ...pages] = await page.locator('.links a').evaluateAll((list) => list.map((a) => a.getAttribute('href')));
    scene.check(mail.includes(encodeURIComponent('CapitalForge Lite 0.8.0 (3017) · ')), 'sorun bildiriminde paketin yapı numarası');
    scene.check(pages.every((href) => href.startsWith('https://catikur.github.io/qwen_game1/lite/')), 'destek ve gizlilik sitedekiler');
    await tap(page.locator('[data-choice="lang"] button', { hasText: 'Deutsch' }));
    await phone.until('LocalNotifications.createChannel', 2);
    scene.check(channel().name === 'Mitteilungen', `dil değişince kanal: ${channel().name}`);

    // Telefon oyunu kapatırken web deposu son yazıyı kaçırdı: oyun yedekten, ayar da onunla.
    const late = await saved(page);
    await tap(page.locator('[data-choice="sound"] button').first());
    await phone.state(page, false);
    await phone.kept((text) => JSON.parse(text).settings.sound === 0);
    await page.addInitScript(([key, text]) => sessionStorage.getItem('gec') ?? (localStorage.setItem(key, text), sessionStorage.setItem('gec', '1')), [KEY, late]);
    await page.reload();
    await opened(page);
    scene.check(JSON.parse(await saved(page)).settings.sound === 0, 'kaçan son yazı yedekten geldi');

    // Aynısı, yedeği geç okuyan telefonda: oyun beklemeden açılıyor, yedek arkasından geliyor.
    let answer;
    phone.hold = new Promise((done) => (answer = done));
    await page.evaluate(([key, text]) => (localStorage.setItem(key, text), sessionStorage.removeItem('gec')), [KEY, late]);
    await page.reload();
    await page.waitForSelector('.play, .sheet', { state: 'attached' });
    scene.check(JSON.parse(await saved(page)).settings.sound !== 0, 'yedek yanıtlamadan oyun açılıyor');
    answer();
    await until(page, (key) => JSON.parse(localStorage.getItem(key)).settings.sound === 0, KEY);
    await opened(page);
    await tap(page.locator('.sheet .foot button').first());
    scene.check((await page.locator('[data-choice="sound"] button').first().getAttribute('aria-pressed')) === 'true', 'geç gelen yanıt: son yazı yedekten geldi, ekran da onu gösteriyor');
    await own.stop();
    league.stop();
  },

  async 'kabuk-yok'(scene) {
    const page = await scene.page(await scene.context([390, 844]), { save: 'dolu' });
    const asked = await page.locator('[data-ask="notices"]').count();
    await tap(page.locator('.sheet .foot button'));
    scene.check(!asked && !(await page.locator('[data-choice="notices"]').count()), "web'de bildirim sorusu ve ayarı yok");
  },

  async 'webgl-yok'(scene) {
    const context = await scene.context([390, 844]);
    await context.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
      };
    });
    const page = await scene.page(context, { ready: false, quiet: true });
    await page.waitForFunction(() => /tarayıcı|3B|grafik/i.test(document.querySelector('.splash p')?.textContent ?? ''));
    await scene.shot(page, 'mesaj');
    scene.check(true, `WebGL yoksa: "${await page.locator('.splash p').textContent()}"`);
  },

  /** Şehir, yükleme ekranı bir kez çizildikten sonra kuruluyor: ağır açılışta boş ekran yok, eski Android WebView'ünde şehir kayıp değil. */
  async 'acilis-ekrani'(scene) {
    const context = await scene.context([390, 844]);
    await context.addInitScript(() => {
      let shown = 0;
      const look = () => {
        if (document.querySelector('.splash')) shown += 1;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        if (/webgl/.test(kind)) window.before ??= shown;
        return real.call(this, kind, ...rest);
      };
    });
    const page = await scene.page(context);
    const before = await page.evaluate(() => window.before);
    scene.check(before >= 2, `şehirden önce yükleme ekranı çizildi (${before} kare)`);
  },

  /**
   * Bazı ekran kartları gölgenin karşılaştırmasını yapmıyor (iPhone simülatörü): hepsi
   * "gölgede" dönüyor. Oyun bunu açılışta anlayıp gölgeyi kendisi karşılaştırıyor.
   */
  async golge(scene) {
    const context = await scene.context([390, 844]);
    await context.addInitScript(() => {
      const real = WebGL2RenderingContext.prototype.texParameteri;
      WebGL2RenderingContext.prototype.texParameteri = function (target, name, value) {
        return real.call(this, target, name, name === this.TEXTURE_COMPARE_FUNC ? this.NEVER : value);
      };
    });
    const page = await scene.page(context, { save: 'el' });
    await settled(page);
    await still(page);
    await scene.shot(page, 'karsilastirma-yok');
    const seen = look(await page.screenshot());
    scene.check(seen.scene && seen.light, 'gölge karşılaştırması çalışmayan ekran kartında şehir aydınlık');
  },

  /**
   * Holdingle açılan sayfa hemen duruyor. Android'in WebView'ü duran sayfanın son karesini bazen ekrana
   * getirmiyor (açılışların onda birinde); açılıştan ve öne gelişten sonra sayfa kendini yeniden boyatıyor.
   */
  async 'yeniden-boya'(scene) {
    // İz bütün tarayıcının (yan koldaki sahneler de içinde) ve yükte geç başlıyor: sayfalardan önce açılıyor,
    // sonra her sayfanın yalnız kendi boyamaları sayılıyor. İşaretleri sayfa koyuyor: dışarıdan konan, meşgul
    // makinede boyamalardan sonraya kalıyor.
    await scene.browser.startTracing(undefined, { categories: ['devtools.timeline'] });
    const seen = await Promise.all(['telefon', 'ağır telefon'].map(async (name) => {
      const context = await scene.context([390, 844]);
      // Biriken sermaye saatle artıyor; ekran bu yüzden değişmesin. `context.clock` değil: CI'ın Playwright'ında
      // (1.56) sahte saat, sayfa meşgulken kurulan zamanlayıcıları birden ateşliyor.
      await context.addInitScript((now) => void (Date.now = () => now), Date.now());
      // Ağır telefon: holding kuruldu, ekrana gelmesi 3,5 sn sürüyor.
      await context.addInitScript(([name, busy]) =>
        new MutationObserver((_, self) => {
          if (!document.querySelector('.sheet')) return;
          self.disconnect();
          for (const until = performance.now() + busy; performance.now() < until; );
          console.timeStamp(`${name} açıldı`);
        }).observe(document, { childList: true, subtree: true }), [name, name === 'telefon' ? 0 : 3500]);
      const page = await scene.page(context, { save: 'dolu' });
      await page.waitForSelector('.sheet');
      await page.waitForTimeout(5500);
      await page.evaluate(async (name) => {
        console.timeStamp(`${name} öne geldi`);
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((done) => setTimeout(done, 2000));
        console.timeStamp(`${name} bitti`);
      }, name);
      const shot = await page.screenshot();
      await page.evaluate(() => document.body.removeAttribute('style'));
      const { frame } = (await (await context.newCDPSession(page)).send('Page.getFrameTree')).frameTree;
      return { name, frame: frame.id, same: shot.equals(await page.screenshot()) };
    }));
    const { traceEvents } = JSON.parse(await scene.browser.stopTracing());
    for (const { name, frame, same } of seen) {
      const at = (text) => traceEvents.find((event) => event.name === 'TimeStamp' && event.args.data.message === `${name} ${text}`).ts / 1000;
      const [open, back, end] = [at('açıldı'), at('öne geldi'), at('bitti')];
      const paints = traceEvents.filter((event) => event.name === 'Paint' && event.args.data.frame === frame).map((event) => event.ts / 1000);
      const any = (from, to) => paints.some((ms) => ms > from && ms < to);
      const when = `boyamalar: ${[...new Set(paints.map((ms) => Math.round(ms - open)))].join(' ')}; öne geliş ${Math.round(back - open)} ms`;
      scene.check(any(open + 1000, back - 1000), `${name}: açılıştan sonra duran sayfa yeniden boyanıyor (${when})`);
      scene.check(!any(back - 1000, back), `${name}: sonra duruyor`);
      scene.check(any(back + 500, end), `${name}: öne gelince de yeniden boyanıyor`);
      scene.check(same, `${name}: ekranda izi yok`);
    }
  },

  /**
   * Çizim bağlamı daha sahne kurulurken kopuyor (iPhone'da ekran kartının süreci yeniden başlayınca):
   * kurulumun başında ya da kartların resimleri çizilirken. Oyun "cihazın açamıyor" demeden bekliyor,
   * bağlam gelince açılıyor.
   */
  async 'baglam-acilista'(scene) {
    for (const at of ['basta', 'resimde']) {
      const context = await scene.context([390, 844]);
      await context.addInitScript((when) => {
        const lose = (gl) => {
          if (window.kopuk) return;
          window.kopuk = gl.getExtension('WEBGL_lose_context');
          window.kopuk.loseContext();
        };
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          const gl = real.call(this, kind, ...rest);
          if (/webgl/.test(kind) && when === 'basta') lose(gl);
          return gl;
        };
        const copy = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...rest) {
          if (when === 'resimde' && image.className === 'scene') lose(image.getContext('webgl2'));
          return copy.call(this, image, ...rest);
        };
      }, at);
      const page = await scene.page(context, { save: 'el', ready: false, quiet: true });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.waitForFunction(() => window.kopuk);
      await page.waitForTimeout(400);
      const text = await page.locator('.splash p').textContent({ timeout: 2000 }).catch(() => 'yükleme ekranı yok');
      scene.check(/hazırlanıyor/.test(text), `${at}: bağlam yokken "${text}"`);
      await page.evaluate(() => window.kopuk.restoreContext());
      await page.waitForSelector('.splash', { state: 'detached', timeout: 15_000 });
      await settled(page);
      await still(page);
      await scene.shot(page, at);
      const seen = look(await page.screenshot());
      scene.check(seen.scene && seen.light && !(await page.locator('.splash').count()), `${at}: bağlam gelince şehir açıldı`);
      const faces = await page.locator('.card img').evaluateAll((list) => new Set(list.map((img) => img.src)).size);
      scene.check(faces > 1, `${at}: kartların resimleri çizildi (${faces} ayrı resim)`);
      scene.check(!errors.length, `${at}: hata yok ${errors.join(' | ')}`);
    }
  },

  async baglam(scene) {
    const page = await scene.page(await scene.context([390, 844]), { save: 'el', quiet: true });
    await page.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2');
      window.kayip = gl.getExtension('WEBGL_lose_context');
      window.kayip.loseContext();
    });
    await page.waitForSelector('.splash.thin');
    const { frames } = await stats(page);
    await page.evaluate(() => window.kayip.restoreContext());
    await page.waitForSelector('.splash.thin', { state: 'detached' });
    await page.waitForFunction((n) => document.querySelector('canvas').stats().frames > n, frames);
    await tap(page.locator('.card').first());
    await scene.shot(page, 'sonra');
    scene.check((await page.locator('[data-lot][data-mark]').count()) > 0, 'çizim bağlamı kaybolup geri gelince oyun sürüyor');
  },
};

// ------------------------------------------------------------------ koşu
const started = Date.now();
mkdirSync(SHOTS, { recursive: true });
const build = (dir, set = {}) =>
  promisify(execFile)('pnpm', ['--filter', '@capital/lite2-web', 'exec', 'vite', 'build', '--outDir', dir, '--emptyOutDir', '--logLevel', 'warn'], { cwd: ROOT, env: { ...process.env, VITE_LITE2_LEAGUE: '', VITE_LITE2_SHELL: '', ...set } });
await Promise.all([process.env.DIST || build(DIST), process.env.LEAGUE_DIST || build(LEAGUE_DIST, { VITE_LITE2_LEAGUE: '/lig' }), process.env.SHELL_DIST || build(SHELL_DIST, { VITE_LITE2_SHELL: '1' }), process.env.STORE_DIST || build(STORE_DIST, { VITE_LITE2_SHELL: '1', VITE_LITE2_LEAGUE: '/lig' })]);
execFileSync('node', ['tools/run-node-script.mjs', 'apps/lite2-web/test/saves.ts', temp], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
const site = await serve();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;

{
  const files = ['index.html', ...readdirSync(join(DIST, 'assets')).map((file) => `assets/${file}`)];
  const size = files.reduce((sum, file) => sum + (file.endsWith('.woff2') ? readFileSync(join(DIST, file)).length : gzipSync(readFileSync(join(DIST, file))).length), 0);
  const good = size <= 500 * 1024;
  if (!good) failed += 1;
  console.log(`${good ? '✔' : '✖'} ilk açılış ${Math.round(size / 1024)} KB (sınır 500)`);
}

// Uzunlar önce: üç kol boş kalmadan bitiriyor.
const queue = Object.entries(SCENES).filter(([name]) => name.startsWith(only) && (only || !(name in STORE) || name === STORE_SAMPLE));
async function lane() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, run] = next;
    const scene = new Scene(name, browser, site.url);
    const from = Date.now();
    let error = null;
    try {
      await run(scene);
      if (scene.bad.length) throw new Error(scene.bad.join('\n    '));
    } catch (caught) {
      error = caught;
      failed += 1;
      for (const context of scene.contexts) for (const page of context.pages()) await scene.shot(page, 'HATA').catch(() => undefined);
    }
    for (const context of scene.contexts) await context.close().catch(() => undefined);
    console.log([`${error ? '✖' : '✔'} ${name} (${((Date.now() - from) / 1000).toFixed(1)} sn)`, ...scene.notes, ...(error ? [`  ✖ ${error.stack ?? error}`, ...scene.bad.map((line) => `    ${line}`)] : [])].join('\n'));
  }
}
await Promise.all([lane(), lane(), lane()]);
await browser.close();
await site.stop();
rmSync(temp, { recursive: true, force: true });
console.log(failed ? `✖ ${failed} hata` : `✔ hepsi geçti (${Math.round((Date.now() - started) / 1000)} sn)`);
process.exit(failed ? 1 : 0);
