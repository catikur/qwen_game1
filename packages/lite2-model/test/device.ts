/** Testlerin cihazı: ekranın oturumu gibi oynuyor, günlüğünü yazıyor. Sunucunun testleri de bunu kullanıyor. */
import assert from 'node:assert/strict';
import { FIRST_CITY, OPENING_IDS, answer, cityOf, collect, comeBack, hire, hires, newHolding, nextCities, openUp, sellCity, startCity, suggestTeam, type Holding, type HoldingOp, type Move, type Setup } from '../src/index';
import { randomGame } from './play';

/** Bir cihaz: kendi saati, kendi holdingi, katı işlevler ve yazdığı günlük. Oturumun yaptığı da bu. */
export class Device {
  h: Holding;
  ops: HoldingOp[] = [];
  constructor(public now: number, readonly root: number, h?: Holding) {
    this.h = h ?? newHolding(now);
  }
  #did(next: Holding | null, op: HoldingOp): void {
    assert.ok(next, JSON.stringify(op));
    this.h = next;
    this.ops.push(op);
  }
  collect(): void {
    this.#did(collect(this.h, this.now), ['collect', this.now]);
  }
  open(id: (typeof OPENING_IDS)[number]): void {
    this.#did(openUp(this.h, id), ['open', this.now, id]);
  }
  hire(n = 0): void {
    const id = hires(this.h, this.root)[n]!;
    this.#did(hire(this.h, this.root, id), ['hire', this.now, id]);
  }
  back(): void {
    const before = this.h.event;
    this.h = comeBack(this.h, this.root, this.now);
    if (this.h.event && !before) this.ops.push(['back', this.now]);
  }
  answer(n: 0 | 1): void {
    this.#did(answer(collect(this.h, this.now), n), ['answer', this.now, n]);
  }
  /** Adaylardan birini oynayıp satıyor; hamleleri de dönüyor. */
  city(player: number, offer = nextCities(this.h, this.root)[player % 3]!): { setup: Setup; moves: Move[] } {
    let setup = FIRST_CITY;
    if (this.h.cities.length) {
      const start = startCity(this.h, offer, suggestTeam(this.h, cityOf(offer)))!;
      if (this.h.help) this.ops.push(['start', this.now]);
      this.h = start.holding;
      setup = start.setup;
    }
    const { game, moves } = randomGame(setup, player);
    this.#did(sellCity(this.h, game, (this.now += 12 * 60_000)), ['sell', this.now, setup, moves]);
    return { setup, moves };
  }
}
