/** Tur 124'ün dört ailesi ve dört özel binası (docs/LITE-2-TASARIMI.md §4.3): gelir ve akış kuralları. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDINGS, CHAINS, EFFECT, FAMILY_IDS, NEWS, NEWS_IDS, SPECIAL_IDS, START_CASH, UNIQUE, WHOLESALE,
  apply, canMove, canPlace, cardPrice, cityIncome, describeCity, levelAfter, neighbours, newGame, own, preview, silence, stepGain, stockWorth, stream, supplyOf, tileIncome,
  type Board, type BuildingId, type City, type Game, type Level, type Move, type OwnTile, type Tile,
} from '../src/index';
import { FULL, POOL, idleDay, randomGame, run, setup } from './play';

const near = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${text} ${a} ≠ ${b}`);
type Spec = Readonly<Record<number, BuildingId | Tile>>;
const tilesOf = (spec: Spec): (Tile | null)[] => Array.from({ length: 25 }, (_, i) => { const t = spec[i]; return t === undefined ? null : typeof t === 'string' ? { k: t, l: 1 } : t; });

/** Düz arazide elle kurulmuş tahta. Karo 12 ortada; komşuları 7, 13, 17, 11. */
function board(spec: Spec, over: { land?: Readonly<Record<number, City['land'][number]>>; live?: Board['live'] } = {}): Board {
  const city: City = { ...describeCity(1, POOL), land: Array(25).fill(null), rules: [], rival: 'kemal' };
  for (const [i, land] of Object.entries(over.land ?? {})) city.land[Number(i)] = land;
  return { city, tiles: tilesOf(spec), masters: [], day: 1, live: over.live ?? null, boost: null };
}
const rate = (b: Board, i = 12, when?: 'now' | 'calm'): number => tileIncome(b, i, when).rate;
const base = (k: BuildingId): number => BUILDINGS[k].base;
const lv = (k: BuildingId, l: Level): OwnTile => ({ k, l });

// ------------------------------------------------------------------ içerik
test('sekiz aile, sekiz özel bina; eskiler başta ve aynı sırada', () => {
  assert.deepEqual(FAMILY_IDS, ['bread', 'coffee', 'fashion', 'leather', 'tech', 'energy', 'auto', 'aviation']);
  assert.deepEqual(SPECIAL_IDS, ['house', 'park', 'turbine', 'market', 'depot', 'billboard', 'harbor', 'cityhall']);
  for (const f of FAMILY_IDS) assert.deepEqual(CHAINS[f].map((k) => [BUILDINGS[k].family, BUILDINGS[k].role]), [[f, 'raw'], [f, 'process'], [f, 'shop']]);
  assert.deepEqual(UNIQUE, ['airline', 'cityhall']);
});

test('her destede en az sekiz haber var: her ailenin bir haberi', () => {
  for (let seed = 0; seed < 400; seed++) {
    const { deck } = describeCity(seed, FULL);
    const open = NEWS_IDS.filter((id) => !NEWS[id].needs.length || NEWS[id].needs.some((k) => deck.includes(k)));
    assert.ok(open.length >= 8, `${seed}: ${open.length}`);
  }
});

test('Havacılık öne çıkan aile olmuyor: ilk elin dükkânı hep alınabiliyor', () => {
  for (let seed = 0; seed < 400; seed++) {
    const g = run(newGame(setup(seed, { pool: FULL })), ['ready', 0]);
    assert.notEqual(g.city.common, 'aviation');
    const shop = g.hand.find((card) => BUILDINGS[card.k].role === 'shop')!;
    assert.ok(cardPrice(g, shop.k, 0) <= START_CASH, shop.k);
  }
});

// ------------------------------------------------------------------ gelir
test('yeni zincirler eskiler gibi: pazardan %20, işlemesiyle %55, ham maddesiyle %85', () => {
  for (const f of ['tech', 'energy'] as const) {
    const [raw, process, shop] = CHAINS[f];
    near(rate(board({ 12: shop })), base(shop) * 0.2, f);
    near(rate(board({ 12: shop, 7: process })), base(shop) * 0.55, f);
    near(rate(board({ 12: shop, 7: process, 2: raw })), base(shop) * 0.85, f);
  }
});

test('ham maddenin toprağı: silisyum ve maden tepede, güneş tarlası bereketli düzlükte, alaşım anayolda', () => {
  for (const [k, land] of [['silicon', 'hill'], ['mine', 'hill'], ['solar', 'fertile'], ['alloy', 'road']] as const) near(rate(board({ 12: k }, { land: { 12: land } })), base(k) * EFFECT.soil, k);
});

test('Depo: ona değen binalar zincirde komşu sayılıyor; depo büyüdükçe dükkân daha çok kazanıyor', () => {
  // 11 fırın, 12 depo, 13 değirmen, 8 tarla (değirmenin komşusu).
  const b = (l: Level): Board => board({ 11: 'bakery', 12: lv('depot', l), 13: 'mill', 8: 'wheat' });
  assert.deepEqual(supplyOf(b(1), 11), [13, 8]);
  near(rate(b(1), 11), base('bakery') * 0.85 * (1 + EFFECT.depot));
  near(rate(b(3), 11), base('bakery') * 0.85 * (1 + EFFECT.depot * 2));
  // Tarla da depoya değiyorsa oradan geliyor.
  assert.deepEqual(supplyOf(board({ 11: 'bakery', 12: 'depot', 13: 'mill', 17: 'wheat' }), 11), [13, 17]);
  // Doğrudan komşu olan zincir depo payı almıyor.
  near(rate(board({ 11: 'bakery', 12: 'depot', 10: 'mill' }), 11), base('bakery') * 0.55);
  assert.deepEqual(supplyOf(board({ 11: 'bakery', 13: 'mill' }), 11), [], 'depo yokken iki karo öteden gelmiyor');
  assert.deepEqual(supplyOf(board({ 10: 'bakery', 11: 'depot', 12: 'depot', 13: 'mill' }), 10), [], 'iki depo uç uca eklenmiyor');
  assert.ok(tileIncome(b(1), 11).links.includes(12), 'yolun üstündeki depo da gösteriliyor');
});

test('aynı uzunlukta iki tedarikçi varsa mal en çok kazandırandan geliyor: hangi yanda durduğu fark etmiyor', () => {
  // 11 ve 13 değirmen; şebeke yalnız birine yetişiyor.
  const powered = base('bakery') * 0.55 * (1 + EFFECT.power);
  for (const grid of [10, 14]) near(rate(board({ 12: 'bakery', 11: 'mill', 13: 'mill', [grid]: 'grid' })), powered, `şebeke ${grid}`);
  // Elektriksiz değirmeni büyütmek dükkânı küçültmüyor.
  const strong = { 12: 'bakery', 13: 'mill', 14: lv('grid', 2) } as const;
  near(rate(board({ ...strong, 11: lv('mill', 2) })), rate(board({ ...strong, 11: 'mill' })));
  // Büyük deponun üstünden gelen malı, yanına kurulan ikinci değirmen kesmiyor.
  const far = { 12: 'bakery', 13: lv('depot', 3), 14: 'mill' } as const;
  near(rate(board({ ...far, 11: 'mill' })), rate(board(far)));
  // İki depo aynı değirmene götürüyorsa büyüğü sayılıyor.
  for (const [a, b] of [[7, 11], [11, 7]] as const) near(rate(board({ 12: 'bakery', 6: 'mill', [a]: 'depot', [b]: lv('depot', 3) })), base('bakery') * 0.55 * (1 + EFFECT.depot * 2), `büyük depo ${b}`);
});

test('tahtanın aynadaki eşi aynı parayı kazanıyor; tedarikçiyi, depoyu, şebekeyi büyütmek hiçbir dükkânı küçültmüyor', () => {
  const kinds: BuildingId[] = ['bakery', 'mill', 'mill', 'wheat', 'depot', 'grid', 'cafe', 'roast'];
  for (let n = 0; n < 400; n++) {
    const rng = stream(n, 'masters');
    const spec: Record<number, Tile> = {};
    for (let i = 0; i < 25; i++) if (rng.int(10) < 6) spec[i] = lv(rng.pick(kinds), (1 + rng.int(3)) as Level);
    const mirror = Object.fromEntries(Object.entries(spec).map(([i, tile]) => [Math.floor(Number(i) / 5) * 5 + 4 - (Number(i) % 5), tile]));
    const [a, b] = [cityIncome(board(spec)), cityIncome(board(mirror))];
    near(a.total, b.total, `${n}`);
    for (const [i, tile] of Object.entries(spec) as [string, OwnTile][]) {
      if (BUILDINGS[tile.k].role === 'shop' || tile.l === 3) continue;
      const grown = cityIncome(board({ ...spec, [i]: lv(tile.k, (tile.l + 1) as Level) }));
      grown.rates.forEach((x, j) => assert.ok(x >= a.rates[j]! - 1e-9, `${n}: ${i} (${tile.k}) büyüyünce ${j} küçüldü`));
    }
  }
});

test('Şebeke iki karoya kadar başka işlemeleri ve onlardan mal alan dükkânı güçlendiriyor', () => {
  const chain = { 12: 'bakery', 13: 'mill' } as const;
  near(rate(board({ ...chain, 3: 'grid' })), base('bakery') * 0.55 * (1 + EFFECT.power), 'iki karo: değirmenin çaprazı ve üstü');
  near(rate(board({ ...chain, 3: 'grid' }), 13), base('mill') * (1 + EFFECT.power));
  near(rate(board({ ...chain, 3: lv('grid', 3) })), base('bakery') * 0.55 * (1 + EFFECT.power * 2), 'büyüdükçe');
  near(rate(board({ ...chain, 0: 'grid' })), base('bakery') * 0.55, 'uzaktaki yetişmiyor');
  near(rate(board({ ...chain, 3: 'grid', 23: 'grid' })), base('bakery') * 0.55 * (1 + EFFECT.power), 'ikisi üst üste binmiyor');
  near(rate(board({ 12: 'powershop', 13: 'grid', 14: 'grid' })), base('powershop') * 0.55, 'şebeke şebekeyi hızlandırmıyor');
});

test('yanında Şebeke olan Evler müşteri göndermiyor', () => {
  near(rate(board({ 12: 'bakery', 7: 'house' })), base('bakery') * 0.2 * (1 + EFFECT.houseBakery));
  near(rate(board({ 12: 'bakery', 7: 'house', 2: 'grid' })), base('bakery') * 0.2);
  // Ekran nedenini üç binanın da yanında söyleyebilsin.
  const b = board({ 12: 'bakery', 7: 'house', 2: 'grid' });
  assert.deepEqual([silence(b, 'house', 7), silence(b, 'grid', 2), silence(b, 'bakery', 12), silence(b, 'mill', 12)], ['house', 'grid', 'shop', null]);
  const calm = board({ 12: 'bakery', 7: 'house' });
  assert.deepEqual([silence(calm, 'house', 7), silence(calm, 'grid', 13), silence(calm, 'bakery', 12)], [null, null, null]);
});

test('Oto Bayi: şehirdeki her başka işleme türü satışı büyütüyor', () => {
  near(rate(board({ 12: 'dealer', 13: 'parts' })), base('dealer') * 0.55);
  near(rate(board({ 12: 'dealer', 13: 'parts', 0: 'mill' })), base('dealer') * 0.55 * (1 + EFFECT.dealerKinds));
  near(rate(board({ 12: 'dealer', 13: 'parts', 0: 'mill', 4: 'mill', 20: 'roast' })), base('dealer') * 0.55 * (1 + EFFECT.dealerKinds * 2));
});

test('Havayolu: şehirdeki her başka dükkân türü satışı büyütüyor', () => {
  near(rate(board({ 12: 'airline' })), base('airline') * 0.2);
  near(rate(board({ 12: 'airline', 0: 'bakery', 4: 'bakery', 20: 'shoe' })), base('airline') * 0.2 * (1 + EFFECT.airlineKinds * 2));
});

test('aileler birbirine mal veriyor: kumaş, deri ve çip oto bayiye; çip ve kahve havayoluna; havayolu kafe ve butiğe', () => {
  for (const [shop, from] of [['dealer', 'textile'], ['dealer', 'tannery'], ['dealer', 'chipfab'], ['airline', 'chipfab'], ['airline', 'roast']] as const) {
    const apart = rate(board({ 12: shop, 0: from }));
    near(rate(board({ 12: shop, 7: from })) - apart, base(shop) * 0.2 * EFFECT.goods, `${from} → ${shop}`);
  }
  near(rate(board({ 12: 'boutique', 7: 'airline' }), 12, 'calm'), base('boutique') * 0.2 * (1 + EFFECT.goods));
  near(rate(board({ 12: 'cafe', 7: 'airline' })), base('cafe') * 0.2 * (1 + EFFECT.cafeOtherShop + EFFECT.goods));
  near(rate(board({ 12: 'bakery', 7: 'airline' })), base('bakery') * 0.2, 'fırına değil');
});

test('Reklam Panosu aynı sıra ve sütundaki dükkânlara, Liman bütün dükkânlara', () => {
  const alone = base('bakery') * 0.2;
  near(rate(board({ 12: 'bakery', 10: 'billboard' })), alone * (1 + EFFECT.billboard));
  near(rate(board({ 12: 'bakery', 22: lv('billboard', 2) })), alone * (1 + EFFECT.billboard * 1.5));
  near(rate(board({ 12: 'bakery', 6: 'billboard' })), alone, 'çaprazdaki pano görünmüyor');
  near(rate(board({ 12: 'bakery', 0: 'harbor' })), alone * (1 + EFFECT.harbor));
  near(rate(board({ 12: 'mill', 10: 'billboard', 0: 'harbor' })), base('mill'), 'yalnız dükkânlar');
});

test('ailelerin haberleri kendi dükkânına: hazırlıksız ×2, hazırlıklı ×3', () => {
  for (const [id, shop] of [['launch', 'electronics'], ['heatwave', 'powershop'], ['holiday', 'airline']] as const) {
    const plain = rate(board({ 12: shop }));
    near(rate(board({ 12: shop }, { live: { id, ready: false, tile: -1 } })), plain * 2, id);
    near(rate(board({ 12: shop }, { live: { id, ready: true, tile: -1 } })), plain * 3, id);
    near(rate(board({ 12: 'bakery' }, { live: { id, ready: true, tile: -1 } })), base('bakery') * 0.2, id);
  }
});

// ------------------------------------------------------------------ akış
/** Kart anında, istenen karolarla; arazi düz, 0. karo su. */
const at = (spec: Spec, over: Partial<Game> = {}): Game => {
  const g = run(newGame(setup(4, { pool: FULL })), ['ready', 0]);
  const land = g.city.land.map((_, i) => (i === 0 ? ('water' as const) : null));
  return { ...g, city: { ...g.city, land, rules: [] }, tiles: tilesOf(spec), cash: 1e6, ...over };
};
const refused = (g: Game, move: Move): string => {
  const r = apply(g, move);
  return r.ok ? 'kabul edildi' : r.reason;
};
const toNight = (g: Game): Game => {
  let next = g;
  while (next.phase !== 'night') next = run(next, next.phase === 'card' ? ['pass'] : ['next']);
  return next;
};

test('Havayolu ve Belediye şehirde tek: ikincisi kurulmuyor, büyütülebiliyor', () => {
  for (const k of UNIQUE) {
    const g = at({ 12: k }, { hand: [{ k }] });
    assert.equal(canPlace(g, k, 13), false);
    assert.equal(refused(g, ['place', 0, 13]), 'tile');
    assert.equal(own(run(g, ['place', 0, 12]).tiles[12])!.l, 2);
    assert.equal(canPlace(at({}), k, 13), true);
  }
});

test('Liman yalnız kıyıya kuruluyor ve yalnız kıyıya taşınıyor', () => {
  const g = at({}, { hand: [{ k: 'harbor' }] });
  assert.deepEqual(g.tiles.flatMap((_, i) => (canPlace(g, 'harbor', i) ? [i] : [])), [1, 5]);
  const built = run(g, ['place', 0, 1]);
  assert.equal(canMove(built, 1, 12), false);
  assert.equal(refused(built, ['move', 1, 12]), 'tile');
  assert.equal(canMove(built, 1, 5), true);
  assert.equal(own(run(built, ['move', 1, 5]).tiles[5])!.k, 'harbor');
});

test('gelen her kartın yeri var: tek binalar ve Liman eli kilitlemiyor', () => {
  let hands = 0;
  for (let seed = 0; seed < 150; seed++) randomGame(setup(seed, { pool: FULL }), 1, (g) => {
    if (g.phase !== 'card') return;
    hands += 1;
    for (const card of g.hand) assert.ok(g.tiles.some((_, i) => canPlace(g, card.k, i)), `${seed}: ${card.k}`);
    for (const k of UNIQUE) assert.ok(g.tiles.filter((tile) => own(tile)?.k === k).length <= 1);
  });
  assert.ok(hands > 1_000);
});

/** Elektronikçisi olan şehirde yeni dağıtılmış el. */
const dealt = (g: Game): Game => run(g, ['pass'], ['next']);

test('Elektronikçi: günde bir kart iki seviye birden kuruluyor, tek seviyenin fiyatına', () => {
  assert.equal(dealt(at({})).hand.some((card) => card.up), false, 'elektronikçi yokken yok');
  const g = dealt(at({ 12: 'electronics' }, { live: null }));
  const lucky = g.hand.findIndex((card) => card.up);
  assert.equal(g.hand.filter((card) => card.up).length, 1);
  const card = g.hand[lucky]!;
  const free = g.tiles.findIndex((_, i) => !g.tiles[i] && canPlace(g, card.k, i));
  const seen = preview(g, lucky, free)!;
  assert.equal(seen.level, 2);
  assert.equal(seen.cost, cardPrice(g, card.k, 0));
  const placed = run(g, ['place', lucky, free]);
  assert.equal(own(placed.tiles[free])!.l, 2);
  near(cityIncome(placed, 'calm').total - cityIncome(g, 'calm').total, seen.delta);
  assert.equal(g.cash - placed.cash, seen.cost);
  // O gün bitti: ne ek kartta ne akşam elinde var; ertesi gün yine geliyor.
  assert.equal(run(placed, ['extra']).hand.some((c) => c.up), false);
  assert.equal(run(placed, ['next']).hand.some((c) => c.up), false);
  const morrow = run(run(toNight(placed), ['sleep', 0]), ['ready', 0]);
  assert.equal(morrow.hand.filter((c) => c.up).length, 1);
});

test('hediye kart kullanılmadıysa sonraki elde yine bir tane var; üçüncü seviyeyi aşmıyor', () => {
  const g = dealt(at({ 12: 'electronics' }));
  assert.equal(run(g, ['fresh']).hand.filter((card) => card.up).length, 1);
  assert.equal(run(g, ['pass'], ['next']).hand.filter((card) => card.up).length, 1);
  assert.deepEqual([levelAfter({ k: 'mill', up: true }, 0), levelAfter({ k: 'mill', up: true }, 1), levelAfter({ k: 'mill', up: true }, 2), levelAfter({ k: 'mill' }, 1)], [2, 3, 3, 2]);
  const top = at({ 12: 'electronics', 13: lv('mill', 2) }, { hand: [{ k: 'mill', up: true }] });
  assert.equal(preview(top, 0, 13)!.cost, cardPrice(top, 'mill', 2));
  assert.equal(own(run(top, ['place', 0, 13]).tiles[13])!.l, 3);
});

test('haftanın şehrinde hediye kart da herkese aynı; elin kartlarını değiştirmiyor', () => {
  for (let seed = 0; seed < 60; seed++) {
    const g = run(newGame(setup(seed, { pool: FULL, fixedHands: true })), ['ready', 0]);
    const spot = g.tiles.findIndex((_, i) => canPlace(g, 'electronics', i));
    const lucky = dealt({ ...g, tiles: g.tiles.map((tile, i) => (i === spot ? { k: 'electronics' as const, l: 1 as const } : tile)) });
    assert.deepEqual(lucky.hand.map((card) => card.k), dealt(g).hand.map((card) => card.k));
    assert.equal(lucky.hand.filter((card) => card.up).length, 1);
  }
});

test('Oto Bayi gün boyu biriktiriyor, akşam bitince toplu satıyor; gece kazandığı ertesi akşama kalıyor', () => {
  let g: Game = { ...at({ 12: 'dealer' }), live: null, paper: { ids: [], truth: 'harvest', fake: null, ready: null } };
  assert.equal(tileIncome(g, 12).stocked, true);
  const hour = tileIncome(g, 12).rate;
  g = run(g, ['pass'], ['next'], ['pass'], ['next'], ['pass']);
  near(g.cash, 1e6, 'akşama kadar kasaya girmiyor');
  near(stockWorth(g, 12), hour * 8);
  assert.equal(refused(g, ['sell', 12]), 'tile', 'elle satılmıyor');
  near(stepGain(g).total, hour * 12);
  g = run(g, ['next']);
  near(g.cash, 1e6 + hour * 12);
  assert.equal(stockWorth(g, 12), 0);
  assert.equal(stepGain(g).total, 0, 'gece satış yok');
  g = run(g, ['sleep', 0]);
  near(stockWorth(g, 12), hour * 12);
});

test('bir adımın getireceği önceden belli: her çeyrek günde ve gecede, stok satışlarıyla (60 rastgele şehir)', () => {
  let [steps, sales] = [0, 0];
  for (let n = 0; n < 60; n++) {
    const options = setup(n, { pool: FULL, rules: n % 2 ? 2 : 1 });
    let g = newGame(options);
    for (const move of randomGame(options, n).moves) {
      const said = move[0] === 'next' ? stepGain(g) : move[0] === 'sleep' ? stepGain(g, g.plans[move[1]] ?? null) : null;
      const after = run(g, move);
      if (said) {
        steps += 1;
        near(said.total, after.cash - g.cash, `${n}: ${g.day}. gün ${move[0]}`);
        near(said.tiles.reduce((sum, [, x]) => sum + x, 0), said.total);
        if (said.tiles.some(([i]) => tileIncome(g, i).stocked)) sales += 1;
      }
      g = after;
    }
  }
  assert.ok(steps > 1000 && sales > 30, `${steps} adım, ${sales} satış`);
});

test('son gece iki dükkânın stoku birden satılıyor: her birinin payı kendi malından', () => {
  const g: Game = { ...at({ 6: { k: 'shoe', l: 1, stock: 100, since: 4 } as OwnTile, 18: { k: 'dealer', l: 1 } }), day: 6, part: 2, phase: 'night', plans: ['shift'], live: { id: 'school', ready: true, tile: -1 } };
  const [shoe, dealer] = [tileIncome(g, 6).rate, tileIncome(g, 18).rate].map((x) => x * 12 * 1.5);
  // İki gün beklemiş ayakkabı ×1,5 ve okullar açılıyor ×3; bayinin malı düz.
  const said = new Map(stepGain(g, 'shift').tiles);
  near(said.get(6)!, (100 + shoe!) * WHOLESALE[2]! * 3);
  near(said.get(18)!, dealer!);
});

test('Oto Bayi: otomobil fuarı o akşamki satışı büyütüyor', () => {
  const day = (ready: boolean | null): number => {
    const g: Game = { ...at({ 12: 'dealer' }), part: 2, phase: 'done', live: ready === null ? null : { id: 'autoshow', ready, tile: -1 } };
    return run(g, ['next']).cash - 1e6;
  };
  near(day(false), day(null) * 2);
  near(day(true), day(null) * 3);
});

test('Oto Bayi: birikmiş mal taşınınca kaybolmuyor, şehir bitince satılıyor', () => {
  let g = at({ 12: { k: 'dealer', l: 1, stock: 700, since: 1 } as OwnTile }, { live: null });
  g = run(g, ['move', 12, 13]);
  assert.equal(own(g.tiles[13])!.stock, 700);
  while (g.day < 6) g = idleDay(g);
  g = toNight(run(g, ['ready', 0]));
  const end = run(g, ['sleep', 0]);
  assert.equal(end.phase, 'end');
  assert.equal(stockWorth(end, 13), 0);
  assert.ok(end.cash > g.cash, 'gece kazandığı da satıldı');
});

test('Belediye: her seviyesi günde bir taşıma hakkı, kurulduğu gün de', () => {
  let g = at({}, { hand: [{ k: 'cityhall' }] });
  assert.equal(g.moves, 1);
  g = run(g, ['place', 0, 12]);
  assert.equal(g.moves, 2);
  g = run({ ...g, phase: 'card', hand: [{ k: 'cityhall', up: true }] }, ['place', 0, 12]);
  assert.equal(g.moves, 4);
  g = run(toNight(g), ['sleep', 0]);
  assert.equal(g.moves, 4);
});

test('mimarın hazır binaları yeni desteyle de olacak yere kuruluyor', () => {
  for (let seed = 0; seed < 300; seed++) {
    const g = newGame(setup(seed, { pool: FULL, masters: ['architect'] }));
    const mine = g.tiles.flatMap((tile, i) => (own(tile) ? [[own(tile)!.k, i] as const] : []));
    assert.equal(mine.length, 3);
    for (const [k, i] of mine) if (k === 'harbor') assert.ok(neighbours(i, g.city.size).some((j) => g.city.land[j] === 'water'), `${seed}`);
  }
});
