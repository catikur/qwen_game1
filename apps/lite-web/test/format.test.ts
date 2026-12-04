/**
 * Tur 84: para, sayı ve süre üç dilde; birimler iOS'un `Format.swift`'iyle
 * aynı. Almanca ana oyunun biçimiyle: "1,23 Mio. ₺", "46,00 Tsd. ₺".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { duration, money, number, UNITS } from '../src/format';
import { setLang, type Lang } from '../src/lang';

/** Depo kökü (testler /tmp'de tek parça koşuyor; yol cwd'den). */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}

function inLang<T>(lang: Lang, run: () => T): T {
  setLang(lang);
  try {
    return run();
  } finally {
    setLang('tr');
  }
}

test('Almanca para ve sayı: ondalık virgül, Tsd./Mio./Mrd., ₺ sonda', () => {
  inLang('de', () => {
    assert.equal(money(1_234_567), '1,23 Mio. ₺');
    assert.equal(money(46_000), '46,00 Tsd. ₺');
    assert.equal(money(250_000_000), '250,0 Mio. ₺');
    assert.equal(money(3.2e9), '3,20 Mrd. ₺');
    assert.equal(money(500), '500 ₺');
    assert.equal(money(12.5), '12,5 ₺');
    assert.equal(number(-2_500), '-2,50 Tsd.');
  });
});

test('Türkçe ve İngilizce değişmedi', () => {
  inLang('tr', () => {
    assert.equal(money(1_234_567), '1,23 M ₺');
    assert.equal(money(3.2e9), '3,20 Mr ₺');
  });
  inLang('en', () => {
    assert.equal(money(1_234_567), '₺1.23 M');
    assert.equal(money(3.2e9), '₺3.20 B');
  });
});

test('Süre üç dilde, sıfır alt birim yazılmıyor', () => {
  assert.equal(inLang('de', () => duration(3_900)), '1 Std. 5 Min.');
  assert.equal(inLang('de', () => duration(120)), '2 Min.');
  assert.equal(inLang('de', () => duration(75)), '1 Min. 15 Sek.');
  assert.equal(inLang('de', () => duration(9)), '9 Sek.');
  assert.equal(inLang('tr', () => duration(3_900)), '1 sa 5 dk');
  assert.equal(inLang('en', () => duration(3_900)), '1h 5m');
});

test('Birimler Swift Format.swift ile aynı', () => {
  const swift = readFileSync(repo('ios-lite/App/Sources/Format.swift'), 'utf8');
  for (const lang of ['tr', 'en', 'de'] as const) {
    const line = new RegExp(`private static let ${lang}Units: \\[\\(Double, String\\)\\] = \\[(.*)\\]`).exec(swift);
    assert.ok(line, `Format.swift: ${lang}Units yok`);
    const units = [...line[1]!.matchAll(/\((1e\d+), "([^"]+)"\)/g)].map((match) => [Number(match[1]), match[2]]);
    assert.deepEqual(units, UNITS[lang].map(([scale, suffix]) => [scale, suffix]), `${lang} birimleri`);
  }
});
