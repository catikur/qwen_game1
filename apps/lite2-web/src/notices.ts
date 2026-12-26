/**
 * Yerel bildirimler: sermaye sayacı doldu, bugünkü hakkın duruyor, haftanın şehri
 * bitiyor (docs/LITE-2-TASARIMI.md §6). Uygulama arka plana geçerken
 * kuruluyor, dönünce siliniyor; sunucudan gelen yok. Akşam dokuzdan sabah
 * dokuza kadar ses çıkmıyor: Android bir saate kadar geciktirebildiği için
 * son kurma saati sekiz.
 */
import { HOLDING, pending, type Holding } from '@capital/lite2-model';
import { tr } from './text';

export type NoticeId = 'meter' | 'day' | 'week';
export interface Notice {
  id: NoticeId;
  /** Ne zaman, ms. */
  at: number;
  title: string;
  body: string;
}
export interface Facts {
  holding: Holding;
  /** Lig yoksa ya da oyuncu daha katılmadıysa null. `played`: bugünkü hak bitti. */
  league: { endsAt: number; dayEndsAt: number; played: boolean } | null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const [OPENS, CLOSES] = [9 * 60, 20 * 60];
/** Bundan yakını kurulmuyor: uygulamayı değiştirip dönmek "yokken" değil. */
const NEAR = 30 * MINUTE;

/** Sessiz saate düşen an: sonraki sabah dokuza (`1`) ya da önceki akşam sekize (`-1`). */
function awake(at: number, way: 1 | -1, zone?: string): number {
  const clock = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: 'numeric', hourCycle: 'h23', timeZone: zone });
  const read = (ms: number): number => {
    const [h, m] = clock.format(ms).split(':').map(Number);
    return h! * 60 + m!;
  };
  const now = read(at);
  if (now >= OPENS && now <= CLOSES) return at;
  const edge = way > 0 ? OPENS : CLOSES;
  const moved = at + way * ((way * (edge - now) + 1440) % 1440) * MINUTE;
  // Yaz saatine geçilen gecede bir saat kaymış oluyor.
  return moved + (edge - read(moved)) * MINUTE;
}

/** Şu an ayrılan oyuncuya kurulacaklar. `zone` yalnız testte; yoksa cihazın saati. */
export function noticePlan({ holding, league }: Facts, now: number, zone?: string): Notice[] {
  const plan: Notice[] = [];
  const add = (id: NoticeId, at: number, title: string, body: string): boolean => at >= now + NEAR && plan.push({ id, at, title, body }) > 0;

  const full = holding.since + HOLDING.hours * HOUR;
  if (holding.cities.length && full > now + NEAR) add('meter', awake(full, 1, zone), tr.notice.meter, tr.notice.meterBody(pending(holding, full).amount));

  if (!league) return plan;
  let { dayEndsAt: ends, played } = league;
  const next = (): void => {
    ends += DAY;
    played = false;
  };
  // Tablo dünden kaldıysa gün döndü, hak yenilendi.
  while (ends <= now) next();
  if (ends > league.endsAt) return plan;
  if (!played || ends < league.endsAt) add('week', awake(league.endsAt - 12 * HOUR, -1, zone), tr.notice.week, tr.notice.weekBody);
  // Son günü haftanınki söylüyor.
  for (; ends < league.endsAt; next()) if (!played && add('day', awake(ends - 8 * HOUR, -1, zone), tr.notice.day, tr.notice.dayBody)) break;
  return plan;
}
