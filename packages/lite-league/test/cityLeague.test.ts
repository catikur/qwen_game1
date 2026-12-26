/**
 * Haftanın şehri sunucuda (Tur 128, docs/LITE-2-TASARIMI.md §4.6): günlük hak,
 * hamlelerden bulunan puan, gruplar ve bölümler, özel ligler, yıldızlar.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEEK, newHolding, result, weekCity, type Move, type Sold } from '../../lite2-model/src/index';
import { randomGame } from '../../lite2-model/test/play';
import { CHAIN_IDS } from '../../lite-model/src/index';
import { weekly } from '../src/app';
import type { Db } from '../src/db';
import { MODEL, OPEN, Player, account, call, type Account } from './city';
import { memoryDb } from './sqlite';

/** 2027-W01'in çarşambası, öğlen. */
const NOW = Date.UTC(2027, 0, 6, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const [THIS, NEXT] = ['2027-W01', '2027-W02'];
const sold = (no: number): Sold => ({ no, name: no, value: 5000, rival: 3000, stars: 2, size: 'town', look: '' });

/** Haftanın şehrinin değişik oynanışları, artan değerle. */
const plays = (week: string, count = 14): { moves: Move[]; value: number }[] =>
  Array.from({ length: count }, (_, n) => randomGame(weekCity(week), n + 1))
    .map(({ game, moves }) => ({ moves, value: Math.round(result(game).value) }))
    .sort((a, b) => a.value - b.value)
    .filter((one, n, all) => n === 0 || one.value > all[n - 1]!.value);
const GAMES = plays(THIS);

/** Adı olan ve `cities` şehir satmış oyuncu. */
async function ready(db: Db, name: string, cities = 3, now = NOW): Promise<Player> {
  const who = await account(db, now);
  const p = new Player(db, who, now, 0, { ...newHolding(now), cities: Array.from({ length: cities }, (_, n) => sold(n + 1)) });
  await p.sync();
  if (name) assert.equal((await call(db, now, 'PATCH', '/v1/players/me', { name }, who)).status, 200);
  return p;
}
const start = (db: Db, now: number, who: Account, week = THIS) => call(db, now, 'POST', '/v2/runs', { model: MODEL, week }, who);
const finish = (db: Db, now: number, who: Account, moves: unknown, over: Record<string, unknown> = {}) =>
  call(db, now, 'POST', '/v2/runs/finish', { model: MODEL, week: THIS, day: new Date(now).toISOString().slice(0, 10), moves, ...over }, who);
const league = async (db: Db, now: number, who: Account) => (await call(db, now, 'GET', `/v2/league?model=${MODEL}`, undefined, who)).body;
/** Hakkı başlatıp aynı saatte bitiriyor. */
async function play(db: Db, now: number, who: Account, moves: Move[]) {
  assert.ok([200, 201].includes((await start(db, now, who)).status));
  const r = await finish(db, now, who, moves);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
}

// ------------------------------------------------------------ hak

test('hak: üçüncü satış ve ad istiyor; günde bir, yarım kalan aynı gün sürüyor', async () => {
  const db = memoryDb();
  const two = await ready(db, 'Ayşe', 2);
  assert.deepEqual((await start(db, NOW, two.who)).body, { error: 'locked' });
  const nobody = await account(db, NOW);
  assert.equal((await start(db, NOW, nobody)).body.error, 'unnamed');
  const p = await ready(db, '');
  assert.deepEqual([(await start(db, NOW, p.who)).status, (await start(db, NOW, p.who)).body.error], [409, 'unnamed']);
  await call(db, NOW, 'PATCH', '/v1/players/me', { name: 'Atilla' }, p.who);
  assert.deepEqual((await start(db, NOW, p.who, NEXT)).body, { error: 'week', week: THIS });

  const before = await league(db, NOW, p.who);
  assert.deepEqual([before.week, before.today, before.used, before.best, before.sold, before.group.length], [THIS, 'free', 0, null, 3, 0]);
  const first = await start(db, NOW, p.who);
  const midnight = Date.UTC(2027, 0, 7);
  assert.deepEqual([first.status, first.body], [201, { week: THIS, day: '2027-01-06', endsAt: midnight, now: NOW }]);
  const again = await start(db, NOW + HOUR, p.who);
  assert.deepEqual([again.status, again.body.day], [200, '2027-01-06']);
  const open = await league(db, NOW, p.who);
  assert.deepEqual([open.today, open.used, open.dayEndsAt, open.group.length, open.group[0].score], ['open', 1, midnight, 1, 0]);

  const done = await finish(db, NOW + HOUR, p.who, GAMES[3]!.moves);
  assert.deepEqual([done.status, done.body], [200, { value: GAMES[3]!.value, best: GAMES[3]!.value, better: true, prize: WEEK.prize, rank: 1 }]);
  assert.deepEqual((await start(db, NOW + 2 * HOUR, p.who)).body, { error: 'used', next: midnight });
  const after = await league(db, NOW + HOUR, p.who);
  assert.deepEqual([after.today, after.used, after.best, after.group[0].score], ['done', 1, GAMES[3]!.value, GAMES[3]!.value]);
  assert.equal((await start(db, NOW + DAY, p.who)).status, 201);
});

test('puan sunucunun oynattığı hamlelerden: istemcinin söylediği sayı yok sayılıyor, tutmayan oyun geri dönüyor', async () => {
  const db = memoryDb();
  const p = await ready(db, 'Atilla');
  assert.deepEqual((await finish(db, NOW, p.who, GAMES[0]!.moves)).body, { error: 'run' });
  await start(db, NOW, p.who);
  const { moves, value } = GAMES[1]!;
  for (const bad of [moves.slice(0, -1), [], 5, [...moves, ['pass']], [['uçur']], Array(601).fill(['pass']), plays(NEXT)[0]!.moves]) {
    const r = await finish(db, NOW, p.who, bad);
    assert.deepEqual([r.status, r.body.error], [422, 'moves']);
  }
  assert.equal((await league(db, NOW, p.who)).today, 'open');
  const r = await finish(db, NOW, p.who, moves, { value: 9e9, score: 9e9 });
  assert.equal(r.body.value, value);
});

test('en iyi satış sayılıyor: düşüğü değiştirmiyor, yükseği değiştiriyor; eşitlikte önce yapan önde', async () => {
  const db = memoryDb();
  const [a, b] = [await ready(db, 'Ayşe'), await ready(db, 'Bora')];
  const low = GAMES[2]!;
  const mid = GAMES[5]!;
  const high = GAMES[8]!;
  // Bora önce katılmadı ama aynı değeri önce yaptı.
  assert.equal((await play(db, NOW, b.who, mid.moves)).rank, 1);
  assert.equal((await play(db, NOW + HOUR, a.who, mid.moves)).rank, 2);
  const names = async (now: number) => (await league(db, now, a.who)).group.map((row: { name: string; score: number; me: boolean }) => [row.name, row.score, row.me]);
  assert.deepEqual(await names(NOW + HOUR), [['Bora', mid.value, false], ['Ayşe', mid.value, true]]);
  const worse = await play(db, NOW + DAY, b.who, low.moves);
  assert.deepEqual([worse.value, worse.best, worse.better], [low.value, mid.value, false]);
  const better = await play(db, NOW + DAY, a.who, high.moves);
  assert.deepEqual([better.best, better.better, better.rank], [high.value, true, 1]);
  // Aynı değeri yeniden yapmak yerini geriletmiyor.
  await play(db, NOW + 2 * DAY, b.who, mid.moves);
  assert.equal((await db.first<{ at: number }>('SELECT at FROM city_scores WHERE player_id = ?', b.who.id))!.at, NOW);
});

test('yanıtı kaybolan bitiriş: aynı hamlelerle aynı yanıt, hak ve 2.000 sermaye bir kez; gece yarısından sonra da', async () => {
  const db = memoryDb();
  const p = await ready(db, 'Atilla');
  const { moves } = GAMES[4]!;
  const late = Date.UTC(2027, 0, 6, 23, 59, 50);
  await start(db, late, p.who);
  const [one, two] = await Promise.all([finish(db, late, p.who, moves), finish(db, late, p.who, moves)]);
  assert.deepEqual([one.status, two.status], [200, 200]);
  assert.deepEqual(one.body, two.body);
  const retry = await finish(db, late + 60_000, p.who, moves, { day: '2027-01-06' });
  assert.deepEqual([retry.status, retry.body], [200, one.body]);
  assert.deepEqual((await finish(db, late, p.who, GAMES[5]!.moves)).body, { error: 'used', next: Date.UTC(2027, 0, 7) });
  const capital = p.h.capital;
  p.now = late + 60_000;
  const state = (await p.sync({ start: undefined })).state;
  assert.equal(state.capital, capital + WEEK.prize);
  assert.equal(state.cities.length, 3, 'haritaya girmiyor');
  assert.equal((await p.sync({ start: undefined })).state.capital, capital + WEEK.prize);
  assert.equal((await db.first<{ stars: number }>('SELECT stars FROM city_holdings'))!.stars, 0);
});

test('sermaye, eşitlemenin tam ortasında gelse de kaybolmuyor', async () => {
  const db = memoryDb();
  const p = await ready(db, 'Atilla');
  await start(db, NOW, p.who);
  let done = false;
  const between: Db = {
    ...db,
    async first<T>(sql: string, ...args: (string | number | null)[]) {
      const row = await db.first<T>(sql, ...args);
      if (!done && /state, root.*FROM city_holdings/.test(sql)) {
        done = true;
        assert.equal((await finish(db, NOW, p.who, GAMES[4]!.moves)).status, 200);
      }
      return row;
    },
  };
  const r = await call(between, NOW, 'POST', '/v2/sync', p.body({ start: undefined }), p.who);
  assert.ok(done);
  assert.equal(r.body.state.capital, p.h.capital + WEEK.prize);
});

test('gün bitince yarım hak yanıyor, yeni günün hakkı açılıyor; pazar gecesi başlayan yeni haftaya sayılmıyor', async () => {
  const db = memoryDb();
  const p = await ready(db, 'Atilla');
  await start(db, Date.UTC(2027, 0, 6, 23, 59), p.who);
  const past = Date.UTC(2027, 0, 7, 0, 1);
  assert.deepEqual((await finish(db, past, p.who, GAMES[4]!.moves, { day: '2027-01-06' })).body, { error: 'day' });
  assert.deepEqual((await finish(db, past, p.who, GAMES[4]!.moves)).body, { error: 'run' });
  const fresh = await league(db, past, p.who);
  assert.deepEqual([fresh.today, fresh.used, fresh.best], ['free', 1, null]);
  assert.equal((await start(db, past, p.who)).status, 201);
  // 10 Ocak pazar 23:59 → 11 Ocak pazartesi.
  await start(db, Date.UTC(2027, 0, 10, 23, 59), p.who);
  const monday = Date.UTC(2027, 0, 11, 0, 1);
  assert.deepEqual((await finish(db, monday, p.who, GAMES[4]!.moves, { day: '2027-01-10' })).body, { error: 'day' });
  assert.deepEqual((await start(db, monday, p.who)).body, { error: 'week', week: NEXT });
  assert.equal((await start(db, monday, p.who, NEXT)).status, 201);
  assert.equal((await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM city_scores'))!.n, 0);
});

// ------------------------------------------------------------ bölümler

test('hafta dönümü: ilk beş çıkıyor, son beş iniyor; bugünkü Lite\'ın geçişiyle ayrı ayrı, ikisi de bir kez', async () => {
  const db = memoryDb();
  const people: Player[] = [];
  for (let n = 0; n < 12; n++) people.push(await ready(db, `Oyuncu ${n + 1}`));
  await db.run('UPDATE players SET division = 1');
  for (const [n, p] of people.entries()) await play(db, NOW + n, p.who, GAMES[n]!.moves);
  // Bugünkü Lite'ın bir oyuncusu, kendi grubunda birinci.
  const lite = (await call(db, NOW, 'POST', '/v1/players', { platform: 'web', name: 'Eski' })).body as Account;
  await db.run("INSERT INTO groups (week, player_id, division, group_no) VALUES (?, ?, 0, 0)", THIS, lite.id);
  await db.run("INSERT INTO reports (player_id, week, score, city, stars, city_earned, levels, at) VALUES (?, ?, 50, 1, 0, 1, ?, 0)", lite.id, THIS, JSON.stringify(CHAIN_IDS.map(() => [0, 0, 0])));

  const table = await league(db, NOW + HOUR, people[0]!.who);
  assert.deepEqual([table.division, table.group.length, table.promote, table.demote], [1, 12, 5, 5]);
  assert.deepEqual(table.group.map((row: { move: number }) => row.move), [1, 1, 1, 1, 1, 0, 0, -1, -1, -1, -1, -1]);

  const monday = Date.UTC(2027, 0, 11, 0, 5);
  for (let n = 0; n < 3; n++) await weekly(db, monday + n * HOUR, OPEN.city);
  const division = async (p: Account) => (await db.first<{ division: number }>('SELECT division FROM players WHERE id = ?', p.id))!.division;
  assert.deepEqual(await Promise.all(people.map((p) => division(p.who))), [0, 0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 2]);
  assert.equal(await division(lite), 1);
  for (const name of ['rollovers', 'city_rollovers']) assert.equal((await db.all(`SELECT week FROM ${name} WHERE week = ?`, THIS)).length, 1, name);
  const next = await league(db, monday, people[11]!.who);
  assert.deepEqual([next.week, next.division, next.group.length, next.best, next.used], [NEXT, 2, 0, null, 0]);
});

test('dört haftadan eski hakların satırları siliniyor, yenileri duruyor', async () => {
  const db = memoryDb();
  const p = await ready(db, 'Atilla');
  await play(db, NOW, p.who, GAMES[4]!.moves);
  await weekly(db, NOW + 14 * DAY, OPEN.city);
  assert.equal((await db.all('SELECT 1 FROM city_runs')).length, 1);
  await weekly(db, NOW + 35 * DAY, OPEN.city);
  assert.equal((await db.all('SELECT 1 FROM city_runs')).length, 0);
  assert.equal((await db.all('SELECT 1 FROM city_scores')).length, 1);
});

// ------------------------------------------------------------ özel ligler ve yıldızlar

test('özel ligler ortak, iki oyunun puanı ayrı', async () => {
  const db = memoryDb();
  const [a, b] = [await ready(db, 'Ayşe'), await ready(db, 'Bora')];
  const made = await call(db, NOW, 'POST', '/v1/leagues', { name: 'Mahalle' }, a.who);
  assert.equal(made.status, 201);
  assert.equal((await call(db, NOW, 'POST', '/v1/leagues/join', { code: made.body.code }, b.who)).status, 200);
  await db.run("INSERT INTO reports (player_id, week, score, city, stars, city_earned, levels, at) VALUES (?, ?, 777, 1, 0, 1, '[]', 0)", a.who.id, THIS);
  await play(db, NOW, b.who, GAMES[3]!.moves);
  const mine = (await call(db, NOW, 'GET', `/v2/leagues?model=${MODEL}`, undefined, a.who)).body;
  assert.deepEqual(mine.leagues.map((l: any) => [l.name, l.members.map((m: any) => [m.rank, m.name, m.score, m.me])]), [['Mahalle', [[1, 'Bora', GAMES[3]!.value, false], [2, 'Ayşe', 0, true]]]]);
  const old = (await call(db, NOW, 'GET', '/v1/leagues', undefined, a.who)).body;
  assert.deepEqual(old.leagues[0].members.map((m: any) => [m.name, m.score]), [['Ayşe', 777], ['Bora', 0]]);
});

test('yıldız tablosu Lite 2\'nin yıldızlarından; adsız oyuncu listede yok', async () => {
  const db = memoryDb();
  const [a, b, c] = [await ready(db, 'Ayşe'), await ready(db, 'Bora'), await ready(db, '')];
  for (const [p, stars] of [[a, 4], [b, 9], [c, 20]] as const) await db.run('UPDATE city_holdings SET stars = ? WHERE player_id = ?', stars, p.who.id);
  await db.run('UPDATE profiles SET stars = 500');
  const board = (await call(db, NOW, 'GET', `/v2/stars?model=${MODEL}`, undefined, a.who)).body;
  assert.deepEqual(board.top.map((row: any) => [row.rank, row.name, row.stars, row.me]), [[1, 'Bora', 9, false], [2, 'Ayşe', 4, true]]);
  assert.deepEqual([board.me.rank, board.me.stars], [2, 4]);
  const hidden = (await call(db, NOW, 'GET', `/v2/stars?model=${MODEL}`, undefined, c.who)).body;
  assert.deepEqual([hidden.me.rank, hidden.me.stars], [null, 20]);
});

// ------------------------------------------------------------ sınırlar

test('okuma uçları da modelin izini istiyor', async () => {
  const db = memoryDb();
  const p = await ready(db, 'Atilla');
  for (const path of ['/v2/league', '/v2/leagues', '/v2/stars']) {
    assert.equal((await call(db, NOW, 'GET', path, undefined, p.who)).status, 400);
    assert.deepEqual((await call(db, NOW, 'GET', `${path}?model=9.aaaaaaaaaaaaaaaa`, undefined, p.who)).body.reason, 'server');
  }
});

test('hiçbir istek 50 sorguyu geçmiyor: haftanın ilk isteği (iki geçiş ve temizlik) ve hesap silme de', async () => {
  const db = memoryDb();
  let queries = 0;
  const counted: Db = {
    run: (...args) => ((queries += 1), db.run(...args)),
    first: (sql, ...args) => ((queries += 1), db.first(sql, ...args)),
    all: (sql, ...args) => ((queries += 1), db.all(sql, ...args)),
    batch: (statements) => ((queries += statements.length), db.batch(statements)),
  };
  const p = await ready(counted, 'Atilla');
  for (let n = 0; n < 10; n++) await call(db, NOW, 'POST', '/v1/leagues', { name: `Lig ${n}` }, p.who);
  const monday = Date.UTC(2027, 0, 11, 9);
  const most: Record<string, number> = {};
  const measure = async (label: string, run: () => Promise<{ status: number }>) => {
    queries = 0;
    const { status } = await run();
    assert.ok(status < 300, `${label}: ${status}`);
    most[label] = queries;
  };
  // Her isteğin en pahalı hâli: iki geçiş de bu istekte.
  const fresh = async () => {
    await db.run('DELETE FROM rollovers');
    await db.run('DELETE FROM city_rollovers');
  };
  await fresh();
  await measure('league', () => call(counted, monday, 'GET', `/v2/league?model=${MODEL}`, undefined, p.who));
  await fresh();
  await measure('leagues', () => call(counted, monday, 'GET', `/v2/leagues?model=${MODEL}`, undefined, p.who));
  await fresh();
  await measure('start', () => start(counted, monday, p.who, NEXT));
  await fresh();
  await measure('finish', () => finish(counted, monday, p.who, plays(NEXT)[0]!.moves, { week: NEXT }));
  await fresh();
  p.now = monday;
  await measure('sync', () => call(counted, monday, 'POST', '/v2/sync', p.body({ start: undefined }), p.who));
  for (let n = 0; n < 10; n++) await db.run('INSERT OR IGNORE INTO seed_league_members (code, player_id, joined_at) VALUES (?, ?, 0)', `SEED0${n}`, p.who.id);
  await fresh();
  await measure('delete', () => call(counted, monday, 'DELETE', '/v1/players/me', undefined, p.who));
  for (const [label, count] of Object.entries(most)) assert.ok(count <= 50, `${label}: ${count} sorgu (${JSON.stringify(most)})`);
  assert.equal(OPEN.city!.open, true);
});
