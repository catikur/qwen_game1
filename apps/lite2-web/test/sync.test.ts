/**
 * Oyunun sunucuyla konuşması (Tur 128): gerçek sunucu kodu, bellekte veritabanı,
 * sahte ağ ve saat. Canlı sunucuya gidilmiyor.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LITE2_MODEL, WEEK, newGame, weekCity } from '@capital/lite2-model';
import { handle, type Options } from '../../../packages/lite-league/src/app';
import type { Db } from '../../../packages/lite-league/src/db';
import { memoryDb } from '../../../packages/lite-league/test/sqlite';
import { Api, Fail } from '../src/league/api';
import { Sync, type Timer } from '../src/league/sync';
import { FakeDisk, HOUR, Phone, idleMoves } from './fake';

/** 2027-W01'in çarşambası, öğlen. */
const NOW = Date.UTC(2027, 0, 6, 12);
const DAY = 24 * HOUR;
const newer = { ...LITE2_MODEL, version: LITE2_MODEL.version + 1 };

/** Sunucu ve ağ: kapanabiliyor, yanıtı yutabiliyor. */
class Net {
  db: Db = memoryDb();
  options: Options = { city: { open: true } };
  now = NOW;
  down = false;
  /** Bu yola giden sıradaki isteğin yanıtı kayboluyor (iş yapılmış). */
  lose = '';
  /** Sunucuya varan isteğin ardından, yanıttan önce. */
  between: ((path: string) => Promise<void> | void) | null = null;
  log: string[] = [];
  bodies: Record<string, unknown>[] = [];
  fetch: typeof fetch = async (input, init) => {
    if (this.down) throw new TypeError('ağ yok');
    const request = new Request(String(input), init);
    const path = `${request.method} ${new URL(request.url).pathname}`;
    this.log.push(path);
    if (init?.body) this.bodies.push(JSON.parse(String(init.body)));
    const response = await handle(request, this.db, this.now, this.options);
    const { between } = this;
    this.between = null;
    await between?.(path);
    if (this.lose && path.endsWith(this.lose)) {
      this.lose = '';
      throw new TypeError('yanıt kayboldu');
    }
    return response;
  };
  count = (path: string): number => this.log.filter((one) => one === path).length;
}

class FakeTimer implements Timer {
  due: { fn: () => void; ms: number }[] = [];
  set(fn: () => void, ms: number): unknown {
    const one = { fn, ms };
    this.due.push(one);
    return one;
  }
  clear(one: unknown): void {
    this.due = this.due.filter((other) => other !== one);
  }
  /** Bekleyenlerin süresi. */
  get waits(): number[] {
    return this.due.map(({ ms }) => ms);
  }
}

class Device extends Phone {
  keys = new FakeDisk();
  timer = new FakeTimer();
  api!: Api;
  sync!: Sync;
  constructor(readonly net: Net, root = 12345) {
    super(NOW, root);
    this.start();
  }
  start(): void {
    this.api = new Api('https://lig.test', { read: () => this.keys.text, write: (text) => void (this.keys.text = text) }, this.net.fetch);
    this.sync = new Sync(this.api, this.session, () => this.now, this.timer);
  }
  /** Sayfa yenileniyor. */
  reload(): void {
    this.sync.stop();
    this.timer.due = [];
    this.open();
    this.start();
  }
  /** Bekleyen işi şimdi yapıyor. */
  async wait(): Promise<void> {
    const due = this.timer.due.splice(0);
    for (const { fn } of due) fn();
    await this.sync.idle();
  }
  cities(n: number): this {
    for (let k = 0; k < n; k++) this.city();
    return this;
  }
  /** Üç şehir satmış, adı olan oyuncu. */
  static async player(net: Net, name = 'Atilla', root = 12345): Promise<Device> {
    const one = new Device(net, root).cities(3);
    assert.equal(await one.sync.rename(name), null);
    return one;
  }
}
const at = (net: Net, ms: number, ...devices: Device[]): void => {
  net.now = ms;
  for (const one of devices) one.now = ms;
};
const row = (net: Net) => net.db.all<{ stars: number; sold: number; state: string; draft: string | null }>('SELECT stars, sold, state, draft FROM city_holdings');
const kind = (fail: Fail | null): string | null => fail && `${fail.kind}:${fail.code}`;

describe('eşitleme', () => {
  test('ilk satıştan önce hesap açılmıyor; sonra sessizce açılıyor, holding gidiyor', async () => {
    const net = new Net();
    const a = new Device(net);
    await a.sync.push();
    a.idle(4);
    await a.wait();
    assert.deepEqual([net.log, a.api.account, a.timer.waits], [[], null, []]);
    a.city();
    assert.equal(a.timer.waits.length, 1, 'satış gönderimi kuruyor');
    await a.wait();
    assert.deepEqual(net.log, ['POST /v2/players', 'POST /v2/sync']);
    assert.deepEqual([a.session.link!.id, a.session.unsent, (await row(net))[0]!.sold], [a.api.account!.id, false, 1]);
    // İkinci şehirden sonra yalnız günlük.
    a.city();
    await a.wait();
    const last = net.bodies.at(-1)!;
    assert.deepEqual([last.start, (last.ops as unknown[]).length, net.log.length], [undefined, 1, 3]);
    assert.equal((await row(net))[0]!.sold, 2);
    // Yenilenen sayfa aynı hesapla.
    a.reload();
    await a.sync.push();
    assert.equal(net.count('POST /v2/players'), 1);
  });

  test('her hamlede istek yok: yarım şehir, istenince ya da sıradaki gönderimle gidiyor', async () => {
    const net = new Net();
    const a = new Device(net).cities(1);
    await a.wait();
    a.session.open(a.session.offers()[0]!);
    a.idle(6);
    assert.deepEqual(a.timer.waits, []);
    await a.sync.push();
    assert.equal(JSON.parse((await row(net))[0]!.draft!).moves.length, 6);
  });

  test('ağ yokken 4, 15, 60 saniye, sonra 5 dakikada bir; gelince hepsi gidiyor', async () => {
    const net = new Net();
    const a = new Device(net).cities(1);
    await a.wait();
    net.down = true;
    a.city();
    a.city();
    const waits: number[] = [];
    for (let n = 0; n < 6; n++) {
      await a.wait();
      waits.push(...a.timer.waits);
      assert.equal(a.sync.state.trouble, 'offline');
    }
    assert.deepEqual(waits, [4, 15, 60, 300, 300, 300].map((s) => s * 1000));
    net.down = false;
    await a.sync.push();
    assert.deepEqual([(await row(net))[0]!.sold, a.sync.state.trouble, a.timer.waits], [3, null, []]);
  });

  test('sunucu oyundan eskiyken ya da ligi kapalıyken günlük duruyor, yetişince gidiyor; oyun eskiyken söylüyor', async () => {
    const net = new Net();
    const a = new Device(net).cities(1);
    await a.wait();
    a.city();
    for (const [options, trouble] of [
      [{ city: { open: true, model: { ...LITE2_MODEL, fingerprint: '0123456789abcdef' } } }, 'server'],
      [{ city: { open: false } }, 'server'],
      [{ city: { open: true, model: newer } }, 'client'],
    ] as const) {
      net.options = options;
      await a.sync.push();
      assert.deepEqual([a.sync.state.trouble, a.session.link!.ops.length, a.session.sold.length, (await row(net))[0]!.sold], [trouble, 1, 2, 1]);
    }
    net.options = { city: { open: true } };
    await a.wait();
    assert.deepEqual([a.sync.state.trouble, a.session.unsent, (await row(net))[0]!.sold], [null, false, 2]);
  });

  test('hesap başka cihazda silinmiş (401): holding duruyor, yeni hesaba gidiyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const { id } = a.api.account!;
    await net.db.run('DELETE FROM players WHERE id = ?', id);
    await net.db.run('DELETE FROM city_holdings');
    a.session.open(a.session.offers()[0]!);
    a.idle(3);
    const { capital } = a.session.holding;
    const { game } = a.session;
    await a.sync.push();
    assert.notEqual(a.api.account!.id, id);
    assert.deepEqual([a.session.sold.length, a.session.holding.capital, a.session.game], [3, capital, game]);
    const saved = (await row(net))[0]!;
    assert.deepEqual([saved.sold, JSON.parse(saved.draft!).moves.length], [3, 3]);
  });

  test('sunucuda holdingi olmayan hesap: başlangıç yeniden gidiyor', async () => {
    const net = new Net();
    const a = new Device(net).cities(2);
    await a.wait();
    await net.db.run('DELETE FROM city_holdings');
    a.city();
    await a.wait();
    assert.deepEqual([(await row(net))[0]!.sold, a.session.unsent], [3, false]);
  });

  test('kayıt sınırına takılan cihaz sonra yeniden deniyor; diski dolu cihaz boş yere hesap açmıyor', async () => {
    const net = new Net();
    const late = new Device(net).cities(1);
    const { fetch } = net;
    net.fetch = async () => new Response('{"error":"limit"}', { status: 429 });
    late.start();
    await late.sync.push();
    assert.deepEqual([late.sync.state.trouble, late.api.account, late.timer.waits.includes(4000)], ['offline', null, true]);
    net.fetch = fetch;
    net.log = [];
    const a = new Device(net).cities(1);
    a.disk.full = true;
    a.session.touch();
    await a.sync.push();
    assert.deepEqual(net.log, []);
  });
});

describe('iki cihaz', () => {
  async function pair(): Promise<{ net: Net; a: Device; b: Device }> {
    const net = new Net();
    const a = await Device.player(net);
    a.session.open(a.session.offers()[0]!);
    a.idle(5);
    const code = await a.sync.code();
    assert.ok(!(code instanceof Fail));
    const b = new Device(net, 777).cities(1);
    await b.wait();
    assert.equal(await b.sync.claim(code.code.toLowerCase()), null);
    return { net, a, b };
  }

  test('taşıma kodu: cihazdaki holdingin yerine hesabınki, yarım şehriyle; ad da geliyor', async () => {
    const { a, b } = await pair();
    assert.deepEqual([b.api.account!.id, b.api.account!.name], [a.api.account!.id, 'Atilla']);
    assert.deepEqual([b.session.sold, b.session.holding.capital, b.session.game], [a.session.sold, a.session.holding.capital, a.session.game]);
    assert.equal(kind(await b.sync.claim('AAAAAA')), 'refused:code');
    assert.equal(b.session.sold.length, 3, 'tutmayan kod bir şeyi değiştirmiyor');
  });

  test('sırayla ve iç içe eşitleyen iki cihazda bütün satışlar var, hiçbiri iki kez değil', async () => {
    const { net, a, b } = await pair();
    b.idle();
    b.session.leave();
    await b.wait();
    // a yarım şehrini sürdürmeden bakıyor: b satmış.
    await a.sync.push();
    assert.deepEqual([a.session.game, a.session.sold.length], [null, 4]);
    // İç içe: a'nın isteği sunucudayken b de gönderiyor.
    at(net, NOW + HOUR, a, b);
    a.city();
    b.city();
    net.between = async () => void (await b.sync.push());
    await a.sync.push();
    assert.equal((await row(net))[0]!.sold, 6);
    await a.sync.push();
    await b.sync.push();
    assert.deepEqual([a.session.sold.length, a.session.sold], [6, b.session.sold]);
    assert.equal(a.session.holding.capital, b.session.holding.capital);
  });

  test('aynı cihazda iki sekme: aynı günlük iki kez gitse de bir kez sayılıyor', async () => {
    const net = new Net();
    const a = new Device(net).cities(1);
    await a.wait();
    const b = new Device(net);
    b.disk.text = a.disk.text;
    b.keys.text = a.keys.text;
    (b as { disk: FakeDisk }).disk = a.disk;
    b.keys = a.keys;
    b.reload();
    a.city();
    await Promise.all([a.sync.push(), b.sync.push()]);
    b.session.reload();
    assert.deepEqual([(await row(net))[0]!.sold, a.session.sold.length, b.session.sold.length, net.count('POST /v2/players')], [2, 2, 2, 1]);
  });

  test('hesap silinince holding cihazda, hesap yok; kendiliğinden yenisi açılmıyor, ad verince açılıyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    assert.equal(await a.sync.erase(), null);
    assert.deepEqual([a.api.account, a.session.link, a.session.sold.length, a.sync.state.league], [null, null, 3, null]);
    assert.equal((await row(net)).length, 0);
    a.city();
    await a.wait();
    await a.sync.push();
    a.reload();
    await a.sync.push();
    assert.equal(net.count('POST /v2/players'), 1);
    assert.equal(await a.sync.rename('Yeni'), null);
    assert.deepEqual([net.count('POST /v2/players'), (await row(net))[0]!.sold, a.api.account!.name], [2, 4, 'Yeni']);
  });
});

describe('haftanın hakkı', () => {
  const end = (a: Device): void => a.idle();

  test('başla, bitir: değer sunucudan, sermaye holdinge, tablo yenileniyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const { capital } = a.session.holding;
    // Cihazın saati iki saat geri.
    a.now -= 2 * HOUR;
    await a.sync.refresh();
    assert.deepEqual([a.sync.state.league!.today, a.sync.state.league!.dayEndsAt], ['free', a.now + 12 * HOUR]);
    assert.equal(await a.sync.begin(), null);
    assert.deepEqual([a.session.seat, a.session.run!.day, a.session.run!.ends, a.session.game], ['run', '2027-01-06', a.now + 12 * HOUR, newGame(weekCity('2027-W01'))]);
    end(a);
    assert.equal(await a.sync.finish(), null);
    const { result, league } = a.sync.state;
    assert.deepEqual([result!.better, result!.rank, result!.prize, league!.today, league!.group[0]!.score], [true, 1, WEEK.prize, 'done', result!.value]);
    assert.deepEqual([a.session.run!.sent, a.session.holding.capital, a.session.sold.length], [true, capital + WEEK.prize, 3]);
    assert.equal(kind(await a.sync.begin()), 'refused:used');
  });

  test('bitirişin yanıtı kaybolunca yeniden gidiyor: hak tek, sermaye bir kez', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const { capital } = a.session.holding;
    await a.sync.begin();
    end(a);
    net.lose = '/v2/runs/finish';
    assert.equal(kind(await a.sync.finish()), 'offline:network');
    assert.deepEqual([a.session.run!.sent, a.sync.state.trouble], [false, 'offline']);
    a.reload();
    await a.sync.push();
    assert.deepEqual([a.session.run!.sent, a.session.holding.capital], [true, capital + WEEK.prize]);
    assert.equal(net.count('POST /v2/runs/finish'), 2);
    await a.sync.push();
    assert.deepEqual([net.count('POST /v2/runs/finish'), a.session.holding.capital], [2, capital + WEEK.prize]);
  });

  test('ağ yokken biten hak bağlanınca gidiyor; gün bittiyse yanıyor, holding yerinde', async () => {
    const net = new Net();
    const a = await Device.player(net);
    await a.sync.begin();
    net.down = true;
    end(a);
    assert.equal(kind(await a.sync.finish()), 'offline:network');
    net.down = false;
    await a.wait();
    assert.equal(a.session.run!.sent, true);

    at(net, NOW + DAY, a);
    assert.equal(await a.sync.begin(), null);
    net.down = true;
    end(a);
    await a.sync.finish();
    at(net, NOW + 2 * DAY, a);
    net.down = false;
    await a.wait();
    assert.deepEqual([a.session.run, a.session.seat, a.sync.state.lost, a.session.sold.length], [null, 'holding', true, 3]);
    await a.sync.refresh();
    assert.equal(a.sync.state.league!.today, 'free');
  });

  test('yarım kalan hakkın günü bitti: ağ olmasa da yanıyor, bir kez söyleniyor; gönderilmiş hakkın sayfası açıksa duruyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    a.session.open(a.session.offers()[0]!);
    const { game } = a.session;
    await a.sync.begin();
    a.idle(5);
    net.down = true;
    at(net, NOW + 11 * HOUR, a);
    a.sync.expire();
    assert.equal(a.session.run!.moves.length, 5, 'gün sürüyor');
    at(net, NOW + 12 * HOUR, a);
    a.sync.expire();
    assert.deepEqual([a.session.run, a.session.game, a.sync.state.lost], [null, game, true]);
    a.sync.seen();
    a.sync.expire();
    assert.equal(a.sync.state.lost, false);

    net.down = false;
    await a.sync.begin();
    end(a);
    await a.sync.finish();
    at(net, NOW + 2 * DAY, a);
    await a.sync.push();
    assert.equal(a.session.seat, 'run');
    a.session.sit('holding');
    await a.sync.push();
    assert.deepEqual([a.session.run, a.sync.state.lost], [null, false]);
  });

  test('adsız ve üçüncü satıştan önce başlamıyor; satışı gitmemiş oyuncu önce gönderiyor', async () => {
    const net = new Net();
    const a = new Device(net).cities(2);
    assert.equal(kind(await a.sync.begin()), 'refused:unnamed');
    await a.sync.rename('Atilla');
    assert.equal(kind(await a.sync.begin()), 'refused:locked');
    a.city();
    assert.equal(await a.sync.begin(), null);
  });

  test('sayfa açıkken hafta değişti: başlamak yeni haftanın şehrini açıyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    await a.sync.refresh();
    at(net, NOW + 7 * DAY, a);
    assert.equal(await a.sync.begin(), null);
    assert.equal(a.session.run!.week, '2027-W02');
  });

  test('yarım kalan hak: yenilemeden sonra aynı yerden; öbür cihazda bitmişse burada bırakılıyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    await a.sync.begin();
    a.idle(5);
    a.reload();
    assert.equal(await a.sync.begin(), null);
    assert.equal(a.session.run!.moves.length, 5);
    const { id, token } = a.api.account!;
    const other = new Request('https://lig.test/v2/runs/finish', {
      method: 'POST',
      headers: { authorization: `Bearer ${id}.${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: `${LITE2_MODEL.version}.${LITE2_MODEL.fingerprint}`, day: '2027-01-06', moves: [['ready', 1], ...idleMoves(newGame(weekCity('2027-W01'))).slice(1)] }),
    });
    assert.equal((await handle(other, net.db, net.now, net.options)).status, 200);
    end(a);
    assert.equal(kind(await a.sync.finish()), 'refused:used');
    assert.deepEqual([a.session.run, a.sync.state.league!.today], [null, 'done']);
  });
});

describe('ligler', () => {
  test('özel lig kur, kodla katıl, ayrıl; yıldızlar', async () => {
    const net = new Net();
    const a = await Device.player(net, 'Ayşe');
    const b = await Device.player(net, 'Bora', 9);
    assert.equal(await a.sync.create('Mahalle'), null);
    const [made] = a.sync.state.leagues!;
    assert.deepEqual([made!.name, made!.members.length], ['Mahalle', 1]);
    assert.equal(await b.sync.enter(` ${made!.code.toLowerCase()} `), null);
    assert.equal(b.sync.state.leagues![0]!.members.length, 2);
    assert.equal(kind(await b.sync.enter('YOKYOK')), 'refused:code');
    assert.equal(await b.sync.leave(made!.code), null);
    assert.deepEqual(b.sync.state.leagues, []);
    assert.equal(kind(await a.sync.rename('x')), 'refused:name');
    await a.sync.boards();
    assert.deepEqual(a.sync.state.stars!.top.map((one) => one.name).sort(), ['Ayşe', 'Bora']);
  });

  test('değişiklikler dinleyene haber veriliyor; meşgulken belli', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const seen: boolean[] = [];
    a.sync.subscribe(() => seen.push(a.sync.state.busy));
    await a.sync.refresh();
    assert.ok(seen.includes(true) && seen.at(-1) === false);
  });
});
