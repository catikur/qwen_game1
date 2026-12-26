/** İlk şehir (docs/LITE-2-TASARIMI.md §4.7): dört gün, iki aile, bir özel bina; her gün bir şey açılıyor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, CITY_PLAN, FIRST_CITY, apply, cityIncome, describeCity, newGame, own, replay, validSetup, type Game } from '../src/index';
import { idleDay, randomGame, run, setup } from './play';

const start = (): Game => newGame(FIRST_CITY);
/** Verilen günün sabahı, kart oynamadan. */
const morning = (day: number): Game => {
  let game = start();
  while (game.day < day) game = idleDay(game);
  return game;
};

test('dört gün, yedi çeşit kart, belediye kuralı yok; kasaba eskisi gibi', () => {
  const { city } = start();
  assert.deepEqual([city.kind, city.days, city.families, city.specials, city.deck.length, city.rules], ['first', 4, ['bread', 'coffee'], ['house'], 7, []]);
  const town = newGame(setup(3)).city;
  assert.deepEqual([town.kind, town.days, town.families.length, town.specials.length, town.rules.length], ['town', 6, 3, 3, 1]);
  assert.deepEqual(CITY_PLAN.town.opens, { paper: 1, rival: 1, plans: 1 });
});

test('ilk el bir hikâye: Fırın, onun Değirmen\'i ve Evler; rakip Kemal', () => {
  const game = start();
  assert.deepEqual(game.hand.map((card) => card.k), ['bakery', 'mill', 'house']);
  assert.equal(game.city.rival, 'kemal');
  assert.ok(game.city.land.includes('plaza') && game.city.land.includes('fertile') && game.city.land.includes('hill'));
});

test('gazete ikinci gün açılıyor: birinci gün kartla başlıyor, öğlen haber çıkmıyor', () => {
  let game = start();
  assert.equal(game.phase, 'card');
  assert.deepEqual(game.paper.ids, []);
  assert.deepEqual(apply(game, ['ready', 0]), { ok: false, reason: 'phase' });
  game = run(game, ['pass'], ['next']);
  assert.deepEqual([game.part, game.live], [1, null]);
  const second = morning(2);
  assert.equal(second.phase, 'paper');
  assert.equal(second.paper.ids.length, 3);
  assert.ok(run(second, ['ready', 0], ['pass'], ['next']).live);
});

test('rakip üçüncü günün sabahında bayrak dikiyor, o gece kuruyor', () => {
  const rivals = (game: Game): number => game.tiles.filter((tile) => tile && !own(tile)).length;
  assert.deepEqual([1, 2, 3].map((day) => [morning(day).rival.next.length > 0, rivals(morning(day))]), [[false, 0], [false, 0], [true, 0]]);
  const fourth = morning(4);
  assert.equal(rivals(fourth), 1);
  const built = fourth.tiles[morning(3).rival.next[0]!];
  assert.ok(built && 'rival' in built, 'bayraklı arsaya kurdu');
  // Meydanı istiyor (×1,5); yalnız iki gece kurduğu için binası kasabadakinin 2,2 katı.
  assert.equal(fourth.city.land[morning(3).rival.next[0]!], 'plaza');
  assert.ok(Math.abs(built.rate - 80 * 1.5 * 2.2) < 1e-9);
});

test('gece planı dördüncü gün açılıyor; ondan önce geceyi geçmek düz gece', () => {
  let game = run(start(), ['place', 0, 6]);
  while (game.phase !== 'night') game = run(game, game.phase === 'card' ? ['pass'] : ['next']);
  assert.deepEqual(game.plans, []);
  assert.deepEqual(apply(game, ['sleep', 1]), { ok: false, reason: 'card' });
  const next = run(game, ['sleep', 0]);
  assert.ok(Math.abs(next.cash - game.cash - cityIncome(game).cash * 12) < 1e-6);
  assert.equal(next.boost, null);
  const last = morning(4);
  assert.equal(last.plans.length, 2);
  assert.equal(idleDay(last).phase, 'end');
});

test('kurulum denetimi: ilk şehir iki aile ve bir özel, kasaba üçer, büyükşehir en az dört aile', () => {
  assert.ok(validSetup(FIRST_CITY));
  const town = setup(4);
  for (const bad of [
    { ...FIRST_CITY, pool: town.pool },
    { ...FIRST_CITY, pool: { ...FIRST_CITY.pool, specials: [] } },
    // Öğretmenin kartları sabit: başka aileyle kurulan ilk şehir oynanamıyor.
    { ...FIRST_CITY, pool: { ...FIRST_CITY.pool, families: ['bread', 'leather'] } },
    { ...FIRST_CITY, pool: { ...FIRST_CITY.pool, specials: ['harbor'] } },
    { ...FIRST_CITY, pool: { ...FIRST_CITY.pool, specs: ['bread'] } },
    { ...town, pool: FIRST_CITY.pool },
    { ...town, kind: 'metro', pool: { ...town.pool, families: town.pool.families.slice(0, 3) } },
    { ...town, kind: undefined },
  ]) assert.equal(validSetup(bad), false, JSON.stringify(bad));
});

test('rastgele oynanan ilk şehir hep bitiyor ve günlüğünden aynen kuruluyor', () => {
  for (let player = 0; player < 60; player++) {
    const { game, moves } = randomGame(FIRST_CITY, player, (g) => assert.ok(g.cash >= 0 && g.day <= 4));
    assert.deepEqual(replay(FIRST_CITY, moves), { ok: true, game });
    assert.ok(game.tiles.every((tile) => !own(tile) || ['bread', 'coffee', null].includes(BUILDINGS[own(tile)!.k].family)));
  }
});

test('ilk şehrin arazisi yalnız işe yarayan toprak', () => {
  const lands = new Set(describeCity(FIRST_CITY.seed, FIRST_CITY.pool, 1, 'first').land);
  assert.ok(!lands.has('grove'));
});
