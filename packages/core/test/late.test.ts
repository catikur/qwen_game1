import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { BUILDING_BY_ID } from '@capital/content';
import { GameEngine, createNewGame, getPlayer, isDistrictOpen, rankedBuildOptions } from '../src/index';
import { compare, effectiveTypes, play, type LateRun } from './lateRun';
import { menuPicks } from './proxy';

function richGame() {
  const engine = new GameEngine(createNewGame({ seed: 7, companyName: 'Menü AŞ' }));
  const state = engine.getState();
  const me = getPlayer(state);
  me.cash = 50_000_000;
  me.netWorth = 50_000_000;
  return { engine, state };
}

const run = (over: Partial<LateRun>): LateRun => ({ plan: 'build', seed: 1, day: 600, won: true, builds: [], works: [], acquisitions: 0, samples: [], ...over });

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
