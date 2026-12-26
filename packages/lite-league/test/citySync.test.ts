/**
 * Lite 2 (Tur 128): kapalı uçlar, hesap ve holdingin eşitlemesi
 * (docs/LITE-2-TASARIMI.md §6). Şehirler gerçek modelle oynanıyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pending, rateOf, shiftHolding, type Holding } from '../../lite2-model/src/index';
import { UNNAMED_RETENTION_DAYS, weekly, type Options } from '../src/app';
import { APPLE_ATTEST } from '../src/attest';
import type { Db } from '../src/db';
import { MODEL, OPEN, Player, ROOT, account, call, player } from './city';
import { memoryDb } from './sqlite';

/** 2027-W01'in çarşambası, öğlen. */
const NOW = Date.UTC(2027, 0, 6, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CITY_TABLES = ['city_holdings', 'city_runs', 'city_scores', 'city_groups'];
const rows = async (db: Db, table: string): Promise<number> => (await db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;
const same = (a: Holding, b: Holding): void => {
  assert.ok(Math.abs(a.stored - b.stored) < 1e-6 * Math.max(1, b.stored), `biriken ${a.stored} ve ${b.stored}`);
  assert.deepEqual({ ...a, stored: 0, at: 0, seen: 0 }, { ...b, stored: 0, at: 0, seen: 0 });
};

// ------------------------------------------------------------ kapı

test('lig kapalıyken Lite 2 uçları 503 `closed`, hiçbir şey yazılmıyor; sağlık ucu söylüyor', async () => {
  for (const options of [{ attest: APPLE_ATTEST }, { attest: APPLE_ATTEST, city: { open: false } }] as Options[]) {
    const db = memoryDb();
    for (const [method, path] of [['POST', '/v2/players'], ['POST', '/v2/sync'], ['POST', '/v2/link'], ['POST', '/v2/link/claim'], ['GET', '/v2/league'], ['GET', '/v2/bilinmeyen']] as const) {
      const r = await call(db, NOW, method, path, method === 'POST' ? { platform: 'web', model: MODEL } : undefined, undefined, options);
      assert.deepEqual([r.status, r.body], [503, { error: 'closed' }], path);
    }
    assert.equal(await rows(db, 'players'), 0);
    assert.equal((await call(db, NOW, 'GET', '/v1/health', undefined, undefined, options)).body.city, 0);
  }
  assert.equal((await call(memoryDb(), NOW, 'GET', '/v1/health')).body.city, 1);
});

test('şeması henüz uygulanmamış veritabanında bugünkü Lite: hesap silme ve haftalık temizlik çalışıyor', async () => {
  const db = memoryDb();
  for (const table of [...CITY_TABLES, 'city_rollovers']) await db.run(`DROP TABLE ${table}`);
  const closed: Options = { attest: APPLE_ATTEST };
  const a = (await call(db, NOW, 'POST', '/v1/players', { platform: 'web' }, undefined, closed)).body as { id: string; token: string };
  const b = (await call(db, NOW, 'POST', '/v1/players', { platform: 'web' }, undefined, closed)).body as { id: string; token: string };
  assert.equal((await call(db, NOW, 'DELETE', '/v1/players/me', undefined, a, closed)).status, 200);
  await weekly(db, NOW + 400 * DAY);
  assert.equal(await rows(db, 'players'), 0, `süresi dolan ${b.id} da silindi`);
});

// ------------------------------------------------------------ eşitleme

test('hesap sessizce açılıyor, holding ve günlük gidiyor; sunucunun holdingi cihazınki', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  p.city(1);
  p.hire();
  const first = await p.sync();
  same(first.state, p.h);
  assert.deepEqual([first.now, first.root, first.sold, first.stars], [p.server, ROOT, 1, p.h.cities[0]!.stars]);
  p.now += 6 * HOUR;
  p.back();
  p.answer(0);
  p.city(2);
  p.hire();
  const second = await p.sync({ start: undefined });
  same(second.state, p.h);
  assert.equal(second.sold, 2);
  // Hesabın kaydı bugünkü Lite'ın oyunu değil.
  assert.equal(await rows(db, 'saves'), 0);
});

test('yanıtı kaybolan gönderim aynı kimlikle yeniden: bir kez uygulanmış', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  p.city(1);
  const body = p.body();
  const one = await call(db, p.server, 'POST', '/v2/sync', body, p.who);
  const two = await call(db, p.server + 5_000, 'POST', '/v2/sync', { ...body, now: p.now + 5_000 }, p.who);
  assert.deepEqual([one.status, two.status], [200, 200]);
  assert.deepEqual(two.body.state, one.body.state);
  assert.deepEqual([two.body.sold, two.body.stars], [1, one.body.stars]);
});

test('iki cihaz aynı anda gönderiyor: iki satış da haritada', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  p.city(1);
  p.hire();
  await p.sync();
  const [phone, tablet] = [new Player(db, p.who, p.server, 0, p.h), new Player(db, p.who, p.server, 0, p.h)];
  phone.city(1);
  tablet.city(2);
  // Telefonun isteği kaydı okuduktan sonra, yazmadan önce tabletinki baştan sona koşuyor.
  let done = false;
  const between: Db = {
    ...db,
    async first<T>(sql: string, ...args: (string | number | null)[]) {
      const row = await db.first<T>(sql, ...args);
      if (!done && /FROM city_holdings/.test(sql)) {
        done = true;
        await tablet.sync({ start: undefined });
      }
      return row;
    },
  };
  const r = await call(between, phone.server, 'POST', '/v2/sync', phone.body({ start: undefined }), p.who);
  assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 200));
  assert.ok(done);
  assert.equal(r.body.sold, 3);
  assert.deepEqual(new Set(r.body.state.cities.map((c: { value: number }) => c.value)), new Set([...phone.h.cities, ...tablet.h.cities].map((c) => c.value)));
});

test('cihazın saati beş saat ileri: kâr payı ve anlar sunucunun saatiyle; ileri alıp duran kazanmıyor', async () => {
  const db = memoryDb();
  const p = await player(db, NOW, 5 * HOUR);
  p.city(1);
  const first = await p.sync();
  same(shiftHolding(first.state, 5 * HOUR), p.h);
  p.now += 3 * HOUR;
  p.collect();
  const second = await p.sync({ start: undefined });
  assert.equal(second.state.capital, p.h.capital);
  // On gün ileri aldı, her gün topladı, bir dakikada gönderdi.
  const cheat = new Player(db, p.who, p.server, 5 * HOUR, p.h);
  for (let day = 0; day < 10; day++) {
    cheat.now += DAY;
    cheat.collect();
  }
  assert.ok(cheat.h.capital > p.h.capital + 200 * rateOf(p.h));
  const r = await call(db, p.server + 60_000, 'POST', '/v2/sync', cheat.body({ start: undefined }), p.who);
  assert.equal(r.body.state.capital, second.state.capital);
  assert.ok(pending(r.body.state, p.server + 60_000).amount <= 1);
});

test('yıldız: yalnız holdingin önerdiği şehirden, aynı dakikada ikinci satış haritada ama tabloda değil', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  const { setup, moves } = p.city(1);
  const first = await p.sync();
  const stars = first.stars as number;
  assert.ok(stars >= 1);
  // Aynı şehir yeniden: haritada, yıldız yok.
  p.now += HOUR;
  const again = await p.sync({ start: undefined, ops: [['sell', p.now, setup, moves]] });
  assert.deepEqual([again.sold, again.stars], [2, stars]);
  // Önerilen iki şehir aynı anda satılmış görünüyor: ilki sayılıyor.
  const q = await player(db, NOW);
  q.city(1);
  q.city(2);
  const at = q.now;
  const both = await q.sync({ ops: q.ops.map((op) => (op[0] === 'sell' ? ['sell', at, op[2], op[3]] : op)) });
  assert.equal(both.sold, 2);
  assert.equal(both.stars, q.h.cities[0]!.stars);
  // Bir dakikadan uzun aralıkla ikisi de.
  const r = await player(db, NOW);
  r.city(1);
  r.city(2);
  assert.equal((await r.sync()).stars, r.h.cities[0]!.stars + r.h.cities[1]!.stars);
});

test('başlangıç holdingindeki yıldızlar tabloya girmiyor; kaydı olan hesap yeni başlangıcı yok sayıyor', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  p.city(1);
  p.hire();
  const old = p.h;
  const q = new Player(db, p.who, p.server, 0, old);
  const first = await q.sync();
  assert.deepEqual([first.sold, first.stars], [1, 0]);
  const fake = await q.sync({ start: { holding: { ...old, capital: 999_999 }, root: 5 } });
  assert.deepEqual([fake.state.capital, fake.root], [old.capital, ROOT]);
  // Başlangıçta uydurma an: gelecekteki sayaç ve biriken kırpılıyor.
  const wild = await player(db, NOW);
  const r = await call(db, wild.server, 'POST', '/v2/sync', wild.body({ start: { holding: { ...old, at: NOW + 9 * DAY, since: NOW + 9 * DAY, seen: 1e300, stored: 1e12 }, root: 5 } }), wild.who);
  assert.equal(r.status, 200);
  assert.ok(r.body.state.at <= wild.server && r.body.state.since <= wild.server && r.body.state.seen <= wild.server);
  assert.ok(pending(r.body.state, wild.server).amount <= 24 * rateOf(r.body.state));
});

test('sunucu ile oyunun modeli farklıysa 409 `model`: durum aynı, neden belli', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  p.city(1);
  await p.sync();
  const before = await db.first('SELECT * FROM city_holdings');
  p.city(2);
  const body = p.body({ start: undefined });
  const ask = (model: unknown, options = OPEN) => call(db, p.server, 'POST', '/v2/sync', { ...body, model }, p.who, options);
  assert.deepEqual((await ask('9.aaaaaaaaaaaaaaaa')).body, { error: 'model', reason: 'server', model: MODEL });
  assert.deepEqual((await ask(MODEL, { ...OPEN, city: { open: true, model: { version: 9, fingerprint: 'aaaaaaaaaaaaaaaa' } } })).body, { error: 'model', reason: 'client', model: '9.aaaaaaaaaaaaaaaa' });
  assert.equal((await ask(`${MODEL.split('.')[0]}.aaaaaaaaaaaaaaaa`)).body.reason, 'server');
  for (const bad of [undefined, 5, 'x']) assert.deepEqual([(await ask(bad)).status, (await ask(bad)).body.error], [400, 'model']);
  assert.deepEqual(await db.first('SELECT * FROM city_holdings'), before);
  assert.equal((await ask(MODEL)).body.sold, 2);
});

test('bozuk istekler: kaydı olmayan hesap başlangıç göndermeli; bozuk günlük, başlangıç, yarım şehir; büyük gövde', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  const ask = async (over: Record<string, unknown>) => {
    const r = await call(db, p.server, 'POST', '/v2/sync', p.body(over), p.who);
    return [r.status, r.body.error];
  };
  assert.deepEqual(await ask({ start: undefined }), [409, 'start']);
  for (const start of [5, {}, { holding: null, root: 5 }, { holding: p.start, root: -1 }, { holding: p.start, root: 2 ** 40 }]) assert.deepEqual(await ask({ start }), [400, 'start']);
  for (const ops of [5, [['uçur', 1]], [['collect', NaN]], Array(201).fill(['collect', p.now])]) assert.deepEqual(await ask({ ops }), [400, 'ops']);
  for (const batch of [undefined, 'kısa', 5]) assert.deepEqual(await ask({ batch }), [400, 'batch']);
  for (const now of [undefined, 'x', 1e300]) assert.deepEqual(await ask({ now }), [400, 'now']);
  assert.deepEqual(await ask({ draft: { setup: {}, moves: [] } }), [400, 'draft']);
  assert.deepEqual(await ask({ dolgu: 'x'.repeat(1_100_000) }), [413, 'body']);
  assert.equal(await rows(db, 'city_holdings'), 0);
  assert.equal((await call(db, NOW, 'POST', '/v2/sync', p.body())).status, 401);
  assert.equal((await call(db, NOW, 'GET', `/v2/bilinmeyen?model=${MODEL}`, undefined, p.who)).status, 404);
  // Ana oyunun hesabı bu uçlara giremiyor.
  const capital = (await call(db, NOW, 'POST', '/v1/seed/players', { name: 'Kurucu' })).body as { id: string; token: string };
  assert.equal((await call(db, NOW, 'POST', '/v2/sync', p.body(), capital)).status, 403);
});

// ------------------------------------------------------------ cihazlar ve hesap

test('taşıma kodu: ikinci cihaz aynı hesabı, holdingi ve yarım şehri alıyor; kod tek seferlik', async () => {
  const db = memoryDb();
  const p = await player(db, NOW);
  assert.deepEqual([(await call(db, NOW, 'POST', '/v2/link', { model: MODEL }, p.who)).body.error], ['save']);
  const { setup, moves } = p.city(1);
  await p.sync({ draft: { setup, moves: moves.slice(0, 9) } });
  const link = await call(db, p.server, 'POST', '/v2/link', { model: MODEL }, p.who);
  assert.equal(link.status, 201);
  assert.match(link.body.code, /^[A-Z0-9]{6}$/);
  assert.equal(link.body.expiresAt, p.server + 10 * 60_000);
  const claim = (code: string, now = p.server) => call(db, now, 'POST', '/v2/link/claim', { code, platform: 'android', model: MODEL });
  assert.equal((await claim('AAAAAA')).status, 404);
  const taken = await claim(link.body.code.toLowerCase());
  assert.deepEqual([taken.status, taken.body.id, taken.body.name], [201, p.who.id, '']);
  assert.equal((await claim(link.body.code)).status, 404);
  const other = new Player(db, { id: taken.body.id, token: taken.body.token }, p.server, 0, p.h);
  const seen = await other.sync({ start: undefined });
  same(seen.state, p.h);
  assert.deepEqual(seen.draft, { setup, moves: moves.slice(0, 9) });
  // Şehir bitince taslak da gidiyor.
  await other.sync({ start: undefined, draft: null });
  assert.equal((await p.sync({ start: undefined })).draft, null);
  // Eski anahtar da çalışıyor; süresi geçen kod çalışmıyor.
  const late = await call(db, p.server, 'POST', '/v2/link', { model: MODEL }, p.who);
  assert.equal((await claim(late.body.code, p.server + 11 * 60_000)).status, 404);
});

test('bugünkü Lite hesabı Lite 2\'ye giriyor: adı ve bölümü duruyor, eski oyunu ve yıldızı değişmiyor', async () => {
  const db = memoryDb();
  const old = (await call(db, NOW, 'POST', '/v1/players', { platform: 'web', name: 'Atilla' })).body as { id: string; token: string };
  await db.run('UPDATE players SET division = 2 WHERE id = ?', old.id);
  await db.run('UPDATE profiles SET stars = 41, city = 7 WHERE player_id = ?', old.id);
  const save = await db.first('SELECT * FROM saves');
  const p = new Player(db, old, NOW);
  p.city(1);
  assert.equal((await p.sync()).sold, 1);
  assert.deepEqual(await db.first('SELECT name, division FROM players'), { name: 'Atilla', division: 2 });
  assert.deepEqual(await db.first('SELECT * FROM saves'), save);
  assert.deepEqual(await db.first('SELECT stars, city FROM profiles'), { stars: 41, city: 7 });
});

test('hesap silinince Lite 2\'nin tablolarında satır kalmıyor; 180 gün eşitlemeyen adsız hesap siliniyor, eşitleyen duruyor', async () => {
  const db = memoryDb();
  const [gone, stale, active] = [await player(db, NOW), await player(db, NOW), await player(db, NOW)];
  for (const p of [gone, stale, active]) {
    p.city(1);
    await p.sync();
    await db.run("INSERT INTO city_runs (player_id, day, week, started_at) VALUES (?, '2027-01-06', '2027-W01', 0)", p.who.id);
    await db.run("INSERT INTO city_scores (player_id, week, score, at) VALUES (?, '2027-W01', 5, 0)", p.who.id);
    await db.run("INSERT INTO city_groups (week, player_id, division, group_no) VALUES ('2027-W01', ?, 0, 0)", p.who.id);
  }
  assert.equal((await call(db, gone.server, 'DELETE', '/v1/players/me', undefined, gone.who)).status, 200);
  for (const table of CITY_TABLES) assert.equal(await rows(db, table), 2, table);
  active.now = NOW + (UNNAMED_RETENTION_DAYS - 3) * DAY;
  await active.sync({ start: undefined });
  await weekly(db, NOW + (UNNAMED_RETENTION_DAYS + 7) * DAY);
  assert.deepEqual(await db.all('SELECT player_id FROM city_holdings'), [{ player_id: active.who.id }]);
  assert.equal(await rows(db, 'players'), 1);
});

test('kayıt: platform ve model aranıyor, IP başına saatlik sınır bugünkü Lite ile ortak, başka siteden açılamıyor', async () => {
  const db = memoryDb();
  assert.deepEqual((await call(db, NOW, 'POST', '/v2/players', { platform: 'masa', model: MODEL })).body, { error: 'platform' });
  assert.equal((await call(db, NOW, 'POST', '/v2/players', { platform: 'web', model: '9.aaaaaaaaaaaaaaaa' })).status, 409);
  const mine = await account(db, NOW, 'ios');
  assert.deepEqual(await db.first('SELECT name FROM players WHERE id = ?', mine.id), { name: '' });
  const from = (path: string, extra: Record<string, string>) => call(db, NOW, 'POST', path, { platform: 'web', model: MODEL }, undefined, OPEN, extra);
  assert.deepEqual((await from('/v2/players', { origin: 'https://baska.example' })).body, { error: 'origin' });
  const ip = { 'cf-connecting-ip': '203.0.113.7' };
  // Bugünkü Lite kendi izini ister; söylemezse model 1.
  for (let n = 0; n < 10; n++) assert.equal((await (n % 2 ? from('/v2/players', ip) : call(db, NOW, 'POST', '/v1/players', { platform: 'web' }, undefined, OPEN, ip))).status, 201);
  assert.equal((await from('/v2/players', ip)).status, 429);
  assert.equal((await from('/v2/players', { 'cf-connecting-ip': '198.51.100.4' })).status, 201);
});
