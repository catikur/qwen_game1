import { BUILDING_BY_ID } from '@capital/content';
import type { GameState } from '../types';
import { runMarketTick } from './market';
import { resetDailyLedgers, runProductionTick } from './supply';

/** Oyuncunun yarınki defterinden, ₺. */
export interface DayAfter {
  profit: number;
  /** Mağazaların sattığı malın maliyeti: alış indirimi yalnız burada. */
  shopCogs: number;
}

/**
 * KARŞI-OLGUSAL GÜN (Codex #169): şehrin kopyasında yarın, bir değişiklikle.
 *
 * Bir kararın günlük kâra etkisi defter toplamıyla çıkmıyor: mağazalar
 * birbirinin müşterisini, oteller odasını alıyor, bina sayısı herkesin yükünü
 * değiştiriyor. Her etkiye ayrı bir formül yazmak yerine yarın iki kez
 * oynanıyor. Rakipler hamle yapmıyor.
 *
 * Kopya bir oyun gününden pahalı ve arayüz her karede soruyor: gün bitene ya
 * da oyuncu bir komut verene kadar bellekte. `key` değişikliğin adı; değişiklik
 * yoksa boş, bütün kararlara ortak.
 */
let memo: { state: GameState; day: number; results: Map<string, DayAfter> } | null = null;

/** Komut fiyatı, rafı, kirayı ya da krediyi değiştirmiş olabilir (Codex #169). */
export function forgetDayAfter(): void {
  memo = null;
}

export function dayAfter(state: GameState, key = '', change?: (copy: GameState) => void): DayAfter {
  const { day } = state.time;
  if (memo?.state !== state || memo.day !== day) memo = { state, day, results: new Map() };
  const known = memo.results.get(key);
  if (known) return known;

  const copy = structuredClone(state);
  change?.(copy);
  // Yarının tarihi: mevsim, moda ve biten kart etkileri de yarınınki.
  copy.time.day += 1;
  resetDailyLedgers(copy);
  runProductionTick(copy);
  runMarketTick(copy);
  let shopCogs = 0;
  for (const { companyId, defId, last } of Object.values(copy.buildings)) {
    if (companyId === copy.playerCompanyId && BUILDING_BY_ID[defId]?.role === 'outlet') shopCogs += last.cogs;
  }
  const result = { profit: copy.companies[copy.playerCompanyId]!.today.profit, shopCogs };
  memo.results.set(key, result);
  return result;
}
