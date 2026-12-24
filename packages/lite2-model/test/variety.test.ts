/** Tur 125'in çeşidi (docs/LITE-2-TASARIMI.md §4.2, §4.4): baskı, yeni kurallar ve haberler. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDINGS, EFFECT, NEWS, NEWS_IDS, PLAN_IDS, RIVAL_IDS, RULE_EFFECT, RULE_IDS, RULE_NEEDS,
  cityOffers, describeCity, extraCost, newGame, own, tileIncome, validSetup,
  type Board, type BuildingId, type City, type Game, type Level, type NewsId, type RuleId, type Tile,
} from '../src/index';
import { FULL, NEW, idleDay, run, setup } from './play';

const near = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${text} ${a} ≠ ${b}`);
type Spec = Readonly<Record<number, BuildingId | Tile>>;

/** Düz arazide elle kurulmuş tahta. Karo 12 ortada; komşuları 7, 13, 17, 11. */
function board(spec: Spec, over: { land?: Readonly<Record<number, City['land'][number]>>; rules?: RuleId[]; news?: NewsId; ready?: boolean } = {}): Board {
  const city: City = { ...describeCity(1, FULL), land: Array(25).fill(null), rules: over.rules ?? [], rival: 'kemal' };
  for (const [i, land] of Object.entries(over.land ?? {})) city.land[Number(i)] = land;
  const tiles: (Tile | null)[] = Array(25).fill(null);
  for (const [i, tile] of Object.entries(spec)) tiles[Number(i)] = typeof tile === 'string' ? { k: tile, l: 1 } : tile;
  return { city, tiles, masters: [], day: 1, live: over.news ? { id: over.news, ready: !!over.ready, tile: -1 } : null, boost: null };
}
const rate = (b: Board, i = 12): number => tileIncome(b, i).rate;
const base = (k: BuildingId): number => BUILDINGS[k].base;
const days = (g: Game): Game[] => (g.phase === 'end' ? [] : [g, ...days(idleDay(g))]);

// ------------------------------------------------------------------ baskı
test('altı rakip, on iki kural, 24 haber, sekiz plan; eskiler başta ve aynı sırada', () => {
  assert.deepEqual(RIVAL_IDS, ['kemal', 'deniz', 'aras', 'selin', 'ela', 'can']);
  assert.deepEqual(RULE_IDS, ['vertical', 'green', 'guild', 'industrial', 'nightlife', 'openmarket', 'housing', 'seaside', 'workshops', 'terrace', 'fair', 'earlynews']);
  assert.deepEqual(NEWS_IDS.slice(0, 16), ['cold', 'school', 'fashionweek', 'flour', 'harvest', 'festival', 'tourists', 'storm', 'critic', 'subsidy', 'strike', 'crunch', 'launch', 'heatwave', 'autoshow', 'holiday']);
  assert.deepEqual(NEWS_IDS.slice(16), ['movein', 'bazaar', 'stockup', 'campaign', 'cruise', 'concert', 'smallshops', 'parade']);
  assert.deepEqual(PLAN_IDS, ['shift', 'guard', 'scout', 'flyers', 'wholesale', 'tip', 'training', 'poach']);
});

test('eski kurulum yalnız eski listelerden çekiyor, yeni kurulumda hepsi çıkıyor', () => {
  const seen = (make: (seed: number) => Game): Record<'rival' | 'rule' | 'news' | 'plan', Set<string>> => {
    const out = { rival: new Set<string>(), rule: new Set<string>(), news: new Set<string>(), plan: new Set<string>() };
    for (let seed = 0; seed < 300; seed++) {
      for (const g of days(make(seed))) {
        out.rival.add(g.city.rival);
        for (const id of g.city.rules) out.rule.add(id);
        for (const id of g.paper.ids) out.news.add(id);
        for (const id of g.plans) out.plan.add(id);
      }
    }
    return out;
  };
  const old = seen((seed) => newGame(setup(seed, { pool: FULL })));
  assert.deepEqual([old.rival.size, old.rule.size, old.news.size, old.plan.size], [3, 6, 16, 5]);
  assert.ok([...old.rival].every((id) => RIVAL_IDS.indexOf(id as never) < 3) && [...old.news].every((id) => NEWS_IDS.indexOf(id as never) < 16));
  const now = seen((seed) => newGame(setup(seed, NEW)));
  assert.deepEqual([now.rival.size, now.rule.size, now.news.size, now.plan.size], [6, 12, 24, 8]);
});

test('yeni baskıda işe yaramayan kural çıkmıyor: Evler yoksa konut hamlesi, Park yoksa yeşil belediye', () => {
  for (let seed = 0; seed < 600; seed++) {
    for (const city of [describeCity(seed, FULL, 2, 'town', 2), ...cityOffers(seed, FULL, 1, 2)]) {
      for (const id of city.rules) assert.ok(!RULE_NEEDS[id] || city.deck.includes(RULE_NEEDS[id]!), `${seed}: ${id}`);
    }
  }
});

test('baskı kurulumda ya yok ya 2', () => {
  assert.ok(validSetup(setup(1)) && validSetup(setup(1, NEW)));
  for (const edition of [1, 3, '2', null]) assert.equal(validSetup({ ...setup(1), edition }), false, String(edition));
});

// ------------------------------------------------------------------ kurallar
test('konut hamlesi: Evler iki kat müşteri yolluyor', () => {
  near(rate(board({ 12: 'boutique', 7: 'house' }, { rules: ['housing'] })) / rate(board({ 12: 'boutique', 7: 'house' })), ((1 + EFFECT.houseShop * RULE_EFFECT.housing) / (1 + EFFECT.houseShop)));
});

test('sahil düzenlemesi: kıyıdaki her dükkân, işleme değil', () => {
  const land = { 13: 'water' } as const;
  near(rate(board({ 12: 'bakery' }, { land, rules: ['seaside'] })) / rate(board({ 12: 'bakery' }, { land })), 1 + EFFECT.seaside);
  near(rate(board({ 12: 'mill' }, { land, rules: ['seaside'] })), base('mill'));
  near(rate(board({ 12: 'bakery' }, { rules: ['seaside'] })), rate(board({ 12: 'bakery' })));
  // Kafenin kendi kıyı payı duruyor.
  near(rate(board({ 12: 'cafe' }, { land, rules: ['seaside'] })), base('cafe') * 0.2 * (1 + EFFECT.shore + EFFECT.seaside));
});

test('atölye teşviki: tarla ve işleme kendileri üç kat kazanıyor, dükkân aynı', () => {
  for (const k of ['wheat', 'mill'] as const) near(rate(board({ 12: k }, { rules: ['workshops'] })), base(k) * RULE_EFFECT.workshops, k);
  for (const k of ['bakery', 'house'] as const) near(rate(board({ 12: k }, { rules: ['workshops'] })), rate(board({ 12: k })), k);
});

test('çarşı düzeni: dükkâna yanındaki her binan, rakibinki değil', () => {
  const rival: Tile = { rival: true, copy: null, rate: 80 };
  near(rate(board({ 12: 'boutique', 7: 'wheat', 11: 'wheat', 13: rival }, { rules: ['terrace'] })) / rate(board({ 12: 'boutique', 7: 'wheat', 11: 'wheat', 13: rival })), 1 + 2 * EFFECT.terrace);
  near(rate(board({ 12: 'mill', 7: 'wheat' }, { rules: ['terrace'] })), base('mill'));
});

const withRule = (rule: RuleId): Game => {
  for (let seed = 0; ; seed++) {
    const g = newGame(setup(seed, NEW));
    if (g.city.rules[0] === rule) return g;
  }
};
test('panayır: ek kart yarı fiyatına', () => {
  const g = withRule('fair');
  assert.equal(extraCost(g), Math.round(extraCost({ ...g, city: { ...g.city, rules: [] } }) * RULE_EFFECT.fair));
});

test('erken baskı: haber sabah gerçek oluyor, öğlen değişmiyor; hazırlık sayılıyor', () => {
  const g = withRule('earlynews');
  const n = g.paper.ids.indexOf(g.paper.truth);
  const right = run(g, ['ready', n]);
  assert.deepEqual([right.live?.id, right.live?.ready, right.part], [g.paper.truth, true, 0]);
  assert.equal(run(g, ['ready', (n + 1) % 3]).live?.ready, false);
  const noon = run(right, ['pass'], ['next']);
  assert.equal(noon.live, right.live);
  assert.equal(idleDay(g).live, null, 'haber ertesi sabaha kalmıyor');
});

test('erken baskıda ilk sabah dükkân yokken yemek yazarı öğleni bekliyor', () => {
  for (let seed = 0, found = 0; found < 3; seed++) {
    const g = newGame(setup(seed, NEW));
    if (g.city.rules[0] !== 'earlynews' || g.paper.truth !== 'critic') continue;
    found++;
    const morning = run(g, ['ready', g.paper.ids.indexOf('critic')]);
    assert.equal(morning.live!.tile, -1);
    const i = morning.tiles.findIndex((t, j) => !t && morning.city.land[j] !== 'water');
    const noon = run(morning, ['place', 0, i], ['next']);
    assert.equal(BUILDINGS[own(noon.tiles[i])!.k].role, 'shop');
    assert.deepEqual(noon.live, { id: 'critic', ready: true, tile: i });
  }
});

// ------------------------------------------------------------------ haberler
/** Haberin bu tahtada çarpanı: haberli gelir / habersiz gelir. */
const hit = (id: NewsId, spec: Spec, land: Readonly<Record<number, City['land'][number]>> = {}, i = 12): [number, number] => {
  const calm = rate(board(spec, { land }), i);
  return [rate(board(spec, { land, news: id }), i) / calm, rate(board(spec, { land, news: id, ready: true }), i) / calm];
};
test('yeni haberler kime dokunuyor', () => {
  const lv = (k: BuildingId, l: Level): Tile => ({ k, l });
  const cases: [NewsId, Spec, Spec, Record<number, City['land'][number]>?][] = [
    // haber · dokunduğu tahta · dokunmadığı tahta
    ['movein', { 12: 'bakery', 7: 'house' }, { 12: 'bakery', 2: 'house' }],
    ['movein', { 12: 'bakery', 7: 'house' }, { 12: 'bakery', 7: 'house', 2: 'grid' }],
    ['bazaar', { 12: 'market', 7: 'bakery' }, { 12: 'bakery', 7: 'market' }],
    ['stockup', { 12: 'bakery', 7: 'depot', 2: 'mill' }, { 12: 'bakery', 7: 'mill', 13: 'depot' }],
    ['campaign', { 12: 'bakery', 10: 'billboard' }, { 12: 'bakery', 16: 'billboard' }],
    ['cruise', { 12: 'bakery', 24: 'harbor' }, { 12: 'mill', 24: 'harbor' }],
    ['concert', { 12: 'mill', 7: 'cityhall' }, { 12: 'mill', 2: 'cityhall' }],
    ['smallshops', { 12: 'bakery' }, { 12: lv('bakery', 2) }],
    ['smallshops', { 12: 'bakery' }, { 12: 'mill' }],
  ];
  for (const [id, yes, no] of cases) {
    const [plain, ready] = hit(id, yes);
    near(plain, NEWS[id].times![0], id);
    near(ready, NEWS[id].times![1], id);
    assert.deepEqual(hit(id, no), [1, 1], `${id} dokunmamalı`);
  }
  for (const land of ['plaza', 'road'] as const) near(hit('parade', { 12: 'bakery' }, { 12: land })[1], NEWS.parade.times![1], land);
  assert.deepEqual(hit('parade', { 12: 'bakery' }), [1, 1]);
  assert.deepEqual(hit('parade', { 12: 'mill' }, { 12: 'road' }), [1, 1]);
});
