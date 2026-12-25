/** Dükkânların uzmanlıkları (docs/LITE-2-TASARIMI.md §4.3): üçüncü seviyede iki yoldan biri. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAINS, EFFECT, FAMILY_IDS, FASHION, SPECS, SPEC_EFFECT, WHOLESALE, WHOLESALE_LONG,
  apply, canPlace, cityIncome, describeCity, fashionColor, newGame, own, replay, specPreview, specReady, stepGain, stockWorth, tileIncome,
  type Board, type BuildingId, type City, type Color, type Game, type NewsId, type OwnTile, type SpecId, type Tile,
} from '../src/index';
import { FULL, NEW, randomGame, run, setup } from './play';

const near = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${text} ${a} ≠ ${b}`);
type Spec = Readonly<Record<number, BuildingId | Tile>>;
const tilesOf = (spec: Spec): (Tile | null)[] => Array.from({ length: 25 }, (_, i) => { const t = spec[i]; return t === undefined ? null : typeof t === 'string' ? { k: t, l: 1 } : t; });

/** Düz arazide elle kurulmuş tahta. Karo 12 ortada; komşuları 7, 13, 17, 11. */
function board(spec: Spec, news?: NewsId): Board {
  const city: City = { ...describeCity(1, FULL), land: Array(25).fill(null), rules: [], rival: 'kemal' };
  return { city, tiles: tilesOf(spec), masters: [], day: 1, live: news ? { id: news, ready: false, tile: -1 } : null, boost: null };
}
const rate = (b: Board, i = 12, when?: 'now' | 'calm'): number => tileIncome(b, i, when).rate;
const shop = (k: BuildingId, spec?: SpecId, over: Partial<OwnTile> = {}): OwnTile => ({ k, l: 3, ...(spec ? { spec } : {}), ...over });
/** 12'deki dükkânın uzmanlığının `i` karosunda ettiği kat. */
const gain = (k: BuildingId, spec: SpecId, around: Spec, i = 12, when?: 'now' | 'calm'): number => rate(board({ ...around, 12: shop(k, spec) }), i, when) / rate(board({ ...around, 12: shop(k) }), i, when);

test('sekiz dükkân, on altı ayrı uzmanlık', () => {
  assert.deepEqual(Object.keys(SPECS).sort(), FAMILY_IDS.map((f) => CHAINS[f][2]).sort());
  assert.equal(new Set(Object.values(SPECS).flat()).size, 16);
});

// ------------------------------------------------------------------ etkiler
test('Fırın: saray tam zincirle çok kazanıyor; mahalle yanındaki başka dükkânları besliyor', () => {
  near(gain('bakery', 'palace', { 7: 'mill', 2: 'wheat' }), SPEC_EFFECT.palace);
  near(gain('bakery', 'palace', { 7: 'mill' }), 1);
  near(gain('bakery', 'local', { 7: 'boutique' }), 1);
  near(gain('bakery', 'local', { 7: 'boutique' }, 7, 'calm'), 1 + SPEC_EFFECT.local);
  near(gain('bakery', 'local', { 7: 'mill' }, 7), 1);
  near(gain('bakery', 'local', { 7: 'bakery' }, 7), 1);
});

test('Kafe: kitaplı kafe komşu dükkânlardan, paket servis iki karoya kadar başka dükkânlara', () => {
  near(gain('cafe', 'library', { 7: 'boutique', 13: 'bakery', 11: 'mill' }), (1 + 2 * (EFFECT.cafeOtherShop + SPEC_EFFECT.library) + EFFECT.cafeFlour) / (1 + 2 * EFFECT.cafeOtherShop + EFFECT.cafeFlour));
  for (const [i, factor] of [[7, 1 + SPEC_EFFECT.takeaway], [2, 1 + SPEC_EFFECT.takeaway], [1, 1]] as const) near(gain('cafe', 'takeaway', { [i]: 'boutique' }, i, 'calm'), factor, String(i));
  near(gain('cafe', 'takeaway', { 14: 'cafe' }, 14), 1);
});

test('Butik: terzihane moda gününde çok satıyor, günlük giyim renge bakmıyor ve her günkü katı satışta da sayılıyor', () => {
  const today = fashionColor(board({}).city.seed, 1);
  const other = ((today + 1) % 3) as Color;
  const at = (color: Color, spec?: SpecId): number => rate(board({ 12: shop('boutique', spec, { color }) }));
  near(at(today, 'couture') / at(today), SPEC_EFFECT.couture / FASHION.match);
  near(at(other, 'couture') / at(other), 1);
  near(at(today, 'basics') / at(today), SPEC_EFFECT.basics / FASHION.match);
  near(at(other, 'basics') / at(other), SPEC_EFFECT.basics / FASHION.miss);
  near(gain('boutique', 'couture', {}, 12, 'calm'), 1);
  near(gain('boutique', 'basics', {}, 12, 'calm'), SPEC_EFFECT.basics);
});

test('Elektronikçi, Enerji Satışı, Oto Bayi, Havayolu', () => {
  near(gain('electronics', 'online', {}), 1 + SPEC_EFFECT.online);
  near(gain('electronics', 'lab', {}), 1);
  near(gain('powershop', 'greenpower', { 0: 'solar', 4: 'turbine', 20: 'grid' }), 1 + 2 * SPEC_EFFECT.greenpower);
  near(gain('powershop', 'charger', { 7: 'mill' }, 7), 1 + SPEC_EFFECT.charger);
  near(gain('powershop', 'charger', { 2: 'mill' }, 2), 1);
  const kinds: Spec = { 0: 'mill', 4: 'mill', 20: 'roast' };
  near(gain('dealer', 'gallery', kinds), (1 + 2 * SPEC_EFFECT.gallery) / (1 + 2 * EFFECT.dealerKinds));
  near(gain('dealer', 'fleet', { 0: 'bakery', 4: 'bakery', 20: 'cafe', 24: 'dealer' }), 1 + 3 * SPEC_EFFECT.fleet);
  near(gain('airline', 'charter', { 0: 'bakery', 4: 'boutique' }), (1 + 2 * SPEC_EFFECT.charter) / (1 + 2 * EFFECT.airlineKinds));
  near(gain('airline', 'hub', { 0: 'bakery' }, 0), 1 + SPEC_EFFECT.hub);
  near(gain('airline', 'hub', { 0: 'mill' }, 0), 1);
  near(gain('airline', 'hub', { 0: 'bakery' }), 1);
});

test('Ayakkabıcı: ısmarlama beş gün değerleniyor; spor ayakkabı stoklamadan nakit satıyor, okul haberi ona da yarıyor', () => {
  assert.ok(WHOLESALE_LONG.length > WHOLESALE.length && WHOLESALE.every((x, n) => x === WHOLESALE_LONG[n]));
  const g = newGame(setup(3, NEW));
  const at = (spec: SpecId, waited: number): number => stockWorth({ ...g, day: 1 + waited, tiles: tilesOf({ 12: shop('shoe', spec, { stock: 100, since: 1 }) }) }, 12);
  assert.deepEqual([0, 3, 4, 5].map((n) => at('bespoke', n)), [WHOLESALE_LONG[0], WHOLESALE_LONG[3], WHOLESALE_LONG[4], WHOLESALE_LONG[5]].map((x) => 100 * x!));
  assert.deepEqual([3, 5].map((n) => at('sport', n)), [175, 175]);
  const sport = tileIncome(board({ 12: shop('shoe', 'sport') }), 12);
  assert.equal(sport.stocked, false);
  near(sport.rate, rate(board({ 12: shop('shoe') })) * SPEC_EFFECT.sport);
  near(rate(board({ 12: shop('shoe', 'sport') }, 'school')) / sport.rate, 2);
  near(rate(board({ 12: shop('shoe') }, 'school')), rate(board({ 12: shop('shoe') })), 'stoklananın haberi satarken sayılıyor');
});

// ------------------------------------------------------------------ seçim
const withShop = (k: BuildingId, over: Partial<OwnTile> = {}, edition: 1 | 2 = 2): Game => {
  const g = run(newGame(setup(3, edition === 2 ? NEW : {})), ['ready', 0]);
  const i = g.tiles.findIndex((_, j) => !g.city.land[j] && !g.rival.next.includes(j));
  return { ...g, tiles: g.tiles.map((_, j): Tile | null => (j === i ? { k, l: 3, ...over } : null)) };
};
const spotOf = (g: Game): number => g.tiles.findIndex((t) => own(t));

test('üçüncü seviyede bir kez, bedava; geri alınmıyor, taşınınca duruyor', () => {
  const g = withShop('bakery');
  const i = spotOf(g);
  assert.ok(specReady(g, i));
  const after = run(g, ['spec', i, 1]);
  assert.deepEqual([own(after.tiles[i])!.spec, after.cash, after.phase], ['local', g.cash, 'card']);
  assert.equal(specReady(after, i), false);
  assert.deepEqual(apply(after, ['spec', i, 0]), { ok: false, reason: 'tile' });
  const to = after.tiles.findIndex((t, j) => !t && after.city.land[j] !== 'water');
  assert.equal(own(run(after, ['move', i, to]).tiles[to])!.spec, 'local');
  assert.deepEqual(apply(g, ['spec', i, 2]), { ok: false, reason: 'card' });
});

test('seviyesi yetmeyen, dükkân olmayan bina ve eski baskının şehri uzmanlaşmıyor; gece de seçilebiliyor', () => {
  for (const g of [withShop('bakery', { l: 2 }), withShop('mill'), withShop('park'), withShop('bakery', {}, 1)]) {
    assert.equal(specReady(g, spotOf(g)), false);
    assert.deepEqual(apply(g, ['spec', spotOf(g), 0]), { ok: false, reason: 'tile' });
  }
  const g = withShop('cafe');
  assert.equal(own(run({ ...g, phase: 'night' }, ['spec', spotOf(g), 0]).tiles[spotOf(g)])!.spec, 'library');
  for (const phase of ['paper', 'end'] as const) assert.deepEqual(apply({ ...g, phase }, ['spec', spotOf(g), 0]), { ok: false, reason: 'phase' });
});

test('önizleme: sakin gelirin ve bugünün farkı, seçince tam o kadar', () => {
  const g = withShop('electronics');
  const i = spotOf(g);
  for (const n of [0, 1] as const) {
    const seen = specPreview(g, i, n);
    const after = run(g, ['spec', i, n]);
    near(cityIncome(after, 'calm').total - cityIncome(g, 'calm').total, seen.delta);
    near(cityIncome(after).total - cityIncome(g).total, seen.today);
  }
});

test('spor ayakkabıya geçince eski mal satılabiliyor, yeni kazanç kasaya giriyor', () => {
  let g = withShop('shoe', { stock: 100, since: 1 });
  const i = spotOf(g);
  g = run(g, ['spec', i, 1]);
  assert.equal(stockWorth(g, i), 100);
  const step = stepGain(run(g, ['pass']));
  assert.ok(step.total > 0);
  const after = run(g, ['pass'], ['next']);
  near(after.cash - g.cash, step.total);
  assert.equal(stockWorth(after, i), 100, 'stok büyümüyor');
  assert.ok(run(after, ['sell', i]).cash > after.cash);
});

test('laboratuvar günde iki hediye kart veriyor', () => {
  let two = 0;
  for (let seed = 0; seed < 40; seed++) {
    let g = newGame(setup(seed, NEW));
    const i = g.tiles.findIndex((_, j) => !g.city.land[j]);
    g = run({ ...g, cash: 1e6, tiles: g.tiles.map((_, j): Tile | null => (j === i ? shop('electronics', 'lab') : null)) }, ['ready', 0]);
    let used = 0;
    while (g.phase !== 'night') {
      const n = g.phase === 'card' ? g.hand.findIndex((card) => card.up) : -1;
      const at = n < 0 ? -1 : g.tiles.findIndex((_, j) => canPlace(g, g.hand[n]!.k, j));
      if (at >= 0) used += 1;
      g = g.phase === 'done' ? run(g, ['next']) : at >= 0 ? run(g, ['place', n, at]) : run(g, ['pass']);
    }
    assert.ok(used <= 2);
    if (used === 2) two += 1;
  }
  assert.ok(two > 30, String(two));
});

test('yeni kurulumla rastgele oyunlar: günlükten aynı oyun çıkıyor, uzmanlık ve teklif de içinde', () => {
  let specs = 0;
  let deals = 0;
  for (let seed = 0; seed < 150; seed++) {
    const { game, moves } = randomGame(setup(seed, NEW), seed);
    const again = replay(game.setup, JSON.parse(JSON.stringify(moves)));
    assert.ok(again.ok);
    assert.deepEqual(again.game, game);
    assert.ok(Number.isFinite(game.cash) && game.cash >= 0);
    specs += moves.filter(([t]) => t === 'spec').length;
    deals += moves.filter(([t]) => t === 'deal').length;
  }
  assert.ok(specs > 20 && deals > 10, `${specs} uzmanlık, ${deals} teklif`);
});
