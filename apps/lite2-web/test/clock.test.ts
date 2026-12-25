/** Sahnenin saati: gösteri kare sayısıyla değil saatle bitiyor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CITY, apply, newGame, type Game } from '@capital/lite2-model';
import { Clock } from '../src/scene/clock';
import type { Stage } from '../src/scene/stage';
import { show, type Host } from '../src/show';

const flat = (t: number): number => t;
/** `work` bitene kadar kare çiziyor; geçen süre. */
async function play(clock: Clock, frame: number, work: Promise<unknown>, start = 10_000): Promise<number> {
  let over = false;
  void work.then(() => (over = true));
  let now = start;
  for (let n = 0; !over; n++) {
    assert.ok(n < 2000, 'gösteri bitmiyor');
    clock.tick((now += frame));
    await new Promise((next) => setImmediate(next));
  }
  return now - start;
}

test('hareket yavaş karede de saatinde bitiyor: saniyede 60, 10 ve 5 kare', async () => {
  for (const frame of [16, 100, 200]) {
    const clock = new Clock();
    clock.tick(10_000);
    const took = await play(clock, frame, clock.add(1500, () => undefined, flat));
    assert.ok(took >= 1500 && took <= 1500 + 2 * frame + 50, `${frame} ms kare: ${took} ms`);
  }
});

test('beklemeden sonraki ilk kare hareketi atlatmıyor; donan kare de sonuna sıçratmıyor', () => {
  const clock = new Clock();
  clock.tick(0);
  const seen: number[] = [];
  void clock.add(1000, (t) => void seen.push(t), flat);
  clock.tick(60_000);
  assert.ok(seen.at(-1)! <= 0.05, 'dakikalarca durmuş sahne');
  clock.tick(70_000);
  assert.ok(seen.at(-1)! > 0.05 && seen.at(-1)! <= 0.3, 'on saniye donmuş kare');
});

test('dokununca dört kat hızlı, sonraki hareket yeniden olağan hızda', async () => {
  const clock = new Clock();
  clock.tick(10_000);
  const first = clock.add(1600, () => undefined, flat);
  clock.hurry();
  assert.ok((await play(clock, 16, first)) <= 450);
  assert.ok((await play(clock, 16, clock.add(400, () => undefined, flat), 20_000)) >= 350);
});

test('akşamın gösterisi 1,5 saniye: saniyede 10 kare çizen telefonda da; paralar en çok kazanandan başlayarak uçuyor', async () => {
  const start = newGame(FIRST_CITY);
  const tiles = start.tiles.map((_, i) => (i === 6 ? { k: 'mill', l: 1 } : i === 7 ? { k: 'bakery', l: 3 } : i === 8 ? { k: 'wheat', l: 1 } : i === 12 ? { k: 'house', l: 1 } : null)) as Game['tiles'];
  const before: Game = { ...start, phase: 'done', part: 2, tiles };
  const out = apply(before, ['next']);
  assert.ok(out.ok);
  for (const frame of [16, 100]) {
    const clock = new Clock();
    clock.tick(10_000);
    const floats: number[] = [];
    const none = () => undefined;
    const stage = { tween: (ms: number, step: (t: number) => void, ease = flat) => clock.add(ms, step, ease), light: (_: unknown, ms: number) => clock.add(ms, none, flat), goods: none, pulse: none, signs: none, roads: none } as unknown as Stage;
    const host: Host = { say: none, float: (i) => void floats.push(i), count: none, sound: none };
    const took = await play(clock, frame, show(stage, before, ['next'], out.game, host));
    assert.ok(took <= 1500 + 2 * frame + 50, `${frame} ms kare: ${took} ms`);
    assert.equal(floats[0], 7);
    assert.equal(new Set(floats).size, 4);
  }
});
