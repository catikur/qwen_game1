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
 * - `POST /v2/link {model}` → başka cihaza taşıma kodu (10 dakika)
 * - `POST /v2/link/claim {code, platform, model}` → kodla hesabı bu cihaza al
 */
import { LITE2_MODEL, applyOps, readHolding, shiftHolding, validMove, validOp, validSetup, JOURNAL, type Holding, type HoldingOp, type Sale } from '../../lite2-model/src/index';
import { checkOrigin, compareModel, issueLink, modelClaim, openAccount, platformOf, takeLink, type Player } from './accounts';
import type { Options } from './app';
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
  switch (route) {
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
