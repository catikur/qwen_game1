/**
 * Tur 84: üç dil. Sözlüklerin tek kaynağı iOS'un `L10n.swift`'i; web ve
 * Android'in farkları `l10nWeb.ts`'de. Her dilde aynı anahtarlar, aynı
 * biçim belirteçleri (aynı sırada); Almancada yüzde işaretinden önce
 * bölünmeyen boşluk; İngilizceyle aynı kalan Almanca değer yalnızca bilerek.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ANDROID, WEB } from '../src/l10nWeb';
import { parseSwiftTable, SWIFT_LANGS } from '../src/swiftL10n';

/** Depo kökü (testler /tmp'de tek parça koşuyor; yol cwd'den). */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}

const source = readFileSync(repo('ios-lite/App/Sources/L10n.swift'), 'utf8');
const swift = Object.fromEntries(SWIFT_LANGS.map((lang) => [lang, parseSwiftTable(source, lang)])) as Record<(typeof SWIFT_LANGS)[number], Record<string, string>>;

/** Argüman alan belirteçler, sırasıyla (%% hariç). */
function args(pattern: string): string[] {
  return [...pattern.matchAll(/%(%|@|l{0,2}d|\.\d+f)/g)].map((match) => match[1]!).filter((kind) => kind !== '%');
}

/** Belirteç olmayan yüzde işaretleri: argümanlı metinde "%%" olmalı, tek "%" format'ı bozar. */
function lonePercents(pattern: string): number {
  return pattern.replace(/%(%|@|l{0,2}d|\.\d+f)/g, '').split('%').length - 1;
}

/** Ekranda görünen yüzde işaretlerinin hemen öncesi (argümanlıda "%%", argümansızda "%"). */
function beforePercent(pattern: string): string[] {
  const out: string[] = [];
  const literal = args(pattern).length > 0 ? /(.?)%%/gu : /(.?)%(?!%|@|l{0,2}d|\.\d+f)/gu;
  for (const match of pattern.matchAll(literal)) out.push(match[1]!);
  return out;
}

/** Almancada İngilizceyle aynı kalması doğru olanlar (ad, sembol, ortak sözcük). */
const SAME_IN_GERMAN = new Set([
  'app.title', 'header.income', 'buy.one', 'buy.ten', 'stage.coffee.2', 'stage.fashion.2', 'district.technopark',
  'league.division.bronze', 'league.division.gold', 'league.code', 'link.code', 'platform.web', 'platform.android',
  'deal.investor', 'stage.rate', 'holding.title', 'city.featured', 'settings.lang.tr', 'settings.lang.en',
  'settings.lang.de', 'settings.textSize.normal', 'settings.palette.standard', 'settings.support', 'sync.offline',
]);

test('L10n.swift: üç dilin anahtarları aynı', () => {
  const keys = Object.keys(swift.tr).sort();
  assert.ok(keys.length > 250, `Türkçe sözlük ayrıştırılamadı (${keys.length} anahtar)`);
  for (const lang of SWIFT_LANGS) assert.deepEqual(Object.keys(swift[lang]).sort(), keys, `${lang} anahtarları Türkçeyle aynı değil`);
});

test('L10n.swift: her anahtarın biçim belirteçleri her dilde aynı sırada', () => {
  for (const key of Object.keys(swift.tr)) {
    for (const lang of SWIFT_LANGS) {
      assert.deepEqual(args(swift[lang][key]!), args(swift.tr[key]!), `${lang} · ${key}: "${swift[lang][key]}"`);
      if (args(swift[lang][key]!).length > 0) assert.equal(lonePercents(swift[lang][key]!), 0, `${lang} · ${key}: tek % (olmalı: %%)`);
    }
  }
});

test('Almanca: yüzde işaretinden önce bölünmeyen boşluk ("45 %")', () => {
  let checked = 0;
  for (const [key, value] of Object.entries({ ...swift.de, ...WEB.de, ...ANDROID.de })) {
    for (const before of beforePercent(value)) {
      checked += 1;
      assert.equal(before, ' ', `de · ${key}: "${value}"`);
    }
  }
  assert.ok(checked >= 10, `yalnızca ${checked} yüzde işareti bulundu`);
});

test('Almanca: İngilizceyle aynı kalan değer yalnızca listede', () => {
  const same = [swift, WEB, ANDROID].flatMap((group) => Object.keys(group.en).filter((key) => group.de[key] === group.en[key]));
  assert.deepEqual(same.filter((key) => !SAME_IN_GERMAN.has(key)), [], 'çevrilmemiş görünen Almanca metin');
});

test('Web ve Android farkları: her dilde aynı anahtarlar ve belirteçler', () => {
  for (const group of [WEB, ANDROID]) {
    const keys = Object.keys(group.tr).sort();
    assert.ok(keys.length > 0);
    for (const lang of SWIFT_LANGS) {
      assert.deepEqual(Object.keys(group[lang]).sort(), keys, `${lang} web/Android anahtarları`);
      for (const key of keys) assert.deepEqual(args(group[lang][key]!), args(group.tr[key]!), `${lang} · ${key}`);
    }
  }
});

test('Dil seçici: her dil kendi adıyla, her sözlükte aynı', () => {
  for (const lang of SWIFT_LANGS) {
    assert.equal(swift[lang]['settings.lang.tr'], 'Türkçe');
    assert.equal(swift[lang]['settings.lang.en'], 'English');
    assert.equal(swift[lang]['settings.lang.de'], 'Deutsch');
  }
});

test('Swift: Almanca dil seçimi, cihaz dili ve sayfa bağlantısı', () => {
  const settings = readFileSync(repo('ios-lite/App/Sources/Settings.swift'), 'utf8');
  assert.match(settings, /case system, tr, en, de\b/);
  assert.match(source, /case tr, en, de\b/);
  assert.match(source, /code == "de" \? \.de/);
  const project = readFileSync(repo('ios-lite/App/project.yml'), 'utf8');
  assert.match(project, /CFBundleLocalizations:\n\s+- tr\n\s+- en\n\s+- de\n/);
});

/** TrueType `cmap` tablosundaki kod noktaları (biçim 4 ve 12). */
function codepoints(font: Buffer): Set<number> {
  const tables = font.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < tables; i += 1) if (font.toString('latin1', 12 + 16 * i, 16 + 16 * i) === 'cmap') cmap = font.readUInt32BE(20 + 16 * i);
  const out = new Set<number>();
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i += 1) {
    const at = cmap + font.readUInt32BE(cmap + 8 + 8 * i);
    const format = font.readUInt16BE(at);
    if (format === 4) {
      const segments = font.readUInt16BE(at + 6) / 2;
      for (let s = 0; s < segments; s += 1) {
        const end = font.readUInt16BE(at + 14 + 2 * s);
        const start = font.readUInt16BE(at + 16 + 2 * segments + 2 * s);
        if (start !== 0xffff) for (let c = start; c <= end; c += 1) out.add(c);
      }
    } else if (format === 12) {
      for (let g = 0; g < font.readUInt32BE(at + 12); g += 1) {
        for (let c = font.readUInt32BE(at + 16 + 12 * g); c <= font.readUInt32BE(at + 20 + 12 * g); c += 1) out.add(c);
      }
    }
  }
  return out;
}

test('Yazı tipleri Almancanın harflerini taşıyor (ß, ä ö ü, „ “, bölünmeyen boşluk)', () => {
  const missing = (lang: (typeof SWIFT_LANGS)[number], cover: Set<number>) =>
    new Set([...Object.values({ ...swift[lang], ...WEB[lang], ...ANDROID[lang] }).join('')].filter((ch) => ch.codePointAt(0)! > 32 && !cover.has(ch.codePointAt(0)!)));
  for (const name of ['Fredoka-Medium', 'Fredoka-SemiBold', 'Fredoka-Bold', 'Nunito-SemiBold', 'Nunito-Bold', 'Nunito-ExtraBold']) {
    const cover = codepoints(readFileSync(repo(`apps/lite-web/public/fonts/${name}.ttf`)));
    for (const ch of 'äöüÄÖÜß„“ ') assert.ok(cover.has(ch.codePointAt(0)!), `${name}: ${ch} yok`);
    // Türkçede de eksik olan (₺, →) yedek yazı tipinden geliyor; Almanca yenisini eklemiyor.
    const turkish = missing('tr', cover);
    assert.deepEqual([...missing('de', cover)].filter((ch) => !turkish.has(ch)), [], `${name}: Almancada yazı tipinde olmayan harf`);
  }
});

test('iOS: olay şeridinin politika satırı en büyük yazıda kesilmeden önce küçülüyor (Tur 85)', () => {
  const banner = readFileSync(repo('ios-lite/App/Sources/Views/L3Views.swift'), 'utf8');
  const policy = /Text\(L10n\.policyTitle\(policy\.kind\) \+ " · "[\s\S]*?\.accessibilityIdentifier\("policy"\)/.exec(banner)?.[0] ?? '';
  assert.ok(policy, 'L3Views.swift: politika satırı yok');
  assert.match(policy, /\.minimumScaleFactor\(0\.\d+\)/);
});
