/** Renkler: yazılar gündüz de gece de okunuyor (WCAG AA, 4,5), renk körlüğü paletinde iyi ile kötü ayrılıyor. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MARK_COLORS } from '../src/scene/marks';

const css = readFileSync('apps/lite2-web/src/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** Seçicisi tam bu olan kuralların bildirimleri. */
const rule = (selector: string): Record<string, string> =>
  Object.fromEntries([...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1]!.trim() === selector).flatMap((m) => [...m[2]!.matchAll(/([\w-]+):\s*([^;]+)/g)].map((d) => [d[1]!, d[2]!.trim()])));

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  assert.match(full, /^#[0-9a-f]{6}$/i, `renk değil: ${hex}`);
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
};
const linear = (c: Rgb): Rgb => c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as Rgb;
const light = (hex: string): number => linear(rgb(hex)).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string): number => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

/** Viénot, Brettel ve Mollon (1999): kırmızı ya da yeşil konisi olmayan gözün gördüğü. */
const SEEN: Record<'protan' | 'deutan', number[][]> = {
  protan: [[0.11238, 0.88762, 0], [0.11238, 0.88762, 0], [0.00401, -0.00401, 1]],
  deutan: [[0.29275, 0.70725, 0], [0.29275, 0.70725, 0], [-0.02234, 0.02234, 1]],
};
const lab = (c: Rgb): Rgb => {
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [r, g, b] = c;
  const [x, y, z] = [f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), f(0.2126 * r + 0.7152 * g + 0.0722 * b), f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const apart = (a: string, b: string, eye: keyof typeof SEEN): number => {
  const see = (hex: string): Rgb => lab(SEEN[eye].map((row) => Math.max(0, row.reduce((sum, k, i) => sum + k * linear(rgb(hex))[i]!, 0))) as Rgb);
  const [p, q] = [see(a), see(b)];
  return Math.hypot(...p.map((x, i) => x - q[i]!));
};

const day = rule(':root');
const night = { ...day, ...rule(":root[data-light='night']") };
const looks: Record<string, Record<string, string>> = {
  gündüz: day,
  gece: night,
  'gündüz, palet': { ...day, ...rule(":root[data-palette='1']") },
  'gece, palet': { ...night, ...rule(":root[data-palette='1']"), ...rule(":root[data-palette='1'][data-light='night']") },
  gazete: { ...day, ...rule('.paper') },
  'gazete, palet': { ...day, ...rule(":root[data-palette='1']"), ...rule('.paper'), ...rule(":root[data-palette='1'] .paper") },
};

describe('renkler', () => {
  test('paletin gündüzü de gecesi de yazılmış', () => {
    for (const [plain, safe] of [['gündüz', 'gündüz, palet'], ['gece', 'gece, palet'], ['gazete', 'gazete, palet']] as const)
      for (const name of ['--good', '--good-fill', '--bad', '--bad-fill', '--mine', '--theirs']) assert.notEqual(looks[safe]![name], looks[plain]![name], `${safe} ${name}`);
  });

  for (const [name, look] of Object.entries(looks)) {
    test(`${name}: yazılar zemininden ayrılıyor`, () => {
      const pairs = [...['--ink', '--soft', '--good', '--bad'].flatMap((ink) => [[ink, '--page'], [ink, '--fill']]), ['--good', '--good-fill'], ['--bad', '--bad-fill']] as [string, string][];
      const low = pairs.filter(([ink, paper]) => contrast(look[ink]!, look[paper]!) < 4.5).map(([ink, paper]) => `${ink} ${paper} üstünde ${contrast(look[ink]!, look[paper]!).toFixed(2)}`);
      assert.deepEqual(low, []);
    });
  }

  test('yazısı ve zemini aynı kuralda yazan yerler de', () => {
    const low: string[] = [];
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const ink = body!.match(/(?:^|;)\s*color:\s*(#[0-9a-f]{3,6})\b/i)?.[1];
      const paper = body!.match(/background(?:-color)?:\s*([^;]+)/i)?.[1];
      if (!ink || !paper || /rgb\(/.test(paper)) continue;
      for (const hex of paper.match(/#[0-9a-f]{3,6}\b/gi) ?? []) if (contrast(ink, hex) < 4.5) low.push(`${selector!.trim()}: ${ink} ${hex} üstünde ${contrast(ink, hex).toFixed(2)}`);
    }
    assert.deepEqual(low, []);
  });

  test('palet açıkken iyi ile kötü kırmızı-yeşil körlüğünde de ayrı', () => {
    const near: string[] = [];
    const check = (what: string, good: string, bad: string): void => {
      for (const eye of ['protan', 'deutan'] as const) if (apart(good, bad, eye) < 20) near.push(`${what}, ${eye}: ${apart(good, bad, eye).toFixed(1)}`);
    };
    for (const name of ['gündüz, palet', 'gece, palet', 'gazete, palet']) {
      check(name, looks[name]!['--good']!, looks[name]!['--bad']!);
      check(`${name}, çubuk`, looks[name]!['--mine']!, looks[name]!['--theirs']!);
    }
    check('arsa çerçevesi', MARK_COLORS.safe.helps, MARK_COLORS.safe.hurts);
    assert.deepEqual(near, []);
    // Ölçü boşa çalışmıyor: bugünkü yeşil ile kırmızı bu gözde yakın.
    assert.ok(apart(day['--mine']!, day['--theirs']!, 'deutan') < 45);
  });
});
