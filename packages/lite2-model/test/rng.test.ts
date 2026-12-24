import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stream } from '../src/index';

const take = (n: number, ...args: Parameters<typeof stream>): number[] => {
  const rng = stream(...args);
  return Array.from({ length: n }, () => rng.next());
};

test('aynı tohum, ad ve sıra aynı zarı verir', () => {
  assert.deepEqual(take(20, 13, 'hand', 2, 1), take(20, 13, 'hand', 2, 1));
  assert.notDeepEqual(take(5, 13, 'hand', 2, 1), take(5, 14, 'hand', 2, 1));
});

test('sıralar birbirini etkilemez', () => {
  const before = take(1, 7, 'news', 3);
  take(100, 7, 'hand', 3);
  assert.deepEqual(take(1, 7, 'news', 3), before);
  assert.notDeepEqual(take(5, 7, 'news', 3), take(5, 7, 'hand', 3));
});

test('sıranın yeri önemli: (1, 2) ile (2, 1), (1) ile (1, 0) ve (12) ile (1, 2) farklı', () => {
  assert.notDeepEqual(take(3, 7, 'hand', 1, 2), take(3, 7, 'hand', 2, 1));
  assert.notDeepEqual(take(3, 7, 'hand', 1), take(3, 7, 'hand', 1, 0));
  assert.notDeepEqual(take(3, 7, 'hand', 12), take(3, 7, 'hand', 1, 2));
});

test('zarlar 0–1 arasında ve dengeli; komşu tohumların ilk zarı da', () => {
  const run = take(10_000, 99, 'deck');
  assert.ok(run.every((x) => x >= 0 && x < 1));
  const mean = (list: number[]): number => list.reduce((sum, x) => sum + x, 0) / list.length;
  assert.ok(Math.abs(mean(run) - 0.5) < 0.02, `ortalama ${mean(run)}`);
  const firsts = Array.from({ length: 10_000 }, (_, seed) => take(1, seed, 'deck')[0]!);
  assert.ok(Math.abs(mean(firsts) - 0.5) < 0.02, `ilk zarların ortalaması ${mean(firsts)}`);
  const tenths = Array(10).fill(0);
  for (const x of firsts) tenths[Math.floor(x * 10)] += 1;
  assert.ok(tenths.every((n) => n > 850 && n < 1150), tenths.join(' '));
});

test('shuffle öğeleri korur, girdiyi değiştirmez; weighted sıfır ağırlığı seçmez', () => {
  const list = Object.freeze([1, 2, 3, 4, 5, 6]);
  const rng = stream(5, 'deck');
  for (let i = 0; i < 50; i++) assert.deepEqual([...rng.shuffle(list)].sort(), [1, 2, 3, 4, 5, 6]);
  const seen = new Set(Array.from({ length: 300 }, () => rng.weighted(['a', 'b', 'c'], (x) => (x === 'b' ? 0 : 1))));
  assert.deepEqual([...seen].sort(), ['a', 'c']);
  const ints = new Set(Array.from({ length: 300 }, () => rng.int(4)));
  assert.deepEqual([...ints].sort(), [0, 1, 2, 3]);
});
