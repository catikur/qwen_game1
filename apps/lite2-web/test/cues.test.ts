/** Gösteri sırası: hamleden önceki ve sonraki durumun farkı; kural yeniden hesaplanmıyor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY_IDS, FIRST_CITY, SPECIAL_IDS, WHOLESALE, newGame, apply, own, tileIncome, type Game, type Move, type Setup } from '@capital/lite2-model';
import { randomGame } from '../../../packages/lite2-model/test/play';
import { cues, links, type Cue, flagOf } from '../src/cues';

const TOWN: Setup = { kind: 'town', seed: 5, no: 3, pool: { families: [...FAMILY_IDS], specials: [...SPECIAL_IDS] }, masters: [], rules: 1, fixedHands: false };
const step = (g: Game, move: Move): { after: Game; list: Cue[] } => {
  const out = apply(g, move);
  assert.ok(out.ok, JSON.stringify(move));
  return { after: out.game, list: cues(g, move, out.game) };
};
const only = <K extends Cue['t']>(list: Cue[], t: K): Extract<Cue, { t: K }>[] => list.filter((cue): cue is Extract<Cue, { t: K }> => cue.t === t);
const kinds = (list: Cue[]): string => list.map((cue) => cue.t).join(' ');
const base = newGame(FIRST_CITY);
const with_ = (g: Game, over: Partial<Game>): Game => ({ ...g, ...over });

test('kazanç hep kasadaki farka eşit ve binalara bölünüyor (60 rastgele oyun)', () => {
  let earned = 0;
  for (let n = 0; n < 60; n++) {
    const setup: Setup = n % 3 === 0 ? FIRST_CITY : { ...TOWN, seed: n, rules: n % 2 ? 2 : 1 };
    let g = newGame(setup);
    for (const move of randomGame(setup, n).moves) {
      const { after, list } = step(g, move);
      const [earn, ...more] = only(list, 'earn');
      assert.equal(more.length, 0);
      assert.equal(!!earn, move[0] === 'next' || move[0] === 'sleep');
      if (earn) {
        earned += 1;
        assert.ok(Math.abs(earn.total - (after.cash - g.cash)) < 1e-6);
        assert.ok(Math.abs(earn.tiles.reduce((sum, [, x]) => sum + x, 0) - earn.total) < 1e-6 || earn.tiles.length === 0);
        assert.ok(earn.tiles.every(([i, x]) => x > 0 && own(g.tiles[i])));
      }
      // Tahtadaki her değişiklik gösteriliyor, değişmeyen gösterilmiyor.
      const changed = g.tiles.flatMap((tile, i) => (JSON.stringify(tile ? { ...tile, stock: 0, since: 0 } : null) === JSON.stringify(after.tiles[i] ? { ...after.tiles[i], stock: 0, since: 0 } : null) ? [] : [i]));
      const shown = [...only(list, 'tile').map((c) => c.i), ...only(list, 'moved').flatMap((c) => [c.from, c.to]), ...only(list, 'rival').flatMap((c) => (c.i === null ? [] : [c.i]))];
      assert.deepEqual(shown.sort((a, b) => a - b), changed, `${JSON.stringify(move)}`);
      g = after;
    }
    assert.equal(g.phase, 'end');
  }
  assert.ok(earned > 1000);
});

test('zincir: işleme bağlanınca, tarlası da bağlanınca; aynı zincir ikinci kez parlamıyor', () => {
  const g = with_(base, { cash: 1e5 });
  const shop = step(g, ['place', 0, 7]);
  assert.equal(kinds(shop.list), 'tile');
  const ready = with_(shop.after, { phase: 'card', hand: [{ k: 'mill' }, { k: 'wheat' }, { k: 'mill' }] });
  const mill = step(ready, ['place', 0, 8]);
  assert.deepEqual(only(mill.list, 'linked'), [{ t: 'linked', shop: 7, supply: [8], full: false }]);
  const field = step(with_(mill.after, { phase: 'card', hand: [{ k: 'wheat' }] }), ['place', 0, 3]);
  assert.deepEqual(only(field.list, 'linked'), [{ t: 'linked', shop: 7, supply: [8, 3], full: true }]);
  const taller = step(with_(field.after, { phase: 'card', hand: [{ k: 'mill' }] }), ['place', 0, 8]);
  assert.deepEqual([kinds(taller.list), taller.list[0]], ['tile', { t: 'tile', i: 8, how: 'grow' }]);
  assert.deepEqual(links(field.after), [{ from: 8, to: 7, family: 'bread' }, { from: 3, to: 8, family: 'bread' }]);
  assert.deepEqual(links(shop.after), []);
});

test('depodan geçen mal iki yol gidiyor: her aracın yolu iki komşu arsa arasında', () => {
  const at = (list: Record<number, string>): Game => with_(base, { tiles: base.tiles.map((_, i) => (list[i] ? { k: list[i], l: 1, on: 1 } : null)) as Game['tiles'] });
  // 6 fırın, 7 depo, 12 değirmen (fırına çapraz), 11 tarla (değirmene komşu)
  assert.deepEqual(links(at({ 6: 'bakery', 7: 'depot', 12: 'mill', 11: 'wheat' })), [
    { from: 12, to: 7, family: 'bread' }, { from: 7, to: 6, family: 'bread' }, { from: 11, to: 12, family: 'bread' },
  ]);
  // Depo tarlayı da taşıyor: 8 tarla, 7 depo, 2 değirmen, 1 fırın
  assert.deepEqual(links(at({ 1: 'bakery', 2: 'mill', 7: 'depot', 8: 'wheat' })), [
    { from: 2, to: 1, family: 'bread' }, { from: 8, to: 7, family: 'bread' }, { from: 7, to: 2, family: 'bread' },
  ]);
});

test('zamanın sırası: önce kazanç, sonra ışık, sonra haber; gece rakip, sonra sabah', () => {
  const day2 = (() => {
    let g = base;
    while (g.day < 2) g = step(g, g.phase === 'card' ? ['pass'] : g.phase === 'done' ? ['next'] : ['sleep', 0]).after;
    return step(g, ['ready', 0]).after;
  })();
  const noon = step(step(day2, ['pass']).after, ['next']);
  assert.equal(kinds(noon.list), 'earn light news');
  assert.deepEqual(only(noon.list, 'light'), [{ t: 'light', to: 'noon' }]);
  assert.deepEqual(only(noon.list, 'news'), [{ t: 'news', id: day2.paper.truth, ready: day2.paper.ready === day2.paper.truth }]);
  const evening = with_(noon.after, { part: 2, phase: 'done' });
  assert.equal(kinds(step(evening, ['next']).list), 'earn light');
  const day3 = with_(step(evening, ['next']).after, { day: 3, rival: { cash: 0, next: 7 } });
  const night = step(day3, ['sleep', 0]);
  assert.equal(kinds(night.list), 'earn rival light');
  assert.deepEqual(only(night.list, 'rival'), [{ t: 'rival', i: 7, why: 'flag' }]);
  assert.deepEqual(only(night.list, 'light'), [{ t: 'light', to: 'morning' }]);
});

test('rakip: bekçi varsa başka yere, sıkıştıysa hiç; ilk günlerde sözü edilmiyor; son gece satış en sonda', () => {
  let g = newGame(TOWN);
  while (g.phase !== 'night') g = step(g, g.phase === 'paper' ? ['ready', 0] : g.phase === 'card' ? ['pass'] : ['next']).after;
  const flag = g.rival.next!;
  const guard = step(with_(g, { plans: ['guard'], live: null }), ['sleep', 0]);
  const [moved] = only(guard.list, 'rival');
  assert.equal(moved!.why, 'elsewhere');
  assert.notEqual(moved!.i, flag);
  assert.deepEqual(only(step(with_(g, { live: { id: 'crunch', ready: false, tile: -1 } }), ['sleep', 0]).list, 'rival'), [{ t: 'rival', i: null, why: 'none' }]);
  const last = step(with_(g, { day: 6, plans: ['shift'], live: null }), ['sleep', 0]);
  assert.equal(kinds(last.list), 'earn rival sold');
  const quiet = with_(base, { phase: 'night', hand: [] });
  assert.equal(kinds(step(quiet, ['sleep', 0]).list), 'earn light');
});

test('bayraklı arsaya kurunca ya da taşıyınca kapma anı; satın alınca bina gidiyor', () => {
  const g = with_(base, { cash: 1e6, rival: { cash: 0, next: 7 } });
  assert.equal(kinds(step(g, ['place', 0, 7]).list), 'tile claimed');
  const built = step(g, ['place', 0, 6]).after;
  assert.equal(kinds(step(built, ['move', 6, 7]).list), 'moved claimed');
  const rival = with_(built, { tiles: built.tiles.map((tile, i) => (i === 12 ? { rival: true, copy: null, rate: 80 } : tile)) });
  assert.deepEqual(step(rival, ['buyout', 12]).list, [{ t: 'tile', i: 12, how: 'gone' }]);
});

test('kart değiştirmek, geçmek, gazete: sahnede bir şey yok', () => {
  assert.deepEqual(step(base, ['pass']).list, []);
  assert.deepEqual(step(base, ['fresh']).list, []);
  const paper = newGame(TOWN);
  assert.deepEqual(step(paper, ['ready', 1]).list, []);
});

test('kapılan arsada bayrak yok: gösteri bitince de geri gelmiyor', () => {
  const g = with_(base, { cash: 1e6, rival: { cash: 0, next: 7 } });
  assert.equal(flagOf(g), 7);
  const { after } = step(g, ['place', 0, 7]);
  assert.equal(after.rival.next, 7, 'model rakibin niyetini geceye kadar saklıyor');
  assert.equal(flagOf(after), null);
  assert.equal(flagOf(with_(g, { phase: 'end' })), null);
});

test('oto bayi: gün içinde parası uçmuyor, akşam bitince toplu geliyor; son gece kalan da', () => {
  const dealer = { k: 'dealer', l: 1 } as const;
  const at = (over: Partial<Game>): Game => with_(base, { phase: 'done', tiles: base.tiles.map((tile, i) => (i === 6 ? dealer : i === 7 ? { k: 'bakery', l: 1 } : tile)), ...over });
  const paid = (g: Game, move: Move): number[] => only(step(g, move).list, 'earn')[0]!.tiles.map(([i]) => i).sort((a, b) => a - b);
  assert.deepEqual(paid(at({ part: 1 }), ['next']), [7]);
  const evening = step(at({ part: 2 }), ['next']);
  const [cash] = only(evening.list, 'earn');
  assert.deepEqual(cash!.tiles.map(([i]) => i).sort((a, b) => a - b), [6, 7]);
  assert.ok(Math.abs(cash!.tiles.reduce((sum, [, x]) => sum + x, 0) - cash!.total) < 1e-6);
  const last = with_(evening.after, { day: 6, plans: ['shift'] });
  assert.deepEqual(paid(last, ['sleep', 0]), [6, 7]);
  // Her dükkânın üstünde kendi parası: ayakkabı beklemiş ve haberi var, bayininki düz.
  const both = with_(last, { live: { id: 'school', ready: true, tile: -1 }, tiles: last.tiles.map((tile, i) => (i === 8 ? { k: 'shoe', l: 1, stock: 100, since: 4 } : tile)) });
  const [night] = only(step(both, ['sleep', 0]).list, 'earn');
  const alone = (i: number): number => new Map(night!.tiles).get(i)!;
  assert.ok(Math.abs(alone(6) - tileIncome(both, 6).rate * 12 * 1.5) < 1e-6);
  assert.ok(Math.abs(alone(8) - (100 + tileIncome(both, 8).rate * 12 * 1.5) * WHOLESALE[2]! * 3) < 1e-6);
});
