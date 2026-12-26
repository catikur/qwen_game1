/**
 * Holdingin günlüğü (docs/LITE-2-TASARIMI.md §6): cihaz eylemlerini saatiyle
 * yazıyor, sunucu aynı kodla kendi saatiyle uyguluyor.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_CITY, HOLDING, JOURNAL, OPENING_IDS, answer, applyOps, buyHelp, collect, comeBack, hire, hires, newHolding, nextCities, offered, openUp, openings, pending, rateOf, saleCapital, sellCity,
  shiftHolding, startCity, stream, suggestTeam, cityOf, validOp, type Holding, type HoldingOp, type Move, type Setup,
} from '../src/index';
import { randomGame } from './play';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2027, 0, 4, 9);
const ROOT = 77;

/** Bir cihaz: kendi saati, kendi holdingi, katı işlevler ve yazdığı günlük. Oturumun yaptığı da bu. */
class Device {
  h: Holding;
  ops: HoldingOp[] = [];
  constructor(public now: number, h?: Holding) {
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
    const id = hires(this.h, ROOT)[n]!;
    this.#did(hire(this.h, ROOT, id), ['hire', this.now, id]);
  }
  back(): void {
    const before = this.h.event;
    this.h = comeBack(this.h, ROOT, this.now);
    if (this.h.event && !before) this.ops.push(['back', this.now]);
  }
  answer(n: 0 | 1): void {
    this.#did(answer(collect(this.h, this.now), n), ['answer', this.now, n]);
  }
  /** Adaylardan birini oynayıp satıyor; hamleleri de dönüyor. */
  city(player: number, offer = nextCities(this.h, ROOT)[player % 3]!): { setup: Setup; moves: Move[] } {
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
const same = (a: Holding, b: Holding): void => {
  assert.ok(Math.abs(a.stored - b.stored) < 1e-6 * Math.max(1, b.stored), `biriken ${a.stored} ve ${b.stored}`);
  assert.deepEqual({ ...a, stored: 0 }, { ...b, stored: 0 });
};
/** On iki gün: sabah uğruyor, akşam şehir oynayıp satıyor, parası yettikçe açıyor. */
function twelveDays(at = T0): { start: Holding; device: Device } {
  const start = newHolding(at);
  const device = new Device(at, start);
  const rng = stream(3, 'masters');
  for (let day = 0; day < 12; day++) {
    device.now = at + day * DAY;
    device.back();
    if (device.h.event) device.answer(rng.int(2) as 0 | 1);
    else if (pending(device.h, device.now).amount) device.collect();
    device.now += 10 * HOUR;
    device.back();
    device.city(day);
    device.hire(rng.int(2));
    for (let ready; (ready = openings(device.h).find((o) => o.state === 'ready')); ) device.open(ready.id);
  }
  return { start, device };
}

describe('günlük sunucuda', () => {
  test('on iki günün eylemleri cihazla aynı holdingi veriyor', () => {
    const { start, device } = twelveDays();
    const out = applyOps(start, ROOT, device.ops, 0, device.now);
    assert.equal(out.skipped, 0);
    assert.deepEqual([out.sales.length, out.sales.every((sale) => sale.offered)], [12, true]);
    assert.ok(device.h.opened.length >= 5 && device.ops.some(([kind]) => kind === 'answer') && device.ops.some(([kind]) => kind === 'start'));
    // Cihaz son görüldüğü anı da yazıyor; sunucuda o an son eylem.
    same(out.holding, { ...device.h, at: out.holding.at, seen: out.holding.seen });
  });

  test('günlük parça parça gelince de aynı; kaydırılmış saatle de', () => {
    const { start, device } = twelveDays(T0 + 3 * DAY);
    const back = shiftHolding(start, -3 * DAY);
    let h = back;
    for (let n = 0; n < device.ops.length; n += 7) h = applyOps(h, ROOT, device.ops.slice(n, n + 7), -3 * DAY, device.now - 3 * DAY).holding;
    same(shiftHolding(h, 3 * DAY), { ...device.h, at: h.at + 3 * DAY, seen: h.seen + 3 * DAY });
  });

  test('saatini ileri alıp duran oyuncu yalnız gerçekten geçen süre kadar kazanıyor', () => {
    const first = new Device(T0);
    first.city(1);
    const { capital } = first.h;
    const cheat = new Device(first.now, first.h);
    // Beş dakikada "on gün": her gün topluyor.
    for (let day = 1; day <= 10; day++) {
      cheat.now += DAY;
      cheat.collect();
    }
    assert.ok(cheat.h.capital >= capital + 10 * 24 * rateOf(first.h));
    const now = first.now + 5 * 60_000;
    const out = applyOps(first.h, ROOT, cheat.ops, now - cheat.now, now);
    assert.equal(out.holding.capital, capital);
  });

  test('parası sunucuda yetmese de açılan açık kalıyor, sermaye sıfırda; kilitlisi atlanıyor', () => {
    const poor: Holding = { ...newHolding(T0), capital: 100 };
    const out = applyOps(poor, ROOT, [['open', T0, 'leather'], ['open', T0, 'spec-tech'], ['open', T0, 'leather']], 0, T0);
    assert.deepEqual([out.holding.opened, out.holding.capital, out.skipped], [['leather'], 0, 2]);
  });

  test('iki cihaz çevrimdışı oynadı: iki satış da haritada, aynı usta bir kez, ikinci seçim hakkı duruyor', () => {
    const start = new Device(T0);
    start.city(1);
    start.hire();
    const [phone, tablet] = [new Device(start.now, start.h), new Device(start.now + HOUR, start.h)];
    phone.city(1);
    phone.hire(0);
    tablet.city(2);
    tablet.hire(0);
    assert.deepEqual(phone.h.masters, tablet.h.masters);
    const now = tablet.now + HOUR;
    const one = applyOps(start.h, ROOT, phone.ops, 0, now);
    const two = applyOps(one.holding, ROOT, tablet.ops, 0, now);
    assert.deepEqual([two.holding.cities.length, two.holding.masters.length, two.holding.owed], [3, 2, 1]);
    assert.deepEqual([one.sales[0]!.offered, two.sales[0]!.offered], [true, false]);
  });

  test('olay yalnız dört saat sonra; koşul tutmuyorsa ne olay ne sermaye', () => {
    const first = new Device(T0);
    first.city(1);
    const now = first.now + 2 * HOUR;
    const early = applyOps(first.h, ROOT, [['back', now], ['answer', now, 0]], 0, now);
    assert.deepEqual([early.holding.event, early.holding.events], [null, 0]);
    assert.equal(early.holding.capital, first.h.capital + pending(first.h, now).amount);
    const later = first.now + 5 * HOUR;
    assert.ok(applyOps(first.h, ROOT, [['back', later]], 0, later).holding.event);
  });
});

describe('satılan şehir', () => {
  const played = (): { start: Holding; device: Device; op: Extract<HoldingOp, { 0: 'sell' }> } => {
    const device = new Device(T0);
    device.city(1);
    device.hire();
    const start = device.h;
    device.ops = [];
    device.city(2);
    return { start, device, op: device.ops.at(-1) as Extract<HoldingOp, { 0: 'sell' }> };
  };

  test('değeri hamlelerden; yarım, bozuk ya da fazla hamleli şehir atlanıyor', () => {
    const { start, device, op } = played();
    const [, at, setup, moves] = op;
    const good = applyOps(start, ROOT, [op], 0, at);
    assert.deepEqual(good.holding.cities, device.h.cities);
    assert.deepEqual(good.sales, [{ at, stars: device.h.cities.at(-1)!.stars, offered: true }]);
    assert.equal(good.holding.capital, start.capital + saleCapital(good.holding.cities.at(-1)!.size, good.sales[0]!.stars) );
    for (const bad of [moves.slice(0, -1), [], [...moves, ['pass'] as Move], [['sleep', 0] as Move, ...moves]]) {
      const out = applyOps(start, ROOT, [['sell', at, setup, bad]], 0, at);
      assert.deepEqual([out.skipped, out.sales, out.holding.cities.length, out.holding.capital], [1, [], 1, start.capital]);
    }
  });

  test('ikinci kez gönderilen, tohumu uydurulmuş ya da açılmamış aileyle kurulmuş şehir önerilmiş sayılmıyor', () => {
    const { start, op } = played();
    const [, at, setup, moves] = op;
    const after = applyOps(start, ROOT, [op, op], 0, at);
    assert.deepEqual(after.sales.map((sale) => sale.offered), [true, false]);
    assert.equal(after.holding.cities.length, 3);
    assert.ok(offered(start, ROOT, setup));
    assert.ok(!offered(start, ROOT + 1, setup));
    assert.ok(!offered(start, ROOT, { ...setup, seed: setup.seed + 1 }));
    assert.ok(!offered(start, ROOT, { ...setup, rules: 2 }) || setup.rules === 2);
    assert.ok(!offered(start, ROOT, { ...setup, pool: { ...setup.pool, families: [...setup.pool.families, 'aviation'] } }));
    assert.ok(!offered(start, ROOT, { ...setup, fixedHands: true }));
    const strangers = (['pilot', 'lawyer', 'trader'] as const).filter((id) => !start.masters.includes(id));
    assert.ok(!offered(start, ROOT, { ...setup, masters: [strangers[0]!] }));
    assert.ok(offered(newHolding(T0), ROOT, FIRST_CITY) && !offered(start, ROOT, FIRST_CITY));
    assert.ok(moves.length > 0);
  });

  test('şehrin ortasında bir şey açıldıysa şehir yine önerilmiş', () => {
    const { start, op } = played();
    const [, at, setup] = op;
    const rich: Holding = { ...start, capital: 1e5 };
    const mid = applyOps(rich, ROOT, [['open', at - 2, 'leather'], ['open', at - 1, 'spec-bread'], ['open', at - 1, 'slot2'], op], 0, at);
    assert.deepEqual(mid.sales.map((sale) => sale.offered), [true]);
    assert.ok(offered(mid.holding, ROOT, setup) === false, 'satılınca sıra ilerliyor');
  });
});

describe('günlüğün biçimi', () => {
  test('tanınan eylemler ve bozukları', () => {
    const { device } = twelveDays();
    for (const op of JSON.parse(JSON.stringify(device.ops))) assert.ok(validOp(op), JSON.stringify(op).slice(0, 80));
    assert.ok(validOp(['help', T0, 'scout']));
    const setup = FIRST_CITY;
    const bad: unknown[] = [
      null, [], 'collect', ['collect'], ['collect', NaN], ['collect', '5'], ['collect', 1e300], ['collect', T0, 1], ['open', T0], ['open', T0, 'toString'], ['hire', T0, 'x'], ['answer', T0, 2], ['answer', T0], ['help', T0, 'x'],
      ['constructor', T0], ['sell', T0, setup], ['sell', T0, null, []], ['sell', T0, setup, [['place', 1]]], ['sell', T0, setup, Array(JOURNAL.maxMoves + 1).fill(['pass'])],
    ];
    for (const op of bad) assert.equal(validOp(op), false, JSON.stringify(op)?.slice(0, 80));
  });
});

describe('sermayenin son yeri: yardım', () => {
  const full = (capital: number): Holding => ({ ...newHolding(T0), opened: [...OPENING_IDS], capital });

  test('bütün açılımlar bitince, bekleyen yardım yokken, 2.500 sermayeye', () => {
    assert.equal(HOLDING.help, 2500);
    const bought = buyHelp(full(2600), 'scout')!;
    assert.deepEqual([bought.capital, bought.help], [100, 'scout']);
    assert.equal(buyHelp(full(2499), 'scout'), null);
    assert.equal(buyHelp({ ...full(9000), opened: OPENING_IDS.slice(1) }, 'scout'), null);
    assert.equal(buyHelp(bought, 'flyers'), null);
  });

  test('sunucuda da: sermaye yetmezse sıfır, erken istenirse yok', () => {
    const out = applyOps(full(1000), ROOT, [['help', T0, 'tip']], 0, T0);
    assert.deepEqual([out.holding.help, out.holding.capital, out.skipped], ['tip', 0, 0]);
    assert.equal(applyOps({ ...full(9000), opened: [] }, ROOT, [['help', T0, 'tip']], 0, T0).skipped, 1);
  });
});
