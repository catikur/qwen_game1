/** Oturum: kayıt, hamle, şehirden şehre geçiş. Disk sahte; ekran yok. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_IDS, FAMILY_IDS, FIRST_CITY, HOLDING, MASTER_IDS, NEWS_IDS, OPENING_IDS, PLAN_IDS, RIVAL_IDS, RULE_IDS, SPECIAL_IDS, cityOf, dividend, newGame, saleCapital, type Holding } from '@capital/lite2-model';
import { Session, type Disk } from '../src/session';
import { FakeDisk, HOUR, Phone, step } from './fake';
import old from './eski-kayit.json';
import old124 from './eski-kayit-124.json';
import old125 from './eski-kayit-125.json';

/** Testin saati: elle ilerliyor. */
let now = Date.UTC(2027, 0, 1);
const open = (disk: Disk = new FakeDisk(), root = 12345): Session => new Session(disk, () => root, () => now);
/** Kart oynamadan şehrin sonuna. */
function finish(session: Session): void {
  while (session.game!.phase !== 'end') assert.ok(session.play(step(session.game!)).ok);
}

test('dil: yeni oyuncuda cihazınki, dilsiz eski kayıtta Türkçe, seçilen dil saklanıyor', () => {
  const disk = new FakeDisk();
  const session = open(disk);
  assert.equal(session.settings.lang, null);
  assert.ok(session.play(['place', 0, 7]).ok);
  assert.equal(open(disk).settings.lang, null, 'oynamak dili seçmek değil');
  session.set({ lang: 'de' });
  assert.equal(open(disk).settings.lang, 'de');
  assert.equal(open(new FakeDisk(JSON.stringify(old.save))).settings.lang, 'tr', 'Türkçe oynanmış kayıt');
  const saved = JSON.parse(disk.read()!);
  assert.equal(open(new FakeDisk(JSON.stringify({ ...saved, settings: { ...saved.settings, lang: 'xx' } }))).settings.lang, 'tr');
});

describe('kayıt', () => {
  test('ilk açılış: ilk şehir, birinci sırada', () => {
    const session = open();
    assert.deepEqual(session.game, newGame(FIRST_CITY));
    assert.deepEqual([session.no, session.sold.length], [1, 0]);
  });

  test('her hamle anında diske yazılıyor; yeni oturum aynı yerden sürüyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    const out = session.play(['place', 0, 7]);
    assert.ok(out.ok && out.before.tiles[7] === null && out.after.tiles[7]);
    assert.deepEqual(open(disk).game, session.game);
    const writes = disk.writes;
    assert.deepEqual(session.play(['place', 0, 8]), { ok: false, reason: 'phase' });
    assert.equal(disk.writes, writes, 'geri çevrilen hamle yazılmıyor');
  });

  test('dört aileli günlerden kalan kayıt (Tur 123) aynı elle, aynı kasayla sürüyor', () => {
    const session = open(new FakeDisk(JSON.stringify(old.save)));
    const { day, part, cash, hand, tiles, moves } = session.game!;
    assert.deepEqual({ day, part, cash, hand, tiles, moves }, old.game);
    finish(session);
    session.leave();
    assert.deepEqual([session.no, session.offers().length], [3, 3]);
  });

  test('Tur 124’te başlanmış şehir yeni içerikle değişmiyor: aynı rakip, gazete, plan ve kasa; sıradaki şehir yeni baskı', () => {
    const session = open(new FakeDisk(JSON.stringify(old124.save)));
    const { day, part, phase, cash, hand, tiles, moves, paper, plans, rival, city } = session.game!;
    assert.deepEqual({ day, part, phase, cash, hand, tiles, moves, paper, plans, next: rival.next[0], rival: city.rival, rules: city.rules }, old124.game);
    finish(session);
    session.leave();
    const offer = session.offers()[0]!;
    assert.ok(session.open(offer));
    assert.equal(session.game!.setup.edition, 3);
    assert.deepEqual(session.game!.city, cityOf(offer), 'aday listesindeki rakip ve kural açılan şehirde de aynı');
  });

  // Eski sürüm yeni rakibi ve kuralı tanımıyor: kendi sürümüyle yazsaydık açık kalmış sekmesi şehri bozuk sanıp silerdi. Büyüğüne dokunmuyor.
  test('kayıt 6 diye yazılıyor; eskisi açılınca hamleleriyle 6 oluyor', () => {
    const disk = new FakeDisk(JSON.stringify(old.save));
    const session = open(disk);
    assert.equal(session.trouble, null);
    session.set({ sound: 1 });
    const now = JSON.parse(disk.text!);
    assert.deepEqual([now.v, now.setup, now.moves], [6, old.save.setup, old.save.moves]);
    assert.deepEqual(open(disk).game, session.game);
    // Deste, usta ya da kural eklenince sürüm de artmalı: buradaki sayılar değişiyorsa `VERSION`'ı artır.
    assert.deepEqual([FAMILY_IDS, SPECIAL_IDS, MASTER_IDS, RULE_IDS, RIVAL_IDS, NEWS_IDS, PLAN_IDS, OPENING_IDS, EVENT_IDS].map((list) => list.length), [8, 8, 16, 12, 6, 24, 8, 21, 8]);
  });

  test('kaydın adımı her yazışta artıyor, yeniden açılınca ve saat geri alınınca da: telefon hangi kopyanın ileride olduğunu bundan anlıyor', () => {
    const phone = new Phone(Date.UTC(2027, 0, 4, 9));
    const step = (): number => (JSON.parse(phone.disk.text!) as { step: number }).step;
    phone.idle(2);
    assert.equal(step(), 2);
    phone.now -= 5 * HOUR;
    phone.open();
    phone.idle(1);
    assert.equal(step(), 3);
    phone.disk.text = phone.disk.text!.replace('"step":3', '"step":"x"');
    phone.open();
    phone.idle(1);
    assert.equal(step(), 1, 'okunamayan adım baştan');
  });

  test('bozuk kayıt ilk şehri açıyor', () => {
    const good = new FakeDisk();
    open(good).play(['place', 0, 7]);
    const save = JSON.parse(good.text!) as Record<string, unknown>;
    for (const text of ['{', 'null', '[]', '"x"', JSON.stringify({ ...save, v: 9 }), JSON.stringify({ ...save, setup: { ...FIRST_CITY, seed: 'x' } })]) {
      assert.deepEqual(open(new FakeDisk(text)).game, newGame(FIRST_CITY), text.slice(0, 60));
    }
    // Oyuncunun tohumu, ayar ya da satış listesi bozuksa şehir korunuyor.
    assert.ok(open(new FakeDisk(JSON.stringify({ ...save, root: 'x' }))).game!.tiles[7]);
    const odd = open(new FakeDisk(JSON.stringify({ ...save, settings: { sound: 99, text: 'x' }, holding: { cities: [{ no: 1 }, 5], capital: -3 } })));
    assert.ok(odd.game!.tiles[7]);
    assert.deepEqual([odd.settings, odd.sold, odd.holding.capital], [{ sound: 2, text: 0, calm: false, buzz: true, palette: false, notices: null, lang: 'tr' }, [], 0]);
  });

  test('yalnız şehri okunamayan kayıt: satışlar, ayarlar ve oyuncunun tohumu duruyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    finish(session);
    session.set({ sound: 0, text: 2 });
    const save = JSON.parse(disk.text!) as Record<string, unknown>;
    const next = new FakeDisk(JSON.stringify({ ...save, setup: { ...FIRST_CITY, seed: 'x' } }));
    const back = open(next, 999);
    assert.deepEqual([back.game, back.no, back.sold.length, back.settings.text], [null, 2, 1, 2], 'sıradaki şehrin seçimi');
    back.open(back.offers()[0]!);
    assert.equal(open(next).sold.length, 1);
    assert.equal((JSON.parse(next.text!) as { root: number }).root, 12345);
    // Tohumu bozuksa yalnız o yenileniyor.
    const seedless = open(new FakeDisk(JSON.stringify({ ...save, root: 'x' })), 999);
    assert.deepEqual([seedless.sold.length, seedless.settings.sound, seedless.game!.phase], [1, 0, 'end']);
  });

  test('daha yeni sürümün kaydına dokunulmuyor: oyun bellekte sürüyor ve bunu söylüyor', () => {
    const text = JSON.stringify({ v: 99, kasa: 'yeni sürümün' });
    const disk = new FakeDisk(text);
    const session = open(disk);
    assert.equal(session.trouble, 'newer');
    assert.ok(session.play(['place', 0, 7]).ok);
    session.set({ sound: 0 });
    session.skip();
    assert.equal(disk.text, text);
    // Açık duran eski sekme: yenisi yazınca o da susuyor.
    const shared = new FakeDisk();
    const old = open(shared);
    old.play(['place', 0, 7]);
    shared.text = text;
    assert.deepEqual(old.play(['next']), { ok: false, reason: 'stale' });
    old.play(['place', 0, 7]);
    assert.deepEqual([shared.text, old.trouble], [text, 'newer']);
  });

  test('ortasında artık geçmeyen hamle olan günlük: ondan öncesi korunuyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    session.play(['place', 0, 7]);
    const before = session.game;
    session.play(['next']);
    const save = JSON.parse(disk.text!) as { moves: unknown[] };
    save.moves.splice(1, 0, ['place', 0, 7]);
    const next = open(new FakeDisk(JSON.stringify(save)));
    assert.deepEqual(next.game, before);
    assert.ok(next.play(['next']).ok);
    // Oynatılamayacak kadar uzun günlük: şehir baştan, hamleler de baştan (ikisi ayrışmıyor).
    const long = new FakeDisk(JSON.stringify({ ...save, moves: Array(601).fill(['pass']) }));
    assert.ok(open(long).play(['place', 0, 7]).ok);
    assert.ok(open(long).game!.tiles[7]);
  });

  test('disk yazmıyorsa oyun bellekte sürüyor', () => {
    const disk = new FakeDisk();
    disk.full = true;
    const session = open(disk);
    assert.ok(session.play(['place', 0, 7]).ok);
    assert.ok(session.play(['next']).ok);
    assert.equal(session.game!.part, 1);
    assert.equal(session.trouble, 'disk');
    disk.full = false;
    session.play(['pass']);
    assert.equal(session.trouble, null, 'yer açılınca yeniden yazıyor');
  });
});

describe('iki sekme', () => {
  test('eski sekmenin hamlesi yeni kaydı ezmiyor: önce ötekinin durumunu alıyor', () => {
    const disk = new FakeDisk();
    const a = open(disk);
    const b = open(disk);
    assert.ok(a.play(['place', 0, 7]).ok);
    assert.deepEqual(b.play(['place', 1, 3]), { ok: false, reason: 'stale' });
    assert.deepEqual(b.game, a.game);
    assert.ok(b.play(['next']).ok);
    a.reload();
    assert.deepEqual(a.game, b.game);
  });

  test('ayar değiştirmek ve şehir açmak da ötekinin hamlesini silmiyor', () => {
    const disk = new FakeDisk();
    const a = open(disk);
    const b = open(disk);
    a.play(['place', 0, 7]);
    b.set({ sound: 0 });
    assert.ok(open(disk).game!.tiles[7]);
    assert.equal(open(disk).settings.sound, 0);
  });
});

describe('şehirden şehre', () => {
  test('satılan şehir bir kez yazılıyor, yeniden açılınca iki kez değil', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    finish(session);
    assert.equal(session.sold.length, 1);
    const { look, ...city } = session.sold[0]!;
    assert.deepEqual({ ...city, rival: 0 }, { no: 1, name: session.game!.city.name, value: 190, rival: 0, stars: 1, size: 'town' });
    assert.equal(look.length > 0, true);
    assert.equal(open(disk).sold.length, 1);
    assert.equal(open(disk).game!.phase, 'end', 'satış sayfası yeniden açılabiliyor');
  });

  test('ilk şehirden sonra ikinci sıra: üç aday, yenilemeyle değişmiyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    finish(session);
    session.leave();
    assert.deepEqual([session.game, session.no], [null, 2]);
    const offers = session.offers();
    assert.equal(offers.length, 3);
    assert.deepEqual(open(disk).offers(), offers);
    session.open(offers[1]!);
    assert.deepEqual(session.game!.city, cityOf(offers[1]!));
    assert.equal(session.game!.setup.no, 2);
    assert.deepEqual(open(disk).game, session.game);
  });

  test('başka oyuncunun adayları başka', () => {
    const list = [1, 2, 3].map((root) => {
      const session = open(new FakeDisk(), root);
      session.skip();
      return JSON.stringify(session.offers());
    });
    assert.equal(new Set(list).size, 3);
  });

  test('Atla: ilk şehir satılmadan aday seçimine; deste başlangıçtaki üç aileden', () => {
    const session = open();
    session.play(['place', 0, 7]);
    session.skip();
    assert.deepEqual([session.game, session.no, session.sold.length], [null, 1, 0]);
    for (const setup of session.offers()) assert.deepEqual([...cityOf(setup).families].sort(), ['bread', 'coffee', 'fashion']);
  });

  test('bitmemiş şehirden aday seçimine geçilmiyor; baştan başlamak aynı şehri sıfırlıyor', () => {
    const session = open();
    session.play(['place', 0, 7]);
    session.leave();
    assert.ok(session.game!.tiles[7], 'leave yalnız satılan şehirde');
    session.restart();
    assert.deepEqual(session.game, newGame(FIRST_CITY));
    finish(session);
    session.restart();
    assert.equal(session.game!.phase, 'end', 'satılmış şehir geri alınmıyor');
  });

  test('ayar kaydediliyor ve dinleyene haber veriliyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    let calls = 0;
    const stop = session.subscribe(() => (calls += 1));
    session.set({ sound: 0, calm: true, palette: true, notices: false });
    stop();
    session.set({ text: 2 });
    assert.equal(calls, 1);
    assert.deepEqual(open(disk).settings, { sound: 0, text: 2, calm: true, buzz: true, palette: true, notices: false, lang: null });
    session.set({ buzz: false });
    assert.equal(open(disk).settings.buzz, false);
  });
});

describe('holding', () => {
  /** İlk şehri satmış, aday seçimindeki oyuncu. */
  const sold = (disk: Disk = new FakeDisk()): Session => {
    const session = open(disk);
    finish(session);
    session.leave();
    return session;
  };
  const rate = (h: Holding): number => h.cities.reduce((sum, city) => sum + dividend(city), 0);

  test('Tur 125 kaydı: şehrin ortası aynı kasayla sürüyor, satışlar haritada, karşılığı sermaye hazır', () => {
    const disk = new FakeDisk(JSON.stringify(old125.save));
    const session = open(disk);
    const { day, part, phase, cash, hand, tiles, moves, paper, plans, rival, city } = session.game!;
    const { name, rules, rival: flag, ...rest } = old125.game;
    assert.deepEqual({ day, part, phase, cash, hand, tiles, moves, paper, plans }, rest);
    assert.deepEqual([city.name, city.rules, rival], [name, rules, flag]);
    const { holding } = session;
    assert.deepEqual(holding.cities.map(({ no, value, stars, size, look }) => ({ no, value, stars, size, look })), old125.save.sold.map(({ no, value, stars }) => ({ no, value, stars, size: 'town', look: '' })));
    assert.deepEqual([holding.capital, holding.owed, session.pending().amount], [3 * saleCapital('town', 3), 3, 0]);
    // Bir kez yazıldıktan sonra sermaye ikinci kez verilmiyor.
    session.set({ sound: 0 });
    assert.equal(open(disk).holding.capital, holding.capital);
    finish(session);
    session.leave();
    assert.deepEqual([session.no, session.sold.length, session.sold[3]!.look.length > 0], [5, 4, true]);
    assert.ok(session.openUp('leather'));
    assert.equal(open(disk).holding.opened[0], 'leather');
  });

  test('satış sermayeye, haritaya ve usta borcuna yazılıyor; sayfa o an kapansa da usta seçimi duruyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    finish(session);
    const again = open(disk);
    assert.equal(again.game!.phase, 'end');
    assert.deepEqual([again.holding.capital, again.holding.owed, again.hires().length], [saleCapital('town', 1), 1, 3]);
    assert.deepEqual(again.hires(), session.hires());
    again.leave();
    const [first, second] = open(disk).hires();
    assert.ok(again.hire(second!));
    assert.equal(again.hire(first!), false, 'bir satışa bir usta');
    assert.deepEqual([open(disk).holding.masters, open(disk).hires()], [[second], []]);
  });

  test('kâr payı gerçek saatle birikiyor, 24 saatte duruyor, bir kez toplanıyor', () => {
    const disk = new FakeDisk();
    const session = sold(disk);
    const { capital } = session.holding;
    now += 3 * HOUR;
    assert.equal(session.pending().amount, 3 * rate(session.holding));
    now += 60 * HOUR;
    assert.deepEqual(session.pending(), { amount: 24 * rate(session.holding), full: 1 });
    assert.equal(session.collect(), 24 * rate(session.holding));
    assert.equal(session.collect(), 0);
    assert.equal(open(disk).holding.capital, capital + 24 * rate(session.holding));
  });

  test('öbür sekmede toplanan kâr payı ikinci kez toplanamıyor; harcanan sermaye de geri gelmiyor', () => {
    const disk = new FakeDisk();
    const a = sold(disk);
    const b = open(disk);
    now += 10 * HOUR;
    const got = a.collect();
    assert.ok(got > 0);
    assert.equal(b.collect(), 0);
    assert.equal(b.holding.capital, a.holding.capital);
    assert.ok(a.openUp('leather'));
    // Açık kalan sekme gizlenirken eski sermayeyi geri yazmıyor.
    b.touch();
    assert.deepEqual([b.holding.opened, open(disk).holding.capital], [['leather'], a.holding.capital]);
  });

  test('saat geri ya da çok ileri alınınca sayılar sağlam', () => {
    const disk = new FakeDisk();
    const session = sold(disk);
    const start = now;
    const { capital } = session.holding;
    for (const at of [start - 400 * 24 * HOUR, start + 9000 * 24 * HOUR, start - HOUR, 0, start]) {
      now = at;
      session.back();
      const { amount, full } = open(disk).pending();
      assert.ok(amount >= 0 && amount <= 24 * rate(session.holding) && full >= 0 && full <= 1, `${at}: ${amount} ${full}`);
    }
    now = start;
    assert.ok(open(disk).holding.capital === capital);
  });

  test('dört saatten uzun ayrılıktan sonra olay geliyor; seçim birikeni de alıyor', () => {
    const disk = new FakeDisk();
    const session = sold(disk);
    session.touch();
    now += 3 * HOUR;
    session.back();
    assert.equal(session.holding.event, null);
    session.touch();
    now += 5 * HOUR;
    assert.ok(open(disk).holding.event, 'yeni açılışta');
    session.back();
    const { capital, event } = session.holding;
    assert.deepEqual(open(disk).holding.event, event, 'yenilemeyle değişmiyor');
    const due = session.pending().amount;
    assert.ok(due > 0 && session.answer(0));
    assert.deepEqual([session.holding.event, session.pending().amount, session.holding.capital], [null, 0, capital + due + HOLDING.event.min]);
    assert.equal(session.answer(0), false);
    assert.equal(open(disk).holding.event, null);
  });

  test('yardım sıradaki şehre gidiyor; takım ancak eldeki ustalardan', () => {
    const disk = new FakeDisk();
    const session = sold(disk);
    session.touch();
    now += 5 * HOUR;
    session.back();
    session.answer(1);
    const help = session.holding.help!;
    assert.ok(help);
    const [setup] = session.offers();
    const [master] = session.hires();
    assert.equal(session.open(setup!, [master!]), false, 'daha tutulmamış usta');
    assert.equal(session.game, null);
    session.hire(master!);
    assert.ok(session.open(setup!, [master!]));
    assert.deepEqual([session.game!.setup.help, session.game!.setup.masters, session.holding.help], [help, [master], null]);
    assert.deepEqual(open(disk).game, session.game);
  });

  test('açılan aile hemen adaylara giriyor; parası yetmeyen ya da kilitli açılım bir şey değiştirmiyor', () => {
    const session = sold();
    const before = JSON.stringify(session.offers());
    assert.equal(session.openUp('spec-leather'), false, 'önce ailesi');
    assert.ok(session.openUp('leather'));
    assert.notEqual(JSON.stringify(session.offers()), before);
    assert.ok(session.offers().some((setup) => cityOf(setup).families.includes('leather')));
    assert.equal(session.openUp('tech'), false, 'sermaye yetmiyor');
    assert.deepEqual(session.holding.opened, ['leather']);
  });

  test('öbür sekmenin yalnız saati yazması bu sekmenin şehrini baştan kurdurmuyor', () => {
    const disk = new FakeDisk();
    const a = open(disk);
    a.play(['place', 0, 7]);
    const b = open(disk);
    const { game } = a;
    now += HOUR;
    b.touch();
    a.reload();
    assert.equal(a.game, game);
  });

  test('holdingi bozuk kayıt: şehir ve sağlam alanlar duruyor', () => {
    const disk = new FakeDisk();
    const session = sold(disk);
    session.openUp('leather');
    session.open(session.offers()[0]!);
    const save = JSON.parse(disk.text!);
    const odd = open(new FakeDisk(JSON.stringify({ ...save, holding: { ...save.holding, capital: 'çok', since: null, masters: ['x'] } })));
    assert.deepEqual([odd.holding.capital, odd.holding.opened, odd.sold.length, odd.game!.setup], [0, ['leather'], 1, session.game!.setup]);
    const none = open(new FakeDisk(JSON.stringify({ ...save, holding: 7 })));
    assert.deepEqual([none.sold.length, none.game!.setup], [0, session.game!.setup]);
  });
});
