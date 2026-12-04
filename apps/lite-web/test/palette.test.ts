/**
 * Tur 83: renk körlüğüne uygun palet. Zincirin taban rengi (çatı, pay çubuğu,
 * ikon) her görme türünde öbür zincirlerinkinden ayırt edilebilmeli.
 *
 * Benzetim: Machado, Oliveira ve Fernandes (2009), tam şiddet; fark OKLab'da
 * (×100). Standart palette en yakın iki zincir kırmızı-yeşil körlüğünde
 * neredeyse aynı görünüyor; uygun palette her türde en az 10.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { COLORBLIND_CHAIN, STANDARD_CHAIN } from '../src/theme';

const MATRICES: Record<string, number[][]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const linear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

function oklab([r, g, b]: number[]): [number, number, number] {
  const l = Math.cbrt(Math.max(0, 0.4122214708 * r! + 0.5363325363 * g! + 0.0514459929 * b!));
  const m = Math.cbrt(Math.max(0, 0.2119034982 * r! + 0.6806995451 * g! + 0.1073969566 * b!));
  const s = Math.cbrt(Math.max(0, 0.0883024619 * r! + 0.2817188376 * g! + 0.6299787005 * b!));
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function seen(hex: number, vision: string): [number, number, number] {
  const rgb = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(linear);
  const matrix = MATRICES[vision];
  if (!matrix) return oklab(rgb);
  return oklab(matrix.map((row) => Math.min(1, Math.max(0, row[0]! * rgb[0]! + row[1]! * rgb[1]! + row[2]! * rgb[2]!))));
}

/** En yakın iki zincirin farkı (×100) ve adları. */
function closest(colors: Record<string, number>, vision: string): { distance: number; pair: string } {
  let best = { distance: Infinity, pair: '' };
  const names = Object.keys(colors);
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const a = seen(colors[names[i]!]!, vision);
      const b = seen(colors[names[j]!]!, vision);
      const distance = 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (distance < best.distance) best = { distance, pair: `${names[i]}–${names[j]}` };
    }
  }
  return best;
}

const base = (palette: typeof COLORBLIND_CHAIN, night: boolean) =>
  Object.fromEntries(Object.entries(palette).map(([id, [, tone]]) => [id, night ? tone.dark : tone.light]));

test('renk körlüğüne uygun palet: her görme türünde iki zincir arası en az 10 (standart palette 2,6–4,2)', () => {
  for (const night of [false, true]) {
    for (const vision of ['normal', 'protan', 'deutan', 'tritan']) {
      const friendly = closest(base(COLORBLIND_CHAIN, night), vision);
      const standard = closest(base(STANDARD_CHAIN, night), vision);
      assert.ok(friendly.distance >= 10, `${vision}${night ? ' (gece)' : ''}: ${friendly.pair} ${friendly.distance.toFixed(1)}`);
      if (vision !== 'normal') assert.ok(friendly.distance > standard.distance, `${vision}: uygun palet standarttan iyi değil (${friendly.distance.toFixed(1)} ≤ ${standard.distance.toFixed(1)})`);
    }
  }
});

test('renk körlüğüne uygun palet iOS\'taki ile aynı (Theme.swift colorBlindChain)', () => {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  const swift = readFileSync(join(dir, 'ios-lite/App/Sources/Theme.swift'), 'utf8');
  const block = /static let colorBlindChain[\s\S]*?\n {4}\]/.exec(swift)?.[0] ?? '';
  for (const [id, [light, tone]] of Object.entries(COLORBLIND_CHAIN)) {
    const row = new RegExp(`\\.${id}: \\(0x([0-9A-F]{6}), 0x([0-9A-F]{6})\\)`).exec(block);
    assert.ok(row, `Theme.swift colorBlindChain: ${id} yok`);
    assert.equal(parseInt(row![1]!, 16), light.light, `${id} açık ton`);
    assert.equal(parseInt(row![2]!, 16), tone.light, `${id} taban`);
  }
});

test('iOS: palet değişince kök görünüm yeniden kurulmuyor (gözlenen değer, Bugbot #113)', () => {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  const read = (path: string) => readFileSync(join(dir, 'ios-lite/App/Sources', path), 'utf8');
  // RootView'un kimliği yalnız dile bağlı: palet ada sayfasını ve kaydırmayı sıfırlamasın.
  const ids = [...read('Views/RootView.swift').matchAll(/\.id\(([^)]*)\)/g)].map((match) => match[1]!);
  assert.ok(ids.length > 0, 'RootView.swift: .id yok');
  for (const id of ids) assert.doesNotMatch(id, /palette/, `RootView .id paleti içeriyor: ${id}`);
  // Jetonlar gözlenen bir değerden okunuyor: okuyan görünüm palet değişince yeniden çiziliyor.
  const theme = read('Theme.swift');
  assert.match(theme, /@Observable\s+final class PaletteState\s*\{\s*var colorBlind = false/);
  assert.match(theme, /static var colorBlind: Bool \{\s*get \{ paletteState\.colorBlind \}/);
  // Şehir Canvas'ı rengi çizimde okuyor: donuk şehir de palet değişince yeniden çiziliyor.
  assert.match(read('Views/CityView.swift'), /let colorBlind = Theme\.colorBlind[\s\S]*?\.id\(colorBlind\)/);
});

test('iOS: şehrin çatıları da renk körlüğüne uygun palette (web gibi)', () => {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  const city = readFileSync(join(dir, 'ios-lite/App/Sources/Views/CityView.swift'), 'utf8');
  // Web'in şehir paleti `chainColors`'ı kullanıyor; iOS'unki kendi tablosunu: önce uygun palete bakmalı.
  const body = /func chain\(_ id: ChainId\) -> \(Color, Color\) \{([\s\S]*?)\n {4}\}/.exec(city)?.[1] ?? '';
  assert.ok(body, 'CityView.swift: CityPalette.chain yok');
  const guard = body.indexOf('if Theme.colorBlind, let pair = Theme.colorBlindChain[id]');
  assert.ok(guard >= 0, 'CityPalette.chain renk körlüğüne uygun paleti okumuyor');
  assert.ok(guard < body.indexOf('switch'), 'uygun palet standart tablodan önce okunmalı');
});
