/**
 * Lite 2'nin sunucusu (Tur 128, docs/LITE-2-TASARIMI.md §4.6 ve §6).
 *
 * Holding ve haftanın şehri. Sunucu yetkili: cihaz ne yaptığını gönderiyor,
 * sayıyı aynı modelle sunucu buluyor. Hesap, ad, bölüm ve özel ligler bugünkü
 * Lite ile ortak (`accounts.ts`); puanlar ve gruplar ayrı tablolarda (`city_…`).
 *
 * Uçlar (`Options.city.open` değilse hepsi 503 `closed`; istekte modelin izi,
 * uyuşmazlıkta 409 `model`):
 * - `POST /v2/players {platform, model, turnstile?}` → {id, token}: adsız, sessiz hesap
 * - `POST /v2/sync {model, now, batch, ops, draft?, start?}` → holding, kök, yıldızlar
 * - `GET  /v2/league` → bu haftaki grubum, bugünkü hakkım (GET'lerde iz `?model=`)
 * - `POST /v2/runs {model, week}` → bugünün hakkını başlat ya da sürdür
 * - `POST /v2/runs/finish {model, week, day, moves}` → hamleleri oynat, değeri yaz
 * - `GET  /v2/leagues`, `GET /v2/stars` → özel liglerim ve yıldızlar Lite 2'nin puanlarıyla
 *   (lig kurma, katılma, ayrılma: `/v1/leagues…`; ad ve hesap silme: `/v1/players/me`)
 * - `POST /v2/link {model}` → başka cihaza taşıma kodu (10 dakika)
 * - `POST /v2/link/claim {code, platform, model}` → kodla hesabı bu cihaza al
 */
import {
  JOURNAL,
  LITE2_MODEL,
  WEEK,
  applyOps,
  readHolding,
  replay,
  result,
  shiftHolding,
  validMove,
  validOp,
  validSetup,
  weekCity,
  type Holding,
  type HoldingOp,
  type Sale,
} from '../../lite2-model/src/index';
import { weekId } from '../../lite-model/src/index';
import { checkOrigin, compareModel, issueLink, modelClaim, openAccount, platformOf, requireName, takeLink, type Player } from './accounts';
import type { Options } from './app';
import { CITY, groupRows, joinGroup, myLeagues, standings, starsBoard } from './boards';
import type { Db } from './db';
import { HttpError, json, readJson } from './http';
import { touchSeen, type Platform } from './saves';

/** Eşitleme gövdesi (bayt): ilk gönderim bütün holdingi taşıyor (şehir başına ~200 bayt). */
const MAX_BODY = 1_048_576;
/** Bir gönderimde en çok eylem. */
const MAX_OPS = 200;
/** Yıldızı sayılan iki satış arası en az (ms): kimse bir dakikada şehir bitirmiyor. */
const SALE_GAP = 60_000;
/** Son gönderimlerin kimlikleri: yanıtı kaybolanın tekrarı tanınıyor. */
const RECENT_BATCHES = 16;
/** Aynı anda yazan cihazlardan sonra kaç kez yeniden deneniyor. */
const ATTEMPTS = 4;
const DAY_MS = 86_400_000;
/** Bitmiş ve yanmış haklar (hamleleriyle) bu kadar gün saklanıyor. */
const RUN_DAYS = 28;
/** Tarihin gösterebildiği en uzak an. */
const FAR = 8.64e15;

const checkModel = (request: Request, options: Options, body?: Record<string, unknown>): void => compareModel(modelClaim(request, body), options.city?.model ?? LITE2_MODEL);

// ------------------------------------------------------------ hesap

export async function registerCity(request: Request, db: Db, now: number, options: Options): Promise<Response> {
  checkOrigin(request);
  const body = await readJson(request);
  const platform = platformOf(body.platform);
  checkModel(request, options, body);
  return json({ ...(await openAccount(request, db, now, options, { platform, name: '', turnstile: body.turnstile })), name: '' }, 201);
}

export async function claimCityLink(request: Request, db: Db, now: number, options: Options): Promise<Response> {
  const body = await readJson(request);
  const platform = platformOf(body.platform);
  // Kod tüketilmeden: uyuşmazlık geçince aynı kod yeniden denenebiliyor.
  checkModel(request, options, body);
  const { player, token } = await takeLink(db, body.code, platform, now);
  return json({ id: player.id, token, name: player.name }, 201);
}

export async function cityRoute(route: string, request: Request, db: Db, me: Player, platform: Platform, now: number, options: Options): Promise<Response> {
  if (request.method === 'GET') checkModel(request, options);
  switch (route) {
    case 'GET /v2/league':
      return json(await cityLeague(db, me, now));
    case 'GET /v2/leagues':
      return json(await myLeagues(db, CITY, me, now));
    case 'GET /v2/stars':
      return json(await starsBoard(db, CITY, me));
    case 'POST /v2/runs':
      return await startRun(request, db, me, now, options);
    case 'POST /v2/runs/finish':
      return await finishRun(request, db, me, now, options);
    case 'POST /v2/sync':
      return await syncHolding(request, db, me, platform, now, options);
    case 'POST /v2/link':
      checkModel(request, options, await readJson(request));
      // Holding sunucuda olmalı: kodu giren cihaz onu alacak.
      if (!(await db.first('SELECT 1 AS x FROM city_holdings WHERE player_id = ?', me.id))) throw new HttpError(409, 'save');
      return json(await issueLink(db, me, now), 201);
  }
  throw new HttpError(404, 'route');
}

// ------------------------------------------------------------ holding

interface HoldingRow {
  version: number;
  state: string;
  root: number;
  stars: number;
  sold: number;
  last_sale: number;
  prize: number;
  draft: string | null;
  batches: string;
}

interface Upload {
  /** Cihazın saati eksi sunucununki, ters işaretli: cihazın anına eklenince sunucununki. */
  shift: number;
  batch: string;
  ops: HoldingOp[];
  /** Yoksa cihaz yarım şehrini söylemiyor (yeni bağlanan cihaz): sunucudaki yanıtta. */
  draft?: string | null;
  start?: { holding: Holding; root: number };
}

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

function readUpload(body: Record<string, unknown>, now: number): Upload {
  if (!Number.isFinite(body.now) || Math.abs(body.now as number) > FAR) throw new HttpError(400, 'now');
  if (typeof body.batch !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(body.batch)) throw new HttpError(400, 'batch');
  if (!Array.isArray(body.ops) || body.ops.length > MAX_OPS || !body.ops.every(validOp)) throw new HttpError(400, 'ops');
  const upload: Upload = { shift: now - (body.now as number), batch: body.batch, ops: body.ops };
  if (body.draft !== undefined) {
    const { setup, moves } = isRecord(body.draft) ? body.draft : ({} as Record<string, unknown>);
    if (body.draft !== null && !(validSetup(setup) && Array.isArray(moves) && moves.length <= JOURNAL.maxMoves && moves.every(validMove))) throw new HttpError(400, 'draft');
    upload.draft = body.draft === null ? null : JSON.stringify({ setup, moves });
  }
  if (body.start !== undefined) {
    const { holding, root } = isRecord(body.start) ? body.start : ({} as Record<string, unknown>);
    if (!isRecord(holding) || !Number.isInteger(root) || (root as number) < 0 || (root as number) > 0xffffffff) throw new HttpError(400, 'start');
    const h = shiftHolding(readHolding(holding, body.now as number), upload.shift);
    // Gelecekte an yok: saati oynanmış cihazın sayacı şimdiden başlıyor.
    upload.start = { holding: { ...h, since: Math.min(h.since, now), at: Math.min(h.at, now), seen: Math.min(h.seen, now) }, root: root as number };
  }
  return upload;
}

/** Ortak tabloya yazılan yıldızlar: önerilmiş şehirler, aralarında en az `SALE_GAP`. */
function countStars(sales: readonly Sale[], stars: number, last: number): { stars: number; last: number } {
  for (const sale of sales) if (sale.offered && sale.at - last >= SALE_GAP) [stars, last] = [stars + sale.stars, sale.at];
  return { stars, last };
}

/**
 * Cihazın günlüğünü sunucudaki holdingin üstüne uygular. "Bayat" hatası yok:
 * başka cihaz arada yazdıysa günlük onun üstüne ekleniyor. Aynı kimlikli
 * gönderim bir kez uygulanıyor; bekleyen lig sermayesi de burada holdinge geçiyor.
 */
async function syncHolding(request: Request, db: Db, me: Player, platform: Platform, now: number, options: Options): Promise<Response> {
  const body = await readJson(request, MAX_BODY);
  // Başka modelle oynatmak oyuncunun şehirlerini sessizce değiştirirdi.
  checkModel(request, options, body);
  const upload = readUpload(body, now);
  await touchSeen(db, me.id, platform, now);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const row = await db.first<HoldingRow>('SELECT version, state, root, stars, sold, last_sale, prize, draft, batches FROM city_holdings WHERE player_id = ?', me.id);
    if (!row) {
      if (!upload.start) throw new HttpError(409, 'start');
      const { holding, root } = upload.start;
      await db.run(
        `INSERT OR IGNORE INTO city_holdings (player_id, version, state, root, stars, sold, last_sale, prize, draft, batches, at)
         SELECT ?, 0, ?, ?, 0, ?, 0, 0, NULL, '[]', ? WHERE EXISTS (SELECT 1 FROM players WHERE id = ?)`,
        me.id,
        JSON.stringify(holding),
        root,
        holding.cities.length,
        now,
        me.id,
      );
      // Başka cihazın başlangıcı önce vardıysa onunki geçerli; bu cihazın günlüğü onun üstüne.
      continue;
    }
    const recent = JSON.parse(row.batches) as string[];
    const seen = recent.includes(upload.batch);
    const before = JSON.parse(row.state) as Holding;
    const { holding, sales } = seen ? { holding: before, sales: [] } : applyOps(before, row.root, upload.ops, upload.shift, now);
    holding.capital += row.prize;
    const { stars, last } = countStars(sales, row.stars, row.last_sale);
    const draft = upload.draft === undefined ? row.draft : upload.draft;
    const changed = await db.run(
      `UPDATE city_holdings SET version = version + 1, state = ?, stars = ?, sold = ?, last_sale = ?, prize = 0, draft = ?, batches = ?, at = ?
        WHERE player_id = ? AND version = ? AND prize = ?`,
      JSON.stringify(holding),
      stars,
      holding.cities.length,
      last,
      draft,
      JSON.stringify(seen ? recent : [upload.batch, ...recent].slice(0, RECENT_BATCHES)),
      now,
      me.id,
      row.version,
      row.prize,
    );
    if (changed === 0) continue;
    return json({
      now,
      state: holding,
      root: row.root,
      stars,
      sold: holding.cities.length,
      ...(upload.draft === undefined ? { draft: draft === null ? null : (JSON.parse(draft) as unknown) } : {}),
    });
  }
  throw new HttpError(409, 'busy');
}

// ------------------------------------------------------------ haftanın şehri

/** UTC günü: `2027-01-06`. Hafta pazartesi 00:00 UTC'de başladığı için bir gün hep tek haftanın. */
const dayId = (now: number): string => new Date(now).toISOString().slice(0, 10);
const dayEnd = (now: number): number => (Math.floor(now / DAY_MS) + 1) * DAY_MS;

interface RunRow {
  week: string;
  value: number | null;
  at: number | null;
  stamp: string | null;
  moves: string | null;
}

const loadRun = (db: Db, id: string, day: string): Promise<RunRow | null> => db.first<RunRow>('SELECT week, value, at, stamp, moves FROM city_runs WHERE player_id = ? AND day = ?', id, day);

async function cityLeague(db: Db, me: Player, now: number) {
  const week = weekId(now);
  const today = await loadRun(db, me.id, dayId(now));
  const holding = await db.first<{ sold: number }>('SELECT sold FROM city_holdings WHERE player_id = ?', me.id);
  const used = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM city_runs WHERE player_id = ? AND week = ?', me.id, week);
  const best = await db.first<{ score: number }>('SELECT score FROM city_scores WHERE player_id = ? AND week = ?', me.id, week);
  return {
    ...(await standings(db, CITY, me, now)),
    now,
    dayEndsAt: dayEnd(now),
    sold: holding?.sold ?? 0,
    best: best?.score ?? null,
    used: used?.n ?? 0,
    today: !today ? 'free' : today.value === null ? 'open' : 'done',
  };
}

/** Bugünün hakkı: günde bir satır. Yarım kalan aynı gün sürüyor; bitmişse yarını bekliyor. */
async function startRun(request: Request, db: Db, me: Player, now: number, options: Options): Promise<Response> {
  const body = await readJson(request);
  checkModel(request, options, body);
  requireName(me);
  const holding = await db.first<{ sold: number }>('SELECT sold FROM city_holdings WHERE player_id = ?', me.id);
  if ((holding?.sold ?? 0) < WEEK.unlock) throw new HttpError(403, 'locked');
  const week = weekId(now);
  if (body.week !== week) throw new HttpError(409, 'week', { week });
  const day = dayId(now);
  const added = await db.run(
    'INSERT OR IGNORE INTO city_runs (player_id, day, week, started_at) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM players WHERE id = ?)',
    me.id,
    day,
    week,
    now,
    me.id,
  );
  if (added === 0 && (await loadRun(db, me.id, day))?.value != null) throw new HttpError(409, 'used', { next: dayEnd(now) });
  await joinGroup(db, CITY, me, week);
  return json({ week, day, endsAt: dayEnd(now), now }, added ? 201 : 200);
}

/**
 * Hakkı bitir: hamleler haftanın şehrinde baştan oynanıyor, değer oradan.
 * Bitmiş hakkın aynı hamlelerle tekrarı (yanıtı kaybolan istek) aynı yanıtı
 * alıyor, gün geçtikten sonra da; puan ve sermaye bir kez yazılıyor.
 */
async function finishRun(request: Request, db: Db, me: Player, now: number, options: Options): Promise<Response> {
  const body = await readJson(request, 65_536);
  checkModel(request, options, body);
  const day = typeof body.day === 'string' ? body.day : '';
  const moves = JSON.stringify(body.moves ?? null);
  let run = await loadRun(db, me.id, day);
  if (run?.value == null) {
    if (day !== dayId(now)) throw new HttpError(409, 'day');
    if (!run) throw new HttpError(409, 'run');
    const played = replay(weekCity(run.week), body.moves);
    if (!played.ok || played.game.phase !== 'end') throw new HttpError(422, 'moves');
    const stamp = crypto.randomUUID();
    const mine = 'EXISTS (SELECT 1 FROM city_runs WHERE player_id = ? AND day = ? AND stamp = ?)';
    await db.batch([
      ['UPDATE city_runs SET value = ?, at = ?, stamp = ?, moves = ? WHERE player_id = ? AND day = ? AND value IS NULL', Math.round(result(played.game).value), now, stamp, moves, me.id, day],
      [
        `INSERT INTO city_scores (player_id, week, score, at) SELECT player_id, week, value, at FROM city_runs WHERE player_id = ? AND day = ? AND stamp = ?
         ON CONFLICT (player_id, week) DO UPDATE SET score = excluded.score, at = excluded.at WHERE excluded.score > city_scores.score`,
        me.id,
        day,
        stamp,
      ],
      [`UPDATE city_holdings SET prize = prize + ? WHERE player_id = ? AND ${mine}`, WEEK.prize, me.id, me.id, day, stamp],
    ]);
    // Aynı anda gelen ikinci istek satırı değiştiremedi: aşağıda ilk isteğin yazdığını buluyor.
    run = await loadRun(db, me.id, day);
    // Bu istek sürerken hesap silindi.
    if (run?.value == null) throw new HttpError(401, 'auth');
  }
  if (run.moves !== moves) throw new HttpError(409, 'used', { next: dayEnd(now) });
  const best = await db.first<{ score: number; at: number }>('SELECT score, at FROM city_scores WHERE player_id = ? AND week = ?', me.id, run.week);
  const place = await db.first<{ division: number; group_no: number }>('SELECT division, group_no FROM city_groups WHERE week = ? AND player_id = ?', run.week, me.id);
  const group = place ? await groupRows(db, CITY, run.week, place.division, place.group_no) : [];
  return json({
    value: run.value,
    best: best?.score ?? run.value,
    better: best?.score === run.value && best.at === run.at,
    prize: WEEK.prize,
    rank: group.findIndex((row) => row.id === me.id) + 1,
  });
}

/** Haftalık temizlik: eski hakların satırları ve hamleleri (en iyi değerler `city_scores`'ta kalıyor). */
export async function purgeRuns(db: Db, now: number): Promise<void> {
  await db.run('DELETE FROM city_runs WHERE started_at < ?', now - RUN_DAYS * DAY_MS);
}
