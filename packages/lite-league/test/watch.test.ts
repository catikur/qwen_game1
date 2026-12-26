/**
 * Tur 87: sunucunun gözü. Beklenmedik hata (500) D1'deki sayaca kişisel
 * verisiz yazılıyor; sağlık ucu son haftalık geçişi ve dünün/bugünün hata
 * sayısını söylüyor; cron'un hatası da sayılıyor; eski satırlar haftalık
 * temizlikte gidiyor; tablo yoksa (kod şemadan önce) hiçbir şey bozulmuyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cron, handle, type Options } from '../src/app';
import type { Db, Value } from '../src/db';
import { ERROR_RETENTION_DAYS, dayId, errorKind, recordError, routeLabel } from '../src/watch';
import { fakePki } from './fake-attest';
import { memoryDb } from './sqlite';

/** 2026-W42'nin perşembesi, öğlen. */
const THURSDAY = Date.UTC(2026, 9, 15, 12);
const DAY = 86_400_000;
/** 2026-W43'ün pazartesisi, cron'un saati (00:05 UTC). */
const MONDAY_CRON = Date.UTC(2026, 9, 19, 0, 5);
const OPTIONS: Options = { attest: fakePki('TEAM123456.com.test.lite', THURSDAY).config };

interface Account {
  id: string;
  token: string;
}

/** Bir SQL kalıbı eşleşince hata veren veritabanı (D1'in beklenmedik hatası gibi). */
function faulty(db: Db): Db & { fail: RegExp | null; error: () => Error } {
  const wrapped = {
    fail: null as RegExp | null,
    error: () => new Error('boom'),
    check(sql: string) {
      if (wrapped.fail?.test(sql)) throw wrapped.error();
    },
    async run(sql: string, ...args: Value[]) {
      wrapped.check(sql);
      return db.run(sql, ...args);
    },
    async first<T>(sql: string, ...args: Value[]) {
      wrapped.check(sql);
      return db.first<T>(sql, ...args);
    },
    async all<T>(sql: string, ...args: Value[]) {
      wrapped.check(sql);
      return db.all<T>(sql, ...args);
    },
    async batch(statements: Parameters<Db['batch']>[0]) {
      for (const [sql] of statements) wrapped.check(sql);
      return db.batch(statements);
    },
  };
  return wrapped;
}

function request(method: string, path: string, body?: unknown, who?: Account): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${who.id}.${who.token}`;
  return new Request(`https://lig.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function call(db: Db, now: number, method: string, path: string, body?: unknown, who?: Account) {
  const response = await handle(request(method, path, body, who), db, now, OPTIONS);
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

async function webAccount(db: Db, now: number, name?: string): Promise<Account> {
  const r = await call(db, now, 'POST', '/v1/players', { platform: 'web', ...(name ? { name } : {}) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, token: r.body.token };
}

const rows = (db: Db) => db.all<{ day: string; route: string; kind: string; count: number; last_at: number }>('SELECT * FROM server_errors ORDER BY day, route');

test('Hata satırının ucu: değişken parçalar :x, sabit parçalar olduğu gibi', () => {
  assert.equal(routeLabel('DELETE', '/v1/leagues/ABC234'), 'DELETE /v1/leagues/:x');
  assert.equal(routeLabel('GET', '/v1/seed/leagues/QWERTY/weeks/2026-W42'), 'GET /v1/seed/leagues/:x/weeks/:x');
  assert.equal(routeLabel('GET', '/v1/seed/codes/CF1.abcdef0123'), 'GET /v1/seed/codes/:x');
  assert.equal(routeLabel('GET', '/v1/seed/days/2026-10-15'), 'GET /v1/seed/days/:x');
  assert.equal(routeLabel('POST', '/v2/runs/finish'), 'POST /v2/runs/finish');
  assert.equal(routeLabel('get <script>', '/v1/health'), 'OTHER /v1/health');
  assert.ok(routeLabel('GET', `/${'a'.repeat(500)}`).length <= 80);
  // Sunucunun bütün sabit uçları olduğu gibi kalıyor (yeni uç eklenince sözcüğü de).
  // Testler /tmp'de tek parça koşuyor: depo kökü cwd'den.
  let root = process.cwd();
  while (!existsSync(join(root, 'pnpm-workspace.yaml'))) root = dirname(root);
  const dir = join(root, 'packages/lite-league/src');
  const sources = readdirSync(dir).map((file) => readFileSync(join(dir, file), 'utf8')).join('\n');
  const routes = [...sources.matchAll(/'(GET|POST|PATCH|DELETE) (\/v[12]\/[^' ]*)'/g)];
  assert.ok(routes.length >= 20, `yalnız ${routes.length} uç bulundu`);
  for (const [, method, path] of routes) assert.equal(routeLabel(method!, path!), `${method} ${path}`);
});

test('Hatanın türü: tırnak içi, kimlik, jeton ve sayılar ayıklanıyor', () => {
  assert.equal(errorKind(new TypeError("Cannot read properties of undefined (reading 'name')")), 'TypeError: Cannot read properties of undefined (reading …)');
  assert.equal(errorKind(new Error('D1_ERROR: UNIQUE constraint failed: players.id: SQLITE_CONSTRAINT')), 'Error: D1_ERROR: UNIQUE constraint failed: players.id: SQLITE_CONSTRAINT');
  const secret = errorKind(new SyntaxError(`Unexpected token 'a', "Atilla gizli" is not valid JSON at 0f3c9a1b-2d4e-4f5a-8b6c-7d8e9f0a1b2c ${'ab12'.repeat(16)} line 42`));
  assert.equal(secret, 'SyntaxError: Unexpected token …, … is not valid JSON at … … line #');
  assert.equal(errorKind('düz dizgi'), 'string');
  assert.ok(errorKind(new Error('x'.repeat(500))).length <= 120);
});

test('Beklenmedik hata: sayaca kişisel verisiz yazılıyor, sağlık ucunda bugün ve ertesi gün dün', async () => {
  const db = faulty(memoryDb());
  const me = await webAccount(db, THURSDAY, 'Atilla');
  const league = await call(db, THURSDAY, 'POST', '/v1/leagues', { name: 'Kahve Ligi' }, me);
  assert.equal(league.status, 201, JSON.stringify(league.body));
  const code = league.body.code as string;
  // Ligden ayrılırken veritabanı hata veriyor; metninde kimlik, kod, jeton ve sayı var.
  db.fail = /DELETE FROM league_members WHERE code/;
  db.error = () => new Error(`D1_ERROR: constraint failed for ${me.id} code "${code}" token ${me.token} at 1734567890: SQLITE_ERROR`);
  await assert.rejects(handle(request('DELETE', `/v1/leagues/${code}`, undefined, me), db, THURSDAY, OPTIONS), /constraint failed/);
  await assert.rejects(handle(request('DELETE', `/v1/leagues/${code}`, undefined, me), db, THURSDAY + 1000, OPTIONS));
  db.fail = null;
  const saved = await rows(db);
  assert.deepEqual(saved, [
    { day: '2026-10-15', route: 'DELETE /v1/leagues/:x', kind: 'Error: D1_ERROR: constraint failed for … code … token … at #: SQLITE_ERROR', count: 2, last_at: THURSDAY + 1000 },
  ]);
  const dump = JSON.stringify(saved);
  for (const leaked of [me.id, me.token, code, 'Atilla', 'Kahve']) assert.ok(!dump.includes(leaked), `sayaçta kişisel veri: ${leaked}`);
  // Beklenen hata (HttpError) sayılmıyor.
  assert.equal((await call(db, THURSDAY, 'GET', '/v1/league')).status, 401);
  assert.equal((await call(db, THURSDAY, 'DELETE', '/v1/leagues/ZZZZZZ', undefined, me)).status, 200);
  assert.equal((await rows(db)).length, 1);
  assert.deepEqual((await call(db, THURSDAY, 'GET', '/v1/health')).body.errors, { yesterday: 0, today: 2 });
  assert.deepEqual((await call(db, THURSDAY + DAY, 'GET', '/v1/health')).body.errors, { yesterday: 2, today: 0 });
  assert.deepEqual((await call(db, THURSDAY + 2 * DAY, 'GET', '/v1/health')).body.errors, { yesterday: 0, today: 0 });
});

test('Sağlık ucu son haftalık geçişi söylüyor; cron pazartesi geçen haftayı kapatıyor', async () => {
  const db = memoryDb();
  assert.equal((await call(db, THURSDAY, 'GET', '/v1/health')).body.rollover, null);
  // Hesaplı ilk istek geçen haftanın geçişini yapıyor (cron kaçarsa da).
  const me = await webAccount(db, THURSDAY);
  assert.equal((await call(db, THURSDAY, 'GET', '/v1/stars', undefined, me)).status, 200);
  assert.equal((await call(db, THURSDAY, 'GET', '/v1/health')).body.rollover, '2026-W41');
  // Pazartesi 00:05 UTC: cron W42'yi kapatıyor.
  assert.equal((await call(db, MONDAY_CRON - 60_000, 'GET', '/v1/health')).body.rollover, '2026-W41');
  await cron(db, MONDAY_CRON);
  const health = (await call(db, MONDAY_CRON, 'GET', '/v1/health')).body;
  assert.equal(health.week, '2026-W43');
  assert.equal(health.rollover, '2026-W42');
});

test('Cron\'un hatası da sayılıyor ve Cloudflare\'a gidiyor', async () => {
  const db = faulty(memoryDb());
  db.fail = /INSERT INTO rollovers/;
  db.error = () => new Error('D1_ERROR: Network connection lost.');
  await assert.rejects(cron(db, MONDAY_CRON), /Network connection lost/);
  db.fail = null;
  assert.deepEqual(
    (await rows(db)).map(({ route, kind, count }) => ({ route, kind, count })),
    [{ route: 'CRON weekly', kind: 'Error: D1_ERROR: Network connection lost.', count: 1 }],
  );
  assert.deepEqual((await call(db, MONDAY_CRON, 'GET', '/v1/health')).body.errors, { yesterday: 0, today: 1 });
});

test(`Hata satırları ${ERROR_RETENTION_DAYS} gün tutuluyor (haftalık temizlik)`, async () => {
  const db = memoryDb();
  for (const age of [ERROR_RETENTION_DAYS + 5, ERROR_RETENTION_DAYS - 5]) await recordError(db, MONDAY_CRON - age * DAY, 'GET /v1/league', new Error('eski'));
  assert.equal((await rows(db)).length, 2);
  await cron(db, MONDAY_CRON);
  assert.deepEqual((await rows(db)).map((row) => row.day), [dayId(MONDAY_CRON - (ERROR_RETENTION_DAYS - 5) * DAY)]);
});

test('Tablo yoksa (kod şemadan önce geldi): sağlık errors null, hata yine Cloudflare\'a, temizlik bozulmuyor', async () => {
  const db = faulty(memoryDb());
  await db.run('DROP TABLE server_errors');
  assert.deepEqual((await call(db, THURSDAY, 'GET', '/v1/health')).body.errors, null);
  const me = await webAccount(db, THURSDAY);
  db.fail = /FROM profiles/;
  db.error = () => new Error('D1_ERROR: boom');
  await assert.rejects(handle(request('GET', '/v1/stars', undefined, me), db, THURSDAY, OPTIONS), /boom/);
  db.fail = null;
  await cron(db, MONDAY_CRON);
  assert.equal((await call(db, MONDAY_CRON, 'GET', '/v1/health')).body.rollover, '2026-W42');
});
