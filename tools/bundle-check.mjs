// Açılış paketi denetimi (Tur 46): kurulum ekranının yolu küçük kalıyor mu.
//
// Kurulum ekranı için tarayıcının indirmesi gerekenler: index.html'in
// betiği, onun durağan içe aktarmaları (zincirleme), önden yüklenen
// modüller ve stil dosyası. Şehir sahnesi (three), oyun ekranı ve İngilizce
// sözlük bu yolda olmamalı; geç geliyorlar. Biri kurulumun yoluna ağır bir
// modül sokarsa (Tur 46'da `formatMoney` yatırım tahminiyle birlikte bütün
// simülasyonu taşıyordu) bütçe kırmızı yanar.
//
// Çalıştırma: pnpm build && node tools/bundle-check.mjs [dist]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = path.resolve(process.argv[2] ?? 'apps/web/dist');
/**
 * Kurulum ekranının yolu, gzip (KB); yazı tipleri hariç. Tur 46 öncesi 517 KB,
 * sonunda ~128 KB; Tur 73'te 151 KB. Tur 74'te oyunun Türkçe sözlükleri oyun
 * ekranına geçti (~141 KB), bütçe 160'tan 150'ye indi. Tur 79'da 147,1 KB;
 * Tur 80'de oyunun panelleri, göstergesi ve dünya metinleri de oyunla
 * iniyor (130,1 KB), bütçe 140. Tur 137'de 137,3 KB; Tur 138'de kayıt
 * okuyucusu, bina ve ürün tabloları, lig ve rehber metinleri de geç iniyor:
 * 124,9 KB, bütçe 130.
 */
const CRITICAL_BUDGET_KB = 130;
/**
 * Ana parçanın kendisi, gzip (KB). Tur 46 sonunda ~58 KB; Tur 73'te 74,6 KB,
 * Tur 74'te ~65 KB (bütçe 75'ten 70'e). Tur 79'da 69,7 KB; Tur 80'de 52,7 KB
 * (bütçe 60). Tur 137'de 59,1 KB; Tur 138'de 46,7 KB (bütçe 50).
 */
const ENTRY_BUDGET_KB = 50;
/** Kurulumun yolunda olmaması gerekenler. */
const LATE = [/^three-/, /^GameRoot-/, /^locale-en-/, /^locale-de-/];

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
}

const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const assetOf = (href) => path.basename(href);
const entry = /<script type="module"[^>]*src="([^"]+)"/.exec(html)?.[1];
if (!entry) throw new Error('index.html giriş betiği bulunamadı');
const preloads = [...html.matchAll(/<link rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => assetOf(m[1]));
const styles = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => assetOf(m[1]));

const assets = path.join(DIST, 'assets');
const read = (file) => fs.readFileSync(path.join(assets, file), 'utf8');
/** Durağan içe aktarmalar: `import{…}from"./x.js"` ve `import"./x.js"`; dinamik `import("…")` sayılmıyor. */
const staticImports = (code) =>
  [...code.matchAll(/(?:^|[;\n}])\s*import\s*(?:[^"'();]*?from\s*)?["']\.\/([^"']+\.js)["']/g)].map((m) => m[1]);

const critical = new Set();
const queue = [assetOf(entry), ...preloads];
while (queue.length) {
  const file = queue.shift();
  if (critical.has(file)) continue;
  critical.add(file);
  for (const dep of staticImports(read(file))) queue.push(dep);
}
for (const file of styles) critical.add(file);

const gzipKb = (file) => zlib.gzipSync(fs.readFileSync(path.join(assets, file)), { level: 9 }).length / 1024;
const rows = [...critical].map((file) => [file, gzipKb(file)]);
const total = rows.reduce((sum, [, kb]) => sum + kb, 0);
console.log('Kurulum ekranının yolu (gzip):');
for (const [file, kb] of rows) console.log(`  ${kb.toFixed(1).padStart(7)} KB  ${file}`);
console.log(`  ${total.toFixed(1).padStart(7)} KB  toplam\n`);

const late = [...critical].filter((file) => LATE.some((re) => re.test(file)));
check('Şehir sahnesi, oyun ekranı ve dil sözlükleri kurulumun yolunda değil', late.length === 0, late.join(', '));
check(`Kurulumun yolu ${CRITICAL_BUDGET_KB} KB'ın altında`, total <= CRITICAL_BUDGET_KB, `${total.toFixed(1)} KB`);
const entryKb = gzipKb(assetOf(entry));
check(`Ana parça ${ENTRY_BUDGET_KB} KB'ın altında`, entryKb <= ENTRY_BUDGET_KB, `${entryKb.toFixed(1)} KB`);

const files = fs.readdirSync(assets);
// Yazı tipleri ayrı dosya ve önden yükleniyor (Tur 46): CSS'e gömülü olsalar
// ilk çizimi bekletir, CSS'in değiştiği her yayında da yeniden inerler.
const fonts = files.filter((file) => file.endsWith('.woff2'));
const preloadedFonts = [...html.matchAll(/<link rel="preload" as="font"[^>]*href="([^"]+)"/g)].map((m) => assetOf(m[1]));
const embedded = styles.filter((file) => read(file).includes('data:font/'));
check('Yazı tipleri CSS\'te gömülü değil, her biri önden yükleniyor',
  fonts.length > 0 && embedded.length === 0 && fonts.every((file) => preloadedFonts.includes(file)),
  `${fonts.length} yazı tipi · ${preloadedFonts.length} önden${embedded.length ? ` · gömülü: ${embedded.join(', ')}` : ''}`);
// Önden yüklenen her yazı tipi oyunun kendi parçası (Tur 111 incelemesi): vitrinin
// kopyaları (`tanitim/fonts/`) oyunun her açılışında boşuna iniyordu.
const strayFonts = [...html.matchAll(/<link rel="preload" as="font"[^>]*href="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((href) => !/(^|\/)assets\/[^/]+\.woff2$/.test(href));
check('Oyunun sayfası yalnız oyunun yazı tiplerini önden yüklüyor', strayFonts.length === 0, strayFonts.join(', ') || `${preloadedFonts.length} yazı tipi`);
const game = files.find((file) => /^GameRoot-.*\.js$/.test(file));
check('Oyun ekranı ayrı parça ve şehir sahnesini o getiriyor', Boolean(game) && staticImports(read(game)).some((dep) => /^three-/.test(dep)), game ?? 'yok');
check('İngilizce ve Almanca sözlük ayrı parça', ['en', 'de'].every((locale) => files.some((file) => new RegExp(`^locale-${locale}-.*\\.js$`).test(file))));
// Kumanda (Tur 72): modülü kumanda bağlanınca iniyor. Oyun ekranı onu durağan
// içe aktarsa ekranla birlikte inerdi (Codex #102): ortak uç `padBridge.ts`'te.
const pad = files.find((file) => /^pad-.*\.js$/.test(file));
const gameGraph = new Set();
for (const queue = game ? [game] : []; queue.length; ) {
  const file = queue.shift();
  if (gameGraph.has(file)) continue;
  gameGraph.add(file);
  queue.push(...staticImports(read(file)));
}
check('Kumandanın modülü ayrı parça: ne kurulumun yolunda ne oyun ekranının durağan içe aktarmalarında',
  Boolean(pad) && !critical.has(pad) && !gameGraph.has(pad), pad ?? 'yok');

// Oyunun Türkçe sözlükleri (Tur 74): komut ve piyasa metinleri, finans
// panelleri kurulumun yolunda değil, oyun ekranıyla iniyorlar. Tur 80'de
// oyunun dünya metinleri, panelleri ve göstergesi de. Her sözlükten
// kaçışsız ilk metin aranıyor; biri giriş sözlüğüne geri dönerse kırmızı.
const firstText = (file) => {
  const source = fs.readFileSync(path.resolve(new URL('..', import.meta.url).pathname, file), 'utf8');
  return [...source.matchAll(/^\s*'[^']+':\s*'([^'\\{}]{12,})',?$/gm)][0]?.[1] ?? null;
};
const gameTexts = [
  'packages/core/src/i18n/tr/commands.ts',
  'packages/core/src/i18n/tr/markets.ts',
  'packages/core/src/i18n/tr/worldPlay.ts',
  'packages/ui/src/i18n/tr/finance.ts',
  'packages/ui/src/i18n/tr/trade.ts',
  'packages/ui/src/i18n/tr/panelsPlay.ts',
  'packages/ui/src/i18n/tr/hudPlay.ts',
  'packages/ui/src/i18n/tr/appPlay.ts',
].map((file) => [file, firstText(file)]);
const misplaced = gameTexts.filter(([, text]) => text !== null && [...critical].some((file) => file.endsWith('.js') && read(file).includes(text)));
check('Oyunun Türkçe sözlükleri (komutlar, piyasalar, dünya, finans, hatlar, paneller, gösterge, lig) kurulumun yolunda değil, oyun ekranıyla iniyor',
  gameTexts.every(([, text]) => text !== null) && misplaced.length === 0 && gameTexts.every(([, text]) => [...gameGraph].some((file) => read(file).includes(text))),
  misplaced.map(([file]) => path.basename(file)).join(', ') || gameTexts.map(([file]) => path.basename(file, '.ts')).join(', '));

// Kampanyanın hikâyesi (Tur 106): metinler içerik paketinde ama yalnız oyun
// ekranının senaryo pencereleri okuyor. Bölümün ilk girişi aranıyor; açılış
// paketine dönerse kırmızı.
const storySource = fs.readFileSync(path.resolve(new URL('..', import.meta.url).pathname, 'packages/content/src/campaignStory.ts'), 'utf8');
const storyText = storySource.match(/prologue:\s*'([^'\\]{24,})'/)?.[1] ?? null;
const storyInCritical = storyText !== null && [...critical].some((file) => file.endsWith('.js') && read(file).includes(storyText));
check('Kampanyanın hikâyesi kurulumun yolunda değil, oyun ekranıyla iniyor',
  storyText !== null && !storyInCritical && [...gameGraph].some((file) => read(file).includes(storyText)),
  storyText === null ? 'metin bulunamadı' : storyInCritical ? 'kurulumun yolunda' : 'campaignStory');

// Kayıt okuyucusu (Tur 138): göçler ve onların okuduğu bina ve ürün tabloları
// yalnız açılacak bir kayıt varsa iniyor. Açılışın ilk işi "kayıt var mı"
// sorusu; yeni oyuncu cevabı hayır olan soru için bütün binaları indiriyordu.
const migrated = [...critical].filter((file) => file.endsWith('.js') && /['"]textile_mill['"]/.test(read(file)));
check('Kayıt okuyucusu, bina ve ürün tabloları kurulumun yolunda değil',
  migrated.length === 0 && files.some((file) => file.endsWith('.js') && /['"]textile_mill['"]/.test(read(file))), migrated.join(', '));

// Kurulabilir oyun (Tur 48): hizmet çalışanı paketin her parçasını önbelleğe
// alıyor; biri listede yoksa çevrimdışı açılış o parçada kırılır.
const swPath = path.join(DIST, 'sw.js');
const sw = fs.existsSync(swPath) ? fs.readFileSync(swPath, 'utf8') : '';
const precache = JSON.parse(/const PRECACHE = (\[.*?\]);/.exec(sw)?.[1] ?? 'null') ?? [];
const missing = ['index.html', 'manifest.webmanifest', ...files.filter((file) => !file.endsWith('.map')).map((file) => `assets/${file}`)].filter(
  (file) => !precache.includes(file),
);
check('Hizmet çalışanı paketin her parçasını önbelleğe alıyor, haritaları almıyor',
  precache.length > 0 && missing.length === 0 && !precache.some((file) => file.endsWith('.map')) && /const VERSION = "[0-9a-f]{12}"/.test(sw),
  `${precache.length} dosya${missing.length ? ` · eksik: ${missing.slice(0, 3).join(', ')}` : ''}`);

// Web'in vitrini (Tur 111): üç dilin sayfası pakette, ama oyunun önbelleğinde
// değil. Oyunu kuran oyuncu tanıtımın ~2 MB karesini indirmiyor.
const vitrinPages = ['tanitim/index.html', 'tanitim/en/index.html', 'tanitim/de/index.html'];
check('Vitrinin üç sayfası pakette, hizmet çalışanının listesinde değil',
  vitrinPages.every((file) => fs.existsSync(path.join(DIST, file))) && !precache.some((file) => file.startsWith('tanitim/')),
  vitrinPages.filter((file) => !fs.existsSync(path.join(DIST, file))).join(', ') || `${precache.filter((file) => file.startsWith('tanitim/')).length} vitrin dosyası listede`);
// Oyunun adresi paylaşılınca vitrinin Türkçe kartı çıkıyor; kart pakette.
const shareCard = /<meta property="og:image" content="https:\/\/[^"]+?\/(tanitim\/paylasim-tr\.jpg)"/.exec(html)?.[1];
check('Oyunun sayfası paylaşımda önizleniyor: kart vitrinden, pakette',
  shareCard !== undefined && fs.existsSync(path.join(DIST, shareCard)) && /<meta name="twitter:card" content="summary_large_image"/.test(html),
  shareCard ?? 'og:image yok');
const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
const icons = manifest.icons ?? [];
check('Manifest kurulabilir: ad, kapsam, tam ekran, 192 ve 512 simgesi, maskelenebilir simge; dosyalar pakette',
  Boolean(manifest.name && manifest.short_name) && manifest.start_url === './' && manifest.scope === './' && manifest.display === 'standalone' &&
    ['192x192', '512x512'].every((size) => icons.some((icon) => icon.sizes === size)) && icons.some((icon) => icon.purpose === 'maskable') &&
    icons.every((icon) => fs.existsSync(path.join(DIST, icon.src)) && precache.includes(icon.src)) && html.includes('rel="manifest"'),
  `${icons.length} simge`);

if (failed > 0) {
  console.log(`\n${failed} kontrol kaldı.`);
  process.exit(1);
}
console.log('\nPaket bütçesi tamam.');
