/**
 * Oyunun sunucuyla konuşması (Tur 128): gerçek sunucu kodu, bellekte veritabanı,
 * sahte ağ ve saat. Canlı sunucuya gidilmiyor.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LITE2_MODEL, WEEK, newGame, weekCity } from '@capital/lite2-model';
import { handle } from '../../../packages/lite-league/src/app';
import { Fail } from '../src/league/api';
import { ACCOUNT, SAVE, restore, type Shelf } from '../src/keep';
import { meetOld } from '../src/old';
import saved from './eski-lite.json';
import { FakeDisk, HOUR, idleMoves } from './fake';
import { DAY, Device, NOW, Net, at, kind, row } from './server';

const newer = { ...LITE2_MODEL, version: LITE2_MODEL.version + 1 };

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

  test('sunucu hesap açmayı reddederse durmadan istemiyor: aralıklar uzuyor', async () => {
    const net = new Net();
    net.options = { city: { open: true }, turnstile: async () => false };
    const a = new Device(net).cities(1);
    const waits: number[] = [];
    for (let n = 0; n < 4; n++) {
      await a.wait();
      waits.push(...a.timer.waits);
    }
    assert.deepEqual([waits, a.sync.state.trouble, net.count('POST /v2/players')], [[4000, 15_000, 60_000, 300_000], 'server', 4]);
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

  test('yanıtı kaybolan satış, öbür cihaz arada çok kez açılıp kapansa da bir kez', async () => {
    const { net, a, b } = await pair();
    a.idle();
    a.session.leave();
    net.lose = '/v2/sync';
    await a.sync.push();
    for (let n = 0; n < 20; n++) await b.sync.push();
    a.reload();
    await a.sync.push();
    assert.deepEqual([(await row(net))[0]!.sold, a.session.sold.length], [4, 4]);
  });

  test('duran cihaz öbüründe ilerleyen şehri geri almıyor: bağlanınca o da orada', async () => {
    const { net, a, b } = await pair();
    // a çevrimdışı birkaç hamle yapıyor; b altı saat sonra çok daha ileride.
    net.down = true;
    a.idle(2);
    await a.sync.push();
    net.down = false;
    at(net, NOW + 6 * HOUR, a, b);
    b.idle(15);
    await b.sync.push();
    const { game } = b.session;
    at(net, NOW + 7 * HOUR, a, b);
    a.reload();
    await a.sync.push();
    await b.sync.push();
    assert.deepEqual([a.session.game, b.session.game], [game, game]);
    // Aynı şehri son oynayan a olursa onunki.
    a.idle(1);
    await a.sync.push();
    await b.sync.push();
    assert.deepEqual(b.session.game, a.session.game);
  });

  test('öbür cihazda satılmış şehir, yanıtı kaybolan eski gönderimle geri gelmiyor', async () => {
    const { net, a, b } = await pair();
    at(net, NOW + HOUR, a, b);
    a.idle(2);
    net.lose = '/v2/sync';
    await a.sync.push();
    at(net, NOW + 2 * HOUR, a, b);
    await b.sync.push();
    b.idle();
    b.session.leave();
    await b.sync.push();
    a.reload();
    await a.sync.push();
    assert.deepEqual([a.session.game, a.session.sold.length], [null, 4]);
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

  test('telefon oyunu hesap silindikten ya da ad verildikten hemen sonra kapattıysa: yedekten hesabın son hâli geliyor', async () => {
    const shelf = (map: Map<string, string>): Shelf => ({ getItem: (key) => map.get(key) ?? null, setItem: (key, text) => void map.set(key, text), removeItem: (key) => void map.delete(key) });
    const disk = (one: Device) => new Map([[SAVE, one.disk.text!], [ACCOUNT, one.keys.text!]].filter(([, text]) => text) as [string, string][]);
    /** `act`'in yazdıkları yalnız yedekte: web deposu kaçırdı, uygulama yeniden açılıyor. */
    const missed = async (one: Device, act: () => Promise<unknown>): Promise<void> => {
      const web = disk(one);
      await act();
      const kept = shelf(disk(one));
      assert.equal(await restore(shelf(web), { get: async (key) => kept.getItem(key), set: async () => undefined, remove: async () => undefined }, [SAVE, ACCOUNT]), true);
      [one.disk.text, one.keys.text] = [web.get(SAVE)!, web.get(ACCOUNT) ?? null];
      one.reload();
      await one.sync.push();
      await one.wait();
    };
    const players = (net: Net) => net.db.all<{ name: string }>('SELECT name FROM players');

    const gone = new Net();
    const a = await Device.player(gone);
    await missed(a, () => a.sync.erase());
    assert.deepEqual([a.api.account, a.api.off, await players(gone)], [null, true, []], 'silinen hesap yerine sessizce yenisi açılmıyor');

    const named = new Net();
    const b = new Device(named).cities(3);
    await missed(b, () => b.sync.rename('Atilla'));
    assert.deepEqual([b.api.account?.name, await players(named)], ['Atilla', [{ name: 'Atilla' }]], 'adlı hesap sahipsiz kalmıyor');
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

  test('hesap öbür sekmede silinince bu sekme kendiliğinden yenisini açmıyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    const b = new Device(net);
    (b as { disk: FakeDisk }).disk = a.disk;
    b.keys = a.keys;
    b.reload();
    await a.sync.erase();
    b.session.reload();
    b.city();
    await b.wait();
    await b.sync.push();
    await b.sync.refresh();
    assert.deepEqual([b.api.account, net.count('POST /v2/players'), (await row(net)).length], [null, 1, 0]);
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
    assert.deepEqual([a.session.run, a.session.seat, a.sync.state.lost, a.session.sold.length], [null, 'holding', 'day', 3]);
    await a.sync.refresh();
    assert.equal(a.sync.state.league!.today, 'free');
  });

  test('hesap başka cihazda silinince hak da gidiyor: nedeni söyleniyor, silen kendisiyse söylenmiyor', async () => {
    const gone = async (net: Net, a: Device): Promise<void> => {
      await handle(new Request('https://lig.test/v1/players/me', { method: 'DELETE', headers: { authorization: `Bearer ${a.api.account!.id}.${a.api.account!.token}` } }), net.db, net.now, net.options);
    };
    for (const how of ['push', 'finish', 'half'] as const) {
      const net = new Net();
      const a = await Device.player(net);
      await a.sync.begin();
      if (how === 'half') a.idle(5);
      else end(a);
      await gone(net, a);
      if (how === 'finish') assert.equal(await a.sync.finish(), null);
      else await a.sync.push();
      assert.deepEqual([a.session.run, a.sync.state.lost, a.session.sold.length, a.sync.state.trouble], [null, 'account', 3, null], how);
    }
    const net = new Net();
    const a = await Device.player(net);
    await a.sync.begin();
    await a.sync.erase();
    assert.deepEqual([a.session.run, a.sync.state.lost], [null, null]);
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
    assert.deepEqual([a.session.run, a.session.game, a.sync.state.lost], [null, game, 'day']);
    a.sync.seen();
    a.sync.expire();
    assert.equal(a.sync.state.lost, null);

    net.down = false;
    await a.sync.begin();
    end(a);
    await a.sync.finish();
    at(net, NOW + 2 * DAY, a);
    await a.sync.push();
    assert.equal(a.session.seat, 'run');
    a.session.sit('holding');
    await a.sync.push();
    assert.deepEqual([a.session.run, a.sync.state.lost], [null, null]);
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
    assert.deepEqual([a.session.run, a.sync.state.league!.today, a.sync.state.lost], [null, 'done', 'used']);
  });

  test('sunucu oynanışı geçersiz sayarsa hak bırakılıyor: aynı istek saniyede bir yinelenmiyor', async () => {
    const net = new Net();
    const a = await Device.player(net);
    await a.sync.begin();
    end(a);
    const { fetch } = net;
    net.fetch = async (input, init) => (String(input).endsWith('/finish') ? new Response('{"error":"moves"}', { status: 422 }) : fetch(input, init));
    a.reload();
    await a.sync.push();
    assert.deepEqual([a.session.run, a.session.seat, a.sync.state.lost, a.sync.state.trouble], [null, 'holding', 'moves', null]);
    await a.wait();
    assert.equal(a.timer.waits.length, 0);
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

describe('eski oyundan gelen hesap', () => {
  /** Eski oyunun hesabı sunucuda; iki cihazda da eski kayıt duruyor. `before`: yeni oyunda, hesaba bağlanmadan oynadığı. */
  async function old(): Promise<{ net: Net; id: string; device: (root: number, stars?: number, before?: (one: Device) => void) => Device }> {
    const net = new Net();
    const request = new Request('https://lig.test/v1/players', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ platform: 'web', name: 'Atilla' }) });
    const { id, token } = (await (await handle(request, net.db, NOW - DAY)).json()) as { id: string; token: string };
    const account = JSON.stringify({ id, token, name: 'Atilla' });
    const device = (root: number, stars = 37, before?: (one: Device) => void): Device => {
      const one = new Device(net, root);
      one.sync.stop();
      before?.(one);
      one.timer.due = [];
      const save = JSON.parse((saved as Record<string, string>)['lite.save']!) as { state: object };
      const keep: Record<string, string> = { ...(saved as Record<string, string>), 'lite.save': JSON.stringify({ ...save, state: { ...save.state, stars } }), 'lite.league.account': account };
      const shelf: Shelf = {
        getItem: (key) => (key === ACCOUNT ? one.keys.text : (keep[key] ?? null)),
        setItem: (key, text) => void (key === ACCOUNT ? (one.keys.text = text) : (keep[key] = text)),
        removeItem: () => undefined,
      };
      meetOld(one.session, () => shelf);
      one.start();
      return one;
    };
    return { net, id, device };
  }

  test('sunucuda holdingi yok: cihazınki gidiyor, adı duruyor', async () => {
    const { net, id, device } = await old();
    const a = device(1);
    await a.wait();
    const [saved2] = await row(net);
    assert.deepEqual([JSON.parse(saved2!.state).past, JSON.parse(saved2!.state).capital, saved2!.sold, a.session.link!.id, a.api.account!.name], [37, 870, 0, id, 'Atilla']);
    assert.equal(net.count('POST /v2/players'), 0);
  });

  test('ikinci cihaz birincinin holdingini ve yarım şehrini alıyor; sermaye bir kez', async () => {
    const { net, device } = await old();
    const a = device(1);
    a.city();
    a.session.open(a.session.offers()[0]!);
    a.idle(5);
    await a.sync.push();
    const { capital } = a.session.holding;
    const b = device(2);
    await b.sync.push();
    assert.deepEqual([b.session.sold.length, b.session.holding.capital, b.session.holding.past, b.session.game], [1, capital, 37, a.session.game]);
    await a.sync.push();
    assert.deepEqual([a.session.holding.capital, JSON.parse((await row(net))[0]!.draft!).moves.length], [capital, 5]);
  });

  /** Altı şehir satmış, yedincisi yarım. */
  const six = (one: Device): void => {
    one.cities(6);
    one.session.open(one.session.offers()[0]!);
    one.idle(8);
  };
  const facts = ({ session }: Device) => [session.sold.length, session.holding.capital, session.holding.past, session.game];

  test('iki cihazda hesaba bağlanmadan oynanmış: çok şehirli holding yarım şehriyle kalıyor, önce varan hangisi olursa olsun', async () => {
    for (const first of ['boş', 'dolu']) {
      const { net, device } = await old();
      const [a, b] = [device(1), device(2, 37, six)];
      const full = facts(b);
      assert.deepEqual([full[0], b.session.game?.phase !== 'end'], [6, true]);
      for (const one of first === 'boş' ? [a, b, a] : [b, a, b]) await one.sync.push();
      assert.deepEqual([facts(a), facts(b), (await row(net)).map((one) => one.sold)], [full, full, [6]], first);
    }
  });

  test('ilk yanıttan önce açılan ilk şehir, hesabın yarım şehrini ezmiyor: ağ yokken de istek yoldayken de', async () => {
    for (const when of ['ağ yokken', 'yoldayken']) {
      const { net, device } = await old();
      const a = device(1);
      six(a);
      await a.sync.push();
      const before = facts(a);
      const b = device(2);
      at(net, NOW + 60_000, a, b);
      if (when === 'yoldayken') net.between = () => b.idle(3);
      else {
        net.down = true;
        await b.sync.push();
        b.idle(3);
        net.down = false;
      }
      await b.sync.push();
      for (const one of [b, a]) await one.sync.push();
      assert.deepEqual([facts(b), facts(a), JSON.parse((await row(net))[0]!.draft!).moves.length], [before, before, 8], when);
    }
  });

  test('eski kaydı bayat cihaz önce vardı: çok yıldızlının farkı ekleniyor, iki kez değil', async () => {
    const { net, device } = await old();
    const [stale, phone] = [device(1, 5), device(2, 146)];
    for (const one of [stale, phone, stale, phone]) await one.sync.push();
    for (const one of [stale, phone]) assert.deepEqual([one.session.holding.past, one.session.holding.capital], [146, 1960]);
    assert.equal(JSON.parse((await row(net))[0]!.state).capital, 1960);
  });

  test('eski hesap sunucuda silinmiş: holding cihazda; yeni hesap ilk satışla açılıyor', async () => {
    const { net, id, device } = await old();
    await net.db.run('DELETE FROM players WHERE id = ?', id);
    const a = device(1);
    await a.sync.push();
    await a.wait();
    assert.deepEqual([a.session.holding.past, a.session.holding.capital, a.api.account, a.sync.state.trouble, net.count('POST /v2/players')], [37, 870, null, null, 0]);
    a.city();
    await a.wait();
    assert.ok(a.api.account && a.api.account.id !== id);
    assert.deepEqual([JSON.parse((await row(net))[0]!.state).past, (await row(net))[0]!.sold], [37, 1]);
  });
});
