/**
 * Tur 82: ortak sunucunun sözleşmesi.
 * - Lite modelinin izi: `/v1/health`'te ve isteklerde; uyuşmazlıkta 409 `model`.
 * - App Attest: hesabın her cihazının anahtarı (en yeni dördü) geçerli.
 * - Kayıt ucunda IP başına saatlik sınır ve başka sitelere kapalı.
 * - Adsız hesabın saklama süresi: 180 gün girilmeyen siliniyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAIN_IDS, LITE_MODEL, SyncedGame, advance, buy, modelId, newGame, weekId, type LeagueReport, type LiteState } from '../../lite-model/src/index';
import { KEYS_PER_PLAYER, UNNAMED_RETENTION_DAYS, handle, weekly, type Options } from '../src/app';
import type { Db } from '../src/db';
import { fakePki, type FakeDevice } from './fake-attest';
import { memoryDb } from './sqlite';

/** 2026-W42'nin perşembesi, öğlen. */
const THURSDAY = Date.UTC(2026, 9, 15, 12);
const DAY = 86_400_000;
const HOUR = 3_600_000;
const PKI = fakePki('TEAM123456.com.test.lite', THURSDAY);
const OPTIONS: Options = { attest: PKI.config };
/** Modeli değişmiş (yeni) sunucu: bugünün istemcisi ondan eski. */
const NEWER: Options = { ...OPTIONS, model: { version: LITE_MODEL.version + 1, fingerprint: 'aaaaaaaaaaaaaaaa' } };
/** Bugünün modelinden bir sonraki sürümü çalıştıran (yeni) istemcinin izi. */
const AHEAD = `${LITE_MODEL.version + 1}.bbbbbbbbbbbbbbbb`;

interface Account {
  id: string;
  token: string;
  device?: FakeDevice;
}

async function call(db: Db, now: number, method: string, path: string, body?: unknown, who?: Account, headers: Record<string, string> = {}, options = OPTIONS) {
  const all: Record<string, string> = { 'content-type': 'application/json', ...headers };
  if (who) all.authorization = `Bearer ${who.id}.${who.token}`;
  const response = await handle(
    new Request(`https://lig.test${path}`, { method, headers: all, body: body === undefined ? undefined : JSON.stringify(body) }),
    db,
    now,
    options,
  );
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Record<string, any> };
}

async function webAccount(db: Db, now: number, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const r = await call(db, now, 'POST', '/v1/players', { platform: 'web', ...extra }, undefined, headers);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { account: { id: r.body.id, token: r.body.token } as Account, state: r.body.save.state as LiteState };
}

/** Kanıtla: challenge → kanıt → kayıtlı anahtar. */
async function attest(db: Db, now: number, who: Account, device: FakeDevice = PKI.device()) {
  const challenge = await call(db, now, 'POST', '/v1/attest/challenge', {}, who);
  assert.equal(challenge.status, 200, JSON.stringify(challenge.body));
  return call(db, now, 'POST', '/v1/attest', { keyId: device.keyId, attestation: device.attest(challenge.body.challenge), challenge: challenge.body.challenge }, who);
}

function played(): LiteState {
  let s = newGame();
  s.cash = 1e5;
  for (const stage of [0, 1, 2] as const) {
    const r = buy(s, 'bakery', stage, 20);
    assert.ok(r.ok);
    s = r.state;
  }
  return advance(s, 600);
}

function report(state: LiteState, now: number, score: number): LeagueReport {
  return { week: weekId(now), score, city: state.city, stars: state.stars, cityEarned: state.earned, levels: CHAIN_IDS.map((id) => [...state.chains[id].levels]) };
}

/** iOS gibi gönder: gövdenin tam baytları üstüne bu cihazın onayı, modelin izi başlıkta. */
async function submit(db: Db, now: number, who: Account, device: FakeDevice, body: unknown, options = OPTIONS, model: string | null = modelId()) {
  const text = JSON.stringify(body);
  const headers: Record<string, string> = { 'x-attest-key': device.keyId, 'x-attest-assertion': device.assert(text), ...(model ? { 'x-lite-model': model } : {}) };
  return call(db, now, 'POST', '/v1/reports', body, who, headers, options);
}

// ------------------------------------------------------------ modelin izi

test('health: sunucunun Lite modelinin izi (canlı denetim depodakiyle karşılaştırıyor)', async () => {
  const db = memoryDb();
  const health = await call(db, THURSDAY, 'GET', '/v1/health');
  assert.equal(health.body.lite, modelId(LITE_MODEL));
  assert.match(health.body.lite, /^[1-9]\d*\.[0-9a-f]{16}$/);
  assert.equal((await call(db, THURSDAY, 'GET', '/v1/health', undefined, undefined, {}, NEWER)).body.lite, `${LITE_MODEL.version + 1}.aaaaaaaaaaaaaaaa`);
});

test('model: web/Android eşitlemesi izini söylüyor; eski istemciye "client", eski sunucuya "server", günlük oynatılmıyor', async () => {
  const db = memoryDb();
  const { account, state } = await webAccount(db, THURSDAY);
  const game = new SyncedGame(state);
  game.tick(30);
  game.act(['b', 'bakery', 0, 1]);
  const ops = game.journal.take();
  const body = (model?: unknown) => ({ base: 0, batch: 'model-batch-1', ops, rest: 0, ...(model === undefined ? {} : { model }) });

  // Sunucunun modeli yeni: istemci güncellenmeli. Kayıt aynı kalıyor.
  const older = await call(db, THURSDAY + 60_000, 'POST', '/v1/sync', body(modelId()), account, {}, NEWER);
  assert.equal(older.status, 409);
  assert.deepEqual(older.body, { error: 'model', reason: 'client', model: `${LITE_MODEL.version + 1}.aaaaaaaaaaaaaaaa` });
  // İstemcinin modeli yeni (sunucu henüz dağıtılmadı): istemci bekliyor.
  const ahead = await call(db, THURSDAY + 60_000, 'POST', '/v1/sync', body(AHEAD), account);
  assert.deepEqual(ahead.body, { error: 'model', reason: 'server', model: modelId() });
  // Aynı sürüm, başka iz (sürümü artırılmadan değişmiş model): oynatılmıyor, istemci bekliyor.
  const forked = await call(db, THURSDAY + 60_000, 'POST', '/v1/sync', body(`${LITE_MODEL.version}.ffffffffffffffff`), account);
  assert.deepEqual(forked.body, { error: 'model', reason: 'server', model: modelId() });
  // Bozuk iz.
  for (const bad of ['abc', 1, '0.715b431c8dd229da', '1.715B431C8DD229DA', `${LITE_MODEL.version}.short`]) {
    assert.deepEqual((await call(db, THURSDAY + 60_000, 'POST', '/v1/sync', body(bad), account)).body, { error: 'model' }, String(bad));
  }
  const save = await call(db, THURSDAY + 60_000, 'GET', '/v1/save', undefined, account);
  assert.equal(save.body.version, 0, 'uyuşmazlıkta günlük oynatılmamalı');

  // Aynı model: oynatılıyor.
  const ok = await call(db, THURSDAY + 60_000, 'POST', '/v1/sync', body(modelId()), account);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.version, 1);
  assert.deepEqual(ok.body.state, game.state);
});

test('model: izini söylemeyen (Tur 82\'den önceki) istemci sürüm 1 sayılıyor', async () => {
  const db = memoryDb();
  const { account } = await webAccount(db, THURSDAY);
  const sync = (options: Options) => call(db, THURSDAY + 60_000, 'POST', '/v1/sync', { base: 0, batch: 'old-client-1', ops: [['t', 5]], rest: 0 }, account, {}, options);
  const v1: Options = { ...OPTIONS, model: { version: 1, fingerprint: '1111111111111111' } };
  const v2: Options = { ...OPTIONS, model: { version: 2, fingerprint: '2222222222222222' } };
  assert.deepEqual((await sync(v2)).body, { error: 'model', reason: 'client', model: '2.2222222222222222' });
  assert.equal((await sync(v1)).status, 200);
});

test('model: sunucudaki oyunu okumak (GET /v1/save) ve taşıma kodu da izi denetliyor; uyuşmazlıkta kod yanmıyor', async () => {
  const db = memoryDb();
  const { account } = await webAccount(db, THURSDAY);
  // Web: GET'te sorgu parametresi (özel başlık eski sunucunun ön uçuşunu düşürürdü).
  assert.deepEqual((await call(db, THURSDAY, 'GET', `/v1/save?model=${modelId()}`, undefined, account, {}, NEWER)).body.reason, 'client');
  assert.deepEqual((await call(db, THURSDAY, 'GET', `/v1/save?model=${AHEAD}`, undefined, account)).body.reason, 'server');
  assert.equal((await call(db, THURSDAY, 'GET', `/v1/save?model=${modelId()}`, undefined, account)).status, 200);
  // iOS: başlıkta.
  assert.deepEqual((await call(db, THURSDAY, 'GET', '/v1/save', undefined, account, { 'x-lite-model': AHEAD })).body.reason, 'server');

  const link = await call(db, THURSDAY, 'POST', '/v1/link', {}, account);
  assert.equal(link.status, 201);
  const claim = (options: Options, model: string) => call(db, THURSDAY + 1_000, 'POST', '/v1/link/claim', { code: link.body.code, platform: 'android', model }, undefined, {}, options);
  assert.deepEqual((await claim(NEWER, modelId())).body, { error: 'model', reason: 'client', model: `${LITE_MODEL.version + 1}.aaaaaaaaaaaaaaaa` });
  assert.deepEqual((await claim(OPTIONS, AHEAD)).body, { error: 'model', reason: 'server', model: modelId() });
  const claimed = await claim(OPTIONS, modelId());
  assert.equal(claimed.status, 201, 'uyuşmazlıkta kod tüketilmemeli');
  assert.equal(claimed.body.id, account.id);
});

test('model: iOS gönderimi ve kaydı X-Lite-Model başlığıyla; uyuşmazlıkta onay sayacı ilerlemiyor, red yazılmıyor', async () => {
  const db = memoryDb();
  const reg = await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Atilla' });
  const me: Account = { id: reg.body.id, token: reg.body.token };
  const device = PKI.device();
  assert.equal((await attest(db, THURSDAY, me, device)).status, 200);
  const state = played();

  const stale = await submit(db, THURSDAY, me, device, report(state, THURSDAY, 500), NEWER);
  assert.deepEqual(stale.body, { error: 'model', reason: 'client', model: `${LITE_MODEL.version + 1}.aaaaaaaaaaaaaaaa` });
  const early = await submit(db, THURSDAY, me, device, report(state, THURSDAY, 500), OPTIONS, AHEAD);
  assert.equal(early.body.reason, 'server');
  const key = await db.first<{ counter: number }>('SELECT counter FROM attest_keys WHERE key_id = ?', device.keyId);
  assert.equal(key?.counter, 0, 'uyuşmazlıkta onay işlenmemeli');
  assert.equal((await db.all('SELECT * FROM rejects WHERE player_id = ?', me.id)).length, 0);
  assert.equal((await submit(db, THURSDAY, me, device, report(state, THURSDAY, 500))).status, 200);
  // Başlıksız (eski uygulama): sürüm 1.
  assert.equal((await submit(db, THURSDAY + 60_000, me, device, report(state, THURSDAY, 600), OPTIONS, null)).status, 200);

  // Kayıt yükleme (POST /v1/save) de.
  const text = JSON.stringify({ base: null, state: newGame() });
  const upload = (options: Options) =>
    call(db, THURSDAY + 120_000, 'POST', '/v1/save', JSON.parse(text), me, { 'x-attest-key': device.keyId, 'x-attest-assertion': device.assert(text), 'x-lite-model': modelId() }, options);
  assert.equal((await upload(NEWER)).body.reason, 'client');
  assert.equal((await upload(OPTIONS)).status, 200);
});

// ------------------------------------------------------------ App Attest

test('App Attest: hesabın her cihazının anahtarı geçerli (en yeni dördü); beşinci en eskisini düşürüyor', async () => {
  const db = memoryDb();
  assert.equal(KEYS_PER_PLAYER, 4);
  const reg = await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Atilla' });
  const me: Account = { id: reg.body.id, token: reg.body.token };
  const state = played();
  const phones = [PKI.device(), PKI.device(), PKI.device(), PKI.device(), PKI.device()];
  let at = THURSDAY;
  let score = 500;
  const send = (device: FakeDevice) => {
    at += 60_000;
    score += 10;
    return submit(db, at, me, device, report(state, THURSDAY, score));
  };
  // Kodla aynı hesabı paylaşan iki iPhone: ikisi de gönderebiliyor (biri öbürünün anahtarını düşürmüyor).
  assert.equal((await attest(db, at, me, phones[0])).status, 200);
  assert.equal((await attest(db, at + 1, me, phones[1])).status, 200);
  assert.equal((await send(phones[0]!)).status, 200);
  assert.equal((await send(phones[1]!)).status, 200);
  assert.equal((await send(phones[0]!)).status, 200);
  // Üç cihaz daha: en eskisi (ilk iPhone) düşüyor, öbürleri kalıyor.
  for (const [index, phone] of phones.slice(2).entries()) assert.equal((await attest(db, at + 10 + index, me, phone)).status, 200);
  assert.equal((await db.all('SELECT * FROM attest_keys WHERE player_id = ?', me.id)).length, KEYS_PER_PLAYER);
  assert.deepEqual((await send(phones[0]!)).body, { error: 'attest' });
  for (const phone of phones.slice(1)) assert.equal((await send(phone)).status, 200);
});

test('App Attest: aynı anahtarın yeniden kanıtı sayacı sıfırlamıyor (eski onay yeniden oynatılamıyor)', async () => {
  const db = memoryDb();
  const reg = await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Atilla' });
  const me: Account = { id: reg.body.id, token: reg.body.token };
  const device = PKI.device();
  const state = played();
  assert.equal((await attest(db, THURSDAY, me, device)).status, 200);
  const text = JSON.stringify(report(state, THURSDAY, 500));
  const headers = { 'x-attest-key': device.keyId, 'x-attest-assertion': device.assert(text) };
  assert.equal((await call(db, THURSDAY, 'POST', '/v1/reports', JSON.parse(text), me, headers)).status, 200);
  assert.equal((await submit(db, THURSDAY + 60_000, me, device, report(state, THURSDAY, 600))).status, 200);
  // Aynı anahtar yeniden kanıtlanıyor (uygulama "anahtar yok" sanınca): satır tek, sayaç yerinde.
  assert.equal((await attest(db, THURSDAY + 90_000, me, device)).status, 200);
  const rows = await db.all<{ counter: number }>('SELECT counter FROM attest_keys WHERE player_id = ?', me.id);
  assert.deepEqual(
    rows.map((row) => row.counter),
    [2],
  );
  const replayed = await call(db, THURSDAY + 120_000, 'POST', '/v1/reports', JSON.parse(text), me, headers);
  assert.deepEqual(replayed.body, { error: 'assertion', reason: 'counter' });
});

// ------------------------------------------------------------ kayıt ucu

test('kayıt: IP başına saatte 10 Lite hesabı; başka IP, sonraki saat ve ana oyunun sayacı ayrı', async () => {
  const db = memoryDb();
  const ip = { 'cf-connecting-ip': '203.0.113.7' };
  for (let k = 0; k < 10; k++) {
    const body = k % 3 === 0 ? { name: `Oyuncu ${k}` } : { platform: k % 3 === 1 ? 'web' : 'android' };
    assert.equal((await call(db, THURSDAY, 'POST', '/v1/players', body, undefined, ip)).status, 201, `hesap ${k + 1}`);
  }
  const busy = await call(db, THURSDAY + 1_000, 'POST', '/v1/players', { platform: 'web' }, undefined, ip);
  assert.equal(busy.status, 429);
  assert.equal(busy.body.error, 'busy');
  assert.ok(busy.body.retryAfter > 0 && busy.body.retryAfter <= 3_600, String(busy.body.retryAfter));
  // iOS da (Turnstile'ı atlayan yol).
  assert.equal((await call(db, THURSDAY + 1_000, 'POST', '/v1/players', { name: 'Deniz' }, undefined, ip)).status, 429);
  assert.equal((await call(db, THURSDAY + 1_000, 'POST', '/v1/players', { platform: 'web' }, undefined, { 'cf-connecting-ip': '203.0.113.8' })).status, 201);
  // Ana oyunun kayıt ucu kendi sayacında.
  assert.equal((await call(db, THURSDAY + 1_000, 'POST', '/v1/seed/players', undefined, undefined, ip)).status, 201);
  assert.equal((await call(db, THURSDAY + HOUR, 'POST', '/v1/players', { platform: 'web' }, undefined, ip)).status, 201, 'sonraki saat');
});

test('kayıt: geçersiz istek sayılmıyor; başka sitenin sayfası hesap açamıyor', async () => {
  const db = memoryDb();
  const ip = { 'cf-connecting-ip': '198.51.100.4' };
  for (let k = 0; k < 12; k++) assert.equal((await call(db, THURSDAY, 'POST', '/v1/players', { name: 'x' }, undefined, ip)).status, 400);
  for (let k = 0; k < 12; k++) {
    assert.deepEqual((await call(db, THURSDAY, 'POST', '/v1/players', { platform: 'web' }, undefined, { ...ip, origin: 'https://kotu.example' })).body, { error: 'origin' });
  }
  assert.equal((await call(db, THURSDAY, 'POST', '/v1/players', { platform: 'web' }, undefined, { ...ip, origin: 'https://catikur.github.io' })).status, 201);
  assert.equal((await call(db, THURSDAY, 'POST', '/v1/players', { platform: 'android' }, undefined, { ...ip, origin: 'https://localhost' })).status, 201);
  assert.equal((await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Atilla' }, undefined, ip)).status, 201);
});

// ------------------------------------------------------------ adsız hesabın saklama süresi

test('adsız hesap: 180 gün girilmeyen siliniyor (kayıt ve cihazlarıyla); adı olan, yakında giren ve ana oyunun hesabı kalıyor', async () => {
  const db = memoryDb();
  assert.equal(UNNAMED_RETENTION_DAYS, 180);
  const idle = await webAccount(db, THURSDAY);
  const active = await webAccount(db, THURSDAY);
  const named = await webAccount(db, THURSDAY, { name: 'Atilla' });
  const ios = await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Deniz' });
  const capital = await call(db, THURSDAY, 'POST', '/v1/seed/players');
  assert.equal(capital.status, 201);
  // Biri 100. günde oynuyor (son girişi o gün).
  const later = THURSDAY + 100 * DAY;
  const back = await call(db, later, 'POST', '/v1/sync', { base: 0, batch: 'active-back-1', ops: [['t', 5]], rest: 0, model: modelId() }, active.account);
  assert.equal(back.status, 200, JSON.stringify(back.body));
  // Bir link kodu da (silinince gitmeli).
  assert.equal((await call(db, THURSDAY, 'POST', '/v1/link', {}, idle.account)).status, 201);

  const exists = async (id: string) => (await db.first('SELECT 1 AS x FROM players WHERE id = ?', id)) !== null;
  // 175. gün (25 hafta sonra, haftalık temizlik): kimse silinmiyor.
  await weekly(db, THURSDAY + 175 * DAY);
  assert.ok(await exists(idle.account.id));
  // 182. gün (bir sonraki haftalık temizlik): girilmeyen adsız hesap ve her satırı gidiyor; öbürleri kalıyor.
  await weekly(db, THURSDAY + 182 * DAY);
  assert.equal(await exists(idle.account.id), false, 'girilmeyen adsız hesap silinmeli');
  for (const table of ['tokens', 'saves', 'profiles', 'links']) {
    assert.equal((await db.all(`SELECT * FROM ${table} WHERE player_id = ?`, idle.account.id)).length, 0, table);
  }
  assert.equal((await call(db, THURSDAY + 182 * DAY, 'GET', '/v1/save', undefined, idle.account)).status, 401);
  for (const id of [active.account.id, named.account.id, ios.body.id, capital.body.id]) assert.ok(await exists(id), id);
  // Son girişinden 182 gün sonra öbürü de.
  await weekly(db, later + 182 * DAY);
  assert.equal(await exists(active.account.id), false);
  for (const id of [named.account.id, ios.body.id, capital.body.id]) assert.ok(await exists(id), id);
});

// ------------------------------------------------------------ e-postayla silme (yönetici yordamı)

test('e-postayla silme (packages/lite-league/README.md): oyuncu satırı silinince hesap hemen kapanıyor ve hiçbir tabloda görünmüyor; haftalık temizlik her satırını siliyor', async () => {
  const db = memoryDb();
  const state = played();
  const reg = await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Atilla' });
  const me: Account = { id: reg.body.id, token: reg.body.token };
  const device = PKI.device();
  assert.equal((await attest(db, THURSDAY, me, device)).status, 200);
  assert.equal((await submit(db, THURSDAY, me, device, report(state, THURSDAY, 500))).status, 200);
  const friendReg = await call(db, THURSDAY, 'POST', '/v1/players', { name: 'Deniz' });
  const friend: Account = { id: friendReg.body.id, token: friendReg.body.token };
  const league = await call(db, THURSDAY, 'POST', '/v1/leagues', { name: 'Ofis' }, me);
  assert.equal((await call(db, THURSDAY, 'POST', '/v1/leagues/join', { code: league.body.code }, friend)).status, 200);
  // iOS: kayıt yüklü ve taşıma kodu açık.
  const text = JSON.stringify({ base: null, state });
  const upload = await call(db, THURSDAY + 60_000, 'POST', '/v1/save', JSON.parse(text), me, { 'x-attest-key': device.keyId, 'x-attest-assertion': device.assert(text) });
  assert.equal(upload.status, 200, JSON.stringify(upload.body));
  assert.equal((await call(db, THURSDAY + 60_000, 'POST', '/v1/link', {}, me)).status, 201);

  // Yönetici, D1 konsolunda: e-postadaki kimlikle (uygulamanın gösterdiği ilk 8 hane) bul, adı denetle,
  // sonra yalnız oyuncu satırını sil.
  const found = await db.all<{ id: string; name: string; platform: string }>(
    'SELECT p.id AS id, p.name AS name, p.created_at AS created_at, f.platform AS platform, f.at AS at FROM players p LEFT JOIN profiles f ON f.player_id = p.id WHERE p.id LIKE ?',
    `${me.id.slice(0, 8)}%`,
  );
  assert.deepEqual(
    found.map((row) => [row.id, row.name, row.platform]),
    [[me.id, 'Atilla', 'ios']],
  );
  await db.run('DELETE FROM players WHERE id = ?', me.id);

  // Hemen: anahtarı geçmiyor; arkadaşın tablolarında yok.
  assert.equal((await call(db, THURSDAY + 1_000, 'GET', '/v1/league', undefined, me)).status, 401);
  const leagues = await call(db, THURSDAY + 1_000, 'GET', '/v1/leagues', undefined, friend);
  assert.deepEqual(
    leagues.body.leagues[0].members.map((m: { name: string }) => m.name),
    ['Deniz'],
  );
  const stars = await call(db, THURSDAY + 1_000, 'GET', '/v1/stars', undefined, friend);
  assert.ok(!JSON.stringify(stars.body).includes('Atilla'));

  // Haftalık temizlikten (pazartesi) sonra hiçbir satırda kimliği yok; dolu ligin kuruculuğu arkadaşa geçti.
  await weekly(db, THURSDAY + 5 * DAY);
  for (const table of ['league_members', 'groups', 'reports', 'rejects', 'attest_keys', 'attest_challenges', 'tokens', 'saves', 'profiles', 'links', 'seed_verified', 'seed_gaps']) {
    assert.equal((await db.all(`SELECT * FROM ${table} WHERE player_id = ?`, me.id)).length, 0, table);
  }
  assert.deepEqual(await db.all('SELECT owner FROM leagues WHERE code = ?', league.body.code), [{ owner: friend.id }]);
});
