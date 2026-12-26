/**
 * Kaydın sunucuyla ilgili iki parçası (docs/LITE-2-TASARIMI.md §6): hesabın
 * gönderilmeyi bekleyen günlüğü ve haftanın şehrindeki hak. Ağı bilmiyor;
 * konuşan `league/sync.ts`.
 */
import { JOURNAL, readHolding, validMove, validOp, weekCity, type Holding, type HoldingOp, type Move } from '@capital/lite2-model';

/** Bir gönderimde en çok: sunucunun sınırlarının (200 eylem, 1 MB) altında. */
export const BATCH = { ops: 150, chars: 400_000 } as const;

export interface Link {
  /** Hesabın numarası. */
  id: string;
  /** Sunucunun henüz onaylamadığı eylemler. */
  ops: HoldingOp[];
  /** Yanıtı beklenen gönderim: ilk `count` eylem. `city`: taşıdığı yarım şehrin değiştiği an. */
  batch: { id: string; count: number; city: number | null } | null;
  /** Bağlanma anındaki holding. İlk yanıta kadar her gönderimde: hesabın holdingi bundan kuruluyor. */
  start: { holding: Holding; root: number } | null;
  /** Holdingdeki şehrin son gönderimden sonra değiştiği an; değişmediyse null. */
  city: number | null;
  /** Sunucudaki yarım şehrin bu cihazın bildiği son anı, sunucunun saatiyle. */
  base: number;
}

/** Haftanın şehrindeki hak. */
export interface Run {
  week: string;
  /** UTC günü: `2027-01-06`. */
  day: string;
  /** Günün bittiği an, cihazın saatiyle. */
  ends: number;
  moves: Move[];
  /** Sunucu sonucu aldı. */
  sent: boolean;
}

const record = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const moment = (x: unknown): number | null => (Number.isFinite(x) ? (x as number) : null);
const whole = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max;

/** Bozuksa null: hesap yeniden bağlanıyor, holding sunucudan geliyor. */
export function readLink(x: unknown, now: number): Link | null {
  const { id, ops, batch, start, city, base } = record(x);
  if (typeof id !== 'string' || !id || !Array.isArray(ops) || !ops.every(validOp)) return null;
  const link: Link = { id, ops, batch: null, start: null, city: moment(city), base: moment(base) ?? 0 };
  if (batch !== null) {
    const b = record(batch);
    if (typeof b.id !== 'string' || !whole(b.count, ops.length)) return null;
    link.batch = { id: b.id, count: b.count, city: moment(b.city) };
  }
  if (start !== null) {
    const { holding, root } = record(start);
    if (!holding || !whole(root, 0xffffffff)) return null;
    link.start = { holding: readHolding(holding, now), root };
  }
  return link;
}

export function readRun(x: unknown): Run | null {
  const { week, day, ends, moves, sent } = record(x);
  if (typeof week !== 'string' || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(ends)) return null;
  if (!Array.isArray(moves) || moves.length > JOURNAL.maxMoves || !moves.every(validMove)) return null;
  try {
    weekCity(week);
  } catch {
    return null;
  }
  return { week, day, ends: ends as number, moves, sent: sent === true };
}

/** Bir gönderime sığan eylem sayısı; tek başına uzun olan da gidiyor. */
export function fitting(ops: readonly HoldingOp[]): number {
  let [count, chars] = [0, 0];
  for (const op of ops.slice(0, BATCH.ops)) {
    chars += JSON.stringify(op).length + 1;
    if (count && chars > BATCH.chars) break;
    count += 1;
  }
  return count;
}

/** Gönderimin kimliği: sunucu tekrarı bundan tanıyor. */
export const batchId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');
