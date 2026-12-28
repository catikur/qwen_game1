/**
 * Canlı denetimin işletme adımı (Tur 87): haftalık geçiş yapıldı mı, dün
 * beklenmedik hata oldu mu. Sağlık ucunun `rollover` ve `errors` alanları
 * (`src/watch.ts`). Komut satırı `live-check.ts`.
 *
 * Geçiş: pazartesi 00:05 UTC'nin cron'u geçen haftayı kapatıyor; hesaplı ilk
 * istek de (cron kaçarsa). Haftanın ilk saatinden sonra hâlâ geçen hafta
 * kapanmamışsa cron çalışmamış ve o günden beri hiç oyuncu gelmemiş: katı
 * kipte (main, elle, günlük) hata.
 *
 * Hatalar: günlük denetimde (`--daily`) dünkü her beklenmedik hata kırmızı,
 * GitHub haber veriyor; birleşmede ve elle koşuda uyarı (o koşunun işi değil).
 */
import { weekId, weekStart } from '../../lite-model/src/index';

export interface WatchHealth {
  week: string;
  rollover?: string | null;
  errors?: { yesterday: number; today: number } | null;
}

export type WatchRead = { status: 'ok'; health: WatchHealth } | { status: 'unreachable'; detail: string };

export async function readWatch(url: string, fetcher: typeof fetch = fetch): Promise<WatchRead> {
  let response: Response;
  try {
    response = await fetcher(`${url.replace(/\/+$/, '')}/v1/health`);
  } catch (error) {
    return { status: 'unreachable', detail: String(error) };
  }
  if (response.status !== 200) return { status: 'unreachable', detail: `HTTP ${response.status}` };
  const body = (await response.json().catch(() => null)) as (WatchHealth & { ok?: unknown }) | null;
  if (body?.ok !== true || typeof body.week !== 'string') return { status: 'unreachable', detail: 'yanıt sağlık yanıtı değil' };
  return { status: 'ok', health: body };
}

export interface WatchOptions {
  /** main'e birleşme, elle ve günlük koşu: geç kalan geçiş hata. */
  strict: boolean;
  /** Günlük koşu: dünkü hata da hata. */
  daily: boolean;
}

const HOUR = 3_600_000;
const OPS = 'packages/lite-league/ops.sql';
const UPDATE = 'Sunucuyu güncelle: Actions → Lite lig sunucusu → Run workflow (packages/lite-league/README.md).';

/** Denetimin CI satırları ve çıkış kodu. */
export function watchReport(read: WatchRead, now: number, options: WatchOptions): { lines: string[]; code: number } {
  if (read.status === 'unreachable') return { lines: [`::error::Sağlık ucu okunamadı: ${read.detail}`], code: 1 };
  const { health } = read;
  if (!('rollover' in health) || !('errors' in health)) {
    return { lines: [`::warning::Canlı sunucu Tur 87'den eski: haftalık geçişi ve hataları söylemiyor. ${UPDATE}`], code: 0 };
  }
  const lines: string[] = [];
  let code = 0;
  const start = weekStart(health.week);
  const expected = weekId(start - 1);
  if (health.rollover === expected) {
    lines.push(`Haftalık geçiş yapıldı: ${expected}.`);
  } else if (now - start < HOUR) {
    lines.push(`Haftalık geçiş henüz yok (hafta ${Math.floor((now - start) / 60_000)} dakika önce başladı; cron 00:05 UTC'de).`);
  } else {
    lines.push(
      `${options.strict ? '::error::' : '::warning::'}Geçen haftanın (${expected}) bölüm değişimi yapılmamış (son: ${health.rollover ?? 'hiç'}): ` +
        `pazartesi cron'u çalışmamış, o günden beri de hesaplı istek gelmemiş. Cloudflare panelinde Workers → capitalforge-lite-league → ` +
        `Settings → Trigger events'te "5 0 * * MON" var mı bak; hata sayacı: ${OPS}, "Sunucu hataları".`,
    );
    if (options.strict) code = 1;
  }
  const errors = health.errors;
  if (errors === null || errors === undefined) {
    lines.push(`::warning::Hata sayacının tablosu yok: şemayı uygula (packages/lite-league/d1-console.sql, packages/lite-league/README.md).`);
  } else {
    if (errors.yesterday > 0) {
      lines.push(
        `${options.daily ? '::error::' : '::warning::'}Dün ${errors.yesterday} beklenmedik sunucu hatası (HTTP 500). ` +
          `Hangi uç ve ne: D1 konsolunda ${OPS}, "Sunucu hataları".`,
      );
      if (options.daily) code = 1;
    } else {
      lines.push('Dün beklenmedik sunucu hatası yok.');
    }
    if (errors.today > 0) lines.push(`Bugün şimdiye kadar ${errors.today} beklenmedik hata.`);
  }
  return { lines, code };
}
