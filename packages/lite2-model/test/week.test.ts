/** Haftanın şehri (docs/LITE-2-TASARIMI.md §4.6). */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY_IDS, SCREENED_UNTIL, SPECIAL_IDS, WEEK, WEEK_EDITIONS, WEEK_SKIPS, cityOf, masterFamily, newGame, sizeOf, validSetup, weekCity, weekSetup, type Card, type Game } from '../src/index';
import { weekId, weekStart } from '../../lite-model/src/league';
import { randomGame } from './play';
import { playable } from './screen';

const WEEK_MS = 7 * 86_400_000;
const FIRST = weekStart('2026-W53');
/** Tablonun haftaları, baştan sona. */
const weeks = Array.from({ length: Math.round((weekStart(SCREENED_UNTIL) - FIRST) / WEEK_MS) + 1 }, (_, n) => weekId(FIRST + n * WEEK_MS));

describe('haftanın şehri', () => {
  test('aynı hafta herkese aynı şehir, sonraki hafta başkası', () => {
    assert.deepEqual(weekCity('2027-W05'), weekCity('2027-W05'));
    assert.equal(new Set(weeks.map((week) => weekCity(week).seed)).size, weeks.length);
  });

  test('beşe beş, altı gün, iki kural; her şey açık, eller sabit, üç ustanın da işi var', () => {
    for (const week of weeks) {
      const setup = weekCity(week);
      const city = cityOf(setup);
      assert.ok(validSetup(setup), week);
      assert.deepEqual([setup.kind, setup.rules, setup.fixedHands, setup.edition, setup.help], ['town', 2, true, 3, undefined]);
      assert.deepEqual([city.size, city.days, city.rules.length, sizeOf(setup)], [5, 6, 2, 'city']);
      assert.deepEqual([setup.pool.families, setup.pool.specials, setup.pool.specs], [[...FAMILY_IDS], [...SPECIAL_IDS], [...FAMILY_IDS]]);
      assert.equal(new Set(setup.masters).size, WEEK.masters);
      for (const id of setup.masters) assert.ok(!masterFamily(id) || city.families.includes(masterFamily(id)!), `${week}: ${id} boşta`);
    }
  });

  test('nasıl oynanırsa oynansın aynı eller, aynı haberler ve aynı rakip', () => {
    const seen = (player: number): { hands: Map<string, Card[]>; news: Map<number, string> } => {
      const [hands, news] = [new Map<string, Card[]>(), new Map<number, string>()];
      randomGame(weekCity('2027-W10'), player, (g: Game) => {
        // Eğitim gecesinin ek kartı ve hediye oyuncunun seçiminden: elin kendisi aynı.
        if (g.phase === 'card' && g.hand.length === 3 && !g.hand.some((card) => card.up)) hands.set(`${g.day} ${g.part} ${g.deals}`, g.hand);
        news.set(g.day, JSON.stringify([g.paper.ids]));
      });
      return { hands, news };
    };
    const [one, two] = [seen(1), seen(2)];
    const both = [...one.hands.keys()].filter((key) => two.hands.has(key));
    assert.ok(both.length >= 12, `ortak el: ${both.length}`);
    for (const key of both) assert.deepEqual(one.hands.get(key), two.hands.get(key), key);
    assert.deepEqual([...one.news], [...two.news]);
  });

  test('tablodaki tohumlar eli kilitlemiyor; atlananlar kilitliyordu', () => {
    for (let n = 0; n < 8; n++) {
      const week = weeks[Math.floor((n * (weeks.length - 1)) / 7)]!;
      assert.ok(playable(weekCity(week)), week);
    }
    const [week, skip] = Object.entries(WEEK_SKIPS)[3]!;
    assert.ok(weeks.includes(week) && skip >= 1);
    for (let n = 0; n < skip; n++) assert.ok(!playable(weekSetup(week, n)), `${week}: ${n}. tohum boşuna atlanmış`);
    assert.equal(weekCity(week).seed, weekSetup(week, skip).seed);
  });

  // Kırmızıysa: pnpm lite2:weeks ile tabloyu uzat (eski satırlar değişmez), sonra dağıt.
  test('tablo en az yarım yıl ileriyi kapsıyor; bitince de hafta şehirsiz kalmıyor', () => {
    assert.ok(weekStart(SCREENED_UNTIL) >= Date.now() + 26 * WEEK_MS, `son elenmiş hafta ${SCREENED_UNTIL}`);
    const after = weekId(weekStart(SCREENED_UNTIL) + WEEK_MS);
    assert.ok(validSetup(weekCity(after)));
    assert.equal(newGame(weekCity(after)).phase, 'paper');
  });

  test('haftanın baskısı yazılı: yeni baskı geçmiş haftayı değiştirmiyor', () => {
    assert.equal(WEEK_EDITIONS[0]![0], '2026-W53');
    assert.deepEqual([...WEEK_EDITIONS].map(([week]) => week).sort(), WEEK_EDITIONS.map(([week]) => week));
    assert.throws(() => weekCity('2027'), /hafta/);
    assert.throws(() => weekCity('2027-W5'), /hafta/);
  });
});
