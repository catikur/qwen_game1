/**
 * Tur 134: rutin inşaatın devri. Otuz binaya varan şirket bir inşaat müdürü
 * tutabiliyor; müdür oyuncunun kuralıyla her gün kendiliğinden kuruyor.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, MANAGER_RULES, WORKS_RULES } from '@capital/content';
import { buildCost, zoningBlocker } from '../src/actions';
import { GameEngine } from '../src/engine';
import { foundCity } from '../src/holding';
import { createLeagueGame, decodeRunChecked, encodeRun, runFromState, simFingerprintParts, verifyRun } from '../src/league';
import { createScenarioGame } from '../src/scenario';
import { isDistrictOpen, recomputeNetWorth, tilePrice } from '../src/systems/city';
import { victoryNetWorth } from '../src/systems/goals';
import { isLoggable } from '../src/systems/league';
import { managerDistricts, managerPick, managerPreview, managerStatus, runManagerOffer, runManagerTick } from '../src/systems/manager';
import type { ManagerPick } from '../src/systems/manager';
import { estimateInvestment } from '../src/systems/market';
import { ghostMoves, ghostTally } from '../src/ghost';
import { agenda } from '../src/agenda';
import { formatMoney } from '../src/format';
import { tc } from '../src/i18n';
import { dayOfMonth } from '../src/selectors';
import { orderEstimate } from '../src/systems/orders';
import { projectPayback } from '../src/systems/realestate';
import { worksStatus } from '../src/systems/works';
import { createNewGame } from '../src/worldgen';
import type { BuildingInstance, CompanyState, GameState } from '../src/types';
import { hireManager, menuStrategy } from './proxy';

interface World {
  engine: GameEngine;
  state: GameState;
  me: CompanyState;
}

const mine = (state: GameState): BuildingInstance[] => Object.values(state.buildings).filter((b) => b.companyId === state.playerCompanyId);

/** Boş parsellere bakkal dikerek şirketi `count` binaya getirir; komutlar motordan. */
function fill({ engine, state, me }: World, count: number): void {
  const cash = me.cash;
  me.cash = 1e9;
  for (const tile of state.map.tiles) {
    if (mine(state).length >= count) break;
    if (tile.kind !== 'plot' || tile.ownerId || tile.structureId || !isDistrictOpen(state, tile.districtId)) continue;
    if (!engine.dispatch({ type: 'BUY_TILE', tileId: tile.id }).ok) continue;
    engine.dispatch({ type: 'BUILD', tileId: tile.id, defId: 'corner_shop' });
  }
  me.cash = cash;
}

function world(buildings: number = MANAGER_RULES.buildings, cash = 20_000_000, seed = 7): World {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Devreden AŞ' }));
  const state = engine.getState();
  const w = { engine, state, me: state.companies[state.playerCompanyId]! };
  if (buildings > 0) fill(w, buildings);
  w.me.cash = cash;
  recomputeNetWorth(state);
  return w;
}

const [PATIENT, LOW] = [MANAGER_RULES.paybacks.at(-1)!, MANAGER_RULES.keeps[0]!];
const hire = ({ engine }: World, rule: Partial<{ on: boolean; payback: number; keep: number }> = {}) =>
  engine.dispatch({ type: 'SET_MANAGER', on: true, payback: PATIENT, keep: LOW, ...rule });
const wait = ({ engine }: World, days: number): void => {
  for (let day = 0; day < days; day++) engine.runDay();
};
/** Teklifin geldiği ve müdürün tutulduğu bir dünya. */
function hired(rule: Parameters<typeof hire>[1] = {}, cash?: number): World {
  const w = world(MANAGER_RULES.buildings, cash);
  wait(w, 1);
  assert.deepEqual(hire(w, rule), { ok: true });
  return w;
}

describe('teklif (Tur 134)', () => {
  test('otuzuncu binada geliyor, bina sayısı düşünce kaybolmuyor, müdür kendiliğinden başlamıyor', () => {
    const w = world(MANAGER_RULES.buildings - 1);
    wait(w, 1);
    assert.equal(managerStatus(w.state).rule, null);
    assert.equal(managerStatus(w.state).have, MANAGER_RULES.buildings - 1);
    const refused = hire(w);
    assert.equal(refused.ok, false);
    assert.equal(w.me.manager, undefined);

    fill(w, MANAGER_RULES.buildings);
    wait(w, 1);
    const { rule } = managerStatus(w.state);
    assert.equal(rule?.on, false);
    assert.equal(rule?.sinceDay, w.state.time.day);
    assert.equal(mine(w.state).length, MANAGER_RULES.buildings);

    const lost = mine(w.state)[0]!;
    assert.ok(w.engine.dispatch({ type: 'DEMOLISH', tileId: lost.tileId }).ok);
    wait(w, 1);
    assert.deepEqual(hire(w), { ok: true });
    assert.equal(managerStatus(w.state).rule?.on, true);
  });

  test('bozuk kural reddediliyor, eskisi kalıyor', () => {
    const w = hired();
    const before = JSON.stringify(w.me.manager);
    for (const bad of [{ payback: NaN }, { payback: 1e9 }, { keep: -1 }, { keep: NaN }, { keep: 0.07 }, { on: 'evet' as unknown as boolean }, { payback: '200' as unknown as number }]) {
      assert.equal(hire(w, bad).ok, false, JSON.stringify(bad));
      assert.equal(JSON.stringify(w.me.manager), before, JSON.stringify(bad));
    }
  });

  test('senaryo sürerken teklif yok; bitince geliyor', () => {
    const engine = new GameEngine(createScenarioGame('clinics'));
    const state = engine.getState();
    const w = { engine, state, me: state.companies[state.playerCompanyId]! };
    fill(w, MANAGER_RULES.buildings);
    wait(w, 1);
    assert.equal(managerStatus(state).rule, null);
    assert.equal(hire(w).ok, false);
    state.scenario!.finishedDay = state.time.day;
    runManagerOffer(state);
    assert.equal(managerStatus(state).rule?.on, false);
  });

  test('kapalı müdür günü değiştirmiyor', () => {
    const [a, b] = [world(), world()];
    wait(a, 1);
    wait(b, 1);
    hire(b);
    hire(b, { on: false });
    wait(a, 10);
    wait(b, 10);
    const strip = ({ state }: World): string => JSON.stringify({ ...state, meta: null, companies: { ...state.companies, [state.playerCompanyId]: { ...state.companies[state.playerCompanyId]!, manager: null } } });
    assert.equal(strip(b), strip(a));
  });
});

describe('müdürün günü (Tur 134)', () => {
  test('günde en çok bir bina; menünün en kazançlısı, arsa + yapı + ücret kasadan', () => {
    const w = hired();
    const before = mine(w.state).length;
    const copy = JSON.parse(JSON.stringify(w.state)) as GameState;
    // Aynı günü elle: müdür bölgelere sırayla bakıyor, bugünküne bir bina.
    const ids = new Set(mine(w.state).map((b) => b.id));
    const { cash } = copy.companies[copy.playerCompanyId]!;
    runManagerTick(copy);
    const built = mine(copy).filter((b) => !ids.has(b.id));
    assert.equal(built.length, 1);
    const [shop] = built;
    const paid = cash - copy.companies[copy.playerCompanyId]!.cash;
    const price = tilePrice(w.state, shop!.tileId, w.me.id);
    const cost = buildCost(w.state, w.me.id, shop!.defId);
    assert.equal(paid, price + cost + Math.round(cost * MANAGER_RULES.fee));
    const { rule } = managerStatus(copy);
    assert.deepEqual(rule?.recent, [{ day: copy.time.day, defId: shop!.defId, districtId: shop!.districtId, tileId: shop!.tileId, cost: paid }]);
    assert.equal(rule?.built, 1);
    assert.equal(rule?.spent, paid);

    wait(w, 20);
    const count = mine(w.state).length - before;
    assert.ok(count >= 5 && count <= 20, `20 günde ${count} bina`);
    const perDay = new Map<number, number>();
    for (const b of mine(w.state)) if (b.builtDay > 1) perDay.set(b.builtDay, (perDay.get(b.builtDay) ?? 0) + 1);
    assert.ok([...perDay.values()].every((n) => n === 1), 'bir günde birden çok bina');
  });

  test('kasada oyuncunun payı kalıyor; parası yetmezse arsayı da almıyor', () => {
    for (const keep of MANAGER_RULES.keeps) {
      const w = hired({ keep });
      const floor = keep * w.me.netWorth;
      const owned = () => w.state.map.tiles.filter((t) => t.ownerId === w.me.id && !t.buildingId).length;
      const empty = owned();
      for (let day = 0; day < 25; day++) {
        // Gün içindeki gider kasayı payın altına indirebilir; müdür indiremez.
        w.me.cash = floor + 150_000 * day;
        const built = mine(w.state).length;
        runManagerTick(w.state);
        w.state.time.day += 1;
        assert.ok(w.me.cash >= floor, `pay ${floor}, kasa ${w.me.cash}`);
        assert.equal(owned(), empty);
        if (day === 0) assert.equal(mine(w.state).length, built);
      }
      assert.ok(managerStatus(w.state).rule!.built > 0, `pay ${keep}: hiç kurmadı`);
    }
  });

  test('en geç dönüş: kurduğu her bina kuralın gününden önce dönüyor, kısa kural daha az kuruyor', () => {
    const count = new Map<number, number>();
    for (const payback of MANAGER_RULES.paybacks) {
      // Kurdukça kalan bina azalıyor: uzun kural daha geç duruyor.
      const w = hired({ payback }, 200_000_000);
      for (let day = 0; day < 150; day++) {
        runManagerTick(w.state);
        w.state.time.day += 1;
        const pick = managerPick(w.state, w.state.districts[day % w.state.districts.length]!.id, w.me.manager!);
        if (pick) assert.ok(pick.paybackDays <= payback && pick.paybackDays >= pick.cost / pick.dailyProfit, `${pick.defId}: ${pick.paybackDays.toFixed(0)} gün > ${payback}`);
      }
      count.set(payback, w.me.manager!.built);
    }
    const [short, , long] = MANAGER_RULES.paybacks.map((payback) => count.get(payback)!);
    assert.ok(short! < long!, `${short} < ${long}`);
  });

  test('projenin inşaatı ve doluşu geri dönüşe sayılıyor: menünün hesabı', () => {
    const engine = new GameEngine(createNewGame({ seed: 1, companyName: 'Proje AŞ' }));
    const state = engine.getState();
    while (state.time.day < 227) {
      if (!hireManager(engine, MANAGER_RULES.start) && state.time.day % 5 === 0) menuStrategy(engine, 1);
      engine.runDay();
    }
    state.companies[state.playerCompanyId]!.cash = 100_000_000;
    const projects = (payback: number): ManagerPick[] =>
      managerDistricts(state).map((district) => managerPick(state, district.id, { payback, keep: LOW })).filter((pick): pick is ManagerPick => (BUILDING_BY_ID[pick?.defId ?? '']?.buildDays ?? 0) > 0);
    const all = projects(100_000);
    assert.ok(all.length > 0, 'hiç proje görülmedi');
    for (const pick of all) {
      const def = BUILDING_BY_ID[pick.defId]!;
      const { utilisation } = estimateInvestment(state, pick.districtId, def.id, state.playerCompanyId, pick.tileId)!;
      assert.equal(pick.paybackDays, projectPayback(def, pick.cost, pick.dailyProfit, utilisation));
      assert.ok(pick.paybackDays > pick.cost / pick.dailyProfit + def.buildDays!);
      // Kuralın sınırı bütün süre: bir gün kısası bu projeyi almıyor.
      assert.notEqual(managerPick(state, pick.districtId, { payback: pick.paybackDays - 1, keep: LOW })?.defId, def.id);
    }
  });

  test('üretim, dolaylı bina, sanayi ve liman oyuncunun; boş arsasına da dokunmuyor', () => {
    const w = hired();
    const spare = w.state.map.tiles.find((t) => t.kind === 'plot' && !t.ownerId && !t.structureId && isDistrictOpen(w.state, t.districtId) && !MANAGER_RULES.skip.includes(w.state.districts[t.districtId]!.archetype as never))!;
    assert.ok(w.engine.dispatch({ type: 'BUY_TILE', tileId: spare.id }).ok);
    const day = w.state.time.day;
    for (let i = 0; i < 60; i++) {
      w.me.cash = 50_000_000;
      wait(w, 1);
    }
    const built = mine(w.state).filter((b) => b.builtDay > day);
    assert.ok(built.length > 30, `${built.length} bina`);
    for (const b of built) {
      const def = BUILDING_BY_ID[b.defId]!;
      assert.ok(['outlet', 'rental', 'hotel'].includes(def.role), def.id);
      assert.ok(!['industrial', 'port'].includes(w.state.districts[b.districtId]!.archetype), `${def.id} · ${w.state.districts[b.districtId]!.archetype}`);
      assert.equal(zoningBlocker(w.state, b.districtId, b.defId), null);
    }
    assert.equal(w.state.map.tiles[spare.id]!.buildingId, null);
    assert.equal(w.state.map.tiles[spare.id]!.ownerId, w.me.id);
  });

  test('şirketin kârını düşürecek binayı kurmuyor: bütün binaların artan yönetim yükü sayılıyor; kule varsa yük yok', () => {
    const w = hired();
    const district = w.state.districts.find((d) => managerPick(w.state, d.id, w.me.manager!))!;
    const pick = (): ManagerPick | null => managerPick(w.state, district.id, w.me.manager!);
    const { defId, tileId, dailyProfit } = pick()!;
    // Rakam menününki.
    assert.equal(dailyProfit, estimateInvestment(w.state, district.id, defId, w.me.id, tileId)!.dailyProfit);
    // Bir bina daha, bakım ve ücretin %0,4'ü: gideri büyük şirkette binanın kazancından çok.
    w.me.today.upkeep = (0.9 * dailyProfit) / 0.004;
    w.me.today.wages = 0;
    assert.equal(pick()?.defId, defId);
    w.me.today.wages = (0.2 * dailyProfit) / 0.004;
    assert.equal(pick(), null);
    w.me.works = [{ id: 'tower', startedDay: 0, readyDay: 0, cost: 0 }];
    assert.equal(pick()?.defId, defId);
  });

  test('ihaledeki parsel ve başvurulan dönüşüm müdüre de kapalı', () => {
    const w = hired();
    const rule = w.me.manager!;
    const district = w.state.districts.find((d) => managerPick(w.state, d.id, rule))!;
    const first = managerPick(w.state, district.id, rule)!;
    w.state.auction = { tileId: first.tileId } as GameState['auction'];
    assert.notEqual(managerPick(w.state, district.id, rule)?.tileId, first.tileId);
    w.state.auction = undefined as unknown as GameState['auction'];
    assert.equal(managerPick(w.state, district.id, rule)?.tileId, first.tileId);
    w.state.renewalRequest = { tileId: first.tileId } as GameState['renewalRequest'];
    assert.notEqual(managerPick(w.state, district.id, rule)?.tileId, first.tileId);
  });

  test('büyük yatırımın hakkı açıkken bedelini ayırıyor', () => {
    const w = hired({ keep: LOW });
    w.me.cash = WORKS_RULES.rights[0]!.at * victoryNetWorth(w.state) * 1.2;
    wait(w, 1);
    const { open, cost } = worksStatus(w.state);
    assert.ok(open && cost !== null);
    assert.equal(managerStatus(w.state).reserve, cost);
    w.me.cash = cost + 1;
    const built = mine(w.state).length;
    for (let i = 0; i < 12; i++) {
      runManagerTick(w.state);
      w.state.time.day += 1;
    }
    assert.equal(mine(w.state).length, built);
    assert.ok(w.engine.dispatch({ type: 'START_WORK', workId: 'tower' }).ok);
    assert.equal(managerStatus(w.state).reserve, LOW * w.me.netWorth);
  });

  test('verilmiş sözün parası ayrılıyor: devralma emrinin kalanı ve öndeki ihale teklifi', () => {
    const w = hired();
    const rival = Object.values(w.state.companies).find((c) => !c.isPlayer)!;
    delete w.me.workRights;
    assert.equal(managerStatus(w.state).reserve, LOW * w.me.netWorth);
    // Değeri sıfır sayınca kuralın payı çekiliyor, yalnız sözler kalıyor.
    w.me.netWorth = 0;
    w.me.orders = [{ issuerId: rival.id, placedDay: w.state.time.day }];
    const { cost } = orderEstimate(w.state, w.me.id, rival.id);
    // Emrin kendi kasa payı da duruyor (`orders.ts`): emir oraya kadar harcayamıyor.
    const withOrder = managerStatus(w.state).reserve;
    assert.ok(cost > 0 && withOrder >= cost + 100_000, `${withOrder} < ${cost}`);
    const bid = 1_000_000;
    w.state.auction = { tileId: 0, endsOnDay: w.state.time.day + 3, reserve: 1, bid, bidderId: w.me.id, rounds: 1 };
    assert.equal(managerStatus(w.state).reserve, withOrder + bid);
    w.state.auction.bidderId = rival.id;
    assert.equal(managerStatus(w.state).reserve, withOrder);
    delete w.me.orders;
    assert.equal(managerStatus(w.state).reserve, 0);
  });

  test('indirimli arsa balonu oyuncunun: müdür o parseli almıyor', () => {
    const w = hired();
    const district = w.state.districts.find((d) => managerPick(w.state, d.id, w.me.manager!))!;
    const { tileId } = managerPick(w.state, district.id, w.me.manager!)!;
    w.state.bubble = { kind: 'parcel', tileId, offeredDay: w.state.time.day, untilDay: w.state.time.day + 5, amount: 1 } as GameState['bubble'];
    assert.notEqual(managerPick(w.state, district.id, w.me.manager!)?.tileId, tileId);
  });

  test('açık bölge yoksa, oyun bittiyse ya da şirket yoksa gün sessiz geçiyor', () => {
    const w = hired();
    const closed = JSON.parse(JSON.stringify(w.state)) as GameState;
    for (const district of closed.districts) district.opensOnDay = 10_000;
    const over = JSON.parse(JSON.stringify(w.state)) as GameState;
    over.gameOver = { day: over.time.day } as GameState['gameOver'];
    const gone = JSON.parse(JSON.stringify(w.state)) as GameState;
    delete gone.companies[gone.playerCompanyId];
    for (const s of [closed, over, gone]) {
      const before = JSON.stringify(s);
      runManagerTick(s);
      runManagerOffer(s);
      assert.equal(JSON.stringify(s), before);
    }
  });
});

describe('gündem, haber, önizleme (Tur 134)', () => {
  const item = (state: GameState) => agenda(state).find((entry) => entry.kind === 'manager');
  const agendaKinds = (state: GameState) => agenda(state).map((entry) => entry.kind);

  test('teklif gündemde: kural seçilince ya da yirmi gün sonra kalkıyor', () => {
    const w = world();
    assert.equal(item(w.state), undefined);
    wait(w, 1);
    assert.equal(item(w.state)?.daysLeft, null);
    assert.equal(item(w.state)?.urgency, 1);
    const late = JSON.parse(JSON.stringify(w.state)) as GameState;
    late.time.day += MANAGER_RULES.offerDays;
    assert.equal(item(late), undefined);
    hire(w);
    assert.equal(item(w.state), undefined);
    hire(w, { on: false });
    assert.equal(item(w.state), undefined);
  });

  test('teklif senaryo sürerken ve oyun bitince gündemde yok', () => {
    const w = world();
    wait(w, 1);
    const scenario = { ...w.state, scenario: { id: 'clinics' } } as unknown as GameState;
    assert.equal(agendaKinds(scenario).includes('manager'), false);
    assert.equal(agendaKinds({ ...w.state, gameOver: { day: 1, byCompanyId: 'x' } } as unknown as GameState).includes('manager'), false);
    assert.ok(agendaKinds(w.state).includes('manager'));
  });

  test('teklifin ve ayın haberi: ay başında geçen ayın toplamı, sonra sıfırdan', () => {
    const w = hired({}, 200_000_000);
    assert.ok(w.state.news.some((news) => news.title === tc('core.manager.offerTitle')));
    let seen = 0;
    for (let day = 0; day < 70; day++) {
      const month = { ...w.me.manager!.month };
      const count = w.state.news.length;
      wait(w, 1);
      const digest = w.state.news.slice(0, Math.max(0, w.state.news.length - count) + 5).find((news) => news.day === w.state.time.day && news.title === tc('core.manager.digestTitle', { count: month.built }));
      if (dayOfMonth(w.state.time.day) === 1 && month.built > 0) {
        assert.ok(digest, `${w.state.time.day}. gün özet yok`);
        assert.ok(digest.body.includes(formatMoney(month.spent)));
        assert.ok(w.me.manager!.month.built <= 1);
        seen++;
      } else assert.equal(digest, undefined);
    }
    assert.ok(seen >= 2);
  });

  test('önizleme bugün kurala uyan bölgeleri ve paranın yetmediğini söylüyor', () => {
    const w = hired();
    const rule = w.me.manager!;
    const rich = managerPreview(w.state, rule);
    assert.ok(rich.picks.length > 0 && rich.picks.length <= managerDistricts(w.state).length);
    assert.equal(rich.short, false);
    for (let i = 1; i < rich.picks.length; i++) assert.ok(rich.picks[i - 1]!.dailyProfit >= rich.picks[i]!.dailyProfit);
    w.me.cash = managerStatus(w.state).reserve;
    assert.deepEqual(managerPreview(w.state, rule), { picks: [], short: true });
    // Para var ama kurala uyan bina yok.
    w.me.cash = 50_000_000;
    w.me.today.upkeep = 1e9;
    assert.deepEqual(managerPreview(w.state, rule), { picks: [], short: false });
  });
});

describe('şehirler, lig, iz (Tur 134)', () => {
  test('bekleyen şehirde de kuruyor', () => {
    const w = hired();
    w.me.cash = 60_000_000;
    w.state.victory = { day: w.state.time.day } as GameState['victory'];
    recomputeNetWorth(w.state);
    const engine = new GameEngine(foundCity(w.state, 'standard', 5_000_000));
    const away = engine.getState().holding!.dormant[0]!.state;
    const before = mine(away).length;
    for (let i = 0; i < 20; i++) engine.runDay();
    assert.ok(mine(engine.getState().holding!.dormant[0]!.state).length > before);
  });

  test('bekleyen şehre teklif gitmiyor: oyuncu dönünce geliyor', () => {
    const w = world(MANAGER_RULES.buildings, 60_000_000);
    w.state.victory = { day: w.state.time.day } as GameState['victory'];
    recomputeNetWorth(w.state);
    const engine = new GameEngine(foundCity(w.state, 'standard', 5_000_000));
    for (let i = 0; i < 3; i++) engine.runDay();
    const away = engine.getState().holding!.dormant[0]!.state;
    assert.ok(mine(away).length >= MANAGER_RULES.buildings);
    assert.equal(managerStatus(away).rule, null);
    assert.ok(engine.dispatch({ type: 'SWITCH_CITY', index: 0 }).ok);
    engine.runDay();
    assert.equal(managerStatus(engine.getState()).rule?.sinceDay, engine.getState().time.day);
  });

  test('müdür tutan lig koşusunun kodu okunuyor ve aynı skorla doğrulanıyor', async () => {
    const engine = new GameEngine(createLeagueGame('2026-W52', 'Lig AŞ', null));
    const state = engine.getState();
    while (state.league!.finishedDay === undefined) {
      if (!hireManager(engine, MANAGER_RULES.start) && state.time.day % 5 === 0) menuStrategy(engine, 1);
      engine.runDay();
    }
    assert.ok(state.companies[state.playerCompanyId]!.manager!.built > 20);
    const run = runFromState(state)!;
    assert.ok(run.log.some(([, command]) => command.type === 'SET_MANAGER'));
    const code = encodeRun(run);
    assert.deepEqual(decodeRunChecked(code), { run });
    const verdict = await verifyRun(code);
    assert.equal(verdict.status, 'ok', JSON.stringify(verdict).slice(0, 200));
  });

  test('kural günlüğe giriyor, binalar tekrarda kendiliğinden çıkıyor', () => {
    assert.ok(isLoggable({ type: 'SET_MANAGER', on: true, payback: 200, keep: 0.1 }));
    const run = (): GameState => {
      const w = hired();
      wait(w, 30);
      return w.state;
    };
    const [a, b] = [run(), run()];
    assert.equal(JSON.stringify(a.buildings), JSON.stringify(b.buildings));
    assert.ok(a.companies[a.playerCompanyId]!.manager!.built > 5);
  });

  test('hayaletin hamleleri müdürü tutanı gösteriyor; simülasyon izinde yoklaması var', () => {
    const moves = ghostMoves([[150, { type: 'SET_MANAGER', on: true, payback: 200, keep: 0.1 }], [160, { type: 'SET_MANAGER', on: false, payback: 200, keep: 0.1 }]], 0, 400);
    assert.deepEqual(moves.map(({ kind, day, count }) => ({ kind, day, count })), [{ kind: 'manager', day: 150, count: 1 }]);
    // İşbaşındaki müdürün kuralını değiştirmek yeni bir hamle değil; durdurup yeniden tutmak öyle.
    const rule = (day: number, on: boolean, payback = 200): [number, { type: 'SET_MANAGER'; on: boolean; payback: number; keep: number }] => [day, { type: 'SET_MANAGER', on, payback, keep: 0.1 }];
    const log = [rule(150, true), rule(160, true, 300), rule(170, false), rule(175, false, 120), rule(180, true)];
    assert.deepEqual(ghostMoves(log, 0, 400).map(({ day, lastDay, count }) => ({ day, lastDay, count })), [{ day: 150, lastDay: 180, count: 2 }]);
    assert.deepEqual(ghostMoves(log, 155, 165), []);
    assert.equal(ghostTally(log, 165).moves, 1);
    // Elle kurulan bina sayısı müdürü tutanda bütün binalar değil.
    assert.equal(ghostTally([[150, { type: 'SET_MANAGER', on: true, payback: 200, keep: 0.1 }]], 149).manager, false);
    assert.equal(ghostTally([[150, { type: 'SET_MANAGER', on: true, payback: 200, keep: 0.1 }]], 150).manager, true);
    assert.ok(simFingerprintParts().some((part) => part.startsWith('probe-manager:')));
  });
});
