import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDINGS, FIRST_CITY, NEWS, RIVAL, apply, buyoutCost, canMove, canPlace, cardPrice, cityIncome, extraCost, fits, freshCost, movePreview, newGame, own, preview, result, rivalRate, stockWorth, tileIncome,
  type BuildingId, type Game, type Move, type OwnTile, type Tile,
} from '../src/index';
import { FULL, NEW, POOL, idleDay, randomGame, run, setup } from './play';

const refused = (game: Game, move: Move): string => {
  const r = apply(game, move);
  return r.ok ? 'kabul edildi' : r.reason;
};
const freeTiles = (game: Game): number[] => game.tiles.flatMap((tile, i) => (!tile && game.city.land[i] !== 'water' ? [i] : []));
/** Kart anında, istenen karolarla. */
const midday = (seed: number, tiles: Record<number, Tile>, over: Partial<Game> = {}): Game => {
  const game = run(newGame(setup(seed)), ['ready', 0]);
  return { ...game, tiles: game.tiles.map((tile, i) => tiles[i] ?? tile), ...over };
};
const deepFreeze = <T>(x: T): T => {
  if (x && typeof x === 'object') for (const value of Object.values(Object.freeze(x))) deepFreeze(value);
  return x;
};

/** Genel kurallar iki desteyle de denetleniyor: Tur 123'ünki ve hepsi açık. */
const mixed = (seed: number): typeof POOL => (seed % 2 ? FULL : POOL);

/** Kart oynamadan bir hamle ileri. */
const step = (game: Game): Game => run(game, game.phase === 'paper' ? ['ready', 0] : game.phase === 'card' ? ['pass'] : game.phase === 'night' ? ['sleep', 0] : ['next']);
const idleTo = (game: Game): Game => (game.phase === 'end' ? game : idleTo(step(game)));

test('yeni şehir: 1. günün sabahı, gazete açık, kasada 190 ₺', () => {
  const game = newGame(setup(13));
  assert.deepEqual([game.day, game.part, game.phase, game.cash], [1, 0, 'paper', 190]);
  assert.equal(new Set(game.paper.ids).size, 3);
  assert.ok(game.paper.ids.includes(game.paper.truth));
  assert.ok(game.tiles.every((tile) => tile === null));
  assert.ok(game.rival.next.length === 1 && game.city.land[game.rival.next[0]!] !== 'water');
});

test('kart oynamadan altı gün: 50 tohumda sona varıyor, rakip geçiyor', () => {
  for (let seed = 0; seed < 50; seed++) {
    let game = newGame(setup(seed));
    for (let day = 1; day <= 6; day++) {
      assert.equal(game.day, day);
      game = idleDay(game);
    }
    assert.equal(game.phase, 'end');
    assert.equal(result(game).stars, 1);
    for (const move of [['next'], ['pass'], ['ready', 0], ['sleep', 0], ['extra']] as Move[]) assert.equal(refused(game, move), 'phase');
  }
});

test('ilk el: bir dükkân, onun tedarikçisi ve bir özel bina', () => {
  for (let seed = 0; seed < 100; seed++) for (const fixedHands of [false, true]) {
    const { hand, city } = run(newGame(setup(seed, { fixedHands, pool: mixed(seed) })), ['ready', 0]);
    const roles = hand.map((card) => BUILDINGS[card.k].role).sort();
    assert.deepEqual(roles, ['process', 'shop', 'special']);
    const families = hand.flatMap((card) => BUILDINGS[card.k].family ?? []);
    assert.deepEqual(families, [city.common, city.common]);
  }
});

test('holdingde el kilitlenmiyor: kart varsa biri uyar, biri alınır', () => {
  let hands = 0;
  for (let seed = 0; seed < 200; seed++) randomGame(setup(seed, { pool: mixed(seed) }), 1, (game) => {
    if (game.phase !== 'card') return;
    const cheapest = (k: BuildingId): number => Math.min(...game.tiles.map((tile, i) => (canPlace(game, k, i) ? cardPrice(game, k, own(tile)?.l ?? 0) : Infinity)));
    const placeable = game.city.deck.filter((k) => cheapest(k) < Infinity);
    assert.ok(game.hand.every((card) => placeable.includes(card.k)), 'konamayan kart geldi');
    if (placeable.some((k) => fits(game, k))) {
      hands += 1;
      assert.ok(game.hand.some((card) => fits(game, card.k)), `uyan kart yok: ${seed}, ${game.day}. gün`);
    }
  });
  assert.ok(hands > 1_000);
  // El dağıtıldığı an: alınabilen bir bina varsa elde de alınabilen var.
  for (let seed = 0; seed < 200; seed++) {
    let last = '';
    randomGame(setup(seed, { pool: mixed(seed) }), 2, (game) => {
      const key = `${game.day}.${game.part}.${game.deals}`;
      if (game.phase !== 'card' || key === last) return;
      last = key;
      const buyable = (k: BuildingId): boolean => game.tiles.some((tile, i) => canPlace(game, k, i) && cardPrice(game, k, own(tile)?.l ?? 0) <= game.cash);
      if (game.city.deck.some(buyable)) assert.ok(game.hand.some((card) => buyable(card.k)), `alınabilen kart yok: ${seed}`);
    });
  }
});

test('haftanın şehri: iki ayrı oyuncu her an aynı eli, haberi ve gece planlarını görüyor', () => {
  for (let seed = 0; seed < 200; seed++) {
    const seen = [1, 2].map((player) => {
      const log: string[] = [];
      randomGame(setup(seed, { fixedHands: true, rules: 2, pool: mixed(seed) }), player, (game) => {
        if (game.phase === 'paper') log.push(`${game.day} gazete ${game.paper.ids} ${game.paper.truth}`);
        // Keşif planını seçen fazladan iki kart görüyor; ilk üçü yine herkesinki. Hediyenin işareti elektronikçisi olanda.
        if (game.phase === 'card' && game.deals === 0) log.push(`${game.day}.${game.part} el ${JSON.stringify(game.hand.slice(0, 3).map(({ k, color }) => ({ k, color })))}`);
        if (game.phase === 'night') log.push(`${game.day} plan ${game.plans}`);
      });
      return [...new Set(log)];
    });
    assert.deepEqual(seen[0], seen[1], `tohum ${seed}`);
    assert.equal(seen[0]!.length, 6 * 5);
  }
});

test('yenilemek sonraki anın elini değiştirmiyor', () => {
  for (let seed = 0; seed < 50; seed++) {
    const start = run(newGame(setup(seed, { fixedHands: true })), ['ready', 0]);
    const fresh = run(start, ['fresh']);
    assert.notDeepEqual(fresh.hand, start.hand);
    assert.deepEqual(run(fresh, ['pass'], ['next']).hand, run(start, ['pass'], ['next']).hand);
  }
});

test('ilk yenileme bedava, sonrakiler giderek pahalı; ek kart da', () => {
  let game = midday(3, {}, { cash: 1e6 });
  const costs: number[] = [];
  for (let n = 0; n < 4; n++) {
    costs.push(freshCost(game));
    game = run(game, ['fresh']);
  }
  assert.equal(costs[0], 0);
  assert.ok(costs[1]! > 0 && costs[2]! > costs[1]! && costs[3]! > costs[2]!, costs.join());
  const first = extraCost(game);
  game = run(game, ['pass'], ['extra']);
  assert.ok(extraCost(game) > first);
  assert.equal(game.phase, 'card');
});

test('önizleme: gelirin farkı koyduktan sonraki farka eşit, girdi değişmiyor', () => {
  let checked = 0;
  for (let seed = 0; seed < 60; seed++) randomGame(setup(seed, { masters: ['architect'], pool: mixed(seed) }), 3, (game) => {
    if (game.phase !== 'card') return;
    deepFreeze(game);
    const tile = game.tiles.findIndex((_, i) => canPlace(game, game.hand[0]!.k, i));
    const seenBefore = preview(game, 0, tile);
    if (!seenBefore || seenBefore.cost > game.cash) return;
    const after = run(game, ['place', 0, tile]);
    assert.ok(Math.abs(cityIncome(after, 'calm').total - cityIncome(game, 'calm').total - seenBefore.delta) < 1e-6);
    assert.equal(game.cash - after.cash, seenBefore.cost);
    checked += 1;
  });
  assert.ok(checked > 300);
  const game = midday(3, {});
  assert.equal(preview(game, 0, game.city.land.indexOf('water')), null);
});

test('taşıma önizlemesi: gelirin farkı taşıdıktan sonraki farka eşit, bugün de; hak bitmişken de gösteriliyor, olmayacak yerde null', () => {
  let checked = 0;
  for (let seed = 0; seed < 60; seed++) randomGame(setup(seed, { ...NEW, masters: ['architect'] }), 5, (game) => {
    if (game.phase !== 'done' || game.moves < 1) return;
    deepFreeze(game);
    const from = game.tiles.findIndex((tile) => own(tile));
    const to = game.tiles.findIndex((_, i) => canMove(game, from, i));
    if (from < 0 || to < 0) return;
    const seen = movePreview(game, from, to)!;
    const after = run(game, ['move', from, to]);
    assert.ok(Math.abs(cityIncome(after, 'calm').total - cityIncome(game, 'calm').total - seen.delta) < 1e-6);
    assert.ok(Math.abs(cityIncome(after).total - cityIncome(game).total - seen.today.delta) < 1e-6);
    assert.deepEqual(seen.own, tileIncome(after, to, 'calm'));
    assert.ok(seen.others.every(({ tile }) => tile !== from && tile !== to));
    assert.deepEqual(movePreview({ ...game, moves: 0 }, from, to), seen);
    checked += 1;
  });
  assert.ok(checked > 200, String(checked));
  const game = midday(3, {});
  assert.equal(movePreview(game, 0, 1), null, 'taşınacak bina yok');
});

test('öğlen haber gerçek oluyor, gece bitince sönüyor; hazırlandığın çıkarsa hazır', () => {
  for (let seed = 0; seed < 40; seed++) {
    const paper = newGame(setup(seed)).paper;
    const right = paper.ids.indexOf(paper.truth);
    for (const pick of [right, (right + 1) % 3]) {
      const morning = run(newGame(setup(seed)), ['ready', pick]);
      assert.equal(morning.live, null);
      const noon = run(morning, ['pass'], ['next']);
      assert.deepEqual([noon.live?.id, noon.live?.ready], [paper.truth, pick === right]);
      const next = run(noon, ['pass'], ['next'], ['pass'], ['next'], ['sleep', 0]);
      assert.equal(next.live, null);
      assert.notEqual(next.paper.ids.includes(paper.truth), true, 'dünün haberi bugün yine çıkmıyor');
    }
  }
});

test('yıldızlar: rakibin altında 1, üstünde 2, iki katının üstünde 3', () => {
  const end = idleDay(idleDay(idleDay(idleDay(idleDay(idleDay(newGame(setup(8))))))));
  const { rival } = result(end);
  assert.equal(result({ ...end, cash: rival * 0.99 }).stars, 1);
  assert.equal(result({ ...end, cash: rival * 1.01 }).stars, 2);
  assert.equal(result({ ...end, cash: rival * 1.99 }).stars, 2);
  assert.equal(result({ ...end, cash: rival * 2.01 }).stars, 3);
});

test('butik kartı renkle geliyor; üstüne konunca bina yeni kartın rengini alıyor', () => {
  let found = 0;
  for (let seed = 0; seed < 200; seed++) randomGame(setup(seed), 4, (game) => {
    for (const card of game.hand) assert.equal(card.color !== undefined, card.k === 'boutique');
    for (const tile of game.tiles) if (own(tile)?.k === 'boutique') assert.ok([0, 1, 2].includes(own(tile)!.color!));
  });
  for (let seed = 0; seed < 300 && found < 5; seed++) {
    const game = midday(seed, { 12: { k: 'boutique', l: 1, color: 0 } }, { cash: 1e6 });
    if (game.city.land[12] === 'water') continue;
    const card = game.hand.findIndex((c) => c.k === 'boutique' && c.color !== 0);
    if (card < 0) continue;
    found += 1;
    assert.deepEqual(own(run(game, ['place', card, 12]).tiles[12]), { k: 'boutique', l: 2, color: game.hand[card]!.color });
  }
  assert.equal(found, 5);
});

// ------------------------------------------------ insanı ısıracak durumlar

test('tahta dolu ve her şey 3. seviyeyken el boş da olsa şehir sona varıyor', () => {
  let game = newGame(setup(21));
  game = { ...game, tiles: game.tiles.map((_, i) => (game.city.land[i] === 'water' ? null : { k: 'park', l: 3 })), rival: { ...game.rival, next: [] } };
  while (game.phase !== 'end') game = idleDay(game);
  assert.equal(game.day, 6);
  assert.ok(game.tiles.every((tile) => !tile || !('rival' in tile)), 'yer yokken rakip kuramaz');
});

test('stok: boşken satılmaz, iki kez satılmaz, bekledikçe değerlenir', () => {
  const spot = freeTiles(newGame(setup(4)))[0]!;
  let game = midday(4, { [spot]: { k: 'shoe', l: 1, stock: 0, since: 1 } });
  assert.equal(refused(game, ['sell', spot]), 'empty');
  assert.equal(refused(game, ['sell', freeTiles(game)[0]!]), 'empty');
  game = run(game, ['pass'], ['next']);
  const stock = own(game.tiles[spot])!.stock!;
  assert.ok(stock > 0);
  const calm: Game = { ...game, live: null };
  assert.equal(stockWorth(calm, spot), stock);
  assert.equal(stockWorth({ ...calm, day: 2 }, spot), stock * 1.25);
  assert.equal(stockWorth({ ...calm, day: 4 }, spot), stock * 1.75);
  assert.equal(stockWorth({ ...calm, day: 6 }, spot), stock * 1.75, 'en çok üç gün');
  assert.equal(stockWorth({ ...calm, live: { id: 'school', ready: true, tile: -1 } }, spot), stock * NEWS.school.times![1]);
  const sold = run(calm, ['sell', spot]);
  assert.equal(sold.cash, calm.cash + stock);
  assert.equal(refused(sold, ['sell', spot]), 'empty');
  assert.equal(own(run({ ...calm, day: 3 }, ['sell', spot]).tiles[spot])!.since, 3);
});

test('stok: taşınan binada kalıyor, şehrin sonunda kasaya giriyor', () => {
  const base = newGame(setup(4));
  const [a, b] = freeTiles(base).filter((i) => !base.rival.next.includes(i)) as [number, number];
  let game = midday(4, { [a]: { k: 'shoe', l: 2, stock: 500, since: 1 } as OwnTile });
  game = run(game, ['move', a, b]);
  assert.deepEqual(own(game.tiles[b]), { k: 'shoe', l: 2, stock: 500, since: 1 });
  assert.equal(game.tiles[a], null);
  assert.equal(refused(game, ['move', b, a]), 'limit', 'günde bir taşıma');
  while (game.day < 6) game = idleDay(game);
  const before = run(game, ['ready', 0], ['pass'], ['next'], ['pass'], ['next'], ['pass'], ['next']);
  const end = run(before, ['sleep', 0]);
  assert.equal(end.phase, 'end');
  assert.equal(own(end.tiles[b])!.stock, 0);
  assert.ok(end.cash >= before.cash + stockWorth({ ...before, live: null }, b), 'satılmamış stok kayboldu');
});

test('kasa yetmeyince hamle olmuyor, durum aynı kalıyor', () => {
  const spot = freeTiles(newGame(setup(4)))[0]!;
  const poor = midday(4, { 24: { rival: true, copy: null, rate: 80 } }, { cash: 0, fresh: 1 });
  assert.equal(refused(poor, ['place', 0, spot]), 'cash');
  assert.equal(refused(poor, ['fresh']), 'cash');
  assert.equal(refused(poor, ['buyout', 24]), 'cash');
  assert.equal(refused(run(poor, ['pass']), ['extra']), 'cash');
});

test('500 rastgele oyunda kasa hiç eksiye inmiyor, sayılar sonlu', () => {
  for (let seed = 0; seed < 500; seed++) randomGame(setup(seed, { no: 1 + (seed % 8), rules: 2, masters: ['estate', 'accountant', 'journalist'], pool: mixed(seed) }), 5, (game) => {
    assert.ok(game.cash >= 0 && Number.isFinite(game.cash) && Number.isFinite(game.rival.cash), `kasa ${game.cash}, tohum ${seed}`);
  });
});

test('olmayacak yere kurulmuyor, taşınmıyor; boş arsa satın alınmıyor', () => {
  const base = newGame(setup(4));
  const [a, b, c] = freeTiles(base) as [number, number, number];
  const water = base.city.land.indexOf('water');
  const game = midday(4, { [a]: { k: 'park', l: 1 }, [b]: { rival: true, copy: null, rate: 80 }, [c]: { k: 'park', l: 3 } }, { cash: 1e9 });
  assert.equal(refused(game, ['place', 0, water]), 'tile');
  assert.equal(refused(game, ['place', 0, b]), 'tile');
  assert.equal(refused(game, ['place', 9, freeTiles(game)[0]!]), 'card');
  assert.equal(refused({ ...game, hand: [{ k: 'park' }] }, ['place', 0, c]), 'tile', 'üçüncü seviyenin üstü yok');
  for (const [from, to] of [[a, water], [a, b], [a, c], [b, freeTiles(game)[0]!], [freeTiles(game)[0]!, freeTiles(game)[1]!], [a, a]] as const) assert.equal(refused(game, ['move', from, to]), 'tile');
  assert.equal(refused(game, ['buyout', a]), 'tile');
  const bought = run(game, ['buyout', b]);
  assert.equal(bought.tiles[b], null);
  assert.equal(bought.cash, game.cash - buyoutCost(game, b));
});

/** Rakibin o gece kurduğu tek bina. */
const built = (game: Game): { i: number; rate: number } | null => game.tiles.flatMap((tile, i) => (tile && 'rival' in tile ? [{ i, rate: tile.rate }] : []))[0] ?? null;
const evening = (game: Game): Game => run(game, ['pass'], ['next'], ['pass'], ['next'], ['pass'], ['next']);

test('bayraklı arsa dolunca rakip başka yere, onda biri küçük kuruyor', () => {
  let tried = 0;
  for (let seed = 0; seed < 60; seed++) {
    const base = newGame(setup(seed));
    const flag = base.rival.next[0]!;
    const a = freeTiles(base).find((i) => i !== flag)!;
    let game = run(midday(seed, { [a]: { k: 'park', l: 1 } }), ['move', a, flag]);
    game = evening(game);
    const after = run(game, ['sleep', 0]);
    assert.equal(own(after.tiles[flag])?.k, 'park');
    const site = built(after);
    assert.equal(site === null, game.live?.id === 'crunch');
    if (!site) continue;
    const plaza = game.city.land[site.i] === 'plaza' ? RIVAL.plaza : 1;
    assert.ok(Math.abs(site.rate - RIVAL.base * RIVAL.power[game.city.rival] * plaza * 0.9) < 1e-9);
    tried += 1;
  }
  assert.ok(tried > 20);
});

test('eleştirmenin seçtiği dükkân taşınınca övgü dükkânla gidiyor, boşalan arsada kalmıyor', () => {
  const start = newGame(setup(4));
  const [from, to, other] = freeTiles(start) as [number, number, number];
  const game: Game = { ...midday(4, { [from]: { k: 'bakery', l: 1 }, [other]: { k: 'mill', l: 1 } }), live: { id: 'critic', ready: true, tile: from } };
  const moved = run(game, ['move', from, to]);
  assert.deepEqual(moved.live, { id: 'critic', ready: true, tile: to });
  assert.equal(game.live!.tile, from, 'eski oyun değişmiyor');
  assert.deepEqual(run(game, ['move', other, to]).live, game.live, 'başka binayı taşımak hedefi değiştirmiyor');
});

test('bekçi: rakip bayraklı arsaya giremiyor ama yine kuruyor; bekçisiz bayrağın olduğu yere', () => {
  let guarded = 0;
  for (let seed = 0; seed < 120; seed++) {
    const game = evening(midday(seed, {}));
    const guard = game.plans.indexOf('guard');
    if (guard < 0 || game.live?.id === 'crunch') continue;
    const flag = game.rival.next[0]!;
    const kept = built(run(game, ['sleep', guard]))!;
    const open = built(run(game, ['sleep', (guard + 1) % 3]))!;
    assert.equal(open.i, flag);
    assert.notEqual(kept.i, flag);
    assert.ok(kept.rate < open.rate);
    guarded += 1;
  }
  assert.ok(guarded > 30);
});

test('son gece yalnız o gece işe yarayan planlar sunuluyor', () => {
  for (let seed = 0; seed < 30; seed++) {
    let game = newGame(setup(seed));
    while (game.day < 6) {
      assert.equal(new Set(game.plans).size, 3);
      game = idleDay(game);
    }
    assert.deepEqual([...game.plans].sort(), ['guard', 'shift']);
  }
});

test('mimar: hazır binalar geliyor, ilk günün fiyatı yine 1 ve ilk dükkân alınabiliyor', () => {
  for (let seed = 0; seed < 200; seed++) {
    const game = run(newGame(setup(seed, { masters: ['architect'] })), ['ready', 0]);
    assert.equal(game.tiles.filter((tile) => own(tile)).length, 3);
    assert.equal(game.landPrice, 1);
    assert.ok(cardPrice(game, game.hand.find((card) => BUILDINGS[card.k].role === 'shop')!.k, 0) <= game.cash);
  }
});

test('kart ve satın alma fiyatını değiştirenler: dikey şehir, muhasebeci, teşvik, toptan, iflas', () => {
  const game = midday(4, { 24: { rival: true, copy: null, rate: 80 } });
  const plain: Game = { ...game, city: { ...game.city, rules: [] }, live: null, boost: null };
  const full = BUILDINGS.mill.price;
  assert.deepEqual([0, 1, 2].map((level) => cardPrice(plain, 'mill', level)), [full, full * 2, full * 3.5]);
  const vertical: Game = { ...plain, city: { ...plain.city, rules: ['vertical'] } };
  assert.deepEqual([cardPrice(vertical, 'mill', 0), cardPrice(vertical, 'mill', 1)], [full, Math.round(full * 2 * 0.65)]);
  assert.equal(cardPrice({ ...plain, masters: ['accountant'] }, 'mill', 0), Math.round(full * 0.85));
  assert.equal(cardPrice({ ...plain, live: { id: 'subsidy', ready: false, tile: -1 } }, 'mill', 0), full * 0.5);
  assert.equal(cardPrice({ ...plain, live: { id: 'subsidy', ready: true, tile: -1 } }, 'mill', 0), full * 0.25);
  assert.equal(cardPrice({ ...plain, boost: 'wholesale' }, 'mill', 0), full * 0.7);
  const quote = buyoutCost(plain, 24);
  assert.equal(buyoutCost({ ...plain, live: { id: 'crunch', ready: false, tile: -1 } }, 24), quote);
  assert.ok(Math.abs(buyoutCost({ ...plain, live: { id: 'crunch', ready: true, tile: -1 } }, 24) - quote / 2) <= 1);
});

test('gece hayatı: gecenin geliri iki tarafa da ×1,4', () => {
  const base = evening(midday(4, { [freeTiles(newGame(setup(4)))[0]!]: { k: 'mill', l: 3 } }));
  const calm: Game = { ...base, live: null, city: { ...base.city, rules: [] }, tiles: base.tiles.map((tile, i) => (i === 24 ? { rival: true, copy: null, rate: 80 } : tile)), plans: ['flyers'] };
  const party: Game = { ...calm, city: { ...calm.city, rules: ['nightlife'] } };
  const gain = (game: Game): number[] => [run(game, ['sleep', 0]).cash - game.cash, run(game, ['sleep', 0]).rival.cash - game.rival.cash];
  gain(party).forEach((x, i) => assert.ok(Math.abs(x - gain(calm)[i]! * 1.4) < 1e-6));
});

test('gece planları: vardiya geliri artırır, keşif beş kart verir, toptan ucuzlatır', () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 80 && seen.size < 5; seed++) {
    let game = midday(seed, {});
    const spot = freeTiles(game).find((i) => !game.rival.next.includes(i))!;
    game = { ...game, tiles: game.tiles.map((tile, i) => (i === spot ? { k: 'mill', l: 2 } : tile)) };
    game = run(game, ['pass'], ['next'], ['pass'], ['next'], ['pass'], ['next']);
    if (game.live?.id === 'crunch' || game.city.rules.includes('nightlife')) continue;
    game.plans.forEach((plan, i) => {
      seen.add(plan);
      const next = run(game, ['sleep', i]);
      const earned = next.cash - game.cash;
      const plain = cityIncome(game).cash * 12;
      assert.ok(Math.abs(earned - plain * (plan === 'shift' ? 1.5 : 1)) < 1e-6, plan);
      assert.equal(run(next, ['ready', 0]).hand.length, plan === 'scout' ? 5 : 3);
      const usual = run(game, ['sleep', (i + 1) % 3]);
      if (plan === 'wholesale') assert.ok(cardPrice(next, 'mill', 0) < cardPrice(usual, 'mill', 0));
    });
  }
  assert.equal(seen.size, 5);
});

test('rakibin geliri şehirlerin sırasıyla sertleşiyor', () => {
  const tile: Tile = { rival: true, copy: null, rate: 80 };
  const at = (no: number): number => rivalRate({ ...newGame(setup(4, { no })), day: 6, tiles: [tile] });
  assert.ok(at(2) > at(1) && at(4) > at(2));
});

test('satın almanın bedeli binanın rakibe daha getireceğinin bir buçuk katı: her günde ve anda', () => {
  for (const seed of [4, 11, 23, 37]) {
    const spot = freeTiles(newGame(setup(seed)))[0]!;
    const at = (rate: number): Game => midday(seed, { [spot]: { rival: true, copy: null, rate } });
    let [small, big] = [at(80), at(180)];
    const quotes: [number, number][] = [];
    // Bundan sonra getireceği: sondaki değer eksi bugüne kadar kazandırdığı.
    const finish = (game: Game): number => result(idleTo(game)).rival - game.rival.cash;
    while (small.phase !== 'end') {
      if (small.live?.id !== 'crunch') quotes.push([buyoutCost(big, spot) - buyoutCost(small, spot), finish(big) - finish(small)]);
      [small, big] = [step(small), step(big)];
    }
    assert.ok(quotes.length > 20);
    for (const [cost, worth] of quotes.filter(([, worth]) => worth > 0)) assert.ok(Math.abs(cost / 1.5 - worth) <= worth * 1e-6 + 2, `tohum ${seed}: ${cost} ↔ ${worth}`);
  }
});

test('arsa fiyatı: 1. gün 1, sabahki gelirle artıyor, gün içinde sabit, hiç ucuzlamıyor', () => {
  let rises = 0;
  for (let seed = 0; seed < 60; seed++) {
    let last = { day: 1, price: 1 };
    randomGame(setup(seed, { pool: mixed(seed) }), 6, (game) => {
      if (game.day === last.day) assert.equal(game.landPrice, last.price);
      else if (game.landPrice > last.price) rises += 1;
      assert.ok(game.landPrice >= last.price);
      last = { day: game.day, price: game.landPrice };
    });
  }
  assert.ok(rises > 100);
  const night = (l: 1 | 3): Game => run({ ...midday(4, {}), phase: 'night', tiles: newGame(setup(4)).tiles.map((_, i) => (newGame(setup(4)).city.land[i] === null ? { k: 'mill', l } : null)) }, ['sleep', 0]);
  assert.ok(night(3).landPrice > night(1).landPrice && night(1).landPrice > 1);
  assert.equal(cardPrice(newGame(setup(4)), 'mill', 0), BUILDINGS.mill.price);
});

test('önizleme bugünü de söylüyor: kart konunca gelir tam o kadar değişiyor', () => {
  let differs = 0;
  for (let seed = 0; seed < 120; seed++) randomGame(setup(seed), 2, (game) => {
    if (game.phase !== 'card') return;
    game.hand.forEach((_, card) => game.tiles.forEach((_, i) => {
      const seen = preview(game, card, i);
      if (!seen || seen.cost > game.cash) return;
      const out = apply(game, ['place', card, i]);
      assert.ok(out.ok);
      const gain = cityIncome(out.game).total - cityIncome(game).total;
      assert.ok(Math.abs(seen.today.delta - gain) < 1e-6, `${seen.today.delta} / ${gain}`);
      if (Math.abs(seen.today.delta - seen.delta) > 1) differs += 1;
      for (const reason of seen.today.reasons) assert.ok(['color', 'news', 'flyers', 'strike', 'marginBought', 'marginPartial', 'marginFull', 'flour'].includes(reason.code), reason.code);
    }));
  });
  assert.ok(differs > 500, String(differs));
});

test('ilk şehirde rakip çıkmadan "Rakibin kasası sıkıştı" haberi yok; kasabada var', () => {
  let g = newGame(FIRST_CITY);
  while (g.phase !== 'paper') g = run(g, g.phase === 'card' ? ['pass'] : g.phase === 'done' ? ['next'] : ['sleep', 0]);
  assert.equal(g.day, 2);
  assert.equal(new Set(g.paper.ids).size, 3);
  assert.ok(!g.paper.ids.includes('crunch'), g.paper.ids.join());
  assert.ok(g.paper.ids.includes(g.paper.truth));
  assert.ok(Array.from({ length: 40 }, (_, seed) => newGame(setup(seed))).some((town) => town.paper.ids.includes('crunch')));
});
