import { BUILDING_BY_ID } from '@capital/content';
import type { GameState } from '../types';
import { runMarketTick } from './market';
import { resetDailyLedgers, runProductionTick } from './supply';
import { settleTakeover, takeoverTerms } from './takeover';
import type { TakeoverTerms } from './takeover';

/** Üç yolun şartları ve günlük kârları, ₺. */
export interface TakeoverOptions {
  buildings: number;
  /** Şirketin bugün kazandırdığı: satınca günlük kârdan eksilen. */
  keep: { profit: number };
  /** `profit`: kazandırdığı ve alış indiriminin bütün mağazalardaki kazancı. */
  merge: TakeoverTerms['merge'] & { profit: number };
  sell: TakeoverTerms['sell'];
}

/**
 * Devralınan şirketin günlük kazancı: KARŞI-OLGUSAL GÜN (Codex #169).
 *
 * Binalarının defterini toplamak yetmiyor, çünkü şirketin varlığı oyuncunun
 * öbür binalarını da değiştiriyor: mağazaları birbirinin müşterisini alıyor,
 * otelleri birbirinin odasını boş bırakıyor, fabrikası deftere yazılmayan mal
 * veriyor, binası herkesin yönetim yükünü artırıyor. Elli binalık bir
 * rakipte defterden hesap günde 43 B ₺, satınca kaybedilen 16 B ₺ idi.
 *
 * Her etkiye ayrı bir formül yazmak yerine (`indirect.ts`teki gibi) şehrin
 * iki kopyasında yarın oynanıyor, birinde şirket satılmış. Fark, satınca
 * yarın eksilen kâr; satışın kapattığı kredilerin faizi de içinde, o yüzden
 * binaların değil şirketin defterinden. Rakipler hamle yapmıyor.
 */
function dayAfter(state: GameState, soldUnit?: string): { profit: number; shopCogs: number } {
  const copy = structuredClone(state);
  if (soldUnit) settleTakeover(copy, copy.playerCompanyId, soldUnit, 'sell');
  // Yarının tarihi: mevsim, moda ve biten kart etkileri de yarınınki.
  copy.time.day += 1;
  resetDailyLedgers(copy);
  runProductionTick(copy);
  runMarketTick(copy);
  let shopCogs = 0;
  for (const { companyId, defId, last } of Object.values(copy.buildings)) {
    // Alış indirimi yalnız rafta: mağazanın sattığı malda.
    if (companyId === copy.playerCompanyId && BUILDING_BY_ID[defId]?.role === 'outlet') shopCogs += last.cogs;
  }
  return { profit: copy.companies[copy.playerCompanyId]!.today.profit, shopCogs };
}

/**
 * İki kopya bir oyun gününden pahalı ve arayüz her karede soruyor: gün bitene
 * ya da oyuncu bir komut verene kadar bellekte. Satılmamış hâl bütün birimlere ortak.
 */
let memo: { state: GameState; day: number; whole: { profit: number; shopCogs: number }; without: Map<string, number> } | null = null;

/** Komut fiyatı, rafı, kirayı ya da krediyi değiştirmiş olabilir (Codex #169). */
export function forgetTakeoverOptions(): void {
  memo = null;
}

export function takeoverOptions(state: GameState, unitId: string): TakeoverOptions | null {
  const terms = takeoverTerms(state, unitId);
  if (!terms) return null;
  const player = state.companies[state.playerCompanyId]!;
  const before = player.purchaseDiscount ?? 0;
  const { day } = state.time;
  if (memo?.state !== state || memo.day !== day) memo = { state, day, whole: dayAfter(state), without: new Map() };
  const { whole, without } = memo;
  if (!without.has(unitId)) without.set(unitId, dayAfter(state, unitId).profit);
  const profit = whole.profit - without.get(unitId)!;
  return {
    buildings: terms.buildings,
    keep: { profit },
    merge: { ...terms.merge, profit: profit + (terms.merge.discount * whole.shopCogs) / (1 - before) },
    sell: terms.sell,
  };
}
