/**
 * Tur 87: canlı denetimin işletme adımı. Haftalık geçiş gecikince katı kipte
 * kırmızı (haftanın ilk saati hariç); dünkü beklenmedik hata günlük koşuda
 * kırmızı, başka koşuda uyarı; Tur 87'den eski sunucu ve eksik tablo uyarı.
 * Sunucunun kendi işleyicisiyle de (`handle`) uçtan uca.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cron, handle, type Options } from '../src/app';
import type { Db } from '../src/db';
import { recordError } from '../src/watch';
import { readWatch, watchReport, type WatchHealth } from '../scripts/liveCheck';
import { fakePki } from './fake-attest';
import { memoryDb } from './sqlite';

/** 2026-W43'ün pazartesisi 00:00 UTC. */
const MONDAY = Date.UTC(2026, 9, 19);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const OPTIONS: Options = { attest: fakePki('TEAM123456.com.test.lite', MONDAY).config };
const STRICT = { strict: true, daily: false };
const PR = { strict: false, daily: false };
const DAILY = { strict: true, daily: true };

const ok = (health: Partial<WatchHealth>) => ({ status: 'ok' as const, health: { week: '2026-W43', rollover: '2026-W42', errors: { yesterday: 0, today: 0 }, ...health } });

test('Geçiş yapılmış, hata yok: yeşil', () => {
  const report = watchReport(ok({}), MONDAY + 6 * HOUR, DAILY);
  assert.equal(report.code, 0);
  assert.deepEqual(report.lines, ['Haftalık geçiş yapıldı: 2026-W42.', 'Dün beklenmedik sunucu hatası yok.']);
});

test('Geçiş gecikti: katı kipte kırmızı, PR\'da uyarı, haftanın ilk saatinde bekleniyor', () => {
  const late = ok({ rollover: '2026-W41' });
  const strict = watchReport(late, MONDAY + 6 * HOUR, STRICT);
  assert.equal(strict.code, 1);
  assert.match(strict.lines[0]!, /^::error::Geçen haftanın \(2026-W42\) bölüm değişimi yapılmamış \(son: 2026-W41\)/);
  const pr = watchReport(late, MONDAY + 6 * HOUR, PR);
  assert.equal(pr.code, 0);
  assert.match(pr.lines[0]!, /^::warning::/);
  const early = watchReport(late, MONDAY + 3 * 60_000, STRICT);
  assert.equal(early.code, 0);
  assert.match(early.lines[0]!, /henüz yok \(hafta 3 dakika önce başladı/);
  // Hiç geçiş yok (yeni veritabanı, hiç oyuncu gelmemiş).
  assert.match(watchReport(ok({ rollover: null }), MONDAY + 2 * DAY, STRICT).lines[0]!, /son: hiç/);
});

test('Dünkü hata: günlük koşuda kırmızı, birleşmede ve elle uyarı; bugünkü bilgi', () => {
  const errors = ok({ errors: { yesterday: 3, today: 1 } });
  const daily = watchReport(errors, MONDAY + 6 * HOUR, DAILY);
  assert.equal(daily.code, 1);
  assert.match(daily.lines[1]!, /^::error::Dün 3 beklenmedik sunucu hatası \(HTTP 500\)\. .*ops\.sql/);
  assert.equal(daily.lines[2], 'Bugün şimdiye kadar 1 beklenmedik hata.');
  const merge = watchReport(errors, MONDAY + 6 * HOUR, STRICT);
  assert.equal(merge.code, 0);
  assert.match(merge.lines[1]!, /^::warning::Dün 3/);
});

test('Tur 87\'den eski sunucu ve eksik tablo uyarı; okunamayan sağlık ucu hata', async () => {
  const old = watchReport({ status: 'ok', health: { week: '2026-W43' } }, MONDAY + 6 * HOUR, DAILY);
  assert.equal(old.code, 0);
  assert.match(old.lines[0]!, /^::warning::Canlı sunucu Tur 87'den eski/);
  const noTable = watchReport(ok({ errors: null }), MONDAY + 6 * HOUR, DAILY);
  assert.equal(noTable.code, 0);
  assert.match(noTable.lines[1]!, /^::warning::Hata sayacının tablosu yok/);
  const down = await readWatch('https://lig.test', async () => new Response('x', { status: 503 }));
  assert.deepEqual(watchReport(down, MONDAY, PR), { lines: ['::error::Sağlık ucu okunamadı: HTTP 503'], code: 1 });
  const thrown = await readWatch('https://lig.test', async () => {
    throw new Error('ağ yok');
  });
  assert.equal(watchReport(thrown, MONDAY, PR).code, 1);
});

/** Denetim sunucunun kendi işleyicisine: `fetch` yerine `handle`. */
function server(db: Db, now: number): typeof fetch {
  return async (input) => handle(new Request(String(input)), db, now, OPTIONS);
}

test('Uçtan uca: sunucunun sağlık ucuyla cron kaçınca kırmızı, cron sonrası ve dünkü hatada doğru', async () => {
  const db = memoryDb();
  // Geçen pazartesinin cron'u W41'i kapattı; bu pazartesininki koşmadı.
  await cron(db, MONDAY - 7 * DAY + 5 * 60_000);
  const missed = watchReport(await readWatch('https://lig.test', server(db, MONDAY + 6 * HOUR)), MONDAY + 6 * HOUR, DAILY);
  assert.equal(missed.code, 1);
  assert.match(missed.lines[0]!, /2026-W42.*son: 2026-W41/);
  await cron(db, MONDAY + 5 * 60_000);
  await recordError(db, MONDAY - HOUR, 'GET /v1/league', new Error('D1_ERROR: boom'));
  const after = watchReport(await readWatch('https://lig.test', server(db, MONDAY + 6 * HOUR)), MONDAY + 6 * HOUR, DAILY);
  assert.equal(after.lines[0], 'Haftalık geçiş yapıldı: 2026-W42.');
  assert.match(after.lines[1]!, /^::error::Dün 1 beklenmedik/);
  assert.equal(after.code, 1);
});
