import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BUILDING_BY_ID } from '@capital/content';
import { GameEngine, createNewGame, getPlayer, isDistrictOpen, rankedBuildOptions } from '../src/index';
import { FULL, PLANS, compare, decisionsByThird, effectiveTypes, play, selectPlans, type LateRun, type Plan } from './lateRun';
import { menuPicks } from './proxy';

function richGame() {
  const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Menü AŞ' }));
  const state = engine.getState();
  const me = getPlayer(state);
  me.cash = 50_000_000;
  me.netWorth = 50_000_000;
  return { engine, state };
}

const run = (over: Partial<LateRun>): LateRun => ({ plan: 'build', seed: 1, day: 600, won: true, builds: [], works: [], acquisitions: 0, takeovers: [], managerDay: null, siege: null, claimDay: null, samples: [], ...over });

describe('menüye uyan oyuncu (Tur 131)', () => {
  test('her açık bölgede en çok bir seçim; menünün o parseldeki en çok kazandıran doğrudan binası, kâra göre sıralı', () => {
    const { state } = richGame();
    const picks = menuPicks(state);
    assert.ok(picks.length >= 3, `yalnız ${picks.length} seçim`);
    const districts = picks.map((pick) => state.map.tiles[pick.tileId]!.districtId);
    assert.equal(new Set(districts).size, districts.length);
    for (const [index, pick] of picks.entries()) {
      const districtId = districts[index]!;
      assert.ok(isDistrictOpen(state, districtId));
      const top = rankedBuildOptions(state, districtId, pick.tileId).find(
        (row) => row.unlocked && row.zoning === null && row.estimate?.direct && !['extract', 'process'].includes(row.def.role),
      );
      assert.equal(pick.defId, top?.def.id, `${districtId}. bölge`);
      if (index > 0) assert.ok(picks[index - 1]!.dailyProfit >= pick.dailyProfit);
    }
  });

  test('nakdin yarısını aşan seçim yok; seçilen her bina komutla kuruluyor', () => {
    const { engine, state } = richGame();
    const me = getPlayer(state);
    me.cash = 900_000;
    const picks = menuPicks(state);
    assert.ok(picks.length > 0);
    for (const pick of picks) assert.ok(pick.cost <= 450_000, `${pick.defId} ${pick.cost}`);
    me.cash = 50_000_000;
    for (const pick of picks) {
      assert.ok(engine.dispatch({ type: pick.buyout ? 'BUYOUT_TILE' : 'BUY_TILE', tileId: pick.tileId }).ok);
      assert.ok(engine.dispatch({ type: 'BUILD', tileId: pick.tileId, defId: pick.defId }).ok, pick.defId);
    }
  });
});

describe('geç oyunun ölçümü (Tur 131)', () => {
  test('inşaata ara veren oyuncu o günlerde bina kurmuyor, öncesinde ve sonrasında kuruyor', () => {
    const result = play({ id: 'pause', from: 20, to: 40 }, 1, 60);
    const days = result.builds.map((build) => build.day);
    assert.ok(days.some((day) => day < 20), 'aradan önce bina yok');
    assert.ok(days.some((day) => day >= 40), 'aradan sonra bina yok');
    assert.deepEqual(days.filter((day) => day >= 20 && day < 40), []);
  });

  test('araçlar `toolsFrom`dan önce yok: o güne kadar aynı oyun, sonra müdür kuruyor ve büyük iş başlıyor (Tur 135)', () => {
        const plain = play({ id: 'build' }, 1, 330);
    const late = play({ ...FULL, toolsFrom: 300 }, 1, 330);
    const before = (result: LateRun) => result.builds.filter((build) => build.day < 300);
    assert.deepEqual(before(late), before(plain));
    assert.ok(late.works.length > 0 && late.works.every((work) => work.day >= 300), JSON.stringify(late.works));
    assert.ok(late.builds.filter((build) => build.day >= 300).length > plain.builds.filter((build) => build.day >= 300).length + 5);
  });

  test('bırakılan araç `from`dan sonra yok, öbürleri sürüyor (Tur 135)', () => {
    const full: Plan = { ...FULL, from: 200 };
    const all = play(full, 1, 260);
    assert.ok(all.builds.some((build) => build.day >= 200) && all.works.some((work) => work.day >= 200), 'kıyas boş');
    const idle = play({ ...full, drop: ['build'] }, 1, 260);
    // Müdür günün içinde kuruyor: 199. günün kararı 200. güne yazılıyor.
    assert.deepEqual(idle.builds.filter((build) => build.day > 200), [], 'müdür de kurmuyor');
    assert.ok(idle.works.some((work) => work.day >= 200));
    const noWorks = play({ ...full, drop: ['works'] }, 1, 260);
    assert.ok(noWorks.works.every((work) => work.day < 200));
    assert.ok(noWorks.builds.some((build) => build.day >= 200));
    const byHand = play({ ...full, drop: ['manager'] }, 1, 260);
    const days = byHand.builds.filter((build) => build.day > 200).map((build) => build.day);
    assert.ok(days.length > 0 && days.every((day) => day % 5 === 0), `elle değil: ${days}`);
  });

  test('zaferi ilan eden oyuncu hakkın geldiği gün bitiriyor; ilan etmeyenin koşusu hakkın gününü yazıyor (Tur 137)', () => {
    const waits = play(FULL, 42);
    assert.ok(waits.won && waits.claimDay !== null && waits.siege?.over != null, JSON.stringify([waits.claimDay, waits.siege]));
    assert.ok(waits.claimDay >= waits.siege.over && waits.claimDay < waits.day);
    const declares = play({ ...FULL, claim: true }, 42);
    assert.ok(declares.won);
    // Hak günün sonunda, komut ertesi sabah, koşu o günün sonunda duruyor.
    assert.deepEqual([declares.claimDay, declares.day], [waits.claimDay, waits.claimDay + 1]);
  });

  test('koşu kararların gününü de yazıyor: büyük iş, devralma, müdürün başladığı gün (Tur 135)', () => {
    const plain = play({ id: 'build' }, 5, 60);
    assert.deepEqual([plain.takeovers, plain.managerDay], [[], null]);
    const full = play(FULL, 5, 260);
    assert.equal(full.takeovers.length, full.acquisitions);
    assert.ok(full.takeovers.length > 0 && full.takeovers.every((day) => day > 0 && day <= 260), JSON.stringify(full.takeovers));
    assert.ok(full.managerDay! > 60 && full.managerDay! < 260, String(full.managerDay));
  });

  test('araç bırakan planlar, kuşatmaya öbür cevaplar ve zaferi ilan eden üç aracı kullanana göre ölçülüyor, o plan tabloda (Tur 135–137)', () => {
    assert.equal(PLANS.filter(({ plan }) => plan === FULL).length, 1);
    for (const { name, plan, against } of PLANS) assert.equal(against === FULL, plan.drop !== undefined || plan.siege !== undefined || (plan.claim === true && plan.id === 'advice'), name);
  });

  test('planlar adındaki sözle süzülüyor; kıyasın iki tabanı hep koşuyor (Tur 135)', () => {
    const full = PLANS.findIndex(({ plan }) => plan === FULL);
    assert.deepEqual(selectPlans([]), PLANS.map((_, index) => index));
    const picked = selectPlans(['İNŞAAT müdürü'])!;
    assert.ok(picked.includes(0) && picked.includes(full) && picked.length > 2 && picked.length < 8, String(picked));
    for (const index of picked) if (index !== 0 && index !== full) assert.match(PLANS[index]!.name, /inşaat müdürü/);
    assert.equal(selectPlans(['böyle bir plan yok']), null);
  });

  test('kararlar koşunun üçte birlerine ayrılıyor; sınırdaki gün sonrakinin (Tur 135)', () => {
    const result = run({ day: 300, works: [{ id: 'tower', day: 99 }, { id: 'builder', day: 100 }], takeovers: [150, 200, 299], managerDay: 120 });
    assert.deepEqual(decisionsByThird([result, run({ day: 300 })]), [0.5, 1.5, 1]);
    const siege = { day: 210, told: null, how: 'held' as const, over: 290 };
    assert.deepEqual(decisionsByThird([run({ day: 300, siege })]), [0, 0, 1], 'kuşatmaya cevap da bir karar (Tur 136)');
  });

  test('kuşatma koşuda kayıtlı: günü, kartın söylediği ve nasıl bittiği (Tur 136)', () => {
    const [none, held, off] = (['none', 'shield', 'off'] as const).map((siege) => play({ ...FULL, siege }, 42));
    assert.equal(off!.siege, null);
    assert.ok(off!.won && held!.won && !none!.won);
    assert.deepEqual([held!.siege!.how, held!.siege!.over], ['held', held!.siege!.day + 80]);
    assert.equal(held!.siege!.day, none!.siege!.day);
    assert.deepEqual([none!.siege!.how, none!.siege!.over], ['lost', none!.day]);
    assert.ok(Math.abs(none!.siege!.day + none!.siege!.told! - none!.day) <= 2, `kart ${none!.siege!.told} gün dedi`);
  });

  test('günün içinde devralınan bina oyuncunun kurduğu sayılmıyor', () => {
    const original = GameEngine.prototype.runDay;
    GameEngine.prototype.runDay = function (this: GameEngine): void {
      original.call(this);
      const state = this.getState();
      const template = Object.values(state.buildings)[0]!;
      const id = `acquired-${state.time.day}`;
      state.buildings[id] = { ...template, id, defId: 'cinema', companyId: state.playerCompanyId, builtDay: state.time.day };
    };
    try {
      const result = play({ id: 'build' }, 1, 6);
      assert.ok(result.builds.length > 0);
      assert.equal(result.builds.filter((build) => build.defId === 'cinema').length, 0);
    } finally {
      GameEngine.prototype.runDay = original;
    }
  });

  test('etkin tür sayısı: eşit dağılımda tür sayısı, tek türde bir', () => {
    assert.equal(Math.round(effectiveTypes(['cafe', 'gym', 'cafe', 'gym']) * 1000), 2000);
    assert.equal(effectiveTypes(['cafe', 'cafe', 'cafe']), 1);
    assert.ok(effectiveTypes(['cafe', 'cafe', 'cafe', 'gym']) < 2);
    assert.equal(effectiveTypes([]), 0);
    assert.ok(BUILDING_BY_ID.cafe && BUILDING_BY_ID.gym);
  });

  test('zafer gününün farkı yalnız ikisi de kazanılan şehirlerden; kaybedilen koşu ayrı sayılıyor', () => {
    const base = [run({ seed: 1, day: 550 }), run({ seed: 2, day: 590 }), run({ seed: 3, day: 540 })];
    const other = [run({ seed: 1, day: 560 }), run({ seed: 2, day: 610 }), run({ seed: 3, day: 512, won: false })];
    assert.deepEqual(compare(base, other), { delay: 15, lost: 1, cities: 3 });
    assert.deepEqual(compare(base, [run({ seed: 3, day: 512, won: false })]), { delay: null, lost: 1, cities: 1 });
  });
});
