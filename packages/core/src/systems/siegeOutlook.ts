import { ISSUANCE, SIEGE } from '@capital/content';
import { withBuildingIndex } from './buildingIndex';
import { loansOf, overdraftOf, principalDue } from './credit';
import { CONTROL_THRESHOLD, DIVIDEND_RATIO, bookValue, confidenceFor, freeFloat, sharePrice, sharesHeld, sharesOutstanding } from './equity';
import { issuanceEnabled, issueQuote } from './issuance';
import { capRemaining, cashReserve, dailyBuyCap, findOrder, orderEstimate, sharesToControl } from './orders';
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

/** Bir şirketin hesaptaki defteri: bugünkü kârıyla büyüyor, temettü ödüyor ve alıyor. */
interface Ledger {
  book: number;
  profit: number;
  shares: number;
  /** Öbür şirketlerin elindeki hisseleri. */
  holders: Map<string, number>;
}

function ledgersOf(state: GameState): Map<string, Ledger> {
  const companies = Object.values(state.companies);
  return new Map(
    companies.map((issuer) => [
      issuer.id,
      {
        book: bookValue(state, issuer.id),
        profit: issuer.today.profit,
        shares: sharesOutstanding(state, issuer.id),
        holders: new Map(
          companies.filter((holder) => holder.id !== issuer.id && sharesHeld(state, holder.id, issuer.id) > 0).map((holder) => [holder.id, sharesHeld(state, holder.id, issuer.id)]),
        ),
      },
    ]),
  );
}

const priceOf = ({ book, profit, shares }: Ledger): number => (Math.max(0, book) * confidenceFor(profit / Math.max(1, book))) / shares;

/** Oyuncunun süren bir devralma emri; alınan şirketin getireceği sayılmıyor. */
interface Bid {
  issuer: Ledger;
  need: number;
  cap: number;
  /** Piyasadaki hissesi kontrole yetiyor; yetmeyene emir verilemiyor. */
  reachable: boolean;
  markup: number;
}

function project(state: GameState, plan: Plan): SiegeForecast {
  const siege = state.siege!;
  const me = state.companies[state.playerCompanyId]!;
  const rival = state.companies[siege.rivalId]!;
  const { day } = state.time;
  const rate = siegeRate(state);
  const raised = plan.issue?.raised ?? 0;
  const ledgers = ledgersOf(state);
  const own = ledgers.get(me.id)!;
  own.book += raised;
  own.shares += plan.issue?.count ?? 0;
  const outstanding = own.shares;
  // Tavan hisse sayısının payı: ihraçla birlikte büyüyor.
  const ownCap = Math.floor((dailyBuyCap(state, me.id) * outstanding) / sharesOutstanding(state, me.id));
  const reserve = cashReserve(me);
  const bidOn = (issuerId: string): Bid => {
    const need = sharesToControl(state, me.id, issuerId);
    return {
      issuer: ledgers.get(issuerId)!,
      need,
      cap: dailyBuyCap(state, issuerId),
      reachable: need <= freeFloat(state, issuerId),
      markup: issuerId === rival.id ? 1 + SIEGE.premium : 1,
    };
  };
  // Emirler verildikleri sırayla ödeniyor: önce açılan parayı önce alıyor.
  const bids = (me.orders ?? []).filter((order) => state.companies[order.issuerId] && order.issuerId !== rival.id).map((order) => bidOn(order.issuerId));
  const assault = plan.attack ? bidOn(rival.id) : null;
  if (assault) {
    const placed = me.orders?.findIndex((order) => order.issuerId === rival.id) ?? -1;
    bids.splice(placed < 0 ? bids.length : placed, 0, assault);
  }
  const loans = loansOf(me).map((loan) => ({ ...loan }));
  // Kredili hesap (vadesiz borç) ilk giren parayla kapanıyor.
  let cash = me.cash - overdraftOf(me) + raised;
  let float = freeFloat(state, me.id);
  let spent = 0;

  const stake = (): number => own.holders.get(rival.id) ?? 0;
  const pay = (count: number, each: number): number => {
    const cost = count * each;
    cash -= cost;
    spent += cost;
    return cost;
  };
  const shieldGap = (on: number): number =>
    sharesToHold(float, stake(), outstanding, siegeReach(rate, Math.max(0, siege.endsDay - Math.max(siege.startsDay, on + 1))));
  const buy = (bid: Bid, on: number, cap = bid.cap): void => {
    if (!bid.reachable || bid.need <= 0) return;
    const each = priceOf(bid.issuer) * bid.markup;
    if (!(each > 0)) return;
    const claim = reserve + (plan.shield ? shieldGap(on) * priceOf(own) : 0);
    const count = Math.min(cap, bid.need, Math.floor(Math.max(0, cash - claim) / each));
    if (count <= 0) return;
    bid.need -= count;
    bid.issuer.holders.set(me.id, (bid.issuer.holders.get(me.id) ?? 0) + count);
    own.book -= pay(count, each);
  };
  /** `runDividendTick`'in aynısı: herkes herkese. */
  const payDividends = (): void => {
    for (const issuer of ledgers.values()) {
      if (issuer.profit <= 0) continue;
      for (const [holderId, count] of issuer.holders) {
        const share = (issuer.profit * DIVIDEND_RATIO * count) / issuer.shares;
        issuer.book -= share;
        ledgers.get(holderId)!.book += share;
        if (issuer === own) cash -= share;
        if (holderId === me.id) cash += share;
      }
    }
  };

  // Yeni verilen emir hemen alıyor: bugünün tavanından elle alınan düşüldükten sonra kalanı.
  if (assault && !findOrder(state, me.id, rival.id)) buy(assault, day, capRemaining(state, me.id, rival.id));
  const end = siege.endsDay - day;
  for (let ahead = 1; ahead <= end; ahead++) {
    const on = day + ahead;
    cash += own.profit;
    for (const ledger of ledgers.values()) ledger.book += ledger.profit;
    for (const bid of bids) buy(bid, on);
    payDividends();
    if (assault && assault.need <= 0) return { lostIn: null, takenIn: ahead, stake: stake() / outstanding, spent };
    if (stake() / outstanding > CONTROL_THRESHOLD) return { lostIn: ahead, takenIn: null, stake: stake() / outstanding, spent };
    if (on >= siege.endsDay) break;
    for (const loan of loans) {
      const due = principalDue(loan, on);
      loan.balance -= due;
      cash -= due;
    }
    if (on >= siege.startsDay) {
      const taken = Math.floor(rate * float);
      own.holders.set(rival.id, stake() + taken);
      float -= taken;
    }
    if (plan.shield) {
      const each = priceOf(own);
      const count = each > 0 ? Math.min(shieldGap(on), ownCap, Math.floor(Math.max(0, cash - reserve) / each)) : 0;
      if (count > 0) {
        float -= count;
        pay(count, each);
      }
    }
  }
  return { lostIn: null, takenIn: null, stake: stake() / outstanding, spent };
}

/** Oyuncunun bugünkü talimatları. */
function standing(state: GameState): Plan {
  const { siege, playerCompanyId } = state;
  return { shield: siege!.shield === true, attack: findOrder(state, playerCompanyId, siege!.rivalId) !== undefined };
}

/** Bugünkü talimatlarla sonuç; kuşatma sürmüyorsa null. */
export function siegeForecast(state: GameState): SiegeForecast | null {
  return underSiege(state) ? withBuildingIndex(state, () => project(state, standing(state))) : null;
}

/** Kartın rakamları; kuşatma sürmüyorsa null (pencerede fiyatı emir söylüyor). */
export function siegeOutlook(state: GameState): SiegeOutlook | null {
  return underSiege(state) ? withBuildingIndex(state, () => outlookOf(state)) : null;
}

function outlookOf(state: GameState): SiegeOutlook {
  const siege = state.siege!;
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
