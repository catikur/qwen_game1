/** Oturumun günlüğü ve haftanın hakkı (Tur 128). Sunucu burada `applyOps`; ağ `sync.test.ts`te. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLDING, OPENING_IDS, WEEK, applyOps, newGame, newHolding, shiftHolding, weekCity, type Holding, type HoldingOp } from '@capital/lite2-model';
import type { Draft, Outbox, Reply, Session } from '../src/session';
import { BATCH } from '../src/link';
import { FakeDisk, HOUR, Phone, step } from './fake';
import old126 from './eski-kayit-126.json';

const NOW = Date.UTC(2027, 0, 6, 12);
const RUN = { week: '2027-W01', day: '2027-01-06', ends: Date.UTC(2027, 0, 7) };

/** Sunucunun yaptığı: başlangıç yoksa al, günlüğü kendi saatiyle uygula, aynı gönderimi bir kez; yarım şehirde son oynayanınki. */
class Server {
  row: { state: Holding; root: number; draft: Draft | null; draftAt: number } | null = null;
  seen: string[] = [];
  constructor(readonly skew = 0) {}
  take(out: Outbox, clock: number): Reply {
    const now = clock + this.skew;
    if (!this.row) {
      assert.ok(out.start, 'ilk gönderim holdingi taşıyor');
      this.row = { state: shiftHolding(out.start.holding, this.skew), root: out.start.root, draft: null, draftAt: 0 };
    }
    if (!this.seen.includes(out.batch)) {
      this.row.state = applyOps(this.row.state, this.row.root, out.ops, this.skew, now).holding;
      this.seen.push(out.batch);
    }
    const at = Math.min(now, out.draftAt! + this.skew);
    const taken = out.draft !== undefined && out.draftRoot === this.row.root && (out.draftBase === this.row.draftAt || at >= this.row.draftAt);
    if (taken) [this.row.draft, this.row.draftAt] = [out.draft!, Math.max(at, this.row.draftAt + 1)];
    return { now, state: structuredClone(this.row.state), root: this.row.root, draftAt: this.row.draftAt, ...(taken ? {} : { draft: this.row.draft }) };
  }
}
const send = (phone: Phone, server: Server): void => {
  const out = phone.session.outbox()!;
  phone.session.settle(out.batch, server.take(out, phone.now));
};
/** Gösterilen sayılar aynı mı (`at` ve `stored`un anı değişebilir). */
const facts = (s: Session) => ({ ...s.holding, at: 0, seen: 0, stored: 0, since: 0, due: s.pending().amount });
const kinds = (s: Session): string[] => s.link!.ops.map(([kind]) => kind);
/** Üç şehir satmış, aday seçiminde. */
function seller(disk = new FakeDisk()): Phone {
  const phone = new Phone(NOW, 12345, disk);
  for (let n = 0; n < 3; n++) phone.city();
  return phone;
}

describe('kayıt', () => {
  test('Tur 126 kaydı aynı şehir, sermaye ve yıldızla açılıyor, 6 diye yazılıyor', () => {
    const disk = new FakeDisk(JSON.stringify(old126.save));
    const phone = new Phone(old126.save.holding.at + HOUR, 1, disk);
    const { session } = phone;
    const { day, part, phase, cash, hand, tiles, moves, paper, plans, rival, city } = session.game!;
    assert.deepEqual({ day, part, phase, cash, hand, tiles, moves, paper, plans, next: rival.next[0], name: city.name, rules: city.rules }, old126.game);
    const { capital, opened, masters, cities, owed, event, help } = old126.save.holding;
    assert.deepEqual([session.holding.capital, session.holding.opened, session.holding.masters, session.sold, session.holding.owed, session.holding.event, session.holding.help], [capital, opened, masters, cities, owed, event, help]);
    assert.deepEqual([session.link, session.run, session.seat, session.trouble], [null, null, 'holding', null]);
    session.set({ sound: 1 });
    const save = JSON.parse(disk.text!);
    assert.deepEqual([save.v, save.root, save.setup, save.moves], [6, old126.save.root, old126.save.setup, old126.save.moves]);
    assert.deepEqual(phone.open().holding.cities, cities);
  });

  test('bağ yokken günlük tutulmuyor', () => {
    const phone = seller();
    for (let n = 0; n < 5; n++) {
      phone.city();
      phone.session.hire(phone.session.hires()[0]!);
      phone.now += 5 * HOUR;
      phone.session.back();
      phone.session.answer(0);
    }
    assert.deepEqual([phone.session.link, phone.session.outbox()], [null, null]);
    assert.equal(JSON.parse(phone.disk.text!).link, null);
  });

  test('bozuk günlük ya da hak atılıyor, holding ve şehir duruyor', () => {
    const phone = seller();
    phone.session.open(phone.session.offers()[0]!);
    phone.session.join('hesap-1');
    phone.session.collect();
    phone.session.startRun(RUN);
    const save = JSON.parse(phone.disk.text!);
    const { holding, setup } = save;
    for (const patch of [{ link: 5 }, { link: { ...save.link, ops: [['uçur', 1]] } }, { link: { ...save.link, id: 7 } }, { link: { ...save.link, batch: { id: 4 } } }]) {
      const session = new Phone(NOW, 1, new FakeDisk(JSON.stringify({ ...save, ...patch }))).session;
      assert.deepEqual([session.link, session.holding.cities, session.run?.day], [null, holding.cities, RUN.day]);
    }
    for (const run of [5, { ...save.run, week: '2027-W1' }, { ...save.run, ends: null }, { ...save.run, moves: 3 }, { ...save.run, day: 'dün' }]) {
      const session = new Phone(NOW, 1, new FakeDisk(JSON.stringify({ ...save, run }))).session;
      assert.deepEqual([session.run, session.seat, session.game!.setup, session.link!.id], [null, 'holding', setup, 'hesap-1']);
    }
  });
});

describe('günlük', () => {
  test('her holding eylemi tek yazımda hem holdinge hem günlüğe', () => {
    const phone = seller();
    const { session, disk } = phone;
    session.join('hesap-1');
    /** Eylemi yapıyor: bir yazım, günlükte beklenen türler, ikisi de diskte. */
    const once = (what: string, run: () => unknown, ...expected: string[]): void => {
      const [writes, length] = [disk.writes, session.link!.ops.length];
      run();
      assert.equal(disk.writes, writes + 1, `${what}: tek yazım`);
      const save = JSON.parse(disk.text!);
      assert.deepEqual(save.link.ops.slice(length).map(([kind]: HoldingOp) => kind), expected, what);
      assert.deepEqual(save.holding, session.holding, what);
    };
    once('açılım', () => session.openUp('leather'), 'open');
    once('usta', () => session.hire(session.hires()[0]!), 'hire');
    phone.now += 2 * HOUR;
    once('kâr payı', () => session.collect(), 'collect');
    phone.now += 5 * HOUR;
    once('dönüş', () => session.back(), 'back');
    once('olay', () => session.answer(1), 'answer');
    once('yardımla başlangıç', () => session.open(session.offers()[0]!), 'start');
    while (session.game!.phase !== 'night' || session.game!.day < session.game!.city.days) phone.idle(1);
    once('satış', () => session.play(step(session.game!)), 'sell');
    once('yardımsız başlangıç', () => (session.leave(), (disk.writes -= 1), session.open(session.offers()[0]!)));
    assert.equal(session.link!.ops.length, 7);
  });

  test('tutmayan eylem, boş toplama ve kısa ayrılık günlüğe girmiyor', () => {
    const phone = seller();
    const { session } = phone;
    session.join('hesap-1');
    session.collect();
    session.collect();
    session.openUp('spec-leather');
    session.answer(0);
    phone.now += HOUR;
    session.back();
    assert.deepEqual(kinds(session), []);
  });

  test('uzun ayrılıktan sonra açılan sayfa: olay günlükte, bir kez', () => {
    const phone = seller();
    phone.session.join('hesap-1');
    phone.now += 6 * HOUR;
    phone.open();
    assert.ok(phone.session.holding.event);
    phone.session.touch();
    phone.open().back();
    assert.deepEqual(kinds(phone.session), ['back']);
  });

  test('yardım satın almak: yirmi bir açılımdan sonra, bekleyen yokken', () => {
    const rich = { ...newHolding(NOW), opened: [...OPENING_IDS], capital: 6000 };
    const phone = new Phone(NOW, 1, new FakeDisk(JSON.stringify({ v: 5, root: 1, setup: null, moves: [], holding: rich })));
    const { session } = phone;
    session.join('hesap-1');
    assert.ok(session.buyHelp('tip'));
    assert.deepEqual([session.holding.help, session.holding.capital, session.buyHelp('tip')], ['tip', 6000 - HOLDING.help, false]);
    assert.deepEqual(session.link!.ops, [['help', NOW, 'tip']]);
    const poor = seller().session;
    assert.equal(poor.buyHelp('tip'), false);
  });
});

describe('gönderim', () => {
  test('sunucuyla aynı: ilk gönderim holdingi taşıyor, sonrakiler yalnız günlüğü; saatler ayrı', () => {
    const phone = seller();
    const server = new Server(-3 * HOUR);
    const { session } = phone;
    phone.now += 2 * HOUR;
    session.join('hesap-1');
    const before = facts(session);
    const first = session.outbox()!;
    assert.deepEqual([first.start!.holding.cities.length, first.ops, first.draft], [3, [], null]);
    session.settle(first.batch, server.take(first, phone.now));
    assert.deepEqual(facts(session), before);
    phone.now += HOUR;
    session.collect();
    phone.city();
    const after = facts(session);
    assert.equal(session.outbox()!.start, undefined);
    send(phone, server);
    assert.deepEqual([facts(session), session.link!.ops, session.unsent], [after, [], false]);
    assert.equal(server.row!.state.cities.length, 4);
    // Yenilenen sayfa da aynı yerde.
    assert.deepEqual(facts(phone.open()), after);
  });

  test('yanıt gelmeden yenilenen sayfa aynı gönderimi veriyor; araya giren satış yanıttan sonra duruyor', () => {
    const phone = seller();
    const server = new Server();
    phone.session.join('hesap-1');
    phone.now += HOUR;
    phone.session.collect();
    const out = phone.session.outbox()!;
    assert.deepEqual(phone.open().outbox(), out);
    const reply = server.take(out, phone.now);
    phone.city();
    const { capital } = phone.session.holding;
    // Yanıt kaybolmuştu: yeniden.
    const again = phone.session.outbox()!;
    assert.deepEqual([again.batch, again.ops], [out.batch, out.ops]);
    phone.session.settle(again.batch, server.take(again, phone.now));
    assert.deepEqual([phone.session.sold.length, phone.session.holding.capital, kinds(phone.session)], [4, capital, ['sell']]);
    // Geç gelen ilk yanıt ikinci kez işlenmiyor.
    phone.session.settle(out.batch, reply);
    assert.equal(phone.session.sold.length, 4);
    send(phone, server);
    assert.equal(server.row!.state.cities.length, 4);
    assert.equal(server.row!.state.capital, capital);
  });

  test('uzun günlük parça parça: 150 eylem ve 400 KB', () => {
    const phone = seller();
    const server = new Server();
    phone.session.join('hesap-1');
    for (let n = 0; n < 160; n++) {
      phone.now += HOUR;
      phone.session.collect();
    }
    const out = phone.session.outbox()!;
    assert.equal(out.ops.length, BATCH.ops);
    send(phone, server);
    assert.deepEqual([phone.session.link!.ops.length, phone.session.unsent], [10, true]);
    send(phone, server);
    assert.equal(phone.session.unsent, false);
    assert.equal(server.row!.state.capital, phone.session.holding.capital);
    // Hamleleri uzun satışlar: gövde sınırı.
    const sell = JSON.parse(phone.disk.text!);
    const long = Array.from({ length: 600 }, () => ['place', 0, 7]);
    sell.link.ops = Array.from({ length: 100 }, () => ['sell', NOW, weekCity(RUN.week), long]);
    const heavy = new Phone(NOW, 1, new FakeDisk(JSON.stringify(sell))).session.outbox()!;
    assert.ok(heavy.ops.length > 1 && JSON.stringify(heavy.ops).length <= BATCH.chars + 1000, String(heavy.ops.length));
  });

  test('sunucunun sermayesi (lig ödülü) geliyor; cihazdaki bekleyen eylemler üstüne', () => {
    const phone = seller();
    const server = new Server();
    phone.session.join('hesap-1');
    send(phone, server);
    const { capital } = phone.session.holding;
    const out = phone.session.outbox()!;
    phone.session.openUp('leather');
    const paid = capital - phone.session.holding.capital;
    server.row!.state.capital += WEEK.prize;
    phone.session.settle(out.batch, server.take(out, phone.now));
    assert.deepEqual([phone.session.holding.capital, phone.session.holding.opened], [capital + WEEK.prize - paid, ['leather']]);
  });

  test('eşitleme "sen yokken" olayını yeniden getirmiyor', () => {
    const phone = seller();
    const server = new Server();
    phone.session.join('hesap-1');
    send(phone, server);
    // Oyun açık duruyor, hiçbir holding eylemi yok: sunucu oyuncuyu saatlerdir görmüyor.
    for (let n = 0; n < 8; n++) {
      phone.now += HOUR;
      phone.session.touch();
    }
    send(phone, server);
    phone.session.back();
    phone.open();
    assert.deepEqual([phone.session.holding.event, kinds(phone.session)], [null, []]);
  });

  test('gizli sekmenin arka planda gönderdiği ayrılığı kısaltmıyor: olay yine geliyor', () => {
    const phone = seller();
    const server = new Server();
    phone.session.join('hesap-1');
    phone.session.touch();
    phone.now += 5 * HOUR;
    send(phone, server);
    phone.now += 3 * HOUR;
    phone.session.back();
    assert.deepEqual([!!phone.session.holding.event, kinds(phone.session)], [true, ['back']]);
  });

  test('disk yazmıyorsa ya da kayıt yeni bir sürümünse hiçbir şey gönderilmiyor', () => {
    const phone = seller();
    phone.session.join('hesap-1');
    phone.disk.full = true;
    phone.session.touch();
    assert.equal(phone.session.outbox(), null);
    const newer = new Phone(NOW, 1, new FakeDisk(JSON.stringify({ v: 99 })));
    newer.session.join('hesap-1');
    assert.equal(newer.session.outbox(), null);
  });

  test('hesap gidince holding ve şehir duruyor, günlük ve hak siliniyor; yeni hesaba hepsi gidiyor', () => {
    const phone = seller();
    phone.session.join('hesap-1');
    phone.now += HOUR;
    phone.session.collect();
    phone.session.open(phone.session.offers()[0]!);
    phone.session.startRun(RUN);
    const { holding } = phone.session;
    phone.session.part();
    assert.deepEqual([phone.session.link, phone.session.run, phone.session.seat, phone.session.sold.length], [null, null, 'holding', 3]);
    assert.equal(phone.session.holding.capital, holding.capital);
    phone.session.join('hesap-2');
    const server = new Server();
    send(phone, server);
    assert.deepEqual([server.row!.state.cities.length, server.row!.state.capital, server.row!.draft!.setup], [3, holding.capital, phone.session.game!.setup]);
  });
});

describe('yarım şehir', () => {
  /** Aynı hesabın iki cihazı; ikincisi kodla gelmiş. */
  function pair(): { a: Phone; b: Phone; server: Server } {
    const server = new Server();
    const a = seller();
    a.session.join('hesap-1');
    a.session.open(a.session.offers()[0]!);
    a.idle(5);
    send(a, server);
    const b = new Phone(NOW, 777);
    b.session.join('hesap-1', true);
    send(b, server);
    return { a, b, server };
  }

  test('kodla gelen cihaz sunucunun holdingini, tohumunu ve yarım şehrini alıyor', () => {
    const { a, b } = pair();
    assert.deepEqual([facts(b.session), b.session.game], [facts(a.session), a.session.game]);
    assert.deepEqual(JSON.parse(b.disk.text!).root, 12345);
  });

  test('kodla gelen cihazda yanıttan önce oynanan şehir bırakılan holdingin: hesabınki geçerli', () => {
    const { a, server } = pair();
    const b = new Phone(NOW + HOUR, 888);
    b.session.join('hesap-1', true);
    b.idle(2);
    const out = b.session.outbox()!;
    b.idle(1);
    b.session.settle(out.batch, server.take(out, b.now));
    assert.deepEqual([b.session.game, b.session.unsent], [a.session.game, false]);
    // Satış sayfasında yakalanan: sayfa duruyor, hesabın yarım şehri silinmiyor.
    const c = new Phone(NOW + HOUR, 999);
    c.session.join('hesap-1', true);
    const first = c.session.outbox()!;
    c.idle();
    c.session.settle(first.batch, server.take(first, c.now));
    send(c, server);
    assert.deepEqual([c.session.game!.phase, server.row!.draft!.moves.length], ['end', 5]);
    c.session.leave();
    send(c, server);
    assert.deepEqual(c.session.game, a.session.game);
  });

  test('bir cihazda süren ya da satılan şehir ötekinde de öyle: iki kez satılmıyor', () => {
    const { a, b, server } = pair();
    b.idle(4);
    send(b, server);
    send(a, server);
    assert.deepEqual(a.session.game, b.session.game);
    b.idle();
    send(b, server);
    assert.equal(b.session.game!.phase, 'end', 'satış sayfası açık kalıyor');
    send(a, server);
    assert.deepEqual([a.session.game, a.session.sold.length], [null, 4]);
    a.session.open(a.session.offers()[1]!);
    send(a, server);
    send(b, server);
    assert.equal(b.session.game!.phase, 'end', 'açık satış sayfasının altından şehir çekilmiyor');
    b.session.leave();
    send(b, server);
    assert.deepEqual(b.session.game, a.session.game);
  });

  test('gönderim yoldayken oynanan hamle kaybolmuyor', () => {
    const { a, b, server } = pair();
    b.idle(2);
    send(b, server);
    const out = a.session.outbox()!;
    a.idle(3);
    const { game } = a.session;
    a.session.settle(out.batch, server.take(out, a.now));
    assert.deepEqual(a.session.game, game);
    assert.equal(a.session.unsent, true);
    send(a, server);
    assert.deepEqual(server.row!.draft!.moves, JSON.parse(a.disk.text!).moves);
  });
});

describe('haftanın hakkı', () => {
  test('holdingdeki yarım şehir yerinde; iki şehir arasında gidip geliniyor, yenileme ikisini de koruyor', () => {
    const phone = seller();
    const { session } = phone;
    session.open(session.offers()[0]!);
    phone.idle(4);
    const half = session.game;
    session.startRun(RUN);
    assert.deepEqual([session.seat, session.game], ['run', newGame(weekCity(RUN.week))]);
    phone.idle(6);
    const run = session.game;
    session.sit('holding');
    assert.equal(session.game, half);
    phone.idle(1);
    session.sit('run');
    assert.equal(session.game, run);
    const back = phone.open();
    assert.deepEqual([back.seat, back.game], ['run', run]);
    assert.equal(back.run!.moves.length, 6);
    back.sit('holding');
    assert.deepEqual(back.game!.setup, half!.setup);
    // Aynı günün hakkı yeniden başlatılınca hamleler duruyor.
    back.startRun(RUN);
    assert.deepEqual(back.game, run);
  });

  test('biten hak haritaya, sermayeye ve günlüğe bir şey yazmıyor', () => {
    const phone = seller();
    const { session } = phone;
    session.join('hesap-1');
    const { capital, cities, owed } = session.holding;
    session.startRun(RUN);
    phone.idle();
    assert.equal(session.game!.phase, 'end');
    assert.deepEqual([session.holding.capital, session.holding.cities, session.holding.owed, kinds(session), session.run!.sent], [capital, cities, owed, [], false]);
    session.sentRun();
    assert.equal(phone.open().run!.sent, true);
    phone.session.dropRun();
    assert.deepEqual([phone.session.run, phone.session.seat, phone.session.game], [null, 'holding', null]);
  });

  test('gün bitince hamle geçmiyor; hak bırakılınca holding yerinde', () => {
    const phone = seller();
    const { session } = phone;
    session.open(session.offers()[0]!);
    const half = session.game;
    session.startRun(RUN);
    phone.idle(3);
    phone.now = RUN.ends;
    assert.deepEqual(session.play(step(session.game!)), { ok: false, reason: 'day' });
    session.dropRun();
    assert.deepEqual([session.game, session.seat], [half, 'holding']);
    assert.ok(session.play(step(session.game!)).ok, 'holdingdeki şehrin saati yok');
  });

  test('baştan başlamak, atlamak ve ayrılmak hakta bir şey yapmıyor; hakkı olmayan oturmuyor', () => {
    const phone = new Phone(NOW);
    const { session } = phone;
    session.sit('run');
    assert.equal(session.seat, 'holding');
    session.startRun(RUN);
    phone.idle(3);
    const { game } = session;
    session.restart();
    session.skip();
    session.leave();
    assert.equal(session.game, game);
    session.sit('holding');
    assert.equal(session.game!.city.kind, 'first');
  });

  test('yeni günün hakkı baştan', () => {
    const phone = seller();
    phone.session.startRun(RUN);
    phone.idle();
    phone.now = RUN.ends + HOUR;
    phone.session.startRun({ ...RUN, day: '2027-01-07', ends: RUN.ends + 24 * HOUR });
    assert.deepEqual([phone.session.run!.moves, phone.session.run!.sent, phone.session.game!.day], [[], false, 1]);
  });
});
