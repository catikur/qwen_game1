import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JOURNAL, replay, result, validMove, validSetup, type Move } from '../src/index';
import { FULL, NEW, THIRD, randomGame, setup } from './play';
import { playCity } from './robots';

/** 64 bitlik FNV benzeri özet (`packages/lite-model/test/fingerprint.ts`'teki ile aynı). */
function fnv(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = Math.imul(b ^ c, 2246822519) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

test('200 rastgele oyun: hamlelerden oynatılan durum oynananla birebir aynı, JSON\'dan geçse de', () => {
  for (let seed = 0; seed < 200; seed++) {
    const options = setup(seed, { no: 1 + (seed % 5), masters: seed % 2 ? ['architect', 'journalist'] : [], fixedHands: seed % 3 === 0, ...(seed % 4 < 2 ? { pool: FULL } : {}) });
    const { game, moves } = randomGame(options, 7);
    const wire = JSON.parse(JSON.stringify({ options, moves })) as { options: typeof options; moves: unknown[] };
    assert.ok(validSetup(wire.options));
    const again = replay(wire.options, wire.moves);
    assert.ok(again.ok);
    assert.deepEqual(JSON.parse(JSON.stringify(again.game)), JSON.parse(JSON.stringify(game)));
    assert.equal(result(again.game).value, result(game).value);
  }
});

test('bozuk hamle sırası ve nedeniyle geri çevriliyor, hata fırlatmıyor', () => {
  const start: Move = ['ready', 0];
  const cases: [unknown[], number, string][] = [
    [[start, ['place', NaN, 2]], 1, 'shape'],
    [[start, ['place', 0.5, 2]], 1, 'shape'],
    [[start, ['place', 0, 1e12]], 1, 'shape'],
    [[start, ['move', -1, 3]], 1, 'shape'],
    [[start, ['uçur']], 1, 'shape'],
    [[start, ['toString']], 1, 'shape'],
    [[start, ['pass', 1]], 1, 'shape'],
    [[start, ['place', 0]], 1, 'shape'],
    [[start, null], 1, 'shape'],
    [[start, 'pass'], 1, 'shape'],
    [[start, ['ready', 1]], 1, 'phase'],
    [[['next']], 0, 'phase'],
    [[start, ['place', 7, 2]], 1, 'card'],
    [[start, ['sell', 3]], 1, 'empty'],
  ];
  for (const [moves, at, reason] of cases) {
    const r = replay(setup(4), moves);
    assert.ok(!r.ok);
    assert.deepEqual([r.at, r.reason], [at, reason], JSON.stringify(moves));
  }
  for (const notList of [null, undefined, {}, 'abc', 5]) {
    const r = replay(setup(4), notList);
    assert.ok(!r.ok);
    assert.deepEqual([r.at, r.reason], [0, 'shape']);
  }
  const { moves } = randomGame(setup(4), 7);
  const over = replay(setup(4), [...moves, ['next']]);
  assert.ok(!over.ok);
  assert.deepEqual([over.at, over.reason, over.game.phase], [moves.length, 'phase', 'end']);
});

test('çok uzun günlük oynatılmadan geri çevriliyor', () => {
  const r = replay(setup(4), Array(JOURNAL.maxMoves + 1).fill(['ready', 0]));
  assert.ok(!r.ok);
  assert.equal(r.reason, 'long');
  assert.ok(!validMove(['sleep', 0, 0]) && validMove(['sleep', 0]) && validMove(['move', 3, 4]));
});

test('bozuk kurulum tanınıyor', () => {
  const good = setup(4, { masters: ['baker', 'tailor', 'architect'] });
  assert.ok(validSetup(good));
  const bad: unknown[] = [
    null,
    [],
    'x',
    { ...good, seed: 1.5 },
    { ...good, seed: -1 },
    { ...good, seed: 2 ** 40 },
    { ...good, no: 0 },
    { ...good, no: 1e9 },
    { ...good, rules: 3 },
    { ...good, fixedHands: 1 },
    { ...good, masters: ['baker', 'baker'] },
    { ...good, masters: ['baker', 'tailor', 'architect', 'estate'] },
    { ...good, masters: ['toString'] },
    { ...good, pool: { families: [], specials: good.pool.specials } },
    { ...good, pool: { families: ['bread', 'coffee'], specials: good.pool.specials } },
    { ...good, pool: { families: ['bread', 'coffee', 'coffee'], specials: good.pool.specials } },
    { ...good, pool: { families: good.pool.families, specials: ['house', 'park'] } },
    { ...good, pool: null },
  ];
  for (const x of bad) assert.equal(validSetup(x), false, JSON.stringify(x));
});

/**
 * Kuralların izi: on beş oyunun son hâlinin özeti. Bir kural ya da sayı bilerek
 * değiştiyse yeni değeri buraya yaz; değiştirmediysen aynı tohum artık başka
 * şehir veriyor demektir ve kayıtlı oyunlar bozulur.
 */
const GOLDEN = 'f8768e8837d5e902';

test('kuralların izi: aynı kurulum ve hamleler her zaman aynı oyunu veriyor', () => {
  const games = Array.from({ length: 5 }, (_, seed) => [
    randomGame(setup(seed, { no: 1 + seed, rules: 2, masters: ['architect', 'journalist', 'accountant'] }), 9).game,
    randomGame(setup(seed + 50, { fixedHands: true }), 9).game,
    playCity(setup(seed + 100), 'planner').game,
  ]).flat();
  // Şehrin türü (Tur 123), hediye kartın hakkı (Tur 124) ve teklif (Tur 125) özete girmiyor, bayrak eski tek hâliyle giriyor:
  // o destelerle kurallar onsuz da aynı kaldı.
  const old = (key: string, value: unknown): unknown => (['kind', 'gifted', 'offer'].includes(key) ? undefined : key === 'next' ? ((value as number[])[0] ?? null) : value);
  assert.equal(fnv(JSON.stringify(games, old)), GOLDEN);
});

/** İkinci baskının izi (Tur 125): yeni rakipler, haberler, kurallar, planlar ve uzmanlıklar. */
const GOLDEN_2 = '7a986a5b729a938d';

test('ikinci baskının izi de sabit', () => {
  const games = Array.from({ length: 8 }, (_, seed) => [
    randomGame(setup(seed, { ...NEW, no: 1 + seed, rules: 2, masters: ['estate', 'cobbler'] }), 9).game,
    playCity(setup(seed + 100, NEW), 'planner').game,
  ]).flat();
  assert.equal(fnv(JSON.stringify(games)), GOLDEN_2);
});

/** Üçüncü baskının izi (Tur 126): büyükşehir, sekiz yeni usta, yardım, açılan uzmanlıklar. */
const GOLDEN_3 = '905ab05a730dd810';

test('üçüncü baskının izi de sabit', () => {
  const games = Array.from({ length: 8 }, (_, seed) => [
    randomGame(setup(seed, { ...THIRD, no: 1 + seed * 5, rules: 2, masters: ['lawyer', 'trader', 'foreman'], help: 'scout' }), 9).game,
    randomGame(setup(seed + 50, { ...THIRD, kind: 'metro', rules: 2, masters: ['nightowl', 'estate', 'pilot'] }), 9).game,
    playCity(setup(seed + 100, { ...THIRD, pool: { ...FULL, specs: ['bread', 'coffee'] } }), 'planner').game,
  ]).flat();
  assert.equal(fnv(JSON.stringify(games)), GOLDEN_3);
});
