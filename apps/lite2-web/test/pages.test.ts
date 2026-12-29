/** Gizlilik, destek ve hesap silme sayfaları: üç dil, doğru adres, sunucunun gerçek süreleri, oyundaki düğmelerin gerçek adları. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { LANGS, TEXTS, type Lang } from '../src/text';

let root = process.cwd();
while (!existsSync(join(root, 'pnpm-workspace.yaml'))) root = dirname(root);
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const PUBLIC = 'apps/lite2-web/public';
const PAGES = ['privacy', 'support', 'delete-account'] as const;
const pages = Object.fromEntries(PAGES.map((name) => [name, read(`${PUBLIC}/${name}.html`)])) as Record<(typeof PAGES)[number], string>;
/** Sayfanın bir dildeki bölümü, etiketsiz. */
const part = (name: (typeof PAGES)[number], lang: Lang): string => {
  const [, found] = new RegExp(`id="${lang}"([\\s\\S]*?)(?:<section id="|<footer)`).exec(pages[name]) ?? [];
  assert.ok(found, `${name}: ${lang} bölümü yok`);
  return found.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
};
const number = (path: string, name: string): string => {
  const [, found] = new RegExp(`const ${name} = (\\d+)`).exec(read(path)) ?? [];
  assert.ok(found, `${name} yok`);
  return found;
};

test('üç sayfa da üç dilde, destek adresiyle; bu oyunda olmayan bir şey yok', () => {
  for (const name of PAGES) {
    for (const lang of LANGS) assert.ok(part(name, lang).includes('info@conforcus.com'), `${name} ${lang}: adres`);
    // Apple'ın iki hizmeti yalnız eski iPhone uygulamasının bölümünde.
    assert.doesNotMatch(pages[name].replace(/<section>\s*<h2 data-old-app>[\s\S]*?<\/section>/g, ''), /App Attest|Game Center|gmail|\bTODO\b/i, name);
    for (const [, mail] of pages[name].matchAll(/mailto:([^"?]+)/g)) assert.equal(mail, 'info@conforcus.com');
  }
});

test('bağlar var olan dosyalara ve bölümlere', () => {
  for (const name of PAGES)
    for (const [, href] of pages[name].matchAll(/(?:href|src)="(?!https:|mailto:)([^"]+)"/g)) {
      const [file, anchor] = href!.split('#');
      if (file) assert.ok(existsSync(join(root, PUBLIC, file)), `${name}: ${href}`);
      if (anchor) assert.ok((file ? read(`${PUBLIC}/${file}`) : pages[name]).includes(`id="${anchor}"`), `${name}: ${href}`);
    }
});

test('süreler sunucununkiyle aynı', () => {
  const src = 'packages/lite-league/src';
  const runs = number(`${src}/city.ts`, 'RUN_DAYS');
  const unnamed = number(`${src}/app.ts`, 'UNNAMED_RETENTION_DAYS');
  const accounts = number(`${src}/accounts.ts`, 'PLAYERS_PER_HOUR');
  const days: Record<Lang, (n: string) => string> = { tr: (n) => `${n} gün`, en: (n) => `${n} days`, de: (n) => `${n} Tage` };
  const made: Record<Lang, string> = { tr: `en çok ${accounts} hesap`, en: `at most ${accounts} accounts`, de: `höchstens ${accounts} Konten` };
  for (const lang of LANGS) {
    const text = part('privacy', lang);
    for (const say of [days[lang](runs), days[lang](unnamed), days[lang]('30'), made[lang]]) assert.ok(text.includes(say), `${lang}: ${say}`);
    assert.ok(part('delete-account', lang).includes(days[lang](unnamed)), `${lang}: silme sayfası`);
  }
});

test('IP sayacının ne zaman silindiği: sunucu saatinde değil, sonraki kayıtta ya da haftalık temizlikte siliyor; bugünkü Lite\'ın sayfasında da', () => {
  const says: Record<Lang, RegExp> = { tr: /IP adresinin o saatle[^;]*haftalık temizlikte siliniyor;/, en: /hash of your IP address[^;]*weekly clean-up;/, de: /Hash deiner IP-Adresse[^;]*wöchentlichen Bereinigung;/ };
  for (const page of [pages.privacy, read('apps/lite-web/public/privacy.html')]) {
    assert.doesNotMatch(page, /iki saat|two hours|zwei Stunden/);
    for (const lang of LANGS) assert.match(page, says[lang], lang);
  }
});

test('gizlilik: öbür oyuncuların gördükleri ve eski kayıttan okunanlar eksiksiz; silme sayfası telefonun yedeğini söylüyor', () => {
  const words: Record<Lang, [string[], string[], string[]]> = {
    tr: [['en iyi satışını', 'sıranı', 'yıldız sayını', 'cihaz türünü'], ['görevlerde'], ['iCloud']],
    en: [['best sale', 'rank', 'star count', 'device type'], ['tasks'], ['iCloud']],
    de: [['besten Verkauf', 'Platz', 'Zahl deiner Sterne', 'Gerätetyp'], ['Aufgaben'], ['iCloud']],
  };
  for (const lang of LANGS) {
    const [seen, read2, backup] = words[lang];
    const rows = pages.privacy.split(/<li>|<p>/).map((row) => row.replace(/<[^>]+>/g, ''));
    for (const list of [seen, read2]) assert.ok(rows.some((row) => list.every((word) => row.includes(word)) && (list === seen ? /ligdeki öbür|other players|andere Spieler/i : /eski Lite|old Lite|alte Lite/i).test(row)), `${lang}: ${list.join()}`);
    for (const word of backup) assert.ok(part('delete-account', lang).includes(word), `${lang}: ${word}`);
  }
});

test('eski iPhone uygulaması da bu sayfayı açıyor: Apple\'a giden iki şey üç dilde yazılı, yeni oyunun kullanmadığı da', () => {
  // Hesap onda ilk satışta değil, lige katılınca; sildiği yer de başka.
  const own: Record<Lang, RegExp[]> = {
    tr: [/Yeni oyun ikisini de kullanmıyor/, /lige katılınca/, /oyun kaydın/, /Lig → Hesabı sil/],
    en: [/The new game uses neither/, /join the league/, /game save/, /League → Delete account/],
    de: [/Das neue Spiel nutzt beides nicht/, /der Liga beitrittst/, /Spielstand/, /Liga → Konto löschen/],
  };
  for (const lang of LANGS) {
    const [, text = ''] = new RegExp(`id="${lang}"[\\s\\S]*?<h2 data-old-app>([\\s\\S]*?)</section>`).exec(pages.privacy) ?? [];
    for (const say of [/Game Center/, /App Attest/, /https:\/\/www\.apple\.com\/legal\/privacy\//, ...own[lang]]) assert.match(text, say, lang);
  }
});

test('arsa ve bölüm her yerde oyundaki adıyla', () => {
  for (const text of [read('apps/lite2-web/src/text/en.ts'), pages.support]) assert.doesNotMatch(text, /\b(?:on an? |empty |the )lots?\b/);
  for (const text of [read('apps/lite2-web/src/text/de.ts'), pages.support]) assert.doesNotMatch(text, /Grundstück|Spielklasse/);
});

test('sayfalar düğmelerin oyundaki adlarını söylüyor', () => {
  for (const lang of LANGS) {
    const { tabs, menu, report, league } = TEXTS[lang];
    const has = (name: (typeof PAGES)[number], ...words: string[]): void => words.forEach((word) => assert.ok(part(name, lang).toLowerCase().includes(word.toLowerCase()), `${name} ${lang}: ${word}`));
    has('privacy', tabs.league, league.account, league.erase, menu, report.open);
    has('support', tabs.league, league.account, league.moveGo, league.claimLabel, league.bring, league.erase, menu, report.open);
    has('delete-account', tabs.league, league.account, league.erase, menu, league.id('…').replace(/\W*…$/, ''));
  }
});

test('oyunun sayfası: adı CapitalForge Lite, aramalarda çıkıyor, açıklaması var', () => {
  const page = read('apps/lite2-web/index.html');
  assert.match(page, /<title>Şehri sen kur · CapitalForge Lite<\/title>/);
  assert.doesNotMatch(page, /noindex/);
  const [, text = ''] = /<meta name="description" content="([^"]+)"/.exec(page) ?? [];
  assert.ok(text.length >= 50 && text.length <= 160, `açıklama ${text.length} harf`);
  const now = JSON.parse(read(`${PUBLIC}/manifest.webmanifest`)) as { name: string; short_name: string };
  const before = JSON.parse(read('apps/lite-web/public/manifest.webmanifest')) as typeof now;
  assert.deepEqual([now.name, now.short_name], [before.name, before.short_name], 'ana ekrandaki ad aynı kalıyor');
});

test('oyuncu yapım adını ("Lite 2") hiçbir yerde görmüyor', () => {
  const files = ['index.html', 'moved/index.html', ...['src', 'src/text', 'src/league', 'public'].flatMap((dir) => readdirSync(join(root, 'apps/lite2-web', dir)).map((name) => `${dir}/${name}`))].filter((path) => /\.(html|tsx?|webmanifest)$/.test(path));
  assert.ok(files.length > 40, `${files.length} dosya`);
  for (const path of files) {
    const shown = read(`apps/lite2-web/${path}`).replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(shown, /Lite 2/, path);
  }
});
