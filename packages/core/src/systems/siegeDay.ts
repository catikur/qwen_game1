import { SIEGE } from '@capital/content';
import { formatMoney } from '../format';
import { tc } from '../i18n';
import '../i18n/gameTr';
import { pushNews } from '../news';
import { rivalProfile } from '../profiles';
import type { CommandResult, CompanyState, GameState, SiegeState } from '../types';
import { founderLockFor, freeFloat, sharePrice, sharesHeld, sharesOutstanding } from './equity';
import { createdValue, victoryNetWorth } from './goals';
import { capRemaining, cashReserve, playerBuy } from './orders';
import { difficultyOf } from './rules';
import { stanceOf } from './relations';
import { rivalQuote, withQuote } from './rivalry';
import { scenarioActive } from './scenario';
import { shieldNeed, siegeRate, siegeWins, underSiege } from './siege';

/** Kuşatmanın günü ve kalkan komutu (Tur 136); okuyan kurallar `siege.ts`'te. */

export function siegeEnabled(state: GameState): boolean {
  return (
    difficultyOf(state).siege &&
    state.flags.siege !== false &&
    state.flags.raids !== false &&
    state.flags.npcCompetition !== false &&
    state.flags.randomEvents !== false
  );
}

/** Kuşatacak rakip: müttefik olmayan, hissesi piyasada, kredisi çıkacak ve kazanabilecek en güçlüsü. */
function pickRival(state: GameState, player: CompanyState): CompanyState | null {
  let best: CompanyState | null = null;
  for (const company of Object.values(state.companies)) {
    if (company.isPlayer || !rivalProfile(state, company.profileId)) continue;
    if (best && company.netWorth <= best.netWorth) continue;
    if (company.netWorth < SIEGE.minRival * player.netWorth || stanceOf(state, company.id) === 'allied') continue;
    if ((founderLockFor(state, company, player.id) ?? 0) > state.time.day) continue;
    if (siegeWins(state, company, SIEGE.days)) best = company;
  }
  return best;
}

function tryDeclare(state: GameState, player: CompanyState): void {
  if (state.victory || state.consortium || scenarioActive(state)) return;
  const { day } = state.time;
  if ((player.lockedUntilDay ?? 0) > day) return;
  const share = createdValue(state) / victoryNetWorth(state);
  if (!(share >= SIEGE.at && share <= SIEGE.until)) return;
  const startsDay = day + SIEGE.warningDays;
  const endsDay = startsDay + SIEGE.days;
  if (state.league && endsDay > state.league.endDay) return;
  const rival = pickRival(state, player);
  if (!rival) return;
  state.siege = { rivalId: rival.id, name: rival.name, formedDay: day, startsDay, endsDay, shares: 0, loan: 0 };
  // Şirketi kaybettirebilen tek perde: oyun, oyuncu görsün diye duruyor.
  state.time.speed = 0;
  pushNews(
    state,
    'bad',
    tc('core.siege.declaredTitle', { name: rival.name }),
    withQuote(tc('core.siege.declaredBody', { name: rival.name, days: SIEGE.warningDays, length: SIEGE.days }), rivalQuote(state, rival, 'siege')),
    rival.id,
  );
}

/** Rehin piyasaya dönüyor; kuşatma bitti. */
function settle(state: GameState, siege: SiegeState, how: NonNullable<SiegeState['over']>['how']): void {
  const rival = state.companies[siege.rivalId];
  if (rival && siege.shares > 0) {
    const kept = sharesHeld(state, rival.id, state.playerCompanyId) - siege.shares;
    if (kept > 0) rival.shares[state.playerCompanyId] = kept;
    else delete rival.shares[state.playerCompanyId];
  }
  siege.shares = 0;
  delete siege.shield;
  siege.over = { day: state.time.day, how };
}

/** Oyuncu dayandı: rakip zararıyla baş başa, bir süre savunmasız. */
function hold(state: GameState, siege: SiegeState, rival: CompanyState): void {
  const fine = SIEGE.fine * siege.loan;
  const paid = Math.min(Math.max(0, rival.cash), fine);
  rival.cash -= paid;
  rival.debt += fine - paid;
  settle(state, siege, 'held');
  siege.openUntil = state.time.day + SIEGE.openDays;
  pushNews(
    state,
    'good',
    tc('core.siege.heldTitle', { name: rival.name }),
    withQuote(tc('core.siege.heldBody', { name: rival.name, fine: formatMoney(fine), days: SIEGE.openDays }), rivalQuote(state, rival, 'siegeHeld')),
    rival.id,
  );
}

function buyForRival(state: GameState, siege: SiegeState, rival: CompanyState): void {
  const me = state.playerCompanyId;
  const count = Math.floor(siegeRate(state) * freeFloat(state, me));
  if (count <= 0) return;
  siege.loan += count * sharePrice(state, me);
  siege.shares += count;
  rival.shares[me] = sharesHeld(state, rival.id, me) + count;
}

/** Açık kalkan: bugün gerekenden fazlasını almıyor, işletmenin kasasına dokunmuyor. */
function buyForShield(state: GameState, player: CompanyState): void {
  const price = sharePrice(state, player.id);
  if (!(price > 0)) return;
  const affordable = Math.floor(Math.max(0, player.cash - cashReserve(player)) / price);
  const count = Math.min(shieldNeed(state), capRemaining(state, player.id, player.id), affordable);
  if (count > 0) playerBuy(state, player.id, player.id, count);
}

/**
 * Günlük adım: motorun gününde, günün net değeriyle, yalnız oynanan şehirde.
 * Kontrolü geçen alım ertesi günün devralma adımında sonuçlanıyor.
 */
export function runSiegeTick(state: GameState): void {
  const player = state.companies[state.playerCompanyId];
  if (!player || state.gameOver) return;
  const { siege } = state;
  if (!siege) {
    if (siegeEnabled(state)) tryDeclare(state, player);
    return;
  }
  const { day } = state.time;
  const rival = state.companies[siege.rivalId];
  if (siege.over) {
    if (siege.openUntil === day && rival) pushNews(state, 'neutral', tc('core.siege.closedTitle', { name: siege.name }), tc('core.siege.closedBody', { name: siege.name }), rival.id);
    return;
  }
  if (!siegeEnabled(state)) {
    settle(state, siege, 'gone');
    return;
  }
  if (!rival || state.victory) {
    settle(state, siege, rival ? 'victory' : 'gone');
    pushNews(state, 'good', tc('core.siege.overTitle', { name: siege.name }), tc(rival ? 'core.siege.overVictory' : 'core.siege.overGone', { name: siege.name }));
    return;
  }
  if (day >= siege.endsDay) {
    hold(state, siege, rival);
    return;
  }
  if (day >= siege.startsDay) {
    if (day === siege.startsDay) pushNews(state, 'bad', tc('core.siege.buyingTitle', { name: siege.name }), tc('core.siege.buyingBody', { name: siege.name, days: SIEGE.days }), rival.id);
    buyForRival(state, siege, rival);
    if (!siege.warned && sharesHeld(state, rival.id, player.id) / sharesOutstanding(state, player.id) >= 0.4) {
      siege.warned = true;
      state.time.speed = 0;
    }
  }
  if (siege.shield) buyForShield(state, player);
}

/** Bekleyen şehrin günü başlarken: süren kuşatmada kuşatanla alışveriş yok. */
export function pauseSiegeAway(state: GameState): void {
  if (underSiege(state)) state.siege!.away = true;
}

/** Oyuncu başka şehirde: kuşatmanın saati duruyor, ne kaçış ne pusu. */
export function holdSiegeAway(state: GameState): void {
  const { siege } = state;
  if (!siege) return;
  delete siege.away;
  if (siege.openUntil !== undefined) siege.openUntil++;
  if (siege.over) return;
  siege.startsDay++;
  siege.endsDay++;
}

/** Kalkan talimatı: açıkken her gün gereken kadar geri alım. */
export function setShield(state: GameState, on: boolean): CommandResult {
  if (!underSiege(state)) return { ok: false, reason: tc('core.siege.none') };
  if (on === true) state.siege!.shield = true;
  else delete state.siege!.shield;
  return { ok: true };
}
