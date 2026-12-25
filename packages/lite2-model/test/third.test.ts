/** Üçüncü baskı (Tur 126): büyükşehir, açılan uzmanlıklar, yeni ustalar ve başlangıç yardımı. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARRIVALS,
  BUILDINGS,
  CHAINS,
  FAMILY_IDS,
  HELP_IDS,
  MASTER_EFFECT,
  MASTER_IDS,
  SHOP_MASTER,
  SPECS,
  apply,
  buyoutCost,
  canStand,
  cardPrice,
  cityIncome,
  describeCity,
  extraCost,
  neighbours,
  newGame,
  nightHours,
  own,
  rivalGrowth,
  specReady,
  tileIncome,
  validSetup,
  type BuildingId,
  type FamilyId,
  type Game,
  type MasterId,
  type Setup,
} from '../src/index';
import { FULL, THIRD, idleDay, randomGame, run, setup } from './play';

const metro = (seed: number, over: Partial<Setup> = {}): Setup => setup(seed, { ...THIRD, kind: 'metro', rules: 2, ...over });
const near = (a: number, b: number, text = ''): void => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${text} ${a} ≠ ${b}`);

describe('büyükşehir', () => {
  test('6×6 tahta, sekiz gün, iki kural, dört aile ve üç özel bina', () => {
    for (let seed = 0; seed < 80; seed++) {
      const g = newGame(metro(seed));
      assert.deepEqual([g.city.size, g.tiles.length, g.city.land.length, g.city.days, new Set(g.city.rules).size], [6, 36, 36, 8, 2]);
      assert.deepEqual([new Set(g.city.families).size, new Set(g.city.specials).size, new Set(g.city.deck).size], [4, 3, 15]);
      const water = g.city.land.flatMap((land, i) => (land === 'water' ? [i] : []));
      const reach = new Set([water[0]!]);
      for (const i of reach) for (const j of neighbours(i, 6)) if (water.includes(j)) reach.add(j);
      assert.ok(water.length >= 2 && reach.size === water.length && water.every((i) => neighbours(i, 6).length < 4), 'su kenarda ve bitişik');
      assert.ok(g.city.land.includes('plaza'));
    }
  });

  test('rastgele hamlelerle de sekizinci gecede bitiyor; rakip tahtanın her yerine kurabiliyor', () => {
    const spots = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const { game } = randomGame(metro(seed, { no: 5 }), 4);
      assert.deepEqual([game.phase, game.day], ['end', 8]);
      game.tiles.forEach((tile, i) => tile && 'rival' in tile && spots.add(i));
    }
    assert.ok([...spots].some((i) => i >= 25), 'son sıralar boş kalıyor');
  });

  test('Liman kıyıda, mal ve komşuluk altılı tahtada doğru', () => {
    const city = describeCity(3, FULL, 2, 'metro', 3);
    for (let i = 0; i < 36; i++) assert.equal(canStand({ ...city, land: Array(36).fill(null) }, 'harbor', i), false);
    const land = Array(36).fill(null);
    const g: Game = { ...newGame(metro(3)), city: { ...city, land, rules: [] }, live: null };
    const put = (tiles: Record<number, BuildingId>): Game => ({ ...g, tiles: Array.from({ length: 36 }, (_, i) => (tiles[i] ? { k: tiles[i]!, l: 1 as const } : null)) });
    // 5 ile 6 beşli tahtada komşu olurdu; altılıda biri birinci sıranın sonu, öbürü ikincinin başı.
    assert.equal(tileIncome(put({ 5: 'bakery', 6: 'mill' }), 5).chain, 0);
    assert.equal(tileIncome(put({ 5: 'bakery', 11: 'mill', 17: 'wheat' }), 5).chain, 2);
  });
});

describe('açılan uzmanlıklar', () => {
  const grown = (specs: FamilyId[] | undefined): Game => {
    const g = newGame(setup(3, { ...THIRD, pool: { ...FULL, ...(specs ? { specs } : {}) } }));
    const tiles = [...g.tiles];
    (Object.keys(SPECS) as (keyof typeof SPECS)[]).forEach((k, i) => (tiles[i] = { k, l: 3 }));
    return { ...g, tiles, phase: 'done' };
  };
  test('yalnız açılmış ailenin üçüncü seviye dükkânı uzmanlık soruyor', () => {
    const g = grown(['coffee', 'auto']);
    const ready = g.tiles.flatMap((tile, i) => (specReady(g, i) ? [own(tile)!.k] : []));
    assert.deepEqual(ready, ['cafe', 'dealer']);
    const shut = g.tiles.findIndex((tile) => own(tile)?.k === 'bakery');
    assert.deepEqual(apply(g, ['spec', shut, 0]), { ok: false, reason: 'tile' });
  });
  test('açılanlar yazmıyorsa (eski kurulum) hepsi açık; hiçbiri açılmamışsa hiçbiri', () => {
    assert.equal(grown(undefined).tiles.filter((_, i) => specReady(grown(undefined), i)).length, 8);
    assert.equal(grown([]).tiles.filter((_, i) => specReady(grown([]), i)).length, 0);
  });
});

describe('ustalar', () => {
  const day = (masters: MasterId[], over: Partial<Setup> = {}): Game => newGame(setup(11, { ...THIRD, masters, ...over }));

  test('on altı usta: her ailenin dükkânına bir usta, sekizi genel', () => {
    assert.equal(new Set(MASTER_IDS).size, 16);
    for (const family of FAMILY_IDS) assert.ok(MASTER_IDS.includes(SHOP_MASTER[CHAINS[family][2]]!), family);
    assert.equal(new Set(Object.values(SHOP_MASTER)).size, 8);
  });

  test('dükkân ustası yalnız kendi dükkânını büyütüyor', () => {
    for (const family of FAMILY_IDS) {
      const shop = CHAINS[family][2];
      for (const master of MASTER_IDS) {
        const g = day([]);
        const tiles = g.tiles.map((_, i) => (i === g.city.land.findIndex((land) => land === null) ? { k: shop, l: 1 as const } : null));
        const rate = (masters: MasterId[]): number => cityIncome({ ...g, masters, tiles }, 'calm').total;
        assert.equal(rate([master]) > rate([]) + 1e-9, SHOP_MASTER[shop] === master, `${shop} ${master}`);
      }
    }
  });

  test('kalfa ham madde ve işlemeyi ucuzlatıyor, dükkânı ve özel binayı değil', () => {
    for (const [k, def] of Object.entries(BUILDINGS)) {
      const supply = def.role === 'raw' || def.role === 'process';
      const [plain, cheap] = [cardPrice(day([]), k as BuildingId, 0), cardPrice(day(['foreman']), k as BuildingId, 0)];
      assert.equal(cheap, supply ? Math.round(def.price * MASTER_EFFECT.foremanPrice) : plain, k);
    }
  });

  test('simsar günün yalnız ilk ek kartını ucuza getiriyor', () => {
    const [plain, g] = [day([]), day(['trader'])];
    assert.equal(extraCost(g), Math.round(extraCost(plain) * MASTER_EFFECT.traderPrice));
    for (const extra of [1, 2]) assert.equal(extraCost({ ...g, extra }), extraCost({ ...plain, extra }));
  });

  test('gececi geceyi uzatıyor; rakibin gecesi uzamıyor', () => {
    const [plain, g] = [day([]), day(['nightowl'])];
    near(nightHours(g), nightHours(plain), 'rakibin de sayıldığı gece');
    const at = (one: Game): Game => {
      let next: Game = { ...one, tiles: one.tiles.map((_, i) => (i === one.city.land.findIndex((land) => land === null) ? { k: 'mill' as const, l: 3 as const } : null)) };
      next = run(next, ['ready', 0]);
      while (next.phase !== 'night') next = run(next, next.phase === 'card' ? ['pass'] : ['next']);
      return { ...next, plans: [] };
    };
    const [a, b] = [at(plain), at(g)];
    const [c, d] = [run(a, ['sleep', 0]), run(b, ['sleep', 0])];
    near((d.cash - b.cash) / (c.cash - a.cash), MASTER_EFFECT.nightowl);
    assert.equal(d.rival.cash, c.rival.cash);
  });

  test('avukat varken bayrak, başka yer oldukça, senin binanın yanına dikilmiyor', () => {
    let beside = 0;
    for (let seed = 0; seed < 60; seed++) {
      for (const masters of [['lawyer'], []] as MasterId[][]) {
        randomGame(setup(seed, { ...THIRD, masters }), 6, (g) => {
          if (g.phase !== 'paper') return;
          const guarded = (i: number): boolean => neighbours(i, 5).some((j) => own(g.tiles[j]));
          const free = g.tiles.flatMap((tile, i) => (!tile && g.city.land[i] !== 'water' && !guarded(i) ? [i] : []));
          const bad = g.rival.next.filter(guarded).length;
          if (!masters.length) beside += bad;
          else if (free.length >= g.rival.next.length) assert.equal(bad, 0, `tohum ${seed}, ${g.day}. gün`);
        });
      }
    }
    assert.ok(beside > 20, 'avukatsız bayrak binanın yanına da dikiliyor');
  });

  test('emlakçı üçüncü baskıda satın almayı da ucuzlatıyor; eskisinde yalnız taşıma', () => {
    const cost = (masters: MasterId[], edition: 2 | 3): number => {
      const g = idleDay(newGame(setup(5, { pool: FULL, edition, masters })));
      return buyoutCost(g, g.tiles.findIndex((tile) => tile && 'rival' in tile));
    };
    assert.ok(Math.abs(cost(['estate'], 3) - cost([], 3) * MASTER_EFFECT.estateBuyout) <= 1);
    assert.equal(cost(['estate'], 2), cost([], 2));
    assert.equal(day(['estate']).moves, 3);
  });
});

describe('başlangıç yardımı', () => {
  test('yalnız ilk gün sürüyor: gece planının ertesi güne verdiği', () => {
    assert.ok(HELP_IDS.length === 5);
    const first = (help?: Setup['help']): Game => newGame(setup(21, { ...THIRD, ...(help ? { help } : {}) }));
    const plain = first();
    assert.equal(run(first('scout'), ['ready', 0]).hand.length, 5);
    assert.deepEqual(run(first('scout'), ['ready', 0]).hand.slice(0, 3), run(plain, ['ready', 0]).hand, 'ilk elin hikâyesi duruyor');
    assert.ok(cardPrice(first('wholesale'), 'mill', 0) < cardPrice(plain, 'mill', 0));
    assert.ok(first('tip').paper.fake && !plain.paper.fake);
    assert.ok(run(first('training'), ['ready', 0]).hand.some((card) => card.up));
    assert.equal(first('flyers').boost, 'flyers');
    for (const help of HELP_IDS) assert.ok(idleDay({ ...first(help), plans: [] }).boost === null, help);
  });
});

test('rakibin büyümesi üçüncü baskıda açılımlar bitene kadar sürüyor, sonra duruyor', () => {
  for (let no = 1; no < 60; no++) {
    assert.ok(rivalGrowth(no + 1, 3) >= rivalGrowth(no, 3));
    assert.equal(rivalGrowth(no + 1, 2), rivalGrowth(no + 1));
  }
  assert.ok(rivalGrowth(25, 3) > rivalGrowth(10, 3), 'onuncu şehirden sonra da büyüyor');
  assert.equal(rivalGrowth(60, 3), rivalGrowth(400, 3));
});

test('kurulum: üçüncü baskının yeni alanları denetleniyor', () => {
  const good = metro(4, { help: 'flyers', pool: { ...FULL, specs: ['bread'] }, masters: ['lawyer', 'pilot'] });
  assert.ok(validSetup(good));
  assert.ok(validSetup({ ...good, pool: { ...FULL, specs: [] } }));
  for (const bad of [
    { ...good, help: 'shift' },
    { ...good, help: null },
    { ...good, pool: { ...FULL, specs: ['toString'] } },
    { ...good, pool: { ...FULL, specs: ['bread', 'bread'] } },
    { ...good, pool: { ...FULL, specs: 'bread' } },
    { ...good, pool: { ...FULL, families: ['bread', 'coffee', 'fashion'] } },
    { ...good, edition: 4 },
    { ...good, kind: 'mega' },
  ]) assert.equal(validSetup(bad), false, JSON.stringify(bad));
});

describe('sonradan gelenler', () => {
  const upTo = (no: number, edition: 2 | 3 = 3): Set<string> => {
    const met = new Set<string>();
    for (let seed = 0; seed < 150; seed++) {
      randomGame(setup(seed, { pool: FULL, edition, no, rules: 2 }), 3, (g) => [g.city.rival, ...g.city.rules, ...g.paper.ids, ...g.plans].forEach((id) => met.add(id)));
    }
    return met;
  };
  test('kural, rakip, haber ve gece planı kendi şehrinden önce çıkmıyor, sonra hepsi çıkıyor', () => {
    const late = Object.entries(ARRIVALS) as [string, number][];
    assert.ok(late.length >= 12);
    const [first, last] = [upTo(1), upTo(40)];
    for (const [id, no] of late) {
      assert.ok(no > 1 && no <= 33, id);
      assert.ok(!first.has(id), `${id} ilk günden çıkıyor`);
      assert.ok(last.has(id), `${id} hiç çıkmıyor`);
    }
    const old = upTo(1, 2);
    for (const [id] of late) assert.ok(old.has(id), `${id}: ikinci baskı değişmiyor`);
  });
  test('en dar destede bile gazetenin üç başlığı var', () => {
    for (let seed = 0; seed < 200; seed++) {
      let g = newGame(setup(seed, { ...THIRD, pool: { families: ['bread', 'coffee', 'fashion'], specials: ['house', 'park', 'turbine'], specs: [] } }));
      while (g.phase !== 'end') {
        assert.equal(new Set(g.paper.ids).size, 3);
        g = idleDay(g);
      }
    }
  });
});
