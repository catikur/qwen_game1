/**
 * Mağaza paketi (apps/lite2-app/store/README.md): üç dilde metinler mağazaların
 * sınırında, sayıları modelden, düğme adları oyunun sözlüğünden; oyunda
 * olmayanı söz vermiyor. İki mağazada aynı metin: hiçbirinde platform adı yok.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEAGUE } from '../../../packages/lite-model/src/league';
import { BUILDING_IDS, EDITIONS, FAMILY_IDS, MASTER_IDS } from '../../../packages/lite2-model/src/content';
import { LANGS, TEXTS, type Lang } from '../../lite2-web/src/text';
import { DEVICES, SHOTS } from '../store/captions.mjs';

const read = (path: string): string => readFileSync(path, 'utf8');
const README = read('apps/lite2-app/store/README.md');
const HEADINGS: Record<Lang, string> = { tr: 'Türkçe', en: 'English', de: 'Deutsch' };

/** Bölüm: başlığından bir sonraki `## `'a kadar. */
function section(heading: string): string {
  const found = README.split(/^## /m).find((part) => part.startsWith(`${heading}\n`));
  assert.ok(found, `bölüm yok: ${heading}`);
  return found;
}
/** `**Etiket** (n)` ve altındaki blok; parantezdeki sayı metnin uzunluğu. */
function block(text: string, label: string, max: number): string {
  const found = new RegExp(`\\*\\*${label}\\*\\* \\((\\d+)\\)\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\``).exec(text);
  assert.ok(found, `${label}: sayılı blok yok`);
  assert.equal(Number(found[1]), found[2]!.length, `${label}: parantezdeki sayı metnin uzunluğu değil`);
  assert.ok(found[2]!.length <= max, `${label}: ${found[2]!.length} karakter, sınır ${max}`);
  return found[2]!;
}
const store = (lang: Lang) => {
  const text = section(HEADINGS[lang]);
  return {
    subtitle: block(text, 'Alt başlık', 30),
    promo: block(text, 'Tanıtım metni', 170),
    keywords: block(text, 'Anahtar kelimeler', 100),
    short: block(text, 'Play kısa açıklaması', 80),
    description: block(text, 'Açıklama', 4000),
    notes: block(section('Sürüm notları'), HEADINGS[lang], 500),
    trial: block(section('Test sürümü'), HEADINGS[lang], 500),
  };
};

/** İddiaların o dildeki yazılışı. */
const CLAIMS: Record<Lang, (n: typeof N) => string[]> = {
  tr: (n) => [`${n.families} aile, ${n.buildings} bina`, `${n.rules} belediye kuralı, ${n.rivals} rakip, ${n.news} haber`, `${n.masters} ustadan`, `${n.group} kişilik grupta`, `ilk ${n.promote} üst lige`],
  en: (n) => [`${n.families} families, ${n.buildings} buildings`, `${n.rules} city rules, ${n.rivals} rivals, ${n.news} news stories`, `${n.masters} masters`, `group of ${n.group}`, `top ${n.promote} move up`],
  de: (n) => [`${n.families} Familien, ${n.buildings} Gebäude`, `${n.rules} Stadtregeln, ${n.rivals} Rivalen, ${n.news} Nachrichten`, `${n.masters} Meistern`, `Gruppe von ${n.group}`, `ersten ${n.promote} auf`],
};
const last = EDITIONS[3];
const N = { families: FAMILY_IDS.length, buildings: BUILDING_IDS.length, rules: last.rules, rivals: last.rivals, news: last.news, masters: MASTER_IDS.length, group: LEAGUE.groupSize, promote: LEAGUE.promote };

test('metinler üç dilde ve sınırların içinde; açıklama üç dilde aynı biçimde', () => {
  const shape = (text: string): string => text.split('\n').map((line) => (line.startsWith('• ') ? '•' : line === '' ? '' : line === line.toLocaleUpperCase() ? 'B' : 'p')).join('|');
  assert.equal(new Set(LANGS.map((lang) => shape(store(lang).description))).size, 1);
  assert.equal(new Set(LANGS.map((lang) => shape(store(lang).trial))).size, 1);
});

test('açıklamanın sayıları, ailelerin ve ustaların adları oyundaki gibi', () => {
  for (const lang of LANGS) {
    const { description, notes } = store(lang);
    for (const claim of CLAIMS[lang](N)) assert.ok(description.includes(claim), `${lang}: "${claim}" açıklamada yok`);
    assert.ok(notes.includes(CLAIMS[lang](N)[0]!), `${lang}: sürüm notunda aile ve bina sayısı`);
    let at = 0;
    for (const id of FAMILY_IDS) {
      const name = TEXTS[lang].family[id].toLocaleLowerCase(lang);
      at = description.toLocaleLowerCase(lang).indexOf(name, at);
      assert.ok(at >= 0, `${lang}: ${name} yok ya da sırası başka`);
    }
    // Ustaların adı da: açıklamadaki "gazeteci" oyunda "Muhabir"di.
    for (const id of ['baker', 'architect', 'journalist', 'pilot'] as const) {
      const name = TEXTS[lang].master[id].name.toLocaleLowerCase(lang).split(' ').at(-1)!;
      assert.ok(description.toLocaleLowerCase(lang).includes(name), `${lang}: ustalar arasında ${name} yok`);
    }
  }
});

test('adı geçen düğmeler oyunun sözlüğünden', () => {
  for (const lang of LANGS) {
    const { trial } = store(lang);
    const t = TEXTS[lang];
    for (const name of [`${t.menu} → ${t.report.open}`, t.tabs.league]) assert.ok(trial.includes(name), `${lang}: "${name}" test notunda yok`);
    assert.ok(store(lang).description.toLocaleLowerCase(lang).includes(t.league.title.toLocaleLowerCase(lang)), `${lang}: ${t.league.title}`);
    assert.ok(README.includes(`${t.tabs.league} → ${t.league.account} → ${t.league.erase}`), `${lang}: hesabı silmenin yolu`);
  }
});

test('iki mağazada aynı metin: platform adı yok; bugünkü Lite’tan kalma söz yok', () => {
  for (const lang of LANGS)
    for (const [part, text] of Object.entries(store(lang))) {
      assert.doesNotMatch(text, /iPhone|iPad|Android|Apple|Google|App Store|Play Store|TestFlight|Game[ -]Center/i, `${lang} ${part}`);
      assert.doesNotMatch(text, /borsa|halka arz|meclis|Genel Müdür|kilometre taş|stock|go public|milestone|General Manager|council|Börse|Meilenstein|Geschäftsführer/i, `${lang} ${part}`);
    }
  assert.doesNotMatch(section('İnceleme notları'), /App Attest|Game Center/);
});

test('sürüm notu paketin sürümüyle başlıyor', () => {
  const { version } = JSON.parse(read('apps/lite2-app/package.json')) as { version: string };
  for (const lang of LANGS) assert.equal(store(lang).notes.split('\n')[0], version, lang);
});

/** iPhone bildirimindeki sınıfın iki mağazadaki adı. */
const PRIVACY: Record<string, [string, string]> = {
  UserID: ['User ID', 'Kullanıcı kimlikleri'],
  OtherUserContent: ['Other User Content', 'Diğer kullanıcı içeriği'],
  GameplayContent: ['Gameplay Content', 'Uygulama etkileşimleri'],
};
test('gizlilik yanıtları iPhone bildirimiyle aynı sınıflar', () => {
  const manifest = read('apps/lite2-app/ios/App/App/PrivacyInfo.xcprivacy');
  const types = [...manifest.matchAll(/<string>NSPrivacyCollectedDataType(?!Purpose)(\w+)<\/string>/g)].map((match) => match[1]!);
  assert.deepEqual([...types].sort(), Object.keys(PRIVACY).sort());
  const answers = section('Gizlilik yanıtları');
  for (const names of Object.values(PRIVACY)) for (const name of names) assert.ok(answers.includes(`**${name}**`), name);
  assert.equal((answers.match(/^\| .*\*\*.*\|$/gm) ?? []).length, Object.keys(PRIVACY).length, 'başka sınıf yok');
});

test('adresler ve destek Conforcus’un', () => {
  const info = section('Uygulama bilgileri');
  for (const text of ['info@conforcus.com', 'Conforcus', 'com.catikur.capitalforgelite', 'CapitalForge Lite (17)', 'lite/privacy.html', 'lite/support.html', 'lite/delete-account.html']) assert.ok(info.includes(text), text);
  assert.deepEqual([...new Set(README.match(/[\w.+-]+@[\w-]+\.[a-z]+/g))], ['info@conforcus.com']);
});

test('görsellerin başlıkları üç dilde, kısa ve platformsuz', () => {
  assert.ok(SHOTS.length >= 4 && SHOTS.length <= 8, 'Play en çok 8 görsel alıyor');
  for (const shot of SHOTS)
    for (const lang of LANGS) {
      const caption: string = shot[lang];
      assert.ok(caption.length > 0 && caption.length <= 38, `${shot.name} ${lang}: ${caption.length} harf`);
      assert.doesNotMatch(caption, /iPhone|iPad|Android|Apple|Google/i);
    }
});

test('görsellerin boyları mağazaların istediği gibi, kareleri tarayıcı testinde çekiliyor', () => {
  const sizes = Object.fromEntries(Object.entries(DEVICES).map(([name, { screen: [width, height], scale }]) => [name, `${width * scale}×${height * scale}`]));
  assert.deepEqual(sizes, { iphone: '1290×2796', ipad: '2064×2752', android: '1080×1920' });
  const scenes = read('tools/lite2-web-e2e.mjs');
  assert.ok(scenes.includes("from '../apps/lite2-app/store/captions.mjs'"));
  for (const { name } of SHOTS) assert.ok(scenes.includes(`await take('${name}')`), `${name} karesi çekilmiyor`);
});

test('Play’in istediği simge ve tanıtım görseli de anlatılıyor', () => {
  const part = section('Ekran görüntüleri');
  assert.ok(part.includes('apps/lite2-web/public/icon-512.png') && part.includes('android-tanitim.png') && part.includes('1024 × 500'));
  const icon = readFileSync('apps/lite2-web/public/icon-512.png');
  assert.deepEqual([icon.readUInt32BE(16), icon.readUInt32BE(20)], [512, 512]);
  assert.ok(read('apps/lite2-app/store/images.mjs').includes('android-tanitim.png'));
});

test('mağaza görselleri işi yalnız yeni oyundan', () => {
  const work = read('.github/workflows/lite-store.yml');
  assert.match(work, /lite2-web-e2e\.mjs --only=magaza/);
  assert.match(work, /apps\/lite2-app\/store\/images\.mjs --strict/);
  assert.doesNotMatch(work, /ios-lite|lite-web-e2e|lite-android/);
});
