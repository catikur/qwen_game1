/**
 * Tur 87: işletmecinin D1 sorguları (`ops.sql`). Konsolun kaldırdığı biçimde
 * (her ifade tek satırda, açıklamalarda `;` ve tırnak yok); okuma bölümü
 * yalnız SELECT; her sorgu bugünkü şemada çalışıyor; düzeltmeler uygunsuz adı
 * süzgeçten geçen nötr bir ada çeviriyor ve tablolardan kaldırıyor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cleanName, handle, offensiveName, type Options } from '../src/app';
import type { Db } from '../src/db';
import { recordError } from '../src/watch';
import { fakePki } from './fake-attest';
import { memoryDb } from './sqlite';

/** Testler /tmp'de tek parça koşuyor: depo kökü cwd'den. */
function repo(path: string): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) dir = dirname(dir);
  return join(dir, path);
}

const OPS = readFileSync(repo('packages/lite-league/ops.sql'), 'utf8');
const NOW = Date.now();
const OPTIONS: Options = { attest: fakePki('TEAM123456.com.test.lite', NOW).config };

interface Query {
  /** Hemen üstündeki açıklama satırı. */
  title: string;
  sql: string;
  section: 'read' | 'fix';
}

function queries(): Query[] {
  const out: Query[] = [];
  let section: Query['section'] | null = null;
  let title = '';
  for (const line of OPS.split('\n')) {
    if (line.startsWith('-- == Okuma')) section = 'read';
    else if (line.startsWith('-- == Düzeltme')) section = 'fix';
    else if (line.startsWith('--')) title = line.slice(2).trim();
    else if (line.trim() !== '') {
      assert.ok(section, `bölümsüz ifade: ${line}`);
      out.push({ title, sql: line, section });
      title = '';
    }
  }
  return out;
}

async function call(db: Db, method: string, path: string, body?: unknown, who?: { id: string; token: string }) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${who.id}.${who.token}`;
  const response = await handle(new Request(`https://lig.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), db, NOW, OPTIONS);
  return { status: response.status, body: (await response.json()) as Record<string, any> };
}

test('ops.sql: konsolun kaldırdığı biçimde (her ifade tek satır, açıklamada ; ve tırnak yok)', () => {
  for (const line of OPS.split('\n')) {
    if (line.startsWith('--')) assert.doesNotMatch(line, /[;'"]/, `açıklama konsolu bozar: ${line}`);
  }
  const all = queries();
  assert.ok(all.length >= 14, `${all.length} sorgu`);
  for (const query of all) {
    assert.ok(query.title, `açıklamasız sorgu: ${query.sql}`);
    assert.ok(query.sql.endsWith(';') && query.sql.indexOf(';') === query.sql.length - 1, `tek satırda tek ifade değil: ${query.sql}`);
  }
  assert.ok(all.filter((query) => query.section === 'read').every((query) => /^SELECT /.test(query.sql)), 'okuma bölümünde yazan ifade');
  assert.ok(all.filter((query) => query.section === 'fix').every((query) => /^(UPDATE|DELETE) /.test(query.sql)));
  // Yazan her ifade tek satırı hedefliyor (yer tutucuyla).
  for (const query of all.filter((query) => query.section === 'fix')) assert.match(query.sql, / WHERE (id|code) = '[A-Z_]+';$/, query.sql);
});

test('ops.sql: okuma sorguları bugünkü şemada, dolu bir veritabanında çalışıyor', async () => {
  const db = memoryDb();
  const web = await call(db, 'POST', '/v1/players', { platform: 'web', name: 'Kahveci' });
  assert.equal(web.status, 201);
  const me = { id: web.body.id, token: web.body.token };
  assert.equal((await call(db, 'POST', '/v1/leagues', { name: 'Kahve Ligi' }, me)).status, 201);
  await recordError(db, NOW, 'GET /v1/league', new Error('D1_ERROR: boom'));
  await db.run(
    `INSERT INTO seed_verified (player_id, week, id, company, ceo, score, curve, code, code_key, idle, at) VALUES (?, '2026-W42', 'row1', 'Kaba Şirket', NULL, 1000, '[]', 'CF1.x', 'k1', 0, ?)`,
    me.id,
    NOW,
  );
  const results = new Map<string, unknown[]>();
  for (const query of queries().filter((query) => query.section === 'read')) {
    const rows = await db.all(query.sql.replaceAll('ARANAN', query.sql.includes('FROM players') ? 'Kahve' : 'Kaba'));
    results.set(query.title, rows);
  }
  const find = (prefix: string) => [...results].find(([title]) => title.startsWith(prefix))?.[1] ?? [];
  assert.equal(find('Sunucu hataları').length, 1);
  assert.equal(find('Haftalık geçişler').length, 1, 'hesaplı istek geçen haftayı kapattı');
  assert.deepEqual(find('Hesaplar platforma göre'), [{ platform: 'web', hesap: 1, son_7_gun: 1 }]);
  assert.equal(find('Lite özel ligleri').length, 1);
  assert.equal(find('Oyuncu adını ara').length, 1);
  assert.equal(find('Tohum Ligi şirket adını ara').length, 1);
});

test('ops.sql: düzeltmeler uygunsuz adı süzgeçten geçen nötr ada çeviriyor, şirket satırını kaldırıyor', async () => {
  const db = memoryDb();
  const web = await call(db, 'POST', '/v1/players', { platform: 'web', name: 'Kahveci' });
  const me = { id: web.body.id as string, token: web.body.token as string };
  const league = await call(db, 'POST', '/v1/leagues', { name: 'Kahve Ligi' }, me);
  const code = league.body.code as string;
  // Süzgeçten kaçmış ad (konsolda düzeltilecek olan).
  await db.run("UPDATE players SET name = 'Kaba Ad' WHERE id = ?", me.id);
  await db.run("UPDATE leagues SET name = 'Kaba Lig' WHERE code = ?", code);
  await db.run("INSERT INTO seed_leagues (code, name, created_at) VALUES ('QWERTY', 'Kaba Lig', ?)", NOW);
  await db.run(
    `INSERT INTO seed_verified (player_id, week, id, company, ceo, score, curve, code, code_key, idle, at) VALUES (?, '2026-W42', 'row1', 'Kaba Şirket', NULL, 1000, '[]', 'CF1.x', 'k1', 0, ?)`,
    me.id,
    NOW,
  );
  const fixes = queries().filter((query) => query.section === 'fix');
  const fill = (sql: string) =>
    sql.replace("'HESAP_KIMLIGI'", `'${me.id}'`).replace("'LIG_KODU'", sql.includes('seed_leagues') ? "'QWERTY'" : `'${code}'`).replace("'SATIR_KIMLIGI'", "'row1'");
  for (const query of fixes) assert.equal(await db.run(fill(query.sql)), 1, `tek satır değişmeli: ${query.sql}`);
  const player = await db.first<{ name: string }>('SELECT name FROM players WHERE id = ?', me.id);
  assert.equal(player?.name, `Oyuncu ${me.id.slice(0, 4)}`);
  const leagueName = (await db.first<{ name: string }>('SELECT name FROM leagues WHERE code = ?', code))?.name;
  assert.equal(leagueName, `Lig ${code}`);
  assert.equal((await db.first<{ name: string }>("SELECT name FROM seed_leagues WHERE code = 'QWERTY'"))?.name, 'Lig QWERTY');
  assert.equal(await db.first("SELECT 1 AS x FROM seed_verified WHERE id = 'row1'"), null);
  // Yeni adlar sunucunun kendi kurallarından geçiyor (oyuncu yeniden adlandırırsa da süzgeç aynı).
  for (const name of [player!.name, leagueName!, 'Lig QWERTY']) {
    assert.equal(cleanName(name, 24), name);
    assert.equal(offensiveName(name), false);
  }
  assert.equal(cleanName(player!.name), player!.name, 'Lite adının sınırında');
  // Ligin üyesi ve tablosu yerinde; yeni ad görünüyor.
  const mine = await call(db, 'GET', '/v1/leagues', undefined, me);
  assert.deepEqual(mine.body.leagues.map((row: { name: string }) => row.name), [`Lig ${code}`]);
});
