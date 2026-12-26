/**
 * Lite'ın iki oyununun ortak hesabı (Tur 128'de `app.ts`'ten ayrıldı): kimlik,
 * ad kuralları, sessiz kayıt, cihaz taşıma kodu ve istemcinin model izi.
 * Bugünkü Lite `/v1/…`, Lite 2 `/v2/…` (`city.ts`) aynı işlevleri çağırıyor.
 */
import type { Db } from './db';
import { HttpError, allowedOrigin, randomToken, sha256, shortCode } from './http';
import { cleanName, offensiveName } from './names';
import { PLATFORMS, touchSeen, type Platform } from './saves';
import { limit } from './seed';

/** Lite'ın kayıt uçları: IP başına saatte en çok bu kadar hesap (ana oyunun kayıt ucundaki gibi; Tur 82). */
const PLAYERS_PER_HOUR = 10;
/** Cihaz taşıma kodunun geçerliliği (ms). */
const LINK_TTL = 10 * 60_000;

export interface Player {
  id: string;
  /** Boş: web ve Android'de lige henüz katılmamış (tablolarda görünmüyor). */
  name: string;
  token_hash: string;
  division: number;
  created_at: number;
}

/** Ad kuralları ve küfür süzgeci: 400 `name` ya da 400 `name-blocked`. */
export function acceptName(raw: unknown, max?: number): string {
  const name = cleanName(raw, max);
  if (!name) throw new HttpError(400, 'name');
  if (offensiveName(name)) throw new HttpError(400, 'name-blocked');
  return name;
}

/** Bir cihazın türü: Lite'ın üç platformu ya da ana oyun (Tur 51). */
export type Device = Platform | 'capital';

export interface Session {
  player: Player;
  /** Bu cihazın platformu (ilk cihaz iOS uygulaması: `players.token_hash`). */
  platform: Device;
  /** Cihazı hesabın öteki cihazlarından ayıran kısa kimlik: anahtarının özetinin başı. */
  key: string;
}

export async function authenticate(request: Request, db: Db): Promise<Session | null> {
  const match = /^Bearer ([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '');
  if (!match) return null;
  const player = await db.first<Player>('SELECT * FROM players WHERE id = ?', match[1]!);
  if (!player) return null;
  const hash = await sha256(match[2]!);
  const key = hash.slice(0, 12);
  if (player.token_hash === hash) {
    const first = await db.first<{ platform: Device }>('SELECT platform FROM tokens WHERE token_hash = ?', hash);
    return { player, platform: first?.platform ?? 'ios', key };
  }
  const device = await db.first<{ platform: Device }>('SELECT platform FROM tokens WHERE token_hash = ? AND player_id = ?', hash, player.id);
  return device ? { player, platform: device.platform, key } : null;
}

/**
 * İstemcinin söylediği model izi: iOS `X-Lite-Model` başlığında; web ve Android
 * gövdenin `model` alanında, GET'te `?model=` sorgusunda (özel başlık, henüz
 * dağıtılmamış sunucunun CORS ön uçuşunu düşürürdü; fazladan alanı ve sorguyu
 * eski sunucu yok sayıyor). Söylemeyen istemci Tur 82'den önceki: model 1.
 */
export function modelClaim(request: Request, body?: Record<string, unknown>): unknown {
  return request.headers.get('x-lite-model') ?? body?.model ?? new URL(request.url).searchParams.get('model') ?? undefined;
}

/**
 * İstemci ile sunucu aynı modeli mi çalıştırıyor; değilse 409 `model`:
 * - `client`: istemcinin sürümü eski, güncellenmeli;
 * - `server`: sunucunun sürümü eski (dağıtılmadı) ya da aynı sürümde başka iz;
 *   istemci günlüğünü saklayıp bekliyor.
 * Bozuk iz 400 `model`. `silent`: izini hiç söylemeyen istemcinin sürümü;
 * verilmezse o da 400. Yanıtta sunucunun izi (`model`).
 */
export function compareModel(claim: unknown, server: { version: number; fingerprint: string }, silent?: number): void {
  let version = silent;
  let fingerprint: string | null = null;
  if (claim !== undefined && claim !== null) {
    const match = typeof claim === 'string' ? /^([1-9]\d{0,5})\.([0-9a-f]{16})$/.exec(claim) : null;
    if (!match) throw new HttpError(400, 'model');
    version = Number(match[1]);
    fingerprint = match[2]!;
  }
  if (version === undefined) throw new HttpError(400, 'model');
  const reason = version < server.version ? 'client' : version > server.version || (fingerprint !== null && fingerprint !== server.fingerprint) ? 'server' : null;
  if (reason) throw new HttpError(409, 'model', { reason, model: `${server.version}.${server.fingerprint}` });
}

export function platformOf(raw: unknown): Platform {
  if (raw === undefined) return 'ios';
  if (typeof raw === 'string' && (PLATFORMS as readonly string[]).includes(raw)) return raw as Platform;
  throw new HttpError(400, 'platform');
}

/**
 * Ön uçuşsuz (ör. `text/plain`) POST: başka bir site oyuncunun tarayıcısından
 * hesap açıp IP'nin saatlik kotasını tüketemesin (ana oyunun kayıt ucu gibi,
 * Codex #80). Origin göndermeyen istemci (iOS, Android'in yerel isteği, denetim) etkilenmiyor.
 */
export function checkOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (origin && !allowedOrigin(origin)) throw new HttpError(403, 'origin');
}

/** Bot denetimi (`Options.turnstile`): jeton ve IP. */
type Turnstile = (token: string, ip: string | null) => Promise<boolean>;

/**
 * Yeni hesap ve ilk cihazının anahtarı. Turnstile açıksa web ve Android'de bot
 * denetimi. IP başına saatlik sınır (Tur 82): geçerli her istek sayılıyor,
 * Turnstile'ı atlayan iOS yolu da.
 */
export async function openAccount(
  request: Request,
  db: Db,
  now: number,
  options: { turnstile?: Turnstile },
  { platform, name, turnstile }: { platform: Platform; name: string; turnstile: unknown },
): Promise<{ id: string; token: string }> {
  if (platform !== 'ios' && options.turnstile) {
    const answer = typeof turnstile === 'string' ? turnstile : '';
    if (!answer || !(await options.turnstile(answer, request.headers.get('cf-connecting-ip')))) throw new HttpError(403, 'turnstile');
  }
  await limit(db, request, 'player', PLAYERS_PER_HOUR, now);
  const id = crypto.randomUUID();
  const token = randomToken();
  const hash = await sha256(token);
  await db.batch([
    ['INSERT INTO players (id, name, token_hash, division, created_at) VALUES (?, ?, ?, 0, ?)', id, name, hash, now],
    ['INSERT INTO tokens (token_hash, player_id, platform, created_at) VALUES (?, ?, ?, ?)', hash, id, platform, now],
  ]);
  await touchSeen(db, id, platform, now);
  return { id, token };
}

/** Tek seferlik 6 harfli taşıma kodu; öncekini geçersiz kılıyor. */
export async function issueLink(db: Db, me: Player, now: number): Promise<{ code: string; expiresAt: number }> {
  await db.run('DELETE FROM links WHERE player_id = ? OR expires_at < ?', me.id, now);
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = shortCode();
    if ((await db.run('INSERT OR IGNORE INTO links (code, player_id, expires_at) VALUES (?, ?, ?)', code, me.id, now + LINK_TTL)) === 0) continue;
    return { code, expiresAt: now + LINK_TTL };
  }
  throw new HttpError(503, 'code');
}

/** Kodu tüketip hesaba yeni bir cihaz anahtarı ekliyor; kod tutmazsa 404 `code`. */
export async function takeLink(db: Db, raw: unknown, platform: Platform, now: number): Promise<{ player: Player; token: string }> {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  // Tek seferlik ve tek adımda: süresi geçmiş olsa da siliniyor; aynı kodla aynı anda
  // gelen iki istekten yalnızca biri satırı alıyor.
  const link = /^[A-Z0-9]{6}$/.test(code)
    ? await db.first<{ player_id: string; expires_at: number }>('DELETE FROM links WHERE code = ? RETURNING player_id, expires_at', code)
    : null;
  if (!link || link.expires_at < now) throw new HttpError(404, 'code');
  const player = await db.first<Player>('SELECT * FROM players WHERE id = ?', link.player_id);
  if (!player) throw new HttpError(404, 'code');
  const token = randomToken();
  // Hesap bu arada silindiyse token yazılmıyor (`deleteAccount` önce oyuncu satırını siliyor).
  const added = await db.run(
    'INSERT INTO tokens (token_hash, player_id, platform, created_at) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM players WHERE id = ?)',
    await sha256(token),
    player.id,
    platform,
    now,
    player.id,
  );
  if (added === 0) throw new HttpError(404, 'code');
  return { player, token };
}

/** Bu istek sürerken hesap silindiyse 401 (yazım koşulu tutmadığında nedenini ayırmak için). */
export async function requireAccount(db: Db, me: Player): Promise<void> {
  if (!(await db.first('SELECT 1 AS x FROM players WHERE id = ?', me.id))) throw new HttpError(401, 'auth');
}

/** Ligde herkes adıyla görünüyor: adsız hesap grup hakkı başlatamıyor, özel lig kuramıyor ve katılamıyor. */
export
function requireName(me: Player): void {
  if (me.name === '') throw new HttpError(409, 'unnamed');
}
