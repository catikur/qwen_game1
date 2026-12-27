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
import { simFingerprintParts } from '../src/league';
import { createScenarioGame } from '../src/scenario';
import { isDistrictOpen, recomputeNetWorth, tilePrice } from '../src/systems/city';
import { victoryNetWorth } from '../src/systems/goals';
import { isLoggable } from '../src/systems/league';
import { managerDistricts, managerPick, managerPreview, managerStatus, runManagerTick } from '../src/systems/manager';
import type { ManagerPick } from '../src/systems/manager';
import { estimateInvestment } from '../src/systems/market';
import { ghostMoves, ghostTally } from '../src/ghost';
import { agenda } from '../src/agenda';
import { formatMoney } from '../src/format';
import { tc } from '../src/i18n';
import { dayOfMonth } from '../src/selectors';
import { worksStatus } from '../src/systems/works';
import { createNewGame } from '../src/worldgen';
import type { BuildingInstance, CompanyState, GameState } from '../src/types';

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
    runManagerTick(state);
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
        if (pick) assert.ok(pick.cost / pick.dailyProfit <= payback, `${pick.defId}: ${(pick.cost / pick.dailyProfit).toFixed(0)} gün > ${payback}`);
      }
      count.set(payback, w.me.manager!.built);
    }
    const [short, , long] = MANAGER_RULES.paybacks.map((payback) => count.get(payback)!);
    assert.ok(short! < long!, `${short} < ${long}`);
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
      assert.equal(JSON.stringify(s), before);
    }
  });
});

describe('gündem, haber, önizleme (Tur 134)', () => {
  const item = (state: GameState) => agenda(state).find((entry) => entry.kind === 'manager');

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
    // Elle kurulan bina sayısı müdürü tutanda bütün binalar değil.
    assert.equal(ghostTally([[150, { type: 'SET_MANAGER', on: true, payback: 200, keep: 0.1 }]], 149).manager, false);
    assert.equal(ghostTally([[150, { type: 'SET_MANAGER', on: true, payback: 200, keep: 0.1 }]], 150).manager, true);
    assert.ok(simFingerprintParts().some((part) => part.startsWith('probe-manager:')));
  });
});
