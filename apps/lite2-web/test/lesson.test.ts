/** İlk şehrin dersleri (docs/LITE-2-TASARIMI.md §4.7). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY_IDS, FIRST_CITY, SPECIAL_IDS, apply, neighbours, newGame, type Game, type Move } from '@capital/lite2-model';
import { lesson } from '../src/lesson';
import { tr } from '../src/text/tr';

const run = (g: Game, ...moves: Move[]): Game => moves.reduce((game, move) => {
  const out = apply(game, move);
  assert.ok(out.ok, JSON.stringify(move));
  return out.game;
}, g);
const next = (g: Game): Move => (g.phase === 'paper' ? ['ready', 0] : g.phase === 'card' ? ['pass'] : g.phase === 'done' ? ['next'] : ['sleep', 0]);
const until = (g: Game, stop: (g: Game) => boolean): Game => {
  while (!stop(g)) g = run(g, next(g));
  return g;
};
const start = newGame(FIRST_CITY);

test('birinci gün: önce kart ve arsa, sonra zaman, sonra komşu', () => {
  assert.deepEqual(lesson(start), { id: 'pickCard', text: tr.lesson.pickCard, tiles: [] });
  const built = run(start, ['place', 0, 7]);
  assert.equal(lesson(built)!.id, 'noon');
  const noon: Game = { ...run(built, ['next']), hand: [{ k: 'mill' }, { k: 'bakery' }, { k: 'wheat' }] };
  const beside = lesson(noon)!;
  assert.equal(beside.id, 'neighbour');
  assert.deepEqual(beside.tiles, neighbours(7, 5), 'Fırın’ın boş komşuları gösteriliyor');
  const without = lesson({ ...noon, hand: [{ k: 'bakery' }, { k: 'cafe' }, { k: 'wheat' }] })!;
  assert.deepEqual([without.id, without.tiles], ['chain', []], 'elde değirmen yoksa ondan söz edilmiyor');
});

test('değirmen zaten yanındaysa ya da Fırın yoksa komşu dersi gösterilmiyor', () => {
  const g = run(start, ['place', 1, 8], ['next']);
  assert.notEqual(lesson({ ...g, hand: [{ k: 'mill' }] })!.id, 'neighbour');
});

test('her gün kendi yeniliği: gazete, bayrak, son gün; dersler günde kalıyor', () => {
  const two = until(start, (g) => g.day === 2);
  assert.equal(lesson(two)!.id, 'paper');
  const three = until(start, (g) => g.day === 3 && g.phase === 'card');
  assert.deepEqual(lesson(three), { id: 'flag', text: tr.lesson.flag, tiles: [three.rival.next!] });
  assert.equal(lesson({ ...three, part: 1 }), null, 'bir kez söyleniyor');
  assert.equal(lesson(until(start, (g) => g.day === 4 && g.phase === 'card'))!.id, 'plan');
  assert.equal(lesson(until(start, (g) => g.phase === 'end')), null);
});

test('kasabada ders yok', () => {
  const town = newGame({ ...FIRST_CITY, kind: 'town', pool: { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] } });
  assert.equal(lesson(town), null);
  assert.equal(lesson(run(town, ['ready', 0])), null);
});

test('ders metinleri en çok iki kısa cümle', () => {
  for (const [id, text] of Object.entries(tr.lesson)) {
    assert.ok(text.length <= 110, `${id}: ${text.length}`);
    assert.ok((text.match(/[.!?](\s|$)/g) ?? []).length <= 2, id);
  }
});
