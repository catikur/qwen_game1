// CapitalForge Lite web sürümü: uçtan uca test ve senaryo kareleri.
//
// Yerel lig sunucusu (packages/lite-league/test/local-server.ts, bellekte
// SQLite) açılıyor, web sürümü ona bağlı derleniyor, Chromium'da:
// - sessiz hesap açılıyor, oyuncu alım yapıyor, eşitlemeden sonra
//   tarayıcıdaki durum sunucunun oynattığıyla bit bit aynı;
// - lige adla katılınca haftalık grupta görünüyor;
// - taşıma koduyla ikinci tarayıcı aynı oyunu alıyor;
// - kasayı elle şişiren istemci sunucunun durumuna dönüyor;
// - aynı tarayıcıda ikinci sekme açılınca eskisi duruyor (tek örnek);
// - yanıtı kaybolan eşitleme aynı kimlikle yineleniyor (ikinci kez uygulanmıyor);
// - oyuncunun tarayıcısındaki hizmet çalışanı güncellenince çevrimdışı açılış
//   sürüyor, adresi sabit değişen dosyalar (yazı tipleri) tazeleniyor;
// - sunucunun modeli başkaysa (Tur 82, 409 `model`) şerit çıkıyor, günlük
//   saklı kalıyor, uyuşunca eşitleniyor; adsız hesap özel lig kuramıyor.
// Ardından senaryo kareleri (SHOTS dizinine).
//
// Çalıştırma: node tools/lite-web-e2e.mjs [--shots-only] [--only=<kare adı öneki>]
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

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
const SHOTS = process.env.SHOTS || join(ROOT, 'apps/lite-web/shots');
const LEAGUE_PORT = 8788;
const WEB_PORT = 4174;
const WORKER_PORT = 4176;
const LEAGUE = `http://127.0.0.1:${LEAGUE_PORT}`;
const WEB = `http://127.0.0.1:${WEB_PORT}/`;
const shotsOnly = process.argv.includes('--shots-only');
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice('--only='.length) ?? '';
const children = [];

function start(command, args, env = {}) {
  // Ayrı süreç grubu: pnpm'in altındaki vite de birlikte kapansın.
  const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  children.push(child);
  return new Promise((resolve, reject) => {
    child.stdout.on('data', (data) => {
      if (/http:\/\/127\.0\.0\.1/.test(String(data))) resolve(child);
    });
    child.on('exit', (code) => reject(new Error(`${command} çıktı: ${code}`)));
  });
}

function stopAll() {
  for (const child of children) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* zaten kapanmış */
    }
  }
}
process.on('exit', stopAll);

async function wait(test, label, timeout = 15_000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const value = await test();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`zaman aşımı: ${label}`);
}

function check(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`✔ ${message}`);
}

async function server(path, account) {
  const response = await fetch(`${LEAGUE}/${path}`, { headers: { authorization: `Bearer ${account.id}.${account.token}` } });
  return response.json();
}

/** Sekmeyi gizle: oyun duruyor ve eşitliyor (pagehide/visibilitychange). */
async function hide(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

/** Sekmeyi yeniden göster. */
async function show(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

const local = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lite.save') ?? 'null'));
/** Lite modelinin izi (`packages/lite-model/src/version.ts`): istemcinin isteklerde söylediği. */
const MODEL_ID = (() => {
  const match = /version: (\d+), fingerprint: '([0-9a-f]{16})'/.exec(readFileSync(join(ROOT, 'packages/lite-model/src/version.ts'), 'utf8'));
  if (!match) throw new Error('version.ts: LITE_MODEL okunamadı');
  return `${match[1]}.${match[2]}`;
})();
const accountOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('lite.league.account') ?? 'null'));

async function e2e(browser) {
  // Hizmet çalışanı kapalı: Playwright onun üstünden giden istekleri yakalayamıyor (kaybolan yanıt denemesi).
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1, locale: 'tr-TR', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(WEB);
  await page.waitForTimeout(2_500);
  check((await accountOf(page)) === null, 'bir bakıp çıkana hesap açılmıyor');
  // Lig penceresi açılınca (ya da bir dakika oynanınca) sessiz, adsız hesap.
  await page.click('[data-testid="league"]');
  const account = await wait(() => accountOf(page), 'sessiz hesap');
  check(account.name === '', 'lig açılınca adsız hesap açıldı');
  // Tur 82: adsız hesap özel lig kuramıyor ve katılamıyor; nedeni yazıyor (sunucu 409 `unnamed`).
  await page.getByRole('radio', { name: /Özel ligler/ }).click();
  await page.locator('[data-testid="league-private-unnamed"]').waitFor({ timeout: 10_000 });
  check((await page.getByText('önce lige bir adla katıl').count()) > 0, 'adsız hesapta özel lig için "önce adla katıl" yazıyor');
  check(await page.getByRole('button', { name: 'Lig kur' }).isDisabled(), 'adsız hesapta "Lig kur" kapalı');
  // E-postayla silme isteğinin kanıtı: hesap kimliğinin ilk 8 hanesi Lig penceresinde.
  check((await page.locator('[data-testid="league-account-id"]').textContent())?.includes(account.id.slice(0, 8)), 'Lig penceresinde hesap kimliği (silme isteğinin kanıtı)');
  await page.keyboard.press('Escape');
  // Tur 88: Sorun bildir — e-posta hazır bir iletiyle; hesap kimliğinin yalnız ilk 8 hanesi (silme isteğindeki kanıtla aynı).
  await page.click('[data-testid="settings"]');
  const report = page.getByRole('link', { name: 'Sorun bildir' });
  const mail = (await report.getAttribute('href')) ?? '';
  const body = decodeURIComponent(/[?&]body=([^&]*)/.exec(mail)?.[1] ?? '');
  check(mail.startsWith('mailto:info@conforcus.com?subject=') && (await report.getAttribute('target')) === null, 'Sorun bildir: e-posta bağlantısı, aynı sekmede');
  check(body.includes(`Hesap: ${account.id.slice(0, 8)} · `) && !body.includes(account.id) && !body.includes(account.token), 'Sorun bildir: iletide hesap kimliğinin yalnız ilk 8 hanesi, anahtar yok');
  check(/CapitalForge Lite \d+\.\d+\.\d+ · web/.test(body) && body.includes('Dil: tr · ') && body.includes(`Model: `), 'Sorun bildir: sürüm, platform, dil ve modelin izi iletide');
  await page.keyboard.press('Escape');
  // Tur 120: ilk dokunuş Değirmen'e. Fırın'ın parasını bitirirdi ve oyun bir daha kazandırmazdı: düğme kapalı.
  await page.click('[data-testid="stage-bakery-1"]');
  const untouched = (await local(page)).state;
  check(untouched.cash === 10 && untouched.chains.bakery.levels.every((level) => level === 0), `ilk dokunuş Değirmen'e: alım yok, Fırın'ın parası duruyor (${untouched.cash} ₺)`);
  // Fırının üç kademesine sırayla alım (parası yettikçe).
  for (let round = 0; round < 40; round++) {
    for (const stage of [2, 0, 1]) await page.click(`[data-testid="stage-bakery-${stage}"]`).catch(() => undefined);
    await page.waitForTimeout(250);
  }
  await hide(page);
  await page.waitForTimeout(1_000);
  const save = await server('v1/save', account);
  const mine = await local(page);
  check(save.version >= 1, `sunucu eşitlemeyi aldı (sürüm ${save.version})`);
  check(JSON.stringify(save.state) === JSON.stringify(mine.state), 'tarayıcıdaki durum sunucununkiyle bit bit aynı');
  const levels = save.state.chains.bakery.levels;
  check(levels[2] > 0 && levels[0] > 0, `fırın alındı (seviyeler ${levels.join('/')})`);
  check(mine.ops.length === 0, 'günlükte bekleyen kayıt yok');

  // Yanıtı kaybolan eşitleme: sunucu işliyor, tarayıcı duymuyor. Yineleme aynı kimlikle;
  // sunucu tanıyıp ikinci kez uygulamıyor (yeni kimlikle gitse 409 sonrası yeniden uygulanırdı).
  await show(page);
  await page.waitForTimeout(1_500);
  const batches = [];
  let lose = true;
  await page.route('**/v1/sync', async (route) => {
    batches.push(JSON.parse(route.request().postData() ?? '{}').batch);
    if (lose) {
      lose = false;
      await route.fetch();
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });
  const committed = (await server('v1/save', account)).version + 1;
  await hide(page);
  await wait(() => batches.length >= 1, 'kaybolan eşitleme');
  await page.waitForTimeout(500);
  check((await server('v1/save', account)).version === committed, 'sunucu kaybolan gönderimi işledi');
  await show(page);
  await wait(async () => batches.length >= 2 && (await local(page))?.base === committed, 'yineleme');
  check(batches[1] === batches[0], 'yineleme aynı kimlikle');
  check((await server('v1/save', account)).version === committed, 'sunucu ikinci kez uygulamadı');
  await page.unroute('**/v1/sync');
  await hide(page);
  await wait(async () => (await local(page))?.ops.length === 0, 'son eşitleme');
  check(JSON.stringify((await server('v1/save', account)).state) === JSON.stringify((await local(page)).state), 'sonra yine bit bit aynı');

  // Yanıtı kaybolan gönderimin tekrarına sunucu "bilinmiyor" derse (arada başka cihazdan çok gönderim
  // geçmiş, kimlik listeden düşmüş): istemci o kayıtları yeniden uygulamıyor, sonraki gönderimde yok.
  await show(page);
  await page.waitForTimeout(8_000);
  const sent = [];
  await page.route('**/v1/sync', async (route) => {
    sent.push(JSON.parse(route.request().postData() ?? '{}'));
    if (sent.length === 1) {
      await route.fetch();
      await route.abort('failed');
    } else if (sent.length === 2) {
      const now = await server('v1/save', account);
      await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'stale', ...now, uncertain: true }) });
    } else {
      await route.continue();
    }
  });
  await hide(page);
  await wait(() => sent.length >= 1, 'kaybolan eşitleme (bilinmiyor)');
  await page.waitForTimeout(500);
  await show(page);
  await wait(() => sent.length >= 2, 'yineleme (bilinmiyor)');
  await page.waitForTimeout(2_500);
  await hide(page);
  await wait(() => sent.length >= 3, 'bilinmiyor sonrası gönderim');
  const steps = (ops) => ops.reduce((n, op) => n + (op[0] === 't' ? op[1] : 0), 0);
  check(sent[1].batch === sent[0].batch, 'yineleme aynı kimlikle (bilinmiyor)');
  check(steps(sent[2].ops) < steps(sent[0].ops), `"bilinmiyor" sonrası kaybolan gönderimin kayıtları yeniden gönderilmedi (${steps(sent[2].ops)} < ${steps(sent[0].ops)} adım)`);
  await wait(async () => (await local(page))?.ops.length === 0, 'son eşitleme (bilinmiyor)');
  await page.unroute('**/v1/sync');
  check(JSON.stringify((await server('v1/save', account)).state) === JSON.stringify((await local(page)).state), '"bilinmiyor" sonrası da bit bit aynı');

  // Çevrimdışı oyun: gösterge çıkıyor, oyun cihazda sürüp kaydediliyor; internet gelince hemen
  // eşitleniyor, çevrimdışı oynanan süre sunucuda da sayılıyor.
  await show(page);
  await context.setOffline(true);
  await page.locator('[data-testid="offline"]').waitFor({ timeout: 10_000 });
  await page.waitForTimeout(6_000);
  const offlineSave = await local(page);
  check(offlineSave.ops.length > 0, 'çevrimdışı oyun cihaza kaydediliyor');
  await page.screenshot({ path: join(SHOTS, 'web-offline.png') });
  await context.setOffline(false);
  await page.locator('[data-testid="offline"]').waitFor({ state: 'detached', timeout: 15_000 });
  check((await page.getByText(/İnternet geldi|Back online/).count()) > 0, 'internet gelince "eşitlendi" bildirimi');
  await hide(page);
  await wait(async () => (await local(page))?.ops.length === 0, 'çevrimdışı oyun eşitlendi');
  const synced = await server('v1/save', account);
  check(synced.state.clock >= offlineSave.state.clock, `çevrimdışı oynanan süre sunucuda sayıldı (${synced.state.clock} ≥ ${offlineSave.state.clock})`);
  check(JSON.stringify(synced.state) === JSON.stringify((await local(page)).state), 'çevrimdışı oyundan sonra da bit bit aynı');

  // İnternet, yolda kalmış bir eşitleme sürerken geri gelirse: o isteğin sonradan düşmesi göstergeyi
  // geri açmıyor ve gönderim beklemeden yineleniyor (30 sn'lik olağan aralığı beklemiyor).
  await show(page);
  await page.waitForTimeout(2_500);
  let releaseHeld;
  const held = new Promise((resolve) => (releaseHeld = resolve));
  let attempts = 0;
  await page.route('**/v1/sync', async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await held;
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });
  await hide(page);
  await wait(() => attempts >= 1, 'yolda kalan eşitleme');
  await context.setOffline(true);
  await page.locator('[data-testid="offline"]').waitFor({ timeout: 10_000 });
  await context.setOffline(false);
  await page.waitForTimeout(300);
  releaseHeld();
  await wait(() => attempts >= 2, 'internet gelince yineleme', 8_000);
  await page.locator('[data-testid="offline"]').waitFor({ state: 'detached', timeout: 8_000 });
  await wait(async () => (await local(page))?.ops.length === 0, 'yineleme eşitlendi', 8_000);
  await page.unroute('**/v1/sync');
  // İnternet gelince gönderilecek bir şey yoksa da sunucuya bakılıyor: şerit kapanıyor (sekme arka planda, günlük boş).
  await context.setOffline(true);
  await page.locator('[data-testid="offline"]').waitFor({ timeout: 10_000 });
  await context.setOffline(false);
  await page.locator('[data-testid="offline"]').waitFor({ state: 'detached', timeout: 8_000 });
  check((await local(page)).ops.length === 0, 'gönderilecek bir şey yokken de şerit kapandı');

  // Tur 82: sunucunun modeli başka (409 `model`). Sunucu eskiyse şerit "Sunucu güncelleniyor"; oyun
  // cihazda sürüyor, günlük saklı, dakikada bir yeniden. Bu sürüm eskiyse "Yeni sürüm var · Yenile";
  // yenileyince saklı günlük eşitleniyor ve durum yine sunucununkiyle bit bit aynı.
  await show(page);
  await page.waitForTimeout(2_500);
  const claims = [];
  const refused = [];
  let syncs = 0;
  let gap = 'server';
  const answer = (route) => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'model', reason: gap, model: '9.0123456789abcdef' }) });
  const saveRoute = /\/v1\/save(\?|$)/;
  await page.route('**/v1/sync', async (route) => {
    syncs += 1;
    const body = JSON.parse(route.request().postData() ?? '{}');
    claims.push(body.model);
    refused.push(body.batch);
    await answer(route);
  });
  await page.route(saveRoute, async (route) => {
    claims.push(new URL(route.request().url()).searchParams.get('model'));
    await answer(route);
  });
  await hide(page);
  await wait(() => syncs >= 1, 'model farkıyla eşitleme');
  await show(page);
  await page.locator('[data-testid="model-band"][data-gap="server"]').waitFor({ timeout: 10_000 });
  check(claims[0] === MODEL_ID, `eşitleme modelin izini söylüyor (${claims[0]})`);
  check((await page.getByText('Sunucu güncelleniyor').count()) > 0, 'sunucu eskiyken "Sunucu güncelleniyor" şeridi');
  await page.screenshot({ path: join(SHOTS, 'web-model-server.png') });
  // Öne gelince sunucuya bakılıyor (GET /v1/save, o da farkı söylüyor); eşitleme ise dakikada bir.
  await hide(page);
  await page.waitForTimeout(1_500);
  check(syncs === 1, 'model farkında eşitlemeyi hemen yeniden denemiyor (dakikada bir)');
  check((await local(page)).ops.length > 0, 'model farkında günlük cihazda saklı');
  await show(page);
  gap = 'client';
  await page.reload();
  await page.locator('[data-testid="model-band"][data-gap="client"]').waitFor({ timeout: 10_000 });
  check(claims.at(-1) === MODEL_ID, 'sunucudaki oyunu okurken de modelin izi (sorguda)');
  check(await page.locator('[data-testid="model-reload"]').isVisible(), 'bu sürüm eskiyken "Yeni sürüm var · Yenile"');
  await page.screenshot({ path: join(SHOTS, 'web-model-client.png') });
  const pending = (await local(page)).ops.length;
  check(pending > 0, `yenilemeden sonra da günlük saklı (${pending} kayıt)`);
  await page.unroute('**/v1/sync');
  await page.unroute(saveRoute);
  // Uyuşunca ilk gönderim geri çevrilenin kimliğiyle (yanıtı kaybolmuş olabilirdi: iki kez uygulanmasın).
  const accepted = [];
  await page.route('**/v1/sync', async (route) => {
    accepted.push(JSON.parse(route.request().postData() ?? '{}').batch);
    await route.continue();
  });
  await Promise.all([page.waitForEvent('load'), page.click('[data-testid="model-reload"]')]);
  await page.locator('[data-testid="league"]').waitFor({ timeout: 10_000 });
  await page.waitForTimeout(2_000);
  check((await page.locator('[data-testid="model-band"]').count()) === 0, 'yenileyince (model uyuşuyor) şerit yok');
  await hide(page);
  await wait(async () => (await local(page))?.ops.length === 0, 'model uyuşunca eşitleme', 35_000);
  await page.unroute('**/v1/sync');
  check(accepted[0] === refused[0], `model farkında geri çevrilen gönderim uyuşunca aynı kimlikle gitti (${accepted[0]})`);
  check(JSON.stringify((await server('v1/save', account)).state) === JSON.stringify((await local(page)).state), 'model uyuşunca saklı günlük eşitlendi, durum bit bit aynı');

  // Lige katıl.
  await show(page);
  await page.click('[data-testid="league"]');
  await page.fill('[data-testid="league-name"]', 'Uçtan Uca');
  await page.click('[data-testid="league-join"]');
  await wait(async () => (await accountOf(page))?.name === 'Uçtan Uca', 'lige katılma');
  await page.waitForTimeout(500);
  const standings = await server('v1/league', account);
  check(standings.group.some((row) => row.name === 'Uçtan Uca' && row.platform === 'web'), 'haftalık grupta adı ve platformuyla görünüyor');

  // Taşıma kodu: ikinci tarayıcı aynı oyunu alıyor.
  await page.click('[data-testid="link-create"]');
  const code = (await page.locator('[data-testid="link-code"]').textContent({ timeout: 10_000 })).trim();
  check(/^[A-Z0-9]{6}$/.test(code), `taşıma kodu: ${code}`);
  const other = await browser.newContext({ viewport: { width: 430, height: 932 }, locale: 'tr-TR' });
  const second = await other.newPage();
  await second.goto(WEB);
  await second.click('[data-testid="league"]');
  await wait(() => accountOf(second), 'ikinci tarayıcıda sessiz hesap');
  await second.fill('[data-testid="link-claim-code"]', code);
  await second.click('[data-testid="link-claim"]');
  await wait(async () => (await accountOf(second))?.id === account.id, 'kodla hesap alındı');
  const moved = await server('v1/save', account);
  const secondSave = await local(second);
  check(secondSave.state.chains.bakery.levels.join() === moved.state.chains.bakery.levels.join(), 'ikinci tarayıcıda aynı oyun');

  // Hile: kasayı elle şişir, pahalı alım yap, eşitle → sunucunun kasasına dönüyor.
  // Önce sekme arka planda ve eşitlemiş (oyun her saniye kaydediyor; değiştirilen kaydın üstüne yazmasın).
  await hide(second);
  await wait(async () => (await local(second))?.ops.length === 0, 'ikinci tarayıcı eşitledi');
  await second.evaluate(() => {
    const file = JSON.parse(localStorage.getItem('lite.save'));
    file.state.cash = 1e30;
    file.ops.push(['b', 'bakery', 2, 60]);
    file.state.chains.bakery.levels[2] += 60;
    localStorage.setItem('lite.save', JSON.stringify(file));
  });
  await second.reload();
  await second.waitForTimeout(800);
  await hide(second);
  await wait(async () => (await local(second))?.state.cash < 1e20, 'şişirilmiş kasa geri alındı');
  const after = await server('v1/save', account);
  check(after.state.chains.bakery.levels[2] < 60, 'sunucu sahte alımı uygulamadı');
  // Aynı tarayıcıda ikinci sekme: eskisi duruyor, kayda yazmıyor; "burada devam et" geri alıyor.
  // Oynayan sekme her saniye kaydediyor: devralan sekme en çok bir saniyelik eski kayıt okuyor.
  const savedAt = (await local(page)).lastSeen;
  await wait(async () => (await local(page)).lastSeen > savedAt, 'oynayan sekme kaydediyor');
  await page.waitForTimeout(3_500);
  const age = await page.evaluate(() => Date.now() - JSON.parse(localStorage.getItem('lite.save')).lastSeen);
  check(age < 2_000, `devralınacak kayıt taze (${age} ms)`);
  const tab = await context.newPage();
  tab.on('pageerror', (error) => errors.push(String(error)));
  // Yeni sekmenin sunucu istekleri geç yazım gelene kadar bekliyor: gerçekte geç yazım anında geliyor,
  // burada iki sekme arası iki gidiş dönüş; açılıştaki yenileme ondan önce dönüp eşitleme başlatmasın.
  let openGate;
  const gate = new Promise((resolve) => (openGate = resolve));
  await tab.route('**/v1/**', async (route) => {
    await gate;
    await route.continue();
  });
  // Eski sekmenin geç kalan son yazımı (kilide bakmasıyla yazması arasında devralındı): yeni sekme
  // kilidi alıp kaydı okuduktan hemen sonra geliyor. Yeni sekme henüz hamle yapmadıysa ve
  // göndermediyse o kayıttan sürüyor (ilk eşitlemesi bir saniye sonra; yazım ondan önce).
  await page.evaluate(() => {
    addEventListener('storage', function late(event) {
      if (event.key !== 'lite.owner') return;
      removeEventListener('storage', late);
      const file = JSON.parse(localStorage.getItem('lite.save'));
      file.prices = [...file.prices, 4242];
      file.lastSeen = Date.now();
      localStorage.setItem('lite.save', JSON.stringify(file));
      window.lateSeen = file.lastSeen;
    });
  });
  await tab.goto(WEB);
  await page.locator('[data-testid="superseded"]').waitFor({ timeout: 10_000 });
  const lateSeen = await page.evaluate(() => window.lateSeen);
  await wait(async () => (await local(tab)).lastSeen > lateSeen, 'yeni sekme kaydediyor');
  check((await local(tab)).prices.includes(4242), 'yeni sekme eski sekmenin geç yazımından sürüyor');
  openGate();
  const before = (await local(page)).lastSeen;
  await page.waitForTimeout(6_000);
  check((await local(page)).lastSeen > before, 'yeni sekme oynuyor ve kaydediyor');
  // Yeni sekme arka planda (kaydetmiyor): eski sekme de yazmıyorsa kayıt yerinde duruyor.
  await hide(tab);
  await page.waitForTimeout(500);
  const still = (await local(page)).lastSeen;
  await page.waitForTimeout(6_000);
  check((await local(page)).lastSeen === still, 'eski sekme durdu, kayda yazmıyor');
  await page.click('[data-testid="superseded-resume"]');
  await tab.locator('[data-testid="superseded"]').waitFor({ timeout: 10_000 });
  check((await page.locator('[data-testid="superseded"]').count()) === 0, 'eski sekme "burada devam et" ile oyunu geri aldı');
  await tab.close();

  // Hesapsız oyunda devir: yeni sekme hemen sessiz hesap açmayı deniyor (günlük göndermiyor),
  // yine de eski sekmenin geç yazımını alıyor. Hesap açılışı ağda düşüyor; ikisi de hesapsız kalıyor.
  const quiet = await browser.newContext({ viewport: { width: 430, height: 932 }, locale: 'tr-TR', serviceWorkers: 'block' });
  let registrations = 0;
  await quiet.route('**/v1/players', (route) => (registrations++, route.abort('failed')));
  // Bir dakikadan uzun oynanmış hesapsız oyun: açılınca hemen hesap açılmaya çalışılıyor.
  const seeded = await local(page);
  const seed = { ...seeded, state: { ...seeded.state, clock: Math.max(seeded.state.clock, 120) }, base: null, ops: [], inflight: null, lastSeen: Date.now() };
  const early = await quiet.newPage();
  early.on('pageerror', (error) => errors.push(String(error)));
  await early.addInitScript((file) => {
    if (!localStorage.getItem('lite.save')) localStorage.setItem('lite.save', JSON.stringify(file));
  }, seed);
  await early.goto(WEB);
  await wait(() => registrations >= 1, 'eski sekme hesap açmayı denedi');
  const fresh = await quiet.newPage();
  fresh.on('pageerror', (error) => errors.push(String(error)));
  await fresh.goto(WEB);
  const lateQuiet = await early.evaluate(() => {
    const file = JSON.parse(localStorage.getItem('lite.save'));
    file.prices = [...file.prices, 4343];
    file.lastSeen = Date.now();
    localStorage.setItem('lite.save', JSON.stringify(file));
    return file.lastSeen;
  });
  await early.locator('[data-testid="superseded"]').waitFor({ timeout: 10_000 });
  await wait(async () => (await local(fresh)).lastSeen > lateQuiet, 'yeni sekme kaydediyor (hesapsız)');
  check(registrations >= 2, `yeni sekme de hesap açmayı denedi (${registrations})`);
  check((await local(fresh)).prices.includes(4343), 'hesap açmayı denese de eski sekmenin geç yazımından sürüyor');
  // Yeni sekme hemen taşıma koduyla başka hesabı alıyor: eski sekmenin bundan sonra gelen yazımı
  // (eski oyun) alınan hesabın üstüne kurulmuyor.
  const linked = await fetch(`${LEAGUE}/v1/link`, {
    method: 'POST',
    headers: { authorization: `Bearer ${account.id}.${account.token}`, 'content-type': 'application/json' },
    body: '{}',
  }).then((r) => r.json());
  await fresh.click('[data-testid="league"]');
  await fresh.fill('[data-testid="link-claim-code"]', linked.code);
  await fresh.click('[data-testid="link-claim"]');
  await wait(async () => (await accountOf(fresh))?.id === account.id, 'yeni sekme hesabı aldı');
  const afterClaim = await early.evaluate(() => {
    const file = JSON.parse(localStorage.getItem('lite.save'));
    file.prices = [...file.prices, 4444];
    file.base = null;
    file.lastSeen = Date.now();
    localStorage.setItem('lite.save', JSON.stringify(file));
    return file.lastSeen;
  });
  await wait(async () => (await local(fresh)).lastSeen > afterClaim, 'yeni sekme kaydediyor (hesap alındı)');
  const claimed = await local(fresh);
  check(!claimed.prices.includes(4444) && claimed.base !== null, 'hesap alındıktan sonra eski sekmenin geç yazımı alınmıyor');
  // Hesap başka cihazdan siliniyor; bu sekme arka plana geçerken eşitlemesi 401 alıyor: sıfırlanan oyun
  // hemen kayda yazılıyor (arka planda tik yok; uygulama kapanırsa silinen hesabın oyunu geri gelmesin).
  await wait(async () => (await local(fresh)).ops.length > 0, 'eşitlenecek kayıt');
  const removed = await fetch(`${LEAGUE}/v1/players/me`, { method: 'DELETE', headers: { authorization: `Bearer ${account.id}.${account.token}` } });
  check(removed.status === 200, 'hesap başka cihazdan silindi');
  await hide(fresh);
  await wait(async () => {
    const file = await local(fresh);
    return file.base === null && file.ops.length === 0 && file.state.clock < 5;
  }, 'silinen hesabın oyunu kayıtta sıfırlandı');
  check((await accountOf(fresh)) === null, 'silinen hesap bu cihazdan da unutuldu');
  await quiet.close();
  check(errors.length === 0, `sayfada hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await other.close();
  await context.close();
}

/**
 * Adsız hesap da silinebiliyor (Tur 81). Web ve Android oyunu bir dakika
 * oynanınca ya da lig açılınca sessiz, adsız bir hesap ve sunucuda kayıt
 * açıyor; mağazaların kuralı hesabı açan her uygulamanın onu silmeye de izin
 * vermesi. Önce silme düğmesi yalnız adı olan hesapta vardı.
 */
async function unnamedDelete(browser) {
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, locale: 'tr-TR', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(WEB);
  await page.click('[data-testid="league"]');
  const account = await wait(() => accountOf(page), 'sessiz hesap');
  await wait(async () => (await server('v1/save', account)).version >= 1, 'sunucuda kayıt');
  await page.locator('[data-testid="league-delete"]').click({ timeout: 10_000 });
  await page.click('[data-testid="league-delete-confirm"]');
  await wait(async () => (await accountOf(page)) === null, 'adsız hesap bu cihazdan unutuldu');
  const gone = await fetch(`${LEAGUE}/v1/save`, { headers: { authorization: `Bearer ${account.id}.${account.token}` } });
  check(account.name === '' && gone.status === 401, `adsız hesap da Lig penceresinden siliniyor (sunucu ${gone.status})`);
  check(errors.length === 0, `sayfada hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await context.close();
}

/**
 * Hizmet çalışanının güncellenmesi. Oyuncunun tarayıcısında Tur 40'tan önceki
 * çalışan (tools/fixtures/lite-sw-v1.js) ve onun önbelleği var. Yeni çalışan
 * gelince oyun yine çevrimdışı açılmalı ve adresi sabit olup içeriği değişen
 * yazı tipleri önbellekte tazelenmeli. Vite'ın önizleme sunucusu çalışanı
 * değiştiremediği için paket burada küçük bir sunucudan veriliyor.
 */
async function workerUpdate(browser) {
  const dist = join(ROOT, 'apps/lite-web/dist');
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  let worker = readFileSync(join(ROOT, 'tools/fixtures/lite-sw-v1.js'));
  // Önceki sürümde yazı tiplerinin eski hâli: içerik farklı olsun yeter.
  let staleFonts = true;
  // Çevrimdışı: sunucu bağlantıyı kesiyor. Playwright'ın setOffline'ı hizmet
  // çalışanının isteklerine uygulanmıyor; çalışan ağdan alıp geçiyordu.
  let down = false;
  const site = createServer((request, response) => {
    if (down) return request.socket.destroy();
    const path = decodeURIComponent(new URL(request.url, WEB).pathname);
    let file = join(dist, path === '/' ? 'index.html' : path);
    if (staleFonts && /\/fonts\/Fredoka-\w+\.ttf$/.test(path)) file = join(dist, 'fonts/Nunito-Bold.ttf');
    if (path !== '/sw.js' && (!existsSync(file) || statSync(file).isDirectory())) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    response.end(path === '/sw.js' ? worker : readFileSync(file));
  });
  await new Promise((resolve) => site.listen(WORKER_PORT, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${WORKER_PORT}/`;
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, locale: 'tr-TR', serviceWorkers: 'allow' });
  const page = await context.newPage();
  const opens = async () => {
    try {
      await page.reload();
      await page.locator('[data-testid="cash"]').waitFor({ timeout: 10_000 });
      return true;
    } catch {
      return false;
    }
  };
  try {
    await page.goto(origin);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Çalışan sayfayı ele aldıktan sonraki açılış: sayfa ve paket önbelleğe giriyor.
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    down = true;
    check(await opens(), 'önceki çalışanla oyun çevrimdışı açılıyor');
    down = false;

    worker = readFileSync(join(dist, 'sw.js'));
    staleFonts = false;
    const updated = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const changed = new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), { once: true }));
      await registration.update();
      return Promise.race([changed, new Promise((resolve) => setTimeout(() => resolve(false), 15_000))]);
    });
    check(updated, 'yeni çalışan kuruldu ve sayfayı aldı');
    down = true;
    check(await opens(), 'çalışan güncellendikten sonra da oyun çevrimdışı açılıyor');
    const fonts = await page.evaluate(async () => {
      const sizes = {};
      for (const weight of ['Medium', 'SemiBold', 'Bold']) {
        const cached = await caches.match(`fonts/Fredoka-${weight}.ttf`);
        sizes[weight] = cached ? (await cached.arrayBuffer()).byteLength : 0;
      }
      return sizes;
    });
    const fresh = Object.entries(fonts).every(([weight, size]) => size === statSync(join(dist, `fonts/Fredoka-${weight}.ttf`)).size);
    check(fresh, `önbellekteki yazı tipleri yeni dosyalar (${JSON.stringify(fonts)})`);
  } finally {
    await context.close();
    site.close();
  }
}

/** Senaryo kareleri: [ad, adres, [genişlik, yükseklik]]. */
const SCENES = [
  ['tr-start', '?scenario=start&lang=tr'],
  ['tr-mid', '?scenario=mid&lang=tr'],
  ['tr-council', '?scenario=council&lang=tr'],
  ['tr-late', '?scenario=late&lang=tr'],
  ['tr-offline', '?scenario=mid&lang=tr&offline=9000'],
  ['tr-ipo', '?scenario=ipo&lang=tr'],
  ['tr-listed', '?scenario=listed&lang=tr&scroll=market'],
  ['tr-city2', '?scenario=city2&lang=tr'],
  ['tr-settings', '?scenario=mid&lang=tr&sheet=settings'],
  // Tur 83: erişilebilirlik (en büyük yazı, renk körlüğüne uygun palet).
  ['tr-a11y-larger', '?scenario=listed&lang=tr&textSize=larger&scroll=market'],
  ['tr-a11y-settings', '?scenario=mid&lang=tr&textSize=larger&sheet=settings'],
  ['tr-a11y-colorblind', '?scenario=islands&lang=tr&palette=colorblind'],
  ['night-a11y-colorblind', '?scenario=islands&lang=tr&palette=colorblind&theme=night'],
  ['tr-islands', '?scenario=islands&lang=tr'],
  ['tr-island3', '?scenario=islands&lang=tr&island=3'],
  ['tr-skyline', '?scenario=skyline&lang=tr'],
  ['tr-desert', '?scenario=desert&lang=tr'],
  ['tr-snow', '?scenario=snow&lang=tr'],
  ['tr-map', '?scenario=snow&lang=tr&sheet=map'],
  ['tr-league', '?scenario=mid&lang=tr&league&sheet=league'],
  ['tr-league-private', '?scenario=mid&lang=tr&league&sheet=league&private'],
  ['tr-league-stars', '?scenario=mid&lang=tr&league&sheet=league&stars'],
  ['tr-deal', '?scenario=mid&lang=tr&deal=order'],
  ['tr-deal-caught', '?scenario=mid&lang=tr&deal=investor&caught'],
  ['en-mid', '?scenario=mid&lang=en'],
  ['en-deal', '?scenario=mid&lang=en&deal=order'],
  // Tur 84: Almanca.
  ['de-mid', '?scenario=mid&lang=de'],
  ['de-council', '?scenario=council&lang=de'],
  ['de-deal', '?scenario=mid&lang=de&deal=order'],
  ['de-islands', '?scenario=islands&lang=de'],
  ['de-listed', '?scenario=listed&lang=de&scroll=market'],
  ['de-settings', '?scenario=mid&lang=de&sheet=settings'],
  ['de-league', '?scenario=mid&lang=de&league&sheet=league'],
  ['de-map', '?scenario=snow&lang=de&sheet=map'],
  ['de-offline', '?scenario=mid&lang=de&offline=9000'],
  ['de-a11y-larger', '?scenario=listed&lang=de&textSize=larger&scroll=market'],
  ['night-de-mid', '?scenario=mid&lang=de&theme=night'],
  ['night-mid', '?scenario=mid&lang=tr&theme=night'],
  ['night-islands', '?scenario=islands&lang=tr&theme=night'],
  ['night-league', '?scenario=mid&lang=tr&theme=night&league&sheet=league'],
  ['night-deal', '?scenario=islands&lang=tr&theme=night&deal=investor'],
  ['desktop-mid', '?scenario=mid&lang=tr', [1440, 900]],
  ['desktop-islands', '?scenario=islands&lang=tr&theme=night', [1440, 900]],
  ['tablet-mid', '?scenario=mid&lang=tr', [1024, 1366]],
  // Play Store telefon kareleri: 1080 × 1920 (Play en çok 2:1 istiyor).
  ...['tr', 'en', 'de'].flatMap((lang) => ['mid', 'deal', 'islands', 'league'].map((shot) => [lang, shot])).map(([lang, shot]) => [
    `play-${lang}-${shot}`,
    shot === 'deal'
      ? `?scenario=mid&lang=${lang}&deal=order`
      : shot === 'league'
        ? `?scenario=mid&lang=${lang}&league&sheet=league`
        : `?scenario=${shot}&lang=${lang}`,
    [432, 768],
    2.5,
  ]),
];

async function shots(browser) {
  mkdirSync(SHOTS, { recursive: true });
  for (const [name, query, size, scale] of SCENES.filter(([name]) => name.startsWith(only))) {
    const [width, height] = size ?? [430, 932];
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale ?? 2 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(WEB + query);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1_200);
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    if (errors.length) throw new Error(`${name}: ${errors.join(' | ')}`);
    console.log(`kare: ${name}`);
    await page.close();
  }
}

/**
 * Tur 83: erişilebilirlik. Yazı boyu arayüzü büyütüyor (şehir değil) ve
 * sayfa yana taşmıyor; renk körlüğüne uygun palet zincir rengini değiştiriyor;
 * "Hareket: Azalt" şehri donduruyor; tercihler kayıtta kalıyor.
 */
async function accessibility(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  const zoom = () => page.evaluate(() => getComputedStyle(document.querySelector('.cards-inner')).zoom);
  const canvas = () => page.evaluate(() => document.querySelector('.city-host canvas')?.toDataURL() ?? '');
  const bakeryTile = () => page.evaluate(() => getComputedStyle(document.querySelector('#chain-bakery span[style*="gradient"]') ?? document.body).backgroundImage);
  // Senaryo: şehir kurulu, arabalar yolda (tercihler kayda yazılmıyor).
  await page.goto(`${WEB}?scenario=mid&lang=tr`);
  await page.waitForTimeout(1_500);
  check((await zoom()) === '1', 'yazı boyu varsayılanı normal');
  const moving = [await canvas()];
  await page.waitForTimeout(400);
  moving.push(await canvas());
  check(moving[0] !== moving[1], 'şehir varsayılanda canlı');
  const standardTile = await bakeryTile();

  await page.click('[data-testid="settings"]');
  await page.getByRole('radio', { name: 'En büyük', exact: true }).click();
  check((await zoom()) === '1.3', 'En büyük: kartlar 1,3 ölçekte');
  await page.getByRole('radio', { name: 'Renk körlüğüne uygun' }).click();
  await page.getByRole('radio', { name: 'Azalt', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  check((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) === 0, 'en büyük yazıda sayfa yana taşmıyor');
  check((await page.evaluate(() => getComputedStyle(document.querySelector('.stages')).flexDirection)) === 'column', 'en büyük yazıda kademeler alt alta (fiyat kesilmiyor)');
  check((await page.evaluate(() => document.documentElement.dataset.palette)) === 'colorblind', 'renk körlüğüne uygun palet açık');
  const friendlyTile = await bakeryTile();
  check(friendlyTile !== standardTile && friendlyTile.includes('rgb(240, 228, 66)'), 'fırının rengi renk körlüğüne uygun palette');
  // Donuk şehir: iki kare aynı (arabalar yerinde).
  const still = [await canvas()];
  await page.waitForTimeout(1_300);
  still.push(await canvas());
  check(still[0] === still[1], 'Hareket: Azalt — şehir donuk');
  await page.screenshot({ path: join(SHOTS, 'web-a11y.png') });
  // Balon da duruyor: sallanma ve nabız bir kez (yeniden başlamıyor).
  await page.goto(`${WEB}?scenario=mid&lang=tr&deal=order&motion=reduce`);
  await page.locator('.deal-bob').waitFor({ timeout: 10_000 });
  check((await page.evaluate(() => getComputedStyle(document.querySelector('.deal-bob')).animationIterationCount)) === '1', 'Hareket: Azalt — balon sallanmıyor (animasyon tekrarlanmıyor)');
  // Büyütülmüş kartta Holding başlığı Harita düğmesinin altında kalmıyor.
  for (const [width, scene, textSize] of [[360, 'listed', 'large'], [390, 'mid', 'large'], [430, 'snow', 'larger']]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${WEB}?scenario=${scene}&lang=tr&textSize=${textSize}`);
    await page.locator('#holding').waitFor({ timeout: 10_000 });
    await page.evaluate(() => document.fonts.ready);
    const overlap = await page.evaluate(() => {
      const title = document.querySelector('#holding > .row > span.display');
      const range = document.createRange();
      range.selectNodeContents(title);
      return range.getBoundingClientRect().right - document.querySelector('[data-testid="holding-map"]').getBoundingClientRect().left;
    });
    check(overlap <= 0, `${width} px, ${textSize}: Holding başlığı Harita düğmesinin altında kalmıyor${overlap > 0 ? ` (${overlap.toFixed(0)} px biniyor)` : ''}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });

  // Gerçek oyunda tercihler kayıtta: yeniden açınca aynı.
  await page.goto(WEB);
  await page.waitForTimeout(1_200);
  await page.click('[data-testid="settings"]');
  await page.getByRole('radio', { name: 'Büyük', exact: true }).click();
  await page.getByRole('radio', { name: 'Renk körlüğüne uygun' }).click();
  await page.getByRole('radio', { name: 'Azalt', exact: true }).click();
  await page.getByRole('radio', { name: 'Kısık', exact: true }).click();
  await page.reload();
  await page.waitForTimeout(1_200);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('lite.settings') ?? '{}'));
  check(stored.textSize === 'large' && stored.palette === 'colorblind' && stored.motion === 'reduce' && stored.volume === 'low', 'erişilebilirlik tercihleri kayıtta');
  check((await zoom()) === '1.15' && (await page.evaluate(() => document.documentElement.dataset.motion)) === 'reduce', 'yeniden açınca yazı boyu ve hareket yerinde');
  // Tur 88: hesap henüz yokken (lig açılmadı, bir dakika oynanmadı) iletide "Hesap: yok".
  await page.click('[data-testid="settings"]');
  const mail = decodeURIComponent((await page.getByRole('link', { name: 'Sorun bildir' }).getAttribute('href')) ?? '');
  const account = await accountOf(page);
  check(account ? mail.includes(`Hesap: ${account.id.slice(0, 8)} · `) : mail.includes('Hesap: yok · '), 'Sorun bildir: hesap yokken iletide "Hesap: yok"');
  await page.keyboard.press('Escape');
  check(errors.length === 0, `sayfada hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await context.close();
}

/**
 * Tur 84: Almanca. Cihaz dili Almancaysa oyun Almanca açılıyor; para ana
 * oyunun biçiminde ("25,54 Mio. ₺"); dil Ayarlar'dan değişiyor; uzun
 * birimler kasayı ve kademe fiyatlarını kesmiyor (sığmayan metin küçülüyor).
 */
async function german(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  /** Üç noktayla kesilen metinler (Range genişliği kutudan büyük). */
  const clipped = (selector) =>
    page.evaluate((selector) => {
      return [...document.querySelectorAll(selector)]
        .filter((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().width > el.getBoundingClientRect().width + 0.05;
        })
        .map((el) => el.textContent);
    }, selector);
  const PRICES = '[data-testid="cash"], [data-testid^="stage-"] .nowrap';

  await page.goto(`${WEB}?scenario=mid`);
  await page.waitForTimeout(1_200);
  check((await page.evaluate(() => document.documentElement.lang)) === 'de', 'cihaz dili Almanca: sayfa Almanca');
  check((await page.getByTestId('city-label').textContent()).startsWith('KASSE · STADT'), 'üst bilgi Almanca (KASSE · STADT)');
  check(/^\d{1,3},\d{1,2} (Tsd|Mio|Mrd|Bio)\. ₺$/.test(await page.getByTestId('cash').textContent()), `para Almanca biçimde: ${await page.getByTestId('cash').textContent()}`);
  check(await page.getByText('Engpass', { exact: false }).first().isVisible(), 'kartlar Almanca (Engpass)');
  for (const [width, scene] of [[390, 'mid'], [390, 'islands'], [390, 'council'], [390, 'listed&scroll=market'], [360, 'mid'], [360, 'council']]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${WEB}?scenario=${scene}&lang=de`);
    await page.waitForTimeout(900);
    const cut = await clipped(width >= 390 ? `${PRICES}, [data-testid="city-label"]` : PRICES);
    check(cut.length === 0, `Almanca ${width} px (${scene}): kasa ve fiyatlar kesilmiyor${cut.length ? ': ' + cut.join(' | ') : ''}`);
  }

  // Dil Ayarlar'dan: Türkçe, sonra yeniden Almanca.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}?scenario=mid`);
  await page.waitForTimeout(1_000);
  await page.click('[data-testid="settings"]');
  check(await page.getByRole('radio', { name: 'Gerät', exact: true }).first().isChecked(), 'dil: cihaz (Gerät) seçili');
  await page.getByRole('radio', { name: 'Türkçe', exact: true }).click();
  check((await page.getByTestId('city-label').textContent()).startsWith('KASA'), 'Türkçe seçince Türkçe');
  await page.getByRole('radio', { name: 'Deutsch', exact: true }).click();
  check((await page.getByTestId('city-label').textContent()).startsWith('KASSE'), 'Deutsch seçince yeniden Almanca');
  check((await page.locator('a[href$="privacy.html#de"]').count()) === 1, 'gizlilik bağlantısı sayfanın Almanca bölümüne');
  check(errors.length === 0, `sayfada hata yok${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await context.close();
}

let browser = null;
try {
  await start(process.execPath, ['tools/run-node-script.mjs', 'packages/lite-league/test/local-server.ts', String(LEAGUE_PORT)]);
  execFileSync('pnpm', ['--filter', '@capital/lite-web', 'build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_LEAGUE_URL: LEAGUE } });
  await start('pnpm', ['--filter', '@capital/lite-web', 'exec', 'vite', 'preview', '--port', String(WEB_PORT), '--strictPort', '--host', '127.0.0.1']);
  browser = await chromium.launch();
  if (!shotsOnly) {
    await e2e(browser);
    await unnamedDelete(browser);
    await accessibility(browser);
    await german(browser);
    await workerUpdate(browser);
  }
  await shots(browser);
  console.log('Lite web: uçtan uca test ve kareler tamam.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  stopAll();
  // Açık kalan bir boru ya da zamanlayıcı CI işini bekletmesin.
  process.exit(process.exitCode ?? 0);
}
