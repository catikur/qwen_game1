/** Tur 125'in çeşidi (docs/LITE-2-TASARIMI.md §4.2, §4.4): baskı, kurallar, haberler, rakipler, gece planları. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDINGS, EFFECT, NEWS, NEWS_IDS, NEWS_ODDS, PART_HOURS, PLAN_EFFECT, PLAN_IDS, RIVAL, RIVAL_IDS, RULE_EFFECT, RULE_IDS, RULE_NEEDS, SALE_HOURS,
  apply, buyoutCost, canPlace, cityIncome, cityOffers, describeCity, dealPreview, extraCost, idlePlan, neighbours, newGame, nightHours, own, paperOdds, rivalBuilds, rivalRate, rivalTileRate, stepGain, stockWorth, tileIncome, validSetup,
  type Board, type BuildingId, type City, type Game, type Level, type NewsId, type RivalId, type RivalTile, type RuleId, type Tile,
} from '../src/index';
import { FULL, NEW, THIRD, idleDay, run, setup } from './play';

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

test('baskı kurulumda ya yok ya 2 ya 3', () => {
  assert.ok(validSetup(setup(1)) && validSetup(setup(1, NEW)) && validSetup(setup(1, THIRD)));
  for (const edition of [1, 4, '2', null]) assert.equal(validSetup({ ...setup(1), edition }), false, String(edition));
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
test('panayır: ek kart ucuz', () => {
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

// ------------------------------------------------------------------ rakipler
const withRival = (rival: RivalId, from = 0): Game => {
  for (let seed = from; ; seed++) {
    const g = newGame(setup(seed, NEW));
    if (g.city.rival === rival) return g;
  }
};
const rivals = (g: Game): number[] => g.tiles.flatMap((t, i) => (t && 'rival' in t ? [i] : []));
/** Bekçi, para krizi ve komşu olmadan geceye kadar: `sleep` 0. */
const toNight = (g: Game): Game => {
  let next = g.phase === 'paper' ? run(g, ['ready', 0]) : g;
  while (next.phase !== 'night') next = run(next, next.phase === 'card' ? ['pass'] : ['next']);
  return next;
};
const plain = (g: Game): Game => ({ ...g, plans: ['shift'], live: null });

test('rakibin takvimi: Selin çok, Ela seyrek, Can geç ve ikişer kuruyor', () => {
  const plan = (rival: RivalId): number[] => [1, 2, 3, 4, 5, 6].map((day) => rivalBuilds(rival, day, 6));
  assert.deepEqual(plan('kemal'), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(plan('selin'), [2, 1, 2, 1, 2, 1]);
  assert.deepEqual(plan('ela'), [1, 0, 1, 0, 1, 0]);
  assert.deepEqual(plan('can'), [0, 0, 1, 1, 2, 2]);
});

test('kuracağı her arsa sabahtan bayraklı ve ayrı; gece tam oralara kuruyor', () => {
  for (const rival of ['selin', 'ela', 'can', 'kemal'] as const) {
    for (let n = 0, seed = 0; n < 8; n++) {
      let g = withRival(rival, seed);
      seed = g.setup.seed + 1;
      while (g.phase !== 'end') {
        const flags = g.rival.next;
        assert.equal(flags.length, rivalBuilds(rival, g.day, g.city.days));
        assert.equal(new Set(flags).size, flags.length);
        for (const i of flags) assert.ok(!g.tiles[i] && g.city.land[i] !== 'water');
        const before = rivals(g);
        const after = run(plain(toNight(g)), ['sleep', 0]);
        assert.deepEqual(rivals(after), [...before, ...flags].sort((a, b) => a - b));
        g = after;
      }
    }
  }
});

test('iki bayraklı gecede biri dolmuşsa öbürü yerinde, dolan başka yere kuruluyor; bekçi ikisini de koruyor', () => {
  const g = withRival('selin');
  const [a, b] = g.rival.next as [number, number];
  const taken = plain(toNight({ ...g, tiles: g.tiles.map((t, i) => (i === a ? { k: 'park', l: 1 } : t)) }));
  const after = run(taken, ['sleep', 0]);
  assert.equal(rivals(after).length, 2);
  assert.ok(rivals(after).includes(b) && !rivals(after).includes(a));
  const guarded = run({ ...plain(toNight(g)), plans: ['guard'] }, ['sleep', 0]);
  assert.equal(rivals(guarded).length, 2);
  assert.ok(!rivals(guarded).includes(a) && !rivals(guarded).includes(b));
});

test('tahtada tek boş arsa ya da hiç yer kalmamışken iki bina kurmaya çalışıp çökmüyor', () => {
  const g = withRival('selin');
  const [a, b] = g.rival.next as [number, number];
  const full = (open: number[]): Game => ({ ...g, tiles: g.tiles.map((_, i): Tile | null => (g.city.land[i] === 'water' || open.includes(i) ? null : { k: 'park', l: 1 })) });
  assert.deepEqual(rivals(run(plain(toNight(full([b]))), ['sleep', 0])), [b]);
  assert.deepEqual(rivals(run(plain(toNight(full([]))), ['sleep', 0])), []);
  assert.deepEqual(rivals(run({ ...plain(toNight(full([a]))), plans: ['guard'] }, ['sleep', 0])), []);
  // Sabah tek boş arsa varken bir bayrak dikiliyor.
  const morning = run(plain(toNight({ ...full([a, b]), day: 2 })), ['sleep', 0]);
  assert.ok(morning.rival.next.length <= 1 && new Set(morning.rival.next).size === morning.rival.next.length);
});

test('Selin: yan yana binaları güçleniyor, satın alınınca komşusu da zayıflıyor', () => {
  const g = withRival('selin');
  const at = (...tiles: number[]): Game => ({ ...g, tiles: g.tiles.map((_, i): Tile | null => (tiles.includes(i) ? { rival: true, copy: null, rate: 40 } : null)) });
  near(rivalRate(at(12)), 40);
  near(rivalRate(at(12, 14)), 80);
  near(rivalRate(at(12, 13)), 80 * (1 + RIVAL.pair));
  near(rivalTileRate(at(12, 13), 12), 40 * (1 + RIVAL.pair));
  // Bedel rakibin kaybedeceği: ortadaki binanın kendisi, payı ve iki komşusunun payı.
  const trio = at(11, 12, 13);
  assert.ok(Math.abs(buyoutCost(trio, 12) - buyoutCost(at(12), 12) * (1 + 4 * RIVAL.pair)) <= 2, 'bedel');
  const lost = rivalRate(trio) - rivalRate({ ...trio, tiles: trio.tiles.map((t, i) => (i === 12 ? null : t)) });
  near(lost, 40 * (1 + 4 * RIVAL.pair));
  // Başkasında komşuluk sayılmıyor.
  near(rivalRate({ ...at(12, 13), city: { ...g.city, rival: 'kemal' } }), 80);
});

test('Selin kendi binasının yanını seçiyor', () => {
  let beside = 0;
  let all = 0;
  for (let n = 0, seed = 0; n < 40; n++) {
    let g = withRival('selin', seed);
    seed = g.setup.seed + 1;
    g = idleDay(idleDay(g));
    for (const i of g.rival.next) {
      all += 1;
      if (neighbours(i, 5).some((j) => rivals(g).includes(j) || g.rival.next.includes(j))) beside += 1;
    }
  }
  assert.ok(beside / all > 0.8, `${beside}/${all}`);
});

// ------------------------------------------------------------------ teklif
/** Ela'nın ikinci sabahı: oyuncunun bir Fırın'ı ve Değirmen'i var. */
const offered = (tiles: Record<number, Tile> = {}, from = 0): Game => {
  for (let seed = from; ; seed++) {
    const g = withRival('ela', seed);
    seed = g.setup.seed;
    const free = g.tiles.flatMap((_, i) => (g.city.land[i] || g.rival.next.includes(i) ? [] : [i]));
    const spec: Record<number, Tile> = Object.keys(tiles).length ? tiles : { [free[0]!]: { k: 'bakery', l: 2 }, [free[1]!]: { k: 'mill', l: 1 } };
    const next = run(plain(toNight({ ...g, tiles: g.tiles.map((t, i) => spec[i] ?? t) })), ['sleep', 0]);
    if (next.rival.offer && !next.city.rules.includes('earlynews')) return run(next, ['ready', 0]);
  }
};

test('Ela iki günde bir bir binana teklif veriyor: çift günlerin sabahı, gün bitince düşüyor', () => {
  const g = offered();
  assert.equal(g.day, 2);
  const { tile, price } = g.rival.offer!;
  assert.ok(own(g.tiles[tile]));
  const without = { ...g, tiles: g.tiles.map((t, i) => (i === tile ? null : t)) };
  const lost = cityIncome(g, 'calm').total - cityIncome(without, 'calm').total;
  const { min, max } = RIVAL.offer;
  for (let seed = 0; seed < 12; seed++) {
    const other = offered({}, seed * 40);
    const at = other.rival.offer!;
    const whole = cityIncome(other, 'calm').total - cityIncome({ ...other, tiles: other.tiles.map((t, i) => (i === at.tile ? null : t)) }, 'calm').total;
    const hours = (other.city.days - 1) * (3 * PART_HOURS + nightHours(other)) + SALE_HOURS;
    const factor = at.price / (whole * hours);
    assert.ok(factor > min - 0.01 && factor < max + 0.01, `${seed}: ${factor}`);
  }
  assert.ok(Number.isInteger(price) && lost > 0, String(lost));
  assert.equal(idleDay(g).rival.offer, null);
  assert.equal(newGame(setup(g.setup.seed, NEW)).rival.offer, null, 'birinci gün teklif yok');
  for (const rival of ['kemal', 'selin', 'can'] as const) assert.equal(idleDay(withRival(rival)).rival.offer, null, rival);
});

test('satınca para peşin, birikmiş mal da satılıyor, bina onun oluyor', () => {
  const g = offered();
  const { tile, price } = g.rival.offer!;
  const sold = run(g, ['deal']);
  assert.equal(sold.cash, g.cash + price);
  assert.ok('rival' in sold.tiles[tile]!);
  assert.equal(sold.rival.offer, null);
  assert.ok(rivalRate(sold) > rivalRate(g));
  assert.deepEqual(apply(sold, ['deal']), { ok: false, reason: 'empty' });
  const stocked: Game = { ...g, tiles: g.tiles.map((t, i) => (i === tile ? { k: 'shoe', l: 1, stock: 100, since: g.day } : t)) };
  assert.equal(run(stocked, ['deal']).cash, g.cash + price + stockWorth(stocked, tile));
});

test('Ela aldığı binayı ödediğinden ucuza geri vermiyor; kendi kurdukları eskisi gibi', () => {
  for (let seed = 0; seed < 8; seed++) {
    const g = offered({}, seed * 40);
    const { tile, price } = g.rival.offer!;
    const sold = run(g, ['deal']);
    assert.ok(buyoutCost(sold, tile) >= price, `${buyoutCost(sold, tile)} < ${price}`);
    assert.ok(apply({ ...sold, cash: price * 9 }, ['buyout', tile]).ok);
    const built = { ...sold, tiles: sold.tiles.map((t, i) => (i === tile ? { ...(t as RivalTile), paid: undefined } : t)) };
    assert.ok(buyoutCost(built, tile) < price);
  }
});

test('işi olmayan gece planı belli: bekçinin bayrağı, müşterisi çekilecek binanın kendisi yoksa', () => {
  const g = toNight(withRival('selin'));
  const free = g.tiles.flatMap((t, i) => (t || g.city.land[i] === 'water' ? [] : [i]));
  const at = (next: number[], tiles: Record<number, Tile> = {}, over: Partial<Game> = {}): Game => ({ ...g, live: null, tiles: g.tiles.map((_, i) => tiles[i] ?? null), rival: { cash: 0, next, offer: null }, ...over });
  const flags = free.slice(0, 2);
  const full: Record<number, Tile> = Object.fromEntries(flags.map((i) => [i, { k: 'mill', l: 1 } as Tile]));
  assert.equal(idlePlan(at(flags), 'guard'), false);
  assert.equal(idlePlan(at(flags, { [flags[0]!]: full[flags[0]!]! }), 'guard'), false, 'biri hâlâ bayraklı');
  assert.equal(idlePlan(at(flags, full), 'guard'), true);
  assert.equal(idlePlan(at(flags, {}, { live: { id: 'crunch', ready: false, tile: -1 } }), 'guard'), true);
  assert.equal(idlePlan(at(flags), 'poach'), true);
  assert.equal(idlePlan(at(flags, { [free[3]!]: { rival: true, copy: null, rate: 9 } }), 'poach'), false);
  for (const id of ['shift', 'scout', 'flyers'] as const) assert.equal(idlePlan(at(flags, full), id), false);
});

test('çizili başlıktan sonra kalanların olasılığı: zarın verdiği sıklık', () => {
  assert.deepEqual(paperOdds({ ids: ['harvest', 'strike', 'critic'], truth: 'harvest', fake: null, ready: null }), [...NEWS_ODDS]);
  const seen = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let seed = 0; seed < 6000; seed++) {
    const { ids, truth, fake } = newGame(setup(seed, { ...NEW, masters: ['journalist'] })).paper;
    seen[ids.indexOf(fake!)]![ids.indexOf(truth)]! += 1;
  }
  const ids = ['harvest', 'strike', 'critic'] as NewsId[];
  seen.forEach((row, out) => {
    const all = row.reduce((a, b) => a + b, 0);
    const odds = paperOdds({ ids, truth: ids[(out + 1) % 3]!, fake: ids[out]!, ready: null });
    row.forEach((n, i) => assert.ok(Math.abs(n / all - odds[i]!) < 0.04, `${out} ${i}: ${n / all} ${odds[i]}`));
    assert.equal(odds[out], 0);
  });
});

test('teklifin önizlemesi: kasaya tam o para giriyor, gelir tam o kadar düşüyor', () => {
  const g = offered();
  const { tile } = g.rival.offer!;
  const stocked: Game = { ...g, tiles: g.tiles.map((t, i) => (i === tile ? { k: 'shoe', l: 2, stock: 100, since: g.day - 1 } : t)) };
  for (const game of [g, stocked]) {
    const seen = dealPreview(game)!;
    const sold = run(game, ['deal']);
    assert.equal(seen.tile, tile);
    near(seen.cash, sold.cash - game.cash);
    near(seen.delta, cityIncome(sold, 'calm').total - cityIncome(game, 'calm').total);
    assert.ok(seen.delta < 0);
  }
  assert.equal(dealPreview(run(g, ['deal'])), null);
});

test('teklif binayla birlikte taşınıyor; fiyat gün boyu aynı', () => {
  const g = offered();
  const { tile, price } = g.rival.offer!;
  const to = g.tiles.findIndex((t, i) => !t && g.city.land[i] !== 'water');
  const moved = run(g, ['move', tile, to]);
  assert.deepEqual(moved.rival.offer, { tile: to, price });
  assert.ok('rival' in run(moved, ['deal']).tiles[to]!);
  assert.equal(run(moved, ['deal']).cash, g.cash + price);
});

test('şehirde tek olan binaya ve işe yaramayan binaya teklif gelmiyor', () => {
  for (let n = 0, seed = 0; n < 30; n++) {
    const g = withRival('ela', seed);
    seed = g.setup.seed + 1;
    const free = g.tiles.flatMap((_, i) => (g.city.land[i] || g.rival.next.includes(i) ? [] : [i]));
    const next = run(plain(toNight({ ...g, tiles: g.tiles.map((t, i) => (i === free[0] ? { k: 'cityhall', l: 1 } : i === free[1] ? { k: 'park', l: 1 } : t)) })), ['sleep', 0]);
    assert.equal(next.rival.offer, null, String(g.setup.seed));
  }
});

// ------------------------------------------------------------------ planlar
test('rakibin müşterileri: gece kazancının yarısı sana; kazancı gösteren sayı da bunu biliyor', () => {
  const base = withRival('kemal');
  const g: Game = { ...toNight({ ...base, tiles: base.tiles.map((t, i): Tile | null => (i === 12 ? { rival: true, copy: null, rate: 80 } : t)) }), plans: ['poach', 'scout'], live: null };
  const take = rivalRate(g) * nightHours(g) * PLAN_EFFECT.poach;
  const after = run(g, ['sleep', 0]);
  near(after.cash - g.cash, take);
  near(after.rival.cash - g.rival.cash, take);
  near(stepGain(g, 'poach').total, take);
  near(run(g, ['sleep', 1]).cash - g.cash, 0);
});

test('muhabir dostu: yarının gazetesinde bir yanlış başlık çizili, gerçeği değiştirmiyor', () => {
  for (let seed = 0; seed < 30; seed++) {
    const g = plain(toNight(newGame(setup(seed, NEW))));
    const a = run({ ...g, plans: ['tip'] }, ['sleep', 0]).paper;
    const b = run({ ...g, plans: ['scout'] }, ['sleep', 0]).paper;
    assert.deepEqual([a.ids, a.truth, b.fake], [b.ids, b.truth, null]);
    assert.ok(a.fake && a.fake !== a.truth && a.ids.includes(a.fake));
  }
});

test('eğitim gecesi: yarın bir hediye kart, elektronikçi varsa bir tane daha', () => {
  let one = 0;
  for (let seed = 0; seed < 30; seed++) {
    // Destede elektronikçi yok: hediye yalnız eğitimden ya da elle kurulan dükkândan.
    const base = newGame(setup(seed, { ...NEW, pool: { ...FULL, families: FULL.families.filter((f) => f !== 'tech') } }));
    const spot = base.tiles.findIndex((_, i) => !base.city.land[i] && !base.rival.next.includes(i));
    for (const [allowed, tiles] of [[1, base.tiles], [2, base.tiles.map((t, i): Tile | null => (i === spot ? { k: 'electronics', l: 1 } : t))]] as const) {
      let g = run({ ...plain(toNight({ ...base, tiles: [...tiles] })), plans: ['training'] }, ['sleep', 0]);
      g = run({ ...g, cash: 1e6 }, ['ready', 0]);
      let used = 0;
      while (g.phase !== 'night') {
        const n = g.phase === 'card' ? g.hand.findIndex((card) => card.up) : -1;
        assert.ok(g.hand.filter((card) => card.up).length <= 1);
        const at = n < 0 ? -1 : g.tiles.findIndex((_, i) => canPlace(g, g.hand[n]!.k, i));
        if (at >= 0) used += 1;
        g = g.phase === 'done' ? run(g, ['next']) : at >= 0 ? run(g, ['place', n, at]) : run(g, ['pass']);
      }
      assert.ok(used <= allowed, `${seed}: ${used}`);
      if (allowed === 1) one += used;
      else assert.equal(used, 2, String(seed));
      const next = run(plain(g), ['sleep', 0]);
      if (allowed === 1) assert.ok(run(next, ['ready', 0]).hand.every((card) => !card.up), 'hediye bir günlük');
    }
  }
  assert.equal(one, 30);
});

test('takvimden boşa gideceği belli olan gece planı sunulmuyor', () => {
  for (let seed = 0; seed < 300; seed++) {
    for (const g of days(newGame(setup(seed, { ...NEW, masters: seed % 2 ? ['journalist'] : [] })))) {
      const before = Array.from({ length: g.day - 1 }, (_, d) => rivalBuilds(g.city.rival, d + 1, 6)).reduce((a, b) => a + b, 0);
      assert.ok(g.plans.length >= 2 && new Set(g.plans).size === g.plans.length, `${seed}, ${g.day}`);
      if (g.day === 6) assert.ok(g.plans.every((id) => ['shift', 'guard', 'poach'].includes(id)));
      if (seed % 2) assert.ok(!g.plans.includes('tip'));
      if (!rivalBuilds(g.city.rival, g.day, 6)) assert.ok(!g.plans.includes('guard') && !g.paper.ids.includes('crunch'), `${seed}, ${g.day}`);
      if (!before) assert.ok(!g.plans.includes('poach'));
    }
  }
});
