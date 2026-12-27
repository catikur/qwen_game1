/**
 * Tur 136: son perde. Şirket zafer eşiğinin üçte birine varınca en güçlü
 * rakip banka kredisiyle oyuncunun hisselerini topluyor; oyuncu kalkan,
 * karşı saldırı ve halka arz arasında seçiyor.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ISSUANCE, SIEGE } from '@capital/content';
import { agenda } from '../src/agenda';
import { GameEngine } from '../src/engine';
import { ghostMoves } from '../src/ghost';
import { rivalProfiles } from '../src/profiles';
import { createScenarioGame } from '../src/scenario';
import { isLoggable, leagueLength } from '../src/systems/league';
import { runConsortiumTick } from '../src/systems/consortium';
import { runCreditTick } from '../src/systems/credit';
import { blockTrade, bookValue, buyShares, freeFloat, portfolioValue, sharePrice, sharesHeld, sharesOutstanding } from '../src/systems/equity';
import { takeoverTarget, victoryNetWorth } from '../src/systems/goals';
import { issueQuote, npcDefensiveIssue, npcIssue } from '../src/systems/issuance';
import { cashReserve, orderEstimate, ordersClaim } from '../src/systems/orders';
import { askPrice, besieges, shieldClaim, shieldNeed, siegePhase, siegeRate } from '../src/systems/siege';
import { holdSiegeAway, runSiegeTick } from '../src/systems/siegeDay';
import { startWork, worksStatus } from '../src/systems/works';
import { foundCity } from '../src/holding';
import type { CompanyState, GameState } from '../src/types';
import { RIVAL_SHARE, besieged, pass, rivals, setWorth, stake, world } from './siegeWorld';
import type { World } from './siegeWorld';

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

describe('kuşatmanın ilanı (Tur 136)', () => {
  test('zafer eşiğinin üçte birinde en güçlü rakip ilan ediyor; oyun duruyor', () => {
    const early = world(SIEGE.at * 0.97);
    runSiegeTick(early.state);
    assert.equal(early.state.siege, undefined);

    const w = world();
    w.state.time.speed = 3;
    runSiegeTick(w.state);
    const day = w.state.time.day;
    const { rivalId, name, formedDay, startsDay, endsDay, shares, loan } = w.state.siege!;
    assert.deepEqual(
      { rivalId, name, formedDay, startsDay, endsDay, shares, loan },
      { rivalId: w.rival.id, name: w.rival.name, formedDay: day, startsDay: day + SIEGE.warningDays, endsDay: day + SIEGE.warningDays + SIEGE.days, shares: 0, loan: 0 },
    );
    assert.equal(siegePhase(w.state), 'warning');
    assert.equal(w.state.time.speed, 0);
    assert.ok(w.state.news.some((item) => item.day === day && item.title.includes(w.rival.name)));
  });

  test('sona çok yakın eski kayıtta, senaryoda, zaferden sonra ve kapalı bayrakta yok', () => {
    const none = (change: (w: World) => void, share?: number): void => {
      const w = world(share);
      change(w);
      runSiegeTick(w.state);
      assert.equal(w.state.siege, undefined);
    };
    none(() => {}, SIEGE.until * 1.02);
    none(({ state }) => (state.victory = { day: 1, kind: 'tycoon' }));
    none(({ state }) => (state.flags.siege = false));
    none(({ state }) => (state.flags.raids = false));
    none(({ state }) => (state.flags.npcCompetition = false));
    none(({ state }) => (state.flags.randomEvents = false));
    none(({ state }) => (state.scenario = createScenarioGame('rescue').scenario));
    // En güçlü rakip bile çok küçükse kimse kuşatamıyor.
    none((w) => {
      for (const company of rivals(w.state)) if (company.netWorth > 0.15 * w.me.netWorth) setWorth(w.state, company, 0.15 * w.me.netWorth);
    });
    // Oyuncu hisselerini baştan kilitlediyse kuşatma sonuç vermez.
    none(({ me }) => (me.shares[me.id] = 5000));
  });

  test("Rahat'ta kuşatma yok: rakip hisselerin çoğunu zaten toplamış olsa da", () => {
    const w = world();
    w.state.difficulty = 'easy';
    setWorth(w.state, w.me, SIEGE.at * 1.02 * victoryNetWorth(w.state));
    setWorth(w.state, w.rival, w.me.netWorth * RIVAL_SHARE);
    w.rival.shares[w.me.id] = 4000;
    runSiegeTick(w.state);
    assert.equal(w.state.siege, undefined);
  });

  test('ligde kuşatma bitişten önce sığmıyorsa başlamıyor', () => {
    const league = (left: number): GameState => {
      const w = world();
      w.state.league = { weekId: '2026-W50', endDay: leagueLength('2026-W50'), curve: [] };
      w.state.time.day = leagueLength('2026-W50') - left;
      runSiegeTick(w.state);
      return w.state;
    };
    assert.equal(league(SIEGE.warningDays + SIEGE.days - 1).siege, undefined);
    assert.ok(league(SIEGE.warningDays + SIEGE.days).siege);
  });

  test('müttefik kuşatmıyor, sıradaki kuşatıyor; hissesi satılmayan yeni rakip de kuşatmıyor', () => {
    const w = world();
    const second = rivals(w.state)[1]!;
    setWorth(w.state, second, w.me.netWorth * 0.3);
    w.rival.relation = { score: 90, stance: 'allied', memory: [] };
    runSiegeTick(w.state);
    assert.equal(w.state.siege?.rivalId, second.id);

    const locked = world();
    const next = rivals(locked.state)[1]!;
    setWorth(locked.state, next, locked.me.netWorth * 0.3);
    locked.rival.lockedUntilDay = locked.state.time.day + 100;
    runSiegeTick(locked.state);
    assert.equal(locked.state.siege?.rivalId, next.id);
  });

  test('konsorsiyum sürerken kuşatma, kuşatma ve pencere sürerken konsorsiyum yok', () => {
    const w = world();
    const day = w.state.time.day;
    w.state.consortium = { leaderId: w.rival.id, memberIds: [w.rival.id], names: [w.rival.name], formedDay: day, startsDay: day + 45, baseShares: 0 };
    runSiegeTick(w.state);
    assert.equal(w.state.siege, undefined);

    const idle = besieged();
    // Konsorsiyumun aradığı oyuncu: çok önde, kasası dolu, uzun süredir kurmuyor.
    for (const company of rivals(idle.state)) setWorth(idle.state, company, Math.min(company.netWorth, idle.me.netWorth * 0.25));
    idle.state.time.day = 600;
    idle.state.siege!.startsDay = 620;
    idle.state.siege!.endsDay = 680;
    runConsortiumTick(idle.state);
    assert.equal(idle.state.consortium, undefined);
    delete idle.state.siege;
    runConsortiumTick(idle.state);
    assert.ok(idle.state.consortium, 'kuşatma yokken konsorsiyum kurulmalıydı');
  });
});

describe('alım ve sonu (Tur 136)', () => {
  test('hazırlıkta alım yok; sonra her gün serbest hissenin payı, krediyle', () => {
    const w = besieged();
    const cash = w.rival.cash;
    pass(w, SIEGE.warningDays - 1);
    assert.equal(sharesHeld(w.state, w.rival.id, w.me.id), 0);
    const float = freeFloat(w.state, w.me.id);
    const price = sharePrice(w.state, w.me.id);
    pass(w, 1);
    const bought = Math.floor(siegeRate(w.state) * float);
    assert.equal(siegePhase(w.state), 'buying');
    assert.deepEqual([sharesHeld(w.state, w.rival.id, w.me.id), w.state.siege!.shares], [bought, bought]);
    assert.ok(near(w.state.siege!.loan, bought * price));
    assert.equal(w.rival.cash, cash, 'rakibin kasası oynamamalı');
    pass(w, 1);
    assert.equal(w.state.siege!.shares, bought + Math.floor(siegeRate(w.state) * (float - bought)));
  });

  test('Dengeli ve Acımasız: cevap vermeyen şirketini kaybediyor', () => {
    for (const difficulty of ['normal', 'hard'] as const) {
      const w = world();
      w.state.difficulty = difficulty;
      setWorth(w.state, w.me, SIEGE.at * 1.02 * victoryNetWorth(w.state));
      setWorth(w.state, w.rival, w.me.netWorth * RIVAL_SHARE);
      runSiegeTick(w.state);
      pass(w, SIEGE.warningDays + SIEGE.days);
      assert.equal(w.state.gameOver?.byCompanyId, w.rival.id, difficulty);
    }
  });

  test('Acımasız rakip Dengeli olandan hızlı topluyor', () => {
    const w = besieged();
    const normal = siegeRate(w.state);
    w.state.difficulty = 'hard';
    assert.ok(siegeRate(w.state) > normal * 1.1);
  });

  test('%40 uyarısında oyun bir kez daha duruyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays);
    w.state.time.speed = 2;
    while (stake(w) < 0.4) {
      assert.equal(w.state.time.speed, 2);
      pass(w, 1);
    }
    assert.equal(w.state.time.speed, 0);
    w.state.time.speed = 2;
    pass(w, 1);
    assert.equal(w.state.time.speed, 2);
  });

  test('kalkan yalnız gerekeni alıyor ve süre doluyor: rehin piyasaya, ceza rakibe, pencere açık', () => {
    const w = besieged();
    assert.deepEqual(w.engine.dispatch({ type: 'SET_SHIELD', on: true }), { ok: true });
    pass(w, SIEGE.warningDays + SIEGE.days - 1);
    assert.equal(siegePhase(w.state), 'buying');
    const top = stake(w);
    assert.ok(top > 0.44 && top <= 0.5, `son gün pay %${(top * 100).toFixed(1)}`);
    assert.ok(sharesHeld(w.state, w.me.id, w.me.id) < 0.25 * sharesOutstanding(w.state, w.me.id));

    const { loan } = w.state.siege!;
    const float = freeFloat(w.state, w.me.id);
    const taken = w.state.siege!.shares;
    const worth = w.rival.cash - w.rival.debt;
    pass(w, 1);
    assert.equal(w.state.gameOver, undefined);
    assert.equal(sharesHeld(w.state, w.rival.id, w.me.id), 0);
    assert.equal(freeFloat(w.state, w.me.id), float + taken);
    assert.ok(near(w.rival.cash - w.rival.debt, worth - SIEGE.fine * loan));
    assert.equal(siegePhase(w.state), 'open');
    assert.equal(w.state.siege!.openUntil, w.state.time.day + SIEGE.openDays);
    assert.deepEqual(w.state.siege!.over, { day: w.state.time.day, how: 'held' });

    pass(w, SIEGE.openDays);
    assert.equal(siegePhase(w.state), null);
    // Şehir başına bir kez.
    runSiegeTick(w.state);
    assert.equal(siegePhase(w.state), null);
  });

  test('rakibin kuşatmadan önceki kendi hissesi süre dolunca duruyor', () => {
    const w = world();
    w.rival.shares[w.me.id] = 700;
    runSiegeTick(w.state);
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    pass(w, SIEGE.warningDays + SIEGE.days);
    assert.equal(siegePhase(w.state), 'open');
    assert.equal(sharesHeld(w.state, w.rival.id, w.me.id), 700);
  });

  test('zafer kuşatmayı bitiriyor, pencere açılmıyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 5);
    w.state.victory = { day: w.state.time.day, kind: 'tycoon' };
    pass(w, 1);
    assert.equal(sharesHeld(w.state, w.rival.id, w.me.id), 0);
    assert.equal(siegePhase(w.state), null);
    assert.equal(w.state.siege!.over?.how, 'victory');
  });

  test('zafer rakibin yarıyı geçtiği güne denk gelirse şirket oyuncunun', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays);
    const { siege } = w.state;
    w.rival.shares[w.me.id] = 4999;
    siege!.shares = 4999;
    setWorth(w.state, w.me, 1.2 * victoryNetWorth(w.state));
    w.engine.runDay();
    assert.ok(w.state.victory, 'zafer günü değil');
    w.engine.runDay();
    assert.equal(w.state.gameOver, undefined);
    assert.equal(siege!.over?.how, 'victory');
  });

  test('ihraçla hisse sayısı büyüyünce eşik ve kalkanın ihtiyacı yeni sayıyla', () => {
    const w = besieged();
    const before = shieldNeed(w.state);
    const quote = issueQuote(w.state, w.me.id);
    assert.ok(quote.ok, quote.reason);
    assert.ok(w.engine.dispatch({ type: 'ISSUE_SHARES', count: quote.maxShares }).ok);
    assert.ok(shieldNeed(w.state) < before);
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    pass(w, SIEGE.warningDays + SIEGE.days);
    assert.equal(w.state.gameOver, undefined);
    assert.equal(siegePhase(w.state), 'open');
  });
});

describe('karşı saldırı (Tur 136)', () => {
  test('kuşatanın hissesi oyuncuya primli; kural tek yerden', () => {
    const w = besieged();
    const { state, me, rival } = w;
    const list = sharePrice(state, rival.id);
    assert.ok(near(askPrice(state, me.id, rival.id), list * (1 + SIEGE.premium)));
    const other = rivals(state).find((company) => company.id !== rival.id)!;
    assert.equal(askPrice(state, me.id, other.id), sharePrice(state, other.id));
    assert.equal(askPrice(state, other.id, rival.id), list, 'prim yalnız oyuncuya');
    const { need, cost } = orderEstimate(state, me.id, rival.id);
    assert.ok(near(cost, need * list * (1 + SIEGE.premium)));
    const cash = me.cash;
    assert.ok(w.engine.dispatch({ type: 'BUY_SHARES', companyId: rival.id, count: 100 }).ok);
    assert.ok(near(cash - me.cash, 100 * list * (1 + SIEGE.premium)));
    // Pencerede eski fiyat.
    state.siege!.over = { day: state.time.day, how: 'held' };
    state.siege!.openUntil = state.time.day + 10;
    assert.equal(askPrice(state, me.id, rival.id), sharePrice(state, rival.id));
  });

  test('kuşatan savunmasız: baskın, ihraç ve geri alım yok; pencere kapanınca var', () => {
    const w = besieged();
    assert.ok(besieges(w.state, w.rival.id));
    assert.ok(!besieges(w.state, rivals(w.state).find((company) => company.id !== w.rival.id)!.id));
    // Oyuncu payın %35'ini aldı; rakibin kasası dolu.
    w.me.shares[w.rival.id] = 3500;
    w.rival.cash += 10_000_000;
    const probe = JSON.stringify(w.state);
    const held = (siege: GameState['siege']): number => {
      const engine = new GameEngine(JSON.parse(probe) as GameState);
      const state = engine.getState();
      if (siege) state.siege = siege;
      else delete state.siege;
      for (let day = 0; day < 3; day++) engine.runDay();
      const rival = state.companies[w.rival.id]!;
      return (rival.shares[rival.id] ?? 0) + sharesOutstanding(state, rival.id) - 10_000;
    };
    assert.equal(held(w.state.siege), 0);
    assert.ok(held(undefined) > 0, 'kuşatma yokken savunmalıydı');
  });

  test('kuşatan yeni hisse çıkarmıyor: ne büyümek ne savunmak için', () => {
    const w = besieged();
    const { state } = w;
    // İkisini de yapan doktrin teknolojinin: kuşatanın eline onu veriyoruz.
    const profile = { ...rivalProfiles(state).find((item) => item.trait === 'tech')!, id: w.rival.id };
    const probe = JSON.stringify(state);
    const issued = (siege: boolean, setup: (live: GameState, company: CompanyState) => void, act: typeof npcIssue): number => {
      const live = JSON.parse(probe) as GameState;
      const company = live.companies[profile.id]!;
      if (!siege) delete live.siege;
      setup(live, company);
      const before = sharesOutstanding(live, company.id);
      act(live, profile);
      return sharesOutstanding(live, company.id) - before;
    };
    const cases: [string, Parameters<typeof issued>[1], typeof npcIssue][] = [
      // Piyasa primli, kasa sıkışık.
      ['büyüme', (live, company) => {
        company.cash = 0;
        company.today.profit = bookValue(live, company.id);
      }, npcIssue],
      // Başka bir rakip hisselerinin %40'ını topladı.
      ['savunma', (live, company) => {
        setWorth(live, company, 10 * ISSUANCE.minBook);
        const raider = rivals(live).find((other) => other.id !== company.id)!;
        raider.shares[company.id] = Math.round(0.4 * sharesOutstanding(live, company.id));
      }, npcDefensiveIssue],
    ];
    for (const [name, setup, act] of cases) {
      assert.ok(issued(false, setup, act) > 0, `${name}: kuşatma yokken ihraç yapmalıydı`);
      assert.equal(issued(true, setup, act), 0, name);
    }
  });

  test('kuşatan başkasına da baskın yapmıyor', () => {
    const w = besieged();
    const { state, rival } = w;
    // Kasası dolu baskıncı ve ondan çok küçük bir hedef.
    rival.cash += 30_000_000;
    const small = rivals(state).at(-1)!;
    small.cash = 0;
    const probe = JSON.stringify(state);
    const raided = (siege: boolean): number => {
      const engine = new GameEngine(JSON.parse(probe) as GameState);
      const live = engine.getState();
      if (!siege) {
        delete live.siege;
        live.flags.siege = false;
      }
      for (let day = 0; day < 15; day++) engine.runDay();
      return Object.entries(live.companies[rival.id]!.shares).reduce((sum, [id, count]) => sum + (id === rival.id || id === w.me.id ? 0 : count), 0);
    };
    assert.equal(raided(true), 0);
    assert.ok(raided(false) > 0, 'kuşatma yokken baskın yapmalıydı');
  });

  test('rehinli hisse bir rakibe blok satılmıyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 10);
    const { shares } = w.state.siege!;
    w.rival.shares[w.me.id]! += 40;
    const other = rivals(w.state).find((company) => company.id !== w.rival.id)!;
    other.cash += 50_000_000;
    assert.equal(blockTrade(w.state, other.id, w.rival.id, w.me.id, 41), false);
    assert.ok(blockTrade(w.state, other.id, w.rival.id, w.me.id, 40));
    assert.equal(sharesHeld(w.state, w.rival.id, w.me.id), shares);
  });

  test('ikisi aynı gün yarıyı geçerse alan oyuncu', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 5);
    w.rival.shares[w.me.id] = 5100;
    w.state.siege!.shares = 5100;
    w.me.shares[w.rival.id] = 5001;
    pass(w, 1);
    assert.equal(w.state.gameOver, undefined);
    assert.equal(w.state.companies[w.rival.id], undefined);
    assert.equal(freeFloat(w.state, w.me.id), sharesOutstanding(w.state, w.me.id));
  });

  test('oyuncu kuşatanı alınca kendi hisseleri piyasaya dönüyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 10);
    assert.ok(w.state.siege!.shares > 0);
    w.me.shares[w.rival.id] = 5001;
    pass(w, 1);
    assert.equal(w.state.companies[w.rival.id], undefined);
    assert.equal(sharesHeld(w.state, w.me.id, w.me.id), 0);
    assert.equal(freeFloat(w.state, w.me.id), sharesOutstanding(w.state, w.me.id));
    assert.equal(siegePhase(w.state), null);
    assert.equal(w.state.siege!.over?.how, 'gone');
  });

  test('kuşatanı başka bir rakip alırsa rehin ona geçmiyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 10);
    w.rival.shares[w.me.id]! += 300; // kendi hissesi: o geçiyor
    const other = rivals(w.state).find((company) => company.id !== w.rival.id)!;
    other.shares[w.rival.id] = 5001;
    pass(w, 1);
    assert.equal(w.state.companies[w.rival.id], undefined);
    assert.equal(sharesHeld(w.state, other.id, w.me.id), 300);
    assert.equal(w.state.siege!.over?.how, 'gone');
  });
});

describe('kuşatmanın çevresi (Tur 136)', () => {
  test('rehinli hisse rakibin değerinde yok, hacizde de satılmıyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 10);
    assert.equal(portfolioValue(w.state, w.rival.id), 0);
    const pledged = w.state.siege!.shares;
    w.rival.shares[w.me.id]! += 50;
    assert.ok(near(portfolioValue(w.state, w.rival.id), 50 * sharePrice(w.state, w.me.id)));
    // Kredili hesabı sınırın çok üstünde: banka el koyuyor.
    w.rival.cash = 0;
    w.rival.debt += w.rival.netWorth * 3;
    for (let day = 0; day < 60; day++) runCreditTick(w.state);
    assert.ok(sharesHeld(w.state, w.rival.id, w.me.id) >= pledged);
  });

  test('uzaktaki şehirde saat duruyor', () => {
    const w = besieged();
    const { startsDay, endsDay } = w.state.siege!;
    for (let day = 0; day < 30; day++) {
      w.state.time.day++;
      holdSiegeAway(w.state);
    }
    assert.deepEqual([w.state.siege!.startsDay, w.state.siege!.endsDay], [startsDay + 30, endsDay + 30]);
    assert.equal(w.state.siege!.shares, 0);
    // Pencere de bekliyor; bitmiş kuşatmanın günü değişmiyor.
    w.state.siege!.over = { day: 5, how: 'held' };
    w.state.siege!.openUntil = w.state.time.day + 9;
    w.state.time.day++;
    holdSiegeAway(w.state);
    assert.deepEqual([w.state.siege!.openUntil, w.state.siege!.over], [w.state.time.day + 9, { day: 5, how: 'held' }]);
  });

  test('başka şehirdeyken kuşatanla alışveriş de duruyor: emir almıyor, talimat savunmuyor', () => {
    const w = besieged();
    pass(w, SIEGE.warningDays + 25);
    assert.ok(stake(w) > 0.25);
    w.me.cash += 30_000_000;
    assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok);
    w.state.remote = { payout: 'half', defend: true };
    const before = { mine: sharesHeld(w.state, w.me.id, w.rival.id), treasury: sharesHeld(w.state, w.me.id, w.me.id), rivals: stake(w), ends: w.state.siege!.endsDay };
    const engine = new GameEngine(foundCity(w.state, 'standard', 2_000_000));
    for (let day = 0; day < 20; day++) engine.runDay();
    const away = engine.getState().holding!.dormant[0]!.state;
    const me = away.companies[w.me.id]!;
    assert.deepEqual(
      { mine: sharesHeld(away, me.id, w.rival.id), treasury: sharesHeld(away, me.id, me.id), rivals: sharesHeld(away, w.rival.id, me.id) / sharesOutstanding(away, me.id), ends: away.siege!.endsDay },
      { ...before, ends: before.ends + 20 },
    );
    assert.equal(me.orders?.[0]?.issuerId, w.rival.id, 'emir kayboldu');
  });

  test('açık kalkanın parasıyla büyük yatırım başlatılmıyor', () => {
    const w = besieged();
    const land = w.state.map.tiles.find((tile) => tile.kind === 'plot' && !tile.ownerId)!;
    land.ownerId = w.me.id;
    land.landValue = 40_000_000;
    w.me.workRights = 1;
    const { cost, left } = worksStatus(w.state);
    w.me.cash = cost! * 1.1;
    assert.equal(worksStatus(w.state).affordable, true);
    assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok);
    assert.ok(shieldClaim(w.state) > 0.1 * cost!);
    assert.equal(worksStatus(w.state).affordable, false);
    const refused = startWork(w.state, w.me.id, left[0]!);
    assert.equal(refused.ok, false);
    assert.match(refused.reason!, /kalkan/);
    w.engine.dispatch({ type: 'SET_SHIELD', on: false });
    assert.ok(startWork(w.state, w.me.id, left[0]!).ok);
  });

  test('kalkan işletmenin kasasına dokunmuyor', () => {
    const w = besieged();
    const land = w.state.map.tiles.find((tile) => tile.kind === 'plot' && !tile.ownerId)!;
    land.ownerId = w.me.id;
    land.landValue = 40_000_000;
    w.me.today.upkeep = 400_000;
    const reserve = cashReserve(w.me);
    assert.ok(reserve >= 2_000_000);
    w.me.cash = reserve + 100_000;
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    pass(w, 5);
    assert.ok(sharesHeld(w.state, w.me.id, w.me.id) > 0);
    assert.ok(w.me.cash >= reserve);
  });

  test('para önce kalkana: emir ve müdür kalkanın bedelini ayırıyor', () => {
    const w = besieged();
    // Değer kasada değil arsada: kasa azalınca hisse fiyatı onunla düşmesin.
    const land = w.state.map.tiles.find((tile) => tile.kind === 'plot' && !tile.ownerId)!;
    land.ownerId = w.me.id;
    land.landValue = 40_000_000;
    const claim = shieldNeed(w.state) * sharePrice(w.state, w.me.id);
    assert.equal(shieldClaim(w.state), 0);
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    assert.ok(claim > 0 && near(shieldClaim(w.state), claim));
    assert.ok(near(ordersClaim(w.state, w.me), claim));
    w.me.cash = claim * 0.3;
    assert.ok(shieldClaim(w.state) > w.me.cash);
    assert.ok(w.engine.dispatch({ type: 'PLACE_TAKEOVER_ORDER', companyId: w.rival.id }).ok);
    assert.equal(sharesHeld(w.state, w.me.id, w.rival.id), 0, 'kalkanın parasıyla saldırdı');
    // Rakibin alım gücü oyuncunun kalkanına bakmıyor.
    assert.equal(ordersClaim(w.state, rivals(w.state)[1]!), 0);
  });

  test('boş kasayla kalkan sayıları bozmuyor', () => {
    const w = besieged();
    w.me.cash = -500_000;
    assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok);
    pass(w, SIEGE.warningDays + 3);
    assert.equal(sharesHeld(w.state, w.me.id, w.me.id), 0);
    assert.ok(Number.isFinite(w.me.cash) && w.me.cash === -500_000);
  });

  test('kalkan komutu yalnız kuşatmada, günlüğe giriyor', () => {
    const w = world();
    assert.equal(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok, false);
    runSiegeTick(w.state);
    assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: true }).ok);
    assert.equal(w.state.siege!.shield, true);
    assert.ok(w.engine.dispatch({ type: 'SET_SHIELD', on: false }).ok);
    assert.equal(w.state.siege!.shield, undefined);
    assert.ok(isLoggable({ type: 'SET_SHIELD', on: true }));
  });

  test('kuşatma kayıttan aynen dönüyor ve şehrin gününde kendiliğinden başlıyor', () => {
    const w = world();
    w.engine.runDay();
    assert.ok(w.state.siege, 'gün adımı kuşatmayı başlatmadı');
    const twin = new GameEngine(JSON.parse(JSON.stringify(w.state)) as GameState);
    for (let day = 0; day < 40; day++) {
      w.engine.runDay();
      twin.runDay();
    }
    assert.equal(JSON.stringify(twin.getState().siege), JSON.stringify(w.state.siege));
    assert.ok(w.state.siege!.shares > 0);
  });
});

describe('kuşatma gündemde (Tur 136)', () => {
  const chip = ({ state }: World) => agenda(state).find((item) => item.kind === 'siege');
  test('hazırlık, alım ve pencere kendi kalemiyle; baskın kalemi tekrar etmiyor', () => {
    const w = world();
    assert.equal(chip(w), undefined);
    runSiegeTick(w.state);
    assert.deepEqual([chip(w)!.urgency, chip(w)!.daysLeft, chip(w)!.tone, chip(w)!.companyId], [3, SIEGE.warningDays, 'bad', w.rival.id]);
    pass(w, SIEGE.warningDays + 15);
    const held = stake(w);
    assert.ok(held > 0.1);
    assert.ok(chip(w)!.label.includes(`%${Math.round(held * 100)}`));
    assert.deepEqual([chip(w)!.daysLeft, chip(w)!.progress], [SIEGE.days - 15, held / 0.5]);
    assert.ok(!agenda(w.state).some((item) => item.kind === 'raid'), 'aynı rakip iki kez');
    // Yeterli cevap verilince acil değil.
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    assert.equal(chip(w)!.urgency, 1);
    pass(w, SIEGE.days - 15);
    assert.deepEqual([siegePhase(w.state), chip(w)!.tone, chip(w)!.daysLeft], ['open', 'good', SIEGE.openDays]);
    pass(w, SIEGE.openDays);
    assert.equal(chip(w), undefined);
  });

  test('rakibin kuşatmayla ilgisi olmayan baskını yine kendi kaleminde', () => {
    const w = besieged();
    const other = rivals(w.state).find((company) => company.id !== w.rival.id)!;
    other.shares[w.me.id] = 1500;
    assert.ok(agenda(w.state).some((item) => item.kind === 'raid' && item.key === `raid:${other.id}`));
  });

  test('kuşatanı Gündem kuşatmada önermiyor, pencerede öneriyor', () => {
    const w = besieged();
    for (const company of rivals(w.state)) if (company.id !== w.rival.id) delete w.state.companies[company.id];
    w.me.cash += 200_000_000;
    assert.equal(takeoverTarget(w.state), null);
    w.state.siege!.over = { day: w.state.time.day, how: 'held' };
    w.state.siege!.openUntil = w.state.time.day + 10;
    assert.equal(takeoverTarget(w.state)?.companyId, w.rival.id);
  });

  test('kuşatmaya cevap verilmeden başka rakip de önerilmiyor', () => {
    const w = besieged();
    w.me.cash += 60_000_000;
    assert.equal(takeoverTarget(w.state), null);
    w.engine.dispatch({ type: 'SET_SHIELD', on: true });
    const target = takeoverTarget(w.state);
    assert.ok(target && target.companyId !== w.rival.id, 'kalkan açıkken artan parayla önerilmeli');
    // Kalkanın bedeli boştaki paradan düşülüyor.
    w.me.today.profit = 0;
    const idle = target.cost + shieldClaim(w.state) * 0.5;
    const land = w.state.map.tiles.find((tile) => tile.kind === 'plot' && !tile.ownerId)!;
    land.ownerId = w.me.id;
    land.landValue = w.me.cash - w.me.debt - idle;
    w.me.cash = w.me.debt + idle;
    assert.notEqual(takeoverTarget(w.state)?.companyId, target.companyId);
    w.state.siege!.over = { day: w.state.time.day, how: 'held' };
    assert.equal(takeoverTarget(w.state)?.companyId, target.companyId);
  });

  test('kalkan liderin hamlelerinde; kapatmak hamle değil', () => {
    const moves = ghostMoves([[300, { type: 'SET_SHIELD', on: true }], [310, { type: 'SET_SHIELD', on: false }]], 0, 400);
    assert.deepEqual(moves.map((move) => [move.kind, move.count, move.day]), [['shield', 1, 300]]);
  });
});

// Elle alım da borsanın kuralıyla: kuşatan hisseyi oyuncudan alamaz, piyasadan alır.
test('kuşatmada başka rakibin fiyatı ve oyuncunun geri alımı değişmiyor', () => {
  const w = besieged();
  const price = sharePrice(w.state, w.me.id);
  const cash = w.me.cash;
  assert.ok(buyShares(w.state, w.me.id, w.me.id, 100).ok);
  assert.ok(near(cash - w.me.cash, 100 * price));
});
