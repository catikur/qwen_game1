/**
 * Sunucunun gözü (Tur 87): beklenmedik hataların sayacı ve sağlık ucunun
 * işletme alanları.
 *
 * Beklenmedik hata (HTTP 500, `HttpError` olmayan her şey) D1'de bir sayaca
 * yazılıyor: UTC gün, uç ve hata türü. Kişisel veri yok: uçların değişken
 * parçaları (lig kodu, hafta, koşu kodu) `:x`; hata metninden tırnak içi
 * (girdi parçası olabilir), uzun dizgiler (kimlik, jeton, özet) ve sayılar
 * ayıklanıyor. IP, ad, hesap kimliği yazılmıyor; gizlilik metni bu yüzden
 * değişmedi. Cloudflare'ın Workers Logs'u kapalı (Tur 87'nin varsayılanı,
 * kullanıcı değiştirebilir: Cloudflare'ın satırlara ne eklediği belgelerinde
 * açık değil).
 *
 * Sağlık ucu son haftalık geçişi ve dünün/bugünün hata sayısını söylüyor;
 * günlük canlı denetim geçiş gecikince ya da dün hata olunca kırmızı
 * (`scripts/liveCheck.ts`). Ayrıntı işletmecinin sorgularında (`ops.sql`).
 */
import type { Db } from './db';

/** Hata satırları bu kadar gün tutuluyor (haftalık temizlik). */
export const ERROR_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;

/** UTC gün, ör. "2026-12-05". */
export function dayId(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Uçların sabit parçaları; geri kalan her parça (kod, hafta, gün) `:x`. */
const ROUTE_WORDS = new Set([
  'v1', 'health', 'players', 'me', 'attest', 'challenge', 'reports', 'league', 'leagues', 'join', 'save', 'sync',
  'link', 'claim', 'stars', 'seed', 'sim', 'runs', 'weeks', 'days', 'codes',
]);

/** Hata satırının ucu: yöntem ve yol, değişken parçalar `:x` (ör. `DELETE /v1/leagues/:x`). */
export function routeLabel(method: string, path: string): string {
  const verb = /^[A-Z]{3,7}$/.test(method) ? method : 'OTHER';
  const parts = path.split('/').map((part) => (part === '' || ROUTE_WORDS.has(part) ? part : ':x'));
  return `${verb} ${parts.join('/')}`.slice(0, 80);
}

/**
 * Hatanın türü: adı ve metninin biçimi. Tırnak içi, rakam taşıyan 12
 * karakterden uzun dizgiler (kimlik, jeton, özet) ve sayılar ayıklanıyor; aynı
 * hata her seferinde aynı satıra düşüyor.
 */
export function errorKind(error: unknown): string {
  const name = error instanceof Error ? error.name : typeof error;
  const message = error instanceof Error ? error.message : '';
  const shape = message
    .replace(/(["'`])(?:(?!\1)[\s\S])*\1/g, '…')
    .replace(/(?<![\w+/=.-])(?=[\w+/=.-]*\d)[\w+/=.-]{12,}/g, '…')
    .replace(/\b\d+\b/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  return (shape ? `${name}: ${shape}` : name).slice(0, 120);
}

/** "no such table": şema kodla gelmedi (D1 konsolu yolu, `d1-console.sql`). */
function missingTable(error: unknown): boolean {
  return error instanceof Error && /no such table/i.test(error.message);
}

/**
 * Beklenmedik hatayı say. Sayaç yazılamazsa (veritabanının kendisi düştü,
 * tablo henüz yok) sessiz: asıl hata yine Cloudflare'ın canlı izinde.
 */
export async function recordError(db: Db, now: number, route: string, error: unknown): Promise<void> {
  try {
    await db.run(
      `INSERT INTO server_errors (day, route, kind, count, last_at) VALUES (?, ?, ?, 1, ?)
       ON CONFLICT (day, route, kind) DO UPDATE SET count = count + 1, last_at = excluded.last_at`,
      dayId(now),
      route,
      errorKind(error),
      now,
    );
  } catch {
    // Sayaç asıl hatanın önüne geçmesin.
  }
}

export interface Watch {
  /** Son haftalık geçişin haftası (geçen hafta olmalı); hiç yoksa `null`. */
  rollover: string | null;
  /** Beklenmedik hata sayısı, UTC; tablo yoksa `null` (şema uygulanmamış). */
  errors: { yesterday: number; today: number } | null;
}

/** Sağlık ucunun işletme alanları. */
export async function watch(db: Db, now: number): Promise<Watch> {
  const last = await db.first<{ week: string }>('SELECT week FROM rollovers ORDER BY at DESC LIMIT 1');
  const yesterday = dayId(now - DAY_MS);
  const today = dayId(now);
  let errors: Watch['errors'];
  try {
    const row = await db.first<{ yesterday: number | null; today: number | null }>(
      `SELECT SUM(CASE WHEN day = ? THEN count ELSE 0 END) AS yesterday, SUM(CASE WHEN day = ? THEN count ELSE 0 END) AS today
         FROM server_errors WHERE day IN (?, ?)`,
      yesterday,
      today,
      yesterday,
      today,
    );
    errors = { yesterday: row?.yesterday ?? 0, today: row?.today ?? 0 };
  } catch (error) {
    if (!missingTable(error)) throw error;
    errors = null;
  }
  return { rollover: last?.week ?? null, errors };
}

/** Haftalık temizlik: 30 günden eski hata satırları (tablo yoksa bir şey yapmıyor). */
export async function purgeErrors(db: Db, now: number): Promise<void> {
  try {
    await db.run('DELETE FROM server_errors WHERE day < ?', dayId(now - ERROR_RETENTION_DAYS * DAY_MS));
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
}
