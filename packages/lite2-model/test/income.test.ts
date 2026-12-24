import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDINGS,
  BUILDING_IDS,
  FAMILY_IDS,
  NEWS_IDS,
  PLAN_IDS,
  REASON_CODES,
  RULE_IDS,
  SPECIAL_IDS,
  cityIncome,
  describeCity,
  fashionColor,
  stream,
  supplyOf,
  tileIncome,
  type Board,
  type BuildingId,
  type City,
  type Tile,
} from '../src/index';

const near = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${text} ${a} ≠ ${b}`);

/** Düz arazide elle kurulmuş tahta. Karo 12 ortada; komşuları 7, 13, 17, 11. */
function board(tiles: Readonly<Record<number, BuildingId | Tile>>, over: Partial<Board> & { land?: Readonly<Record<number, City['land'][number]>>; rules?: City['rules']; rival?: City['rival'] } = {}): Board {
  const city: City = { ...describeCity(1, { families: ['bread', 'coffee', 'fashion'], specials: ['house', 'park', 'turbine'] }), land: Array(25).fill(null), rules: over.rules ?? [], rival: over.rival ?? 'kemal' };
  for (const [i, land] of Object.entries(over.land ?? {})) city.land[Number(i)] = land;
  const list: (Tile | null)[] = Array(25).fill(null);
  for (const [i, tile] of Object.entries(tiles)) list[Number(i)] = typeof tile === 'string' ? { k: tile, l: 1 } : tile;
  return { city, tiles: list, masters: over.masters ?? [], day: over.day ?? 1, live: over.live ?? null, boost: over.boost ?? null };
}
const rate = (b: Board, i = 12, when?: 'now' | 'calm'): number => tileIncome(b, i, when).rate;
const BAKERY = BUILDINGS.bakery.base;

test('marj: yalnız fırın %20, değirmenle %55, tarlasıyla %85, organize sanayide %100', () => {
  near(rate(board({ 12: 'bakery' })), BAKERY * 0.2);
  near(rate(board({ 12: 'bakery', 7: 'mill' })), BAKERY * 0.55);
  const full = board({ 12: 'bakery', 7: 'mill', 2: 'wheat' });
  near(rate(full), BAKERY * 0.85);
  near(rate(board({ 12: 'bakery', 7: 'mill', 2: 'wheat' }, { rules: ['industrial'] })), BAKERY);
  assert.deepEqual(supplyOf(full, 12), [7, 2]);
  assert.equal(tileIncome(full, 12).chain, 2);
  near(rate(board({ 12: 'bakery', 2: 'mill' })), BAKERY * 0.2, 'iki karo ötedeki değirmen sayılmaz');
  near(rate(board({ 12: 'bakery', 7: 'roast' })), BAKERY * 0.2, 'başka ailenin işlemesi sayılmaz');
});

test('tedarikçi: tarlalı olan ve yüksek seviyeli olan öne geçer', () => {
  assert.deepEqual(supplyOf(board({ 12: 'bakery', 7: { k: 'mill', l: 3 }, 17: 'mill', 22: 'wheat' }), 12), [17, 22]);
  assert.deepEqual(supplyOf(board({ 12: 'bakery', 7: 'mill', 17: { k: 'mill', l: 2 } }), 12), [17]);
});

test('aynı dükkân çoğalınca müşteri bölünür, serbest pazarda yarısı kadar; rakibin kopyası da böler', () => {
  near(rate(board({ 12: 'bakery', 0: 'bakery' })), BAKERY * 0.2 * 0.87);
  near(rate(board({ 12: 'bakery', 0: 'bakery' }, { rules: ['openmarket'] })), BAKERY * 0.2 * 0.935);
  near(rate(board({ 12: 'bakery', 0: { rival: true, copy: 'bakery', rate: 80 } }, { rival: 'aras' })), BAKERY * 0.2 * 0.87);
  near(rate(board({ 12: 'bakery', 0: { rival: true, copy: null, rate: 80 } })), BAKERY * 0.2);
});

test("Deniz'in binası yanındaki dükkânı %30 düşürür, öbür rakiplerinki düşürmez", () => {
  const rival: Tile = { rival: true, copy: null, rate: 80 };
  near(rate(board({ 12: 'bakery', 7: rival }, { rival: 'deniz' })), BAKERY * 0.2 * 0.7);
  near(rate(board({ 12: 'bakery', 7: rival }, { rival: 'kemal' })), BAKERY * 0.2);
});

test('komşular: evler, park, türbin; toprak ve meydan', () => {
  near(rate(board({ 12: 'bakery', 7: 'house' })), BAKERY * 0.2 * 1.4);
  near(rate(board({ 12: 'cafe', 7: 'park' })), BUILDINGS.cafe.base * 0.2 * 1.25);
  near(rate(board({ 12: 'cafe', 7: 'park' }, { rules: ['green'] })), BUILDINGS.cafe.base * 0.2 * 1.5);
  near(rate(board({ 12: 'cafe', 7: 'park' }, { land: { 7: 'grove' } })), BUILDINGS.cafe.base * 0.2 * 1.5);
  near(rate(board({ 12: 'mill', 7: 'turbine' })), BUILDINGS.mill.base * 1.25);
  near(rate(board({ 12: 'mill', 7: 'turbine' }, { land: { 7: 'hill' } })), BUILDINGS.mill.base * 1.5);
  near(rate(board({ 12: 'wheat' }, { land: { 12: 'fertile' } })), BUILDINGS.wheat.base * 2.5);
  near(rate(board({ 12: 'wheat' }, { land: { 12: 'hill' } })), BUILDINGS.wheat.base);
  near(rate(board({ 12: 'bakery' }, { land: { 12: 'plaza' } })), BAKERY * 0.2 * 1.6);
  near(rate(board({ 12: 'bakery' }, { land: { 12: 'road' } })), BAKERY * 0.2 * 1.35);
});

test('kafe başka dükkândan ve değirmenin unundan güç alır', () => {
  const base = BUILDINGS.cafe.base * 0.2;
  near(rate(board({ 12: 'cafe', 7: 'bakery' })), base * 1.3);
  near(rate(board({ 12: 'cafe', 7: 'cafe' })), base * 0.87);
  near(rate(board({ 12: 'cafe', 7: 'mill' })), base * 1.2);
});

test("butik: günün rengiyse ×2,2, değilse ×0,8; 'calm' renge bakmaz", () => {
  const today = fashionColor(1, 3);
  const base = BUILDINGS.boutique.base * 0.2;
  const other = ((today + 1) % 3) as 0 | 1 | 2;
  near(rate(board({ 12: { k: 'boutique', l: 1, color: today } }, { day: 3 })), base * 2.2);
  near(rate(board({ 12: { k: 'boutique', l: 1, color: other } }, { day: 3 })), base * 0.8);
  near(rate(board({ 12: { k: 'boutique', l: 1, color: other } }, { day: 3 }), 12, 'calm'), base);
});

test('ayakkabıcı stoklar: kasaya girmez, toplam gelire girer', () => {
  const b = board({ 12: 'shoe', 0: 'bakery' });
  assert.equal(tileIncome(b, 12).stocked, true);
  const sum = cityIncome(b);
  near(sum.cash, BAKERY * 0.2);
  near(sum.stock, BUILDINGS.shoe.base * 0.2);
  near(sum.total, sum.cash + sum.stock);
});

test('pazar yeri: yanındaki farklı dükkân türü kadar kazanır, dükkânsız kazanmaz', () => {
  assert.equal(rate(board({ 12: 'market' })), 0);
  const one = rate(board({ 12: 'market', 7: 'bakery' }));
  assert.ok(one > 0);
  near(rate(board({ 12: 'market', 7: 'bakery', 11: 'bakery' })), one);
  near(rate(board({ 12: 'market', 7: 'bakery', 11: 'cafe' })), one * 2);
});

test('grev marjı %20\'ye indirir; hazırlıklı etkilenmez ve ×1,25 kazanır', () => {
  const tiles = { 12: 'bakery', 7: 'mill', 2: 'wheat' } as const;
  near(rate(board(tiles, { live: { id: 'strike', ready: false, tile: -1 } })), BAKERY * 0.2);
  near(rate(board(tiles, { live: { id: 'strike', ready: true, tile: -1 } })), BAKERY * 0.85 * 1.25);
  near(rate(board(tiles, { live: { id: 'strike', ready: false, tile: -1 } }), 12, 'calm'), BAKERY * 0.85);
});

test('un zammı: kendi unu olmayan fırın durur; hazırlıklıysa etkilenmez', () => {
  near(rate(board({ 12: 'bakery' }, { live: { id: 'flour', ready: false, tile: -1 } })), 0);
  near(rate(board({ 12: 'bakery' }, { live: { id: 'flour', ready: true, tile: -1 } })), BAKERY * 0.2);
  near(rate(board({ 12: 'bakery', 7: 'mill' }, { live: { id: 'flour', ready: false, tile: -1 } })), BAKERY * 0.55 * 2);
});

test('kıyı, esnaf birliği, usta ve el ilanı: her birinin payı', () => {
  const water = { 7: 'water' } as const;
  near(rate(board({ 12: 'cafe' }, { land: water })), BUILDINGS.cafe.base * 0.2 * 1.4);
  near(rate(board({ 12: 'house' }, { land: water })), BUILDINGS.house.base * 1.4);
  near(rate(board({ 12: 'bakery' }, { land: water })), BAKERY * 0.2, 'fırın kıyıyı sevmiyor');
  near(rate(board({ 12: 'bakery', 0: 'cafe', 4: 'shoe' }, { rules: ['guild'] })), BAKERY * 0.2 * 1.16);
  for (const [shop, master] of [['bakery', 'baker'], ['cafe', 'barista'], ['shoe', 'cobbler']] as const) near(rate(board({ 12: shop }, { masters: [master] })), BUILDINGS[shop].base * 0.2 * 1.3, master);
  near(rate(board({ 12: { k: 'boutique', l: 1, color: 0 } }, { masters: ['tailor'] }), 12, 'calm'), BUILDINGS.boutique.base * 0.2 * 1.3);
  near(rate(board({ 12: 'bakery' }, { boost: 'flyers' })), BAKERY * 0.2 * 1.25);
  near(rate(board({ 12: 'bakery' }, { boost: 'flyers' }), 12, 'calm'), BAKERY * 0.2);
});

test('haberler: hangi bina, ne kadar; hazırlıklıysa daha çok', () => {
  const cases = [
    ['cold', { 12: 'cafe' }, {}, 2, 3],
    ['cold', { 12: 'bakery' }, {}, 1, 1],
    ['fashionweek', { 12: { k: 'boutique', l: 1, color: fashionColor(1, 1) } }, {}, 2, 3],
    ['harvest', { 12: 'bakery', 7: 'mill', 2: 'wheat' }, {}, 1.8, 2.6],
    ['harvest', { 12: 'bakery', 7: 'mill' }, {}, 1, 1],
    ['festival', { 12: 'bakery', 7: 'park' }, {}, 1.8, 2.6],
    ['tourists', { 12: 'bakery' }, { land: { 7: 'water' } }, 2, 3],
    ['storm', { 12: 'mill', 7: 'turbine' }, {}, 1.8, 2.6],
    ['critic', { 12: 'bakery' }, {}, 2, 3],
  ] as const;
  for (const [id, tiles, over, plain, ready] of cases) {
    const base = rate(board(tiles, over));
    near(rate(board(tiles, { ...over, live: { id, ready: false, tile: 12 } })), base * plain, id);
    near(rate(board(tiles, { ...over, live: { id, ready: true, tile: 12 } })), base * ready, id);
    near(rate(board(tiles, { ...over, live: { id, ready: true, tile: 12 } }), 12, 'calm'), rate(board(tiles, over), 12, 'calm'), id);
  }
});

test('rastgele 300 tahta: gelir ne eksi ne NaN, nedenler dolu ve bilinen kodlardan', () => {
  const codes = new Set<string>(REASON_CODES);
  for (let seed = 0; seed < 300; seed++) {
    const rng = stream(seed, 'deck', 99);
    const city = describeCity(seed, { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] }, 2);
    const tiles = city.land.map((land): Tile | null => {
      if (land === 'water' || rng.next() < 0.2) return null;
      if (rng.next() < 0.15) return { rival: true, copy: rng.next() < 0.5 ? 'bakery' : null, rate: 80 };
      const k = rng.pick(BUILDING_IDS);
      return { k, l: rng.pick([1, 2, 3] as const), ...(k === 'boutique' ? { color: rng.pick([0, 1, 2] as const) } : {}) };
    });
    const b: Board = { city: { ...city, rules: [rng.pick(RULE_IDS), rng.pick(RULE_IDS)] }, tiles, masters: ['baker', 'tailor'], day: 1 + rng.int(6), live: { id: rng.pick(NEWS_IDS), ready: rng.next() < 0.5, tile: rng.int(25) }, boost: rng.pick(PLAN_IDS) };
    for (const when of ['now', 'calm'] as const) {
      const sum = cityIncome(b, when);
      assert.ok(Number.isFinite(sum.total) && sum.total >= 0);
      tiles.forEach((tile, i) => {
        const one = tileIncome(b, i, when);
        assert.ok(one.rate >= 0 && Number.isFinite(one.rate));
        for (const reason of one.reasons) assert.ok(codes.has(reason.code) && Number.isFinite(reason.value), reason.code);
        if (tile && !('rival' in tile) && BUILDINGS[tile.k].role === 'shop') assert.equal(one.reasons.filter((r) => r.how === 'margin').length, 1);
      });
    }
  }
});
