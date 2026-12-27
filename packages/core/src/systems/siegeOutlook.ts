import { ISSUANCE, SIEGE } from '@capital/content';
import { loansOf, overdraftOf, principalDue } from './credit';
import { CONTROL_THRESHOLD, DIVIDEND_RATIO, bookValue, confidenceFor, freeFloat, sharePrice, sharesHeld, sharesOutstanding } from './equity';
import { issuanceEnabled, issueQuote } from './issuance';
import { cashReserve, dailyBuyCap, findOrder, orderEstimate, sharesToControl } from './orders';
import { sharesToHold, shieldNeed, siegeRate, siegeReach, underSiege } from './siege';
import type { GameState } from '../types';

/**
 * Kuşatma kartının hesabı (Tur 136): bu ayarla devam edilirse ne olur.
 *
 * Üç cevabın değeri ancak sonuyla anlaşılıyor: rakip bugün %12'deyse bu iyi
 * mi kötü mü, kasadaki 8 milyon kalkana yeter mi, saldırı süreye sığar mı.
 * Kuşatma zar atmadığı için gün gün oynanabiliyor: aynı tavanlar, aynı sıra
 * (emirler, temettü, kredi, rakibin alımı, kalkan), bugünkü kârla büyüyen kasa
 * ve fiyatlar. Yeni bina kurulmadığını varsayıyor; kart bunu söylüyor.
 */

export interface SiegeForecast {
  /** Kaç gün sonra şirket rakibin; kaybedilmiyorsa null. */
  lostIn: number | null;
  /** Kaç gün sonra rakip oyuncunun; alınamıyorsa null. */
  takenIn: number | null;
  /** Rakibin sondaki payı (0..1): süre dolarken ya da biri kazanırken. */
  stake: number;
  /** O güne kadar hisseye giden para (₺). */
  spent: number;
}

export interface SiegeOutlook {
  /** Rakibin bugünkü payı (0..1). */
  stake: number;
  /** İlk alıma ve bitişe kalan gün. */
  startsIn: number;
  endsIn: number;
  /** Bugünkü talimatlarla. */
  now: SiegeForecast;
  shield: { on: boolean; need: number; cost: number; forecast: SiegeForecast };
  /** `short`: piyasada kontrole yetecek hissesi yok, emir verilemiyor. */
  attack: { on: boolean; need: number; cost: number; short: boolean; forecast: SiegeForecast };
  /** Bugün çıkarılabilecek en büyük ihraç; çıkarılamıyorsa null. */
  issue: { count: number; raised: number; founder: number; forecast: SiegeForecast } | null;
}

interface Plan {
  shield: boolean;
  attack: boolean;
  /** Bugün çıkarılan hisse ve getirdiği para. */
  issue?: { count: number; raised: number };
}

/** Oyuncunun süren bir devralma emri; alınan şirketin getireceği sayılmıyor. */
interface Bid {
  issuerId: string;
  need: number;
  cap: number;
  /** Piyasadaki hissesi kontrole yetiyor; yetmeyene emir verilemiyor. */
  reachable: boolean;
  book: number;
  profit: number;
  shares: number;
  markup: number;
}

function bidOn(state: GameState, issuerId: string): Bid {
  const me = state.playerCompanyId;
  const need = sharesToControl(state, me, issuerId);
  return {
    issuerId,
    need,
    cap: dailyBuyCap(state, issuerId),
    reachable: need <= freeFloat(state, issuerId),
    book: bookValue(state, issuerId),
    profit: state.companies[issuerId]!.today.profit,
    shares: sharesOutstanding(state, issuerId),
    markup: issuerId === state.siege!.rivalId ? 1 + SIEGE.premium : 1,
  };
}

function project(state: GameState, plan: Plan): SiegeForecast {
  const siege = state.siege!;
  const me = state.companies[state.playerCompanyId]!;
  const rival = state.companies[siege.rivalId]!;
  const { day } = state.time;
  const rate = siegeRate(state);
  const raised = plan.issue?.raised ?? 0;
  const outstanding = sharesOutstanding(state, me.id) + (plan.issue?.count ?? 0);
  // Tavan hisse sayısının payı: ihraçla birlikte büyüyor.
  const ownCap = Math.floor((dailyBuyCap(state, me.id) * outstanding) / sharesOutstanding(state, me.id));
  const reserve = cashReserve(me);
  const income = me.today.profit;
  // Emirler verildikleri sırayla ödeniyor: önce açılan parayı önce alıyor.
  const bids = (me.orders ?? []).filter((order) => state.companies[order.issuerId] && order.issuerId !== rival.id).map((order) => bidOn(state, order.issuerId));
  const assault = plan.attack ? bidOn(state, rival.id) : null;
  if (assault) {
    const placed = me.orders?.findIndex((order) => order.issuerId === rival.id) ?? -1;
    bids.splice(placed < 0 ? bids.length : placed, 0, assault);
  }
  const loans = loansOf(me).map((loan) => ({ ...loan }));
  /** Oyuncunun öbür hissedarları: temettü onlara da gidiyor. */
  let others = -sharesHeld(state, me.id, me.id) - sharesHeld(state, rival.id, me.id);
  for (const company of Object.values(state.companies)) others += sharesHeld(state, company.id, me.id);
  // Kredili hesap (vadesiz borç) ilk giren parayla kapanıyor.
  let cash = me.cash - overdraftOf(me) + raised;
  let book = bookValue(state, me.id) + raised;
  let float = freeFloat(state, me.id);
  let stake = sharesHeld(state, rival.id, me.id);
  let spent = 0;

  const price = (value: number, profit: number, shares: number): number =>
    (Math.max(0, value) * confidenceFor(profit / Math.max(1, value))) / shares;
  const pay = (count: number, each: number): number => {
    const cost = count * each;
    cash -= cost;
    spent += cost;
    return cost;
  };
  const shieldGap = (on: number): number =>
    sharesToHold(float, stake, outstanding, siegeReach(rate, Math.max(0, siege.endsDay - Math.max(siege.startsDay, on + 1))));
  const buy = (bid: Bid, on: number): void => {
    if (!bid.reachable || bid.need <= 0) return;
    const each = price(bid.book, bid.profit, bid.shares) * bid.markup;
    if (!(each > 0)) return;
    const claim = reserve + (plan.shield ? shieldGap(on) * price(book, income, outstanding) : 0);
    const count = Math.min(bid.cap, bid.need, Math.floor(Math.max(0, cash - claim) / each));
    if (count <= 0) return;
    bid.need -= count;
    book -= pay(count, each);
  };

  // Yeni verilen emir bugünün payını hemen alıyor.
  if (assault && !findOrder(state, me.id, rival.id)) buy(assault, day);
  const end = siege.endsDay - day;
  for (let ahead = 1; ahead <= end; ahead++) {
    const on = day + ahead;
    cash += income;
    book += income;
    for (const bid of bids) {
      bid.book += bid.profit;
      buy(bid, on);
    }
    const dividend = (Math.max(0, income) * DIVIDEND_RATIO * (stake + others)) / outstanding;
    cash -= dividend;
    book -= dividend;
    if (assault && assault.need <= 0) return { lostIn: null, takenIn: ahead, stake: stake / outstanding, spent };
    if (stake / outstanding > CONTROL_THRESHOLD) return { lostIn: ahead, takenIn: null, stake: stake / outstanding, spent };
    if (on >= siege.endsDay) break;
    for (const loan of loans) {
      const due = principalDue(loan, on);
      loan.balance -= due;
      cash -= due;
    }
    if (on >= siege.startsDay) {
      const taken = Math.floor(rate * float);
      stake += taken;
      float -= taken;
    }
    if (plan.shield) {
      const each = price(book, income, outstanding);
      const count = each > 0 ? Math.min(shieldGap(on), ownCap, Math.floor(Math.max(0, cash - reserve) / each)) : 0;
      if (count > 0) {
        float -= count;
        pay(count, each);
      }
    }
  }
  return { lostIn: null, takenIn: null, stake: stake / outstanding, spent };
}

/** Oyuncunun bugünkü talimatları. */
function standing(state: GameState): Plan {
  const { siege, playerCompanyId } = state;
  return { shield: siege!.shield === true, attack: findOrder(state, playerCompanyId, siege!.rivalId) !== undefined };
}

/** Bugünkü talimatlarla sonuç; kuşatma sürmüyorsa null. */
export function siegeForecast(state: GameState): SiegeForecast | null {
  return underSiege(state) ? project(state, standing(state)) : null;
}

/** Kartın rakamları; kuşatma sürmüyorsa null (pencerede fiyatı emir söylüyor). */
export function siegeOutlook(state: GameState): SiegeOutlook | null {
  const { siege } = state;
  if (!siege || !underSiege(state)) return null;
  const me = state.companies[state.playerCompanyId]!;
  const { day } = state.time;
  const outstanding = sharesOutstanding(state, me.id);
  const { shield, attack } = standing(state);
  const estimate = orderEstimate(state, me.id, siege.rivalId);
  const need = shieldNeed(state);
  const quote = issuanceEnabled(state) ? issueQuote(state, me.id) : null;
  const count = quote?.ok ? quote.maxShares : 0;
  const raised = count * (quote?.price ?? 0);
  return {
    stake: sharesHeld(state, siege.rivalId, me.id) / outstanding,
    startsIn: Math.max(0, siege.startsDay - day),
    endsIn: siege.endsDay - day,
    now: project(state, { shield, attack }),
    shield: { on: shield, need, cost: need * sharePrice(state, me.id), forecast: project(state, { shield: true, attack }) },
    attack: { on: attack, need: estimate.need, cost: estimate.cost, short: estimate.floatShort, forecast: project(state, { shield, attack: true }) },
    issue:
      count >= ISSUANCE.minShares
        ? {
            count,
            raised,
            founder: 1 - ((me.investorShares ?? 0) + count) / (outstanding + count),
            forecast: project(state, { shield, attack, issue: { count, raised } }),
          }
        : null,
  };
}
