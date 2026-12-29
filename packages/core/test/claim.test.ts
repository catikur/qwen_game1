import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, CLAIM, SCENARIOS, SIEGE } from '@capital/content';
import { agenda } from '../src/agenda';
import { runFacts, runValue } from '../src/career';
import { GameEngine } from '../src/engine';
import { holdingWins, openCityQuote } from '../src/holding';
import { claimStatus, declareVictory, runClaimTick } from '../src/systems/claim';
import { formConsortium } from '../src/systems/consortium';
import { createdValue, runGoalTick, takeoverTarget, victoryNetWorth } from '../src/systems/goals';
import { runSiegeTick } from '../src/systems/siegeDay';
import { createScenarioGame } from '../src/scenario';
import { createLeagueGame } from '../src/league';
import type { GameState } from '../src/types';
import { besieged, pass, setWorth, world } from './siegeWorld';
import type { World } from './siegeWorld';

/** Kuşatmayı geride bırakmış şehir; en güçlü rakip oyuncunun değerinin `rival` katında. */
function ahead(share: number = CLAIM.at * 1.02, rival = 1 / (CLAIM.lead * 1.05)): World {
  const w = world(share);
  setWorth(w.state, w.rival, w.me.netWorth * rival);
  for (const company of Object.values(w.state.companies)) {
    if (!company.isPlayer && company.id !== w.rival.id && company.netWorth > w.rival.netWorth) setWorth(w.state, company, w.rival.netWorth * 0.9);
  }
  w.state.siege = { rivalId: w.rival.id, name: w.rival.name, formedDay: 100, startsDay: 120, endsDay: 180, shares: 0, loan: 0, over: { day: 180, how: 'held' } };
  return w;
}

/** Hakkı kazanmış şehir. */
function earned(share?: number): World {
  const w = ahead(share);
  runClaimTick(w.state);
  assert.equal(w.state.claimDay, w.state.time.day, 'hak kazanılmadı');
  return w;
}

const setShare = ({ state, me }: World, share: number): void => setWorth(state, me, share * victoryNetWorth(state) + (state.importedCapital ?? 0));

describe('zaferi ilan etme hakkı (Tur 137)', () => {
  test('hedefin yarısı, bir buçuk kat ve süren saldırı yok: üçü birden', () => {
    const ok = ahead();
    runClaimTick(ok.state);
    assert.equal(ok.state.claimDay, ok.state.time.day);
    assert.ok(ok.state.news.some((item) => item.tone === 'good' && /ilan/.test(item.title + item.body)), 'haber yok');

    const half = ahead(CLAIM.at * 0.98);
    runClaimTick(half.state);
    assert.equal(half.state.claimDay, undefined, 'hedefin yarısı dolmadan');

    const close = ahead(CLAIM.at * 1.02, 1 / (CLAIM.lead * 0.95));
    runClaimTick(close.state);
    assert.equal(close.state.claimDay, undefined, 'en güçlü rakip yakınken');

    const siege = besieged(CLAIM.at * 1.02);
    setWorth(siege.state, siege.rival, siege.me.netWorth * 0.3);
    runClaimTick(siege.state);
    assert.equal(siege.state.claimDay, undefined, 'kuşatma sürerken');
    assert.equal(claimStatus(siege.state)!.threat, 'siege');
  });

  test('durum üç koşulu ayrı ayrı ve tam hedefe kalanı söylüyor', () => {
    const { state, me, rival } = ahead();
    const status = claimStatus(state)!;
    assert.ok(Math.abs(status.share - createdValue(state) / victoryNetWorth(state)) < 1e-9);
    assert.ok(Math.abs(status.lead - me.netWorth / rival.netWorth) < 1e-9);
    assert.equal(status.rival, rival.name);
    assert.equal(status.threat, null);
    assert.ok(Math.abs(status.left - (victoryNetWorth(state) - createdValue(state))) < 1e-6);
    assert.deepEqual([status.earned, status.open], [false, false], 'hak günün sonunda yazılıyor');
  });

  test('kasadan gelen para iki koşula da sayılmıyor (inceleme)', () => {
    // Yarım hedefi dolduran ama ikinci sıradaki şehir; kasadan gelen parayla defterde birinci.
    const w = ahead(CLAIM.at * 1.02, 1.1);
    const sent = w.me.netWorth;
    w.state.importedCapital = sent;
    setWorth(w.state, w.me, w.me.netWorth + sent);
    assert.ok(w.me.netWorth > w.rival.netWorth * CLAIM.lead, 'dünya kurulmadı: para yetmiyor');
    const status = claimStatus(w.state)!;
    assert.ok(Math.abs(status.lead - (w.me.netWorth - sent) / w.rival.netWorth) < 1e-9, String(status.lead));
    assert.ok(Math.abs(status.share - CLAIM.at * 1.02) < 1e-6, String(status.share));
    runClaimTick(w.state);
    assert.equal(w.state.claimDay, undefined);
    // Kasaya gönderdiği parayla da kazanmıyor: değer şehirde değil.
    const out = ahead(CLAIM.at * 1.02, 1 / (CLAIM.lead * 1.05));
    out.state.importedCapital = -out.me.netWorth * 0.5;
    setWorth(out.state, out.me, out.me.netWorth * 0.5);
    runClaimTick(out.state);
    assert.equal(out.state.claimDay, undefined);
  });

  test('kazanılan hak kalıyor: oran düşse de, haber bir kez', () => {
    const w = earned();
    const news = w.state.news.length;
    const day = w.state.claimDay;
    setWorth(w.state, w.rival, w.me.netWorth * 0.8);
    setShare(w, CLAIM.at * 0.9);
    w.state.time.day++;
    runClaimTick(w.state);
    assert.equal(w.state.claimDay, day);
    assert.equal(w.state.news.length, news);
    assert.ok(claimStatus(w.state)!.open);
  });

  test('birinci sırada değilken ilan yok; yeniden geçince var (inceleme)', () => {
    const w = earned();
    setWorth(w.state, w.rival, w.me.netWorth * 1.1);
    const behind = claimStatus(w.state)!;
    assert.deepEqual([behind.earned, behind.first, behind.open, behind.threat], [true, false, false, null]);
    const refused = declareVictory(w.state);
    assert.ok(!refused.ok && refused.reason?.includes(w.rival.name), refused.ok ? 'ilan edildi' : refused.reason);
    assert.ok(!agenda(w.state).some((entry) => entry.kind === 'claim'));
    setWorth(w.state, w.rival, w.me.netWorth * 0.95);
    assert.ok(declareVictory(w.state).ok);
  });

  test('konsorsiyum sürerken hak da gelmiyor (inceleme)', () => {
    const w = ahead();
    assert.ok(formConsortium(w.state, 20), 'konsorsiyum kurulmadı');
    runClaimTick(w.state);
    assert.equal(w.state.claimDay, undefined);
    delete w.state.consortium;
    runClaimTick(w.state);
    assert.equal(w.state.claimDay, w.state.time.day);
  });

  test('yeni bir saldırı sürerken ilan yok; bitince hak yerinde', () => {
    const w = earned();
    assert.ok(formConsortium(w.state, 20), 'konsorsiyum kurulmadı');
    const status = claimStatus(w.state)!;
    assert.deepEqual([status.earned, status.open, status.threat], [true, false, 'consortium']);
    const refused = declareVictory(w.state);
    assert.ok(!refused.ok && refused.reason);
    assert.equal(w.state.victory, undefined);
    delete w.state.consortium;
    assert.ok(claimStatus(w.state)!.open);

    // Hakkı kuşatmadan önce kazanan (kuşatacak rakip yokken): kuşatma ilanı kapatıyor.
    const early = earned();
    delete early.state.siege;
    runSiegeTick(early.state);
    assert.ok(early.state.siege, 'kuşatma ilan edilmedi');
    assert.equal(claimStatus(early.state)!.open, false);
    assert.ok(!declareVictory(early.state).ok);
  });

  test('ligde ve süren senaryoda yok; senaryo bitince var', () => {
    const league = createLeagueGame('2026-W52', 'Lig AŞ', null);
    assert.equal(claimStatus(league), null);
    const scenario = createScenarioGame('rescue', { companyName: 'Senaryo AŞ' });
    const me = scenario.companies[scenario.playerCompanyId]!;
    me.netWorth = victoryNetWorth(scenario) * 0.8;
    for (const company of Object.values(scenario.companies)) if (!company.isPlayer) company.netWorth = 1_000_000;
    assert.equal(claimStatus(scenario), null);
    runClaimTick(scenario);
    assert.equal(scenario.claimDay, undefined);
    assert.ok(!declareVictory(scenario).ok);
    scenario.scenario!.finishedDay = scenario.time.day;
    assert.ok(claimStatus(scenario));
    scenario.league = { ...league.league!, finishedDay: scenario.time.day, outcome: 'finished' };
    assert.equal(claimStatus(scenario), null, 'biten ligde de yok');
  });

  test('oyunun kendi gününde: hedefin %80\'inde açılan eski kayıt ilk günde kazanıyor', () => {
    const w = ahead(0.8);
    delete w.state.siege;
    w.engine.runDay();
    assert.equal(w.state.siege, undefined, 'eşiğin üstünde kuşatma yok');
    assert.equal(w.state.claimDay, w.state.time.day);
  });

  test('günün sırası: kuşatmanın bittiği gün hak geliyor, tam zaferin geldiği gün gelmiyor (inceleme)', () => {
    const last = ahead(0.7);
    last.state.siege = { rivalId: last.rival.id, name: last.rival.name, formedDay: 100, startsDay: 120, endsDay: last.state.time.day + 1, shares: 0, loan: 0 };
    assert.equal(claimStatus(last.state)!.threat, 'siege');
    last.engine.runDay();
    assert.ok(last.state.siege!.over, 'kuşatma o gün bitmedi');
    assert.equal(last.state.claimDay, last.state.time.day);

    const full = ahead(1.2);
    full.engine.runDay();
    assert.equal(full.state.victory!.kind, 'tycoon');
    assert.equal(full.state.claimDay, undefined);
  });
});

describe('zaferin ilanı (Tur 137)', () => {
  test('hak yokken komut geri dönüyor', () => {
    const { engine, state } = ahead();
    const result = engine.dispatch({ type: 'DECLARE_VICTORY' });
    assert.ok(!result.ok && result.reason);
    assert.equal(state.victory, undefined);
  });

  test('komut zaferi yazıyor: tür, gün, yol; oyun duruyor, takvim yürüyebiliyor', () => {
    const { engine, state } = earned();
    state.time.speed = 3;
    assert.ok(engine.dispatch({ type: 'DECLARE_VICTORY' }).ok);
    const victory = state.victory!;
    assert.equal(victory.kind, 'declared');
    assert.equal(victory.day, state.time.day);
    assert.ok(victory.path && victory.shares && victory.acquisitions !== undefined);
    assert.equal(victory.dismissed, undefined, 'zafer ekranı açılmalı');
    assert.equal(state.time.speed, 0);
    assert.equal(claimStatus(state), null);
    assert.ok(!engine.dispatch({ type: 'DECLARE_VICTORY' }).ok, 'ikinci kez ilan');
    const { day } = state.time;
    engine.runDay();
    assert.equal(state.time.day, day + 1);
    assert.equal(state.victory!.kind, 'declared');
  });

  test('ilan savunmasız rakibin penceresini kapatmıyor, yeni saldırı da başlatmıyor', () => {
    const w = earned(0.55);
    w.state.siege = { ...w.state.siege!, over: { day: w.state.time.day, how: 'held' }, openUntil: w.state.time.day + SIEGE.openDays };
    assert.ok(declareVictory(w.state).ok);
    pass(w, 3);
    assert.equal(w.state.siege!.over!.how, 'held');
    assert.equal(w.state.siege!.openUntil, w.state.time.day - 3 + SIEGE.openDays);
  });

  test('ikinci şehri açıyor', () => {
    const { state } = earned();
    assert.ok(!openCityQuote(state).ok);
    assert.ok(declareVictory(state).ok);
    assert.ok(openCityQuote(state).ok, openCityQuote(state).reason);
    assert.equal(holdingWins(state), 1);
  });

  test('tam hedefe varınca aynı kayıt tam zafere dönüyor, bir kez daha kutlanıyor', () => {
    const w = earned();
    assert.ok(declareVictory(w.state).ok);
    const { day } = w.state.victory!;
    // Yol ilk zaferinki: o günden sonra defter değişse de.
    Object.assign(w.state.victory!, { path: 'freight', acquisitions: 7 });
    const shares = w.state.victory!.shares;
    w.state.victory!.dismissed = true;
    w.state.time.day += 40;
    runGoalTick(w.state);
    assert.equal(w.state.victory!.kind, 'declared', 'hedefe varmadan döndü');
    setShare(w, 1.01);
    w.state.time.speed = 2;
    runGoalTick(w.state);
    const full = w.state.victory!;
    assert.deepEqual([full.kind, full.day, full.declaredDay, full.dismissed, full.path, full.acquisitions], ['tycoon', day + 40, day, undefined, 'freight', 7]);
    assert.equal(full.shares, shares);
    assert.equal(w.state.time.speed, 0);
    assert.equal(w.state.goals!['tycoon'], day + 40);
    const news = w.state.news.length;
    runGoalTick(w.state);
    assert.equal(w.state.news.length, news, 'tam zafer iki kez ilan edildi');
    assert.equal(holdingWins(w.state), 1);
  });

  test('ilandan sonra tam hedefin yolu açık: alınabilecek rakip yine söyleniyor', () => {
    const w = earned();
    for (const company of Object.values(w.state.companies)) {
      delete company.lockedUntilDay;
      delete company.playerLockedUntilDay;
    }
    const before = takeoverTarget(w.state);
    assert.ok(before, 'dünya kurulmadı: alınabilecek rakip yok');
    assert.ok(declareVictory(w.state).ok);
    assert.deepEqual(takeoverTarget(w.state), before);
    w.state.victory!.kind = 'tycoon';
    assert.equal(takeoverTarget(w.state), null);
  });

  test('gündem hakkı söylüyor; saldırı sürerken ve ilandan sonra susuyor', () => {
    const { state } = earned();
    const item = agenda(state).find((entry) => entry.kind === 'claim')!;
    assert.ok(item, 'gündemde yok');
    assert.deepEqual([item.urgency, item.tone, item.daysLeft], [2, 'good', null]);
    assert.ok(formConsortium(state, 20));
    assert.ok(!agenda(state).some((entry) => entry.kind === 'claim'));
    delete state.consortium;
    assert.ok(declareVictory(state).ok);
    assert.ok(!agenda(state).some((entry) => entry.kind === 'claim'));
  });
});

describe('erken zafer: kariyer ve holding (Tur 137)', () => {
  const badge = (id: string) => ACHIEVEMENTS.find((def) => def.id === id)!;

  test('rozetler zafer sayıyor; günü sayan Yıldırım tam hedef istiyor', () => {
    const w = earned();
    assert.ok(w.state.time.day < 500);
    assert.ok(declareVictory(w.state).ok);
    const early = runFacts(w.state);
    assert.deepEqual(early.wins.map((win) => [win.day, win.declared]), [[w.state.time.day, true]]);
    assert.equal(runValue(badge('first_victory'), early), 1);
    assert.equal(runValue(badge('blitz'), early), 0);

    const declaredDay = w.state.time.day;
    w.state.time.day += 10;
    setShare(w, 1.01);
    runGoalTick(w.state);
    const full = runFacts(w.state);
    assert.deepEqual(full.wins.map((win) => [win.day, win.declared, win.declaredDay]), [[declaredDay + 10, undefined, declaredDay]]);
    assert.equal(runValue(badge('first_victory'), full), 1);
    assert.equal(runValue(badge('blitz'), full), 1);
  });

  test('bekleyen şehrin hakkı ve tam zaferi oynanan şehre haber', () => {
    const home = earned();
    assert.ok(declareVictory(home.state).ok);
    home.state.victory!.dismissed = true;
    const opened = home.engine.dispatch({ type: 'OPEN_CITY', capital: 5_000_000, citySize: 'standard' });
    assert.ok(opened.ok, opened.ok ? '' : opened.reason);
    const active: GameState = home.engine.getState();
    const away = active.holding!.dormant[0]!.state;
    assert.equal(away.victory!.kind, 'declared');
    const me = away.companies[away.playerCompanyId]!;
    setWorth(away, me, victoryNetWorth(away) * 1.05 + (away.importedCapital ?? 0));
    home.engine.runDay();
    assert.equal(away.victory!.kind, 'tycoon');
    const told = (pattern: RegExp) => active.news.filter((item) => item.title.includes(away.cityName!) && pattern.test(item.title + item.body)).length;
    const wins = told(/zafer/i);
    assert.ok(wins > 0, 'tam zaferin haberi yok');
    home.engine.runDay();
    assert.equal(told(/zafer/i), wins, 'aynı zafer ertesi gün yine haber');

    // Aynı şehir, bu kez hiç ilan edilmemiş: hakkın haberi.
    delete away.victory;
    delete away.claimDay;
    delete away.goals!['tycoon'];
    setWorth(away, me, victoryNetWorth(away) * 0.7 + (away.importedCapital ?? 0));
    home.engine.runDay();
    assert.notEqual(away.claimDay, undefined, 'bekleyen şehir hakkı kazanmadı');
    assert.equal(told(/ilan/), 1, 'hakkın haberi yok');
    home.engine.runDay();
    assert.equal(told(/ilan/), 1, 'aynı hak ertesi gün yine haber');
  });

  test('senaryo sürerken bekleyen şehir de hak kazanmıyor', () => {
    const def = SCENARIOS.find((entry) => entry.goal.kind === 'holding')!;
    const engine = new GameEngine(createScenarioGame(def.id, { companyName: 'Holding AŞ' }));
    const active = engine.getState();
    const away = active.holding!.dormant[0]!.state;
    assert.equal(away.scenario, undefined, 'senaryo oynanan şehirde duruyor');
    setWorth(away, away.companies[away.playerCompanyId]!, victoryNetWorth(away) * 0.7 + (away.importedCapital ?? 0));
    for (const company of Object.values(away.companies)) if (!company.isPlayer) setWorth(away, company, 5_000_000);
    engine.runDay();
    assert.equal(away.claimDay, undefined);
    active.scenario!.finishedDay = active.time.day;
    engine.runDay();
    assert.notEqual(away.claimDay, undefined, 'senaryo bitince kazanıyor');
  });
});
