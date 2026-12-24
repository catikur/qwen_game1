/** Oturum: kayıt, hamle, şehirden şehre geçiş. Disk sahte; ekran yok. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY_IDS, FIRST_CITY, MASTER_IDS, NEWS_IDS, PLAN_IDS, RIVAL_IDS, RULE_IDS, SPECIAL_IDS, newGame, type Game, type Move } from '@capital/lite2-model';
import { Session, type Disk } from '../src/session';
import old from './eski-kayit.json';
import old124 from './eski-kayit-124.json';

class FakeDisk implements Disk {
  full = false;
  writes = 0;
  constructor(public text: string | null = null) {}
  read(): string | null {
    return this.text;
  }
  write(text: string): boolean {
    if (this.full) return false;
    this.writes += 1;
    this.text = text;
    return true;
  }
}
const open = (disk: Disk = new FakeDisk(), root = 12345): Session => new Session(disk, () => root);
const step = (g: Game): Move => (g.phase === 'paper' ? ['ready', 0] : g.phase === 'card' ? ['pass'] : g.phase === 'done' ? ['next'] : ['sleep', 0]);
/** Kart oynamadan şehrin sonuna. */
function finish(session: Session): void {
  while (session.game!.phase !== 'end') assert.ok(session.play(step(session.game!)).ok);
}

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
    assert.deepEqual([session.no, session.offers().length], [3, 3], 'sonraki şehirler sekiz aileden');
  });

  test('Tur 124’te başlanmış şehir yeni içerikle değişmiyor: aynı rakip, gazete, plan ve kasa; sıradaki şehir yeni baskı', () => {
    const session = open(new FakeDisk(JSON.stringify(old124.save)));
    const { day, part, phase, cash, hand, tiles, moves, paper, plans, rival, city } = session.game!;
    assert.deepEqual({ day, part, phase, cash, hand, tiles, moves, paper, plans, next: rival.next[0], rival: city.rival, rules: city.rules }, old124.game);
    finish(session);
    session.leave();
    const offer = session.offers()[0]!;
    session.open(offer);
    assert.equal(session.game!.setup.edition, 2);
    assert.deepEqual(session.game!.city, offer, 'aday listesindeki rakip ve kural açılan şehirde de aynı');
  });

  // Eski sürüm yeni rakibi ve kuralı tanımıyor: kendi sürümüyle yazsaydık açık kalmış sekmesi şehri bozuk sanıp silerdi. Büyüğüne dokunmuyor.
  test('kayıt 3 diye yazılıyor; eskisi açılınca hamleleriyle 3 oluyor', () => {
    const disk = new FakeDisk(JSON.stringify(old.save));
    const session = open(disk);
    assert.equal(session.trouble, null);
    session.set({ sound: 1 });
    const now = JSON.parse(disk.text!);
    assert.deepEqual([now.v, now.setup, now.moves], [3, old.save.setup, old.save.moves]);
    assert.deepEqual(open(disk).game, session.game);
    // Deste, usta ya da kural eklenince sürüm de artmalı: buradaki sayılar değişiyorsa `VERSION`'ı artır.
    assert.deepEqual([FAMILY_IDS.length, SPECIAL_IDS.length, MASTER_IDS.length, RULE_IDS.length, RIVAL_IDS.length, NEWS_IDS.length, PLAN_IDS.length], [8, 8, 8, 12, 6, 24, 8]);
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
    const odd = open(new FakeDisk(JSON.stringify({ ...save, settings: { sound: 99, text: 'x' }, sold: [{ no: 1 }, 5] })));
    assert.ok(odd.game!.tiles[7]);
    assert.deepEqual([odd.settings, odd.sold], [{ sound: 2, text: 0, calm: false, buzz: true }, []]);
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
    assert.deepEqual({ ...session.sold[0]!, rival: 0 }, { no: 1, name: session.game!.city.name, value: 190, rival: 0, stars: 1 });
    assert.equal(open(disk).sold.length, 1);
    assert.equal(open(disk).game!.phase, 'end', 'satış sayfası yeniden açılabiliyor');
  });

  test('ilk şehirden sonra ikinci sıra: üç aday, sekiz aileden, yenilemeyle değişmiyor', () => {
    const disk = new FakeDisk();
    const session = open(disk);
    finish(session);
    session.leave();
    assert.deepEqual([session.game, session.no], [null, 2]);
    const offers = session.offers();
    assert.equal(offers.length, 3);
    assert.deepEqual(open(disk).offers(), offers);
    session.open(offers[1]!);
    assert.deepEqual(session.game!.city, offers[1]);
    assert.equal(session.game!.setup.no, 2);
    assert.deepEqual(open(disk).game, session.game);
    const pools = Array.from({ length: 30 }, (_, root) => {
      const other = open(new FakeDisk(), root);
      finish(other);
      other.leave();
      return other.offers().flatMap((city) => city.families);
    }).flat();
    assert.equal(new Set(pools).size, 8);
    const rivals = Array.from({ length: 30 }, (_, root) => {
      const other = open(new FakeDisk(), root);
      other.skip();
      return other.offers().map((city) => city.rival);
    }).flat();
    assert.equal(new Set(rivals).size, RIVAL_IDS.length, 'ilk şehri atlayan da altı rakiple karşılaşıyor');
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
    for (const city of session.offers()) assert.deepEqual([...city.families].sort(), ['bread', 'coffee', 'fashion']);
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
    session.set({ sound: 0, calm: true });
    stop();
    session.set({ text: 2 });
    assert.equal(calls, 1);
    assert.deepEqual(open(disk).settings, { sound: 0, text: 2, calm: true, buzz: true });
    session.set({ buzz: false });
    assert.equal(open(disk).settings.buzz, false);
  });
});
