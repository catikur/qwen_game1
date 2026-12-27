import { SIEGE, getDifficulty } from '@capital/content';
import { CONTROL_THRESHOLD, freeFloat, sharePrice, sharesHeld, sharesOutstanding } from './equity';
import { difficultyOf } from './rules';
import type { CompanyState, GameState } from '../types';

/**
 * Kuşatmanın kuralları (Tur 136); sayıların gerekçesi içerikte (siege.ts).
 *
 * Burada yalnız okuyanlar: evre, fiyat, rehin ve kalkanın ihtiyacı. Borsa,
 * rakipler, banka ve gündem bunları soruyor. Kuşatmayı yürüten gün adımı
 * `siegeDay.ts`'te.
 *
 * Rakibin topladığı hisse gerçek hisse (`company.shares`): kontrol, %10/%25/
 * %40 uyarıları ve oyuncunun savunma ihracı bugünkü yoldan işliyor. Bankanın
 * rehinindeki kısım ayrıca sayılı (`siege.shares`); rakibin malı değil.
 */

export type SiegePhase = 'warning' | 'buying' | 'open';

/** Kuşatmanın evresi: hazırlık, alım ya da dayanan oyuncuya açık pencere. */
export function siegePhase(state: GameState): SiegePhase | null {
  const { siege } = state;
  if (!siege || state.gameOver || !state.companies[siege.rivalId]) return null;
  const { day } = state.time;
  if (siege.over) return siege.openUntil !== undefined && day < siege.openUntil ? 'open' : null;
  return day < siege.startsDay ? 'warning' : 'buying';
}

/** Kuşatma sürüyor (pencere hariç). */
export function underSiege(state: GameState): boolean {
  const phase = siegePhase(state);
  return phase === 'warning' || phase === 'buying';
}

/**
 * Bu rakip bankaya söz verdi: kredi kapanıp pencere bitene kadar baskın,
 * ihraç ve geri alım yapmıyor.
 */
export function besieges(state: GameState, companyId: string): boolean {
  return state.siege?.rivalId === companyId && siegePhase(state) !== null;
}

/** Bankanın rehinindeki hisseler: kuşatanın elinde, ama onun değil. */
export function pledgedShares(state: GameState, holderId: string, issuerId: string): number {
  const { siege } = state;
  return siege && siege.rivalId === holderId && issuerId === state.playerCompanyId ? siege.shares : 0;
}

/** Alıcının ödediği hisse fiyatı: kuşatanın hissesi kuşatma sürerken oyuncuya primli. */
export function askPrice(state: GameState, buyerId: string, issuerId: string): number {
  const price = sharePrice(state, issuerId);
  const dear = buyerId === state.playerCompanyId && issuerId === state.siege?.rivalId && underSiege(state);
  return dear ? price * (1 + SIEGE.premium) : price;
}

/** Rakibin günde topladığı, serbest hissenin payı. */
export function siegeRate(state: GameState): number {
  const pace = difficultyOf(state).raidDailyCap / getDifficulty('normal').raidDailyCap;
  return Math.max(SIEGE.minDailyShare, SIEGE.dailyShare * pace);
}

/** Bugünün adımından sonra kalan alım günü. */
export function siegeDaysLeft(state: GameState): number {
  const { siege } = state;
  if (!siege || !underSiege(state)) return 0;
  return Math.max(0, siege.endsDay - Math.max(siege.startsDay, state.time.day + 1));
}

/** `days` gün alımda serbest hissenin rakibe geçen payı. */
export const siegeReach = (rate: number, days: number): number => 1 - Math.pow(1 - rate, days);

/** Rakibin sondaki payı `SIEGE.hold`a sığsın diye serbest hisseden kaç tane çekilmeli. */
export function sharesToHold(float: number, stake: number, outstanding: number, reach: number): number {
  if (reach <= 0) return 0;
  return Math.min(float, Math.max(0, Math.ceil(float - (outstanding * SIEGE.hold - stake) / reach)));
}

/** Kalkanın bugün eksiği (hisse); kuşatma yokken 0. */
export function shieldNeed(state: GameState): number {
  const { siege, playerCompanyId: me } = state;
  if (!siege || !underSiege(state)) return 0;
  return sharesToHold(freeFloat(state, me), sharesHeld(state, siege.rivalId, me), sharesOutstanding(state, me), siegeReach(siegeRate(state), siegeDaysLeft(state)));
}

/** Açık kalkanın isteyeceği para (₺): emirler ve inşaat müdürü bunu ayırıyor. */
export function shieldClaim(state: GameState): number {
  return state.siege?.shield ? shieldNeed(state) * sharePrice(state, state.playerCompanyId) : 0;
}

/** Bu rakip `days` günlük kuşatmayla oyuncunun kontrolünü alabilir mi? */
export function siegeWins(state: GameState, rival: CompanyState, days: number): boolean {
  const me = state.playerCompanyId;
  const taken = freeFloat(state, me) * siegeReach(siegeRate(state), days);
  return sharesHeld(state, rival.id, me) + taken > sharesOutstanding(state, me) * CONTROL_THRESHOLD;
}
