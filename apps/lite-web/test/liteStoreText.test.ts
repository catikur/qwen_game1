/**
 * Tur 113: Lite'ın mağaza metni oyuna bağlı. Açıklamanın iddiaları (zincirler
 * ve adaları, üç kademe, kilometre taşında ×2, 30 kişilik grup ve ilk beş,
 * dört şehir teması, üç fırsat, Genel Müdür) Lite modeliyle ve oyunun
 * sözlüğüyle karşılaştırılıyor; iki mağazanın metni yalnız platform
 * satırlarında ayrılıyor; ilk oyunculara giden test notu düğmeleri oyundaki
 * adlarıyla anıyor. Ana oyunun karşılığı `apps/web/test/storeText.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CHAINS, CITY_THEMES, DEAL_PATTERN, DISTRICTS, LEAGUE, MILESTONES, STAGES, stageRate } from '@capital/lite-model';
import { ANDROID, WEB } from '../src/l10nWeb';
import { parseSwiftTable, SWIFT_LANGS, type SwiftLang } from '../src/swiftL10n';

/** Depo kökü (testler /tmp'de tek parça koşuyor; yol cwd'den). */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}

const read = (path: string) => readFileSync(repo(path), 'utf8');
const README = read('ios-lite/store/README.md');
const SWIFT = read('ios-lite/App/Sources/L10n.swift');

interface Lang {
  code: SwiftLang;
  /** App Store bölümünün başlığı ve açıklamanın etiketi. */
  heading: string;
  label: string;
  /** Play açıklamasının ve test notunun blok başlığı. */
  block: string;
  /** Sayıların yazıyla adı (metin sayıyı yazıyla söylüyor). */
  words: Record<number, string>;
  /** İddiaların metindeki kalıbı. */
  stages: (n: string) => string;
  group: (n: number) => string;
  promote: (n: string) => string;
  doubles: string;
}

const LANGS: readonly Lang[] = [
  {
    code: 'tr',
    heading: 'Türkçe',
    label: 'Açıklama',
    block: 'Türkçe',
    words: { 3: 'üç', 5: 'beş' },
    stages: (n) => `${n} kademe`,
    group: (n) => `${n} kişilik grupta`,
    promote: (n) => `ilk ${n} üst bölüme`,
    doubles: 'hız ikiye katlanıyor',
  },
  {
    code: 'en',
    heading: 'English (U.S.)',
    label: 'Description',
    block: 'English',
    words: { 3: 'three', 5: 'five' },
    stages: (n) => `${n} stages`,
    group: (n) => `group of ${n}`,
    promote: (n) => `top ${n} move up`,
    doubles: 'double your speed',
  },
  {
    code: 'de',
    heading: 'Deutsch',
    label: 'Beschreibung',
    block: 'Deutsch',
    words: { 3: 'drei', 5: 'fünf' },
    stages: (n) => `${n} Stufen`,
    group: (n) => `Gruppe von ${n}`,
    promote: (n) => `besten ${n} steigen auf`,
    doubles: 'verdoppeln dein Tempo',
  },
];

/** README'nin bir bölümü: başlığından bir sonraki `## `'a kadar. */
function section(heading: string): string {
  const start = README.indexOf(`## ${heading}\n`);
  assert.ok(start >= 0, `bölüm yok: ${heading}`);
  const end = README.indexOf('\n## ', start + 3);
  return README.slice(start, end < 0 ? undefined : end);
}

/** Bölümde bir etiketten sonraki ilk kod bloğu. */
function codeAfter(text: string, label: string): string {
  const at = text.indexOf(`**${label}**`);
  assert.ok(at >= 0, `etiket yok: ${label}`);
  const block = /```\n([\s\S]*?)\n```/.exec(text.slice(at));
  assert.ok(block, `${label}: kod bloğu yok`);
  return block[1]!;
}

/** `**Etiket** (n)` bloğu: metin ve parantezdeki sayı. */
function counted(text: string, label: string): { text: string; count: number } {
  const block = new RegExp(`\\*\\*${label}\\*\\* \\((\\d+)\\)\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\``).exec(text);
  assert.ok(block, `${label}: sayılı blok yok`);
  return { text: block[2]!, count: Number(block[1]) };
}

function appStore(lang: Lang): string {
  return codeAfter(section(lang.heading), lang.label);
}

function play(lang: Lang): string {
  return counted(section('Google Play: tam açıklama'), lang.block).text;
}

/** Oyunun sözlüğü: iOS'unki ve Android'in (web ve Android farkları üstünde). */
function tables(code: SwiftLang): { ios: Record<string, string>; android: Record<string, string> } {
  const ios = parseSwiftTable(SWIFT, code);
  return { ios, android: { ...ios, ...WEB[code], ...ANDROID[code] } };
}

function lower(text: string, code: SwiftLang): string {
  return text.toLocaleLowerCase(code);
}

/** Bir sözcüğü içeren tek madde satırı (iddialar `•` satırlarında). */
function lineWith(text: string, needle: string, code: SwiftLang): string {
  const lines = text.split('\n').filter((line) => line.startsWith('• ') && lower(line, code).includes(lower(needle, code)));
  assert.equal(lines.length, 1, `"${needle}" ${lines.length} satırda`);
  return lower(lines[0]!, code);
}

/** Sözcüklerin satırda bu sırayla geçmesi. */
function inOrder(line: string, names: readonly string[], what: string): void {
  let from = 0;
  for (const name of names) {
    const at = line.indexOf(name, from);
    assert.ok(at >= 0, `${what}: "${name}" yok ya da sırası yanlış (${line})`);
    from = at + name.length;
  }
}

function word(lang: Lang, n: number): string {
  const text = lang.words[n];
  assert.ok(text, `${lang.code}: ${n} sayısının yazıyla adı tabloda yok (metni ve tabloyu güncelle)`);
  return text;
}

test('Açıklamanın iddiaları Lite modeliyle ve oyunun sözlüğüyle aynı (iki mağaza, üç dil)', () => {
  const island = Object.fromEntries(DISTRICTS.map((district) => [district.id, district.island]));
  const home = CHAINS.filter((chain) => island[chain.district] === 0).map((chain) => chain.id);
  const islands = CHAINS.filter((chain) => island[chain.district] !== 0).map((chain) => chain.id);
  assert.ok(home.length > 0 && islands.length > 0);
  // Kilometre taşı hızı ikiye katlıyor: seviyenin payı dışında ×2.
  const first = MILESTONES[0]!;
  assert.equal(stageRate(0, first) / stageRate(0, first - 1) / (first / (first - 1)), 2);
  const deals = [...new Set(DEAL_PATTERN)];

  for (const lang of LANGS) {
    const { ios: t } = tables(lang.code);
    const name = (key: string) => t[key] ?? assert.fail(`${lang.code}: ${key} sözlükte yok`);
    for (const [store, text] of [['App Store', appStore(lang)], ['Play', play(lang)]] as const) {
      const what = `${lang.code} · ${store}`;
      const lowered = lower(text, lang.code);
      // Zincirler: ana adanınkiler ';' önünde, adalarınki ardında, modelin sırasıyla.
      const chains = lineWith(text, name(`chain.${home[0]}`), lang.code);
      const [before, after = ''] = chains.split(';');
      inOrder(before!, home.map((id) => lower(name(`chain.${id}`), lang.code)), `${what} · ana adanın zincirleri`);
      inOrder(after, islands.map((id) => lower(name(`chain.${id}`), lang.code)), `${what} · adaların zincirleri`);
      assert.ok(lowered.includes(lower(lang.stages(word(lang, STAGES.length)), lang.code)), `${what}: ${STAGES.length} kademe`);
      assert.ok(lowered.includes(lower(lang.doubles, lang.code)), `${what}: kilometre taşında ×2`);
      assert.ok(text.includes(lang.group(LEAGUE.groupSize)), `${what}: ${LEAGUE.groupSize} kişilik grup`);
      assert.ok(lowered.includes(lower(lang.promote(word(lang, LEAGUE.promote)), lang.code)), `${what}: ilk ${LEAGUE.promote} çıkıyor`);
      // Şehir temaları ve fırsatlar: adların başı tek satırda (metin çoğul ve bileşik kullanıyor).
      const themes = CITY_THEMES.map((theme) => lower(name(`theme.${theme}`), lang.code).slice(0, 5));
      inOrder(lineWith(text, themes[0]!, lang.code), themes, `${what} · ${CITY_THEMES.length} şehir teması`);
      const dealNames = deals.map((deal) => lower(name(`deal.${deal}`), lang.code).slice(0, 6));
      inOrder(lineWith(text, dealNames[0]!, lang.code), dealNames, `${what} · ${deals.length} fırsat`);
      assert.ok(text.includes(name('manager.title')), `${what}: ${name('manager.title')}`);
    }
  }
});

test('Play\'in metni App Store\'unkiyle yalnız platform satırlarında ayrılıyor; başka platformun adı yok', () => {
  const playSection = section('Google Play: tam açıklama');
  for (const lang of LANGS) {
    const ios = appStore(lang);
    const { text: android, count } = counted(playSection, lang.block);
    assert.equal(count, android.length, `${lang.code}: parantezdeki sayı metnin uzunluğu değil`);
    assert.ok(android.length <= 4000 && ios.length <= 4000, `${lang.code}: 4000 karakteri aşıyor`);
    const a = ios.split('\n');
    const b = android.split('\n');
    assert.equal(a.length, b.length, `${lang.code}: satır sayısı farklı`);
    const differing = a.filter((line, index) => line !== b[index]);
    assert.equal(differing.length, 2, `${lang.code}: ${differing.length} satır farklı`);
    for (const line of differing) assert.match(line, /Game[ -]Center|iPhone/, `${lang.code}: platformla ilgisiz satır değişmiş: ${line}`);
    assert.doesNotMatch(android, /Game[ -]Center|iPhone|iPad|App Store|Apple|\biOS\b/, `${lang.code}: Play metninde başka platform`);
    assert.doesNotMatch(ios, /Android|Google|Play Store/, `${lang.code}: App Store metninde Android`);
  }
});

test('Test notu üç dilde, Play\'in 500 karakterine sığıyor; düğmeler oyundaki adlarıyla', () => {
  const notes = section('Test sürümü (TestFlight ve Play kapalı testi)');
  assert.match(notes, /info@conforcus\.com/);
  for (const lang of LANGS) {
    const { text, count } = counted(notes, lang.block);
    assert.equal(count, text.length, `${lang.code}: parantezdeki sayı metnin uzunluğu değil`);
    assert.ok(text.length <= 500, `${lang.code}: ${text.length} karakter (Play en çok 500)`);
    // Aynı not iki mağazada: düğme adları iOS'ta ve Android'de aynı olmalı.
    for (const [platform, t] of Object.entries(tables(lang.code))) {
      const report = `${t['settings.title']} → ${t['settings.report']}`;
      assert.ok(text.includes(report), `${lang.code} · ${platform}: "${report}" notta yok`);
      assert.ok(text.includes(t['link.title']!), `${lang.code} · ${platform}: "${t['link.title']}" notta yok`);
    }
  }
  assert.deepEqual(LANGS.map((lang) => lang.code), [...SWIFT_LANGS]);
});
