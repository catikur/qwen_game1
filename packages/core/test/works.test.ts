/**
 * Tur 133: büyük yatırım. Büyüyen şirket üç büyük işten ikisini yapıyor:
 * genel merkez kulesi, inşaat şirketi, mağaza yenileme.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILDING_BY_ID, WORKS, WORKS_RULES } from '@capital/content';
import type { WorkId } from '@capital/content';
import { buildCost } from '../src/actions';
import { agenda } from '../src/agenda';
import { GameEngine } from '../src/engine';
import { formatMoney } from '../src/format';
import { ghostMoves } from '../src/ghost';
import { simFingerprintParts } from '../src/league';
import { BUILDING_BOOK_RATIO, netWorthNow } from '../src/systems/city';
import { overheadRate } from '../src/systems/economy';
import { bookValue } from '../src/systems/equity';
import { victoryNetWorth } from '../src/systems/goals';
import { isLoggable } from '../src/systems/league';
import { estimateInvestment } from '../src/systems/market';
import { workDone, worksStatus } from '../src/systems/works';
import { worksForecast } from '../src/systems/worksForecast';
import { createScenarioGame } from '../src/scenario';
import { createNewGame } from '../src/worldgen';
import type { BuildingInstance, CompanyState, GameState } from '../src/types';
import { menuStrategy } from './proxy';

const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
const [FIRST, SECOND] = WORKS_RULES.rights;

interface World {
  engine: GameEngine;
  state: GameState;
  me: CompanyState;
}

function world(seed = 7, days = 0, build = false): World {
  const engine = new GameEngine(createNewGame({ seed, companyName: 'Büyüyen AŞ' }));
  const state = engine.getState();
  for (let day = 0; day < days; day++) {
    if (build && day % 5 === 0) menuStrategy(engine);
    engine.runDay();
  }
  return { engine, state, me: state.companies[state.playerCompanyId]! };
}

/** Şirketin değerini zafer eşiğinin bu payına getir (kasadan) ve hakkın görülmesi için bir gün oyna. */
function grow({ engine, state, me }: World, share: number): void {
  me.cash += share * victoryNetWorth(state) - (netWorthNow(state, me.id) - (state.importedCapital ?? 0));
  me.netWorth = netWorthNow(state, me.id);
  engine.runDay();
}

const start = ({ engine }: World, workId: WorkId) => engine.dispatch({ type: 'START_WORK', workId });
const wait = ({ engine }: World, days: number): void => {
  for (let day = 0; day < days; day++) engine.runDay();
};
const mine = (state: GameState): BuildingInstance[] => Object.values(state.buildings).filter((b) => b.companyId === state.playerCompanyId);

describe('üç iş, iki hak (Tur 133)', () => {
  test('hak zafer eşiğinin onda birinde açılıyor; değer gerileyince kapanmıyor', () => {
    const w = world();
    assert.deepEqual(worksStatus(w.state), {
      open: false,
      cost: null,
      nextAt: FIRST!.at * victoryNetWorth(w.state),
      affordable: false,
      left: ['tower', 'builder', 'stores'],
      works: [],
    });
    grow(w, FIRST!.at * 0.95);
    assert.equal(worksStatus(w.state).open, false);
    grow(w, FIRST!.at * 1.02);
    const open = worksStatus(w.state);
    assert.deepEqual([open.open, open.affordable], [true, true]);
    assert.ok(near(open.cost!, FIRST!.cost * victoryNetWorth(w.state)));
    w.me.cash = 0;
    w.engine.runDay();
    assert.deepEqual([worksStatus(w.state).open, worksStatus(w.state).affordable], [true, false]);
  });

  test('bedel kasadan çıkıyor; değerin yalnız defterde kalmayan payı gidiyor', () => {
    const w = world();
    grow(w, FIRST!.at * 1.05);
    const before = { cash: w.me.cash, worth: netWorthNow(w.state, w.me.id), book: bookValue(w.state, w.me.id) };
    const { cost } = worksStatus(w.state);
    assert.equal(start(w, 'tower').ok, true);
    assert.ok(near(w.me.cash, before.cash - cost!));
    assert.ok(near(netWorthNow(w.state, w.me.id), before.worth - cost! * (1 - BUILDING_BOOK_RATIO)));
    assert.ok(near(bookValue(w.state, w.me.id), before.book - cost! * (1 - BUILDING_BOOK_RATIO)));
  });

  test('inşaat sürerken etki yok; bittiği gün geliyor ve haberi var', () => {
    const w = world();
    grow(w, FIRST!.at * 1.05);
    const day = w.state.time.day;
    start(w, 'builder');
    const cost = buildCost(w.state, w.me.id, 'cafe');
    assert.ok(cost > 0);
    assert.deepEqual(worksStatus(w.state).works.map(({ id, startedDay, readyDay }) => ({ id, startedDay, readyDay })), [
      { id: 'builder', startedDay: day, readyDay: day + WORKS_RULES.buildDays },
    ]);
    wait(w, WORKS_RULES.buildDays - 1);
    assert.equal(workDone(w.state, w.me.id, 'builder'), false);
    assert.equal(buildCost(w.state, w.me.id, 'cafe'), cost);
    wait(w, 1);
    assert.equal(workDone(w.state, w.me.id, 'builder'), true);
    assert.equal(buildCost(w.state, w.me.id, 'cafe'), Math.round(cost * WORKS_RULES.buildCost));
    const news = w.state.news.filter((item) => item.day === w.state.time.day && item.title.includes(WORKS.find((work) => work.id === 'builder')!.name));
    assert.equal(news.length, 1);
  });

  test('ikinci hak eşiğin dörtte birinde; iki işten sonra üçüncüsü yapılamıyor', () => {
    const w = world();
    grow(w, FIRST!.at * 1.05);
    assert.equal(start(w, 'stores').ok, true);
    assert.equal(worksStatus(w.state).open, false);
    assert.ok(near(worksStatus(w.state).nextAt!, SECOND!.at * victoryNetWorth(w.state)));
    assert.equal(start(w, 'tower').ok, false, 'ikinci hak açılmadı');
    grow(w, SECOND!.at * 1.05);
    assert.ok(near(worksStatus(w.state).cost!, SECOND!.cost * victoryNetWorth(w.state)));
    assert.deepEqual(worksStatus(w.state).left, ['tower', 'builder']);
    assert.equal(start(w, 'tower').ok, true);
    grow(w, 0.6);
    assert.deepEqual([worksStatus(w.state).open, worksStatus(w.state).cost, worksStatus(w.state).nextAt], [false, null, null]);
    assert.equal(start(w, 'builder').ok, false);
    assert.deepEqual(w.me.works!.map((work) => work.id), ['stores', 'tower']);
  });

  test('bir günde iki eşik geçen şirketin iki hakkı var, ilki ilk bedelle', () => {
    const w = world();
    grow(w, SECOND!.at * 1.1);
    assert.ok(near(worksStatus(w.state).cost!, FIRST!.cost * victoryNetWorth(w.state)));
    assert.equal(start(w, 'tower').ok, true);
    assert.ok(near(worksStatus(w.state).cost!, SECOND!.cost * victoryNetWorth(w.state)));
    assert.equal(start(w, 'tower').ok, false, 'aynı iş iki kez olmaz');
    assert.equal(start(w, 'builder').ok, true);
  });

  test('ret hiçbir şeyi değiştirmiyor: hak yok, nakit yok, bilinmeyen iş', () => {
    const refused = (w: World, workId: string) => {
      const before = JSON.stringify(w.state);
      const result = w.engine.dispatch({ type: 'START_WORK', workId: workId as WorkId });
      assert.equal(result.ok, false);
      assert.ok(result.reason && !result.reason.startsWith('core.'), result.reason);
      assert.equal(JSON.stringify(w.state), before);
    };
    const w = world();
    refused(w, 'tower');
    grow(w, FIRST!.at * 1.05);
    refused(w, 'saray');
    refused(w, 'toString');
    w.me.cash = worksStatus(w.state).cost! - 1;
    refused(w, 'tower');
  });

  test('holding kasasından gelen sermaye hak açmıyor', () => {
    const w = world();
    const gift = 0.2 * victoryNetWorth(w.state);
    w.me.cash += gift;
    w.state.importedCapital = gift;
    wait(w, 2);
    assert.equal(worksStatus(w.state).open, false);
  });

  test('bekleyen şehir de hak kazanıyor; oyuncu dönmeden değeri düşse de hak duruyor', () => {
    const w = world();
    w.state.victory = { day: w.state.time.day, kind: 'tycoon', dismissed: true };
    w.me.cash = 9_000_000;
    assert.ok(w.engine.dispatch({ type: 'OPEN_CITY', citySize: 'standard', capital: 8_000_000 }).ok);
    const waiting = w.engine.getState().holding!.dormant[0]!.state;
    const away = waiting.companies[waiting.playerCompanyId]!;
    assert.equal(away.workRights, undefined);
    away.cash += 0.12 * victoryNetWorth(waiting);
    w.engine.runDay();
    assert.equal(away.workRights, 1);
    away.cash = 0;
    w.engine.runDay();
    assert.ok(w.engine.dispatch({ type: 'SWITCH_CITY', index: 0 }).ok);
    assert.equal(worksStatus(w.engine.getState()).open, true);
  });

  test('senaryo sürerken büyük iş yok: dersin süresi ve parası kendi kuralında', () => {
    const engine = new GameEngine(createScenarioGame('clinics', { companyName: 'Klinik AŞ' }));
    const state = engine.getState();
    const w = { engine, state, me: state.companies[state.playerCompanyId]! };
    grow(w, 0.5);
    assert.equal(state.scenario!.finishedDay, undefined, 'para bu senaryoyu bitirmiyor');
    assert.deepEqual([worksStatus(state).open, worksStatus(state).nextAt, w.me.workRights], [false, null, undefined]);
    assert.equal(start(w, 'tower').ok, false);
    // Biten senaryonun şehri serbest oyun: hak orada da açılıyor.
    state.scenario!.finishedDay = state.time.day;
    engine.runDay();
    assert.equal(worksStatus(state).open, true);
    assert.equal(start(w, 'tower').ok, true);
  });

  test('oyun bitince iş yapılmıyor', () => {
    const w = world();
    grow(w, FIRST!.at * 1.05);
    w.state.gameOver = { day: w.state.time.day, byCompanyId: 'x' };
    assert.equal(worksStatus(w.state).open, false);
    assert.equal(start(w, 'tower').ok, false);
  });
});

describe('biten işin etkisi (Tur 133)', () => {
  /** Aynı şehir, aynı gün: iş bitmiş ve bitmemiş iki kopya. */
  function pair(id: WorkId, days = 150): [World, World] {
    const plain = world(7, days, true);
    const done = world(7, days, true);
    done.me.works = [{ id, startedDay: 0, readyDay: done.state.time.day + 1, cost: 0 }];
    return [plain, done];
  }

  test('genel merkez: yönetim yükü kalkıyor; rakibinki aynı', () => {
    const [plain, done] = pair('tower', 200);
    assert.ok(overheadRate(plain.state, plain.me.id) > 0, 'test anlamlı');
    plain.engine.runDay();
    done.engine.runDay();
    assert.equal(overheadRate(done.state, done.me.id), 0);
    const factor = 1 + overheadRate(plain.state, plain.me.id);
    assert.ok(near(done.me.today.wages, plain.me.today.wages / factor, 1e-3), `${done.me.today.wages} · ${plain.me.today.wages / factor}`);
    for (const rival of Object.values(done.state.companies).filter((company) => !company.isPlayer)) {
      assert.equal(overheadRate(done.state, rival.id), overheadRate(plain.state, rival.id));
    }
  });

  test('inşaat şirketi: her yapı aynı oranda ucuz, rakibe değil; geri ödeme tahmini de görüyor', () => {
    const [plain, done] = pair('builder', 40);
    done.me.works![0]!.readyDay = done.state.time.day;
    const rival = Object.values(done.state.companies).find((company) => !company.isPlayer)!;
    for (const defId of ['cafe', 'warehouse', 'flour_mill']) {
      assert.ok(BUILDING_BY_ID[defId], defId);
      assert.equal(buildCost(done.state, done.me.id, defId), Math.round(buildCost(plain.state, plain.me.id, defId) * WORKS_RULES.buildCost));
      assert.equal(buildCost(done.state, rival.id, defId), buildCost(plain.state, rival.id, defId));
    }
    const at = plain.state.districts[0]!.id;
    const [a, b] = [plain, done].map(({ state, me }) => estimateInvestment(state, at, 'cafe', me.id)!);
    assert.ok(near(b!.dailyProfit, a!.dailyProfit));
    assert.ok(b!.paybackDays < a!.paybackDays);
  });

  test('mağaza yenileme: dolu mağaza daha çok satıyor, doluluk %100ü geçmiyor', () => {
    const [plain, done] = pair('stores');
    plain.engine.runDay();
    done.engine.runDay();
    let grown = 0;
    for (const building of mine(done.state)) {
      const def = BUILDING_BY_ID[building.defId]!;
      if (def.role !== 'outlet') continue;
      const before = plain.state.buildings[building.id]!;
      assert.ok(building.last.capacityUsed <= 1 + 1e-9, `${def.id} ${building.last.capacityUsed}`);
      if (before.last.capacityUsed < 1 - 1e-9) continue;
      assert.ok(building.last.unitsSold <= def.capacity * WORKS_RULES.capacity + 1e-6);
      if (building.last.unitsSold > def.capacity * 1.01) grown++;
    }
    assert.ok(grown > 0, 'test anlamlı: en az bir mağaza eski sınırını geçti');
    assert.ok(done.me.today.revenue > plain.me.today.revenue);
  });

  test('mağaza yenileme: yatırım tahmini yeni kapasiteyi biliyor', () => {
    const [plain, done] = pair('stores', 60);
    done.me.works![0]!.readyDay = done.state.time.day;
    let more = 0;
    for (const { id } of plain.state.districts) {
      const [a, b] = [plain, done].map(({ state, me }) => estimateInvestment(state, id, 'cafe', me.id)!);
      if (!a || !b) continue;
      assert.ok(b.expectedUnits <= BUILDING_BY_ID['cafe']!.capacity * WORKS_RULES.capacity + 1e-6);
      assert.ok(b.utilisation <= 1 + 1e-9);
      if (a.utilisation >= 1 - 1e-9 && b.expectedUnits > a.expectedUnits) more++;
    }
    assert.ok(more > 0, 'test anlamlı: talebin yettiği bölge var');
  });

  test('metinlerin yüzdeleri kuraldan', () => {
    const text = (id: WorkId) => WORKS.find((work) => work.id === id)!.effect;
    assert.ok(text('builder').includes(`%${Math.round((1 - WORKS_RULES.buildCost) * 100)}`), text('builder'));
    assert.ok(text('stores').includes(`%${Math.round((WORKS_RULES.capacity - 1) * 100)}`), text('stores'));
  });
});

describe('kartın rakamları (Tur 133)', () => {
  const horizon = (state: GameState) => Object.fromEntries(worksForecast(state).options.map((option) => [option.id, option.horizon])) as Record<WorkId, number>;

  test('kurmayı bırakan: inşaat şirketi getirmiyor, en iyisi mağaza yenileme', () => {
    const w = world(7, 200, true);
    wait(w, WORKS_RULES.paceDays + 1);
    const { builds, options } = worksForecast(w.state);
    assert.equal(builds, 0);
    const value = horizon(w.state);
    assert.equal(value.builder, 0);
    assert.ok(value.stores > value.tower && value.stores > 0, JSON.stringify(options));
  });

  test('beş günde bir bina kuran: inşaat şirketi bugünün defterinde yok, bu hızla en iyisi', () => {
    const w = world(7, 230, true);
    const { builds, options } = worksForecast(w.state);
    assert.equal(builds, mine(w.state).filter((building) => building.builtDay > w.state.time.day - WORKS_RULES.paceDays).length);
    const today = Object.fromEntries(options.map((option) => [option.id, option.today]));
    assert.equal(today.builder, 0, 'inşaat şirketi bugünün defterinde görünmüyor');
    const value = horizon(w.state);
    assert.ok(value.builder > value.stores && value.builder > value.tower, JSON.stringify(options));
  });

  test('her bölgede bir bina kuran: kule bugün mağazanın yarısı bile değil, bu hızla mağazayı geçiyor', () => {
    const w = world(7);
    for (let day = 0; day < 190; day++) {
      if (day % 5 === 0) menuStrategy(w.engine, Infinity);
      w.engine.runDay();
    }
    const by = Object.fromEntries(worksForecast(w.state).options.map((option) => [option.id, option]));
    assert.ok(by.tower!.today * 2 < by.stores!.today, JSON.stringify(by));
    assert.ok(by.tower!.horizon > by.stores!.horizon, JSON.stringify(by));
  });

  test('yarınki fark gerçek ertesi günle aynı', () => {
    for (const id of ['tower', 'stores'] as const) {
      const [plain, done] = [world(7, 200, true), world(7, 200, true)];
      const { today } = worksForecast(plain.state).options.find((option) => option.id === id)!;
      done.me.works = [{ id, startedDay: 0, readyDay: done.state.time.day + 1, cost: 0 }];
      plain.engine.runDay();
      done.engine.runDay();
      const real = done.me.today.profit - plain.me.today.profit;
      assert.ok(real > 0 && Math.abs(today - real) <= 0.05 * real, `${id}: kart ${today} · gerçek ${real}`);
    }
  });

  test('devralınan şirketin yeni binaları oyuncunun hızına sayılmıyor, katıldıktan sonra da', () => {
    const w = world(7, 60);
    const target = Object.values(w.state.companies)
      .filter((company) => !company.isPlayer)
      .sort((a, b) => Object.values(w.state.buildings).filter((x) => x.companyId === b.id).length - Object.values(w.state.buildings).filter((x) => x.companyId === a.id).length)[0]!;
    const { id } = target;
    w.me.shares[id] = 9_000;
    w.engine.runDay();
    const fresh = mine(w.state).filter((building) => building.unit === id && building.builtDay > w.state.time.day - WORKS_RULES.paceDays);
    assert.ok(fresh.length > 0, 'test anlamlı');
    assert.equal(worksForecast(w.state).builds, 0);
    w.me.cash += 50_000_000;
    assert.equal(w.engine.dispatch({ type: 'SETTLE_TAKEOVER', unitId: id, choice: 'merge' }).ok, true);
    assert.equal(worksForecast(w.state).builds, 0);
  });

  test('komuttan sonra eski rakam gelmiyor; yapılan iş listede yok', () => {
    const w = world(7, 200, true);
    grow(w, FIRST!.at * 1.05);
    const before = horizon(w.state);
    assert.deepEqual(worksForecast(w.state).options.map((option) => option.id), ['tower', 'builder', 'stores']);
    const shop = mine(w.state).filter((building) => BUILDING_BY_ID[building.defId]!.role === 'outlet').sort((a, b) => b.last.revenue - a.last.revenue)[0]!;
    assert.equal(w.engine.dispatch({ type: 'SET_PRICE_MULTIPLIER', buildingId: shop.id, multiplier: 1.5 }).ok, true);
    assert.notEqual(horizon(w.state).stores, before.stores);
    start(w, 'stores');
    assert.deepEqual(worksForecast(w.state).options.map((option) => option.id), ['tower', 'builder']);
  });
});

describe('büyük iş gündemde ve günlükte (Tur 133)', () => {
  const item = (state: GameState) => agenda(state).find((entry) => entry.kind === 'work');

  test('Gündem açık hakkı söylüyor: para yetiyorsa seçim, yetmiyorsa bedel ve ne kadarı hazır', () => {
    const w = world();
    assert.equal(item(w.state), undefined);
    grow(w, FIRST!.at * 1.05);
    const ready = item(w.state)!;
    assert.deepEqual([ready.urgency, ready.daysLeft, ready.progress], [2, null, undefined]);
    const { cost } = worksStatus(w.state);
    w.me.cash = cost! / 2;
    const short = item(w.state)!;
    assert.equal(short.urgency, 1);
    assert.ok(near(short.progress!, 0.5));
    assert.ok(short.label.includes(formatMoney(cost!)), short.label);
    assert.equal(short.key, ready.key, 'aynı çip');
    w.me.cash = cost!;
    start(w, 'builder');
    assert.equal(item(w.state), undefined);
  });

  test('lig günlüğüne giriyor ve liderin hamlelerinde görünüyor', () => {
    const command = { type: 'START_WORK', workId: 'tower' } as const;
    assert.ok(isLoggable(command));
    assert.deepEqual(ghostMoves([[200, command]], 190, 210), [{ kind: 'work', day: 200, lastDay: 200, count: 1 }]);
  });

  test('ligin izi üç işi de ölçüyor, üçü de tabandan farklı', () => {
    const parts = simFingerprintParts().filter((part) => part.startsWith('probe-works'));
    assert.deepEqual(parts.map((part) => part.split(':')[1]), ['none', 'tower', 'builder', 'stores'], parts.join('\n'));
    for (const part of parts) assert.ok(!part.includes('NaN') && !part.includes('false'), part);
    const effects = parts.map((part) => part.split(':').slice(-1)[0]);
    assert.equal(new Set(effects).size, 4, parts.join('\n'));
  });
});
