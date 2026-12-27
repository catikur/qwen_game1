import type { GameState } from '../types';
import { dayAfter } from './dayAfter';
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
 * Devralınan şirketin günlük kazancı satılmış hâliyle karşılaştırılıyor
 * (`dayAfter`): binalarının defterini toplamak yetmiyor, çünkü varlığı
 * oyuncunun öbür binalarını da değiştiriyor. Elli binalık bir rakipte defterden
 * hesap günde 43 B ₺, satınca kaybedilen 16 B ₺ idi. Satışın kapattığı
 * kredilerin faizi de farkın içinde.
 */
export function takeoverOptions(state: GameState, unitId: string): TakeoverOptions | null {
  const terms = takeoverTerms(state, unitId);
  if (!terms) return null;
  const before = state.companies[state.playerCompanyId]!.purchaseDiscount ?? 0;
  const whole = dayAfter(state);
  const without = dayAfter(state, `sell:${unitId}`, (copy) => settleTakeover(copy, copy.playerCompanyId, unitId, 'sell'));
  const profit = whole.profit - without.profit;
  return {
    buildings: terms.buildings,
    keep: { profit },
    merge: { ...terms.merge, profit: profit + (terms.merge.discount * whole.shopCogs) / (1 - before) },
    sell: terms.sell,
  };
}
