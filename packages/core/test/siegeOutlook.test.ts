/**
 * Tur 136: kuşatma kartının hesabı. Kartın söylediği son pay ve günler,
 * aynı ayarla oynanan kuşatmanın sonucu olmalı.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SIEGE } from '@capital/content';
import { runCreditTick } from '../src/systems/credit';
import { capRemaining, dailyBuyCap, orderEstimate, runOrderTick } from '../src/systems/orders';
import { runDividendTick, runTakeoverTick, sharePrice, sharesHeld, sharesOutstanding } from '../src/systems/equity';
import { siegePhase } from '../src/systems/siege';
import { runSiegeTick } from '../src/systems/siegeDay';
import { siegeOutlook } from '../src/systems/siegeOutlook';
import type { LoanState } from '../src/types';
import { besieged, pass, rivals, stake, world } from './siegeWorld';
import type { World } from './siegeWorld';

/** Kâr yok: takvimden ve kuşatmadan başka bir şey oynamıyor, hesap birebir tutmalı. */
function still(cash?: number): World {
  const w = besieged();
  // Değerin yarısı arsada, yarısı kasada.
  const land = w.state.map.tiles.find((tile) => tile.kind === 'plot' && !tile.ownerId)!;
  land.ownerId = w.me.id;
  land.landValue = 20_000_000;
  w.me.cash = cash ?? 16_000_000;
  w.me.today.profit = 0;
  w.rival.today.profit = 0;
  return w;
}

const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
/** Kuşatma bitene ya da biri kazanana kadar oynar; kaç gün sürdüğünü döndürür. */
function play(w: World): number {
  let days = 0;
  while (!w.state.gameOver && !w.state.siege!.over && days < 200) {
    pass(w, 1);
    days++;
  }
  return days;
}

/** Paranın da oynadığı gün, motorun sırasıyla: kâr, emirler, temettü, devralma, kredi, kuşatma. */
function moneyDay({ state }: World): void {
  state.time.day++;
  for (const company of Object.values(state.companies)) company.cash += company.today.profit;
  runOrderTick(state);
  runDividendTick(state);
  runTakeoverTick(state, () => {});
  runCreditTick(state);
  runSiegeTick(state);
}

/** Emri verip oynar; kartın sözüyle aynı biçimde sonucu döndürür. */
function attackFor(w: World): { lostIn: number | null; takenIn: number | null } {
  assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok);
  let days = 0;
  while (!w.state.gameOver && !w.state.siege!.over) {
    moneyDay(w);
    days++;
  }
  return { lostIn: w.state.gameOver ? days : null, takenIn: w.state.siege!.over?.how === 'gone' ? days : null };
}

describe('kuşatma kartının hesabı (Tur 136)', () => {
  test('kuşatma yokken ve pencerede hesap yok', () => {
    const w = world();
    assert.equal(siegeOutlook(w.state), null);
    const open = besieged();
    open.state.siege!.over = { day: 1, how: 'held' };
    open.state.siege!.openUntil = open.state.time.day + 5;
    assert.equal(siegeOutlook(open.state), null);
  });

  test('hiçbir şey yapılmazsa kaybedilecek gün', () => {
    const w = still();
    const { now, stake: held, startsIn, endsIn } = siegeOutlook(w.state)!;
    assert.deepEqual([held, startsIn, endsIn], [0, SIEGE.warningDays, SIEGE.warningDays + SIEGE.days]);
    assert.equal(now.takenIn, null);
    const days = play(w);
    assert.ok(w.state.gameOver);
    assert.equal(now.lostIn, days);
  });

  test('kalkan: gereken hisse, bedeli ve sondaki pay', () => {
    const w = still();
    const { shield } = siegeOutlook(w.state)!;
    assert.equal(shield.on, false);
    assert.ok(near(shield.cost, shield.need * sharePrice(w.state, w.me.id)));
    assert.deepEqual([shield.forecast.lostIn, shield.forecast.takenIn], [null, null]);
    const cash = w.me.cash;
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    assert.equal(siegeOutlook(w.state)!.shield.on, true);
    assert.deepEqual(siegeOutlook(w.state)!.now, shield.forecast);
    let last = 0;
    while (!w.state.siege!.over) {
      last = stake(w);
      pass(w, 1);
    }
    assert.equal(w.state.siege!.over!.how, 'held');
    assert.ok(near(shield.forecast.stake, last), `${shield.forecast.stake} ≠ ${last}`);
    assert.ok(near(shield.forecast.spent, cash - w.me.cash, 1e-6));
  });

  test('karşı saldırı: kaç günde ve o gün rakip nerede', () => {
    const w = still(40_000_000);
    const { attack } = siegeOutlook(w.state)!;
    const estimate = orderEstimate(w.state, w.me.id, w.rival.id);
    assert.deepEqual([attack.on, attack.need, attack.cost, attack.short], [false, estimate.need, estimate.cost, false]);
    w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id });
    assert.equal(siegeOutlook(w.state)!.attack.on, true);
    let last = 0;
    let days = 0;
    while (!w.state.siege!.over) {
      last = stake(w);
      pass(w, 1);
      days++;
    }
    assert.equal(w.state.siege!.over!.how, 'gone');
    assert.equal(attack.forecast.takenIn, days);
    assert.ok(near(attack.forecast.stake, last));
    assert.equal(attack.forecast.lostIn, null);
  });

  test('parası yetişmeyen saldırı kaybettiriyor; hesap da öyle diyor', () => {
    const w = still(3_000_000);
    const { attack } = siegeOutlook(w.state)!;
    assert.equal(attack.forecast.takenIn, null);
    w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id });
    const days = play(w);
    assert.ok(w.state.gameOver);
    assert.equal(attack.forecast.lostIn, days);
  });

  test('rakibin piyasadaki hissesi kontrole yetmiyorsa saldırı da sonuç vermiyor', () => {
    const w = still(200_000_000);
    w.rival.shares[w.rival.id] = 5200;
    const { attack } = siegeOutlook(w.state)!;
    assert.equal(attack.short, true);
    assert.deepEqual([attack.forecast.takenIn, attack.forecast.spent], [null, 0]);
    assert.ok(attack.forecast.lostIn !== null);
    assert.equal(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok, false);
  });

  test('halka arz: giren para, kurucu payı ve sondaki pay', () => {
    const w = still();
    const { issue } = siegeOutlook(w.state)!;
    assert.ok(issue);
    const cash = w.me.cash;
    assert.ok(w.engine.dispatch({ type: 'ISSUE_SHARES', count: issue.count }).ok);
    assert.ok(near(issue.raised, w.me.cash - cash));
    assert.ok(near(issue.founder, 1 - w.me.investorShares! / sharesOutstanding(w.state, w.me.id)));
    let last = 0;
    while (!w.state.siege!.over && !w.state.gameOver) {
      last = stake(w);
      pass(w, 1);
    }
    assert.equal(issue.forecast.lostIn, null);
    assert.equal(w.state.siege!.over?.how, 'held');
    assert.ok(near(issue.forecast.stake, last));
  });

  test('kuşatmanın ortasında da tutuyor: kalkan açık, emir sürüyor', () => {
    const w = still(12_000_000);
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id });
    pass(w, SIEGE.warningDays + 12);
    assert.ok(siegePhase(w.state) === 'buying');
    const { now } = siegeOutlook(w.state)!;
    let last = 0;
    while (!w.state.siege!.over) {
      last = stake(w);
      pass(w, 1);
    }
    assert.deepEqual(w.state.siege, { ...w.state.siege!, over: { day: w.state.time.day, how: 'held' } });
    assert.deepEqual([now.takenIn, now.lostIn], [null, null]);
    assert.ok(near(now.stake, last));
  });

  test('başka rakibe süren emir parayı önce alıyor: hesap ikisini birden sayıyor', () => {
    const w = still(16_000_000);
    const alone = siegeOutlook(w.state)!.attack.forecast;
    assert.ok(alone.takenIn !== null);
    const other = rivals(w.state).find((company) => company.id !== w.rival.id)!;
    other.cash += 25_000_000 - other.netWorth;
    other.today.profit = 0;
    assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: other.id }).ok);
    const { attack } = siegeOutlook(w.state)!;
    assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok);
    const days = play(w);
    assert.ok(w.state.gameOver, 'para ikisine yetmemeliydi');
    assert.deepEqual([attack.forecast.takenIn, attack.forecast.lostIn], [null, days]);
  });

  test('kredinin taksiti, vadesi gelen tahvil ve kuşatana giden temettü kasadan çıkıyor', () => {
    const loan: LoanState = { id: 'k', kind: 'term', principal: 6_000_000, balance: 6_000_000, rate: 0, startDay: 0, termDays: 100_000, payment: 40_000 };
    const bond: LoanState = { ...loan, kind: 'bond', principal: 3_500_000, balance: 3_500_000, termDays: 235, payment: 0 };
    for (const [cash, ...loans] of [[1_000_000, loan], [300_000, bond], [1_000_000]] as [number, ...LoanState[]][]) {
      const w = still(cash);
      const profit = 60_000;
      w.me.today.profit = profit;
      w.me.debt = loans.reduce((sum, entry) => sum + entry.balance, 0);
      w.me.credit = { rating: 'A', overdraftDays: 0, loans: structuredClone(loans) };
      assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok);
      const { now } = siegeOutlook(w.state)!;
      const start = w.state.time.day;
      let last = 0;
      while (!w.state.gameOver && !w.state.siege!.over) {
        last = stake(w);
        w.state.time.day++;
        w.me.cash += profit;
        runOrderTick(w.state);
        runDividendTick(w.state);
        runTakeoverTick(w.state, () => {});
        runCreditTick(w.state);
        runSiegeTick(w.state);
      }
      const real = w.state.gameOver ? w.state.time.day - start : null;
      assert.equal(now.lostIn, real, `${loans[0]?.kind ?? 'kredisiz'}: ${now.lostIn} ≠ ${real}`);
      assert.equal(real === null, loans.length === 0, 'kredisiz şehir dayanmalı, borçlu olan dayanmamalı');
      assert.ok(near(now.stake, last, 1e-3), `${now.stake} ≠ ${last}`);
    }
  });

  test('rakibin temettüsü saldırıyı besliyor, hissesini de ucuzlatıyor', () => {
    const results: string[] = [];
    // Son para temettüden geliyor: 15,3 milyon yetişmiyor, 15,4 milyon son haftada yetişiyor.
    for (const [cash, profit] of [[14_500_000, 0], [15_300_000, 60_000], [15_400_000, 60_000], [15_600_000, 60_000], [20_500_000, 150_000]] as const) {
      const w = still(cash);
      w.me.credit = { rating: 'A', overdraftDays: 0, loans: [] };
      for (const company of rivals(w.state)) company.today.profit = 0;
      w.rival.today.profit = profit;
      const { forecast } = siegeOutlook(w.state)!.attack;
      const real = attackFor(w);
      assert.deepEqual({ lostIn: forecast.lostIn, takenIn: forecast.takenIn }, real, `${cash} kasa, rakibin kârı ${profit}`);
      results.push(real.takenIn === null ? 'kayıp' : 'aldı');
    }
    assert.deepEqual(results, ['aldı', 'kayıp', 'aldı', 'aldı', 'aldı']);
  });

  test('başka şirketteki payın temettüsü de kasaya giriyor', () => {
    const w = still(1_000_000);
    w.me.credit = { rating: 'A', overdraftDays: 0, loans: [] };
    const other = rivals(w.state).find((company) => company.id !== w.rival.id)!;
    for (const company of rivals(w.state)) company.today.profit = 0;
    other.today.profit = 600_000;
    w.me.shares[other.id] = 4000;
    assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok);
    const { now } = siegeOutlook(w.state)!;
    let days = 0;
    let last = 0;
    while (!w.state.gameOver && !w.state.siege!.over) {
      last = stake(w);
      moneyDay(w);
      days++;
    }
    assert.equal(now.lostIn, w.state.gameOver ? days : null);
    assert.equal(w.state.siege!.over?.how, 'held', 'temettü kalkana yetmeliydi');
    assert.ok(near(now.stake, last, 1e-3), `${now.stake} ≠ ${last}`);
  });

  test('bugün elle alınan hisse bugünün payından düşüyor', () => {
    const w = still(60_000_000);
    pass(w, SIEGE.warningDays + 5);
    // Bugünün payı alınınca kontrole iki günden bir hisse fazlası kalıyor.
    const cap = dailyBuyCap(w.state, w.rival.id);
    w.me.shares[w.rival.id] = Math.floor(sharesOutstanding(w.state, w.rival.id) / 2) - 3 * cap;
    // Rakip bugün yarının altında, iki gün sonra üstünde.
    w.state.siege!.shares = w.rival.shares[w.me.id] = Math.floor(sharesOutstanding(w.state, w.me.id) / 2) - 30;
    assert.ok(w.engine.dispatch({ type: 'BUY_SHARES', companyId: w.rival.id, count: cap }).ok);
    assert.equal(capRemaining(w.state, w.me.id, w.rival.id), 0);
    const { forecast } = siegeOutlook(w.state)!.attack;
    assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok);
    const days = play(w);
    assert.ok(w.state.gameOver);
    assert.deepEqual([forecast.lostIn, forecast.takenIn], [days, null]);
  });

  test('boş kasa ve eksi kâr: sayılar sonlu, kalkan "yetişmez" diyor', () => {
    const w = still(-200_000);
    w.me.today.profit = -50_000;
    const outlook = siegeOutlook(w.state)!;
    for (const { forecast } of [outlook.shield, outlook.attack]) {
      assert.ok(Number.isFinite(forecast.stake) && Number.isFinite(forecast.spent));
      assert.equal(forecast.spent, 0);
      assert.ok(forecast.lostIn !== null);
    }
    assert.equal(sharesHeld(w.state, w.me.id, w.me.id), 0);
  });
});
