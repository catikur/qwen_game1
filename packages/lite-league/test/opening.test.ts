/**
 * Lite 2'nin liginin açılışı (docs/LITE-2-TASARIMI.md §7): sunucu günler önce
 * dağıtılıyor, `LITE2_LEAGUE`'deki pazartesi 00:00 UTC'de kendiliğinden açılıyor.
 * Eski ligin son haftası bölümleri işliyor; sonraki haftalarda bölüm yenininki.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAIN_IDS } from '../../lite-model/src/index';
import { weekly, type Options } from '../src/app';
import { APPLE_ATTEST } from '../src/attest';
import type { Db } from '../src/db';
import { cityAt, openingOf } from '../src/opening';
import { MODEL, Player, account, call, type Account } from './city';
import { memoryDb } from './sqlite';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MONDAY = Date.UTC(2027, 0, 4);
const SETTING = '2027-01-04';
const at = (now: number, setting = SETTING): Options => ({ attest: APPLE_ATTEST, city: cityAt(setting, now) });

test('açılış ayarı: kapalı, açık ya da bir pazartesi günü; tanınmayan değer kapalı', () => {
  assert.deepEqual(['0', undefined, '', '1', SETTING, '2027-01-05', '2027-13-40', '2027-1-4', 'evet'].map(openingOf), [null, null, null, 0, MONDAY, null, null, null, null]);
  assert.deepEqual([cityAt('0', MONDAY), cityAt('1', MONDAY)], [{ open: false }, { open: true, from: 0 }]);
  assert.deepEqual([cityAt(SETTING, MONDAY - 1), cityAt(SETTING, MONDAY)], [{ open: false, from: MONDAY }, { open: true, from: MONDAY }]);
});

test('pazartesi 00:00 UTC: bir milisaniye önce kapalı, o anda açık; sağlık günü önceden söylüyor', async () => {
  const db = memoryDb();
  const ask = (now: number, setting = SETTING) => call(db, now, 'POST', '/v2/players', { platform: 'web', model: MODEL }, undefined, at(now, setting));
  const health = async (now: number, setting = SETTING) => {
    const { city, opens } = (await call(db, now, 'GET', '/v1/health', undefined, undefined, at(now, setting))).body;
    return [city, opens];
  };
  assert.deepEqual([(await ask(MONDAY - 1)).body, await health(MONDAY - 1)], [{ error: 'closed' }, [0, SETTING]]);
  assert.deepEqual([(await ask(MONDAY)).status, await health(MONDAY)], [201, [1, null]]);
  assert.deepEqual(await health(MONDAY, '0'), [0, null]);
});

for (const by of ['cron', 'istek'] as const) test(`eski ligin son haftası bölümleri işliyor; açılıştan sonra bölümü yalnız yeni lig değiştiriyor (${by})`, async () => {
  const db = memoryDb();
  const now = MONDAY - 3 * DAY;
  const old = (await call(db, now, 'POST', '/v1/players', { platform: 'web', name: 'Eski' }, undefined, at(now))).body as Account;
  const fresh = (await call(db, now, 'POST', '/v1/players', { platform: 'web', name: 'Yeni' }, undefined, at(now))).body as Account;
  const division = async (p: Account) => (await db.first<{ division: number }>('SELECT division FROM players WHERE id = ?', p.id))!.division;
  /** O haftanın eski liginde, bölümünün birincisi. */
  const first = async (week: string, who: Account, group: number): Promise<void> => {
    await db.run('INSERT INTO groups (week, player_id, division, group_no) VALUES (?, ?, ?, ?)', week, who.id, await division(who), group);
    await db.run('INSERT INTO reports (player_id, week, score, city, stars, city_earned, levels, at) VALUES (?, ?, 50, 1, 0, 1, ?, 0)', who.id, week, JSON.stringify(CHAIN_IDS.map(() => [0, 0, 0])));
  };
  /** Haftanın işleri: cron ya da, o kaçtıysa, haftanın ilk istekleri (önce eski oyundan). */
  const week = async (now2: number): Promise<void> => {
    if (by === 'cron') return await weekly(db, now2, at(now2).city);
    for (const [path, who] of [['/v1/league', old], [`/v2/league?model=${MODEL}`, fresh]] as const) assert.equal((await call(db, now2, 'GET', path, undefined, who, at(now2))).status, 200, path);
  };
  await first('2026-W53', old, 0);
  await week(MONDAY + 5 * 60_000);
  assert.deepEqual([await division(old), await division(fresh)], [1, 0]);

  // Açılış haftası: biri eski oyunun açık kalmış sekmesinde, öteki yeni oyunda birinci.
  await first('2027-W01', old, 0);
  await db.run("INSERT INTO city_groups (week, player_id, division, group_no) VALUES ('2027-W01', ?, 0, 0)", fresh.id);
  await db.run("INSERT INTO city_scores (player_id, week, score, at) VALUES (?, '2027-W01', 5000, 0)", fresh.id);
  for (const minutes of [5, 90]) await week(MONDAY + 7 * DAY + minutes * 60_000);
  assert.deepEqual([await division(old), await division(fresh)], [1, 1]);
  for (const table of ['rollovers', 'city_rollovers']) assert.equal((await db.all(`SELECT week FROM ${table} WHERE week = '2027-W01'`)).length, 1, table);
});

test('açılıştan önce haftalık iş eskisi gibi: yeni ligin geçişi yok', async () => {
  const db = memoryDb();
  await weekly(db, MONDAY - 7 * DAY + HOUR, at(MONDAY - 7 * DAY).city);
  assert.deepEqual([(await db.all('SELECT week FROM rollovers')).length, (await db.all('SELECT week FROM city_rollovers')).length], [1, 0]);
});

test('eski hesabın yıldızı açılıştan önceki bir ana yazılamıyor', async () => {
  const db = memoryDb();
  const who = await account(db, MONDAY - 100 * DAY);
  const p = new Player(db, who, MONDAY - 30 * DAY);
  for (let n = 0; n < 4; n++) p.city(n);
  p.now = MONDAY + 12 * HOUR;
  const send = async (): Promise<Record<string, any>> => {
    const r = await call(db, p.server, 'POST', '/v2/sync', p.body(), who, at(p.server));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    p.ops = [];
    return r.body;
  };
  const past = await send();
  assert.deepEqual([past.sold, past.stars], [4, 0]);
  p.city(5);
  assert.equal((await send()).stars, p.h.cities[4]!.stars);
});
