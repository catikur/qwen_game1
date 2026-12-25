/** Seçim: karta, arsaya ve binaya dokununca ne oluyor; arsaların işaretleri. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CITY, apply, newGame, own, preview, type Game, type Move, type Tile } from '@capital/lite2-model';
import { NOTHING, askSpec, ghostOf, marks, solid, tapCard, tapTile, type Mark } from '../src/pick';

const run = (g: Game, ...moves: Move[]): Game => moves.reduce((game, move) => {
  const out = apply(game, move);
  assert.ok(out.ok, JSON.stringify(move));
  return out.game;
}, g);
const start = newGame(FIRST_CITY); // el: Fırın, Değirmen, Evler · 7 meydan · 14, 19, 24 kıyı
const of = (list: [number, Mark][], mark: Mark): number[] => list.filter(([, m]) => m === mark).map(([i]) => i);

test('karta dokunmak seçiyor, aynı karta yeniden dokunmak bırakıyor', () => {
  const one = tapCard(start, NOTHING, 1);
  assert.deepEqual(one, { ...NOTHING, card: 1 });
  assert.deepEqual(tapCard(start, one, 1), NOTHING);
  assert.deepEqual(tapCard(start, { ...one, tile: 7 }, 0), { ...NOTHING, card: 0 }, 'başka kart arsayı bırakıyor');
  assert.deepEqual(tapCard(start, NOTHING, 9), NOTHING, 'olmayan kart');
});

test('kart seçiliyken arsa önce önizleniyor, aynı arsaya ikinci dokunuş kuruyor', () => {
  const card = tapCard(start, NOTHING, 0);
  const first = tapTile(start, card, 7);
  assert.deepEqual(first, { pick: { ...NOTHING, card: 0, tile: 7 } });
  assert.deepEqual(tapTile(start, first.pick, 7), { pick: NOTHING, move: ['place', 0, 7] });
  assert.deepEqual(tapTile(start, first.pick, 8).pick.tile, 8, 'başka arsa yalnız önizlemeyi taşıyor');
});

test('kıyıya kurulmuyor; parası yetmeyen kart önizleniyor ama kurulmuyor', () => {
  const card = tapCard(start, NOTHING, 0);
  assert.deepEqual(tapTile(start, card, 14), { pick: { ...NOTHING, info: 14 } }, 'kıyı kendini anlatıyor');
  const poor: Game = { ...start, cash: 10 };
  const seen = tapTile(poor, card, 7);
  assert.equal(seen.pick.tile, 7);
  assert.deepEqual(tapTile(poor, seen.pick, 7), { pick: seen.pick, refused: 'cash' });
});

test('kart seçili değilken arsa, bina ve rakip kendini anlatıyor; boşa dokunmak kapatıyor', () => {
  const g = run(start, ['place', 0, 7]);
  assert.deepEqual(tapTile(g, NOTHING, 7).pick, { ...NOTHING, info: 7 });
  assert.deepEqual(tapTile(g, { ...NOTHING, info: 7 }, 7).pick, NOTHING);
  assert.deepEqual(tapTile(g, { ...NOTHING, info: 7 }, null).pick, NOTHING);
  assert.deepEqual(tapTile(start, tapCard(start, NOTHING, 0), null).pick, { ...NOTHING, card: 0 }, 'kart seçili kalıyor');
});

test('kart seçiliyken başka binaya dokunmak onu anlatıyor; büyütülebilen binada önizleme', () => {
  let g = run(start, ['place', 0, 7], ['next']);
  g = { ...g, hand: [{ k: 'mill' }, { k: 'bakery' }] };
  assert.deepEqual(tapTile(g, { ...NOTHING, card: 0 }, 7).pick, { ...NOTHING, info: 7 });
  assert.deepEqual(tapTile(g, { ...NOTHING, card: 1 }, 7).pick, { ...NOTHING, card: 1, tile: 7 });
});

test('taşıma: ilk dokunuş farkı gösteriyor, ikincisi taşıyor; dolu arsa ve kıyı olmuyor, vazgeçilebiliyor', () => {
  const g = run(start, ['place', 0, 7]);
  const moving = { ...NOTHING, moving: 7 };
  const seen = { ...moving, tile: 3 };
  assert.deepEqual(tapTile(g, moving, 3), { pick: seen });
  assert.deepEqual(tapTile(g, seen, 3), { pick: NOTHING, move: ['move', 7, 3] });
  assert.deepEqual(tapTile(g, seen, 8), { pick: { ...moving, tile: 8 } }, 'başka arsa yalnız önizlemeyi taşıyor');
  assert.deepEqual(tapTile(g, seen, 14), { pick: seen, refused: 'tile' });
  assert.deepEqual(tapTile(g, seen, null), { pick: NOTHING });
  assert.deepEqual(tapTile(g, moving, 14), { pick: moving, refused: 'tile' });
  assert.deepEqual(tapTile(g, moving, 7), { pick: NOTHING });
  assert.deepEqual(of(marks(g, moving), 'open').length, 25 - 3 - 1);
});

test('uzmanlık açılan dükkânda soruluyor; seçilmemişse son gece bir kez daha', () => {
  const shop: Tile = { k: 'bakery', l: 3 };
  const town = newGame({ ...FIRST_CITY, kind: 'town', no: 2, fixedHands: false, edition: 2 });
  const at: Record<number, Tile> = { 6: shop, 12: { k: 'cafe', l: 3, spec: 'library' }, 13: { k: 'cafe', l: 2 } };
  const g: Game = { ...town, phase: 'card', tiles: town.tiles.map((_, i) => at[i] ?? null) };
  const last = { ...g, day: g.city.days };
  assert.equal(askSpec(g, 6, false), 6);
  assert.equal(askSpec(g, null, false), null);
  assert.equal(askSpec(g, 12, false), null, 'seçmiş');
  assert.equal(askSpec(last, null, false), null, 'son gün, gece değil');
  assert.equal(askSpec({ ...g, phase: 'night' }, 6, false), null, 'yarın da seçebilir');
  assert.equal(askSpec({ ...last, phase: 'night' }, null, false), 6);
  assert.equal(askSpec({ ...last, phase: 'night' }, null, true), null, 'geçti');
  assert.equal(askSpec({ ...last, phase: 'night', tiles: g.tiles.map((t, i) => (i === 6 ? { ...shop, spec: 'palace' as const } : t)) }, null, false), null);
});

test('işaretler: kurulabilen arsalar, büyütülebilen bina, seçilen ve etkilenen', () => {
  assert.deepEqual(marks(start, NOTHING), []);
  const g: Game = { ...run(start, ['place', 0, 7], ['next']), hand: [{ k: 'mill' }, { k: 'bakery' }] };
  const mill = marks(g, { ...NOTHING, card: 0 });
  assert.equal(of(mill, 'open').length, 25 - 3 - 1);
  assert.deepEqual(of(marks(g, { ...NOTHING, card: 1 }), 'grow'), [7]);
  const beside = marks(g, { ...NOTHING, card: 0, tile: 8 });
  assert.deepEqual([of(beside, 'chosen'), of(beside, 'helps')], [[8], [7]]);
  // Aynısından ikinci dükkân: eskisinin müşterisi bölünüyor.
  const second = marks(g, { ...NOTHING, card: 1, tile: 20 });
  assert.deepEqual([of(second, 'chosen'), of(second, 'hurts')], [[20], [7]]);
});

test('taşırken seçilen arsada binanın kendisi beliriyor, etkilenen komşular işaretli', () => {
  const g: Game = { ...run(start, ['place', 0, 7]), tiles: start.tiles.map((_, i) => (i === 7 ? { k: 'cafe', l: 3, spec: 'library' } : i === 8 ? { k: 'boutique', l: 1 } : i === 2 ? { k: 'house', l: 1 } : null)) };
  const seen = { ...NOTHING, moving: 7, tile: 13 };
  assert.deepEqual(ghostOf(g, seen), { card: g.tiles[7], tile: 13, level: 3 });
  const list = marks(g, seen);
  assert.deepEqual([of(list, 'chosen').sort((a, b) => a - b), of(list, 'helps')], [[7, 13], [8]]);
  // Butiğin komşusu olan mahalle fırını gidince butik yitiriyor.
  const local: Game = { ...g, tiles: g.tiles.map((tile, i) => (i === 7 ? { k: 'bakery', l: 3, spec: 'local' } : tile)) };
  assert.deepEqual(of(marks(local, { ...NOTHING, moving: 7, tile: 20 }), 'hurts'), [8]);
});

test('hiçbir boş arsa öbürlerinden farklı işaretlenmiyor: en iyisini oyuncu buluyor', () => {
  for (const card of [0, 1, 2]) {
    const list = marks(start, { ...NOTHING, card });
    assert.deepEqual(new Set(list.map(([, mark]) => mark)), new Set(['open']));
    assert.ok(list.every(([i]) => !own(start.tiles[i])));
  }
});

test('kart seçiliyken binanın gövdesi yalnız kart onu büyütebiliyorsa tutuluyor; taşırken hiç', () => {
  const g: Game = { ...run(start, ['place', 0, 7], ['next']), hand: [{ k: 'mill' }, { k: 'bakery' }] };
  assert.equal(solid(g, NOTHING, 7), true, 'kart yokken bina kendini anlatıyor');
  assert.equal(solid(g, { ...NOTHING, card: 1 }, 7), true, 'Fırın kartı Fırın’ın damına dokununca onu büyütüyor');
  assert.equal(solid(g, { ...NOTHING, card: 0 }, 7), false, 'Değirmen kartı arkadaki arsayı istiyor');
  assert.equal(solid(g, { ...NOTHING, moving: 7 }, 7), false);
});

test('Liman yalnız kıyıda işaretleniyor ve oraya taşınıyor; ikinci Belediye için boş arsa yok', () => {
  const g: Game = { ...start, hand: [{ k: 'harbor' }, { k: 'cityhall' }], tiles: start.tiles.map((_, i) => (i === 13 ? { k: 'harbor', l: 1 } : i === 0 ? { k: 'cityhall', l: 1 } : null)) };
  assert.deepEqual(of(marks(g, { ...NOTHING, card: 0 }), 'open').sort((a, b) => a - b), [9, 18, 23]);
  assert.deepEqual(of(marks(g, { ...NOTHING, moving: 13 }), 'open').sort((a, b) => a - b), [9, 18, 23]);
  assert.deepEqual(tapTile(g, { ...NOTHING, moving: 13 }, 7), { pick: { ...NOTHING, moving: 13 }, refused: 'shore' });
  assert.deepEqual(marks(g, { ...NOTHING, card: 1 }), [[0, 'grow']]);
});

test('yeri olmayan kart nedenini söylüyor: Liman yalnız kıyıya, tek olan bina ikinci kez kurulmuyor', () => {
  const g: Game = { ...start, hand: [{ k: 'harbor' }, { k: 'cityhall' }] };
  const harbor = tapCard(g, NOTHING, 0);
  assert.deepEqual(tapTile(g, harbor, 1), { pick: harbor, refused: 'shore' }, 'kart seçili kalıyor');
  assert.equal(tapTile(g, harbor, 13).pick.tile, 13, 'kıyının komşusu');
  const built: Game = { ...g, tiles: g.tiles.map((tile, i) => (i === 1 ? { k: 'cityhall', l: 1, on: 1 } : i === 13 ? { k: 'harbor', l: 1, on: 1 } : tile)) as Game['tiles'] };
  const hall = tapCard(built, NOTHING, 1);
  assert.deepEqual(tapTile(built, hall, 2), { pick: hall, refused: 'only' });
  assert.equal(tapTile(built, hall, 1).pick.tile, 1, 'kurulu olan büyüyor');
  const moving = { ...NOTHING, moving: 13 };
  assert.deepEqual(tapTile(built, moving, 2), { pick: moving, refused: 'shore' });
  assert.deepEqual(tapTile(built, moving, 1), { pick: moving, refused: 'tile' }, 'dolu arsa');
});

test('arsada beliren bina, kart konunca olacağı seviyede: hediye kart da', () => {
  const tiles = start.tiles.map((tile, i) => (i === 1 ? { k: 'mill', l: 1 } : i === 2 ? { k: 'mill', l: 2 } : tile)) as Game['tiles'];
  const g: Game = { ...start, cash: 1e6, tiles, hand: [{ k: 'mill', up: true }, { k: 'mill' }] };
  for (const card of [0, 1]) {
    for (const tile of [0, 1, 2]) {
      const seen = ghostOf(g, { ...NOTHING, card, tile })!;
      const built = own(run(g, ['place', card, tile]).tiles[tile])!;
      assert.deepEqual([seen.card.k, seen.tile, seen.level], ['mill', tile, built.l], `kart ${card}, arsa ${tile}`);
      assert.equal(seen.level, preview(g, card, tile)!.level);
    }
  }
  assert.equal(ghostOf(g, { ...NOTHING, card: 0 }), null, 'arsa seçilmeden yok');
  assert.equal(ghostOf(g, { ...NOTHING, info: 1 }), null);
});
