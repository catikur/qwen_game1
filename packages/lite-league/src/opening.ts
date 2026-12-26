/**
 * Lite 2'nin liginin açılışı (docs/LITE-2-TASARIMI.md §7): `LITE2_LEAGUE`
 * (`wrangler.toml`). `"0"` kapalı, `"1"` açık, `"2027-01-04"` o pazartesi
 * 00:00 UTC'de kendiliğinden açılıyor. Tanınmayan değer kapalı: hafta ortası
 * bir gün eski ligin süren haftasını yarıda bırakırdı.
 */
import { weekId, weekStart } from '../../lite-model/src/index';

/** Açılışın anı; kapalıysa null. */
export function openingOf(setting: string | undefined): number | null {
  if (setting === '1') return 0;
  if (!setting || !/^\d{4}-\d{2}-\d{2}$/.test(setting)) return null;
  const at = Date.parse(`${setting}T00:00:00Z`);
  return Number.isFinite(at) && weekStart(weekId(at)) === at ? at : null;
}

/** `now` anında lig; `from`: açılışın anı (ileride de olabilir). */
export function cityAt(setting: string | undefined, now: number): { open: boolean; from?: number } {
  const from = openingOf(setting);
  return from === null ? { open: false } : { open: now >= from, from };
}
